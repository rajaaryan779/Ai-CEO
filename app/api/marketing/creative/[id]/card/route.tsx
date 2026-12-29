import { ImageResponse } from "next/og";
import { z } from "zod";
import { getSupabase } from "@/lib/supabase/server";
import { splitSlides } from "@/lib/marketing/creative";
import { cardKind, cardTheme, headlineFor, logoBox } from "@/lib/marketing/brand";
import { parseProfile } from "@/lib/company/profile";
import { getPrimaryBusiness } from "@/lib/marketing/workspace";
import { clip } from "@/lib/marketing/seo";
import { guarded } from "@/lib/auth/guard";

// One 4:5 image (1080x1350) for a saved draft: slide n of a carousel, or a title
// card for any other post. Drawn from the draft's own text, so it always matches it.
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
  const slide = slides.length ? slides[n - 1] : { heading: headlineFor(item.title, item.body), text: "" };
  if (!slide) return new Response("no such slide", { status: 404 });

  const parsed = parseProfile(business.profile);
  const profile = parsed.ok ? parsed.profile : {};
  const theme = cardTheme(profile);
  const logo = logoBox(profile.logo);
  const website = profile.website?.replace(/^https:\/\/(www\.)?/, "").replace(/\/$/, "");

  const kind = cardKind(n, slides.length);
  const look = kind === "point" ? theme.plain : theme.bold;
  const heading = clip(slide.heading, 140);
  const headingSize = heading.length > 60 ? 68 : kind === "point" ? 76 : 96;

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: look.background, color: look.text, padding: 88 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 32, color: look.muted }}>
          {logo ? (
            // A white chip keeps any logo visible, whatever the slide colour.
            <div style={{ display: "flex", background: "#ffffff", borderRadius: 16, padding: "14px 20px" }}>
              {/* eslint-disable-next-line @next/next/no-img-element -- drawn into an image, not a page */}
              <img src={logo.src} width={logo.width} height={logo.height} alt="" />
            </div>
          ) : (
            <span>{business.name}</span>
          )}
          <span>{slides.length ? `${n} / ${slides.length}` : ""}</span>
        </div>

        <div style={{ display: "flex", flexDirection: "column" }}>
          {kind === "point" ? (
            <div style={{ display: "flex", fontSize: 120, lineHeight: 1, color: look.accent, marginBottom: 32 }}>{String(n - 1).padStart(2, "0")}</div>
          ) : (
            <div style={{ display: "flex", width: 140, height: 12, borderRadius: 6, background: look.accent, marginBottom: 48 }} />
          )}
          <div style={{ display: "flex", fontSize: headingSize, fontWeight: 700, lineHeight: 1.1, letterSpacing: -2 }}>{heading}</div>
          {slide.text ? <div style={{ display: "flex", marginTop: 44, fontSize: 42, lineHeight: 1.4, color: look.muted }}>{slide.text}</div> : null}
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 32, color: look.muted }}>
          {/* Where the reader is in the carousel. */}
          <div style={{ display: "flex", gap: 14 }}>
            {slides.map((_, i) => (
              <div key={i} style={{ display: "flex", width: i + 1 === n ? 44 : 14, height: 14, borderRadius: 7, background: i + 1 === n ? look.accent : look.muted }} />
            ))}
          </div>
          <span>{kind === "cover" || kind === "point" ? "Swipe" : (website ?? "")}</span>
        </div>
      </div>
    ),
    { width: 1080, height: 1350, headers: { "Cache-Control": "private, max-age=60" } },
  );
}

export const GET = guarded(handleGet);
