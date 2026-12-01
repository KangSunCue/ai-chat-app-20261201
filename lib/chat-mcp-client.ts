import type { InspectorServer } from "@/lib/inspector-config";
import { loadInspectorState } from "@/lib/inspector-storage";

const MAX_SERVERS = 8;

export function connectedServerNames() {
  return connectedServers().map((server) => server.name);
}

export function mcpServersForChat() {
  return connectedServers().slice(0, MAX_SERVERS).map((server) => ({
    id: server.id,
    name: server.name.trim(),
    transport: server.transport,
    command: server.command.trim(),
    args: server.argsText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean),
    env: pairs(server.env),
    url: server.url.trim(),
    headers: pairs(server.headers),
  }));
}

function connectedServers() {
  return loadInspectorState().servers.filter((server) => server.status === "connected" && server.name.trim());
}

function pairs(rows: InspectorServer["env"]) {
  const record: Record<string, string> = {};
  for (const row of rows) {
    const key = row.key.trim();
    if (key) record[key] = row.value;
  }
  return record;
}
