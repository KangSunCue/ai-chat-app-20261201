import {
  FunctionCallingConfigMode,
  createPartFromFunctionResponse,
  type Content,
  type FunctionDeclaration,
  type FunctionResponsePart,
  type Part,
} from "@google/genai";
import type { ChatRequestMessage } from "@/lib/chat-types";
import { createGeminiClient, geminiStreamConfig, toGeminiContents } from "@/lib/gemini";
import type { JsonSchema, McpTool, TransportKind } from "@/lib/inspector-config";
import { transportError } from "@/lib/inspector-config";
import { CALL_FAILURE } from "@/lib/mcp-request";
import { callTool, McpFailure, McpMissing, toolsForChat } from "@/lib/mcp-session";

const MAX_SERVERS = 8;
const MAX_ROUNDS = 4;
const MAX_RESULT_CHARS = 8000;

export type ChatMcpServer = {
  id: string;
  name: string;
  transport: TransportKind;
  command: string;
  args: string[];
  env: Record<string, string>;
  url: string;
  headers: Record<string, string>;
};

type PreparedTool = {
  alias: string;
  connectionId: string;
  name: string;
  server: string;
  declaration: FunctionDeclaration;
};

type ToolPayload = {
  response: Record<string, unknown>;
  parts?: FunctionResponsePart[];
  detail: string;
  images: string[];
  failed: boolean;
};

export function parseChatServers(body: unknown): ChatMcpServer[] | null {
  if (!isRecord(body) || body.servers === undefined) return [];
  if (!Array.isArray(body.servers) || body.servers.length > MAX_SERVERS) return null;
  const servers: ChatMcpServer[] = [];
  for (const item of body.servers) {
    const server = parseServer(item);
    if (!server) return null;
    servers.push(server);
  }
  return servers;
}

export async function streamChatAnswer(options: {
  messages: ChatRequestMessage[];
  servers: ChatMcpServer[];
  apiKey: string;
  model: string;
  signal: AbortSignal;
  send: (event: string, data: unknown) => void;
}) {
  const prepared = await prepareTools(options.servers, options.send, options.signal);
  const contents: Content[] = toGeminiContents(options.messages);
  const ai = createGeminiClient(options.apiKey);
  const aliases = new Map(prepared.map((tool) => [tool.alias, tool]));

  for (let round = 0; round < MAX_ROUNDS; round += 1) {
    if (options.signal.aborted) return;
    const forceAnswer = round === MAX_ROUNDS - 1 && prepared.length > 0;
    const response = await ai.models.generateContentStream({
      model: options.model,
      contents,
      config: {
        ...geminiStreamConfig(options.signal),
        ...(prepared.length > 0
          ? {
              systemInstruction:
                "필요할 때 제공된 도구를 호출하세요. 도구 결과를 바탕으로 사용자에게 한국어로 최종 답변을 작성하세요. 도구가 필요 없으면 바로 답하세요.",
              tools: [{ functionDeclarations: prepared.map((tool) => tool.declaration) }],
              ...(forceAnswer
                ? { toolConfig: { functionCallingConfig: { mode: FunctionCallingConfigMode.NONE } } }
                : {}),
            }
          : {}),
      },
    });

    const modelParts: Part[] = [];
    const calls: { id: string; name: string; args: Record<string, unknown> }[] = [];
    const seen = new Set<string>();
    const buffered: string[] = [];
    const streamNow = prepared.length === 0;

    for await (const chunk of response) {
      if (options.signal.aborted) return;
      const parts = chunk.candidates?.[0]?.content?.parts ?? [];
      let captured = false;
      for (const part of parts) {
        if (part.functionCall?.name) {
          const args = isRecord(part.functionCall.args) ? part.functionCall.args : {};
          const key = `${part.functionCall.id ?? ""}:${part.functionCall.name}:${JSON.stringify(args)}`;
          if (seen.has(key)) continue;
          seen.add(key);
          calls.push({ id: part.functionCall.id ?? crypto.randomUUID(), name: part.functionCall.name, args });
          modelParts.push(part);
          continue;
        }
        modelParts.push(part);
        if (part.thought || !part.text) continue;
        captured = true;
        if (streamNow) options.send("chunk", { text: part.text });
        else buffered.push(part.text);
      }
      if (!captured && chunk.text) {
        if (streamNow) options.send("chunk", { text: chunk.text });
        else buffered.push(chunk.text);
      }
    }

    if (calls.length === 0 || forceAnswer) {
      if (!streamNow && buffered.length > 0) options.send("chunk", { text: buffered.join("") });
      return;
    }

    contents.push({ role: "model", parts: modelParts });
    const responseParts: Part[] = [];
    for (const call of calls) {
      if (options.signal.aborted) return;
      const tool = aliases.get(call.name);
      const cardId = crypto.randomUUID();
      options.send("tool", {
        id: cardId,
        server: tool?.server ?? "MCP",
        name: tool?.name ?? call.name,
        arguments: displayArgs(call.args),
        status: "running",
      });
      const payload = tool
        ? await runTool(tool, call.args)
        : failedPayload("알 수 없는 도구입니다.");
      options.send("tool", {
        id: cardId,
        server: tool?.server ?? "MCP",
        name: tool?.name ?? call.name,
        status: payload.failed ? "error" : "done",
        detail: payload.detail,
        ...(payload.images.length > 0 ? { images: payload.images } : {}),
      });
      responseParts.push(
        createPartFromFunctionResponse(call.id, call.name, payload.response, payload.parts),
      );
    }
    contents.push({ role: "user", parts: responseParts });
  }
}

