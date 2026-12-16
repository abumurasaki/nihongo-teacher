// Собирает все японские тексты, которые приложение умеет озвучивать, в tools/audio-list.json
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const APP = path.join(__dirname, "..", "app");
global.window = {};
for (const f of fs.readdirSync(path.join(APP, "data"))) require(path.join(APP, "data", f));
// ВАЖНО: функция должна совпадать с audioKey() в app/js/app.js
const audioKey = s => String(s || "").replace(/[\[［][^\]］]*[\]］]/g, "").replace(/[（(][^）)]*[）)]/g, "").replace(/[～〜－\-]/g, "").replace(/[\s　]+/g, " ").trim();
const texts = new Set();
const add = s => { const k = audioKey(s); if (k && /[぀-ヿ一-鿿]/.test(k)) texts.add(k); };
for (const L of Object.values(window.MNN)) {
  [...L.words, ...(L.extra || [])].forEach(w => add(w.jp));
  L.grammar.forEach(g => (g.examples || []).forEach(e => add(e.jp)));
  (L.phrases || []).forEach(p => add(p.jp));
}
for (const k of [...window.KANA.hiragana, ...window.KANA.katakana]) { add(k.k); if (k.word) add(k.word.jp); }
// ВАЖНО: совпадает с ruleSay() в app/js/app.js
const ruleSay = e => (String(e).match(/[぀-ヿ一-鿿]+/g) || []).join("、");
for (const r of window.KANA.rules || []) (r.examples || []).forEach(e => add(ruleSay(e)));
add("こんにちは。わたしは がくせいです。");
const list = [...texts].map(t => ({ t, f: crypto.createHash("sha1").update(t).digest("hex").slice(0, 12) }));
fs.writeFileSync(path.join(__dirname, "audio-list.json"), JSON.stringify(list, null, 0));
const man = Object.fromEntries(list.map(x => [x.t, x.f]));
fs.writeFileSync(path.join(APP, "audio", "manifest.js"), "// Сгенерировано tools/collect-audio.js\nwindow.AUDIO = " + JSON.stringify(man) + ";\n");
console.log("texts:", list.length);
