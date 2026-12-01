"use client"

import { useSyncExternalStore } from "react"
import { Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  areRoomsReady,
  createRoom,
  deleteRoom,
  getActiveRoomId,
  getRooms,
  getRoomsError,
  selectRoom,
  subscribeToRooms,
} from "@/lib/chat-rooms"

export function ChatSidebar() {
  const rooms = useSyncExternalStore(subscribeToRooms, getRooms, () => [])
  const activeId = useSyncExternalStore(subscribeToRooms, getActiveRoomId, () => null)
  const ready = useSyncExternalStore(subscribeToRooms, areRoomsReady, () => false)
  const roomsError = useSyncExternalStore(subscribeToRooms, getRoomsError, () => null)

  return (
    <aside className="flex h-full w-64 shrink-0 flex-col border-r border-border">
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border px-3 py-3">
        <h2 className="text-sm font-semibold">채팅방</h2>
        <Button type="button" variant="outline" size="icon" aria-label="채팅방 만들기" onClick={() => void createRoom()}>
          <Plus />
        </Button>
      </div>
      <nav className="min-h-0 flex-1 overflow-y-auto px-2 py-2" aria-label="채팅방">
        {!ready ? (
          <p className="px-2 py-3 text-xs leading-5 text-muted-foreground">채팅방을 불러오는 중입니다.</p>
        ) : rooms.length === 0 ? (
          <p className="px-2 py-3 text-xs leading-5 text-muted-foreground">아직 채팅방이 없습니다.</p>
        ) : (
          <ol className="flex flex-col gap-1">
            {rooms.map((room) => (
              <li key={room.id} className="flex items-center gap-1">
                <button
                  type="button"
                  className={`min-w-0 flex-1 rounded-lg px-2 py-2 text-left text-sm leading-5 hover:bg-muted ${
                    room.id === activeId ? "bg-muted" : ""
                  }`}
                  onClick={() => selectRoom(room.id)}
                >
                  <span className="block truncate">{room.title}</span>
                </button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="채팅방 지우기"
                  onClick={() => void deleteRoom(room.id)}
                >
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ol>
        )}
        {roomsError ? <p className="px-2 py-2 text-xs text-destructive">{roomsError}</p> : null}
      </nav>
    </aside>
  )
}
