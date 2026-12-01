"use client";

import { useState } from "react";
import { Download, Plus, Trash2, Upload } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { ImportDialog } from "@/app/inspector/import-dialog";
import { serversToJson, type InspectorServer } from "@/lib/inspector-config";
import { cn } from "cn";

type ServerListProps = {
  servers: InspectorServer[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onAdd: () => void;
  onRemove: (id: string) => void;
  onImport: (servers: InspectorServer[]) => void;
};

export function ServerList({ servers, selectedId, onSelect, onAdd, onRemove, onImport }: ServerListProps) {
  const [importOpen, setImportOpen] = useState(false);

  function exportServers() {
    const blob = new Blob([serversToJson(servers)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "mcp-servers.json";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <aside className="flex max-h-72 min-h-0 w-full shrink-0 flex-col overflow-hidden border-b border-border lg:h-full lg:max-h-none lg:w-80 lg:border-r lg:border-b-0">
      <div className="flex items-center justify-between px-4 py-3">
        <h2 className="text-sm font-semibold">서버</h2>
        <Badge variant="secondary">{servers.length}</Badge>
      </div>
      <div className="flex flex-wrap gap-2 px-3 pb-3">
        <Button type="button" size="sm" onClick={onAdd}>
          <Plus />
          추가
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={() => setImportOpen(true)}>
          <Upload />
          가져오기
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={exportServers} disabled={servers.length === 0}>
          <Download />
          내보내기
        </Button>
      </div>
      <Separator />
      <div className="min-h-0 flex-1 overflow-y-auto p-2 pb-4">
        {servers.length === 0 ? (
          <p className="px-2 py-3 text-sm text-muted-foreground">아직 서버가 없습니다.</p>
        ) : (
          <ul className="flex flex-col gap-1" aria-label="MCP 서버">
            {servers.map((server) => {
              const selected = server.id === selectedId;
              return (
                <li key={server.id} className={cn("flex items-start gap-1 rounded-lg pr-1", selected && "bg-muted")}>
                  <button
                    type="button"
                    aria-current={selected ? "true" : undefined}
                    onClick={() => onSelect(server.id)}
                    className="min-w-0 flex-1 rounded-lg px-2.5 py-2 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    <span className="block truncate text-sm font-medium">{server.name}</span>
                    <span className="mt-1 flex flex-wrap items-center gap-1.5">
                      <Badge variant="outline">{server.transport === "stdio" ? "STDIO" : "HTTP"}</Badge>
                      <Badge variant={server.status === "connected" ? "default" : "secondary"}>
                        {server.status === "connected" ? "연결됨" : "대기"}
                      </Badge>
                    </span>
                  </button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`${server.name} 삭제`}
                    onClick={() => onRemove(server.id)}
                  >
                    <Trash2 />
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <ImportDialog open={importOpen} onOpenChange={setImportOpen} onImport={onImport} />
    </aside>
  );
}
