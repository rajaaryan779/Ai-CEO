import { NextResponse } from "next/server";
import { getPrimaryBusiness } from "@/lib/marketing/workspace";
import { queueDuePosts } from "@/lib/marketing/due";
import { guarded } from "@/lib/auth/guard";

// Sends posts whose time has come to the founder for approval. Never publishes by itself.
async function handlePost() {
  const business = await getPrimaryBusiness();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });
  if (business.status === "paused") return NextResponse.json({ error: "business is paused" }, { status: 400 });
  try {
    const result = await queueDuePosts(business.id);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}

export const POST = guarded(handlePost);
