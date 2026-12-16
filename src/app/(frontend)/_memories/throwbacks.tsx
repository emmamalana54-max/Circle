'use client'

import { useEffect, useState } from 'react'
import { Avatar, Icon, Photo, VideoThumb, button } from '../ui'
import type { Memory } from '../circle-types'
import type { ThrowbackState } from './use-throwbacks'

const DAY_MS = 86_400_000
const utc = (key: string) => { const [y, m, d] = key.split('-').map(Number); return Date.UTC(y, m - 1, d) }
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** "1 year ago", "6 months ago", "3 weeks ago"… from a memory's day to today (both YYYY-MM-DD). */
export function relativeTime(date: string, today: string) {
  const [y1, m1, d1] = date.split('-').map(Number)
  const [y2, m2, d2] = today.split('-').map(Number)
  const months = (y2 - y1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0)
  if (months >= 12) { const n = Math.floor(months / 12); return n === 1 ? '1 year ago' : `${n} years ago` }
  if (months >= 1) return months === 1 ? '1 month ago' : `${months} months ago`
  const days = Math.round((utc(today) - utc(date)) / DAY_MS)
  if (days >= 14) return `${Math.floor(days / 7)} weeks ago`
  if (days >= 2) return `${days} days ago`
  return days === 1 ? 'Yesterday' : 'Today'
}
const fullDate = (date: string) => new Date(`${date}T00:00:00Z`).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' })
const isVideo = (m?: Memory) => !!m?.file?.mimeType?.startsWith('video')

/** A memory's picture (or first-frame video thumbnail), filling whatever box it is put in. */
function Cover({ memory, className = '', eager = false, sizes }: { memory?: Memory; className?: string; eager?: boolean; sizes?: string }) {
  return isVideo(memory) ? <VideoThumb media={memory?.file} className={className} /> : <Photo media={memory?.file} className={className} eager={eager} sizes={sizes} />
}

const KICKER = { today: 'On this day', nearby: 'Around this day', rediscover: 'Rediscover this day' } as const
const NOTE = {
  today: (n: number) => (n === 1 ? 'One memory from this very day.' : `${n} memories from this very day.`),
  nearby: () => 'Nothing from exactly today, so here’s a day close to it.',
  rediscover: () => 'A day from the circle that’s worth another look.',
} as const

type Props = {
  tb: ThrowbackState
  signedIn: boolean
  /** Opens the viewer on `id`, stepping through `list` with ‹ ›. */
  onOpen: (list: Memory[], id: string) => void
  onHeart: (id: string) => void | Promise<void>
  onShare: () => void
}

