import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import type {
  JsonSchema,
  McpPrompt,
  McpResource,
  McpResourceTemplate,
  McpTool,
  ServerCatalog,
} from "@/lib/inspector-config";
import { CONNECT_FAILURE, type McpConnectInput } from "@/lib/mcp-request";

const IDLE_MS = 15 * 60 * 1000;
const CLIENT_INFO = { name: "ai-chat-app", version: "0.1.0" };

type LiveSession = {
  client: Client;
  timer: ReturnType<typeof setTimeout>;
};

const globalSessions = globalThis as typeof globalThis & {
  __aiChatMcpSessions?: Map<string, LiveSession>;
};

export class McpMissing extends Error {
  constructor() {
    super("missing");
    this.name = "McpMissing";
  }
}

export class McpFailure extends Error {
  constructor(message: string) {
    super(message);
    this.name = "McpFailure";
  }
}

export async function openSession(input: McpConnectInput): Promise<{ connectionId: string; catalog: ServerCatalog }> {
  const client = await connectClient(input);
  try {
    const catalog = await loadCatalog(client);
    const connectionId = crypto.randomUUID();
    const timer = setTimeout(() => {
      void closeSession(connectionId);
    }, IDLE_MS);
    sessions().set(connectionId, { client, timer });
    return { connectionId, catalog };
  } catch (error) {
    await client.close().catch(() => undefined);
    throw failure(error);
  }
}

export async function closeSession(connectionId: string): Promise<boolean> {
  const session = sessions().get(connectionId);
  if (!session) return false;
  sessions().delete(connectionId);
  clearTimeout(session.timer);
  await session.client.close().catch(() => undefined);
  return true;
}

export async function callTool(connectionId: string, name: string, args: Record<string, unknown>): Promise<unknown> {
  const client = await liveClient(connectionId);
  return client.callTool({ name, arguments: args });
}

export async function getPrompt(
  connectionId: string,
  name: string,
  args: Record<string, string>,
): Promise<unknown> {
  const client = await liveClient(connectionId);
  return client.getPrompt({ name, arguments: args });
}

export async function readResource(connectionId: string, uri: string): Promise<unknown> {
  const client = await liveClient(connectionId);
  return client.readResource({ uri });
}

type ChatOwner = {
  signature: string;
  connectionId: string;
  tools: McpTool[];
};

const ownerGlobal = globalThis as typeof globalThis & {
  __aiChatMcpOwners?: Map<string, ChatOwner>;
  __aiChatMcpOwnerLocks?: Map<string, Promise<ChatOwner>>;
};

export async function toolsForChat(
  serverId: string,
  input: McpConnectInput,
): Promise<{ connectionId: string; tools: McpTool[] }> {
  const signature = JSON.stringify(input);
  const current = chatOwners().get(serverId);
  if (current?.signature === signature && sessions().has(current.connectionId)) {
    try {
      await liveClient(current.connectionId);
      return { connectionId: current.connectionId, tools: current.tools };
    } catch (error) {
      if (!(error instanceof McpMissing)) throw error;
    }
  }

  const locks = ownerLocks();
  const pending = locks.get(serverId);
  if (pending) {
    const owner = await pending.catch(() => null);
    if (owner?.signature === signature && sessions().has(owner.connectionId)) {
      return { connectionId: owner.connectionId, tools: owner.tools };
    }
  }

  const opening = openChatOwner(serverId, signature, input);
  locks.set(serverId, opening);
  try {
    const owner = await opening;
    return { connectionId: owner.connectionId, tools: owner.tools };
  } finally {
    locks.delete(serverId);
  }
}

async function openChatOwner(serverId: string, signature: string, input: McpConnectInput): Promise<ChatOwner> {
  const stale = chatOwners().get(serverId);
  if (stale) {
    chatOwners().delete(serverId);
    await closeSession(stale.connectionId);
  }
  const opened = await openSession(input);
  const owner = { signature, connectionId: opened.connectionId, tools: opened.catalog.tools };
  chatOwners().set(serverId, owner);
  return owner;
}

function chatOwners() {
  ownerGlobal.__aiChatMcpOwners ??= new Map();
  return ownerGlobal.__aiChatMcpOwners;
}

function ownerLocks() {
  ownerGlobal.__aiChatMcpOwnerLocks ??= new Map();
  return ownerGlobal.__aiChatMcpOwnerLocks;
}

