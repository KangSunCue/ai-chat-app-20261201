import { transportError, type TransportKind } from "@/lib/inspector-config";

export const CONNECT_FAILURE = "서버에 연결하지 못했습니다. 다시 시도해 주세요.";
export const CALL_FAILURE = "요청을 처리하지 못했습니다. 다시 시도해 주세요.";
export const MISSING_CONNECTION = "연결이 없습니다. 다시 연결해 주세요.";

export type McpConnectInput = {
  transport: TransportKind;
  command: string;
  args: string[];
  env: Record<string, string>;
  url: string;
  headers: Record<string, string>;
};

export type McpAction =
  | ({ action: "connect" } & McpConnectInput)
  | { action: "disconnect"; connectionId: string }
  | { action: "callTool"; connectionId: string; name: string; arguments: Record<string, unknown> }
  | { action: "getPrompt"; connectionId: string; name: string; arguments: Record<string, string> }
  | { action: "readResource"; connectionId: string; uri: string };

export function parseMcpAction(value: unknown): McpAction | null {
  if (!isRecord(value) || typeof value.action !== "string") return null;
  if (value.action === "connect") return parseConnect(value);
  if (value.action === "disconnect") {
    const connectionId = shortId(value.connectionId);
    return connectionId ? { action: "disconnect", connectionId } : null;
  }
  if (value.action === "callTool") return parseCall(value);
  if (value.action === "getPrompt") return parsePrompt(value);
  if (value.action === "readResource") return parseRead(value);
  return null;
}

export function connectInputError(input: McpConnectInput): string | null {
  return transportError(input);
}

function parseConnect(value: Record<string, unknown>): McpAction | null {
  if (value.transport !== "stdio" && value.transport !== "streamable-http") return null;
  const command = bounded(value.command, 1000);
  const url = bounded(value.url, 2000);
  const args = stringList(value.args, 100, 4000);
  const env = stringRecord(value.env, 50, 200, 8000);
  const headers = stringRecord(value.headers, 50, 200, 8000);
  if (command === null || url === null || !args || !env || !headers) return null;
  return { action: "connect", transport: value.transport, command, args, env, url, headers };
}

function parseCall(value: Record<string, unknown>): McpAction | null {
  const connectionId = shortId(value.connectionId);
  const name = bounded(value.name, 200);
  if (!connectionId || !name || !isRecord(value.arguments)) return null;
  return { action: "callTool", connectionId, name, arguments: value.arguments };
}

function parsePrompt(value: Record<string, unknown>): McpAction | null {
  const connectionId = shortId(value.connectionId);
  const name = bounded(value.name, 200);
  const args = stringRecord(value.arguments, 50, 200, 8000);
  if (!connectionId || !name || !args) return null;
  return { action: "getPrompt", connectionId, name, arguments: args };
}

function parseRead(value: Record<string, unknown>): McpAction | null {
  const connectionId = shortId(value.connectionId);
  const uri = bounded(value.uri, 4000);
  if (!connectionId || !uri) return null;
  return { action: "readResource", connectionId, uri };
}

function shortId(value: unknown): string | null {
  return typeof value === "string" && /^[0-9a-f-]{36}$/i.test(value) ? value : null;
}

function bounded(value: unknown, max: number): string | null {
  if (typeof value !== "string" || value.length > max) return null;
  return value;
}

function stringList(value: unknown, maxItems: number, maxLength: number): string[] | null {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > maxItems) return null;
  if (value.some((item) => typeof item !== "string" || item.length > maxLength)) return null;
  return value;
}

function stringRecord(
  value: unknown,
  maxItems: number,
  maxKey: number,
  maxValue: number,
): Record<string, string> | null {
  if (value === undefined) return {};
  if (!isRecord(value)) return null;
  const entries = Object.entries(value);
  if (entries.length > maxItems) return null;
  const record: Record<string, string> = {};
  for (const [key, item] of entries) {
    if (!key.trim() || key.length > maxKey || typeof item !== "string" || item.length > maxValue) return null;
    record[key] = item;
  }
  return record;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
