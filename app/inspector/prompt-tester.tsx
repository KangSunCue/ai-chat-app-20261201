"use client";

import { useState } from "react";
import { InspectorList, InspectorListItem, TesterSplit } from "@/app/inspector/inspector-list";
import { ResultView, RunAction } from "@/app/inspector/result-view";
import { SchemaForm } from "@/app/inspector/schema-form";
import { runPrompt } from "@/app/inspector/mcp-api";
import { useInspectorRun } from "@/app/inspector/use-inspector-run";
import type { McpPrompt } from "@/lib/inspector-config";
import { fieldsFromPrompt } from "@/lib/inspector-form";

export function PromptTester({ prompts, connectionId }: { prompts: McpPrompt[]; connectionId: string }) {
  const [name, setName] = useState(prompts[0]?.name ?? "");
  const prompt = prompts.find((item) => item.name === name) ?? null;

  return (
    <TesterSplit
      list={
        <InspectorList label="프롬프트">
          {prompts.length === 0 ? (
            <li className="px-2 py-3 text-sm text-muted-foreground">프롬프트가 없습니다.</li>
          ) : (
            prompts.map((item) => (
              <InspectorListItem
                key={item.name}
                selected={item.name === prompt?.name}
                title={item.name}
                detail={item.description}
                onClick={() => setName(item.name)}
              />
            ))
          )}
        </InspectorList>
      }
    >
      {prompt ? (
        <PromptDetail key={prompt.name} prompt={prompt} connectionId={connectionId} />
      ) : (
        <p className="text-sm text-muted-foreground">프롬프트를 선택하세요.</p>
      )}
    </TesterSplit>
  );
}

function PromptDetail({ prompt, connectionId }: { prompt: McpPrompt; connectionId: string }) {
  const fields = fieldsFromPrompt(prompt.arguments);
  const run = useInspectorRun(fields, (args) => runPrompt(connectionId, prompt.name, args));

  return (
    <>
      <div>
        <h3 className="text-sm font-semibold">{prompt.name}</h3>
        <p className="mt-1 text-sm text-muted-foreground">{prompt.description}</p>
      </div>
      <SchemaForm idPrefix={`prompt-${prompt.name}`} fields={fields} values={run.values} onChange={run.setValues} />
      <RunAction label="조회" onRun={() => void run.run()} error={run.error} pending={run.pending} />
      <ResultView value={run.result} />
    </>
  );
}
