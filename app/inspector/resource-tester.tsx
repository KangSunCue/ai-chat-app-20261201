"use client";

import { useState } from "react";
import { InspectorListItem, TesterSplit } from "@/app/inspector/inspector-list";
import { ResultView, RunAction } from "@/app/inspector/result-view";
import { SchemaForm } from "@/app/inspector/schema-form";
import { runResource } from "@/app/inspector/mcp-api";
import { useInspectorRun } from "@/app/inspector/use-inspector-run";
import type { McpResource, McpResourceTemplate } from "@/lib/inspector-config";
import { fillTemplate, templateFields, valuesToArgs } from "@/lib/inspector-form";

type Selection = { kind: "resource"; id: string } | { kind: "template"; id: string };

export function ResourceTester({
  resources,
  templates,
  connectionId,
}: {
  resources: McpResource[];
  templates: McpResourceTemplate[];
  connectionId: string;
}) {
  const [selection, setSelection] = useState<Selection | null>(
    resources[0]
      ? { kind: "resource", id: resources[0].uri }
      : templates[0]
        ? { kind: "template", id: templates[0].uriTemplate }
        : null,
  );
  const resource = resources.find((item) => selection?.kind === "resource" && item.uri === selection.id) ?? null;
  const template = templates.find((item) => selection?.kind === "template" && item.uriTemplate === selection.id) ?? null;

  return (
    <TesterSplit
      list={
        <div className="max-h-64 shrink-0 overflow-y-auto border-b border-border md:max-h-none md:w-64 md:border-r md:border-b-0">
          <p className="px-3 pt-3 text-xs font-medium text-muted-foreground">Resources</p>
          <ul className="flex flex-col gap-1 p-2" aria-label="리소스">
            {resources.length === 0 ? (
              <li className="px-2 py-2 text-sm text-muted-foreground">리소스가 없습니다.</li>
            ) : (
              resources.map((item) => (
                <InspectorListItem
                  key={item.uri}
                  selected={item.uri === resource?.uri}
                  title={item.name}
                  detail={item.uri}
                  onClick={() => setSelection({ kind: "resource", id: item.uri })}
                />
              ))
            )}
          </ul>
          <p className="px-3 pt-2 text-xs font-medium text-muted-foreground">Templates</p>
          <ul className="flex flex-col gap-1 p-2" aria-label="리소스 템플릿">
            {templates.length === 0 ? (
              <li className="px-2 py-2 text-sm text-muted-foreground">템플릿이 없습니다.</li>
            ) : (
              templates.map((item) => (
                <InspectorListItem
                  key={item.uriTemplate}
                  selected={item.uriTemplate === template?.uriTemplate}
                  title={item.name}
                  detail={item.uriTemplate}
                  onClick={() => setSelection({ kind: "template", id: item.uriTemplate })}
                />
              ))
            )}
          </ul>
        </div>
      }
    >
      {resource ? <ResourceDetail key={resource.uri} resource={resource} connectionId={connectionId} /> : null}
      {template ? <TemplateDetail key={template.uriTemplate} template={template} connectionId={connectionId} /> : null}
      {!resource && !template ? <p className="text-sm text-muted-foreground">리소스를 선택하세요.</p> : null}
    </TesterSplit>
  );
}

function ResourceDetail({ resource, connectionId }: { resource: McpResource; connectionId: string }) {
  const run = useInspectorRun([], () => runResource(connectionId, resource.uri));

  return (
    <>
      <div>
        <h3 className="text-sm font-semibold">{resource.name}</h3>
        <p className="mt-1 text-sm text-muted-foreground">{resource.description}</p>
        <p className="mt-2 font-mono text-xs text-muted-foreground">{resource.uri}</p>
        <p className="mt-1 text-xs text-muted-foreground">{resource.mimeType}</p>
      </div>
      <RunAction label="읽기" onRun={() => void run.run()} error={run.error} pending={run.pending} />
      <ResultView value={run.result} />
    </>
  );
}

function TemplateDetail({ template, connectionId }: { template: McpResourceTemplate; connectionId: string }) {
  const fields = templateFields(template.uriTemplate);
  const run = useInspectorRun(fields, (args) => runResource(connectionId, fillTemplate(template.uriTemplate, args)));

  return (
    <>
      <div>
        <h3 className="text-sm font-semibold">{template.name}</h3>
        <p className="mt-1 text-sm text-muted-foreground">{template.description}</p>
        <p className="mt-2 font-mono text-xs break-all text-muted-foreground">
          {fillTemplate(template.uriTemplate, valuesToArgs(fields, run.values))}
        </p>
      </div>
      <SchemaForm idPrefix={`template-${template.name}`} fields={fields} values={run.values} onChange={run.setValues} />
      <RunAction label="읽기" onRun={() => void run.run()} error={run.error} pending={run.pending} />
      <ResultView value={run.result} />
    </>
  );
}