async function connectClient(input: McpConnectInput): Promise<Client> {
  try {
    return await startClient(input, input.command);
  } catch (error) {
    if (input.transport === "stdio" && isEnoent(error) && canRetryCmd(input.command)) {
      try {
        return await startClient(input, `${input.command}.cmd`);
      } catch (retryError) {
        throw failure(retryError);
      }
    }
    throw failure(error);
  }
}

async function startClient(input: McpConnectInput, command: string): Promise<Client> {
  const client = new Client(CLIENT_INFO);
  try {
    if (input.transport === "stdio") {
      await client.connect(
        new StdioClientTransport({
          command,
          args: input.args,
          ...(Object.keys(input.env).length > 0 ? { env: input.env } : {}),
        }),
      );
    } else {
      await client.connect(
        new StreamableHTTPClientTransport(new URL(input.url), {
          ...(Object.keys(input.headers).length > 0 ? { requestInit: { headers: input.headers } } : {}),
        }),
      );
    }
    return client;
  } catch (error) {
    await client.close().catch(() => undefined);
    throw error;
  }
}

async function loadCatalog(client: Client): Promise<ServerCatalog> {
  const [tools, prompts, resources, templates] = await Promise.all([
    client.listTools(),
    client.listPrompts(),
    client.listResources(),
    client.listResourceTemplates(),
  ]);
  return {
    tools: tools.tools.map(toTool),
    prompts: prompts.prompts.map(toPrompt),
    resources: resources.resources.map(toResource),
    templates: templates.resourceTemplates.map(toTemplate),
  };
}

async function liveClient(connectionId: string): Promise<Client> {
  const session = sessions().get(connectionId);
  if (!session) throw new McpMissing();
  clearTimeout(session.timer);
  session.timer = setTimeout(() => {
    void closeSession(connectionId);
  }, IDLE_MS);
  return session.client;
}

function sessions(): Map<string, LiveSession> {
  globalSessions.__aiChatMcpSessions ??= new Map();
  return globalSessions.__aiChatMcpSessions;
}

function failure(error: unknown): McpFailure {
  if (error instanceof McpFailure) return error;
  return new McpFailure(CONNECT_FAILURE);
}

function isEnoent(error: unknown): boolean {
  return !!error && typeof error === "object" && "code" in error && error.code === "ENOENT";
}

function canRetryCmd(command: string): boolean {
  return process.platform === "win32" && !/[\\/]/.test(command) && !/\.(cmd|exe|bat)$/i.test(command);
}

function toTool(tool: { name: string; description?: string; inputSchema?: unknown }): McpTool {
  return {
    name: tool.name,
    description: tool.description ?? "",
    inputSchema: toSchema(tool.inputSchema),
  };
}

function toPrompt(prompt: {
  name: string;
  description?: string;
  arguments?: { name: string; description?: string; required?: boolean }[];
}): McpPrompt {
  return {
    name: prompt.name,
    description: prompt.description ?? "",
    arguments: (prompt.arguments ?? []).map((argument) => ({
      name: argument.name,
      description: argument.description ?? "",
      required: argument.required === true,
    })),
  };
}

function toResource(resource: { uri: string; name: string; description?: string; mimeType?: string }): McpResource {
  return {
    uri: resource.uri,
    name: resource.name,
    description: resource.description ?? "",
    mimeType: resource.mimeType ?? "",
  };
}

function toTemplate(template: {
  uriTemplate: string;
  name: string;
  description?: string;
  mimeType?: string;
}): McpResourceTemplate {
  return {
    uriTemplate: template.uriTemplate,
    name: template.name,
    description: template.description ?? "",
    mimeType: template.mimeType ?? "",
  };
}

function toSchema(value: unknown): JsonSchema {
  if (!isRecord(value)) return {};
  const properties = isRecord(value.properties)
    ? Object.fromEntries(Object.entries(value.properties).map(([key, property]) => [key, toSchema(property)]))
    : undefined;
  return {
    type: schemaType(value.type),
    description: typeof value.description === "string" ? value.description : undefined,
    enum: enumValues(value.enum),
    properties,
    required: stringArray(value.required),
  };
}

function schemaType(value: unknown): JsonSchema["type"] {
  if (
    value === "string" ||
    value === "number" ||
    value === "integer" ||
    value === "boolean" ||
    value === "object" ||
    value === "array"
  ) {
    return value;
  }
  return undefined;
}

function enumValues(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const items = value.filter((item) => ["string", "number", "boolean"].includes(typeof item)).map(String);
  return items.length > 0 ? items : undefined;
}

function stringArray(value: unknown): string[] | undefined {
  if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) return undefined;
  return value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
