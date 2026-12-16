@AGENTS.md

- Performance: grid images go through `figma-image-loader.ts`, which adds `?w=<px>` to `/circle-media/...` URLs; `serveMedia` then returns a resized WebP/JPEG thumbnail (sharp, falls back to the original) with `Cache-Control: immutable`. The media route uses `getMemberCached()` (60 s). Polls (shell, feeds) run every 15 s, pause while the tab is hidden, and skip `setState` when the response is unchanged. Fonts are self-hosted via `next/font` in `layout.tsx`.
