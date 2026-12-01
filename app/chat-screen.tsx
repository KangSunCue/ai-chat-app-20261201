"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { Cable, LogOut, RotateCcw, Send, Square, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ChatSidebar } from "@/app/chat-sidebar";
import { MarkdownMessage } from "@/app/markdown-message";
import { ToolCard } from "@/app/tool-card";
import { messageAnchor } from "@/lib/chat-outline";
import { connectedServerNames, mcpServersForChat } from "@/lib/chat-mcp-client";
import { conversationForSend, type ChatMessage, type ChatToolCall } from "@/lib/chat-types";
import { clearToolImages, getToolImages, setToolImages } from "@/lib/tool-images";
import {
  ensureInspectorState,
  getInspectorStorageError,
  subscribeToInspectorError,
} from "@/lib/inspector-storage";
import { signOut } from "@/lib/auth";
import { getActiveRoomId, subscribeToRooms } from "@/lib/chat-rooms";
import {
  getServerSession,
  getSessionSnapshot,
  getStorageError,
  isSessionReady,
  openRoom,
  saveSession,
  subscribeToSession,
  subscribeToStorageError,
} from "@/lib/chat-storage";
import { readSse } from "@/lib/read-sse";

const FALLBACK_ERROR = "응답을 가져오지 못했습니다. 다시 시도해 주세요.";

type ChatScreenProps = {
  model: string;
};

