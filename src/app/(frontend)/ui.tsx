'use client'

import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode, type TouchEvent as ReactTouchEvent } from 'react'
import Image from 'next/image'
import type { Media, Memory, Person, RecordID } from './circle-types'

export type IconName = 'home' | 'photo' | 'chat' | 'calendar' | 'users' | 'settings' | 'plus' | 'search' | 'bell' | 'arrow' | 'heart' | 'download' | 'close' | 'lock' | 'send' | 'chevron' | 'grid' | 'menu' | 'album' | 'trash' | 'edit' | 'back' | 'reply' | 'mic' | 'stop' | 'play' | 'pause' | 'smile' | 'pin' | 'more' | 'poll' | 'check' | 'at' | 'copy' | 'down' | 'viewSmall' | 'viewMedium' | 'viewLarge' | 'sort' | 'shuffle' | 'clock' | 'sun' | 'moon' | 'monitor'
export function Icon({ name, className = '' }: { name: IconName; className?: string }) {
  const paths: Record<IconName, ReactNode> = {
    home: <><path d="m3 10 9-7 9 7v10H3Z" /><path d="M9 20v-7h6v7" /></>,
    photo: <><rect x="3" y="3" width="18" height="18" rx="4" /><circle cx="8" cy="8" r="1.5" /><path d="m3 17 5-5 4 4 4-6 5 7" /></>,
    chat: <path d="M21 11a9 9 0 0 1-9 9H4l-2 2V11a9 9 0 0 1 19 0Z" />,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M7 2v6m10-6v6M3 11h18m-14 4h2m4 0h2" /></>,
    users: <><circle cx="9" cy="7" r="3" /><path d="M3 21v-3a6 6 0 0 1 12 0v3m1-17a3 3 0 0 1 0 6m3 11v-4a5 5 0 0 0-2-4" /></>,
    settings: <><path d="m9 3-1 3-3 1-2 4 2 3v4l4 3 3-1 3 1 4-3v-4l2-3-2-4-3-1-1-3Z" /><circle cx="12" cy="12" r="3" /></>,
    plus: <path d="M12 5v14M5 12h14" />, search: <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 5 5" /></>,
    bell: <><path d="M5 17h14l-2-4V9A5 5 0 0 0 7 9v4Zm5 4h4" /></>,
    arrow: <path d="M4 12h16m-6-6 6 6-6 6" />, heart: <path d="M12 21 3 12C-3 5 7-1 12 6c5-7 15-1 9 6Z" />,
    download: <path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5" />, close: <path d="m6 6 12 12M6 18 18 6" />,
    lock: <><rect x="5" y="10" width="14" height="11" rx="3" /><path d="M8 10V6a4 4 0 0 1 8 0v4" /></>,
    send: <path d="m3 3 19 9-19 9 4-9Zm4 9h15" />, chevron: <path d="m9 5 7 7-7 7" />,
    grid: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></>,
    menu: <path d="M4 7h16M4 12h16M4 17h16" />,
    album: <><rect x="3" y="6" width="15" height="15" rx="3" /><path d="M7 3h13a1 1 0 0 1 1 1v13" /><path d="m3 17 4-4 3 3 3-4 5 5" /></>,
    trash: <path d="M4 7h16M10 11v6m4-6v6M6 7l1 13h10l1-13M9 7V4h6v3" />,
    edit: <path d="M4 20h4L19 9l-4-4L4 16Zm9.5-13.5 4 4" />,
    back: <path d="m15 5-7 7 7 7" />, down: <path d="m6 9 6 6 6-6" />, check: <path d="m5 12 5 5 9-10" />,
    reply: <><path d="M9 14 4 9l5-5" /><path d="M4 9h10a6 6 0 0 1 6 6v3" /></>,
    mic: <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></>,
    stop: <rect x="6" y="6" width="12" height="12" rx="2" />, play: <path d="M8 4.5v15l12-7.5Z" />, pause: <path d="M8 5v14M16 5v14" />,
    smile: <><circle cx="12" cy="12" r="9" /><path d="M8 14s1.5 2.5 4 2.5S16 14 16 14M9 9.5h.01M15 9.5h.01" /></>,
    pin: <path d="M9 3h6l-1 6 3 3v2H7v-2l3-3Zm3 11v7" />,
    more: <><circle cx="5" cy="12" r="1.2" /><circle cx="12" cy="12" r="1.2" /><circle cx="19" cy="12" r="1.2" /></>,
    poll: <path d="M4 20V10m6 10V4m6 16v-7m4 7H2" />,
    at: <><circle cx="12" cy="12" r="4" /><path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 8" /></>,
    viewSmall: <><rect x="3" y="3" width="4.5" height="4.5" /><rect x="9.75" y="3" width="4.5" height="4.5" /><rect x="16.5" y="3" width="4.5" height="4.5" /><rect x="3" y="9.75" width="4.5" height="4.5" /><rect x="9.75" y="9.75" width="4.5" height="4.5" /><rect x="16.5" y="9.75" width="4.5" height="4.5" /><rect x="3" y="16.5" width="4.5" height="4.5" /><rect x="9.75" y="16.5" width="4.5" height="4.5" /><rect x="16.5" y="16.5" width="4.5" height="4.5" /></>,
    viewMedium: <><rect x="3" y="3" width="8" height="8" rx="1" /><rect x="13" y="3" width="8" height="8" rx="1" /><rect x="3" y="13" width="8" height="8" rx="1" /><rect x="13" y="13" width="8" height="8" rx="1" /></>,
    viewLarge: <><rect x="3" y="3" width="18" height="11" rx="2" /><path d="M3 18h18M3 21h11" /></>,
    sort: <path d="M7 4v16m0 0-3-3m3 3 3-3M17 20V4m0 0-3 3m3-3 3 3" />,
    shuffle: <><path d="M2 18h1.4c1.3 0 2.5-.6 3.3-1.7l6.1-8.6c.7-1.1 2-1.7 3.3-1.7H22" /><path d="m18 2 4 4-4 4" /><path d="M2 6h1.9c1.5 0 2.9.9 3.6 2.2" /><path d="M22 18h-5.9c-1.3 0-2.6-.7-3.3-1.8l-.5-.8" /><path d="m18 14 4 4-4 4" /></>,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>,
    moon: <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />,
    monitor: <><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" /></>,
    copy: <><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /></>,
  }
  return <svg aria-hidden="true" className={`h-5 w-5 shrink-0 ${className}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>
}
/** Lazy by default: a long feed must not download every photo at once. Pass `eager` for the one image at the top of the page. */
export function Photo({ media, className = '', eager = false, sizes = '(max-width: 800px) 90vw, 40vw' }: { media?: Media; className?: string; eager?: boolean; sizes?: string }) {
  const [failed, setFailed] = useState(false)
  return <div className={`relative overflow-hidden bg-[#eee8df] dark:bg-[#3B352C] ${className}`}>{media?.url && !failed ? <Image src={media.url} alt={media.alt || 'A shared memory'} fill loading={eager ? 'eager' : 'lazy'} sizes={sizes} className="object-cover" onError={() => setFailed(true)} /> : <div className="flex h-full items-center justify-center text-[#846c5c] dark:text-[#AD9D92]"><Icon name="photo" className="h-9 w-9" /></div>}</div>
}
/** `0:14`, `12:05`, or `1:02:03` for long clips. */
function formatDuration(total: number) {
  const s = Math.max(0, Math.round(total)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`
}
/**
 * Cover for a video memory: the stored thumbnail/poster if there is one, otherwise the browser's own first frame
 * (`#t=0.1`, metadata only). Shows a skeleton while loading, a frosted play button, a duration pill, and plays a muted
 * looping preview while a mouse hovers it (touch and keyboard users never trigger it).
 */
export function VideoThumb({ media, className = '', compact = false }: { media?: Media; className?: string; compact?: boolean }) {
  const ref = useRef<HTMLVideoElement>(null)
  const [ready, setReady] = useState(false), [failed, setFailed] = useState(false), [coverFailed, setCoverFailed] = useState(false)
  const [duration, setDuration] = useState<number | null>(null), [playing, setPlaying] = useState(false)
  const url = media?.url
  const cover = !coverFailed ? media?.thumbnailUrl || media?.poster || (url?.startsWith('/circle-media/') && !url.includes('?') ? `${url}?w=640` : undefined) : undefined
  // With a still image to show, the video itself is only downloaded once a mouse hovers it.
  const [wanted, setWanted] = useState(false)
  // A cached video can finish loading before React attaches its handlers.
  useEffect(() => {
    const v = ref.current
    if (!v) return
    if (v.readyState >= 1 && Number.isFinite(v.duration)) setDuration(v.duration)
    if (v.readyState >= 2) setReady(true)
  }, [url, wanted, coverFailed])
  useEffect(() => { if (wanted) ref.current?.play().then(() => setPlaying(true)).catch(() => {}) }, [wanted])
  function enter(e: ReactPointerEvent) {
    const v = ref.current
    if (e.pointerType !== 'mouse' || failed) return
    setWanted(true)
    if (!v) return
    v.muted = true
    v.play().then(() => setPlaying(true)).catch(() => {})
  }
  function leave() {
    const v = ref.current
    if (!v) return
    v.pause()
    try { v.currentTime = 0.1 } catch { /* metadata not loaded yet */ }
    setPlaying(false)
  }
  const pad = compact ? 'bottom-1 right-1 px-1 text-[9px]' : 'bottom-2 right-2 px-2 py-0.5 text-xs'
  return <div className={`relative overflow-hidden bg-[#e9ede3] dark:bg-[#36322F] ${className}`} onPointerEnter={enter} onPointerLeave={leave}>
    {url && !failed && <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {cover && <img src={cover} alt="" loading="lazy" draggable={false} onError={() => setCoverFailed(true)} className="absolute inset-0 h-full w-full object-cover" />}
      {(!cover || wanted) && <video ref={ref} src={`${url}#t=0.1`} preload="metadata" muted loop playsInline aria-hidden="true" tabIndex={-1}
        onLoadedMetadata={e => { const d = e.currentTarget.duration; if (Number.isFinite(d)) setDuration(d) }}
        onLoadedData={() => setReady(true)} onError={() => setFailed(true)}
        className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-200 ${cover && !playing ? 'opacity-0' : ready ? 'opacity-100' : 'opacity-0'}`} />}
      {!ready && !cover && <div aria-hidden="true" className="absolute inset-0 animate-pulse bg-gradient-to-br from-[#e1e7d9] dark:from-[#3D3935] via-[#eef1e9] dark:via-[#322E2B] to-[#e1e7d9] dark:to-[#3D3935]" />}
    </>}
    <span aria-hidden="true" className={`absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white transition-opacity duration-200 ${compact ? 'h-7 w-7' : 'h-12 w-12'} ${playing ? 'opacity-0' : 'opacity-100'}`}><Icon name="play" className={compact ? 'h-3.5 w-3.5' : 'h-5 w-5'} /></span>
    {duration !== null && !failed && <span className={`absolute rounded-full bg-black/55 font-medium tabular-nums text-white ${pad}`}>{formatDuration(duration)}</span>}
  </div>
}
export function Avatar({ person, small = false, tiny = false }: { person?: Person | null; small?: boolean; tiny?: boolean }) {
  return <div className={`flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#f4ddd0] dark:bg-[#483226] font-semibold text-[#805240] dark:text-[#C9ADA2] ${tiny ? 'h-6 w-6 text-[10px]' : small ? 'h-8 w-8 text-xs' : 'h-10 w-10 text-sm'}`}>{person?.avatar?.url ? <Photo media={person.avatar} sizes="48px" className="h-full w-full" /> : (person?.name || 'Your circle').split(' ').map(n => n[0]).slice(0, 2).join('')}</div>
}
export function Modal({ title, children, close }: { title: string; children: ReactNode; close: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const previous = document.activeElement as HTMLElement
    ref.current?.querySelector<HTMLElement>('button,input')?.focus()
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape') close()
      if (e.key === 'Tab') {
        const nodes = ref.current?.querySelectorAll<HTMLElement>('button,input,textarea,a,select')
        if (!nodes?.length) return
        const first = nodes[0], last = nodes[nodes.length - 1]
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
        if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
      }
    }
    document.addEventListener('keydown', key)
    return () => { document.removeEventListener('keydown', key); previous?.focus() }
  }, [close])
  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#242321]/40 p-4 backdrop-blur-sm" onMouseDown={e => { if (e.target === e.currentTarget) close() }}><div ref={ref} role="dialog" aria-modal="true" aria-labelledby="dialog-title" className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl bg-white dark:bg-[#221F1D] p-7 shadow-xl"><div className="mb-6 flex items-center justify-between"><h2 id="dialog-title" className="font-heading text-2xl font-bold">{title}</h2><button aria-label="Close dialog" className="flex h-11 w-11 items-center justify-center rounded-full bg-stone-100 dark:bg-[#2E2A27]" onClick={close}><Icon name="close" /></button></div>{children}</div></div>
}
/** Full-screen viewer: dark overlay, whole photo visible (object-contain), × / backdrop / Esc to close, ‹ › / arrow keys / swipe to move between items. */
export function Lightbox({ memory, close, onDelete, deleting = false, position, onPrev, onNext, preload = [] }: { memory: Memory; close: () => void; onDelete?: () => void; deleting?: boolean; position?: { index: number; total: number }; onPrev?: () => void; onNext?: () => void; preload?: string[] }) {
  const ref = useRef<HTMLDivElement>(null)
  const closeBtn = useRef<HTMLButtonElement>(null)
  const nav = useRef({ onPrev, onNext })
  const touch = useRef<{ x: number; y: number } | null>(null)
  const [failedId, setFailedId] = useState<RecordID | null>(null)
  const file = memory.file
  const video = !!file?.mimeType?.startsWith('video')
  const failed = failedId === memory.id
  const backdrop = (e: ReactMouseEvent) => { if (e.target === e.currentTarget) close() }
  // The key handler below is registered once; this keeps it pointed at the latest prev / next.
  useEffect(() => { nav.current = { onPrev, onNext } })
  // Warm the cache for the neighbouring photos so ‹ › feels instant.
  const preloadKey = preload.join('|')
  useEffect(() => { preloadKey.split('|').filter(Boolean).forEach(url => { new window.Image().src = url }) }, [preloadKey])
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    closeBtn.current?.focus()
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape') { e.preventDefault(); close(); return }
      if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !(e.target instanceof HTMLVideoElement)) {
        const go = e.key === 'ArrowLeft' ? nav.current.onPrev : nav.current.onNext
        if (go) { e.preventDefault(); go() }
        return
      }
      if (e.key !== 'Tab') return
      const nodes = ref.current?.querySelectorAll<HTMLElement>('button:not(:disabled),a[href],video')
      if (!nodes?.length) return
      const first = nodes[0], last = nodes[nodes.length - 1]
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', key)
    return () => { document.body.style.overflow = overflow; document.removeEventListener('keydown', key); previous?.focus() }
  }, [close])
  function swipeEnd(e: ReactTouchEvent) {
    const start = touch.current; touch.current = null
    if (!start || e.target instanceof HTMLVideoElement) return
    const dx = e.changedTouches[0].clientX - start.x, dy = e.changedTouches[0].clientY - start.y
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return
    if (dx < 0) onNext?.(); else onPrev?.()
  }
  const when = memory.date ? new Date(memory.date).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }) : ''
  const actionClass = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-white/10 px-4 text-sm font-semibold text-white transition hover:bg-white/20 disabled:opacity-50'
  const arrowClass = 'absolute top-1/2 z-10 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur transition hover:bg-white/30 sm:h-14 sm:w-14'
  return <div ref={ref} role="dialog" aria-modal="true" aria-label={memory.description || 'Shared memory'} className="fixed inset-0 z-[60] flex flex-col bg-black/95 text-white" onClick={backdrop}>
    <div className="flex items-center gap-3 px-4 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-6" onClick={backdrop}>
      <Avatar person={memory.author} small />
      <div className="min-w-0"><p className="truncate text-sm font-semibold">{memory.author?.name || 'Circle'}</p>{when && <p className="text-xs text-white/70">{when}</p>}</div>
      <div className="ml-auto flex shrink-0 items-center gap-3">
        {position && position.total > 1 && <span aria-live="polite" className="text-sm tabular-nums text-white/80">{position.index + 1} / {position.total}</span>}
        <button ref={closeBtn} type="button" aria-label="Close photo" onClick={close} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/10 transition hover:bg-white/20"><Icon name="close" className="h-6 w-6" /></button>
      </div>
    </div>
    <div className="relative min-h-0 flex-1" onTouchStart={e => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY } }} onTouchEnd={swipeEnd}>
      <div className="absolute inset-0 flex items-center justify-center p-2 sm:p-6" onClick={backdrop}>
        {video && file?.url ? <video key={memory.id} controls autoPlay playsInline src={file.url} className="max-h-full max-w-full object-contain" />
          : file?.url && !failed ? /* eslint-disable-next-line @next/next/no-img-element */ <img key={memory.id} src={file.url} alt={file.alt || memory.description || 'A shared memory'} draggable={false} onError={() => setFailedId(memory.id)} className="max-h-full max-w-full select-none object-contain" />
          : <div className="flex flex-col items-center gap-2 text-sm text-white/70"><Icon name="photo" className="h-10 w-10" />This photo couldn’t be loaded.</div>}
      </div>
      {onPrev && <button type="button" aria-label="Previous" title="Previous (←)" onClick={onPrev} className={`${arrowClass} left-2 sm:left-4`}><Icon name="chevron" className="h-6 w-6 rotate-180" /></button>}
      {onNext && <button type="button" aria-label="Next" title="Next (→)" onClick={onNext} className={`${arrowClass} right-2 sm:right-4`}><Icon name="chevron" className="h-6 w-6" /></button>}
    </div>
    <div className="flex flex-wrap items-end justify-between gap-3 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 sm:px-6" onClick={backdrop}>
      {memory.description ? <p className="max-h-24 min-w-0 max-w-2xl flex-1 basis-60 overflow-y-auto whitespace-pre-wrap break-words text-sm leading-relaxed">{memory.description}</p> : <span className="flex-1" />}
      <div className="flex shrink-0 gap-2">
        {file?.url && <a href={`${file.url}?download=1`} download className={actionClass}><Icon name="download" className="h-4 w-4" />Download</a>}
        {onDelete && <button type="button" disabled={deleting} onClick={onDelete} className={`${actionClass} !bg-[#df705a]/25 text-[#ffd9d0] hover:!bg-[#df705a]/40`}><Icon name="trash" className="h-4 w-4" />{deleting ? 'Deleting…' : 'Delete'}</button>}
      </div>
    </div>
  </div>
}
export const button = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#df705a] px-5 text-sm font-semibold text-[#231d19] transition hover:bg-[#d96049] focus-visible:ring-2'
export const input = 'min-h-11 w-full rounded-xl border border-[#e5e3de] dark:border-[#2E2A27] bg-white dark:bg-[#181615] px-3 py-2.5 text-sm dark:text-[#F5F2EE] dark:placeholder:text-[#78716C] focus:border-[#d7715e]'
