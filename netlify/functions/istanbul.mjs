// Piyasa Amerika · İstanbul paneli: TCMB döviz kurları ve altının TL karşılığı
// GET /api/istanbul -> { tarih, fx: [{ s, n, a, p }], gram, altinZaman }
// Döviz: TCMB gösterge kurları (kaynak gösterilerek yayımlanabilir).
// Altın: xaus.com ons fiyatı (sitede gösterilebilir, bağlantı istenir) x TCMB dolar kuru.
const UA = "PiyasaAmerika/1.0";
const FX = [["USD", "Dolar"], ["EUR", "Euro"], ["GBP", "Sterlin"]];

async function al(url) {
  const r = await fetch(url, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(6000) });
  if (!r.ok) throw new Error(url + " " + r.status);
  return r;
}
async function tcmb() {
  const x = await (await al("https://www.tcmb.gov.tr/kurlar/today.xml")).text();
  const tarih = (x.match(/<Tarih_Date[^>]*\sTarih="([\d.]+)"/) || [])[1] || null;
  const fx = FX.map(([s, n]) => {
    const b = (x.match(new RegExp(`<Currency[^>]*\\sKod="${s}"[\\s\\S]*?</Currency>`)) || [""])[0];
    const v = (t) => parseFloat((b.match(new RegExp(`<${t}>([\\d.]+)</${t}>`)) || [])[1]);
    return { s, n, a: v("ForexBuying"), p: v("ForexSelling") };
  }).filter((q) => q.a > 0 && q.p > 0);
  if (!fx.length) throw new Error("tcmb boş");
  return { tarih, fx };
}
async function altin() {
  const j = await (await al("https://xaus.com/api/v1/spot")).json();
  if (!(j.per_gram_usd > 0) || j.stale) throw new Error("xaus eski veya boş");
  return { usd: j.per_gram_usd, zaman: j.price_as_of || null };
}

export default async () => {
  const [k, g] = await Promise.allSettled([tcmb(), altin()]);
  for (const r of [k, g]) if (r.status === "rejected") console.warn("istanbul:", String(r.reason?.message || r.reason));
  if (k.status === "rejected") return Response.json({ error: "Kurlar şu an alınamıyor" }, { status: 502, headers: { "cache-control": "no-store" } });
  const { tarih, fx } = k.value, usd = fx.find((q) => q.s === "USD");
  const ok = g.status === "fulfilled" && usd;
  return Response.json({ tarih, fx, gram: ok ? +(g.value.usd * (usd.a + usd.p) / 2).toFixed(2) : null, altinZaman: ok ? g.value.zaman : null }, {
    headers: { "cache-control": "public, max-age=60", "netlify-cdn-cache-control": "public, s-maxage=60, stale-while-revalidate=300" }
  });
};

export const config = { path: "/api/istanbul" };
