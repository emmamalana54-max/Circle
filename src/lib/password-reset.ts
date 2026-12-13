import 'server-only'
import { createHash, randomBytes } from 'node:crypto'
import { adminClient } from './supabase/admin'

const LIFETIME_MINUTES = 30
/** Minimum gap between emails to one account, so the form can't flood an inbox or use up the mail quota. */
const COOLDOWN_SECONDS = 60

export const hashResetToken = (token: string) => createHash('sha256').update(token).digest('hex')

/**
 * Where the emailed link points. Request headers are chosen by the caller, so trusting them in
 * production would let anyone email a member a real token on an attacker's domain. They are only
 * used in development, and only for localhost / private network addresses.
 */
export function resetBaseUrl(request: Request) {
  if (process.env.NODE_ENV !== 'production') {
    const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? ''
    if (/^(localhost|127\.0\.0\.1|\[::1\]|10(\.\d{1,3}){3}|192\.168(\.\d{1,3}){2}|172\.(1[6-9]|2\d|3[01])(\.\d{1,3}){2})(:\d{1,5})?$/.test(host)) {
      const proto = request.headers.get('x-forwarded-proto') === 'https' ? 'https' : 'http'
      return `${proto}://${host}`
    }
  }
  // NEXT_PUBLIC_SITE_URL is filled in by next.config.ts (your domain, else Vercel's production domain).
  const configured = process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'
  return configured.replace(/\/+$/, '')
}

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)

async function sendMail(message: { to: string; subject: string; html: string; text: string }) {
  const url = process.env.GOOGLE_APPS_SCRIPT_MAIL_URL
  const secret = process.env.GOOGLE_APPS_SCRIPT_SECRET
  if (!url || !secret) throw new Error('Set GOOGLE_APPS_SCRIPT_MAIL_URL and GOOGLE_APPS_SCRIPT_SECRET.')

  const res = await fetch(url, {
    method: 'POST',
    redirect: 'follow', // Apps Script answers through a redirect
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ secret, ...message }),
    signal: AbortSignal.timeout(20_000),
  })
  // Apps Script returns HTTP 200 even for failures (and an HTML sign-in page if access is wrong).
  const result = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null
  if (!res.ok || !result?.ok) {
    throw new Error(`Mail script failed (HTTP ${res.status}): ${result?.error ?? 'no JSON reply; check the deployment URL and "Who has access: Anyone"'}`)
  }
}

/** Creates a token and emails the link. Does nothing if no account has this email. */
export async function sendPasswordReset(email: string, baseUrl: string) {
  const db = adminClient()
  const { data: user, error } = await db.from('profiles').select('id,email,name').eq('email', email).maybeSingle()
  if (error) throw error
  if (!user) return

  const since = new Date(Date.now() - COOLDOWN_SECONDS * 1000).toISOString()
  const recent = await db.from('password_reset_tokens').select('id').eq('user_id', user.id).is('used_at', null).gt('created_at', since).limit(1)
  if (recent.error) throw recent.error
  if (recent.data?.length) return

  const removed = await db.from('password_reset_tokens').delete().eq('user_id', user.id).is('used_at', null)
  if (removed.error) throw removed.error

  const token = randomBytes(32).toString('hex')
  const tokenHash = hashResetToken(token)
  const inserted = await db.from('password_reset_tokens').insert({
    user_id: user.id,
    token_hash: tokenHash,
    expires_at: new Date(Date.now() + LIFETIME_MINUTES * 60_000).toISOString(),
  })
  if (inserted.error) throw inserted.error

  const link = `${baseUrl}/login?reset_token=${token}`
  try {
    await sendMail({
      to: user.email,
      subject: 'Reset your Circle password',
      text: `Hi ${user.name},\n\nReset your Circle password using this link (valid for ${LIFETIME_MINUTES} minutes, one use):\n${link}\n\nIf you didn't ask for this, you can ignore this email.`,
      html: `<div style="font-family:Arial,sans-serif;color:#30362f;max-width:480px">
<p>Hi ${escapeHtml(user.name)},</p>
<p>Use the button below to choose a new Circle password. The link works once and expires in ${LIFETIME_MINUTES} minutes.</p>
<p><a href="${escapeHtml(link)}" style="display:inline-block;background:#df705a;color:#231d19;font-weight:bold;text-decoration:none;padding:12px 20px;border-radius:12px">Reset password</a></p>
<p style="font-size:12px;color:#6b7562">If you didn't ask for this, you can ignore this email.</p>
</div>`,
    })
  } catch (mailError) {
    // Remove the unsent token so the cooldown doesn't block an immediate retry.
    await db.from('password_reset_tokens').delete().eq('token_hash', tokenHash)
    throw mailError
  }
}
