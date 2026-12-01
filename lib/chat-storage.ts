import type { ChatMessage } from "@/lib/chat-types"
import { browserSupabase } from "@/lib/supabase-client"

const STORAGE_KEY = "ai-chat-app:session"
const SAVE_FAILURE = "저장하지 못했습니다. 다시 시도해 주세요."
const EMPTY_MESSAGES: ChatMessage[] = []

type ToolRow = {
  id: string
  position: number
  server: string
  name: string
  arguments: unknown
  status: string
  detail: string | null
}

type MessageRow = {
  id: string
  position: number
  role: string
  content: string
  notes: string[] | null
  chat_tool_calls: ToolRow[] | null
}

let snapshot: ChatMessage[] = EMPTY_MESSAGES
let hydrated = false
let hydratePromise: Promise<void> | null = null
let pendingMessages: ChatMessage[] | null = null
let writing = false
let storageError: string | null = null
const listeners = new Set<() => void>()
const errorListeners = new Set<() => void>()

function parseStored(raw: string | null): ChatMessage[] {
  if (!raw) return EMPTY_MESSAGES
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return EMPTY_MESSAGES
    const messages = parsed.filter(isChatMessage).slice(-40)
    return messages.length > 0 ? messages : EMPTY_MESSAGES
  } catch {
    return EMPTY_MESSAGES
  }
}

function isChatMessage(value: unknown): value is ChatMessage {
  if (!value || typeof value !== "object") return false
  const message = value as Partial<ChatMessage>
  if (typeof message.id !== "string" || (message.role !== "user" && message.role !== "assistant")) return false
  if (typeof message.content !== "string") return false
  const tools = readTools(message.tools)
  const notes = readNotes(message.notes)
  if (message.role === "user") return message.content.trim().length > 0 && !tools && !notes
  if (!message.content.trim() && !tools && !notes) return false
  if (tools) message.tools = tools
  else delete message.tools
  if (notes) message.notes = notes
  else delete message.notes
  return true
}

function readNotes(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined
  const notes = value.filter((item) => typeof item === "string" && item.trim()).map((item) => item.slice(0, 200))
  return notes.length > 0 ? notes.slice(0, 8) : undefined
}

function readTools(value: unknown): ChatMessage["tools"] {
  if (!Array.isArray(value)) return undefined
  const tools = value.filter(isTool).slice(0, 12)
  return tools.length > 0 ? tools : undefined
}

function isTool(value: unknown): value is NonNullable<ChatMessage["tools"]>[number] {
  if (!value || typeof value !== "object") return false
  const tool = value as Partial<NonNullable<ChatMessage["tools"]>[number]>
  if (typeof tool.id !== "string" || typeof tool.server !== "string" || typeof tool.name !== "string") return false
  if (tool.status !== "running" && tool.status !== "done" && tool.status !== "error") return false
  if (!isJsonRecord(tool.arguments)) return false
  if (tool.detail !== undefined && typeof tool.detail !== "string") return false
  if (tool.status === "running") tool.status = "error"
  if (!tool.detail && tool.status === "error") tool.detail = "응답이 끝나기 전에 중단되었습니다."
  if (typeof tool.detail === "string") tool.detail = tool.detail.slice(0, 500)
  return true
}

function isJsonRecord(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false
  return Object.values(value).every(isJsonValue)
}

function isJsonValue(value: unknown): boolean {
  if (value === null || typeof value === "string" || typeof value === "number" || typeof value === "boolean") return true
  if (Array.isArray(value)) return value.every(isJsonValue)
  if (typeof value === "object") return Object.values(value).every(isJsonValue)
  return false
}

function storedMessages(messages: ChatMessage[]) {
  return messages
    .filter(
      (message) => message.content.trim().length > 0 || (message.tools?.length ?? 0) > 0 || (message.notes?.length ?? 0) > 0,
    )
    .slice(-40)
}

function emit() {
  for (const listener of listeners) listener()
}

function setStorageError(message: string | null) {
  if (storageError === message) return
  storageError = message
  for (const listener of errorListeners) listener()
}

function readLocal() {
  if (typeof window === "undefined") return null
  try {
    return localStorage.getItem(STORAGE_KEY)
  } catch {
    return null
  }
}

function removeLocal() {
  if (typeof window === "undefined") return
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    return
  }
}

function messagesFromRows(rows: MessageRow[]) {
  const raw = [...rows]
    .sort((left, right) => left.position - right.position)
    .map((row) => ({
      id: row.id,
      role: row.role,
      content: row.content,
      notes: row.notes ?? undefined,
      tools: [...(row.chat_tool_calls ?? [])]
        .sort((left, right) => left.position - right.position)
        .map((tool) => ({
          id: tool.id,
          server: tool.server,
          name: tool.name,
          arguments: tool.arguments,
          status: tool.status,
          detail: tool.detail ?? undefined,
        })),
    }))
  return parseStored(JSON.stringify(raw))
}

async function loadRemote(): Promise<ChatMessage[] | null> {
  const { data, error } = await browserSupabase()
    .from("chat_messages")
    .select("id, position, role, content, notes, chat_tool_calls(id, position, server, name, arguments, status, detail)")
    .order("position")
  if (error || !Array.isArray(data)) return null
  return messagesFromRows(data as MessageRow[])
}

async function writeMessages(messages: ChatMessage[]) {
  const { error } = await browserSupabase().rpc("replace_chat_session", { messages })
  return !error
}

async function persist(messages: ChatMessage[]) {
  pendingMessages = messages
  if (writing) return
  writing = true
  try {
    while (pendingMessages) {
      const next = pendingMessages
      pendingMessages = null
      try {
        const saved = await writeMessages(next)
        if (pendingMessages) continue
        setStorageError(saved ? null : SAVE_FAILURE)
      } catch {
        if (pendingMessages) continue
        setStorageError(SAVE_FAILURE)
      }
    }
  } finally {
    writing = false
    if (pendingMessages) void persist(pendingMessages)
  }
}

async function hydrate() {
  try {
    const remote = await loadRemote()
    if (!remote) {
      setStorageError(SAVE_FAILURE)
      return
    }
    if (remote.length === 0) {
      const local = parseStored(readLocal())
      if (local.length > 0) {
        const saved = await writeMessages(local)
        if (!saved) {
          setStorageError(SAVE_FAILURE)
          return
        }
        snapshot = local
      }
    } else {
      snapshot = remote
    }
    removeLocal()
    hydrated = true
    setStorageError(null)
    emit()
  } catch {
    setStorageError(SAVE_FAILURE)
  }
}

export function subscribeToSession(listener: () => void) {
  listeners.add(listener)
  void ensureSession()
  return () => {
    listeners.delete(listener)
  }
}

export function subscribeToStorageError(listener: () => void) {
  errorListeners.add(listener)
  return () => {
    errorListeners.delete(listener)
  }
}

export function getStorageError() {
  return storageError
}

export function isSessionReady() {
  return hydrated
}

export function ensureSession() {
  if (hydrated) return Promise.resolve()
  if (!hydratePromise) {
    hydratePromise = hydrate().finally(() => {
      hydratePromise = null
    })
  }
  return hydratePromise
}

export function getSessionSnapshot() {
  return snapshot
}

export function getServerSession() {
  return EMPTY_MESSAGES
}

export function saveSession(messages: ChatMessage[]) {
  if (!hydrated) return
  snapshot = messages
  emit()
  void persist(storedMessages(messages))
}
