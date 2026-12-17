// محرك البحث: تطبيع عربي + مرادفات ولهجة + تحمّل أخطاء إملائية + ترتيب حسب الصلة
(function (root) {
  const DIGITS = "٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹";
  const MAP = { أ: "ا", إ: "ا", آ: "ا", ٱ: "ا", ى: "ي", ة: "ه", ؤ: "و", ئ: "ي", ک: "ك", ی: "ي", گ: "ك", چ: "ج", پ: "ب" };
  const norm = s => String(s || "").replace(/[\u064B-\u065F\u0670\u0640]/g, "").toLowerCase()
    .replace(/[أإآٱىةؤئکیگچپ]/g, c => MAP[c])
    .replace(/[٠-٩۰-۹]/g, c => DIGITS.indexOf(c) % 10)
    .replace(/ء/g, "");
  const strip = w => {
    const m = w.match(/^(?:وال|بال|فال|كال|لل|ال)(.{2,})$/);
    return m ? m[1] : w;
  };
  const words = s => (norm(s).match(/[\p{L}\p{N}]+/gu) || []).map(strip);
  const ORD = { اول: 1, ثاني: 2, تاني: 2, ثالث: 3, تالت: 3, رابع: 4, خامس: 5, سادس: 6, سابع: 7, ثامن: 8, تاسع: 9, عاشر: 10, first: 1, second: 2, third: 3 };
  const CH = new Set(["فصل", "وحده", "chapter", "ch", "unit"]);
  // حشو الكلام (فصحى ولهجة عراقية) لا يؤثر في البحث
  const STOP = new Set(words("اريد اني محتاج محتاجه ابي دور دورلي ابحث وين اكو عندكم مال مالت مالة هاي هذا الي اللي شلون رجاء لطفا ممكن في من عن على مع الى او و يا استاذ الاستاذ استاذه الست مدرس المدرس مادة لغة تربية صف for the of pdf"));
  const SOFT = new Set(words("السادس العلمي الادبي الاعدادي منهج"));

  // يحوّل الفصل الأول / chapter 1 / ف1 إلى رمز واحد #ف1
  function tokens(s) {
    const w = words(s), out = [];
    for (let i = 0; i < w.length; i++) {
      const next = w[i + 1], n = next && (ORD[next] || (/^\d{1,2}$/.test(next) ? +next : 0));
      const short = w[i].match(/^ف(\d{1,2})$/);
      if (CH.has(w[i]) && n) { out.push("#ف" + n); i++; }
      else if (short) out.push("#ف" + short[1]);
      else out.push(w[i]);
    }
    return out;
  }

  // مسافة دَمراو-ليفنشتاين مع حد أقصى
  function distance(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let prev2, prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i];
      let best = i;
      for (let j = 1; j <= b.length; j++) {
        let d = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] !== b[j - 1]));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, prev2[j - 2] + 1);
        cur[j] = d;
        best = Math.min(best, d);
      }
      if (best > max) return max + 1;
      prev2 = prev; prev = cur;
    }
    return prev[b.length];
  }

  const WEIGHT = { title: 6, teacher: 6, subject: 5, chapter: 5, year: 4, type: 3, file: 3, text: 1 };

  function createEngine(posts, lexicon) {
    const canonOf = new Map(), labelOf = new Map(), surface = new Map(); // surface: كلمة -> شكلها الأصلي
    for (const group of ["subjects", "types"]) {
      for (const [label, list] of Object.entries(lexicon[group])) {
        const key = "@" + label;
        labelOf.set(key, label);
        for (const item of [label, ...list]) {
          const t = tokens(item).filter(x => !STOP.has(x));
          if (t.length === 1) { canonOf.set(t[0], key); surface.set(t[0], item.split(" ").pop()); }
        }
      }
    }
    const canon = t => canonOf.get(t) || t;
    const index = new Map(); // رمز -> Map(رقم السجل -> وزن)
    const add = (term, i, w) => {
      let m = index.get(term);
      if (!m) index.set(term, (m = new Map()));
      if (!(m.get(i) >= w)) m.set(i, w);
    };
    posts.forEach((p, i) => {
      for (const [field, w] of Object.entries(WEIGHT)) {
        let v = p[field];
        if (field === "chapter") { if (v) add("#ف" + v, i, w); continue; }
        if (!v) continue;
        if (field === "subject" || field === "type") add("@" + v, i, w);
        for (const raw of String(v).match(/[\p{L}\p{M}\p{N}]+/gu) || []) {
          const k = words(raw)[0];
          if (k && !surface.has(k)) surface.set(k, raw);
        }
        for (const t of tokens(v)) add(canon(t), i, w);
      }
    });
    const vocab = [...new Set([...index.keys(), ...canonOf.keys()])].filter(t => !/^[@#]/.test(t));

    // كل الرموز التي قد يقصدها الطالب بهذه الكلمة، مع درجة الثقة
    function expand(t) {
      const found = new Map();
      const put = (term, s) => { if (index.has(term) && !(found.get(term) >= s)) found.set(term, s); };
      put(canon(t), 1);
      if (/^(#|\d)/.test(t)) return { found, fix: null }; // الأرقام والفصول لا تُخمَّن
      const known = canonOf.has(t) || index.has(t);
      const max = t.length >= 7 ? 2 : t.length >= 4 ? 1 : 0;
      let fix = null, fixScore = 0;
      for (const v of vocab) {
        if (v === t) continue;
        let s = 0;
        if (t.length >= 3 && v.startsWith(t)) s = 0.8;
        else if (t.length >= 4 && v.includes(t)) s = 0.55;
        else if (!known && max) {
          const d = distance(t, v, max);
          if (d <= max) s = d === 1 ? 0.7 : 0.5;
        }
        if (!s) continue;
        put(canon(v), s);
        const score = s + (index.get(canon(v))?.size || 0) / 1e6;
        if (!known && index.has(canon(v)) && score > fixScore) { fixScore = score; fix = v; }
      }
      return { found, fix };
    }

    const studyYear = p => p.year || +String(p.date).slice(0, 4) || 0;

    function search(query, filters = {}) {
      const passes = p => Object.entries(filters).every(([k, v]) => !v || String(p[k]) === String(v));
      let q = [...new Set(tokens(query))].filter(t => !STOP.has(t));
      if (q.some(t => !SOFT.has(t))) q = q.filter(t => !SOFT.has(t));
      if (!q.length) {
        const all = posts.filter(passes);
        return { results: all.map(p => ({ post: p, terms: new Set() })), partial: false, corrected: null };
      }
      const scores = new Map();
      let fixed = false;
      const shown = q.map(t => {
        const { found, fix } = expand(t);
        if (fix) fixed = true;
        const best = new Map();
        for (const [term, s] of found) {
          const docs = index.get(term);
          const idf = 1 + Math.log(1 + posts.length / docs.size);
          for (const [i, w] of docs) {
            const v = s * w * idf;
            if (!best.has(i) || v > best.get(i).v) best.set(i, { v, s });
          }
        }
        for (const [i, b] of best) {
          let r = scores.get(i);
          if (!r) scores.set(i, (r = { score: 0, hit: 0, terms: new Set() }));
          r.score += b.v; r.hit++;
          for (const [term] of found) if (index.get(term).has(i)) r.terms.add(term);
        }
        return fix ? surface.get(fix) || fix : (t.startsWith("#ف") ? "الفصل " + t.slice(2) : surface.get(t) || t);
      });
      let list = [...scores].map(([i, r]) => ({ post: posts[i], ...r })).filter(r => passes(r.post));
      const full = list.filter(r => r.hit === q.length);
      const partial = !full.length;
      list = full.length ? full : list.filter(r => r.hit >= Math.max(1, Math.ceil(q.length * 0.6)));
      list.sort((a, b) => b.hit - a.hit || studyYear(b.post) - studyYear(a.post) || b.score - a.score || String(b.post.date).localeCompare(String(a.post.date)));
      return { results: list, partial, corrected: fixed && list.length ? shown.join(" ") : null };
    }

    // لتمييز الكلمات المطابقة في النص المعروض
    const matches = (word, terms) => tokens(word).some(t => terms.has(canon(t)));
    return { search, matches };
  }
  const api = { createEngine, norm, tokens };
  if (typeof module !== "undefined") module.exports = api;
  else root.Malazim = api;
})(this);
