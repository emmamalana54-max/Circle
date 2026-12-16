/**
 * Light / dark / system appearance. The choice lives in localStorage ("circle:theme") and is applied by adding the `dark` class to <html>,
 * which Tailwind's `dark:` variant (see styles.css) keys off. `themeInitScript` runs in <head> before the first paint, so a dark-mode
 * visitor never sees a white flash (light is the default for anyone who has not chosen), and it keeps "system" in step with the device while a tab is open.
 */
export type ThemePref = 'light' | 'dark' | 'system'
export const THEME_KEY = 'circle:theme'
export const THEME_EVENT = 'circle-theme'
export const THEMES: readonly ThemePref[] = ['light', 'dark', 'system']

export function readTheme(): ThemePref {
  try { const saved = window.localStorage.getItem(THEME_KEY); if (saved === 'light' || saved === 'dark' || saved === 'system') return saved } catch { /* storage can be blocked */ }
  return 'light' // light is the default; people can still pick Dark or System under Settings > Appearance
}
export function applyTheme(pref: ThemePref) {
  const dark = pref === 'dark' || (pref === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  const root = document.documentElement
  root.classList.toggle('dark', dark)
  root.dataset.theme = pref
  root.style.colorScheme = dark ? 'dark' : 'light'
}

/** Inline <head> script (kept dependency-free and in sync with readTheme / applyTheme above). */
export const themeInitScript = `(function(){var k='${THEME_KEY}',m=window.matchMedia('(prefers-color-scheme: dark)');function g(){try{var s=localStorage.getItem(k);if(s==='light'||s==='dark'||s==='system')return s}catch(e){}return'light'}function a(){var p=g(),d=p==='dark'||(p==='system'&&m.matches),r=document.documentElement;r.classList.toggle('dark',d);r.setAttribute('data-theme',p);r.style.colorScheme=d?'dark':'light'}a();m.addEventListener('change',a);window.addEventListener('storage',function(e){if(e.key===k)a()});window.addEventListener('${THEME_EVENT}',a)})()`
