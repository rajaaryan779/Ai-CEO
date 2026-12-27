import { ImageResponse } from "next/og";
import { z } from "zod";
import { getSupabase } from "@/lib/supabase/server";
import { splitSlides } from "@/lib/marketing/creative";
import { getPrimaryBusiness } from "@/lib/marketing/workspace";
import { clip } from "@/lib/marketing/seo";
import { guarded } from "@/lib/auth/guard";

// One 4:5 image (1080x1350) for a saved draft: slide n of a carousel, or a title
// card for any other post. Drawn from the draft's own text, so it always matches it.
// ponytail: one neutral template; add brand colours and a logo once Rivah supplies them.
async function handleGet(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) return new Response("not found", { status: 404 });
  const business = await getPrimaryBusiness();
  if (!business) return new Response("not found", { status: 404 });
  const { data: item } = await getSupabase()
    .from("content_items").select("title, body").eq("id", id).eq("business_id", business.id).maybeSingle();
  if (!item) return new Response("not found", { status: 404 });

  const { slides } = splitSlides(item.body);
  const n = Math.max(1, Number(new URL(request.url).searchParams.get("slide")) || 1);
  const slide = slides.length ? slides[n - 1] : { heading: item.title, text: "" };
  if (!slide) return new Response("no such slide", { status: 404 });
  const heading = clip(slide.heading, 140);

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#0b1220", color: "#f8fafc", padding: 88 }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 32, color: "#94a3b8" }}>
          <span>{business.name}</span>
          <span>{slides.length ? `${n} / ${slides.length}` : ""}</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: heading.length > 60 ? 68 : 88, fontWeight: 700, lineHeight: 1.1, letterSpacing: -2 }}>{heading}</div>
          {slide.text ? <div style={{ display: "flex", marginTop: 44, fontSize: 42, lineHeight: 1.4, color: "#cbd5e1" }}>{slide.text}</div> : null}
        </div>
        <div style={{ display: "flex", fontSize: 32, color: "#94a3b8" }}>{slides.length > n ? "Swipe" : ""}</div>
      </div>
    ),
    { width: 1080, height: 1350, headers: { "Cache-Control": "private, max-age=60" } },
  );
}

export const GET = guarded(handleGet);
