import { resetChatStorage } from "@/lib/chat-storage"
import { resetRooms } from "@/lib/chat-rooms"
import { resetInspectorStorage } from "@/lib/inspector-storage"
import { browserSupabase } from "@/lib/supabase-client"

export type AuthStatus = "loading" | "signed-out" | "signed-in"

let status: AuthStatus = "loading"
let notice: string | null = null
let started = false
const listeners = new Set<() => void>()

function emit() {
  for (const listener of listeners) listener()
}

function resetStores() {
  resetChatStorage()
  resetInspectorStorage()
  resetRooms()
}

export function subscribeAuth(listener: () => void) {
  listeners.add(listener)
  void ensureAuth()
  return () => {
    listeners.delete(listener)
  }
}

export function getAuthStatus() {
  return status
}

export function getAuthNotice() {
  return notice
}

export function ensureAuth() {
  if (started) return
  started = true
  void initAuth()
}

async function initAuth() {
  if (typeof window !== "undefined" && confirmationLink()) {
    clearAuthUrl()
    await browserSupabase().auth.signOut()
    resetStores()
    notice = "메일을 확인했습니다. 로그인해 주세요."
    status = "signed-out"
    emit()
    return
  }
  const { data } = await browserSupabase().auth.getSession()
  status = data.session ? "signed-in" : "signed-out"
  emit()
}

function confirmationLink() {
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""))
  const query = new URLSearchParams(window.location.search)
  const type = hash.get("type") ?? query.get("type")
  return (
    hash.has("access_token") ||
    query.has("code") ||
    type === "signup" ||
    type === "email" ||
    type === "magiclink" ||
    type === "recovery"
  )
}

function clearAuthUrl() {
  window.history.replaceState(null, "", window.location.pathname)
}

export async function signUp(email: string, password: string) {
  const { data, error } = await browserSupabase().auth.signUp({
    email,
    password,
    options: { emailRedirectTo: window.location.origin },
  })
  if (data.session) await browserSupabase().auth.signOut()
  resetStores()
  status = "signed-out"
  if (!error) notice = "확인 메일을 연 다음 로그인하세요."
  emit()
  return error
}

export async function signIn(email: string, password: string) {
  const { error } = await browserSupabase().auth.signInWithPassword({ email, password })
  if (error) return error
  resetStores()
  notice = null
  status = "signed-in"
  emit()
  return null
}

export async function signOut() {
  await browserSupabase().auth.signOut()
  resetStores()
  notice = null
  status = "signed-out"
  emit()
}
