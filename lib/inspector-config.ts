export type TransportKind = "stdio" | "streamable-http";

export type ConnectionStatus = "idle" | "connected";

export type Pair = {
  id: string;
  key: string;
  value: string;
};

export type InspectorServer = {
  id: string;
  name: string;
  transport: TransportKind;
  command: string;
  argsText: string;
  env: Pair[];
  url: string;
  headers: Pair[];
  status: ConnectionStatus;
  connectionId: string | null;
};

export type JsonSchema = {
  type?: "string" | "number" | "integer" | "boolean" | "object" | "array";
  description?: string;
  enum?: string[];
  properties?: Record<string, JsonSchema>;
  required?: string[];
};

export type PromptArgument = {
  name: string;
  description: string;
  required: boolean;
};

export type McpTool = {
  name: string;
  description: string;
  inputSchema: JsonSchema;
};

export type McpPrompt = {
  name: string;
  description: string;
  arguments: PromptArgument[];
};

export type McpResource = {
  uri: string;
  name: string;
  description: string;
  mimeType: string;
};

export type McpResourceTemplate = {
  uriTemplate: string;
  name: string;
  description: string;
  mimeType: string;
};

export type ServerCatalog = {
  tools: McpTool[];
  prompts: McpPrompt[];
  resources: McpResource[];
  templates: McpResourceTemplate[];
};

export function createServer(): InspectorServer {
  return {
    id: crypto.randomUUID(),
    name: "새 서버",
    transport: "stdio",
    command: "",
    argsText: "",
    env: [],
    url: "",
    headers: [],
    status: "idle",
    connectionId: null,
  };
}

export function createPair(): Pair {
  return { id: crypto.randomUUID(), key: "", value: "" };
}

export function connectionError(server: InspectorServer): string | null {
  if (!server.name.trim()) return "서버 이름을 입력하세요.";
  return transportError(server);
}

export function transportError(input: {
  transport: TransportKind;
  command: string;
  url: string;
}): string | null {
  if (input.transport === "stdio") {
    if (!input.command.trim()) return "실행 명령을 입력하세요.";
    return null;
  }
  const url = input.url.trim();
  if (!url) return "URL을 입력하세요.";
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return "URL은 http 또는 https로 시작해야 합니다.";
    }
  } catch {
    return "URL 형식이 올바르지 않습니다.";
  }
  return null;
}

export function serversToJson(servers: InspectorServer[]): string {
  const used = new Set<string>();
  const mcpServers: Record<string, unknown> = {};
  for (const server of servers) {
    const name = uniqueName(server.name, used);
    mcpServers[name] = server.transport === "stdio" ? stdioEntry(server) : httpEntry(server);
  }
  return `${JSON.stringify({ mcpServers }, null, 2)}\n`;
}

export function serversFromJson(raw: string): { servers: InspectorServer[] } | { error: string } {
  const text = raw.trim();
  if (!text) return { error: "JSON을 입력하세요." };

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { error: "JSON 형식이 아닙니다." };
  }

  if (!isRecord(parsed) || !isRecord(parsed.mcpServers)) {
    return { error: "mcpServers 객체가 필요합니다." };
  }

  const servers: InspectorServer[] = [];
  for (const [name, value] of Object.entries(parsed.mcpServers)) {
    const label = name.trim();
    if (!label) return { error: "서버 이름이 비어 있습니다." };
    if (!isRecord(value)) return { error: `${label} 서버 설정이 객체가 아닙니다.` };
    const server = serverFromEntry(label, value);
    if (typeof server === "string") return { error: server };
    servers.push(server);
  }
  return { servers };
}

function stdioEntry(server: InspectorServer) {
  const args = server.argsText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const env = pairsToRecord(server.env);
  return {
    command: server.command.trim(),
    ...(args.length > 0 ? { args } : {}),
    ...(env ? { env } : {}),
  };
}

function httpEntry(server: InspectorServer) {
  const headers = pairsToRecord(server.headers);
  return {
    type: "streamable-http",
    url: server.url.trim(),
    ...(headers ? { headers } : {}),
  };
}

function pairsToRecord(pairs: Pair[]): Record<string, string> | undefined {
  const record: Record<string, string> = {};
  for (const pair of pairs) {
    const key = pair.key.trim();
    if (!key) continue;
    record[key] = pair.value;
  }
  return Object.keys(record).length > 0 ? record : undefined;
}

function uniqueName(name: string, used: Set<string>): string {
  const base = name.trim() || "server";
  if (!used.has(base)) {
    used.add(base);
    return base;
  }
  let index = 2;
  while (used.has(`${base}-${index}`)) index += 1;
  const next = `${base}-${index}`;
  used.add(next);
  return next;
}

function serverFromEntry(name: string, entry: Record<string, unknown>): InspectorServer | string {
  const transport = readTransport(entry);
  if (transport !== "stdio" && transport !== "streamable-http") return `${name} 서버: ${transport}`;

  const server = createServer();
  server.name = name;
  server.transport = transport;

  if (transport === "stdio") {
    if (typeof entry.command !== "string") return `${name} 서버의 command는 문자열이어야 합니다.`;
    const args = readArgs(entry.args);
    if (typeof args === "string") return `${name} 서버의 ${args}`;
    const env = readPairs(entry.env);
    if (typeof env === "string") return `${name} 서버의 env는 ${env}`;
    return { ...server, command: entry.command, argsText: args.join("\n"), env };
  }

  if (typeof entry.url !== "string" || !entry.url.trim()) return `${name} 서버의 url이 필요합니다.`;
  const headers = readPairs(entry.headers);
  if (typeof headers === "string") return `${name} 서버의 headers는 ${headers}`;
  return { ...server, url: entry.url.trim(), headers };
}

function readTransport(entry: Record<string, unknown>): TransportKind | string {
  const declared =
    typeof entry.type === "string" ? entry.type : typeof entry.transport === "string" ? entry.transport : undefined;
  const hasCommand = "command" in entry;
  const hasUrl = "url" in entry;

  if (declared === "sse") return "SSE 전송은 지원하지 않습니다.";
  if (declared && declared !== "stdio" && declared !== "http" && declared !== "streamable-http") {
    return "지원하지 않는 전송 방식입니다.";
  }

  const kind: TransportKind | undefined =
    declared === "stdio"
      ? "stdio"
      : declared === "http" || declared === "streamable-http"
        ? "streamable-http"
        : hasUrl && !hasCommand
          ? "streamable-http"
          : hasCommand && !hasUrl
            ? "stdio"
            : undefined;

  if (!kind || (hasCommand && hasUrl)) return "command 또는 url 중 하나만 있어야 합니다.";
  if (kind === "stdio" && !hasCommand) return "command가 필요합니다.";
  if (kind === "streamable-http" && !hasUrl) return "url이 필요합니다.";
  return kind;
}

function readArgs(value: unknown): string[] | string {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) {
    return "args는 문자열 배열이어야 합니다.";
  }
  return value;
}

function readPairs(value: unknown): Pair[] | string {
  if (value === undefined) return [];
  if (!isRecord(value)) return "객체여야 합니다.";
  const pairs: Pair[] = [];
  for (const [key, item] of Object.entries(value)) {
    if (typeof item !== "string" && typeof item !== "number" && typeof item !== "boolean") {
      return "문자열 값만 사용할 수 있습니다.";
    }
    pairs.push({ id: crypto.randomUUID(), key, value: String(item) });
  }
  return pairs;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
