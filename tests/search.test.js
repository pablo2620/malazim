const assert = require("assert");
const { createEngine } = require("../site/search.js");
const posts = require(process.argv[2]).posts;
const e = createEngine(posts, require("../site/lexicon.json"));
const cases = [
  ["احياء مصطفى الحافظ فصل اول", 1], ["ملزمة رياضيات حيدر وليد", 4], ["ملزمة كيميا فاضل هاشمي", 5],
  ["اريد ملزمه مال رياضه", 4], ["فيزيا مراجعه ٢٠٢٦", 2], ["biology chapter 1", 1], ["الحافط احيا", 1],
  ["كمياء", 5], ["رياضيت حيدر", 4], ["مصط", 1],
];
for (const [q, id] of cases) assert.strictEqual(e.search(q).results[0]?.post.id, id, q);
assert.strictEqual(e.search("جغرافية").results.length, 0);
assert.strictEqual(e.search("احياء 2019").partial, true);
assert.strictEqual(e.search("", { subject: "الكيمياء" }).results.length, 1);
console.log("search ok:", cases.length + 3);
