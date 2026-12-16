import { adminClient } from '@/lib/supabase/admin'
import { PROFILE_PUBLIC_COLUMNS, type ProfileRow } from '@/lib/session'
import { isValidDate, toMemory, toPerson } from '@/lib/circle-shared'

/**
 * "Throwback" highlights for the Home page (read-only; nothing here deletes, hides or limits what the Memories page shows).
 * The server picks a few curated groups of old memories, so the browser never has to load the whole library to find them:
 *
 *   spotlight  The memories from this calendar day in earlier years ("On this day"). When nothing matches today's exact date it falls
 *              back to the closest day on the calendar ("nearby"), and then to a day picked from the whole library ("rediscover").
 *   flashback  A past calendar event that has memories on its date (else an album), rotating daily.
 *   random     One older memory. `?throwbacks=random&exclude=<ids>` returns a different one each time (the Shuffle button).
 *   best       The most-loved memories from this month in earlier years (else the nearest earlier month that has any).
 */
type Row = Record<string, any>
type Db = ReturnType<typeof adminClient>
type Memory = ReturnType<typeof toMemory>
export type ThrowbackGroup = { title?: string; date?: string; memories: Memory[] }
export type Throwbacks = {
  spotlight: { kind: 'today' | 'nearby' | 'rediscover'; date: string; memories: Memory[] } | null
  flashback: { kind: 'event' | 'album'; title: string; date?: string; memories: Memory[] } | null
  random: Memory | null
  best: { month: number; memories: Memory[] } | null
}

const DAY = 86_400_000
const pad = (n: number) => String(n).padStart(2, '0')
const toMs = (key: string) => { const [y, m, d] = key.split('-').map(Number); return Date.UTC(y, m - 1, d) }
const toKey = (ms: number) => new Date(ms).toISOString().slice(0, 10)
const isLeap = (y: number) => y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0)
/** Today's month and day in another year (Feb 29 becomes Feb 28 in years that have no Feb 29). */
const sameDayIn = (year: number, month: number, day: number) => `${year}-${pad(month)}-${pad(month === 2 && day === 29 && !isLeap(year) ? 28 : day)}`
/** A number that is the same for the whole day, so "today's pick" doesn't change on every refresh. */
const dayHash = (key: string) => [...key].reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) >>> 0, 7)
const MAX_YEARS = 40
const SPOTLIGHT_MAX = 30
const FLASHBACK_MAX = 30

