import { notFound } from "next/navigation";
import { RealtimeRefresher } from "@/components/realtime-refresher";
import { AgentDetailPage } from "@/components/marketing/agent-detail-page";
import { getMarketingWorkspaceData } from "@/lib/marketing/workspace";
import { requirePageSession } from "@/lib/auth/page";

export const dynamic = "force-dynamic";

export default async function MarketingAgentDetailRoute(context: {
  params: Promise<{ botId: string }>;
}) {
  await requirePageSession();
  const { botId } = await context.params;
  const data = await getMarketingWorkspaceData();
  if (!data) notFound();

  const bot = data.bots.find((b) => b.id === botId);
  if (!bot) notFound();

  return (
    <div data-standalone className="min-h-screen">
      <RealtimeRefresher />
      <AgentDetailPage
        bot={bot}
        allBots={data.bots}
        events={data.events}
        businessName={data.business.name}
        supervisor={data.supervisor}
      />
    </div>
  );
}
