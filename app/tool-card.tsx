import { Wrench } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { ChatToolCall } from "@/lib/chat-types";

const statusLabel = {
  running: "실행 중",
  done: "완료",
  error: "실패",
} as const;

export function ToolCard({ tool, images }: { tool: ChatToolCall; images: string[] }) {
  const entries = Object.entries(tool.arguments);

  return (
    <section className="rounded-lg border border-border bg-background px-3 py-2">
      <div className="flex flex-wrap items-center gap-2">
        <Wrench className="size-3.5 text-muted-foreground" />
        <h3 className="text-sm font-medium">{tool.name}</h3>
        <span className="text-xs text-muted-foreground">{tool.server}</span>
        <Badge variant={tool.status === "error" ? "destructive" : tool.status === "done" ? "secondary" : "outline"}>
          {statusLabel[tool.status]}
        </Badge>
      </div>
      <div className="mt-2">
        <p className="text-xs font-medium text-muted-foreground">매개변수</p>
        {entries.length === 0 ? (
          <p className="mt-1 text-xs text-muted-foreground">매개변수 없음</p>
        ) : (
          <dl className="mt-1 flex flex-col gap-1">
            {entries.map(([key, value]) => (
              <div key={key} className="grid grid-cols-[minmax(4rem,8rem)_1fr] gap-2 text-xs">
                <dt className="truncate font-medium">{key}</dt>
                <dd className="overflow-x-auto font-mono break-all whitespace-pre-wrap text-foreground/90">
                  {typeof value === "string" ? value : JSON.stringify(value)}
                </dd>
              </div>
            ))}
          </dl>
        )}
      </div>
      {tool.detail ? <p className="mt-2 text-xs leading-5 whitespace-pre-wrap text-muted-foreground">{tool.detail}</p> : null}
      {images.length > 0 ? (
        <div className="mt-2 flex flex-col gap-2">
          {images.map((src, index) => (
            <img
              key={index}
              src={src}
              alt={`${tool.name} 결과 이미지`}
              className="max-h-80 max-w-full rounded-md border border-border object-contain"
            />
          ))}
        </div>
      ) : null}
    </section>
  );
}
