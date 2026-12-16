'use client'

import { useCallback, useEffect, useState } from 'react'
import { THEME_EVENT, THEME_KEY, applyTheme, readTheme, type ThemePref } from '@/lib/theme'

/** The saved appearance choice (Light / Dark / System). Changing it applies immediately, is remembered in this browser, and syncs other open tabs. */
export function useTheme() {
  const [theme, setThemeState] = useState<ThemePref>('light') // starts on the default so the first client render matches the server, then restores the saved choice
  useEffect(() => {
    setThemeState(readTheme())
    const sync = () => setThemeState(readTheme())
    window.addEventListener(THEME_EVENT, sync); window.addEventListener('storage', sync)
    return () => { window.removeEventListener(THEME_EVENT, sync); window.removeEventListener('storage', sync) }
  }, [])
  const setTheme = useCallback((next: ThemePref) => {
    setThemeState(next)
    try { window.localStorage.setItem(THEME_KEY, next) } catch { /* the choice still applies for this visit */ }
    applyTheme(next)
    window.dispatchEvent(new Event(THEME_EVENT))
  }, [])
  return [theme, setTheme] as const
}
