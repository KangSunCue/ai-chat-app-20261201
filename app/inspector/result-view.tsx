"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

export function RunAction({
  label,
  onRun,
  error,
  pending = false,
}: {
  label: string;
  onRun: () => void;
  error: string | null;
  pending?: boolean;
}) {
  return (
    <div className="flex flex-col items-start gap-2">
      <Button type="button" onClick={onRun} disabled={pending}>
        {pending ? "요청 중" : label}
      </Button>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function ResultView({ value }: { value: string | null }) {
  const [copiedValue, setCopiedValue] = useState<string | null>(null);
  const [copyError, setCopyError] = useState<string | null>(null);
  const copied = value !== null && copiedValue === value;
  const rendered = value ? renderResult(value) : null;

  async function copy() {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedValue(value);
      setCopyError(null);
    } catch {
      setCopyError("복사하지 못했습니다.");
    }
  }

  return (
    <div className="flex flex-col gap-2" aria-live="polite">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-sm font-medium">결과</h4>
        <Button type="button" variant="outline" size="sm" onClick={() => void copy()} disabled={!value}>
          {copied ? "복사됨" : "복사"}
        </Button>
      </div>
      {copyError ? <p className="text-sm text-destructive">{copyError}</p> : null}
      {rendered ? (
        <>
          {rendered.images.length > 0 ? (
            <div className="flex flex-col gap-3">
              {rendered.images.map((src, index) => (
                <img
                  key={index}
                  src={src}
                  alt="생성된 이미지"
                  className="max-h-96 max-w-full rounded-lg border border-border bg-background object-contain"
                />
              ))}
            </div>
          ) : null}
          <pre className="overflow-x-auto rounded-lg bg-muted p-3 font-mono text-xs leading-5 break-words whitespace-pre-wrap">
            {rendered.text}
          </pre>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">실행 결과가 여기에 표시됩니다.</p>
      )}
    </div>
  );
}

const imageMime = /^image\/[a-z0-9.+-]+$/i;
const dataImageUrl = /^data:image\/[a-z0-9.+-]+;base64,[a-z0-9+/]+=*$/i;
const base64Data = /^[a-z0-9+/]+=*$/i;

function renderResult(value: string): { images: string[]; text: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    return { images: [], text: value };
  }
  const images: string[] = [];
  collectImages(parsed, images, new WeakSet());
  if (images.length === 0) return { images, text: value };
  return { images, text: JSON.stringify(redactImages(parsed, new WeakSet()), null, 2) };
}

function collectImages(value: unknown, images: string[], seen: WeakSet<object>) {
  if (!value || typeof value !== "object" || seen.has(value)) return;
  seen.add(value);
  if (Array.isArray(value)) {
    for (const item of value) collectImages(item, images, seen);
    return;
  }
  const src = imageSrc(value as Record<string, unknown>);
  if (src) images.push(src);
  for (const child of Object.values(value)) collectImages(child, images, seen);
}

function redactImages(value: unknown, seen: WeakSet<object>): unknown {
  if (!value || typeof value !== "object") return value;
  if (seen.has(value)) return value;
  seen.add(value);
  if (Array.isArray(value)) return value.map((item) => redactImages(item, seen));
  const record = value as Record<string, unknown>;
  const shown = imageSrc(record) !== null;
  const next: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(record)) {
    next[key] =
      shown && (key === "data" || key === "blob") && typeof child === "string"
        ? "(이미지로 표시됨)"
        : redactImages(child, seen);
  }
  return next;
}

function imageSrc(record: Record<string, unknown>): string | null {
  if (record.type === "image" && typeof record.data === "string") return toDataUrl(record.data, record.mimeType);
  if (typeof record.blob === "string" && (typeof record.mimeType !== "string" || record.mimeType.startsWith("image/"))) {
    return toDataUrl(record.blob, record.mimeType);
  }
  return null;
}

function toDataUrl(data: string, mimeType: unknown): string | null {
  const trimmed = data.replace(/\s/g, "");
  if (trimmed.startsWith("data:")) return dataImageUrl.test(trimmed) ? trimmed : null;
  const mime = typeof mimeType === "string" && imageMime.test(mimeType) ? mimeType : sniffImage(trimmed);
  if (!mime || trimmed.length < 16 || !base64Data.test(trimmed)) return null;
  return `data:${mime};base64,${trimmed}`;
}

function sniffImage(data: string): string | null {
  if (data.startsWith("/9j/")) return "image/jpeg";
  if (data.startsWith("iVBORw0KGgo")) return "image/png";
  if (data.startsWith("R0lGOD")) return "image/gif";
  if (data.startsWith("UklGR")) return "image/webp";
  return null;
}
