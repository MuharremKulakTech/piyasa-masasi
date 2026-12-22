// Piyasa Amerika · "10 yıl önce yatırsaydım?" için açık lisanslı aylık geçmiş veriler
// GET /api/gecmis -> { sp: [["1990-01", fiyat, temettülü endeks], ...], au: [["1990-01", ons fiyatı $], ...] }
// S&P 500: Robert Shiller verisi, altın: Dünya Bankası. İkisi de github.com/datasets, PDDL (kamu malı) lisansı.
const SP = "https://raw.githubusercontent.com/datasets/s-and-p-500/main/data/data.csv";
const AU = "https://raw.githubusercontent.com/datasets/gold-prices/main/data/monthly.csv";
const ILK = "1990-01";

async function satirlar(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(url + " " + r.status);
  return (await r.text()).trim().split(/\r?\n/).slice(1).map((l) => l.split(","));
}
export async function veri() {
  const [s, a] = await Promise.all([satirlar(SP), satirlar(AU)]);
  let tr = 100, once = null, tem = 0;
  const sp = [];
  for (const r of s) {
    const ay = r[0].slice(0, 7), p = +r[1];
    if (ay < ILK || !(p > 0)) continue;
    if (+r[2] > 0) tem = +r[2]; // yıllık temettü; son aylarda yayımlanmadıysa son değer kullanılır
    if (once) tr *= (p + tem / 12) / once;
    once = p; sp.push([ay, +p.toFixed(2), +tr.toFixed(3)]);
  }
  const au = a.map((r) => [r[0].slice(0, 7), +r[1]]).filter((r) => r[0] >= ILK && r[1] > 0);
  if (!sp.length || !au.length) throw new Error("gecmis boş");
  return { sp, au };
}

export default async () => {
  try {
    return Response.json(await veri(), { headers: { "cache-control": "public, max-age=3600", "netlify-cdn-cache-control": "public, s-maxage=86400, stale-while-revalidate=604800" } });
  } catch (e) {
    console.warn("gecmis:", String(e?.message || e));
    return Response.json({ error: "Geçmiş veri alınamadı" }, { status: 502, headers: { "cache-control": "no-store" } });
  }
};

export const config = { path: "/api/gecmis" };
