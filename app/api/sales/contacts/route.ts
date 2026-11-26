import { NextResponse } from "next/server";
import { addContact, firstBusinessId, SalesError } from "@/lib/sales/pipeline";

// POST {email, name, company?, role?, consent_basis, source_url?, deal_value_usd?}
// from the Pipeline page. With deal_value_usd it also opens a deal in Qualified.
export async function POST(request: Request) {
  const body = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  try {
    const value = body.deal_value_usd === undefined || body.deal_value_usd === "" ? undefined : Number(body.deal_value_usd);
    if (value !== undefined && !(value >= 0)) throw new SalesError(400, "deal value must be a number of dollars, 0 or more");
    return NextResponse.json(await addContact(await firstBusinessId(), body, "human", value));
  } catch (err) {
    const status = err instanceof SalesError ? err.status : 500;
    return NextResponse.json({ error: (err as Error).message }, { status });
  }
}
