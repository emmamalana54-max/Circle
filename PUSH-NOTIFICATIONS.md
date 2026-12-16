# Phone notifications (Web Push) for Circle

Circle now sends **real push notifications**: they pop up on a phone even when Circle is closed or the screen is locked, and tapping one opens the right page (the group chat for an @mention, the calendar for a reminder).

Before this change, alerts were created by the open web page (`new Notification()`), which can't work on phones: Android Chrome refuses it, iPhone Safari doesn't have it outside a Home Screen app, and nothing can run once the page is closed. Now the server pushes to a **service worker** (`public/sw.js`), and the worker shows the notification.

| Piece | File |
| --- | --- |
| Service worker (`push` → `showNotification`, `notificationclick`) | `public/sw.js` |
| Web App Manifest + icons (+ Android status-bar badge) | `public/manifest.webmanifest`, `public/icons/` |
| Manifest / iOS Home Screen / theme-colour tags, SW registration | `src/app/(frontend)/layout.tsx`, `_notifications/service-worker-register.tsx` |
| Permission flow + every state in plain words | `_notifications/use-notifications.ts`, `_notifications/notification-settings.tsx` |
| Subscribe / unsubscribe / test API | `src/app/(frontend)/push-api/route.ts`, `src/lib/push-client.ts` |
| Sending (VAPID, dead-subscription cleanup) | `src/lib/push.ts` |
| **@mention** pushes | `src/lib/push-mentions.ts`, called from `chat-api` (`send`, `edit`) |
| **Event / birthday reminder** pushes | `src/lib/push-reminders.ts`, `push-cron` route, `.github/workflows/push-reminders.yml` |
| Database tables | `supabase/migrations/20260108000000_push_notifications.sql` |

---

## One-time setup (about 15 minutes)

### 1. Install the new dependency
```
npm install
```
(`web-push` was added to `package.json`.)

### 2. Generate the VAPID keys
VAPID keys are the "ID card" that proves pushes come from your server.
```
npm run vapid
```
It prints four lines. Add them to `.env.local` **and** to Vercel → Project → Settings → Environment Variables (all environments), then **redeploy**:

| Variable | What it is |
| --- | --- |
| `VAPID_PUBLIC_KEY` | Public half. The browser subscribes with it. |
| `VAPID_PRIVATE_KEY` | Secret half. Server only. **Never** prefix with `NEXT_PUBLIC_`, never commit it. |
| `VAPID_SUBJECT` | `mailto:` an address you own (or your `https://` site URL). Apple rejects fake-looking subjects. |
| `CRON_SECRET` | Long random string that protects the reminder endpoint. |

Changing the VAPID keys later is safe: each phone quietly re-registers the next time Circle is opened.

### 3. Run the database migration
Supabase → SQL Editor → paste and run `supabase/migrations/20260108000000_push_notifications.sql` (locally: `npm run db:reset`). It creates `push_subscriptions` and `push_deliveries`, locked down like your other tables (server-only access).

### 4. Turn on the reminder scheduler
**@mention pushes need nothing else.** Event and birthday reminders must be triggered by something, because the website is not running when nobody has it open. Something has to call `GET /push-cron` every ~5 minutes. Pick one:

* **GitHub Actions (free, already included).** In your GitHub repo → Settings → Secrets and variables → Actions, add `SITE_URL` (e.g. `https://your-site.vercel.app`, no trailing slash) and `CRON_SECRET` (same value as on Vercel). The workflow `.github/workflows/push-reminders.yml` then runs every 5 minutes. GitHub sometimes starts runs a few minutes late; reminders have a 15-minute window, so that's fine. (Scheduled workflows pause after 60 days of no repo activity; click "Enable" if that happens.)
* **cron-job.org (free).** Create a job: URL `https://your-site/push-cron`, every 5 minutes, header `Authorization: Bearer <CRON_SECRET>`.
* **Vercel Pro only:** add a `vercel.json` with `{ "crons": [{ "path": "/push-cron", "schedule": "*/5 * * * *" }] }`. Do **not** add this on the free Hobby plan: Vercel rejects the deploy because Hobby crons can run only once a day.

Reminder rules (same as the in-app ones): "Starting soon" from 15 minutes before an approved event, "Happening now" for the first 30 minutes after, plus birthdays (all-day items count from 9:00). Each device gets each reminder once, in **its own time zone** (the calendar stores times without a zone and every viewer sees them in their own).

---

## Testing on a real phone

Push **only works over HTTPS** (or `localhost`). A plain `http://192.168.x.x:3000` address on your Wi-Fi will *not* work; the app will tell you so.

