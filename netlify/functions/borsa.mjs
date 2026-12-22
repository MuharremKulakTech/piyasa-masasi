// Piyasa Amerika · dünya haritasındaki şehir panelleri için güncel fiyatlar
// GET /api/borsa?b=ny | bist | sv | dunya  ->  { b, at, items: [{ s, n, p, c, cur, x, t }] }
// p: son fiyat, c: önceki kapanışa göre % değişim, x: borsa, t: fiyatın zamanı (saniye)
// Yalnızca aşağıdaki sabit listeler sorgulanır; dışarıdan sembol kabul edilmez.
const NY = [
  ["NVDA", "Nvidia"], ["AAPL", "Apple"], ["MSFT", "Microsoft"], ["GOOGL", "Alphabet (Google)"], ["AMZN", "Amazon"], ["META", "Meta"], ["AVGO", "Broadcom"], ["TSLA", "Tesla"],
  ["ANT", "Anthropic"], ["SPCX", "SpaceX"], ["WMT", "Walmart"], ["COST", "Costco"], ["NFLX", "Netflix"], ["AMD", "AMD"], ["PLTR", "Palantir"], ["MU", "Micron"], ["CSCO", "Cisco"], ["INTC", "Intel"],
  ["BRK-B", "Berkshire Hathaway"], ["LLY", "Eli Lilly"], ["JPM", "JPMorgan Chase"], ["V", "Visa"], ["ORCL", "Oracle"], ["MA", "Mastercard"], ["XOM", "ExxonMobil"], ["JNJ", "Johnson & Johnson"],
  ["BAC", "Bank of America"], ["ABBV", "AbbVie"], ["HD", "Home Depot"], ["PG", "Procter & Gamble"], ["GE", "GE Aerospace"], ["KO", "Coca-Cola"], ["CVX", "Chevron"], ["CAT", "Caterpillar"],
  ["UNH", "UnitedHealth"], ["GS", "Goldman Sachs"], ["WFC", "Wells Fargo"], ["IBM", "IBM"], ["DIS", "Disney"]
];
// 29 Kasım 2026 piyasa değeri sırasıyla ilk 20
const BIST = [
  ["ASELS", "Aselsan"], ["QNBTR", "QNB Türkiye"], ["TUPRS", "Tüpraş"], ["GARAN", "Garanti BBVA"], ["ENPRA", "Enpara Bank"], ["KCHOL", "Koç Holding"], ["ENKAI", "Enka İnşaat"], ["BIMAS", "BİM"],
  ["THYAO", "Türk Hava Yolları"], ["AKBNK", "Akbank"], ["VAKBN", "VakıfBank"], ["ISCTR", "İş Bankası (C)"], ["YKBNK", "Yapı Kredi"], ["HALKB", "Halkbank"], ["FROTO", "Ford Otosan"],
  ["CCOLA", "Coca-Cola İçecek"], ["EREGL", "Ereğli Demir Çelik"], ["TCELL", "Turkcell"], ["TTKOM", "Türk Telekom"], ["ASTOR", "Astor Enerji"]
].map(([s, n]) => [s + ".IS", n]);
// Merkezi San Francisco Körfez Bölgesi'nde olan şirketler
const SV = [
  ["NVDA", "Nvidia"], ["AAPL", "Apple"], ["GOOGL", "Alphabet (Google)"], ["META", "Meta"], ["AVGO", "Broadcom"], ["ANT", "Anthropic"], ["AMD", "AMD"], ["NFLX", "Netflix"], ["CSCO", "Cisco"], ["INTC", "Intel"],
  ["CRM", "Salesforce"], ["AMAT", "Applied Materials"], ["LRCX", "Lam Research"], ["KLAC", "KLA"], ["ANET", "Arista Networks"], ["ADBE", "Adobe"], ["INTU", "Intuit"], ["NOW", "ServiceNow"], ["PANW", "Palo Alto Networks"], ["UBER", "Uber"], ["ABNB", "Airbnb"]
];
const DUNYA = [
  ["^VIX", "VIX korku endeksi"], ["^GSPTSE", "S&P/TSX"], ["^BVSP", "Bovespa"], ["^FTSE", "FTSE 100"], ["^FCHI", "CAC 40"], ["^GDAXI", "DAX"], ["^SSMI", "SMI"], ["^TASI.SR", "Tadawul (TASI)"],
  ["^BSESN", "Sensex"], ["^STI", "Straits Times"], ["^HSI", "Hang Seng"], ["000001.SS", "SSE Bileşik"], ["^KS11", "KOSPI"], ["^N225", "Nikkei 225"], ["^AXJO", "S&P/ASX 200"]
];
const LISTE = {
  ny: [["^GSPC", "S&P 500"], ["^IXIC", "Nasdaq Bileşik"], ["^DJI", "Dow Jones"], ...NY],
  bist: [["XU100.IS", "BIST 100"], ["XU030.IS", "BIST 30"], ...BIST],
  sv: [["^NDX", "Nasdaq 100"], ...SV],
  dunya: DUNYA
};
const UA = "Mozilla/5.0 (compatible; PiyasaAmerika/1.0)";

async function fiyat([s, n]) {
  const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(s)}?range=1d&interval=1d`, {
    headers: { "user-agent": UA }, signal: AbortSignal.timeout(6000)
  });
  if (!r.ok) throw new Error(s + " " + r.status);
  const m = (await r.json())?.chart?.result?.[0]?.meta;
  const p = m?.regularMarketPrice, o = m?.chartPreviousClose;
  if (!Number.isFinite(p)) throw new Error(s + " boş");
  return { s: s.replace(/\.IS$/, ""), n, p, c: Number.isFinite(o) && o > 0 ? +((p / o - 1) * 100).toFixed(2) : null, cur: m.currency || null, x: m.fullExchangeName || m.exchangeName || null, t: m.regularMarketTime || null };
}

export default async (req) => {
  const b = new URL(req.url).searchParams.get("b") || "";
  if (!Object.hasOwn(LISTE, b)) return Response.json({ error: "Geçersiz borsa" }, { status: 400 });
  const sonuc = await Promise.allSettled(LISTE[b].map(fiyat));
  const items = sonuc.filter((r) => r.status === "fulfilled").map((r) => r.value);
  const eksik = sonuc.filter((r) => r.status === "rejected").map((r) => String(r.reason?.message || r.reason));
  if (eksik.length) console.warn("borsa", b, "eksik:", eksik.join(", "));
  if (!items.length) return Response.json({ error: "Fiyatlar şu an alınamıyor" }, { status: 502, headers: { "cache-control": "no-store" } });
  return Response.json({ b, at: Date.now(), items }, {
    headers: { "cache-control": "public, max-age=30", "netlify-cdn-cache-control": "public, s-maxage=60, stale-while-revalidate=120", "netlify-vary": "query=b" }
  });
};

export const config = { path: "/api/borsa" };
