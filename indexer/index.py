#!/usr/bin/env python3
"""فهرسة القناة إلى قاعدة SQLite ثم تصديرها للموقع.

  python indexer/index.py                    فهرسة كاملة من صفحة المعاينة العامة (تزيل المحذوف)
  python indexer/index.py --new              المنشورات الجديدة فقط
  python indexer/index.py --export result.json   من تصدير Telegram Desktop
"""
import argparse, json, os, re, sqlite3, sys, time
from datetime import datetime, timezone
from pathlib import Path
from extract import extract, norm

ROOT = Path(__file__).parent.parent
DB, OUT = ROOT / "data" / "posts.db", ROOT / "site" / "data" / "index.json"
CHANNELS = json.loads((ROOT / "channels.json").read_text(encoding="utf-8"))
FIELDS = "channel id url date title text file teacher subject type year chapter".split()

def parse_page(html, channel):
    """يرجع (كل أرقام المنشورات في الصفحة، السجلات القابلة للفهرسة)."""
    from bs4 import BeautifulSoup
    ids, rows = [], []
    for m in BeautifulSoup(html, "html.parser").select("div.tgme_widget_message[data-post]"):
        name, pid = m["data-post"].rsplit("/", 1)
        if name.lower() != channel.lower():
            continue
        ids.append(int(pid))
        if "service_message" in m.get("class", []):
            continue
        body = m.select_one("div.tgme_widget_message_text.js-message_text")
        if body:
            for br in body.find_all("br"):
                br.replace_with("\n")
        files = [f.get_text(strip=True) for f in m.select(".tgme_widget_message_document_title")]
        t = m.select_one(".tgme_widget_message_date time")
        row = extract(pid, channel, t.get("datetime") if t else "", body.get_text() if body else "", " | ".join(files))
        if row:
            rows.append(row)
    return ids, rows

def fetch(url):
    import requests
    for attempt in range(5):
        try:
            r = requests.get(url, timeout=30, headers={"User-Agent": "Mozilla/5.0 (malazim-indexer)"}, allow_redirects=False)
            if r.status_code == 200:
                return r.text
            if 300 <= r.status_code < 400:
                print(f"تحويل {r.status_code}: {url} -> {r.headers.get('Location')}", file=sys.stderr)
                sys.exit("المعاينة العامة غير متاحة لهذه القناة (تم التحويل). استعمل --export، راجع README.")
            err = f"HTTP {r.status_code}"
        except requests.RequestException as e:
            err = str(e)
        print(f"محاولة {attempt + 1} فشلت: {err}", file=sys.stderr)
        time.sleep(2 ** attempt)
    sys.exit("تعذر الوصول إلى تيليجرام. لم يتغير الفهرس.")

def crawl(channel, stop_at=0, get=fetch, delay=1.0):
    rows, before = {}, None
    while True:
        ids, page = parse_page(get(f"https://t.me/s/{channel}" + (f"?before={before}" if before else "")), channel)
        older = [i for i in ids if before is None or i < before]
        if not older:
            break
        rows.update({r["id"]: r for r in page})
        before = min(older)
        print(f"  {channel}: {len(rows)} منشور، وصلنا إلى رقم {before}")
        if before <= max(stop_at, 1):
            break
        time.sleep(delay)
    return list(rows.values())

def scan(client, channel, batch=100, max_empty=5):
    """يقرأ المنشورات برقمها (مسموح للبوت). يتوقف بعد 500 رقم متتالٍ بلا منشورات."""
    rows, start, empty = [], 1, 0
    while empty < max_empty:
        messages = [m for m in client.get_messages(channel, ids=list(range(start, start + batch))) if m]
        empty = 0 if messages else empty + 1
        for m in messages:
            name = m.file.name if m.file and m.file.name else ""
            row = extract(m.id, channel, m.date.isoformat() if m.date else "", m.raw_text or "", name)
            if row:
                rows.append(row)
        start += batch
    print(f"  {channel}: {len(rows)} منشور عن طريق البوت")
    return rows

