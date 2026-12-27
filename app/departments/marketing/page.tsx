import { RealtimeRefresher } from "@/components/realtime-refresher";
import { WorkspaceShell } from "@/components/marketing/workspace-shell";
import { getMarketingWorkspaceData } from "@/lib/marketing/workspace";
import { requirePageSession } from "@/lib/auth/page";

export const dynamic = "force-dynamic";

export default async function MarketingDepartmentPage() {
  await requirePageSession();
  const data = await getMarketingWorkspaceData();
  if (!data) {
    return (
      <div data-standalone className="flex min-h-screen items-center justify-center p-10 text-muted-foreground">
        No business seeded yet.
      </div>
    );
  }

  return (
    <div data-standalone className="min-h-screen">
      <RealtimeRefresher />
      <WorkspaceShell data={data} />
    </div>
  );
}
