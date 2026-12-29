import { NextResponse } from "next/server";
import { getPrimaryBusiness } from "@/lib/marketing/workspace";
import { scheduleDrafts } from "@/lib/marketing/schedule";
import { guarded } from "@/lib/auth/guard";

// Gives every unscheduled draft its next free slot. No model call, nothing published.
async function handlePost() {
  const business = await getPrimaryBusiness();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });
  try {
    return NextResponse.json(await scheduleDrafts(business.id, { max: 25 }));
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}

export const POST = guarded(handlePost);
