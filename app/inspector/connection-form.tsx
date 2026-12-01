"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { PairFields } from "@/app/inspector/pair-fields";
import type { InspectorServer, TransportKind } from "@/lib/inspector-config";

const transportItems = [
  { label: "STDIO", value: "stdio" },
  { label: "Streamable HTTP", value: "streamable-http" },
];

type ConnectionFormProps = {
  server: InspectorServer;
  onEdit: (patch: Partial<InspectorServer>) => void;
  onConnect: () => Promise<string | null>;
  onDisconnect: () => void;
};

export function ConnectionForm({ server, onEdit, onConnect, onDisconnect }: ConnectionFormProps) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const connected = server.status === "connected";

  function edit(patch: Partial<InspectorServer>) {
    setError(null);
    onEdit(patch);
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (pending) return;
        setPending(true);
        void onConnect().then(
          (message) => {
            setError(message);
            setPending(false);
          },
          () => setPending(false),
        );
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">연결</h2>
        <Badge variant={connected ? "default" : "secondary"}>{connected ? "연결됨" : "대기"}</Badge>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${server.id}-name`}>이름</Label>
          <Input
            id={`${server.id}-name`}
            value={server.name}
            onChange={(event) => edit({ name: event.target.value })}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${server.id}-transport`}>전송</Label>
          <Select
            items={transportItems}
            value={server.transport}
            onValueChange={(value) => {
              if (value === "stdio" || value === "streamable-http") edit({ transport: value satisfies TransportKind });
            }}
          >
            <SelectTrigger id={`${server.id}-transport`} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {transportItems.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      {server.transport === "stdio" ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${server.id}-command`}>명령</Label>
              <Input
                id={`${server.id}-command`}
                value={server.command}
                placeholder="npx"
                autoComplete="off"
                spellCheck={false}
                onChange={(event) => edit({ command: event.target.value })}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${server.id}-args`}>인수</Label>
              <Textarea
                id={`${server.id}-args`}
                value={server.argsText}
                placeholder={"-y\n@modelcontextprotocol/server-filesystem\n."}
                spellCheck={false}
                onChange={(event) => edit({ argsText: event.target.value })}
              />
              <p className="text-xs text-muted-foreground">한 줄에 인수 하나를 입력합니다.</p>
            </div>
          </div>
          <PairFields
            label="환경 변수"
            addLabel="변수 추가"
            hint="환경 변수는 이 화면에만 있고, 내보내면 파일에 저장됩니다."
            rows={server.env}
            keyPlaceholder="이름"
            valuePlaceholder="값"
            onChange={(env) => edit({ env })}
          />
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${server.id}-url`}>URL</Label>
            <Input
              id={`${server.id}-url`}
              value={server.url}
              placeholder="http://127.0.0.1:3001/mcp"
              inputMode="url"
              autoComplete="off"
              spellCheck={false}
              onChange={(event) => edit({ url: event.target.value })}
            />
          </div>
          <PairFields
            label="헤더"
            addLabel="헤더 추가"
            hint="헤더는 이 화면에만 있고, 내보내면 파일에 저장됩니다. 공용 PC에서는 비밀 값을 넣지 마세요."
            rows={server.headers}
            keyPlaceholder="Authorization"
            valuePlaceholder="Bearer …"
            onChange={(headers) => edit({ headers })}
          />
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {connected ? (
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setError(null);
              onDisconnect();
            }}
          >
            연결 해제
          </Button>
        ) : (
          <Button type="submit" disabled={pending}>
            {pending ? "연결 중" : "연결"}
          </Button>
        )}
      </div>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </form>
  );
}
