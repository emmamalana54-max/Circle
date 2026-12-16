import 'server-only'
import { adminClient } from '@/lib/supabase/admin'
import { pushConfigured, sendPushToUsers } from '@/lib/push'
import { messageSnippet, type ChatKind } from '@/lib/chat-shared'

/**
 * Pushes an "X mentioned you" notification to the phones of the people a chat message mentions (everyone = the whole circle).
 * Call it inside Next's `after()` so it never delays or breaks sending the message. Never throws.
 */
export async function pushMentions(args: {
  messageId: string; authorId: string; authorName: string; kind: ChatKind; text: string; mentions: string[]; everyone: boolean
}) {
  try {
    if (!pushConfigured()) return
    let recipients = args.mentions
    if (args.everyone) {
      const { data, error } = await adminClient().from('profiles').select('id').eq('status', 'approved').limit(500)
      if (error) throw error
      recipients = (data ?? []).map(p => String(p.id))
    }
    recipients = [...new Set(recipients)].filter(id => id !== args.authorId)
    if (!recipients.length) return
    const snippet = messageSnippet({ kind: args.kind, text: args.text, unsent: false })
    await sendPushToUsers(recipients, {
      title: args.everyone ? `${args.authorName} mentioned everyone` : `${args.authorName} mentioned you`,
      body: snippet.length > 140 ? `${snippet.slice(0, 139)}…` : snippet,
      tag: `circle-chat-${args.messageId}`, // the same tag the in-page alert uses, so the two never show twice
      url: '/#group-chat', target: 'chat', kind: 'mention',
    })
  } catch (error) {
    console.error('[push] mention push failed', (error as Error)?.message ?? error)
  }
}
