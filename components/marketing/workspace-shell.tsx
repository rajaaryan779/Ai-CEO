"use client";

import { useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DepartmentHeader } from "@/components/marketing/department-header";
import { OfficeRoom } from "@/components/marketing/office-room";
import { OrgHierarchy } from "@/components/marketing/org-hierarchy";
import { PlannerScheduler } from "@/components/marketing/planner-scheduler";
import { DepartmentSettings } from "@/components/marketing/department-settings";
import { CollabLoop } from "@/components/marketing/collab-loop";
import { DatabaseRagTab } from "@/components/marketing/database-rag-tab";
import { ConnectorsTab } from "@/components/marketing/connectors-tab";
import { BotSettingsDrawer } from "@/components/marketing/bot-settings-drawer";
import type { MarketingWorkspaceData } from "@/lib/marketing/workspace";

export function WorkspaceShell({ data }: { data: MarketingWorkspaceData }) {
  const [selectedBotId, setSelectedBotId] = useState<string | null>(null);
  const selectedBot = data.bots.find((b) => b.id === selectedBotId) ?? null;

  return (
    <div className="flex min-h-screen flex-col">
      <DepartmentHeader data={data} />

      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6">
        <Tabs defaultValue="office" className="w-full">
          <TabsList className="grid w-full auto-rows-[2rem] grid-cols-2 group-data-horizontal/tabs:h-auto sm:grid-cols-4 lg:flex lg:w-fit lg:group-data-horizontal/tabs:h-8">
            <TabsTrigger value="office">Employee Room</TabsTrigger>
            <TabsTrigger value="hierarchy">Employees &amp; Hierarchy</TabsTrigger>
            <TabsTrigger value="planner">Planner &amp; Scheduler</TabsTrigger>
            <TabsTrigger value="database">Database &amp; RAG</TabsTrigger>
            <TabsTrigger value="connectors">Connectors</TabsTrigger>
            <TabsTrigger value="settings">Department Settings</TabsTrigger>
            <TabsTrigger value="loop">Collab &amp; Feedback</TabsTrigger>
          </TabsList>

          <TabsContent value="office" className="mt-5">
            <OfficeRoom bots={data.bots} onSelectBot={setSelectedBotId} />
          </TabsContent>

          <TabsContent value="hierarchy" className="mt-5">
            <OrgHierarchy
              supervisor={data.supervisor}
              bots={data.bots}
              totalTasks={data.tasks.length}
              onSelectBot={setSelectedBotId}
            />
          </TabsContent>

          <TabsContent value="planner" className="mt-5">
            <PlannerScheduler contentItems={data.contentItems} settings={data.settings} />
          </TabsContent>

          <TabsContent value="database" className="mt-5">
            <DatabaseRagTab
              knowledgeScope={data.settings.knowledge_scope}
              mcpServers={data.mcpServers}
            />
          </TabsContent>

          <TabsContent value="connectors" className="mt-5">
            <ConnectorsTab connections={data.departmentConnections} />
          </TabsContent>

          <TabsContent value="settings" className="mt-5">
            <DepartmentSettings
              settings={data.settings}
              claims={data.claims}
              messagingDrafts={data.messagingDrafts}
              mcpNames={data.mcpServers.map((m) => String(m.name))}
            />
          </TabsContent>

          <TabsContent value="loop" className="mt-5">
            <CollabLoop settings={data.settings} handoffs={data.handoffs} />
          </TabsContent>
        </Tabs>
      </main>

      <BotSettingsDrawer
        key={selectedBot?.id ?? "none"}
        bot={selectedBot}
        events={data.events}
        onClose={() => setSelectedBotId(null)}
      />
    </div>
  );
}