export async function throwbacks(params: URLSearchParams): Promise<Throwbacks | { memory: Memory | null }> {
  const serverToday = toKey(Date.now())
  const asked = params.get('today') ?? ''
  // The browser sends its own calendar day so "today" is right in every time zone; anything odd falls back to the server's day.
  const today = isValidDate(asked) && Math.abs(toMs(asked) - toMs(serverToday)) <= 2 * DAY ? asked : serverToday
  const [year, month, day] = today.split('-').map(Number)

  const db = adminClient()
  const profiles = await db.from('profiles').select(PROFILE_PUBLIC_COLUMNS).eq('status', 'approved').order('created_at').limit(200)
  if (profiles.error) throw profiles.error
  const people = new Map((profiles.data as ProfileRow[]).map(p => [p.id, toPerson(p)]))

  /** Rows -> UI memories, with heart counts for just these rows. */
  async function hydrate(rows: Row[]): Promise<Memory[]> {
    const hearts = new Map<string, number>()
    for (let i = 0; i < rows.length; i += 80) {
      const part = rows.slice(i, i + 80).map(r => r.id as string)
      const { data, error } = await db.from('reactions').select('memory_id').in('memory_id', part)
      if (error) throw error
      ;(data as Row[]).forEach(r => hearts.set(r.memory_id, (hearts.get(r.memory_id) ?? 0) + 1))
    }
    return rows.map(m => toMemory(m, people, hearts))
  }
  const newestFirst = (a: Row, b: Row) => String(b.date).localeCompare(String(a.date)) || String(b.created_at).localeCompare(String(a.created_at))

  async function onDate(date: string, max = SPOTLIGHT_MAX): Promise<Row[]> {
    const { data, error } = await db.from('memories').select('*').eq('date', date).order('created_at', { ascending: false }).limit(max)
    if (error) throw error
    return data as Row[]
  }

  // Memories older than a month are fair game for "random"; very young libraries fall back to anything before today.
  async function randomOne(exclude: string[]): Promise<Memory | null> {
    const cutoff = toKey(toMs(today) - 30 * DAY)
    for (const before of [cutoff, today]) {
      const { count, error } = await db.from('memories').select('id', { count: 'exact', head: true }).lt('date', before)
      if (error) throw error
      if (!count) continue
      for (let attempt = 0; attempt < 6; attempt++) {
        const at = Math.floor(Math.random() * count)
        const { data, error: rowError } = await db.from('memories').select('*').lt('date', before).order('date').order('id').range(at, at)
        if (rowError) throw rowError
        const row = (data as Row[])[0]
        if (row && (!exclude.includes(row.id) || count <= exclude.length)) return (await hydrate([row]))[0]
      }
    }
    return null
  }

  if (params.get('throwbacks') === 'random') {
    const exclude = (params.get('exclude') ?? '').split(',').filter(id => /^[0-9a-f-]{36}$/i.test(id)).slice(0, 200)
    return { memory: await randomOne(exclude) }
  }

  const first = await db.from('memories').select('date').lt('date', today).order('date').limit(1)
  if (first.error) throw first.error
  const earliest = (first.data as Row[])[0]?.date as string | undefined
  if (!earliest) return { spotlight: null, flashback: null, random: null, best: null }
  const years = Array.from({ length: year - Math.max(Number(earliest.slice(0, 4)), year - MAX_YEARS) + 1 }, (_, i) => year - i) // this year first

  // ---- Spotlight: this day in earlier years -> closest day on the calendar -> a day from anywhere in the library.
  async function spotlight(): Promise<Throwbacks['spotlight']> {
    const exact = years.filter(y => y < year).map(y => sameDayIn(y, month, day))
    if (exact.length) {
      const { data, error } = await db.from('memories').select('*').in('date', exact).order('date', { ascending: false }).order('created_at', { ascending: false }).limit(200)
      if (error) throw error
      const rows = data as Row[]
      if (rows.length) {
        const date = rows[0].date as string // the most recent year that has something
        return { kind: 'today', date, memories: await hydrate(rows.filter(r => r.date === date).slice(0, SPOTLIGHT_MAX)) }
      }
    }
    const WINDOW = 10
    const ranges = years.slice(0, 25).map(y => ({ lo: toKey(toMs(sameDayIn(y, month, day)) - WINDOW * DAY), hi: toKey(toMs(sameDayIn(y, month, day)) + WINDOW * DAY), at: toMs(sameDayIn(y, month, day)) }))
      .filter(r => r.lo < today)
    if (ranges.length) {
      const { data, error } = await db.from('memories').select('*').or(ranges.map(r => `and(date.gte.${r.lo},date.lte.${r.hi})`).join(',')).lt('date', today).limit(400)
      if (error) throw error
      const rows = data as Row[]
      if (rows.length) {
        const apart = (r: Row) => Math.min(...ranges.map(x => Math.abs(toMs(r.date) - x.at)))
        const best = [...rows].sort((a, b) => apart(a) - apart(b) || newestFirst(a, b))[0]
        return { kind: 'nearby', date: best.date, memories: await hydrate(rows.filter(r => r.date === best.date).slice(0, SPOTLIGHT_MAX)) }
      }
    }
    const { count, error } = await db.from('memories').select('id', { count: 'exact', head: true }).lt('date', today)
    if (error) throw error
    if (!count) return null
    const at = dayHash(today) % count
    const pick = await db.from('memories').select('date').lt('date', today).order('date').order('id').range(at, at)
    if (pick.error) throw pick.error
    const date = (pick.data as Row[])[0]?.date as string | undefined
    return date ? { kind: 'rediscover', date, memories: await hydrate(await onDate(date)) } : null
  }

  // ---- Flashback: a past event that has memories on its date, else an album. Rotates daily.
  async function flashback(): Promise<Throwbacks['flashback']> {
    const events = await db.from('events').select('title,event_date').eq('status', 'approved').lt('event_date', today).order('event_date', { ascending: false }).limit(80)
    // The events table is optional (older databases may not have its migration), so a failure here just means "no events".
    if (!events.error && events.data?.length) {
      const dates = [...new Set((events.data as Row[]).map(e => e.event_date as string))]
      const { data, error } = await db.from('memories').select('*').in('date', dates).order('created_at', { ascending: false }).limit(400)
      if (error) throw error
      const byDate = new Map<string, Row[]>()
      ;(data as Row[]).forEach(r => byDate.set(r.date, [...(byDate.get(r.date) ?? []), r]))
      const options = (events.data as Row[]).filter(e => byDate.has(e.event_date))
      if (options.length) {
        const ev = options[dayHash(today) % options.length]
        return { kind: 'event', title: ev.title as string, date: ev.event_date as string, memories: await hydrate(byDate.get(ev.event_date)!.slice(0, FLASHBACK_MAX)) }
      }
    }
    const albums = await db.from('albums').select('id,title').order('created_at', { ascending: false }).limit(100)
    if (albums.error || !albums.data?.length) return null
    const list = albums.data as Row[]
    for (let i = 0; i < Math.min(list.length, 6); i++) {
      const album = list[(dayHash(today) + i) % list.length]
      const { data, error } = await db.from('album_memories').select('memories!inner(*)').eq('album_id', album.id).limit(200)
      if (error) throw error
      const rows = ((data as Row[]) ?? []).map(r => r.memories as Row).filter(Boolean).sort(newestFirst).slice(0, FLASHBACK_MAX)
      if (rows.length) return { kind: 'album', title: album.title as string, memories: await hydrate(rows) }
    }
    return null
  }

  // ---- Best of this month: the most-loved memories taken in this month of earlier years (else the nearest earlier month with any).
  async function best(): Promise<Throwbacks['best']> {
    for (let back = 0; back < 12; back++) {
      const m = ((month - 1 - back + 12) % 12) + 1
      const ranges = years.slice(0, 25).map(y => ({ lo: `${y}-${pad(m)}-01`, hi: `${y}-${pad(m)}-${pad(new Date(Date.UTC(y, m, 0)).getUTCDate())}` })).filter(r => r.lo < today)
      if (!ranges.length) continue
      const { data, error } = await db.from('memories').select('*').or(ranges.map(r => `and(date.gte.${r.lo},date.lte.${r.hi})`).join(',')).lt('date', today).limit(300)
      if (error) throw error
      const rows = (data as Row[]).filter(r => Number(String(r.date).slice(5, 7)) === m)
      if (!rows.length) continue
      const all = await hydrate(rows)
      const top = all.sort((a, b) => b.reactions - a.reactions || String(b.date).localeCompare(String(a.date))).slice(0, 12)
      return { month: m, memories: top }
    }
    return null
  }

  // Each card is picked on its own, so one failing lookup leaves the others on screen. Only when every card fails is it an error.
  let failures = 0, firstError: unknown
  const safe = async <T,>(name: string, pick: () => Promise<T>): Promise<T | null> => {
    try { return await pick() } catch (error) { failures++; firstError ??= error; console.error(`[throwbacks] ${name} failed:`, error); return null }
  }
  const [spot, flash, rand, bestOf] = await Promise.all([safe('spotlight', spotlight), safe('flashback', flashback), safe('random', () => randomOne([])), safe('best', best)])
  if (failures === 4) throw firstError
  return { spotlight: spot, flashback: flash, random: rand, best: bestOf }
}
