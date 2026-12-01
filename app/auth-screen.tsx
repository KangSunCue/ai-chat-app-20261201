"use client"

import { useState, useSyncExternalStore, type FormEvent } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { getAuthNotice, signIn, signUp, subscribeAuth } from "@/lib/auth"

type Mode = "login" | "signup"

export function AuthScreen() {
  const notice = useSyncExternalStore(subscribeAuth, getAuthNotice, () => null)
  const [mode, setMode] = useState<Mode>("login")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const nextEmail = email.trim()
    if (!nextEmail) {
      setError("이메일을 입력하세요.")
      return
    }
    if (password.length < 6) {
      setError("비밀번호는 6자 이상이어야 합니다.")
      return
    }
    setPending(true)
    setError(null)
    const result = mode === "signup" ? await signUp(nextEmail, password) : await signIn(nextEmail, password)
    setPending(false)
    if (!result) {
      if (mode === "signup") setMode("login")
      return
    }
    setError(mode === "signup" ? signupMessage(result.message) : loginMessage(result))
  }

  return (
    <div className="flex min-h-dvh items-center justify-center p-4 text-foreground">
      <form
        className="flex w-full max-w-sm flex-col gap-4 rounded-xl border border-border bg-card p-6 text-card-foreground"
        onSubmit={(event) => void submit(event)}
      >
        <div>
          <h1 className="text-base font-semibold">{mode === "signup" ? "가입" : "로그인"}</h1>
          <p className="mt-1 text-sm text-muted-foreground">이메일과 비밀번호로 채팅방에 들어갑니다.</p>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="auth-email">이메일</Label>
          <Input
            id="auth-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="auth-password">비밀번호</Label>
          <Input
            id="auth-password"
            type="password"
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </div>
        {notice ? <p className="text-sm text-muted-foreground">{notice}</p> : null}
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        <Button type="submit" disabled={pending}>
          {pending ? "처리 중" : mode === "signup" ? "가입" : "로그인"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={pending}
          onClick={() => {
            setMode(mode === "signup" ? "login" : "signup")
            setError(null)
          }}
        >
          {mode === "signup" ? "로그인으로" : "가입하기"}
        </Button>
      </form>
    </div>
  )
}

function loginMessage(error: { code?: string; message: string }) {
  if (error.code === "email_not_confirmed" || /email not confirmed/i.test(error.message)) {
    return "메일을 확인한 뒤 로그인하세요."
  }
  return "이메일 또는 비밀번호가 올바르지 않습니다."
}

function signupMessage(message: string) {
  if (/already registered/i.test(message)) return "이미 가입한 이메일입니다. 로그인해 주세요."
  if (/invalid/i.test(message)) return "이메일 주소가 올바르지 않습니다."
  if (/rate limit/i.test(message)) return "잠시 뒤에 다시 가입해 주세요."
  if (/password/i.test(message)) return "비밀번호는 6자 이상이어야 합니다."
  return "가입하지 못했습니다. 다시 시도해 주세요."
}