/** Home page: the "On this day" spotlight plus a row of themed throwback cards. */
export function ThrowbackSection({ tb, signedIn, onOpen, onHeart, onShare }: Props) {
  const { data, loaded, error, today } = tb
  const spot = data?.spotlight
  const [pick, setPick] = useState(0)
  useEffect(() => { setPick(0) }, [spot?.date, spot?.kind])
  const empty = loaded && !error && !!data && !data.spotlight && !data.flashback && !data.random && !data.best

  return <section aria-labelledby="throwbacks-title" className="mb-2">
    <div className="mb-5 flex items-end justify-between gap-3">
      <div><h2 id="throwbacks-title" className="font-heading text-xl font-bold tracking-tight">Throwback memories</h2><p className="mt-1 text-sm text-[#6f7768] dark:text-[#A8A29E]">A little trip back in time with your favorite people.</p></div>
    </div>
    {!loaded ? <Skeleton /> : error && !data ? <div role="alert" className="rounded-2xl border border-dashed border-[#ccd4c1] dark:border-[#48443F] bg-white dark:bg-[#221F1D] px-5 py-10 text-center"><p className="text-sm text-[#6b7463] dark:text-[#A8A29E]">Couldn’t load your throwbacks.</p><button type="button" className={`${button} mt-4`} onClick={() => void tb.reload()}>Try again</button></div>
      : empty ? <div className="rounded-2xl border border-dashed border-[#ccd4c1] dark:border-[#48443F] bg-white dark:bg-[#221F1D] px-5 py-12 text-center"><Icon name="clock" className="mx-auto mb-3 h-8 w-8 text-[#788b67] dark:text-[#A8A29E]" /><h3 className="font-heading text-lg font-bold">Throwbacks start with a first memory.</h3><p className="mb-5 mt-2 text-sm text-[#6b7463] dark:text-[#A8A29E]">Share a few moments and, in time, they’ll come back to you here.</p>{signedIn && <button type="button" className={button} onClick={onShare}>Share your first memory</button>}</div>
      : <div className="space-y-5">
        {spot && <Spotlight kind={spot.kind} date={spot.date} list={spot.memories} index={Math.min(pick, spot.memories.length - 1)} onPick={setPick} today={today} onOpen={onOpen} onHeart={onHeart} />}
        <div className="grid gap-4 sm:[grid-template-columns:repeat(auto-fit,minmax(230px,1fr))]">
          {data?.flashback && <HighlightCard kicker="Flashback" title={`Flashback: ${data.flashback.title}`} sub={`${data.flashback.memories.length} ${data.flashback.memories.length === 1 ? 'memory' : 'memories'}${data.flashback.date ? ` · ${fullDate(data.flashback.date)}` : ' · from an album'}`} list={data.flashback.memories} onOpen={onOpen} />}
          {data?.random && <HighlightCard kicker="Random throwback" title="Random Throwback" sub={`${relativeTime(data.random.date, today)}${data.random.author ? ` · ${data.random.author.name}` : ''}`} list={[data.random]} onOpen={onOpen}
            action={<button type="button" onClick={() => void tb.shuffle()} disabled={tb.shuffling} aria-label="Shuffle: show another random throwback" className="absolute right-3 top-3 z-10 inline-flex min-h-10 items-center gap-1.5 rounded-full bg-white/90 dark:bg-[#221F1D]/90 px-3.5 text-xs font-semibold text-[#a54432] dark:text-[#CC8C80] shadow-sm backdrop-blur transition hover:bg-white dark:hover:bg-[#221F1D] disabled:opacity-70"><Icon name="shuffle" className={`h-4 w-4 ${tb.shuffling ? 'animate-pulse' : ''}`} />Shuffle</button>} />}
          {data?.best && <HighlightCard kicker="Most loved" title={`Best of ${MONTHS[data.best.month - 1]}`} sub={`${data.best.memories.length} ${data.best.memories.length === 1 ? 'favorite' : 'favorites'} from past ${MONTHS[data.best.month - 1]}s`} list={data.best.memories} onOpen={onOpen} />}
        </div>
      </div>}
  </section>
}

function Skeleton() {
  return <div role="status" aria-label="Loading throwbacks" className="space-y-5">
    <div className="h-[340px] animate-pulse rounded-[22px] bg-[#eee8df] dark:bg-[#3B352C]" />
    <div className="grid gap-4 sm:grid-cols-3">{[0, 1, 2].map(i => <div key={i} className="h-44 animate-pulse rounded-2xl bg-[#eee8df] dark:bg-[#3B352C]" />)}</div>
  </div>
}

