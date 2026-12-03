import { getStore } from "@netlify/blobs";
import type { Config, Context } from "@netlify/functions";

// Records one page view as its own small entry, filed under the day it happened (Toronto time)
// and the page it came from. Key: YYYY-MM-DD/page/id. Older entries (YYYY-MM-DD/id) are home page views.
const BOT = /bot|crawl|spider|slurp|preview|monitor|headless|lighthouse|facebookexternalhit|curl|wget|python|node-fetch|axios/i;
const PAGES = new Set(["home", "brix", "dosage", "notes", "article"]);

export default async (req: Request, _context: Context) => {
  const ua = req.headers.get("user-agent") || "";
  if (!ua || BOT.test(ua)) { console.log("hit: skipped", ua); return new Response(null, { status: 204 }); }
  const asked = new URL(req.url).searchParams.get("p") || "home";
  const page = PAGES.has(asked) ? asked : "home";
  const day = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Toronto", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
  const key = `${day}/${page}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  await getStore("visits").set(key, "1");
  console.log("hit: saved", key);
  return new Response(null, { status: 204 });
};

export const config: Config = { path: "/api/hit", method: "POST" };
