import { getStore } from "@netlify/blobs";
import type { Config, Context } from "@netlify/functions";

// Private page: shows page-view counts per page. Needs ?key= matching the STATS_KEY environment variable.
const PAGES: Array<[string, string]> = [
  ["home", "Home"],
  ["brix", "Brix"],
  ["dosage", "Dosage"],
  ["notes", "Notes"],
  ["article", "Article"],
];

type Counts = Record<string, number>;

// Keys look like YYYY-MM-DD/page/id. Older keys (YYYY-MM-DD/id) were all home page views.
function summarize(keys: string[], today: string) {
  const byDay = new Map<string, Counts>();
  for (const k of keys) {
    const parts = k.split("/");
    const day = parts[0];
    const page = parts.length >= 3 && PAGES.some(([p]) => p === parts[1]) ? parts[1] : "home";
    const c = byDay.get(day) ?? {};
    c[page] = (c[page] ?? 0) + 1;
    byDay.set(day, c);
  }
  const t = Date.parse(today + "T00:00:00Z");
  const last7 = new Set<string>();
  for (let i = 0; i < 7; i++) last7.add(new Date(t - i * 86400000).toISOString().slice(0, 10));
  const totals = { today: {} as Counts, week: {} as Counts, all: {} as Counts };
  for (const [day, c] of byDay) {
    for (const [p, n] of Object.entries(c)) {
      totals.all[p] = (totals.all[p] ?? 0) + n;
      if (last7.has(day)) totals.week[p] = (totals.week[p] ?? 0) + n;
      if (day === today) totals.today[p] = (totals.today[p] ?? 0) + n;
    }
  }
  const days = [...byDay.entries()].sort((x, y) => (x[0] < y[0] ? 1 : -1));
  return { days, totals };
}

const sum = (c: Counts) => Object.values(c).reduce((a, n) => a + n, 0);

export default async (req: Request, _context: Context) => {
  const given = new URL(req.url).searchParams.get("key");
  const secret = Netlify.env.get("STATS_KEY");
  if (!secret || given !== secret) return new Response("Not found", { status: 404 });

  const store = getStore({ name: "visits", consistency: "strong" });
  const { blobs } = await store.list();
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Toronto", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
  const { days, totals } = summarize(blobs.map((b) => b.key), today);
  console.log("stats: entries", blobs.length);

  const pageRows = PAGES.map(([p, label]) =>
    `<tr><td>${label}</td><td>${totals.today[p] ?? 0}</td><td>${totals.week[p] ?? 0}</td><td>${totals.all[p] ?? 0}</td></tr>`).join("");
  const head = PAGES.map(([, label]) => `<th>${label}</th>`).join("");
  const dayRows = days.length
    ? days.map(([d, c]) => `<tr><td>${d.slice(5)}</td>${PAGES.map(([p]) => `<td>${c[p] ?? ""}</td>`).join("")}<td><b>${sum(c)}</b></td></tr>`).join("")
    : `<tr><td colspan="${PAGES.length + 2}">No visits recorded yet.</td></tr>`;

  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow"><title>aricohen.ca visits</title>
<style>
body{margin:0;background:#1c1c1e;color:#ececee;font:16px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif}
.wrap{max-width:560px;margin:0 auto;padding:28px 12px 48px}
h1{font-size:1.4rem;margin:0 0 4px}.sub{color:#a9a9b0;margin:0 0 22px;font-size:.9rem}
h2{font-size:.95rem;margin:22px 0 8px}
.tiles{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:8px}
.tile{background:#242427;border:1px solid #35353a;border-radius:8px;padding:14px}
.tile b{display:block;font-size:1.9rem;line-height:1.1;font-variant-numeric:tabular-nums}.tile span{color:#a9a9b0;font-size:.8rem}
table{width:100%;border-collapse:collapse;background:#242427;border:1px solid #35353a;border-radius:8px;overflow:hidden;font-size:.9rem}
td,th{padding:8px 8px;text-align:right;border-bottom:1px solid #35353a;font-variant-numeric:tabular-nums}
td:first-child,th:first-child{text-align:left}th{color:#a9a9b0;font-weight:500;font-size:.75rem}
tr:last-child td{border-bottom:0}
button{margin-top:20px;font:inherit;color:#ececee;background:#2c2c30;border:1px solid #46464c;border-radius:6px;padding:9px 14px;cursor:pointer}
.note{color:#7c7c85;font-size:.8rem;margin-top:10px}
</style></head><body><div class="wrap">
<h1>aricohen.ca visits</h1><p class="sub">Page loads by page and day (Toronto time). Refreshes count again. Pages other than Home are counted from 3 Dec 2026.</p>
<div class="tiles"><div class="tile"><b>${sum(totals.today)}</b><span>today</span></div><div class="tile"><b>${sum(totals.week)}</b><span>last 7 days</span></div><div class="tile"><b>${sum(totals.all)}</b><span>all time</span></div></div>
<h2>By page</h2>
<table><tr><th>Page</th><th>Today</th><th>7 days</th><th>All time</th></tr>${pageRows}</table>
<h2>By day</h2>
<table><tr><th>Day</th>${head}<th>All</th></tr>${dayRows}</table>
<button type="button" id="toggle"></button>
<p class="note" id="state"></p>
</div><script>
(function(){var b=document.getElementById('toggle'),s=document.getElementById('state');
function get(){try{return localStorage.getItem('ac-nocount')==='1'}catch(e){return false}}
function paint(){var off=get();b.textContent=off?'Count my visits on this device again':'Stop counting my visits on this device';s.textContent=off?'Visits from this browser are not being counted.':'Visits from this browser are being counted.'}
b.addEventListener('click',function(){try{if(get())localStorage.removeItem('ac-nocount');else localStorage.setItem('ac-nocount','1')}catch(e){}paint()});paint()})();
</script></body></html>`;
  return new Response(html, {
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex, nofollow" },
  });
};

export const config: Config = { path: "/stats", method: "GET" };
