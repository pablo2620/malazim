"""اختبارات على بيانات اختبارية فقط (لا تدخل الموقع). شغّل: python tests/test.py"""
import json, subprocess, sys, tempfile
from pathlib import Path
ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(ROOT / "indexer"))
import index

def msg(i, text, file=""):
    body = f'<div class="tgme_widget_message_text js-message_text">{text}</div>' if text else ""
    doc = f'<div class="tgme_widget_message_document_title">{file}</div>' if file else ""
    return (f'<div class="tgme_widget_message" data-post="FFXiFF/{i}">{body}{doc}'
            f'<a class="tgme_widget_message_date"><time datetime="2026-01-{i:02d}T10:00:00+00:00"></time></a></div>')

pages = {
    "": msg(4, "ملزمة الرياضيات للسادس العلمي<br>الأستاذ حيدر وليد 2027") + msg(5, "كيمياء الأستاذ فاضل الهاشمي<br>الفصل الثاني"),
    "4": msg(1, "معجم الفصل الأول أحياء السادس العلمي 2027 الأستاذ مصطفى الحافظ") + msg(2, "", "مراجعة_فيزياء_2026.pdf") + msg(3, "صباح الخير"),
}
get = lambda url: pages.get(url.partition("before=")[2], "")
rows = index.crawl("FFXiFF", get=get, delay=0)
assert sorted(r["id"] for r in rows) == [1, 2, 3, 4, 5]
r = {x["id"]: x for x in rows}
assert (r[1]["subject"], r[1]["teacher"], r[1]["year"], r[1]["chapter"], r[1]["type"]) == ("الأحياء", "مصطفى الحافظ", 2027, 1, "ملزمة"), r[1]
assert (r[2]["subject"], r[2]["type"], r[2]["year"]) == ("الفيزياء", "مراجعة", 2026), r[2]
assert r[5]["chapter"] == 2 and r[1]["url"] == "https://t.me/FFXiFF/1"

with tempfile.TemporaryDirectory() as tmp:
    db = index.connect(Path(tmp) / "p.db")
    index.save(db, "FFXiFF", rows, True)
    index.save(db, "FFXiFF", [x for x in rows if x["id"] != 3], True)  # منشور محذوف يختفي
    out = Path(tmp) / "i.json"
    index.export(db, out)
    assert len(json.loads(out.read_text(encoding="utf-8"))["posts"]) == 4
    exp = Path(tmp) / "result.json"
    exp.write_text(json.dumps({"messages": [{"type": "message", "id": 9, "text": ["ملخص ", {"text": "الإسلامية"}], "file_name": "a.pdf"}]}), encoding="utf-8")
    assert index.from_export(exp, "FFXiFF")[0]["subject"] == "الإسلامية"
    subprocess.run(["node", str(ROOT / "tests" / "search.test.js"), str(out)], check=True)
from datetime import datetime
from types import SimpleNamespace as NS
class Fake:  # قناة اختبارية: منشورات 1 و150 فقط
    def get_messages(self, channel, ids):
        return [NS(id=i, date=datetime(2026, 1, 1), raw_text="ملزمة الأحياء", file=None) if i in (1, 150) else None for i in ids]
assert [r["id"] for r in index.scan(Fake(), "FFXiFF")] == [1, 150]
def w(title, year=0, date="2026-05-01"):
    return index.wanted({"title": title, "text": "", "file": "", "year": year, "date": date})
assert w("أحياء السادس العلمي", 2027) and w("الفصل الرابع فيزياء") and w("الفصل الخامس رياضيات")
assert not w("رياضيات الثالث المتوسط") and not w("عربي السادس الأدبي") and not w("كيمياء الخامس العلمي")
assert not w("أحياء", 2024) and not w("أحياء", 0, "2023-01-01")
print("indexer ok")
