"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { serversFromJson, type InspectorServer } from "@/lib/inspector-config";

type ImportDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImport: (servers: InspectorServer[]) => void;
};

export function ImportDialog({ open, onOpenChange, onImport }: ImportDialogProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function handleOpenChange(next: boolean) {
    if (next) {
      setDraft("");
      setFileName(null);
      setError(null);
    }
    onOpenChange(next);
  }

  async function readFile(file: File | undefined) {
    if (!file) return;
    setFileName(file.name);
    try {
      setDraft(await file.text());
      setError(null);
    } catch {
      setError("파일을 읽지 못했습니다.");
    }
  }

  function apply() {
    const parsed = serversFromJson(draft);
    if ("error" in parsed) {
      setError(parsed.error);
      return;
    }
    onImport(parsed.servers);
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent size="wide">
        <DialogHeader>
          <DialogTitle>JSON 가져오기</DialogTitle>
          <DialogDescription>
            Claude와 Cursor에서 쓰는 mcpServers JSON입니다. stdio는 command, Streamable HTTP는 url을 사용합니다.
            가져오면 현재 목록을 바꿉니다.
          </DialogDescription>
        </DialogHeader>
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" onClick={() => fileRef.current?.click()}>
            파일 선택
          </Button>
          <span className="min-w-0 truncate text-xs text-muted-foreground">{fileName ?? "json 파일"}</span>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            aria-label="MCP 설정 파일"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              void readFile(file);
            }}
          />
        </div>
        <Textarea
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value);
            setError(null);
          }}
          aria-label="MCP 설정 JSON"
          spellCheck={false}
          className="min-h-64 font-mono text-xs"
          placeholder={'{\n  "mcpServers": {}\n}'}
        />
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>취소</DialogClose>
          <Button type="button" onClick={apply}>
            가져오기
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