export function ChatScreen({ model }: ChatScreenProps) {
  const messages = useSyncExternalStore(subscribeToSession, getSessionSnapshot, getServerSession);
  const sessionReady = useSyncExternalStore(subscribeToSession, isSessionReady, () => false);
  const storageError = useSyncExternalStore(subscribeToStorageError, getStorageError, () => null);
  const inspectorError = useSyncExternalStore(subscribeToInspectorError, getInspectorStorageError, () => null);
  const [draft, setDraft] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [streamingId, setStreamingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [waited, setWaited] = useState(0);
  const [bottom, setBottom] = useState<HTMLDivElement | null>(null);
  const [mcpNames, setMcpNames] = useState<string[]>([]);
  const roomId = useSyncExternalStore(subscribeToRooms, getActiveRoomId, () => null);
  const abortRef = useRef<AbortController | null>(null);
  const requestRef = useRef(0);
  const roomRef = useRef<string | null>(null);

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  useEffect(() => {
    if (roomRef.current && roomRef.current !== roomId) {
      requestRef.current += 1;
      abortRef.current?.abort();
      setStreaming(false);
      setStreamingId(null);
    }
    roomRef.current = roomId;
    if (roomId) void openRoom(roomId);
  }, [roomId]);

  useEffect(() => {
    let cancelled = false;
    const read = () => setMcpNames(connectedServerNames());
    void ensureInspectorState().then(() => {
      if (!cancelled) read();
    });
    window.addEventListener("focus", read);
    return () => {
      cancelled = true;
      window.removeEventListener("focus", read);
    };
  }, []);

  useEffect(() => {
    bottom?.scrollIntoView({ block: "end" });
  }, [bottom, messages, error, streaming]);

  useEffect(() => {
    if (!streaming) return;
    const started = Date.now();
    const timer = window.setInterval(() => {
      setWaited(Math.max(1, Math.round((Date.now() - started) / 1000)));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [streaming]);

  async function send(history: ChatMessage[]) {
    await ensureInspectorState();
    abortRef.current?.abort();
    const requestId = requestRef.current + 1;
    requestRef.current = requestId;
    const assistantId = crypto.randomUUID();
    const startedRoom = roomRef.current;
    const controller = new AbortController();
    abortRef.current = controller;
    updateMessages([...history, { id: assistantId, role: "assistant", content: "" }]);
    setError(null);
    setStreamingId(assistantId);
    setStreaming(true);
    let failed = false;

    try {
      const response = await fetch("/api/chat/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: history.map((message) => ({
            role: message.role,
            content: message.content,
          })),
          ...(mcpServersForChat().length > 0 ? { servers: mcpServersForChat() } : {}),
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { message?: unknown } | null;
        throw new Error(typeof body?.message === "string" ? body.message : FALLBACK_ERROR);
      }

      await readSse(response, (event, data) => {
        if (roomRef.current !== startedRoom) return;
        if (event === "status" || event === "done") return;
        if (event === "notice") {
          const note = textField(data, "message");
          if (!note) return;
          updateMessages((current) =>
            current.map((message) =>
              message.id === assistantId
                ? { ...message, notes: [...(message.notes ?? []), note].slice(0, 8) }
                : message,
            ),
          );
          return;
        }
        if (event === "tool") {
          const parsed = toolFromEvent(data);
          if (!parsed) return;
          if (parsed.images.length > 0) setToolImages(parsed.tool.id, parsed.images);
          updateMessages((current) =>
            current.map((message) => (message.id === assistantId ? upsertTool(message, parsed.tool, parsed.hasArguments) : message)),
          );
          return;
        }
        if (event === "chunk") {
          const text = textFromEvent(data);
          if (!text) return;
          updateMessages((current) =>
            current.map((message) =>
              message.id === assistantId
                ? { ...message, content: message.content + text }
                : message,
            ),
          );
          return;
        }

        if (event === "error") throw new Error(messageFromEvent(data));
      }, controller.signal);
    } catch (caught) {
      if (controller.signal.aborted || requestRef.current !== requestId) return;
      failed = true;
      setError(visibleError(caught));
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      if (requestRef.current !== requestId || roomRef.current !== startedRoom) return;
      setStreaming(false);
      setStreamingId(null);
      setWaited(0);
      let missing = false;
      updateMessages((current) => {
        missing = !current.some((message) => message.id === assistantId && message.content.trim());
        return current.filter(
          (message) => message.id !== assistantId || message.content.trim() || (message.tools?.length ?? 0) > 0,
        );
      });
      if (missing && !failed && !controller.signal.aborted) {
        setError(FALLBACK_ERROR);
      }
    }
  }

  function submit() {
    const content = draft.trim();
    if (!sessionReady || !content || streaming) return;
    setDraft("");
    void send(conversationForSend(messages, { id: crypto.randomUUID(), content }));
  }

  function retry() {
    if (streaming) return;
    const history = conversationForSend(messages);
    if (history.at(-1)?.role !== "user") return;
    void send(history);
  }

  function stop() {
    abortRef.current?.abort();
  }

  function clearChat() {
    if (!sessionReady) return;
    requestRef.current += 1;
    abortRef.current?.abort();
    saveSession([]);
    clearToolImages();
    setError(null);
    setStreaming(false);
    setStreamingId(null);
  }

  return (
    <div className="flex h-dvh text-foreground">
      <ChatSidebar />
      <div className="flex min-w-0 flex-1 flex-col">
      <header className="shrink-0 border-b border-border px-4 py-3">
        <div className="mx-auto flex w-full max-w-3xl items-start justify-between gap-3">
          <div>
            <h1 className="text-base font-semibold">채팅</h1>
            <p className="text-sm text-muted-foreground">모델 {model}</p>
            <p className="text-sm text-muted-foreground">
              {mcpNames.length > 0
                ? `MCP 도구 사용: ${mcpNames.join(", ")}`
                : "MCP 도구를 쓰려면 인스펙터에서 서버를 연결하세요."}
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
            <Button variant="outline" nativeButton={false} render={<Link href="/inspector" />}>
              <Cable />
              인스펙터
            </Button>
            <Button type="button" variant="outline" onClick={clearChat} disabled={!sessionReady || streaming}>
              <Trash2 />
              대화 지우기
            </Button>
            <Button type="button" variant="outline" onClick={() => void signOut()}>
              <LogOut />
              로그아웃
            </Button>
          </div>
        </div>
        <p className="mx-auto mt-2 max-w-3xl text-xs text-muted-foreground">
          대화는 로그인한 계정의 채팅방에 저장됩니다. 민감한 내용은 입력하지 마세요.
        </p>
        {storageError || inspectorError ? (
          <p className="mx-auto mt-2 max-w-3xl text-xs text-destructive">{storageError ?? inspectorError}</p>
        ) : null}
      </header>

      <main className="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col">
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4" role="log" aria-label="대화">
          {!sessionReady ? (
            <p className="text-sm text-muted-foreground">대화를 불러오는 중입니다.</p>
          ) : messages.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              메시지를 보내면 답변이 이어서 표시됩니다.
            </p>
          ) : (
            <ol className="flex flex-col gap-3">
              {messages.map((message) => (
                <li
                  key={message.id}
                  id={messageAnchor(message.id)}
                  className={message.role === "user" ? "flex scroll-mt-3 justify-end" : "flex scroll-mt-3 justify-start"}
                >
                  {message.role === "user" ? (
                    <p className="max-w-[85%] rounded-lg bg-primary px-3 py-2 text-sm whitespace-pre-wrap text-primary-foreground">
                      {message.content}
                    </p>
                  ) : (
                    <div className="flex w-full flex-col gap-2 rounded-lg bg-muted px-3 py-2">
                      {message.notes?.map((note, index) => (
                        <p key={`${message.id}-note-${index}`} className="text-xs text-destructive">
                          {note}
                        </p>
                      ))}
                      {message.tools?.map((tool) => (
                        <ToolCard key={tool.id} tool={tool} images={getToolImages(tool.id)} />
                      ))}
                      {message.content && message.id !== streamingId ? (
                        <MarkdownMessage messageId={message.id} content={message.content} />
                      ) : (
                        <p className="text-xs leading-5 whitespace-pre-wrap text-foreground/90">
                          {message.content ||
                            (message.id === streamingId
                              ? `${message.tools?.length ? "도구 결과를 바탕으로 답변을 만들고 있습니다." : "응답을 만들고 있습니다."}${waited > 0 ? ` ${waited}초` : ""}`
                              : "")}
                        </p>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ol>
          )}
          <div ref={setBottom} />
          {streaming ? <span className="sr-only">응답 생성 중</span> : null}
        </div>

        {error ? (
          <div
            className="mx-4 mb-2 flex shrink-0 items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
            role="alert"
          >
            <p>{error}</p>
            <Button type="button" variant="outline" onClick={retry}>
              <RotateCcw />
              다시 시도
            </Button>
          </div>
        ) : null}

        <form
          className="flex shrink-0 items-end gap-2 border-t border-border px-4 py-3"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <Textarea
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                submit();
              }
            }}
            placeholder="메시지를 입력하세요. / 는 프롬프트 힌트입니다."
            aria-label="메시지"
            rows={2}
            disabled={!sessionReady || streaming}
            className="max-h-40 flex-1"
          />
          {streaming ? (
            <Button type="button" variant="outline" onClick={stop} aria-label="응답 중지">
              <Square />
              중지
            </Button>
          ) : (
            <Button type="submit" disabled={!sessionReady || !draft.trim()} aria-label="메시지 보내기">
              <Send />
              보내기
            </Button>
          )}
        </form>
      </main>
      </div>
    </div>
  );
}

function updateMessages(next: ChatMessage[] | ((current: ChatMessage[]) => ChatMessage[])) {
  const current = getSessionSnapshot();
  saveSession(typeof next === "function" ? next(current) : next);
}

function visibleError(caught: unknown) {
  if (!(caught instanceof Error)) return FALLBACK_ERROR;
  if (
    caught.message === FALLBACK_ERROR ||
    caught.message.startsWith("요청") ||
    caught.message.startsWith("API 키") ||
    caught.message.startsWith("모델") ||
    caught.message.startsWith("채팅 서버")
  ) {
    return caught.message;
  }
  return FALLBACK_ERROR;
}

function upsertTool(message: ChatMessage, tool: ChatToolCall, hasArguments: boolean): ChatMessage {
  const tools = message.tools ?? [];
  const index = tools.findIndex((item) => item.id === tool.id);
  if (index === -1) return { ...message, tools: [...tools, tool] };
  const previous = tools[index];
  if (!previous) return message;
  const next = { ...previous, ...tool, arguments: hasArguments ? tool.arguments : previous.arguments };
  return { ...message, tools: tools.map((item, itemIndex) => (itemIndex === index ? next : item)) };
}

function toolFromEvent(data: string): { tool: ChatToolCall; hasArguments: boolean; images: string[] } | null {
  const parsed = jsonRecord(data);
  if (!parsed) return null;
  const id = textValue(parsed.id);
  const server = textValue(parsed.server);
  const name = textValue(parsed.name);
  const status = parsed.status;
  if (!id || !server || !name || (status !== "running" && status !== "done" && status !== "error")) return null;
  const arguments_ = isRecord(parsed.arguments) ? parsed.arguments : null;
  const detail = textValue(parsed.detail)?.slice(0, 500);
  const images = Array.isArray(parsed.images)
    ? parsed.images.filter((item): item is string => typeof item === "string" && item.startsWith("data:image/")).slice(0, 2)
    : [];
  return {
    tool: {
      id,
      server,
      name,
      status,
      arguments: arguments_ ?? {},
      ...(detail ? { detail } : {}),
    },
    hasArguments: arguments_ !== null,
    images,
  };
}

function textField(data: string, key: string) {
  const parsed = jsonRecord(data);
  return parsed ? textValue(parsed[key]) : null;
}

function textValue(value: unknown) {
  return typeof value === "string" && value.trim() ? value : null;
}

function jsonRecord(data: string) {
  try {
    const parsed: unknown = JSON.parse(data);
    return isRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function textFromEvent(data: string) {
  try {
    const parsed: unknown = JSON.parse(data);
    if (!parsed || typeof parsed !== "object" || !("text" in parsed)) return "";
    const text = (parsed as { text: unknown }).text;
    return typeof text === "string" ? text : "";
  } catch {
    return "";
  }
}

function messageFromEvent(data: string) {
  try {
    const parsed: unknown = JSON.parse(data);
    if (!parsed || typeof parsed !== "object" || !("message" in parsed)) return FALLBACK_ERROR;
    const message = (parsed as { message: unknown }).message;
    return typeof message === "string" && message ? message : FALLBACK_ERROR;
  } catch {
    return FALLBACK_ERROR;
  }
}
