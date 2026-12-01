import type { InspectorServer, ServerCatalog } from "@/lib/inspector-config";
import { CALL_FAILURE } from "@/lib/mcp-request";

export async function connectMcp(
  server: InspectorServer,
  signal: AbortSignal,
): Promise<{ connectionId: string; catalog: ServerCatalog }> {
  const payload = await post(
    {
      action: "connect",
      transport: server.transport,
      command: server.command.trim(),
      args: server.argsText
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean),
      env: pairs(server.env),
      url: server.url.trim(),
      headers: pairs(server.headers),
    },
    { signal },
  );
  if (!isRecord(payload) || typeof payload.connectionId !== "string" || !isCatalog(payload.catalog)) {
    throw new Error(CALL_FAILURE);
  }
  return { connectionId: payload.connectionId, catalog: payload.catalog };
}

export function disconnectMcp(connectionId: string) {
  void post({ action: "disconnect", connectionId }, { keepalive: true }).catch(() => undefined);
}

export async function runTool(connectionId: string, name: string, args: Record<string, unknown>): Promise<string> {
  return jsonResult(await post({ action: "callTool", connectionId, name, arguments: args }));
}

export async function runPrompt(connectionId: string, name: string, args: Record<string, unknown>): Promise<string> {
  const arguments_: Record<string, string> = {};
  for (const [key, value] of Object.entries(args)) arguments_[key] = typeof value === "string" ? value : String(value);
  return jsonResult(await post({ action: "getPrompt", connectionId, name, arguments: arguments_ }));
}

export async function runResource(connectionId: string, uri: string): Promise<string> {
  return jsonResult(await post({ action: "readResource", connectionId, uri }));
}

async function post(body: unknown, options?: { signal?: AbortSignal; keepalive?: boolean }): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch("/api/mcp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: options?.signal,
      keepalive: options?.keepalive,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new Error(CALL_FAILURE);
  }
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message = isRecord(payload) && typeof payload.message === "string" ? payload.message : CALL_FAILURE;
    throw new Error(message);
  }
  return payload;
}

function jsonResult(payload: unknown): string {
  if (!isRecord(payload) || !("result" in payload)) throw new Error(CALL_FAILURE);
  return JSON.stringify(payload.result, null, 2);
}

function pairs(rows: { key: string; value: string }[]): Record<string, string> {
  const record: Record<string, string> = {};
  for (const row of rows) {
    const key = row.key.trim();
    if (key) record[key] = row.value;
  }
  return record;
}

function isCatalog(value: unknown): value is ServerCatalog {
  return (
    isRecord(value) &&
    Array.isArray(value.tools) &&
    Array.isArray(value.prompts) &&
    Array.isArray(value.resources) &&
    Array.isArray(value.templates)
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
