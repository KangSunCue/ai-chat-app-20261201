"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { LogOut, MessagesSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CapabilityPanel } from "@/app/inspector/capability-panel";
import { ConnectionForm } from "@/app/inspector/connection-form";
import { connectMcp, disconnectMcp } from "@/app/inspector/mcp-api";
import { ServerList } from "@/app/inspector/server-list";
import { connectionError, createServer, type InspectorServer, type ServerCatalog } from "@/lib/inspector-config";
import {
  ensureInspectorState,
  getInspectorStorageError,
  loadInspectorState,
  saveInspectorState,
  subscribeToInspectorError,
} from "@/lib/inspector-storage";
import { signOut } from "@/lib/auth";
import { CALL_FAILURE } from "@/lib/mcp-request";

const connectionKeys = new Set(["transport", "command", "argsText", "env", "url", "headers"]);

export function InspectorScreen() {
  const [servers, setServers] = useState<InspectorServer[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [catalogs, setCatalogs] = useState<Record<string, ServerCatalog>>({});
  const [ready, setReady] = useState(false);
  const storageError = useSyncExternalStore(subscribeToInspectorError, getInspectorStorageError, () => null);
  const serversRef = useRef(servers);
  const requestRef = useRef(0);
  const leaveRef = useRef(new AbortController());
  const liveIds = useRef(new Set<string>());
  const selected = servers.find((server) => server.id === selectedId) ?? null;
  const catalog = selected ? (catalogs[selected.id] ?? null) : null;

  useEffect(() => {
    serversRef.current = servers;
  }, [servers]);

  useEffect(() => {
    const leave = new AbortController();
    leaveRef.current = leave;
    const onLeave = () => {
      requestRef.current += 1;
      leave.abort();
      for (const id of liveIds.current) disconnectMcp(id);
      liveIds.current.clear();
    };
    window.addEventListener("pagehide", onLeave);
    return () => {
      window.removeEventListener("pagehide", onLeave);
      onLeave();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void ensureInspectorState().then((loaded) => {
      if (cancelled || !loaded) return;
      const stored = loadInspectorState();
      const restored = stored.servers.map((server) => ({
        ...server,
        status: "idle" as const,
        connectionId: null,
      }));
      serversRef.current = restored;
      setServers(restored);
      setSelectedId(stored.selectedId);
      setReady(true);
      for (const server of stored.servers) {
        if (server.status === "connected") {
          void connect({ ...server, status: "idle", connectionId: null });
        }
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    saveInspectorState(servers, selectedId);
  }, [ready, servers, selectedId]);

  function dropConnection(server: InspectorServer | undefined) {
    if (!server?.connectionId) return;
    liveIds.current.delete(server.connectionId);
    disconnectMcp(server.connectionId);
    setCatalogs((current) => {
      if (!(server.id in current)) return current;
      const next = { ...current };
      delete next[server.id];
      return next;
    });
  }

  function addServer() {
    const server = createServer();
    setServers((current) => [...current, server]);
    setSelectedId(server.id);
  }

  function removeServer(id: string) {
    requestRef.current += 1;
    dropConnection(servers.find((server) => server.id === id));
    const next = servers.filter((server) => server.id !== id);
    setServers(next);
    if (selectedId === id) setSelectedId(next[0]?.id ?? null);
  }

  function replaceServers(next: InspectorServer[]) {
    requestRef.current += 1;
    for (const server of servers) dropConnection(server);
    setCatalogs({});
    setServers(next);
    setSelectedId(next[0]?.id ?? null);
  }

  function editServer(id: string, patch: Partial<InspectorServer>) {
    const touchesConnection = Object.keys(patch).some((key) => connectionKeys.has(key));
    if (touchesConnection) {
      requestRef.current += 1;
      dropConnection(servers.find((server) => server.id === id));
    }
    setServers((current) =>
      current.map((server) => {
        if (server.id !== id) return server;
        return touchesConnection
          ? { ...server, ...patch, status: "idle", connectionId: null }
          : { ...server, ...patch };
      }),
    );
  }

  async function connect(server: InspectorServer): Promise<string | null> {
    const invalid = connectionError(server);
    if (invalid) return invalid;
    const request = ++requestRef.current;
    try {
      const result = await connectMcp(server, leaveRef.current.signal);
      const stillThere = serversRef.current.some((item) => item.id === server.id);
      if (requestRef.current !== request || !stillThere || leaveRef.current.signal.aborted) {
        disconnectMcp(result.connectionId);
        return null;
      }
      liveIds.current.add(result.connectionId);
      setServers((current) =>
        current.map((item) =>
          item.id === server.id ? { ...item, status: "connected", connectionId: result.connectionId } : item,
        ),
      );
      setCatalogs((current) => ({ ...current, [server.id]: result.catalog }));
      return null;
    } catch (error) {
      if (leaveRef.current.signal.aborted) return null;
      if (error instanceof DOMException && error.name === "AbortError") return null;
      return error instanceof Error ? error.message : CALL_FAILURE;
    }
  }

  return (
    <div className="flex h-dvh flex-col overflow-hidden text-foreground">
      <header className="flex shrink-0 items-start justify-between gap-3 border-b border-border px-4 py-3">
        <div>
          <h1 className="text-base font-semibold">MCP 인스펙터</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            서버를 추가해 도구, 프롬프트, 리소스를 시험합니다. 서버 설정은 로그인한 계정에 저장되고, 연결 중이던 서버는 다시 연결합니다.
          </p>
          {storageError ? <p className="mt-1 text-sm text-destructive">{storageError}</p> : null}
        </div>
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
          <Button variant="outline" nativeButton={false} render={<Link href="/" />}>
            <MessagesSquare />
            채팅
          </Button>
          <Button type="button" variant="outline" onClick={() => void signOut()}>
            <LogOut />
            로그아웃
          </Button>
        </div>
      </header>
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
        <ServerList
          servers={servers}
          selectedId={selectedId}
          onSelect={setSelectedId}
          onAdd={addServer}
          onRemove={removeServer}
          onImport={replaceServers}
        />
        <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          {selected ? (
            <>
              <section className="max-h-[45%] min-h-0 shrink-0 overflow-y-auto border-b border-border px-4 pt-4 pb-6">
                <ConnectionForm
                  key={selected.id}
                  server={selected}
                  onEdit={(patch) => editServer(selected.id, patch)}
                  onConnect={() => connect(selected)}
                  onDisconnect={() => {
                    dropConnection(selected);
                    setServers((current) =>
                      current.map((item) =>
                        item.id === selected.id ? { ...item, status: "idle", connectionId: null } : item,
                      ),
                    );
                  }}
                />
              </section>
              <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
                <CapabilityPanel catalog={selected.status === "connected" ? catalog : null} connectionId={selected.connectionId} />
              </div>
            </>
          ) : (
            <div className="flex flex-1 items-center justify-center px-6 py-16">
              <p className="max-w-md text-center text-sm leading-6 text-muted-foreground">
                서버를 추가하거나 JSON 설정을 가져오면 연결 화면이 열립니다.
              </p>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