async function prepareTools(
  servers: ChatMcpServer[],
  send: (event: string, data: unknown) => void,
  signal: AbortSignal,
) {
  const prepared: PreparedTool[] = [];
  const used = new Set<string>();
  for (const server of servers) {
    if (signal.aborted) break;
    const invalid = transportError(server);
    if (invalid) {
      send("notice", { message: `${server.name}: ${invalid}` });
      continue;
    }
    try {
      const opened = await toolsForChat(server.id, {
        transport: server.transport,
        command: server.command,
        args: server.args,
        env: server.env,
        url: server.url,
        headers: server.headers,
      });
      for (const tool of opened.tools) {
        const alias = uniqueAlias(tool.name, server.name, used);
        prepared.push({
          alias,
          connectionId: opened.connectionId,
          name: tool.name,
          server: server.name,
          declaration: toDeclaration(alias, server.name, tool),
        });
      }
    } catch (error) {
      send("notice", { message: `${server.name} 서버에 연결하지 못했습니다.` });
      if (error instanceof McpFailure || error instanceof McpMissing) continue;
    }
  }
  return prepared;
}

async function runTool(tool: PreparedTool, args: Record<string, unknown>): Promise<ToolPayload> {
  try {
    return formatToolResult(await callTool(tool.connectionId, tool.name, args));
  } catch (error) {
    return failedPayload(safeToolError(error));
  }
}

function formatToolResult(result: unknown): ToolPayload {
  if (!isRecord(result)) return textPayload(preview(result), false);
  const failed = result.isError === true;
  const blocks = Array.isArray(result.content) ? result.content : [];
  const texts: string[] = [];
  const images: { mimeType: string; data: string }[] = [];
  for (const block of blocks) {
    if (!isRecord(block)) continue;
    if (block.type === "text" && typeof block.text === "string") texts.push(block.text);
    if (block.type === "image" && typeof block.data === "string") {
      const image = imageData(block.data, block.mimeType);
      if (image) images.push(image);
    }
  }
  const text = texts.join("\n").trim();
  const output = (text || (images.length > 0 ? "이미지를 생성했습니다." : "결과가 없습니다.")).slice(0, MAX_RESULT_CHARS);
  const detail = output.slice(0, 500);
  const shown = images.slice(0, 2);
  return {
    response: failed ? { error: output } : { output },
    ...(shown.length > 0
      ? { parts: shown.map((image) => ({ inlineData: { mimeType: image.mimeType, data: image.data } })) }
      : {}),
    detail,
    images: shown.map((image) => `data:${image.mimeType};base64,${image.data}`),
    failed,
  };
}

function textPayload(detail: string, failed: boolean): ToolPayload {
  const output = detail.slice(0, MAX_RESULT_CHARS);
  return {
    response: failed ? { error: output } : { output },
    detail: output.slice(0, 500),
    images: [],
    failed,
  };
}

function failedPayload(detail: string): ToolPayload {
  return textPayload(detail, true);
}

function toDeclaration(alias: string, serverName: string, tool: McpTool): FunctionDeclaration {
  const description = [`[${serverName}]`, tool.description || tool.name].join(" ").slice(0, 1024);
  const parameters = parametersSchema(tool.inputSchema);
  return {
    name: alias,
    description,
    ...(parameters ? { parametersJsonSchema: parameters } : {}),
  };
}

