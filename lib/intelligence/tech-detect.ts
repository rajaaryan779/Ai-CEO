// Marketing-relevant tech-stack detection for competitor sites.
// Format inspired by the Wappalyzer schema (html / script src / headers / meta
// generator / cookies), but the fingerprints below are written for this project
// from vendors' public hostnames and markers: the community Wappalyzer data is
// GPL-3.0, so none of it is copied here. No imports (runs in *.check.mjs).

export type TechCategory = "cms" | "ecommerce" | "marketing_automation" | "chat" | "analytics" | "ads" | "payments" | "booking" | "forms" | "framework" | "hosting";

type Fingerprint = {
  name: string;
  cat: TechCategory;
  html?: RegExp[];
  src?: RegExp[];
  headers?: Record<string, RegExp>;
  generator?: RegExp;
  cookies?: RegExp[];
};

const FINGERPRINTS: Fingerprint[] = [
  { name: "WordPress", cat: "cms", src: [/\/wp-(?:content|includes)\//i], generator: /^WordPress/i, headers: { link: /api\.w\.org/i } },
  { name: "Elementor", cat: "cms", src: [/\/wp-content\/plugins\/elementor/i], generator: /^Elementor/i },
  { name: "Webflow", cat: "cms", html: [/<html[^>]+data-wf-(?:site|page)/i], generator: /Webflow/i, src: [/assets\.website-files\.com|webflow\.js/i] },
  { name: "Wix", cat: "cms", generator: /Wix\.com Website Builder/i, src: [/static\.parastorage\.com/i], headers: { "x-wix-request-id": /.*/ } },
  { name: "Squarespace", cat: "cms", headers: { server: /Squarespace/i }, html: [/Static\.SQUARESPACE_CONTEXT/] },
  { name: "Framer", cat: "cms", generator: /^Framer/i, src: [/framerusercontent\.com|events\.framer\.com/i] },
  { name: "Shopify", cat: "ecommerce", src: [/cdn\.shopify\.com|\.myshopify\.com/i], headers: { "x-shopid": /.*/, "powered-by": /Shopify/i }, cookies: [/_shopify_y/] },
  { name: "WooCommerce", cat: "ecommerce", src: [/\/wp-content\/plugins\/woocommerce/i] },
  { name: "HubSpot", cat: "marketing_automation", src: [/js\.hs-scripts\.com|js\.hs-analytics\.net|js\.hsforms\.net/i], html: [/<!-- Start of (?:Async )?HubSpot/i], headers: { "x-hs-hub-id": /.*/ } },
  { name: "Marketo", cat: "marketing_automation", src: [/munchkin\.marketo\.net/i], html: [/Munchkin\.init/] },
  { name: "Pardot", cat: "marketing_automation", html: [/pi\.pardot\.com|piAId\s*=/i] },
  { name: "Mailchimp", cat: "marketing_automation", src: [/chimpstatic\.com|list-manage\.com/i] },
  { name: "Intercom", cat: "chat", src: [/widget\.intercom\.io|js\.intercomcdn\.com/i], html: [/intercomSettings/] },
  { name: "Drift", cat: "chat", src: [/js\.driftt\.com/i], html: [/drift\.load\(/] },
  { name: "Zendesk", cat: "chat", src: [/static\.zdassets\.com|v2\.zopim\.com/i], html: [/ze-snippet/] },
  { name: "Crisp", cat: "chat", src: [/client\.crisp\.chat/i], html: [/CRISP_WEBSITE_ID/] },
  { name: "Tawk.to", cat: "chat", src: [/embed\.tawk\.to/i] },
  { name: "Tidio", cat: "chat", src: [/code\.tidio\.co/i] },
  { name: "LiveChat", cat: "chat", src: [/cdn\.livechatinc\.com/i] },
  { name: "Freshchat", cat: "chat", src: [/wchat\.freshchat\.com/i] },
  { name: "Google Analytics", cat: "analytics", src: [/googletagmanager\.com\/gtag\/js|google-analytics\.com\/(?:ga|analytics)\.js/i], html: [/gtag\(\s*['"]config['"],\s*['"]G-[A-Z0-9]+/] },
  { name: "Google Tag Manager", cat: "analytics", src: [/googletagmanager\.com\/gtm\.js/i], html: [/GTM-[A-Z0-9]{4,}/] },
  { name: "Hotjar", cat: "analytics", src: [/static\.hotjar\.com/i], html: [/hjid\s*:/] },
  { name: "Microsoft Clarity", cat: "analytics", src: [/clarity\.ms\/tag/i], html: [/clarity\.ms\/tag/i] },
  { name: "Segment", cat: "analytics", src: [/cdn\.segment\.com\/analytics/i] },
  { name: "Mixpanel", cat: "analytics", src: [/cdn\.mxpnl\.com|api\.mixpanel\.com/i] },
  { name: "Amplitude", cat: "analytics", src: [/cdn\.amplitude\.com/i] },
  { name: "Google Ads", cat: "ads", html: [/['"]AW-\d{6,}|googleadservices\.com\/pagead\/conversion/] },
  { name: "Meta Pixel", cat: "ads", src: [/connect\.facebook\.net\/[^"']+\/fbevents\.js/i], html: [/fbq\(\s*['"]init['"]|facebook\.com\/tr\?id=/] },
  { name: "LinkedIn Insight", cat: "ads", src: [/snap\.licdn\.com\/li\.lms-analytics/i], html: [/_linkedin_partner_id/] },
  { name: "Stripe", cat: "payments", src: [/js\.stripe\.com/i], html: [/buy\.stripe\.com|billing\.stripe\.com/i] },
  { name: "Calendly", cat: "booking", src: [/assets\.calendly\.com/i], html: [/calendly\.com\//i] },
  { name: "Typeform", cat: "forms", src: [/embed\.typeform\.com/i], html: [/\.typeform\.com\/to\//i] },
  { name: "Next.js", cat: "framework", html: [/<script id="__NEXT_DATA__"|\/_next\/static\//], headers: { "x-powered-by": /Next\.js/i } },
  { name: "Nuxt", cat: "framework", html: [/\/_nuxt\/|id="__nuxt"/] },
  { name: "Gatsby", cat: "framework", html: [/id="___gatsby"/], generator: /^Gatsby/i },
  { name: "Cloudflare", cat: "hosting", headers: { "cf-ray": /.*/ } },
  { name: "Vercel", cat: "hosting", headers: { "x-vercel-id": /.*/ } },
  { name: "Netlify", cat: "hosting", headers: { "x-nf-request-id": /.*/ } },
];

export type DetectedTech = { name: string; category: TechCategory };

export function detectTech(input: {
  html: string;
  scriptSrcs: string[];
  generator?: string;
  headers?: Record<string, string>;
}): DetectedTech[] {
  const headers = Object.fromEntries(Object.entries(input.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v]));
  const cookie = headers["set-cookie"] ?? "";
  const found: DetectedTech[] = [];
  for (const fp of FINGERPRINTS) {
    const hit =
      fp.src?.some((re) => input.scriptSrcs.some((s) => re.test(s))) ||
      fp.html?.some((re) => re.test(input.html)) ||
      (fp.generator && input.generator ? fp.generator.test(input.generator) : false) ||
      Object.entries(fp.headers ?? {}).some(([h, re]) => headers[h] !== undefined && re.test(headers[h])) ||
      fp.cookies?.some((re) => re.test(cookie));
    if (hit) found.push({ name: fp.name, category: fp.cat });
  }
  return found;
}
