"use client";

import { messageAnchor } from "@/lib/chat-outline";
import type { ChatMessage } from "@/lib/chat-types";

type ChatSidebarProps = {
  messages: ChatMessage[];
};

export function ChatSidebar({ messages }: ChatSidebarProps) {
  const history = messages.filter((message) => message.role === "user");

  function scrollTo(id: string) {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <aside className="flex h-full w-64 shrink-0 flex-col border-r border-border bg-background">
      <div className="shrink-0 border-b border-border px-4 py-3">
        <h2 className="text-sm font-semibold">기록</h2>
      </div>
      <nav className="min-h-0 flex-1 overflow-y-auto px-2 py-2" aria-label="대화 기록">
        {history.length === 0 ? (
          <p className="px-2 py-3 text-xs leading-5 text-muted-foreground">아직 대화가 없습니다.</p>
        ) : (
          <ol className="flex flex-col gap-1">
            {history.map((message) => (
              <li key={message.id}>
                <button
                  type="button"
                  className="w-full rounded-lg px-2 py-2 text-left text-sm leading-5 hover:bg-muted"
                  onClick={() => scrollTo(messageAnchor(message.id))}
                >
                  {message.content}
                </button>
              </li>
            ))}
          </ol>
        )}
      </nav>
    </aside>
  );
}