def bot_client():
    from telethon.sync import TelegramClient
    from telethon.sessions import StringSession
    client = TelegramClient(StringSession(), int(os.environ["API_ID"]), os.environ["API_HASH"])
    return client.start(bot_token=os.environ["BOT_TOKEN"])

def from_export(path, channel):
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    rows = []
    for m in data.get("messages", []):
        if m.get("type") != "message":
            continue
        text = m.get("text", "")
        if isinstance(text, list):
            text = "".join(p if isinstance(p, str) else p.get("text", "") for p in text)
        name = m.get("file_name") or ""
        if not name and str(m.get("file", "")).startswith("files/"):
            name = m["file"].split("/", 1)[1]
        row = extract(m["id"], channel, m.get("date", ""), text, name)
        if row:
            rows.append(row)
    return rows

def connect(path=DB):
    path.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(path)
    db.execute(f"CREATE TABLE IF NOT EXISTS posts({','.join(FIELDS)}, PRIMARY KEY(channel,id))")
    return db

def save(db, channel, rows, replace):
    with db:
        if replace:
            db.execute("DELETE FROM posts WHERE channel=?", (channel,))
        db.executemany(f"INSERT OR REPLACE INTO posts VALUES({','.join('?' * len(FIELDS))})",
                       [[r[f] for f in FIELDS] for r in rows])

# الموقع للسادس العلمي من 2026 فما بعد
MIN_YEAR = 2026
OTHER_GRADES = re.compile(r"(?:اول|ثاني|ثالث) (?:ال)?متوسط|ابتدايي|(?:رابع|خامس) (?:ال)?(?:علمي|ادبي|اعدادي)|سادس (?:ال)?ادبي|للادبي")
SIXTH_SCIENCE = re.compile(r"(?:سادس (?:ال)?|لل)(?:علمي|احيايي|تطبيقي)")

def wanted(p):
    t = norm(f"{p['title']} {p['text']} {p['file']}").replace("_", " ")
    if OTHER_GRADES.search(t) and not SIXTH_SCIENCE.search(t):
        return False
    year = p["year"] or int(p["date"][:4] or 0)
    return year >= MIN_YEAR

def export(db, out=OUT):
    db.row_factory = sqlite3.Row
    posts = [dict(r) for r in db.execute("SELECT * FROM posts ORDER BY date DESC, id DESC")]
    total = len(posts)
    from collections import Counter
    print("سنوات النص:", sorted(Counter(p["year"] for p in posts).items()))
    print("سنوات النشر:", sorted(Counter(p["date"][:4] for p in posts).items()))
    print("صف آخر:", sum(bool(OTHER_GRADES.search(norm(p["title"] + " " + p["text"] + " " + p["file"]).replace("_", " "))) for p in posts))
    kept = [p for p in posts if wanted(p)]
    # حماية: إذا أخفى الفلتر أغلب القناة فالأرجح أنه غلط، فنعرض الكل
    posts = kept if len(kept) >= total * 0.05 else posts
    print(f"أخفينا {total - len(posts)} منشور قديم أو لصف آخر")
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps({"updated": datetime.now(timezone.utc).isoformat(), "posts": posts},
                              ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"تم: {len(posts)} منشور في {out}")

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--new", action="store_true")
    ap.add_argument("--export", metavar="result.json")
    ap.add_argument("--channel", default=CHANNELS[0])
    a = ap.parse_args()
    db = connect()
    client = bot_client() if os.environ.get("BOT_TOKEN") and not a.export else None
    for channel in ([a.channel] if a.export else CHANNELS):
        if a.export:
            rows, replace = from_export(a.export, channel), True
        elif client:
            rows, replace = scan(client, channel), True
        else:
            last = db.execute("SELECT MAX(id) FROM posts WHERE channel=?", (channel,)).fetchone()[0] or 0
            incremental = a.new and last > 0
            rows, replace = crawl(channel, last if incremental else 0), not incremental
        if replace and not rows:
            sys.exit(f"لم يتم العثور على أي منشور في {channel}. لم يتغير الفهرس.")
        save(db, channel, rows, replace)
    export(db)

if __name__ == "__main__":
    main()
