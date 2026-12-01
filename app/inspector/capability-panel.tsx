"use client";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PromptTester } from "@/app/inspector/prompt-tester";
import { ResourceTester } from "@/app/inspector/resource-tester";
import { ToolTester } from "@/app/inspector/tool-tester";
import type { ServerCatalog } from "@/lib/inspector-config";

export function CapabilityPanel({
  catalog,
  connectionId,
}: {
  catalog: ServerCatalog | null;
  connectionId: string | null;
}) {
  if (!catalog || !connectionId) {
    return (
      <div className="flex flex-1 items-center justify-center px-6 py-16">
        <p className="max-w-md text-center text-sm leading-6 text-muted-foreground">
          서버에 연결하면 Tools, Prompts, Resources를 조회하고 시험할 수 있습니다.
        </p>
      </div>
    );
  }

  return (
    <Tabs defaultValue="tools" className="h-full min-h-0 flex-1 gap-0 overflow-hidden">
      <div className="flex shrink-0 items-center border-b border-border px-4 py-2">
        <TabsList>
          <TabsTrigger value="tools">Tools {catalog.tools.length}</TabsTrigger>
          <TabsTrigger value="prompts">Prompts {catalog.prompts.length}</TabsTrigger>
          <TabsTrigger value="resources">
            Resources {catalog.resources.length + catalog.templates.length}
          </TabsTrigger>
        </TabsList>
      </div>
      <TabsContent value="tools" keepMounted className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <ToolTester tools={catalog.tools} connectionId={connectionId} />
      </TabsContent>
      <TabsContent value="prompts" keepMounted className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <PromptTester prompts={catalog.prompts} connectionId={connectionId} />
      </TabsContent>
      <TabsContent value="resources" keepMounted className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <ResourceTester resources={catalog.resources} templates={catalog.templates} connectionId={connectionId} />
      </TabsContent>
    </Tabs>
  );
}
