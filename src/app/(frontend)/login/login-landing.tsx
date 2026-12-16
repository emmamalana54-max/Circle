'use client'

import { useEffect, useState, type FormEvent } from 'react'
import PasswordInput from '../password-input'

type Portal = 'member' | 'admin'
type Mode = 'signin' | 'join'
type View = 'auth' | 'forgot' | 'reset'
type Me = { name: string; role: 'member' | 'admin'; status: string } | null

const HERO = 'https://images.unsplash.com/photo-1511632765486-a01980e01a18?w=1600&q=85'
const fieldBase = 'min-h-11 w-full rounded-xl border border-[#e0e3d8] dark:border-[#2E2A27] bg-white dark:bg-[#221F1D] px-3.5 py-2.5 text-sm text-[#30362f] dark:text-[#F5F2EE] placeholder:text-[#9aa092] dark:placeholder:text-[#9B948C] focus:border-[#d7715e]'
const field = `mt-1.5 ${fieldBase}`

function Logo({ light = false }: { light?: boolean }) {
  return (
    <a href="/login" aria-label="Circle" className="inline-flex items-center gap-2.5">
      <span className={`h-8 w-8 rounded-full border-[7px] ${light ? 'border-[#f4a593] dark:border-[#66362B]' : 'border-[#e9826b] dark:border-[#7C4539]'}`} />
      <span className={`font-heading text-[30px] font-extrabold tracking-[-1.5px] ${light ? 'text-white' : ''}`}>circle<span className={light ? 'text-[#f4a593]' : 'text-[#d56852] dark:text-[#C87160]'}>.</span></span>
    </a>
  )
}