**Easiest: use the deployed Vercel site** (it's https). Otherwise, for local development:
* **Android + USB:** enable USB debugging, open `chrome://inspect/#devices` on your computer, tick "Port forwarding" `3000 → localhost:3000`, then open `http://localhost:3000` on the phone. To the phone that *is* localhost, so push works.
* **Tunnel:** `cloudflared tunnel --url http://localhost:3000` (or ngrok), open the `https://…` address on the phone, and start dev with `ALLOWED_DEV_ORIGINS=*.trycloudflare.com npm run dev` (use your tunnel's domain).

### Android (Chrome)
1. Open the site, sign in. *(Optional but recommended: Chrome menu ⋮ → **Install app** / Add to Home screen. Installed apps get their own notification category and are less likely to be put to sleep.)*
2. Avatar → Settings → **Browser notifications** → tap **Allow** → accept Chrome's prompt.
3. Tap **Send a test notification**. Lock the phone first if you want to see it on the lock screen.
4. **Make it drop down from the top** (see "Banners" below).

### iPhone / iPad (needs iOS/iPadOS 16.4 or newer)
1. In **Safari**: Share button → **Add to Home Screen** → Add.
2. Open Circle **from the Home Screen icon** (not from Safari) and sign in. *(In a Safari tab, iOS offers no notification support at all; Circle shows these steps in Settings.)*
3. Avatar → Settings → **Browser notifications** → **Allow** → tap Allow on iOS's prompt.
4. **Send a test notification**.

### Test the real triggers
* **@mention:** sign in as a second member on another device and post `@theirusername hello`. Close or lock the first phone first. It should buzz within seconds. `@everyone` notifies the whole circle (except the sender).
* **Event reminder:** as admin, create an event starting ~10 minutes from now (admin events are approved instantly). Within ~5 minutes of the scheduler running you'll get "Starting soon". To run it immediately:
  ```
  curl -H "Authorization: Bearer $CRON_SECRET" https://your-site/push-cron
  ```
  It replies with counts, e.g. `{"ok":true,"subscriptions":2,"due":1,"sent":1,"skipped":0,"failed":0,"removed":0}`. A second call right after shows `sent: 0` (already delivered, no repeats).

---

## Banners "like Messenger": what we control and what we don't

A website can ask for a prominent notification but **cannot force** the phone to show a heads-up banner: the operating system and the user's settings decide. What Circle does to get the best treatment: `urgency: high` on every push (otherwise Android can hold it for minutes while dozing), `renotify: true` + a unique `tag` (a new alert buzzes again instead of silently replacing the last one), vibration, `icon`, an Android `badge`, and `data.url` so a tap opens the right page.

* **Android:** Settings → Apps → *Circle* (if installed) or *Chrome* → Notifications → the Circle / Sites category → set it to **Alerting** and turn on **Pop on screen** / "Show as banner". (Names vary slightly by brand.) Also check Do Not Disturb isn't on.
* **iPhone:** Settings → Notifications → **Circle** → Allow Notifications on, **Immediate Delivery** (not "Scheduled Summary"), Lock Screen / Notification Center / **Banners** ticked, Banner Style *Temporary* or *Persistent*. A Focus mode (e.g. Do Not Disturb) silences them.

The app also shows this tip in Settings on Android once notifications are on.

If you're *already looking at Circle*, a push is skipped on Android/desktop because the in-app toast already told you (it would be a duplicate). iPhone always shows it: Apple cancels a site's push permission if pushes arrive without a visible notification.

---

## Troubleshooting

| Symptom | Likely cause / fix |
| --- | --- |
| Settings says "Not available" and mentions Home Screen | iPhone in a Safari tab. Add to Home Screen and open from there. |
| Says it needs a secure connection | You're on `http://` over the network. Use the https site, a tunnel, or USB port-forwarding. |
| "Blocked by your browser" | Permission was denied once. Circle shows phone-specific steps; un-block it in the phone's site/app settings, reload. Websites can't re-prompt after a denial. |
| Allowed, but "only while Circle is open" | The server has no VAPID keys. Set them on Vercel and **redeploy** (env vars only apply to new deployments). |
| Test works, mentions don't | The sender mentioned `@username` exactly (usernames, not display names). Check Vercel function logs for `[push]` lines. |
| Reminders never arrive | Scheduler not set up. Run the `curl` above. `401` = wrong `CRON_SECRET`; `503` = a variable is missing on the server; `500` = migration not applied. |
| Phone gets a test but is slow/late | Battery saver / "optimize battery" for Chrome or Circle. Exempt it. |
| Notifications stopped after a long time | The browser dropped the subscription. Open Circle once; it re-registers itself. |

### Privacy and shared phones
A subscription belongs to one person on one device. Signing out of Circle removes that phone's subscription, so the next person to use it won't receive the previous person's alerts. Turning the Settings switch off does the same. Dead or expired subscriptions are deleted automatically when the push service reports them gone.
