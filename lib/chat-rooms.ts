import { browserSupabase } from "@/lib/supabase-client"

export type ChatRoom = {
  id: string
  title: string
  updatedAt: string
}

const ROOM_FAILURE = "채팅방을 불러오지 못했습니다."

let rooms: ChatRoom[] = []
let activeId: string | null = null
let ready = false
let roomsError: string | null = null
let ensurePromise: Promise<void> | null = null
const listeners = new Set<() => void>()

function emit() {
  for (const listener of listeners) listener()
}

export function subscribeToRooms(listener: () => void) {
  listeners.add(listener)
  void ensureRooms()
  return () => {
    listeners.delete(listener)
  }
}

export function getRooms() {
  return rooms
}

export function getActiveRoomId() {
  return activeId
}

export function areRoomsReady() {
  return ready
}

export function getRoomsError() {
  return roomsError
}

export function resetRooms() {
  rooms = []
  activeId = null
  ready = false
  roomsError = null
  ensurePromise = null
  emit()
}

export function ensureRooms() {
  if (ready) return Promise.resolve()
  if (!ensurePromise) {
    ensurePromise = loadRooms().finally(() => {
      ensurePromise = null
    })
  }
  return ensurePromise
}

async function loadRooms() {
  const { data, error } = await browserSupabase()
    .from("chat_rooms")
    .select("id, title, updated_at")
    .order("updated_at", { ascending: false })
  if (error || !Array.isArray(data)) {
    roomsError = ROOM_FAILURE
    emit()
    return
  }
  rooms = data.map((row) => ({
    id: String(row.id),
    title: typeof row.title === "string" && row.title.trim() ? row.title : "새 채팅",
    updatedAt: String(row.updated_at),
  }))
  if (rooms.length === 0) {
    await createRoom()
    return
  }
  if (!activeId || !rooms.some((room) => room.id === activeId)) activeId = rooms[0].id
  ready = true
  roomsError = null
  emit()
}

export async function createRoom() {
  const { data } = await browserSupabase().auth.getUser()
  const userId = data.user?.id
  if (!userId) return
  const id = crypto.randomUUID()
  const { error } = await browserSupabase().from("chat_rooms").insert({ id, user_id: userId })
  if (error) {
    roomsError = "채팅방을 만들지 못했습니다."
    emit()
    return
  }
  rooms = [{ id, title: "새 채팅", updatedAt: new Date().toISOString() }, ...rooms]
  activeId = id
  ready = true
  roomsError = null
  emit()
}

export function selectRoom(id: string) {
  if (!rooms.some((room) => room.id === id)) return
  activeId = id
  emit()
}

export async function deleteRoom(id: string) {
  const { error } = await browserSupabase().from("chat_rooms").delete().eq("id", id)
  if (error) {
    roomsError = "채팅방을 지우지 못했습니다."
    emit()
    return
  }
  rooms = rooms.filter((room) => room.id !== id)
  if (rooms.length === 0) {
    activeId = null
    await createRoom()
    return
  }
  if (activeId === id) activeId = rooms[0].id
  roomsError = null
  emit()
}

export function noteRoomActivity(id: string, title?: string) {
  const updatedAt = new Date().toISOString()
  rooms = rooms
    .map((room) =>
      room.id === id ? { ...room, title: title && title !== room.title ? title : room.title, updatedAt } : room,
    )
    .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
  emit()
}
