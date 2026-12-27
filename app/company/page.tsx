import { getSupabase } from "@/lib/supabase/server";
import { KPIS } from "@/lib/kpis/metrics";
import { STAGES, parseProfile, profileCompleteness, runwayMonths } from "@/lib/company/profile";
import { SiteHeader } from "@/components/site-header";
import { CompanyForm } from "@/components/company-form";
import { requirePageSession } from "@/lib/auth/page";

export const dynamic = "force-dynamic";

export default async function CompanyPage() {
  await requirePageSession();
  const { data: business } = await getSupabase()
    .from("businesses")
    .select("*")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!business) {
    return <p className="p-10 text-center text-muted-foreground">No business seeded yet.</p>;
  }

  const parsed = parseProfile(business.profile);
  const profile = parsed.ok ? parsed.profile : {};
  const { filled, total } = profileCompleteness(profile);
  const runway = runwayMonths(profile);

  const initial = Object.fromEntries(
    Object.entries({ name: business.name, type: business.type, goal: business.goal, ...profile }).map(([k, v]) => [
      k,
      String(v ?? ""),
    ]),
  );

  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader paused={business.status === "paused"} current="/company" />

      <div data-page className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
        <header className="flex flex-col gap-1">
          <h1 className="text-3xl font-bold">Company</h1>
          <p className="text-sm text-muted-foreground">
            The facts every agent reads before it plans or acts. {filled} of {total} filled
            {runway !== null && ` · ${runway.toFixed(1)} months of runway`}.
          </p>
        </header>

        <CompanyForm
          initial={initial}
          stages={STAGES}
          metrics={KPIS.map(({ metric, label }) => ({ metric, label }))}
        />
      </div>
    </div>
  );
}
