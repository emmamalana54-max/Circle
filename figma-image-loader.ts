'use client'

// Media is served by our own authenticated /circle-media route (or external URLs). For our own media we ask the route for a
// resized copy (`?w=`), so thumbnails are tens of KB instead of the multi-MB original. Everything else is passed through unchanged.
export default function imageLoader({ src, width }: { src: string; width?: number; quality?: number }) {
  if (width && src.startsWith('/circle-media/') && !src.includes('?')) return `${src}?w=${width}`
  return src
}
