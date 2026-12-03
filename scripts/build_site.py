"""data/items.json → site/ 정적 파일 생성 (index.html, data/*.json, v/<id>.html, sitemap.xml, robots.txt)."""
import datetime as dt
import html
import json
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE = ROOT / "site"
CFG = json.loads((ROOT / "config/topic.json").read_text(encoding="utf-8"))
LIGHTS = ["red", "yellow", "green"]
LABEL = {"green": "볼 만함", "yellow": "요약으로 충분", "red": "건너뛰어도 됨"}
COUPANG_URL = "https://link.coupang.com/a/hsdzLh1vB6"
DISCLOSURE = "이 게시물은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다."


def dump(p, obj):
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(obj, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


def fill(tpl, extra=None):
    rep = {
        "SITE_NAME": CFG["siteName"], "SITE_SHORT": CFG["siteShort"], "SITE_URL": CFG["siteUrl"],
        "TAGLINE": CFG["tagline"], "DESCRIPTION": CFG["description"], "KEYWORDS": ", ".join(CFG["seoKeywords"]),
        "COUNTER_NS": CFG["counterNamespace"], "COUPANG_URL": COUPANG_URL, "DISCLOSURE": DISCLOSURE,
        "TAG_LABEL": CFG.get("tagLabel", "태그"),
    }
    rep.update(extra or {})
    for k, v in rep.items():
        tpl = tpl.replace("{{" + k + "}}", v if k.startswith("RAW_") else html.escape(str(v), quote=True))
    return tpl


def ad_html(ad):
    return (f'<aside class="ad" aria-label="광고"><a href="{COUPANG_URL}" target="_blank" rel="sponsored noopener noreferrer nofollow">'
            f'<span class="ad-emoji" aria-hidden="true">{html.escape(ad["emoji"])}</span><span class="ad-body"><span class="ad-top"><span class="ad-label">광고</span>'
            f'<b>{html.escape(ad["title"])}</b></span><span class="ad-copy">{html.escape(ad["copy"])}</span><span class="ad-cta">{html.escape(ad["cta"])} →</span></span></a>'
            f'<p class="ad-disc">{DISCLOSURE}</p></aside>')


def item_page(it, tpl):
    pts = "".join(f"<li>{html.escape(p)}</li>" for p in it.get("points", []))
    tags = "".join(f'<span class="tag">{html.escape(t)}</span>' for t in it.get("tags", []))
    note = ""
    if it.get("lowConfidence"):
        note = '<p class="note">자막을 못 받아 제목·설명만으로 요약했어요. 신뢰도가 낮아요.</p>'
    elif it.get("partial"):
        note = '<p class="note">자막 대신 영상 앞부분을 보고 요약했어요.</p>'
    desc = f"[{LABEL[it['light']]}] {it.get('reason', '')} · {it.get('conclusion', '')}"[:160]
    return fill(tpl, {
        "TITLE": it["title"], "VID": it["id"], "CHANNEL": it["channel"], "LIGHT": it["light"], "LIGHT_LABEL": LABEL[it["light"]],
        "REASON": it.get("reason", ""), "CONCLUSION": it.get("conclusion", ""), "PUBLISHED": it.get("published", "")[:10],
        "META_DESC": desc, "THUMB": it.get("thumb", ""), "RAW_POINTS": pts, "RAW_TAGS": tags, "RAW_NOTE": note,
        "RAW_AD": ad_html(CFG["ads"][sum(map(ord, it["id"])) % len(CFG["ads"])]),
    })


def build(items, state):
    tpl_dir = ROOT / "templates"
    for name in ("app.js", "style.css", "favicon.svg"):
        shutil.copy(tpl_dir / name, SITE / name)
    ads = CFG["ads"]
    (SITE / "index.html").write_text(fill((tpl_dir / "index.html").read_text(encoding="utf-8"), {"RAW_AD1": ad_html(ads[0]), "RAW_AD2": ad_html(ads[1 % len(ads)]), "RAW_CHIPS": json.dumps(CFG.get("quickChips", []), ensure_ascii=False)}), encoding="utf-8")

    # 데이터 조각
    data = SITE / "data"
    if data.exists():
        shutil.rmtree(data)
    size = CFG["limits"]["chunkSize"]
    slim = [{k: v for k, v in it.items() if k not in ("channelId", "addedAt", "upgradeTried")} for it in items]
    chunks, counts = {}, {}
    for L in LIGHTS:
        arr = [x for x in slim if x["light"] == L]
        counts[L] = len(arr)
        n = max(1, (len(arr) + size - 1) // size)
        chunks[L] = n
        for i in range(n):
            dump(data / f"{L}-{i}.json", arr[i * size:(i + 1) * size])
    dump(data / "search.json", [{k: v for k, v in x.items() if k not in ("conclusion",)} for x in slim])
    lr = state.get("lastRun", {})
    dump(data / "meta.json", {"updatedAt": lr.get("at"), "counts": counts, "chunks": chunks, "total": len(slim), "chunkSize": size})

    # 영상별 페이지
    vdir = SITE / "v"
    tpl = (tpl_dir / "item.html").read_text(encoding="utf-8")
    want = {f"{it['id']}.html" for it in items}
    vdir.mkdir(exist_ok=True)
    for f in vdir.glob("*.html"):
        if f.name not in want:
            f.unlink()
    for it in items:
        p = vdir / f"{it['id']}.html"
        content = item_page(it, tpl)
        if not p.exists() or p.read_text(encoding="utf-8") != content:
            p.write_text(content, encoding="utf-8")

    # sitemap / robots
    base = CFG["siteUrl"]
    today = dt.date.today().isoformat()
    urls = [f"<url><loc>{base}/</loc><lastmod>{today}</lastmod><changefreq>hourly</changefreq></url>"]
    urls += [f"<url><loc>{base}/v/{it['id']}</loc><lastmod>{it.get('published', '')[:10]}</lastmod></url>" for it in items]
    (SITE / "sitemap.xml").write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + "".join(urls) + "</urlset>\n", encoding="utf-8")
    (SITE / "robots.txt").write_text(f"User-agent: *\nAllow: /\nSitemap: {base}/sitemap.xml\n", encoding="utf-8")


if __name__ == "__main__":
    items = json.loads((ROOT / "data/items.json").read_text(encoding="utf-8")) if (ROOT / "data/items.json").exists() else []
    state = json.loads((ROOT / "data/state.json").read_text(encoding="utf-8")) if (ROOT / "data/state.json").exists() else {}
    build(items, state)
