import { timingSafeEqual } from 'node:crypto'
import { runReminders } from '@/lib/push-reminders'
import { pushConfigured } from '@/lib/push'

/**
 * Scheduler endpoint: sends event / birthday reminders as push notifications. Call it every ~5 minutes.
 * Protected by CRON_SECRET (send it as `Authorization: Bearer <secret>`; Vercel Cron does this by itself when CRON_SECRET is set).
 * Not part of the member app, so it has no session; without a valid secret it does nothing.
 *
 *   curl -H "Authorization: Bearer $CRON_SECRET" https://your-site.com/push-cron
 */
export const dynamic = 'force-dynamic'
export const maxDuration = 60

const fail = (error: string, status: number) => Response.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } })

function authorised(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret) return 'unset' as const
  const given = request.headers.get('authorization') ?? ''
  const want = `Bearer ${secret}`
  const a = Buffer.from(given), b = Buffer.from(want)
  return a.length === b.length && timingSafeEqual(a, b) ? ('ok' as const) : ('bad' as const)
}

async function handle(request: Request) {
  const auth = authorised(request)
  if (auth === 'unset') return fail('CRON_SECRET is not set on the server.', 503)
  if (auth === 'bad') return fail('Unauthorized.', 401)
  if (!pushConfigured()) return fail('VAPID keys are not set on the server.', 503)
  try {
    return Response.json({ ok: true, ...(await runReminders()) }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('[push-cron]', error)
    return fail('Reminder run failed. Check the server logs (is the push migration applied?).', 500)
  }
}

export const GET = handle
export const POST = handle
