const $ = s => document.querySelector(s);
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
const PAGE = 24, filters = {};
let engine, posts = [], lexicon, shown = PAGE, current;

// تمييز الكلمات المطابقة دون استعمال innerHTML (حماية من حقن النصوص)
function highlight(node, text, terms) {
  for (const part of text.split(/([\p{L}\p{M}\p{N}]+)/u)) {
    node.append(terms.size && /[\p{L}\p{N}]/u.test(part) && engine.matches(part, terms) ? el("mark", "", part) : part);
  }
  return node;
}

function card({ post: p, terms }) {
  const c = el("article", "card");
  const link = el("a");
  link.href = p.url; link.target = "_blank"; link.rel = "noopener";
  const h = el("h3"); h.append(highlight(link, p.title, terms));
  const tags = el("div", "tags");
  [p.subject, p.type, p.teacher && "أ. " + p.teacher, p.year, p.chapter && "الفصل " + p.chapter, p.file && "📎 ملف مرفق"]
    .filter(Boolean).forEach(t => tags.append(highlight(el("span"), String(t), terms)));
  let desc = p.text.replace(p.title, "").replace(/\s+/g, " ").trim() || p.file;
  const open = el("a", "open", "فتح المنشور");
  open.href = p.url; open.target = "_blank"; open.rel = "noopener";
  c.append(h, tags);
  if (desc) c.append(highlight(el("p"), desc.slice(0, 220), terms));
  c.append(open);
  c.onclick = e => { if (!e.target.closest("a") && !getSelection().toString()) window.open(p.url, "_blank", "noopener"); };
  return c;
}

function chips(list) {
  return list.map(t => {
    const b = el("button", "", t); b.type = "button";
    b.onclick = () => { $("#q").value = t; run(); };
    return b;
  });
}

// اقتراحات مبنية على المحتوى المفهرس فعلاً
function suggestions() {
  const n = new Map();
  for (const p of posts) {
    const s = p.subject.replace("اللغة ", "");
    for (const k of [p.teacher && `${s} ${p.teacher}`, s && p.type && `${p.type} ${s}`]) if (k) n.set(k.trim(), (n.get(k.trim()) || 0) + 1);
  }
  return [...n].sort((a, b) => b[1] - a[1]).slice(0, 6).map(x => x[0]);
}

function options() {
  const labels = { teacher: "كل المدرسين", type: "كل الأنواع", year: "كل السنوات", chapter: "كل الفصول" };
  document.querySelectorAll("select").forEach(s => {
    const f = s.dataset.f;
    const vals = [...new Set(posts.filter(p => !filters.subject || p.subject === filters.subject).map(p => p[f]).filter(Boolean))]
      .sort((a, b) => f === "year" ? b - a : f === "chapter" ? a - b : String(a).localeCompare(String(b), "ar"));
    if (filters[f] && !vals.map(String).includes(filters[f])) delete filters[f];
    s.replaceChildren(new Option(labels[f], ""), ...vals.map(v => new Option(f === "chapter" ? "الفصل " + v : v, v)));
    s.value = filters[f] || "";
  });
  $("#subjects").replaceChildren(...Object.keys(lexicon.subjects).map(name => {
    const b = el("button", "", name); b.type = "button";
    b.setAttribute("aria-pressed", filters.subject === name);
    b.append(el("small", "", posts.filter(p => p.subject === name).length + " منشور"));
    b.onclick = () => { filters.subject = filters.subject === name ? "" : name; options(); run(); };
    return b;
  }));
}

function draw() {
  const { results } = current;
  $("#results").replaceChildren(...results.slice(0, shown).map(card));
  $("#more").hidden = results.length <= shown;
  if (results.length) return;
  const box = el("div", "empty");
  if (!posts.length) {
    box.append(el("h3", "", "لم تتم فهرسة القناة بعد"), el("p", "", "ستظهر المنشورات هنا بعد أول تشغيل للمفهرس."));
  } else {
    box.append(el("h3", "", "ما لقينا نتائج مطابقة"), el("p", "", "جرّب كلمات أقل، أو اسم المادة والمدرس فقط، أو أزل الفلاتر."));
    const alt = el("div", "chips"); alt.append(...chips(suggestions())); box.append(alt);
  }
  $("#results").append(box);
}

function run() {
  const q = $("#q").value.trim();
  const active = q || Object.values(filters).some(Boolean);
  current = engine.search(q, filters);
  shown = PAGE;
  $("#heading").textContent = active ? "نتائج البحث" : "أحدث الملفات";
  $("#count").textContent = current.results.length + (active ? " نتيجة" : " منشور");
  $("#clear").hidden = !active;
  const note = $("#note");
  note.replaceChildren();
  if (current.corrected) note.append("عرضنا نتائج لـ: ", ...chips([current.corrected]));
  if (current.partial && current.results.length) note.append(" لا يوجد تطابق كامل، هذه أقرب النتائج.");
  note.hidden = !note.hasChildNodes();
  const url = new URL(location); url.search = new URLSearchParams(Object.entries({ q, ...filters }).filter(x => x[1]));
  history.replaceState(null, "", url);
  draw();
}

function syncTheme() {
  const d = document.documentElement.dataset.theme || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  $("#theme").textContent = d === "dark" ? "الوضع النهاري" : "الوضع الليلي";
  return d;
}
$("#theme").onclick = () => {
  const t = syncTheme() === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem("theme", t); } catch (e) {}
  syncTheme();
};
syncTheme();

async function load() {
  try {
    const get = async u => { const r = await fetch(u, { cache: "no-cache" }); if (!r.ok) throw new Error(r.status); return r.json(); };
    const [data, lex] = await Promise.all([get("data/index.json"), get("lexicon.json")]);
    posts = data.posts; lexicon = lex;
    engine = Malazim.createEngine(posts, lex);
    if (data.updated) $("#foot").textContent = "آخر تحديث للفهرس: " + new Date(data.updated).toLocaleString("ar-IQ");
    const params = new URLSearchParams(location.search);
    $("#q").value = params.get("q") || "";
    for (const k of ["subject", "teacher", "type", "year", "chapter"]) if (params.get(k)) filters[k] = params.get(k);
    $("#suggest").replaceChildren(...chips(suggestions()));
    options(); run();
    let timer;
    $("#q").oninput = () => { clearTimeout(timer); timer = setTimeout(run, 180); };
    $("#form").onsubmit = e => { e.preventDefault(); clearTimeout(timer); run(); $("#heading").scrollIntoView({ behavior: "smooth" }); };
    document.querySelectorAll("select").forEach(s => s.onchange = () => { filters[s.dataset.f] = s.value; run(); });
    $("#clear").onclick = () => { $("#q").value = ""; for (const k in filters) delete filters[k]; options(); run(); };
    $("#more").onclick = () => { shown += PAGE; draw(); };
  } catch (e) {
    $("#results").replaceChildren(el("div", "empty", "تعذر تحميل الفهرس. تأكد من الاتصال بالإنترنت ثم أعد تحميل الصفحة."));
  } finally {
    $("#results").setAttribute("aria-busy", "false");
  }
}
load();