export default function LoginLanding() {
  const [portal, setPortal] = useState<Portal>(() => (new URLSearchParams(window.location.search).get('portal') === 'admin' ? 'admin' : 'member'))
  const [mode, setMode] = useState<Mode>('signin')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [me, setMe] = useState<Me>(null)
  const [photoName, setPhotoName] = useState('')
  const [resetToken, setResetToken] = useState(() => new URLSearchParams(window.location.search).get('reset_token') ?? '')
  const [view, setView] = useState<View>(() => (new URLSearchParams(window.location.search).has('reset_token') ? 'reset' : 'auth'))
  const isAdmin = portal === 'admin'
  const joining = !isAdmin && mode === 'join'
  const primaryButton = `inline-flex min-h-12 w-full items-center justify-center rounded-xl text-sm font-semibold transition disabled:opacity-60 ${isAdmin ? 'bg-[#34432e] text-white hover:bg-[#2a3825]' : 'bg-[#df705a] text-[#231d19] hover:bg-[#d96049]'}`

  useEffect(() => {
    fetch('/auth-api').then(r => r.json()).then(r => setMe(r.user)).catch(() => {})
  }, [])

  function choosePortal(next: Portal) {
    setPortal(next); setMode('signin'); setError(''); setSuccess('')
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    form.set('action', joining ? 'register' : 'login')
    form.set('portal', portal)
    setBusy(true); setError(''); setSuccess('')
    try {
      const res = await fetch('/auth-api', { method: 'POST', body: form })
      const result = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(result.error || 'Please try again.')
      if (joining) {
        setSuccess(result.message || 'Registration received.')
        setMode('signin')
        ;(e.target as HTMLFormElement).reset?.()
        setPhotoName('')
      } else {
        window.location.assign(result.redirect || '/')
      }
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  function showView(next: View) {
    if (next !== 'reset') {
      const url = new URL(window.location.href)
      url.searchParams.delete('reset_token')
      window.history.replaceState(null, '', url)
      setResetToken('')
    }
    setView(next); setMode('signin'); setError(''); setSuccess('')
  }

  async function submitPassword(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    setError(''); setSuccess('')
    if (view === 'reset') {
      const password = String(form.get('password') || '').trim()
      if (password.length < 8) return setError('Your password must be at least 8 characters.')
      if (password !== String(form.get('confirmPassword') || '').trim()) return setError('The new passwords don’t match.')
      form.delete('confirmPassword')
      form.set('token', resetToken)
    }
    form.set('action', view === 'reset' ? 'reset-password' : 'forgot-password')
    setBusy(true)
    try {
      const res = await fetch('/auth-api', { method: 'POST', body: form })
      const result = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(result.error || 'Please try again.')
      if (view === 'reset') showView('auth')
      setSuccess(result.message)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function signOut() {
    const form = new FormData(); form.set('action', 'logout')
    await fetch('/auth-api', { method: 'POST', body: form })
    setMe(null)
  }

  return (
    <main className="grid min-h-screen bg-[#f8f9f6] dark:bg-[#181615] font-sans text-[#30362f] dark:text-[#F5F2EE] lg:grid-cols-[1.05fr_1fr]">
      {/* Hero */}
      <section aria-hidden={false} className="relative hidden min-h-screen overflow-hidden bg-[#435a4c] lg:block">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={HERO} alt="Friends watching the sun set over the ocean" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#182e29]/90 via-[#1b3028]/35 to-[#182e29]/25" />
        <div className="relative flex h-full flex-col justify-between p-12 text-white">
          <Logo light />
          <div className="max-w-md">
            <span className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/50 bg-[#20392c]/50 px-3 py-1.5 text-xs font-medium">Invite-only · Just us. Always.</span>
            <h2 className="font-heading text-[44px] font-semibold leading-[1.15] tracking-[-1.2px]">Same people.<br />A thousand stories.</h2>
            <p className="mt-4 text-base leading-relaxed text-white/90">A private corner of the internet for your favorite people. Photos, plans and the group chat, all in one happy place.</p>
          </div>
        </div>
      </section>

      {/* Form */}
      <section className="flex min-h-screen flex-col px-5 py-8 sm:px-10">
        <div className="lg:hidden"><Logo /></div>
        <div className="mx-auto flex w-full max-w-[440px] flex-1 flex-col justify-center py-10">
          <p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[1.5px] text-[#727b69] dark:text-[#A8A29E]"><span className={`h-1.5 w-1.5 rounded-full ${isAdmin ? 'bg-[#567047]' : 'bg-[#d3785e]'}`} />{isAdmin ? 'Admin portal' : 'Member portal'}</p>
          <h1 className="font-heading text-[32px] font-bold leading-tight tracking-[-1px]">
            {view === 'forgot' ? 'Forgot your password?' : view === 'reset' ? 'Choose a new password.' : isAdmin ? 'Manage the circle.' : joining ? 'There’s a place for you here.' : 'Welcome back to your circle.'}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#6b7562] dark:text-[#A8A29E]">
            {view === 'forgot' ? 'Enter your account email and we’ll send you a reset link.' : view === 'reset' ? 'Use at least 8 characters.' : isAdmin ? 'Approve new members and keep things tidy. Admin accounts only.' : joining ? 'We keep things personal. An admin will approve your request before you can sign in.' : 'Sign in to catch up with your favorite people.'}
          </p>

          {view !== 'auth' ? (
            <>
              <form key={view} onSubmit={submitPassword} className="mt-6 space-y-4">
                {view === 'forgot' ? (
                  <label className="block text-sm font-medium">Email address<input className={field} name="email" type="email" autoComplete="email" required maxLength={254} placeholder="you@example.com" /></label>
                ) : (
                  <>
                    <div>
                      <label htmlFor="new-password" className="block text-sm font-medium">New password</label>
                      <PasswordInput id="new-password" name="password" className={fieldBase} wrapperClassName="mt-1.5" minLength={8} maxLength={72} autoComplete="new-password" required />
                    </div>
                    <div>
                      <label htmlFor="confirm-password" className="block text-sm font-medium">Confirm password</label>
                      <PasswordInput id="confirm-password" name="confirmPassword" className={fieldBase} wrapperClassName="mt-1.5" minLength={8} maxLength={72} autoComplete="new-password" required />
                    </div>
                  </>
                )}
                {error && <p role="alert" className="rounded-xl border border-[#f0c9c0] dark:border-[#4C2F28] bg-[#fdf0ec] dark:bg-[#392018] px-4 py-3 text-sm text-[#9a3b28] dark:text-[#D79D91]">{error}</p>}
                {success && <p role="status" className="rounded-xl border border-[#cfdcc3] dark:border-[#45403C] bg-[#f0f5ea] dark:bg-[#2D3424] px-4 py-3 text-sm text-[#3f5a2f] dark:text-[#D8E4D1]">{success}</p>}
                <button disabled={busy} className={primaryButton}>
                  {busy ? 'One moment…' : view === 'forgot' ? 'Send reset link' : 'Reset password'}
                </button>
              </form>
              {view === 'reset' && (
                <button type="button" disabled={busy} className="mt-4 min-h-11 w-full text-sm font-medium text-[#9f4935] dark:text-[#CB9285]" onClick={() => showView('forgot')}>Request a new link</button>
              )}
              <button type="button" disabled={busy} className="mt-1 min-h-11 w-full text-sm font-medium text-[#9f4935] dark:text-[#CB9285]" onClick={() => showView('auth')}>Back to sign in</button>
            </>
          ) : (
            <>
            <div role="tablist" aria-label="Choose how to sign in" className="mt-7 grid grid-cols-2 gap-1 rounded-2xl bg-[#eceee5] dark:bg-[#35312E] p-1">
              {(['member', 'admin'] as const).map(p => (
                <button key={p} type="button" role="tab" aria-selected={portal === p} onClick={() => choosePortal(p)}
                  className={`min-h-11 rounded-xl text-sm font-semibold transition ${portal === p ? (p === 'admin' ? 'bg-[#34432e] text-white shadow-sm' : 'bg-white dark:bg-[#221F1D] text-[#a54432] dark:text-[#CC8C80] shadow-sm') : 'text-[#646b60] dark:text-[#B4AEA8] hover:text-[#30362f] dark:hover:text-[#F5F2EE]'}`}>
                  {p === 'member' ? 'Member' : 'Admin'}
                </button>
              ))}
            </div>

            {me && (
              <div role="status" className="mt-5 rounded-2xl border border-[#dfe5d5] dark:border-[#2E2A27] bg-white dark:bg-[#221F1D] p-4 text-sm">
                <p>Signed in as <strong>{me.name}</strong>.</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <a href={me.role === 'admin' && isAdmin ? '/admin' : '/'} className="inline-flex min-h-11 items-center rounded-xl bg-[#df705a] px-4 font-semibold text-[#231d19]">Continue</a>
                  {me.role === 'admin' && !isAdmin && <a href="/admin" className="inline-flex min-h-11 items-center rounded-xl border border-[#d9ddd0] dark:border-[#3F3B37] px-4 font-semibold">Admin dashboard</a>}
                  <button type="button" onClick={signOut} className="min-h-11 rounded-xl px-3 font-medium text-[#9f4935] dark:text-[#CB9285]">Not you? Sign out</button>
                </div>
              </div>
            )}

            <form onSubmit={submit} className="mt-6 space-y-4" noValidate={false}>
              {joining && (
                <>
                  <label className="block text-sm font-medium">Real name<input className={field} name="name" autoComplete="name" required maxLength={80} /></label>
                  <label className="block text-sm font-medium">Username<input className={field} name="username" autoComplete="username" required minLength={2} maxLength={40} pattern="[A-Za-z0-9_.\-]+" title="Letters, numbers, dots, dashes and underscores" /></label>
                  <label className="block text-sm font-medium">Profile picture
                    <input className={`${field} file:mr-3 file:rounded-lg file:border-0 file:bg-[#f4ddd0] dark:file:bg-[#483226] file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-[#805240] dark:file:text-[#C9ADA2]`} name="avatar" type="file" accept="image/jpeg,image/png,image/webp,image/gif" required onChange={e => setPhotoName(e.target.files?.[0]?.name ?? '')} />
                    <span className="mt-1 block text-xs font-normal text-[#657357] dark:text-[#B4AFA9]">{photoName || 'Choose an image up to 4 MB.'}</span>
                  </label>
                  <label className="block text-sm font-medium">Birthday<input className={field} name="birthday" type="date" min="1900-01-01" max={new Date().toISOString().slice(0, 10)} required /></label>
                </>
              )}
              <label className="block text-sm font-medium">Email address<input className={field} name="email" type="email" autoComplete="email" required placeholder="you@example.com" /></label>
              <div>
                <label htmlFor="password" className="block text-sm font-medium">Password</label>
                {/* key: remount (hide the password again) whenever the portal or sign-in / join mode changes */}
                <PasswordInput key={`${portal}-${mode}`} id="password" name="password" className={fieldBase} wrapperClassName="mt-1.5" minLength={joining ? 8 : undefined} autoComplete={joining ? 'new-password' : 'current-password'} required />
                {!joining && (
                  <div className="flex justify-end">
                    <button type="button" disabled={busy} onClick={() => showView('forgot')} className="min-h-11 text-sm font-medium text-[#9f4935] dark:text-[#CB9285]">Forgot password?</button>
                  </div>
                )}
              </div>

              {error && <p role="alert" className="rounded-xl border border-[#f0c9c0] dark:border-[#4C2F28] bg-[#fdf0ec] dark:bg-[#392018] px-4 py-3 text-sm text-[#9a3b28] dark:text-[#D79D91]">{error}</p>}
              {success && <p role="status" className="rounded-xl border border-[#cfdcc3] dark:border-[#45403C] bg-[#f0f5ea] dark:bg-[#2D3424] px-4 py-3 text-sm text-[#3f5a2f] dark:text-[#D8E4D1]">{success}</p>}

              <button disabled={busy} className={primaryButton}>
                {busy ? 'One moment…' : joining ? 'Request to join Circle' : isAdmin ? 'Sign in as admin' : 'Sign in'}
              </button>
            </form>

            {!isAdmin && (
              <button type="button" className="mt-4 min-h-11 w-full text-sm font-medium text-[#9f4935] dark:text-[#CB9285]" onClick={() => { setMode(joining ? 'signin' : 'join'); setError(''); setSuccess('') }}>
                {joining ? 'Already a member? Sign in' : 'New around here? Request to join'}
              </button>
            )}
            </>
          )}
        </div>
        <p className="text-center text-xs text-[#717b67] dark:text-[#A8A29E]">A little corner of the internet, just for us.</p>
      </section>
    </main>
  )
}
