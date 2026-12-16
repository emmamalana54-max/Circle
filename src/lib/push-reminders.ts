import 'server-only'
import { adminClient } from '@/lib/supabase/admin'
import { pushConfigured, sendToSubscriptions, type SubscriptionRow } from '@/lib/push'

/**
 * Event and birthday reminders, computed on the server so they arrive when the site is closed.
 * Mirrors the in-page rules in `_notifications/use-notifications.ts`:
 *   - "Starting soon" from 15 minutes before the start, "Happening now" for the first 30 minutes after it (the in-page alert keeps going until the end).
 *   - Only approved events and approved members' birthdays. Items without a time count as starting at 9:00 and last all day.
 *   - Event times have no time zone in the database; like the calendar UI, each device reads them in its own zone.
 * `runReminders()` is meant to be called every few minutes by a scheduler (see PUSH-NOTIFICATIONS.md). It is idempotent: each reminder
 * is claimed in `push_deliveries` first, so running it twice (or concurrently) never sends a reminder twice.
 */

const SOON_MS = 15 * 60 * 1000
/** A "Happening now" push is only worth sending shortly after the start; hours later it is noise (e.g. a phone that just turned notifications on). */
const NOW_GRACE_MS = 30 * 60 * 1000
const HOUR_MS = 60 * 60 * 1000
const DAY_MS = 24 * HOUR_MS

const pad = (n: number) => String(n).padStart(2, '0')

// ---- Time-zone maths without a library (Intl does the heavy lifting)
const formatters = new Map<string, Intl.DateTimeFormat>()
function formatter(tz: string) {
  let f = formatters.get(tz)
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
    formatters.set(tz, f)
  }
  return f
}
export function safeZone(tz: string | null | undefined) {
  if (!tz) return 'UTC'
  try { formatter(tz); return tz } catch { return 'UTC' }
}
/** Local wall-clock parts of an instant in a zone. */
function partsIn(ms: number, tz: string) {
  const out: Record<string, number> = {}
  for (const p of formatter(tz).formatToParts(new Date(ms))) if (p.type !== 'literal') out[p.type] = Number(p.value)
  return out as { year: number; month: number; day: number; hour: number; minute: number; second: number }
}
/** The calendar day (YYYY-MM-DD) it is in a zone at an instant. */
export function dayKeyIn(ms: number, tz: string) {
  const p = partsIn(ms, tz)
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`
}
/** The instant at which the wall clock in `tz` reads `key` + `time`. */
export function zonedMs(key: string, time: string, tz: string) {
  const [y, m, d] = key.split('-').map(Number)
  const [hh, mm] = time.split(':').map(Number)
  const wall = Date.UTC(y, m - 1, d, hh, mm)
  const offsetAt = (instant: number) => { const p = partsIn(instant, tz); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(instant / 1000) * 1000 }
  const first = wall - offsetAt(wall)
  return wall - offsetAt(first) // second pass settles the zones whose offset changes (daylight saving) between the guess and the answer
}
const addDays = (key: string, n: number) => { const [y, m, d] = key.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10) }
/** A member's birthday in a given year (Feb 29 birthdays fall on Feb 28 in non-leap years). Same rule as the calendar UI. */
function birthdayKey(birthday: string, year: number) {
  const [, m, d] = birthday.split('-').map(Number)
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
  return `${year}-${pad(m)}-${pad(m === 2 && d === 29 && !leap ? 28 : d)}`
}
const fmtTime = (t: string) => { const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}:${pad(m)} ${h < 12 ? 'AM' : 'PM'}` }

type Item = { key: string; title: string; body: string; date: string; time: string | null }

export type ReminderRun = { subscriptions: number; due: number; sent: number; skipped: number; failed: number; removed: number }