function parametersSchema(schema: JsonSchema): Record<string, unknown> | undefined {
  if (!schema.properties || Object.keys(schema.properties).length === 0) return undefined;
  return {
    type: "object",
    properties: schema.properties,
    ...(schema.required && schema.required.length > 0 ? { required: schema.required } : {}),
  };
}

function uniqueAlias(toolName: string, serverName: string, used: Set<string>) {
  const plain = sanitize(toolName);
  const scoped = sanitize(`${serverName}__${toolName}`);
  let alias = used.has(plain) ? scoped : plain;
  if (!/^[A-Za-z_]/.test(alias)) alias = `tool_${alias}`;
  alias = alias.slice(0, 120) || "tool";
  let candidate = alias;
  let index = 2;
  while (used.has(candidate)) {
    candidate = `${alias.slice(0, 110)}_${index}`;
    index += 1;
  }
  used.add(candidate);
  return candidate;
}

function sanitize(value: string) {
  return value.replace(/[^A-Za-z0-9_.:-]/g, "_").replace(/_+/g, "_").replace(/^_+/, "");
}

function displayArgs(args: Record<string, unknown>): Record<string, unknown> {
  const encoded = JSON.stringify(args, (_key, value) => {
    if (typeof value === "string" && value.length > 2000) return `${value.slice(0, 2000)}…`;
    return value;
  });
  const parsed: unknown = encoded ? JSON.parse(encoded) : {};
  return isRecord(parsed) ? parsed : {};
}

function imageData(data: string, mimeType: unknown): { mimeType: string; data: string } | null {
  const trimmed = data.replace(/\s/g, "");
  if (trimmed.length < 16 || trimmed.length > 4_000_000 || !/^[a-z0-9+/]+=*$/i.test(trimmed)) return null;
  const mime =
    typeof mimeType === "string" && /^image\/[a-z0-9.+-]+$/i.test(mimeType) ? mimeType : sniffImage(trimmed);
  if (!mime) return null;
  return { mimeType: mime, data: trimmed };
}

function sniffImage(data: string) {
  if (data.startsWith("/9j/")) return "image/jpeg";
  if (data.startsWith("iVBORw0KGgo")) return "image/png";
  if (data.startsWith("R0lGOD")) return "image/gif";
  if (data.startsWith("UklGR")) return "image/webp";
  return null;
}

function preview(value: unknown) {
  if (typeof value === "string") return value.slice(0, 500);
  try {
    return JSON.stringify(value).slice(0, 500);
  } catch {
    return "결과를 읽지 못했습니다.";
  }
}

function safeToolError(error: unknown) {
  if (error instanceof McpMissing) return "연결이 없습니다. 다시 시도해 주세요.";
  if (error instanceof McpFailure) return error.message;
  if (error instanceof Error && error.message.length > 0 && error.message.length < 200 && !/token|key|secret|authorization/i.test(error.message)) {
    return error.message;
  }
  return CALL_FAILURE;
}

function parseServer(value: unknown): ChatMcpServer | null {
  if (!isRecord(value)) return null;
  if (value.transport !== "stdio" && value.transport !== "streamable-http") return null;
  const id = shortText(value.id, 80);
  const name = shortText(value.name, 80);
  const command = bounded(value.command, 1000);
  const url = bounded(value.url, 2000);
  const args = stringList(value.args, 100, 4000);
  const env = stringRecord(value.env, 50, 200, 8000);
  const headers = stringRecord(value.headers, 50, 200, 8000);
  if (!id || !/^[A-Za-z0-9_-]+$/.test(id) || !name?.trim() || command === null || url === null || !args || !env || !headers) {
    return null;
  }
  return { id, name: name.trim(), transport: value.transport, command, args, env, url, headers };
}

function shortText(value: unknown, max: number) {
  return typeof value === "string" && value.length <= max ? value : null;
}

function bounded(value: unknown, max: number) {
  if (typeof value !== "string" || value.length > max) return null;
  return value;
}

function stringList(value: unknown, maxItems: number, maxLength: number) {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > maxItems) return null;
  if (value.some((item) => typeof item !== "string" || item.length > maxLength)) return null;
  return value;
}

function stringRecord(value: unknown, maxItems: number, maxKey: number, maxValue: number) {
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
