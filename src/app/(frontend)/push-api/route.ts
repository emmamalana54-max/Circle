import { adminClient } from '@/lib/supabase/admin'
import { getMember } from '@/lib/session'
import { sameOrigin, setupHint } from '@/lib/circle-shared'
import { pushConfigured, sendToSubscriptions, vapidError, vapidPublicKey, type SubscriptionRow } from '@/lib/push'
import { safeZone } from '@/lib/push-reminders'

/**
 * Web Push registration. Same security model as the other routes: every request is authorised through getMember(),
 * state-changing requests are same-origin only.
 *
 * GET  /push-api            { configured, publicKey }  (the VAPID public key the browser subscribes with)
 * POST /push-api  action = subscribe | unsubscribe | test
 */

const fail = (error: string, status = 400) => Response.json({ error }, { status })
const MAX_DEVICES_PER_PERSON = 10
const lastTest = new Map<string, number>() // best-effort throttle (per server instance) so the test button can't be hammered

function hint(error: unknown) {
  const message = String((error as Error)?.message ?? error ?? '')
  if (/push_subscriptions|push_deliveries/.test(message) || (error as { code?: string })?.code === '42P01')
    return 'Notifications need a database update. Run supabase/migrations/20260108000000_push_notifications.sql in the Supabase SQL Editor (or npm run db:reset locally).'
  return setupHint(error)
}

export async function GET() {
  const me = await getMember()
  if (!me) return fail('Sign in with an approved account to continue.', 401)
  return Response.json({ configured: pushConfigured(), publicKey: pushConfigured() ? vapidPublicKey() : null }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(request: Request) {
  try {
    if (!sameOrigin(request)) return fail('Invalid request origin.', 403)
    const me = await getMember()
    if (!me) return fail('Sign in with an approved account to continue.', 401)
    const db = adminClient()
    const form = await request.formData()
    const action = String(form.get('action') || '')

    if (action === 'subscribe') {
      if (!pushConfigured()) return fail('Push notifications aren’t set up on the server yet (missing VAPID keys).', 503)
      let sub: { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } }
      try { sub = JSON.parse(String(form.get('subscription') || '')) } catch { return fail('That subscription couldn’t be read.') }
      const endpoint = typeof sub.endpoint === 'string' ? sub.endpoint : ''
      const p256dh = typeof sub.keys?.p256dh === 'string' ? sub.keys.p256dh : ''
      const auth = typeof sub.keys?.auth === 'string' ? sub.keys.auth : ''
      // Push endpoints are always https URLs on the browser vendor's push service. Anything else would let a client aim our server at an arbitrary address.
      if (!/^https:\/\/[^\s]{10,2000}$/.test(endpoint) || !p256dh || !auth || p256dh.length > 200 || auth.length > 100) return fail('That subscription doesn’t look right.')
      const tz = safeZone(String(form.get('tz') || '').slice(0, 64))
      const userAgent = (request.headers.get('user-agent') ?? '').slice(0, 300)

      // The endpoint is unique per device: this also re-points a shared phone to whoever is signed in now.
      const { error } = await db.from('push_subscriptions').upsert(
        { user_id: me.id, endpoint, p256dh, auth, tz, user_agent: userAgent, last_seen_at: new Date().toISOString() },
        { onConflict: 'endpoint' },
      )
      if (error) throw error

      // Keep the newest few devices per person so abandoned browsers don't pile up.
      const { data: mine, error: listError } = await db.from('push_subscriptions').select('id').eq('user_id', me.id).order('last_seen_at', { ascending: false })
      if (listError) throw listError
      const extra = (mine ?? []).slice(MAX_DEVICES_PER_PERSON).map(r => r.id)
      if (extra.length) await db.from('push_subscriptions').delete().in('id', extra)
      return Response.json({ ok: true })
    }

    if (action === 'unsubscribe') {
      const endpoint = String(form.get('endpoint') || '').slice(0, 2000)
      if (!endpoint) return fail('Missing device.')
      const { error } = await db.from('push_subscriptions').delete().eq('endpoint', endpoint).eq('user_id', me.id)
      if (error) throw error
      return Response.json({ ok: true })
    }

    if (action === 'test') {
      if (!pushConfigured()) return fail('Push notifications aren’t set up on the server yet (missing VAPID keys).', 503)
      const now = Date.now()
      if (now - (lastTest.get(me.id) ?? 0) < 5000) return fail('Hang on a few seconds before sending another test.', 429)
      lastTest.set(me.id, now)
      const { data, error } = await db.from('push_subscriptions').select('id,user_id,endpoint,p256dh,auth,tz').eq('user_id', me.id)
      if (error) throw error
      const subs = (data ?? []) as SubscriptionRow[]
      if (!subs.length) return fail('This device isn’t registered for notifications yet. Turn them on first.', 404)
      const result = await sendToSubscriptions(subs, {
        title: 'Circle test notification', body: 'If this popped up at the top of your screen, notifications are working.',
        tag: `circle-test-${now}`, url: '/', kind: 'test',
      })
      if (vapidError) return fail(`The notification keys on the server are invalid: ${vapidError}`, 500)
      if (!result.sent) return fail('The push service didn’t accept the test. Turn notifications off and on again, then retry.', 502)
      return Response.json({ ok: true, sent: result.sent })
    }

    return fail('Unknown action.')
  } catch (error) {
    console.error('[push-api]', error)
    return fail(hint(error) ?? 'Something went wrong. Please try again.', 500)
  }
}
