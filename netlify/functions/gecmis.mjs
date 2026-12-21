// Piyasa Amerika · "Geçmişe dönüş" hesaplayıcısı için aylık geçmiş fiyatlar
// GET /api/gecmis?s=AAPL  ->  { symbol, source, points: [["2016-01", 23.71], ...] }
// Fiyatlar bölünmelere ve temettülere göre düzeltilmiş aylık kapanışlardır (temettüler yeniden yatırılmış kabul edilir).
const SYM = /^[A-Z0-9.^=-]{1,15}$/;
const UA = "Mozilla/5.0 (compatible; PiyasaAmerika/1.0)";

async function fromYahoo(s) {
  const u = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(s)}?range=max&interval=1mo&events=div%2Csplit`;
  const r = await fetch(u, { headers: { "user-agent": UA } });
  if (!r.ok) throw new Error("yahoo " + r.status);
  const j = await r.json();
  const res = j && j.chart && j.chart.result && j.chart.result[0];
  if (!res || !res.timestamp) throw new Error("yahoo boş");
  const adj = (res.indicators.adjclose && res.indicators.adjclose[0] && res.indicators.adjclose[0].adjclose) || res.indicators.quote[0].close;
  const pts = [];
  res.timestamp.forEach((t, i) => {
    const c = adj[i];
    if (c == null || !isFinite(c)) return;
    const d = new Date(t * 1000).toISOString().slice(0, 7);
    if (pts.length && pts[pts.length - 1][0] === d) pts[pts.length - 1][1] = +c.toFixed(4);
    else pts.push([d, +c.toFixed(4)]);
  });
  return { source: "Yahoo Finance", name: res.meta && (res.meta.longName || res.meta.shortName), points: pts };
}

async function fromStooq(s) {
  const code = s.includes("-USD") ? s.replace("-USD", "usd").toLowerCase() : s.toLowerCase().replace(".", "-") + ".us";
  const r = await fetch(`https://stooq.com/q/d/l/?s=${encodeURIComponent(code)}&i=m`, { headers: { "user-agent": UA } });
  if (!r.ok) throw new Error("stooq " + r.status);
  const rows = (await r.text()).trim().split("\n").slice(1).map((l) => l.split(","));
  const pts = rows.filter((x) => x.length >= 5 && isFinite(+x[4])).map((x) => [x[0].slice(0, 7), +(+x[4]).toFixed(4)]);
  if (!pts.length) throw new Error("stooq boş");
  return { source: "Stooq", points: pts };
}

export default async (req) => {
  const s = String(new URL(req.url).searchParams.get("s") || "").toUpperCase().trim();
  if (!SYM.test(s)) return Response.json({ error: "Geçersiz sembol" }, { status: 400 });
  let data = null;
  for (const f of [fromYahoo, fromStooq]) {
    try { data = await f(s); break; } catch (e) { /* sıradaki kaynağı dene */ }
  }
  if (!data) return Response.json({ error: "Bu sembol için geçmiş fiyat bulunamadı" }, { status: 404, headers: { "cache-control": "public, max-age=300" } });
  return Response.json({ symbol: s, ...data }, {
    headers: { "cache-control": "public, max-age=3600", "netlify-cdn-cache-control": "public, s-maxage=21600, stale-while-revalidate=86400" }
  });
};

export const config = { path: "/api/gecmis" };
