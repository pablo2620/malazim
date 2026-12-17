// بوت البحث: يستقبل رسائل تيليجرام (webhook) ويبحث في نفس فهرس الموقع
const crypto = require("crypto");
const { createEngine } = require("../site/search.js");
const lexicon = require("../site/lexicon.json");

const SITE = "https://pablo2620.github.io/malazim/";
const TTL = 10 * 60 * 1000;
let cache;

async function engine() {
  if (cache && Date.now() - cache.at < TTL) return cache.engine;
  const r = await fetch(SITE + "data/index.json");
  if (!r.ok) throw new Error("index " + r.status);
  cache = { at: Date.now(), engine: createEngine((await r.json()).posts, lexicon) };
  return cache.engine;
}

const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function reply(e, query) {
  const { results, partial, corrected } = e.search(query);
  if (!results.length) return "ما لقيت نتائج 😕\nجرّب اسم المادة والمدرس فقط، مثل: احياء مصطفى الحافظ";
  let out = corrected ? `نتائج لـ: <b>${esc(corrected)}</b>\n` : "";
  if (partial) out += "لا يوجد تطابق كامل، هذه أقرب النتائج.\n";
  out += `عدد النتائج: ${results.length}\n\n`;
  out += results.slice(0, 8).map(({ post: p }, i) => `${i + 1}. <a href="${esc(p.url)}">${esc(p.title)}</a>`).join("\n\n");
  if (results.length > 8) out += `\n\n<a href="${SITE}?q=${encodeURIComponent(query)}">عرض كل النتائج في الموقع</a>`;
  return out;
}

async function handler(req, res) {
  const token = process.env.BOT_TOKEN;
  if (!token) return res.status(500).send("BOT_TOKEN غير مضبوط");
  const secret = crypto.createHash("sha256").update(token).digest("hex");
  const call = async (method, body) => (await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })).json();

  if (req.method === "GET") {
    // فتح هذا الرابط مرة واحدة يربط البوت
    const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
    const r = await call("setWebhook", { url: `https://${host}/api/bot`, secret_token: secret, allowed_updates: ["message"] });
    return res.status(r.ok ? 200 : 500).send(r.ok ? "تم ربط البوت ✅" : "فشل الربط: " + r.description);
  }
  if (req.headers["x-telegram-bot-api-secret-token"] !== secret) return res.status(401).send("no");

  const m = req.body && req.body.message;
  if (m && m.chat.type === "private" && m.text) {
    let text;
    if (m.text.startsWith("/")) text = "أهلاً 👋\nاكتب اسم المادة أو المدرس أو الملزمة، مثل:\nملزمة رياضيات حيدر وليد";
    else {
      try { text = reply(await engine(), m.text.slice(0, 200)); }
      catch (err) { console.error(err); text = "صار خلل مؤقت، جرّب بعد شوية."; }
    }
    await call("sendMessage", { chat_id: m.chat.id, text, parse_mode: "HTML", link_preview_options: { is_disabled: true } });
  }
  res.status(200).send("ok");
}
module.exports = handler;
