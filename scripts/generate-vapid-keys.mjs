// Prints a fresh VAPID key pair for Web Push. Run once:  npm run vapid
// Put the values in .env.local (local) and in Vercel -> Settings -> Environment Variables (production).
// Keep VAPID_PRIVATE_KEY secret. If you ever change the keys, every phone has to tap "Allow notifications" again.
import { generateVAPIDKeys } from 'web-push'

const { publicKey, privateKey } = generateVAPIDKeys()
console.log(`
VAPID_PUBLIC_KEY=${publicKey}
VAPID_PRIVATE_KEY=${privateKey}
VAPID_SUBJECT=mailto:you@example.com
CRON_SECRET=${globalThis.crypto.randomUUID().replaceAll('-', '')}${globalThis.crypto.randomUUID().replaceAll('-', '')}
`)