function Spotlight({ kind, date, list, index, onPick, today, onOpen, onHeart }: { kind: 'today' | 'nearby' | 'rediscover'; date: string; list: Memory[]; index: number; onPick: (i: number) => void; today: string; onOpen: Props['onOpen']; onHeart: Props['onHeart'] }) {
  const memory = list[index]
  if (!memory) return null
  const ago = relativeTime(date, today)
  const open = () => onOpen(list, String(memory.id))
  return <article aria-label={`${KICKER[kind]}: ${fullDate(date)}`} className="overflow-hidden rounded-[22px] border border-[#e2e6d9] dark:border-[#2E2A27] bg-white dark:bg-[#221F1D] md:grid md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
    <div className="relative">
      <button type="button" onClick={open} aria-label={`Open ${memory.description || 'this memory'} full screen`} className="group relative block aspect-[4/3] w-full cursor-zoom-in md:aspect-auto md:h-full md:min-h-[380px]">
        <Cover memory={memory} className="absolute inset-0 h-full w-full" eager sizes="(max-width: 768px) 100vw, 55vw" />
        <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/35 to-transparent" />
      </button>
      <span className="pointer-events-none absolute left-4 top-4 inline-flex items-center gap-2 rounded-full bg-white/90 dark:bg-[#221F1D]/90 px-3 py-1.5 text-xs font-semibold text-[#a54432] dark:text-[#CC8C80] backdrop-blur"><Icon name="clock" className="h-3.5 w-3.5" />{KICKER[kind]}</span>
      {list.length > 1 && <span className="pointer-events-none absolute right-4 top-4 rounded-full bg-black/45 px-2.5 py-1 text-xs font-medium tabular-nums text-white backdrop-blur-sm">{index + 1} / {list.length}</span>}
    </div>
    <div className="flex min-w-0 flex-col p-6 md:p-7">
      <div className="flex flex-wrap items-center gap-2"><span className="inline-flex items-center rounded-full bg-[#f9e6df] dark:bg-[#3F281F] px-3 py-1 text-xs font-semibold text-[#a54432] dark:text-[#CC8C80]">{ago}</span></div>
      <h3 className="mt-3 font-heading text-[26px] font-bold leading-tight tracking-[-0.8px] md:text-[28px]">{fullDate(date)}</h3>
      <p className="mt-1.5 text-sm text-[#6f7768] dark:text-[#A8A29E]">{NOTE[kind](list.length)}</p>
      <div className="mt-5 flex items-center gap-3"><Avatar person={memory.author} /><div className="min-w-0"><p className="truncate text-sm font-semibold">{memory.author?.name || 'Circle'}</p><p className="text-xs text-[#727b69] dark:text-[#A8A29E]">shared this memory</p></div></div>
      <p className={`mt-4 text-sm leading-relaxed ${memory.description ? 'line-clamp-4 break-words' : 'italic text-[#727b69] dark:text-[#A8A29E]'}`}>{memory.description || 'No caption, just a moment worth keeping.'}</p>
      {list.length > 1 && <ul aria-label="More from this day" className="mt-5 flex gap-2 overflow-x-auto pb-1">{list.slice(0, 8).map((m, i) => <li key={String(m.id)} className="shrink-0"><button type="button" aria-label={`Show ${m.description || `memory ${i + 1}`}`} aria-current={i === index ? 'true' : undefined} onClick={() => onPick(i)} className={`block overflow-hidden rounded-lg ring-offset-2 ${i === index ? 'ring-2 ring-[#d9715c]' : 'opacity-80 hover:opacity-100'}`}><Cover memory={m} className="h-12 w-12" sizes="48px" /></button></li>)}{list.length > 8 && <li className="flex shrink-0 items-center px-1 text-xs text-[#727b69] dark:text-[#A8A29E]">+{list.length - 8}</li>}</ul>}
      <div className="mt-auto flex flex-wrap items-center gap-3 pt-6">
        <button type="button" aria-label="Love this memory" onClick={() => void onHeart(String(memory.id))} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#e4e7de] dark:border-[#2E2A27] px-4 text-sm font-semibold text-[#a85540] dark:text-[#BF8576] hover:bg-[#f9e6df] dark:hover:bg-[#3F281F]"><Icon name="heart" className="h-4 w-4" />{memory.reactions ? memory.reactions : 'Love'}</button>
        <button type="button" onClick={open} className={button}>View memory<Icon name="arrow" className="h-4 w-4" /></button>
      </div>
    </div>
  </article>
}

function HighlightCard({ kicker, title, sub, list, onOpen, action }: { kicker: string; title: string; sub: string; list: Memory[]; onOpen: Props['onOpen']; action?: React.ReactNode }) {
  const cover = list[0]
  if (!cover) return null
  return <div className="group relative overflow-hidden rounded-2xl border border-[#e2e6d9] dark:border-[#2E2A27] bg-[#eee8df] dark:bg-[#3B352C]">
    <button type="button" onClick={() => onOpen(list, String(cover.id))} aria-label={`${title}. ${sub}. Open`} className="relative block h-48 w-full cursor-pointer text-left sm:h-52">
      <Cover memory={cover} className="absolute inset-0 h-full w-full transition-transform duration-500 group-hover:scale-[1.03]" sizes="(max-width: 640px) 100vw, 33vw" />
      <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />
      <span className="absolute inset-x-0 bottom-0 block p-4 text-white">
        <span className="block text-[11px] font-semibold uppercase tracking-[1.4px] text-white/80">{kicker}</span>
        <span className="mt-1 line-clamp-2 block font-heading text-lg font-bold leading-snug">{title}</span>
        <span className="mt-0.5 block truncate text-xs text-white/85">{sub}</span>
      </span>
    </button>
    {list.length > 1 && <span aria-hidden="true" className="pointer-events-none absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-black/45 px-2.5 py-1 text-xs font-medium tabular-nums text-white backdrop-blur-sm"><Icon name="photo" className="h-3.5 w-3.5" />{list.length}</span>}
    {action}
  </div>
}
