const assert = require("assert");
const bot = require("../api/bot.js");
process.env.BOT_TOKEN = "test";
const sent = [];
global.fetch = async (url, o) => ({ ok: true, json: async () => {
  if (url.endsWith("index.json")) return { posts: [{ id: 1, url: "https://t.me/FFXiFF/1", title: "ملزمة <الأحياء>", text: "", teacher: "", subject: "الأحياء", type: "ملزمة", year: 0, chapter: 0, file: "", date: "" }] };
  sent.push(JSON.parse(o.body)); return { ok: true };
} });
const res = () => ({ status(c) { this.code = c; return this; }, send() {} });
const secret = require("crypto").createHash("sha256").update("test").digest("hex");
(async () => {
  const bad = res();
  await bot({ method: "POST", headers: {}, body: {} }, bad);
  assert.strictEqual(bad.code, 401);
  await bot({ method: "POST", headers: { "x-telegram-bot-api-secret-token": secret }, body: { message: { chat: { id: 5, type: "private" }, text: "احيا" } } }, res());
  assert.ok(sent[0].text.includes('<a href="https://t.me/FFXiFF/1">ملزمة &lt;الأحياء&gt;</a>'), sent[0].text);
  console.log("bot ok");
})();
