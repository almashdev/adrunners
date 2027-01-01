/** The key of the chat on this device. It goes when its person signs out, so the next person here starts a chat of their own. */
export const CHAT_KEY = 'adr_chat'
const ENDED = 'adr-chat-ended'
export function endChat(): void {
  try { localStorage.removeItem(CHAT_KEY) } catch { /* private mode */ }
  window.dispatchEvent(new Event(ENDED))
}
export function onChatEnd(run: () => void): () => void {
  window.addEventListener(ENDED, run)
  return () => window.removeEventListener(ENDED, run)
}
