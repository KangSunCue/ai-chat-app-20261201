import type { InspectorServer, Pair, TransportKind } from "@/lib/inspector-config"
import { browserSupabase } from "@/lib/supabase-client"

const STORAGE_KEY = "ai-chat-app:mcp-servers"
const SAVE_FAILURE = "저장하지 못했습니다. 다시 시도해 주세요."

type StoredState = {
  servers: InspectorServer[]
  selectedId: string | null
}

type PairRow = {
  id: string
  kind: string
  position: number
  pair_key: string
  pair_value: string
}

type ServerRow = {
  id: string
  position: number
  name: string
  transport: string
  command: string
  args_text: string
  url: string
  status: string
  mcp_server_pairs: PairRow[] | null
}

type SettingsRow = {
  selected_server_id: string | null
}

let state: StoredState = { servers: [], selectedId: null }
let epoch = 0
let hydrated = false
let hydratePromise: Promise<boolean> | null = null
let pendingState: StoredState | null = null
let writing = false
let storageError: string | null = null
const errorListeners = new Set<() => void>()

export function loadInspectorState(): StoredState {
  return state
}

export function subscribeToInspectorError(listener: () => void) {
  errorListeners.add(listener)
  return () => {
    errorListeners.delete(listener)
  }
}

export function getInspectorStorageError() {
  return storageError
}

export function resetInspectorStorage() {
  epoch += 1
  state = { servers: [], selectedId: null }
  hydrated = false
  hydratePromise = null
  pendingState = null
  setStorageError(null)
}

export function ensureInspectorState() {
  if (hydrated) return Promise.resolve(true)
  if (!hydratePromise) {
    hydratePromise = hydrate().finally(() => {
      hydratePromise = null
    })
  }
  return hydratePromise
}

export function saveInspectorState(servers: InspectorServer[], selectedId: string | null) {
  if (!hydrated) return
  const stored = {
    servers: servers.map((server) => ({ ...server, connectionId: null })),
    selectedId,
  }
  state = stored
  void persist(stored)
}

function setStorageError(message: string | null) {
  if (storageError === message) return
  storageError = message
  for (const listener of errorListeners) listener()
}

async function hydrate() {
  const ticket = epoch
  try {
    const remote = await loadRemote()
    if (!remote) {
      setStorageError(SAVE_FAILURE)
      return false
    }
    if (remote.servers.length === 0) {
      const local = parseStored(readLocal())
      if (local.servers.length > 0) {
        const saved = await writeState(local.servers, local.selectedId)
        if (!saved) {
          setStorageError(SAVE_FAILURE)
          return false
        }
        state = local
        removeLocal()
      } else {
        state = remote
      }
    } else {
      state = remote
    }
    if (ticket !== epoch) return false
    hydrated = true
    setStorageError(null)
    return true
  } catch {
    if (ticket === epoch) setStorageError(SAVE_FAILURE)
    return false
  }
}

async function persist(stored: StoredState) {
  const ticket = epoch
  pendingState = stored
  if (writing) return
  writing = true
  try {
    while (pendingState) {
      const next = pendingState
      pendingState = null
      try {
        const saved = await writeState(next.servers, next.selectedId)
        if (ticket !== epoch || pendingState) continue
        setStorageError(saved ? null : SAVE_FAILURE)
      } catch {
        if (ticket !== epoch || pendingState) continue
        setStorageError(SAVE_FAILURE)
      }
    }
  } finally {
    writing = false
    if (ticket === epoch && pendingState) void persist(pendingState)
  }
}

async function loadRemote(): Promise<StoredState | null> {
  const supabase = browserSupabase()
  const [serversResult, settingsResult] = await Promise.all([
    supabase
      .from("mcp_servers")
      .select(
        "id, position, name, transport, command, args_text, url, status, mcp_server_pairs(id, kind, position, pair_key, pair_value)",
      )
      .order("position"),
    supabase.from("user_settings").select("selected_server_id").maybeSingle(),
  ])
  if (serversResult.error || settingsResult.error || !Array.isArray(serversResult.data)) return null
  const settings = settingsResult.data as SettingsRow | null
  return stateFromRows(serversResult.data as ServerRow[], settings?.selected_server_id ?? null)
}

async function writeState(servers: InspectorServer[], selectedId: string | null) {
  const { error } = await browserSupabase().rpc("replace_mcp_state", {
    servers: servers.map(serverPayload),
    selected_id: selectedId,
  })
  return !error
}

function serverPayload(server: InspectorServer) {
  return {
    id: server.id,
    name: server.name,
    transport: server.transport,
    command: server.command,
    argsText: server.argsText,
    url: server.url,
    status: server.status === "connected" ? "connected" : "idle",
    env: server.env.map(pairPayload),
    headers: server.headers.map(pairPayload),
  }
}

function pairPayload(pair: Pair) {
  return { id: pair.id, key: pair.key, value: pair.value }
}

function stateFromRows(rows: ServerRow[], selectedId: string | null): StoredState {
  const servers = [...rows]
    .sort((left, right) => left.position - right.position)
    .map((row) => ({
      id: row.id,
      name: row.name,
      transport: row.transport,
      command: row.command,
      argsText: row.args_text,
      env: pairsOf(row, "env"),
      url: row.url,
      headers: pairsOf(row, "header"),
      status: row.status,
      connectionId: null,
    }))
  return parseStored(JSON.stringify({ servers, selectedId }))
}

function pairsOf(row: ServerRow, kind: string) {
  return [...(row.mcp_server_pairs ?? [])]
    .filter((pair) => pair.kind === kind)
    .sort((left, right) => left.position - right.position)
    .map((pair) => ({ id: pair.id, key: pair.pair_key, value: pair.pair_value }))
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

function parseStored(raw: string | null): StoredState {
  if (!raw) return { servers: [], selectedId: null }
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!isRecord(parsed) || !Array.isArray(parsed.servers)) return { servers: [], selectedId: null }
    const servers = parsed.servers.filter(isStoredServer).map(normalizeServer)
    const selectedId =
      typeof parsed.selectedId === "string" && servers.some((server) => server.id === parsed.selectedId)
        ? parsed.selectedId
        : (servers[0]?.id ?? null)
    return { servers, selectedId }
  } catch {
    return { servers: [], selectedId: null }
  }
}

function normalizeServer(server: InspectorServer): InspectorServer {
  return {
    ...server,
    connectionId: null,
    status: server.status === "connected" ? "connected" : "idle",
    env: server.env.map(normalizePair),
    headers: server.headers.map(normalizePair),
  }
}

function normalizePair(pair: Pair): Pair {
  return { id: pair.id, key: pair.key, value: pair.value }
}

function isStoredServer(value: unknown): value is InspectorServer {
  if (!isRecord(value)) return false
  return (
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    (value.transport === "stdio" || value.transport === "streamable-http") &&
    typeof value.command === "string" &&
    typeof value.argsText === "string" &&
    Array.isArray(value.env) &&
    value.env.every(isPair) &&
    typeof value.url === "string" &&
    Array.isArray(value.headers) &&
    value.headers.every(isPair) &&
    (value.status === "idle" || value.status === "connected")
  )
}

function isPair(value: unknown): value is Pair {
  if (!isRecord(value)) return false
  return typeof value.id === "string" && typeof value.key === "string" && typeof value.value === "string"
}

function isRecord(value: unknown): value is Record<string, unknown> & { transport?: TransportKind } {
  return !!value && typeof value === "object" && !Array.isArray(value)
}
