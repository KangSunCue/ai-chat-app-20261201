export type ChatRole = "user" | "assistant";

export type ChatToolStatus = "running" | "done" | "error";

export type ChatToolCall = {
  id: string;
  server: string;
  name: string;
  arguments: Record<string, unknown>;
  status: ChatToolStatus;
  detail?: string;
};

export type ChatMessage = {
  id: string;
  role: ChatRole;
  content: string;
  tools?: ChatToolCall[];
  notes?: string[];
};

export type ChatRequestMessage = {
  role: ChatRole;
  content: string;
};

const MAX_MESSAGES = 40;
const MAX_CONTENT_LENGTH = 100000;

export function conversationForSend(
  messages: ChatMessage[],
  nextUser?: { id: string; content: string },
): ChatMessage[] {
  const kept: ChatMessage[] = [];
  for (const message of messages) {
    if (!message.content.trim()) continue;
    const previous = kept.at(-1);
    if (message.role === "user") {
      if (previous?.role === "user") kept[kept.length - 1] = message;
      else kept.push(message);
      continue;
    }
    if (previous?.role === "user") kept.push(message);
  }

  if (nextUser) {
    if (kept.at(-1)?.role === "user") kept.pop();
    kept.push({ id: nextUser.id, role: "user", content: nextUser.content });
  } else if (kept.at(-1)?.role === "assistant") {
    kept.pop();
  }

  return kept;
}

export function parseChatRequest(body: unknown): ChatRequestMessage[] | null {
  if (!body || typeof body !== "object" || !("messages" in body)) return null;

  const messages = (body as { messages: unknown }).messages;
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > MAX_MESSAGES) {
    return null;
  }

  const parsed: ChatRequestMessage[] = [];
  for (const message of messages) {
    if (!message || typeof message !== "object") return null;
    const role = (message as { role?: unknown }).role;
    const content = (message as { content?: unknown }).content;
    if ((role !== "user" && role !== "assistant") || typeof content !== "string") return null;
    const trimmed = content.trim();
    if (!trimmed || trimmed.length > MAX_CONTENT_LENGTH) return null;
    parsed.push({ role, content: trimmed });
  }

  if (parsed[0]?.role !== "user" || parsed.at(-1)?.role !== "user") return null;
  for (let index = 1; index < parsed.length; index += 1) {
    if (parsed[index]?.role === parsed[index - 1]?.role) return null;
  }

  return parsed;
}