export async function runReminders(now = Date.now(), db: ReturnType<typeof adminClient> = adminClient()): Promise<ReminderRun> {
  const run: ReminderRun = { subscriptions: 0, due: 0, sent: 0, skipped: 0, failed: 0, removed: 0 }
  if (!pushConfigured()) return run

  const { data: subRows, error: subError } = await db.from('push_subscriptions').select('id,user_id,endpoint,p256dh,auth,tz')
  if (subError) throw subError
  const subs = ((subRows ?? []) as SubscriptionRow[]).map(s => ({ ...s, tz: safeZone(s.tz) }))
  run.subscriptions = subs.length
  if (!subs.length) return run

  const { data: people, error: peopleError } = await db.from('profiles').select('id,name,birthday').eq('status', 'approved').limit(1000)
  if (peopleError) throw peopleError
  const approved = new Set((people ?? []).map(p => String(p.id)))

  // Every local day (yesterday, today, tomorrow) in any subscriber's zone, so late-night and overnight events work everywhere.
  const zones = [...new Set(subs.map(s => s.tz))]
  const dayKeys = new Set<string>()
  for (const tz of zones) { const today = dayKeyIn(now, tz); for (const n of [-1, 0, 1]) dayKeys.add(addDays(today, n)) }

  const { data: events, error: eventError } = await db.from('events').select('id,title,event_date,event_time,notes').eq('status', 'approved').in('event_date', [...dayKeys]).limit(500)
  if (eventError) throw eventError

  const itemsForDay = new Map<string, Item[]>()
  const push = (date: string, item: Item) => { const list = itemsForDay.get(date) ?? []; list.push(item); itemsForDay.set(date, list) }
  for (const e of events ?? []) {
    const time = e.event_time ? String(e.event_time).slice(0, 5) : null
    push(e.event_date, { key: `event-${e.id}`, title: e.title, body: [time ? fmtTime(time) : 'All day', e.notes].filter(Boolean).join(' · '), date: e.event_date, time })
  }
  for (const date of dayKeys) {
    for (const p of people ?? []) {
      if (!p.birthday || birthdayKey(String(p.birthday), Number(date.slice(0, 4))) !== date) continue
      push(date, { key: `birthday-${p.id}-${date}`, title: `${p.name}’s birthday`, body: `Let’s make ${String(p.name).split(' ')[0]}’s day a special one.`, date, time: null })
    }
  }

  type Due = { sub: SubscriptionRow; dedupeKey: string; title: string; body: string; tag: string }
  const due: Due[] = []
  for (const sub of subs) {
    if (!approved.has(String(sub.user_id))) continue
    const today = dayKeyIn(now, sub.tz)
    for (const date of [addDays(today, -1), today, addDays(today, 1)]) {
      for (const item of itemsForDay.get(date) ?? []) {
        const startsAt = zonedMs(item.date, item.time ?? '09:00', sub.tz)
        const endsAt = item.time ? startsAt + HOUR_MS : zonedMs(addDays(item.date, 1), '00:00', sub.tz)
        const phase = now >= startsAt - SOON_MS && now < startsAt ? 'soon' : now >= startsAt && now < Math.min(endsAt, startsAt + NOW_GRACE_MS) ? 'now' : null
        if (!phase) continue
        const mins = Math.max(1, Math.ceil((startsAt - now) / 60000))
        const key = `${item.key}:${startsAt}:${phase}`
        due.push({
          sub, dedupeKey: `${sub.id}:${key}`, tag: `circle-cal-${key}`,
          title: phase === 'soon' ? `Starting soon: ${item.title}` : `Happening now: ${item.title}`,
          body: phase === 'soon' ? `Starts in ${mins} ${mins === 1 ? 'minute' : 'minutes'}${item.body ? ` · ${item.body}` : ''}` : item.body || 'It’s on right now.',
        })
      }
    }
  }
  run.due = due.length

  if (due.length) {
    // Claim first: only rows this call actually inserted are ours to send, so overlapping runs never double-send.
    const { data: claimed, error: claimError } = await db.from('push_deliveries')
      .upsert(due.map(d => ({ dedupe_key: d.dedupeKey })), { onConflict: 'dedupe_key', ignoreDuplicates: true }).select('dedupe_key')
    if (claimError) throw claimError
    const mine = new Set((claimed ?? []).map(r => r.dedupe_key as string))
    const fresh = due.filter(d => mine.has(d.dedupeKey))
    run.skipped = due.length - fresh.length

    const failedKeys: string[] = []
    for (const d of fresh) {
      const result = await sendToSubscriptions([d.sub], { title: d.title, body: d.body, tag: d.tag, url: '/#calendar', target: 'calendar', kind: 'reminder' })
      run.sent += result.sent; run.failed += result.failed; run.removed += result.removed
      if (result.failed) failedKeys.push(d.dedupeKey) // transient error: release the claim so the next run retries (the window is 15+ minutes wide)
    }
    if (failedKeys.length) await db.from('push_deliveries').delete().in('dedupe_key', failedKeys)
  }

  // Housekeeping: a reminder is irrelevant after a day or two, so the dedupe table never grows.
  await db.from('push_deliveries').delete().lt('created_at', new Date(now - 3 * DAY_MS).toISOString())
  return run
}
