"""استخراج البيانات من نص المنشور (العنوان، المدرس، المادة، النوع، السنة، الفصل)."""
import json, re
from pathlib import Path

LEX = json.loads((Path(__file__).parent.parent / "site" / "lexicon.json").read_text(encoding="utf-8"))

def norm(s):
    s = re.sub(r"[\u064B-\u065F\u0670\u0640]", "", s or "").lower()
    s = s.translate(str.maketrans("أإآٱىةؤئکیگ٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹", "ااااي" "هويكيك" "01234567890123456789"))
    return s.replace("ء", "")

def _has(text, word):
    w = re.escape(norm(word))
    return re.search(rf"(?<![^\W_])(?:[وبل]?ال|لل|و)?{w}(?![^\W_])", text) is not None

def _first(table, *texts):
    """أول تصنيف يطابق؛ نفحص العنوان واسم الملف قبل باقي النص."""
    for t in texts:
        t = norm(t).replace("_", " ")
        for label, words in table.items():
            if any(_has(t, w) for w in words):
                return label
    return ""

ORDINALS = ["الاول","الثاني","الثالث","الرابع","الخامس","السادس","السابع","الثامن","التاسع","العاشر"]

def chapter(text):
    t = norm(text)
    m = re.search(r"(?:الفصل|فصل|الوحده|وحده|chapter|unit)\s*[:\-]?\s*(\d{1,2}|(?:ال)?(?:اول|ثاني|ثالث|رابع|خامس|سادس|سابع|ثامن|تاسع|عاشر))(?![^\W_])", t)
    if not m:
        return 0
    v = m.group(1)
    if v.isdigit():
        return int(v)
    v = v if v.startswith("ال") else "ال" + v
    return ORDINALS.index(v) + 1

def year(text):
    found = re.findall(r"(?<!\d)20[12]\d(?!\d)", norm(text))
    return int(max(found)) if found else 0

def teacher(text):
    t = norm(text)
    for name, aliases in LEX["teachers"].items():
        if any(norm(a) in t for a in aliases):
            return name
    # اسم يأتي بعد لقب: الأستاذ / الست / مدرس المادة
    m = re.search(r"(?:الأستاذة|الاستاذة|الأستاذ|الاستاذ|أستاذ|استاذ|الست|المدرسة|المدرس|مدرس المادة|أ\s*\.|ا\s*\.)\s*[:\-/]?[ \t]*([ء-ي]+(?:[ \t]+[ء-ي]+){0,2})", text)
    if not m:
        return ""
    stop = {"في","من","مع","على","لمادة","مادة","الفصل","فصل","للسادس","السادس","العلمي","الادبي","الأدبي","ملزمة","ملخص","مراجعة"}
    words = []
    for w in m.group(1).split():
        if w in stop or _first(LEX["subjects"], w):
            break
        words.append(w)
    return " ".join(words) if len(words) >= 2 else ""

def extract(post_id, channel, date, text, file_name=""):
    text = (text or "").strip()
    lines = [re.sub(r"^[^\w(#@]+|[^\w)!؟]+$", "", l).strip() for l in text.splitlines()]
    lines = [l for l in lines if len(l) > 3 and not l.startswith(("http", "@", "#", "t.me"))]
    stem = re.sub(r"\.\w{2,5}$", "", file_name or "").replace("_", " ").strip()
    title = (lines[0] if lines else stem)[:140]
    if not title:
        return None
    head, whole = f"{title} {stem}", f"{text} {stem}"
    return {
        "channel": channel, "id": int(post_id), "url": f"https://t.me/{channel}/{int(post_id)}",
        "date": date or "", "title": title, "text": text[:700], "file": file_name or "",
        "teacher": teacher(text + "\n" + stem),
        "subject": _first(LEX["subjects"], head, whole),
        "type": _first(LEX["types"], head, whole),
        "year": year(head) or year(whole),
        "chapter": chapter(head) or chapter(whole),
    }
