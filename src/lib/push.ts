import 'server-only'
import { sendNotification, setVapidDetails, WebPushError } from 'web-push'
import { adminClient } from '@/lib/supabase/admin'

/**
 * Server side of Web Push. Needs three environment variables (see PUSH-NOTIFICATIONS.md, generate them with `npm run vapid`):
 *   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (a mailto: address or your https site URL).
 * When they are missing nothing here throws: pushes are simply skipped, so the rest of the app keeps working.
 */

export type PushPayload = {
  title: string
  body: string
  /** The browser replaces a notification that has the same tag (renotify makes it buzz again). Use one tag per message/reminder. */
  tag: string
  /** Where a tap should land, e.g. '/#group-chat'. */
  url: string
  target?: 'chat' | 'calendar'
  kind?: 'mention' | 'reminder' | 'test'
}

export type SubscriptionRow = { id: string; user_id: string; endpoint: string; p256dh: string; auth: string; tz: string }

// Values pasted into a dashboard often carry quotes or stray spaces.
const clean = (value: string | undefined) => (value ?? '').trim().replace(/^["']+|["']+$/g, '').trim()
export const vapidPublicKey = () => clean(process.env.VAPID_PUBLIC_KEY ?? process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY)
const vapidPrivateKey = () => clean(process.env.VAPID_PRIVATE_KEY)
const vapidSubject = () => {
  // Apple's push service rejects a subject that is not a real mailto: or https URL.
  for (const value of [clean(process.env.VAPID_SUBJECT), clean(process.env.NEXT_PUBLIC_SITE_URL)]) {
    if (value.startsWith('https://') || value.startsWith('mailto:')) return value
    if (/^[^\s@/]+@[^\s@/]+$/.test(value)) return `mailto:${value}`
  }
  return 'mailto:admin@example.com'
}

export const pushConfigured = () => !!vapidPublicKey() && !!vapidPrivateKey()

let vapidReady = false
/** Why the VAPID keys were rejected, if they were. */
export let vapidError = ''
function ensureVapid() {
  if (vapidReady) return true
  if (!pushConfigured()) return false
  try {
    setVapidDetails(vapidSubject(), vapidPublicKey(), vapidPrivateKey())
  } catch (error) {
    vapidError = String((error as Error)?.message ?? error)
    console.error('[push] VAPID settings were rejected:', vapidError)
    return false
  }
  vapidReady = true
  return true
}

export type SendResult = { sent: number; removed: number; failed: number }

/** TTL = how long the push service keeps trying if the phone is offline. A stale "starts in 15 min" is worthless, so reminders expire fast. */
const TTL: Record<NonNullable<PushPayload['kind']>, number> = { mention: 60 * 60, reminder: 15 * 60, test: 60 }

/**
 * Sends one payload to specific subscriptions. Subscriptions the push service reports as gone (404/410) are deleted.
 * Never throws.
 */
export async function sendToSubscriptions(subs: SubscriptionRow[], payload: PushPayload | ((sub: SubscriptionRow) => PushPayload | null)): Promise<SendResult & { sentIds: string[]; failedIds: string[] }> {
  const result = { sent: 0, removed: 0, failed: 0, sentIds: [] as string[], failedIds: [] as string[] }
  if (!subs.length || !ensureVapid()) return result
  const gone: string[] = []
  const queue = [...subs]
  const worker = async () => {
    for (let sub = queue.shift(); sub; sub = queue.shift()) {
      const body = typeof payload === 'function' ? payload(sub) : payload
      if (!body) continue
      try {
        await sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          JSON.stringify({ ...body, ts: Date.now() }),
          // 'high' wakes a dozing Android phone right away; without it Android can hold the push for minutes.
          { TTL: TTL[body.kind ?? 'mention'], urgency: 'high' },
        )
        result.sent++; result.sentIds.push(sub.id)
      } catch (error) {
        const status = error instanceof WebPushError ? error.statusCode : (error as { statusCode?: number })?.statusCode
        if (status === 404 || status === 410) { gone.push(sub.id); result.removed++ }
        else { result.failed++; result.failedIds.push(sub.id); console.error('[push] send failed', status ?? '', (error as Error)?.message ?? error) }
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(8, subs.length) }, worker))
  if (gone.length) { try { await adminClient().from('push_subscriptions').delete().in('id', gone) } catch { /* cleanup is best-effort */ } }
  return result
}

/** Sends the same notification to every device of the given people. Never throws. */
export async function sendPushToUsers(userIds: string[], payload: PushPayload): Promise<SendResult> {
  const ids = [...new Set(userIds)]
  if (!ids.length || !ensureVapid()) return { sent: 0, removed: 0, failed: 0 }
  try {
    const { data, error } = await adminClient().from('push_subscriptions').select('id,user_id,endpoint,p256dh,auth,tz').in('user_id', ids)
    if (error) throw error
    const { sent, removed, failed } = await sendToSubscriptions((data ?? []) as SubscriptionRow[], payload)
    return { sent, removed, failed }
  } catch (error) {
    // Most likely the push_subscriptions migration has not been run yet. Never break sending a chat message over it.
    console.error('[push] could not send', (error as Error)?.message ?? error)
    return { sent: 0, removed: 0, failed: 0 }
  }
}
