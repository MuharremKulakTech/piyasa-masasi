"""Günlük haber dosyasını denetler ve siteye yazar.

Kullanım: python3 tools/gunluk.py rapor.json
Hata varsa hiçbir dosyayı değiştirmez, nedenlerini yazar ve 1 ile çıkar.
"""
import json
import re
import sys
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

DATA = Path(__file__).resolve().parent.parent / "public" / "data"
FIELDS = {"date", "asOfLabel", "headline", "summary", "news", "bigcaps", "calendar", "audio", "sources"}
NEWS = {"title", "summary", "impact", "sector", "tickers", "source", "url"}
BANNED = re.compile(
    r"muharrem|takip liste|sepet|robinhood|aday hisse|fırsatı kaçır|hedef fiyat|"
    r"\b(senin|sana|puanı|scoreWhy|watchlist|radar|yatırım yapmalı|satın al(ın|malı)|almalısın|satmalısın)\b",
    re.I,
)
EMAIL = re.compile(r"[\w.+-]+@[\w-]+\.\w+")


def check(d, today):
    err = []
    if set(d) != FIELDS:
        err.append(f"alanlar farklı: eksik {sorted(FIELDS - set(d))}, fazla {sorted(set(d) - FIELDS)}")
        return err
    if d["date"] != today.isoformat():
        err.append(f"tarih bugün değil: {d['date']}")
    for k in ("asOfLabel", "headline", "summary"):
        if not isinstance(d[k], str) or not d[k].strip():
            err.append(f"{k} boş")
    if not 5 <= len(d["news"]) <= 10:
        err.append(f"haber sayısı 5-10 olmalı: {len(d['news'])}")
    for i, n in enumerate(d["news"], 1):
        if set(n) != NEWS:
            err.append(f"haber {i}: alanlar {sorted(NEWS)} olmalı")
            continue
        if not str(n["url"]).startswith("https://"):
            err.append(f"haber {i}: https kaynak bağlantısı yok")
        if n["impact"] not in ("up", "down", "neutral"):
            err.append(f"haber {i}: impact geçersiz")
        if not all(str(n[k]).strip() for k in ("title", "summary", "source", "sector")):
            err.append(f"haber {i}: boş alan")
        if len(n["summary"]) > 480:
            err.append(f"haber {i}: özet 480 karakterden uzun")
    for b in d["bigcaps"]:
        if set(b) != {"ticker", "name", "note"} or not b["note"]:
            err.append(f"bigcaps yalnız ticker, name ve dolu note içermeli: {b.get('ticker')}")
    for c in d["calendar"]:
        if set(c) != {"day", "items"} or not c["items"]:
            err.append("calendar: day ve items gerekli")
    for a in d["audio"]:
        if set(a) != {"en", "tr"}:
            err.append("audio: en ve tr gerekli")
    for s in d["sources"]:
        if set(s) != {"title", "url"} or not str(s["url"]).startswith("https://"):
            err.append("sources: title ve https url gerekli")
    text = json.dumps({k: v for k, v in d.items() if k != "sources"}, ensure_ascii=False)
    for m in BANNED.finditer(text):
        err.append(f"yasak ifade: {m.group(0)!r}")
    if EMAIL.search(text):
        err.append("e-posta adresi içeriyor")
    return err


def main():
    d = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    today = datetime.now(ZoneInfo("America/New_York")).date()
    err = check(d, today)
    if err:
        print("YAZILMADI:\n- " + "\n- ".join(err))
        return 1
    body = json.dumps(d, ensure_ascii=False, indent=1) + "\n"
    index = DATA / "index.json"
    dates = json.loads(index.read_text(encoding="utf-8")).get("dates", []) if index.exists() else []
    (DATA / "arsiv").mkdir(exist_ok=True)
    (DATA / "arsiv" / f"{today}.json").write_text(body, encoding="utf-8")
    (DATA / "latest.json").write_text(body, encoding="utf-8")
    index.write_text(json.dumps({"dates": sorted(set(dates) | {today.isoformat()})}) + "\n", encoding="utf-8")
    print("tamam", today)
    return 0


if __name__ == "__main__":
    sys.exit(main())
