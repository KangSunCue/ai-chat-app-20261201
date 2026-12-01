"use client";

import { useState } from "react";
import { InspectorList, InspectorListItem, TesterSplit } from "@/app/inspector/inspector-list";
import { ResultView, RunAction } from "@/app/inspector/result-view";
import { SchemaForm } from "@/app/inspector/schema-form";
import { runTool } from "@/app/inspector/mcp-api";
import { useInspectorRun } from "@/app/inspector/use-inspector-run";
import type { McpTool } from "@/lib/inspector-config";
import { fieldsFromSchema } from "@/lib/inspector-form";

export function ToolTester({ tools, connectionId }: { tools: McpTool[]; connectionId: string }) {
  const [name, setName] = useState(tools[0]?.name ?? "");
  const tool = tools.find((item) => item.name === name) ?? null;

  return (
    <TesterSplit
      list={
        <InspectorList label="도구">
          {tools.length === 0 ? (
            <li className="px-2 py-3 text-sm text-muted-foreground">도구가 없습니다.</li>
          ) : (
            tools.map((item) => (
              <InspectorListItem
                key={item.name}
                selected={item.name === tool?.name}
                title={item.name}
                detail={item.description}
                onClick={() => setName(item.name)}
              />
            ))
          )}
        </InspectorList>
      }
    >
      {tool ? (
        <ToolDetail key={tool.name} tool={tool} connectionId={connectionId} />
      ) : (
        <p className="text-sm text-muted-foreground">도구를 선택하세요.</p>
      )}
    </TesterSplit>
  );
}

function ToolDetail({ tool, connectionId }: { tool: McpTool; connectionId: string }) {
  const fields = fieldsFromSchema(tool.inputSchema);
  const run = useInspectorRun(fields, (args) => runTool(connectionId, tool.name, args));

  return (
    <>
      <div>
        <h3 className="text-sm font-semibold">{tool.name}</h3>
        <p className="mt-1 text-sm text-muted-foreground">{tool.description}</p>
      </div>
      <details className="rounded-lg border border-border px-3 py-2">
        <summary className="cursor-pointer text-sm font-medium">입력 스키마</summary>
        <pre className="mt-2 overflow-x-auto font-mono text-xs leading-5">{JSON.stringify(tool.inputSchema, null, 2)}</pre>
      </details>
      <SchemaForm idPrefix={`tool-${tool.name}`} fields={fields} values={run.values} onChange={run.setValues} />
      <RunAction label="실행" onRun={() => void run.run()} error={run.error} pending={run.pending} />
      <ResultView value={run.result} />
    </>
  );
}
