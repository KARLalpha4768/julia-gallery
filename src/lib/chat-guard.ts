const MAX_MESSAGES = 20;
const MAX_MESSAGE_CHARS = 2000;

export type ChatMessage = { role: "user" | "assistant"; content: string };

/**
 * Keeps only user and assistant messages from the browser, so a visitor
 * can't send their own "system" instructions. Returns null if anything
 * is malformed or too long.
 */
export function cleanMessages(value: unknown): ChatMessage[] | null {
  if (!Array.isArray(value)) return null;
  const out: ChatMessage[] = [];
  for (const item of value.slice(-MAX_MESSAGES)) {
    if (!item || typeof item !== "object") return null;
    const { role, content } = item as { role?: unknown; content?: unknown };
    if ((role !== "user" && role !== "assistant") || typeof content !== "string") return null;
    if (content.length > MAX_MESSAGE_CHARS) return null;
    out.push({ role, content });
  }
  return out.length > 0 && out[out.length - 1].role === "user" ? out : null;
}
