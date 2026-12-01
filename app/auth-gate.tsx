"use client"

import type { ReactNode } from "react"
import { useSyncExternalStore } from "react"
import { AuthScreen } from "@/app/auth-screen"
import { getAuthStatus, subscribeAuth } from "@/lib/auth"

export function AuthGate({ children }: { children: ReactNode }) {
  const status = useSyncExternalStore(subscribeAuth, getAuthStatus, () => "loading" as const)
  if (status === "loading") {
    return <p className="p-6 text-sm text-muted-foreground">로그인 상태를 확인하는 중입니다.</p>
  }
  if (status === "signed-out") return <AuthScreen />
  return children
}
