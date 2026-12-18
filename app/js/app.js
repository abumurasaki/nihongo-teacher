/* Нихонго за 90 дней — локальное приложение без сервера и зависимостей. */
(() => {
"use strict";
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const MNN = window.MNN || {};
const KANA = window.KANA || { hiragana: [], katakana: [], rules: [] };
const G = window.GLOSS;
const LESSONS = Object.keys(MNN).map(Number).sort((a, b) => a - b);

/* ---------- Даты ---------- */
const iso = d => { const z = new Date(d); z.setMinutes(z.getMinutes() - z.getTimezoneOffset()); return z.toISOString().slice(0, 10); };
const TODAY = iso(new Date());
const addDays = (s, n) => { const d = new Date(s + "T12:00:00"); d.setDate(d.getDate() + n); return iso(d); };
const diffDays = (a, b) => Math.round((new Date(b + "T12:00:00") - new Date(a + "T12:00:00")) / 864e5);

/* ---------- Состояние ---------- */
const KEY = "jp90";
const DEF = () => ({ v: 1, start: TODAY, settings: { newPerDay: 15, romaji: true, dir: "jp", furigana: true }, srs: {}, my: {}, log: {}, done: {}, kana: {}, notes: [] });
let S;
try { S = Object.assign(DEF(), JSON.parse(localStorage.getItem(KEY) || "{}")); S.settings = Object.assign(DEF().settings, S.settings); }
catch { S = DEF(); }
if (!Array.isArray(S.notes)) S.notes = [];
const save = () => localStorage.setItem(KEY, JSON.stringify(S));
const logToday = () => (S.log[TODAY] ||= { rev: 0, new: 0 });

function toast(msg) {
  const t = document.createElement("div"); t.className = "toast"; t.textContent = msg; t.setAttribute("role", "status");
  document.body.appendChild(t); setTimeout(() => t.remove(), 2400);
}

/* ---------- Озвучка ---------- */
let jaVoice = null, warnedVoice = false;
function pickVoice() { const v = speechSynthesis?.getVoices?.() || []; jaVoice = v.find(x => /^ja/i.test(x.lang)) || null; }
if ("speechSynthesis" in window) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
// Записанная озвучка (голос Nanami) лежит в audio/<hash>.mp3; ключ должен совпадать с tools/collect-audio.js
const AUDIO = window.AUDIO || {};
const audioKey = s => String(s || "").replace(/[\[［][^\]］]*[\]］]/g, "").replace(/[（(][^）)]*[）)]/g, "").replace(/[～〜－\-]/g, "").replace(/[\s　]+/g, " ").trim();
let player = null;
// Что озвучивать в примере правила: только японские куски, через паузу («か→が (ка→га)» → «か、が»)
// ВАЖНО: совпадает с ruleSay() в tools/collect-audio.js
const ruleSay = e => (String(e).match(/[぀-ヿ一-鿿]+/g) || []).join("、");
const SPK_ICON = '<svg class="ic" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 8v4h3l4 3V5L6 8z"/><path d="M13.5 7.6a3.4 3.4 0 0 1 0 4.8M15.6 5.5a6.4 6.4 0 0 1 0 9"/></svg>';
function speak(text) {
  const f = AUDIO[audioKey(text)];
  if (f) {
    if ("speechSynthesis" in window) speechSynthesis.cancel();
    if (player) player.pause();
    player = new Audio(`audio/${f}.mp3`);
    player.play().catch(() => speakSynth(text));
    return;
  }
  speakSynth(text);
}
function speakSynth(text) {
  if (!("speechSynthesis" in window)) return toast("Для этого текста нет записи, а браузер не умеет озвучивать");
  if (!jaVoice && !warnedVoice) { warnedVoice = true; toast("Для этого текста нет записи, а японского голоса в системе нет"); }
  const u = new SpeechSynthesisUtterance(String(text).replace(/[～〜－\-]/g, "")); u.lang = "ja-JP"; if (jaVoice) u.voice = jaVoice; u.rate = .85;
  speechSynthesis.cancel(); speechSynthesis.speak(u);
}

/* ---------- Словарь для сносок ---------- */
const cleanKey = s => String(s || "").replace(/[～〜－\-\s　（）()［］\[\]・。、？！?!]/g, "");
const DICT = new Map();
const ALL_WORDS = []; // {id, n, w, extra}
function addKey(k, e) { if (k && k.length >= 1 && !DICT.has(k)) DICT.set(k, e); }
for (const n of LESSONS) {
  const L = MNN[n];
  [["w", L.words || []], ["x", L.extra || []]].forEach(([p, arr]) => arr.forEach((w, i) => {
    const id = `${p}:${n}:${i}`; const e = { id, n, w };
    ALL_WORDS.push({ id, n, w, extra: p === "x" });
    const variants = [w.jp, w.kanji, ...String(w.jp).split(/[（(]/), ...String(w.kanji || "").split(/[（(]/)];
    variants.forEach(v => addKey(cleanKey(v), e));
    if (w.dict) addKey(cleanKey(w.dict), e);
    const k = cleanKey(w.jp);
    if (k.endsWith("ます")) { const st = k.slice(0, -2); ["ません", "ました", "ませんでした", "ましょう", "ませんか", "たい"].forEach(s => addKey(st + s, e)); }
    const kk = cleanKey(w.kanji);
    if (kk.endsWith("ます")) { const st = kk.slice(0, -2); ["ません", "ました", "ませんでした", "ましょう", "ませんか"].forEach(s => addKey(st + s, e)); }
  }));
}
const BUILTIN = { "です": "связка «есть, является»", "でした": "был(о) — прошедшее от です", "じゃありません": "не является", "ではありません": "не является", "ありません": "нет (вежл.)", "でしょう": "наверное", "ください": "пожалуйста, дайте / сделайте" };
Object.entries(BUILTIN).forEach(([k, ru]) => { if (!DICT.has(k)) DICT.set(k, { id: null, w: { jp: k, ru } }); });
const PARTS = new Map(G.particles.map(p => [p.p, p]));
const PART_KEYS = [...PARTS.keys()].sort((a, b) => b.length - a.length);
const isJpChar = c => /[぀-ヿ一-鿿々ー]/.test(c);

// Разметка японского текста: слова со сносками, частицы — красным
function jpText(s) {
  s = String(s || ""); let out = "", i = 0, plain = "";
  const flush = () => { if (plain) { out += esc(plain); plain = ""; } };
  while (i < s.length) {
    const c = s[i];
    if (!isJpChar(c)) { plain += c; i++; continue; }
    let hit = null;
    for (let len = Math.min(14, s.length - i); len >= 1; len--) {
      const k = s.substr(i, len);
      if ((len >= 2 || /[一-鿿]/.test(k)) && DICT.has(k)) { hit = k; break; }
    }
    if (hit) { flush(); out += `<span class="w-tip" data-k="${esc(hit)}">${esc(hit)}</span>`; i += hit.length; continue; }
    const prevJp = i > 0 && isJpChar(s[i - 1]);
    const pk = PART_KEYS.find(p => s.startsWith(p, i));
    if (pk && prevJp) { flush(); out += `<span class="w-tip prt" data-p="${esc(pk)}">${esc(pk)}</span>`; i += pk.length; continue; }
    plain += c; i++;
  }
  flush(); return out;
}
// Термины в русском тексте → пунктирная сноска
const TERM_RE = new RegExp(G.terms.map(t => `(${t.re})`).join("|"), "gi");
function ruText(s) {
  return esc(s).replace(TERM_RE, (m, ...g) => { const idx = g.slice(0, G.terms.length).findIndex(x => x); return `<span class="term" data-term="${idx}">${m}</span>`; })
    .replace(/[぀-ヿ一-鿿][぀-ヿ一-鿿々ー〜～]*/g, m => `<span class="jp">${m}</span>`);
}
function patText(s) {
  return esc(s).replace(/\b(N\d?|V|A)\b|СУЩ\d?|ГЛАГ|ПРИЛ|ПРЕДЛ/g, m => {
    const base = m.replace(/\d/, ""); const t = G.symbols[base];
    return t ? `<span class="term" data-sym="${esc(base)}">${m}</span>` : m;
  });
}
const ruby = w => {
  if (w.kanji && S.settings.furigana) return `<ruby>${esc(w.kanji)}<rt>${esc(w.jp)}</rt></ruby>`;
  if (w.kanji) return `${esc(w.kanji)}<small>${esc(w.jp)}</small>`;
  return esc(w.jp);
};
const mnemOf = (id, w) => S.my[id] || w.mnemonic || "";

/* ---------- Подсказка ---------- */
const tip = document.createElement("div"); tip.id = "tip"; tip.hidden = true; tip.setAttribute("role", "tooltip"); document.body.appendChild(tip);
function tipHTML(el) {
  // Простая подсказка вместо title: системные подсказки Firefox на Linux иногда рисуются пустой рамкой
  if (el.dataset.hint) return `<div class="tr" style="font-size:14px">${esc(el.dataset.hint)}</div>`;
  if (el.dataset.k) {
    const e = DICT.get(el.dataset.k); if (!e) return "";
    const w = e.w;
    return `<div class="tj">${esc(w.kanji || w.jp)}${w.kanji ? ` <span class="tr">${esc(w.jp)}</span>` : ""}</div>
      ${w.ro && S.settings.romaji ? `<div class="tr">${esc(w.ro)}</div>` : ""}<div>${esc(w.ru)}</div>
      ${e.n ? `<div class="tr">урок ${e.n}</div>` : ""}${e.id && mnemOf(e.id, w) ? `<div class="tm">${esc(mnemOf(e.id, w))}</div>` : ""}`;
  }
  if (el.dataset.p) { const p = PARTS.get(el.dataset.p); return `<div class="tj">${esc(p.p)} <span class="tr">${esc(p.ro)}</span></div><div>Частица: ${esc(p.ru)}</div>${p.tip ? `<div class="tm">${esc(p.tip)}</div>` : ""}`; }
  if (el.dataset.kt) {
    const x = KMAP.get(el.dataset.kt); if (!x) return "";
    return `<div class="tj" style="font-size:30px;line-height:1.2">${esc(x.k)} <span class="tr" style="font-size:15px">${esc(x.ro)} · «${esc(x.ru)}»</span></div>
      <div class="tr">${x.script === "h" ? "хирагана" : "катакана"}${x.hira ? ` · в хирагане ${esc(x.hira)}` : x.script === "h" ? ` · в катакане ${esc(toKata(x.k))}` : ""}</div>
      ${x.mnemonic ? `<div class="tm">${esc(x.mnemonic)}</div>` : ""}`;
  }
  if (el.dataset.term) return esc(G.terms[+el.dataset.term].t);
  if (el.dataset.sym) return `${esc(el.dataset.sym)} — ${esc(G.symbols[el.dataset.sym])}`;
  return "";
}
function showTip(el) {
  const h = tipHTML(el); if (!h) return;
  tip.innerHTML = h; tip.hidden = false;
  const r = el.getBoundingClientRect(), tr = tip.getBoundingClientRect();
  let x = Math.min(Math.max(8, r.left), innerWidth - tr.width - 8), y = r.bottom + 8;
  if (y + tr.height > innerHeight - 8) y = r.top - tr.height - 8;
  tip.style.left = x + "px"; tip.style.top = y + "px";
}
const TIP_SEL = ".w-tip,.term,.kt,[data-hint]";
document.addEventListener("mouseover", e => { const el = e.target.closest(TIP_SEL); if (el) showTip(el); });
document.addEventListener("mouseout", e => { if (e.target.closest(TIP_SEL)) tip.hidden = true; });
document.addEventListener("focusin", e => { const el = e.target.closest(TIP_SEL); if (el) showTip(el); });
document.addEventListener("click", e => { const el = e.target.closest(TIP_SEL); if (el && matchMedia("(hover:none)").matches) { showTip(el); setTimeout(() => tip.hidden = true, 3500); } });
document.addEventListener("scroll", () => tip.hidden = true, true);

/* ---------- Кана: раскладка ---------- */
const GOJUON = [["あ","い","う","え","お"],["か","き","く","け","こ"],["さ","し","す","せ","そ"],["た","ち","つ","て","と"],["な","に","ぬ","ね","の"],["は","ひ","ふ","へ","ほ"],["ま","み","む","め","も"],["や",null,"ゆ",null,"よ"],["ら","り","る","れ","ろ"],["わ",null,null,null,"を"],["ん",null,null,null,null]];
const DAKU = [["が","ぎ","ぐ","げ","ご"],["ざ","じ","ず","ぜ","ぞ"],["だ","ぢ","づ","で","ど"],["ば","び","ぶ","べ","ぼ"],["ぱ","ぴ","ぷ","ぺ","ぽ"]];
const YOON = ["き","し","ち","に","ひ","み","り","ぎ","じ","び","ぴ"].map(c => [c + "ゃ", c + "ゅ", c + "ょ"]);
const toKata = s => s.replace(/[ぁ-ゖ]/g, c => String.fromCharCode(c.charCodeAt(0) + 0x60));
const KMAP = new Map([...KANA.hiragana.map(x => [x.k, { ...x, script: "h" }]), ...KANA.katakana.map(x => [x.k, { ...x, script: "k" }])]);
const kanaInfo = k => KMAP.get(k) || { k, ro: "", ru: "" };
const kanaSpans = w => (String(w).match(/.[ゃゅょャュョ]?/gu) || []).map(c => KMAP.has(c) ? `<span class="kt" data-kt="${esc(c)}">${esc(c)}</span>` : esc(c)).join("");

/* ---------- План на 90 дней ---------- */
const PLAN = (() => {
  const d = [];
  const add = (kind, title, phase, tasks) => d.push({ d: d.length + 1, kind, title, phase, tasks });
  const cards = { t: "Повторить карточки (15–20 мин)", h: "#/cards" };
  add("k", "Хирагана: ряды あ–た", "Неделя каны", [{ t: "Таблица хираганы: ряды あ, か, さ, た — прочитать ассоциации", h: "#/kana/table/h" }, { t: "Прописи из PDF: по 5 раз каждый знак", h: "" }, { t: "Тренажёр: ряды あ–た, знак → чтение — 3 раунда по 20 вопросов", h: "#/kana/quiz/1", quiz: { script: "h", mode: "k2r", types: ["base"], rows: [0, 1, 2, 3], rounds: 3 } }]);
  add("k", "Хирагана: ряды な–ん", "Неделя каны", [{ t: "Ряды な, は, ま, や, ら, わ, ん", h: "#/kana/table/h" }, { t: "Прописи из PDF", h: "" }, { t: "Тренажёр: вся хирагана, чтение → знак — 3 раунда", h: "#/kana/quiz/2", quiz: { script: "h", mode: "r2k", types: ["base"], rounds: 3 } }]);
  add("k", "Хирагана: звонкие и сочетания", "Неделя каны", [{ t: "Правила: дакутэн ゛ и мару ゜, ёон (маленькие ゃ ゅ ょ), маленькая っ", h: "#/kana/rules/0,1,5,2" }, { t: "Добавить хирагану в карточки", h: "#/kana/table/h" }, cards, { t: "Тренажёр: звонкие и сочетания — 2 раунда", h: "#/kana/quiz/3", quiz: { script: "h", mode: "k2r", types: ["dakuten", "yoon"], rounds: 2 } }]);
  add("k", "Катакана: ряды ア–ト", "Неделя каны", [{ t: "Таблица катаканы: ア–ト, особенно シ/ツ, ソ/ン", h: "#/kana/table/k" }, { t: "Тренажёр: катакана, ряды ア–ト, знак → чтение — 3 раунда", h: "#/kana/quiz/4", quiz: { script: "k", mode: "k2r", types: ["base"], rows: [0, 1, 2, 3], rounds: 3 } }, cards]);
  add("k", "Катакана: ряды ナ–ン", "Неделя каны", [{ t: "Таблица катаканы: ナ–ン", h: "#/kana/table/k" }, { t: "Добавить катакану в карточки", h: "#/kana/table/k" }, cards, { t: "Тренажёр: вся катакана, чтение → знак — 3 раунда", h: "#/kana/quiz/5", quiz: { script: "k", mode: "r2k", types: ["base"], rounds: 3 } }]);
  add("k", "Катакана: звонкие, ー, заимствования", "Неделя каны", [{ t: "Правила: знак долготы ー, расширенная катакана", h: "#/kana/rules/4,8" }, { t: "Тренажёр: обе азбуки вперемешку — 3 раунда", h: "#/kana/quiz/6", quiz: { script: "hk", mode: "k2r", types: ["base", "dakuten"], rounds: 3 } }, cards]);
  add("k", "Экзамен по кане", "Неделя каны", [{ t: "Экзамен: обе азбуки, всё — 3 раунда на 90 % и выше", h: "#/kana/quiz/7", quiz: { script: "hk", mode: "k2r", types: ["base", "dakuten", "yoon"], rounds: 3, min: 90 } }, { t: "Распечатать шпаргалку по кане", h: "#/cheats" }, cards]);
  for (let n = 1; n <= 25; n++) {
    const L = MNN[n] || {}; const name = L.title ? `«${L.title}»` : "";
    const STARTS = [33,39,45,51,57,63,69,75,81,86,93,99,105,111,117,123,129,135,141,147,153,159,165,171,177,183];
    const page = STARTS[n - 1], pageEnd = STARTS[n] - 1;
    add("l", `Урок ${n}: слова`, `Урок ${n} ${name}`, [{ t: `Слова урока ${n} с ассоциациями — прочитать вслух`, h: `#/lesson/${n}/words` }, { t: `Добавить слова урока ${n} в карточки`, h: `#/lesson/${n}/words` }, cards]);
    add("l", `Урок ${n}: грамматика`, `Урок ${n} ${name}`, [{ t: `Грамматика урока ${n}`, h: `#/lesson/${n}/grammar` }, { t: `Учебник (русский), стр. PDF ${page}–${pageEnd}: речевые модели и примеры`, h: "" }, cards]);
    add("l", `Урок ${n}: практика`, `Урок ${n} ${name}`, [{ t: `Конструктор фраз по уроку ${n}`, h: `#/builder/${n}` }, { t: `Фразы диалога урока ${n}: повторить за озвучкой`, h: `#/lesson/${n}/phrases` }, { t: "Basic Workbook: задания этого урока", h: "" }, cards]);
    if (n % 5 === 0) add("r", `Повторение уроков ${n - 4}–${n}`, "День повторения", [{ t: `Конструктор фраз: уроки 1–${n}`, h: "#/builder" }, { t: "Шпаргалки: частицы и формы глагола", h: "#/cheats" }, { t: "Все карточки «к повторению» до нуля", h: "#/cards" }]);
  }
  add("f", "Итоговое повторение: слова", "Финиш", [{ t: "Карточки: направление «русский → японский»", h: "#/cards" }, { t: "Шпаргалки целиком", h: "#/cheats" }]);
  add("f", "Итоговое повторение: грамматика", "Финиш", [{ t: "Конструктор фраз: все уроки, 30 предложений", h: "#/builder" }, cards]);
  add("f", "Итоговый день", "Финиш", [{ t: "Рассказать о себе 10 предложениями (уроки 1–25) вслух", h: "" }, { t: "Экспортировать прогресс в файл", h: "#/settings" }, cards]);
  return d;
})();
// Текущий день — по прогрессу, а не по календарю: самый дальний день, где отмечена хоть одна задача;
// если он выполнен целиком — следующий за ним. Так можно идти быстрее или медленнее плана.
const dayDone = d => PLAN[d - 1].tasks.every((_, i) => S.done[`${d}:${i}`]);
const dayNo = () => {
  let last = 0;
  for (const k of Object.keys(S.done)) if (S.done[k]) last = Math.max(last, +k.split(":")[0] || 0);
  if (!last) return 1;
  return Math.min(dayDone(last) ? last + 1 : last, PLAN.length);
};

/* ---------- SRS ---------- */
const cardIds = { lesson: n => (MNN[n]?.words || []).map((_, i) => `w:${n}:${i}`), extra: n => (MNN[n]?.extra || []).map((_, i) => `x:${n}:${i}`), kana: s => (s === "h" ? KANA.hiragana : KANA.katakana).map(x => `${s}:${x.k}`) };
function addCards(ids) { let a = 0; ids.forEach(id => { if (!S.srs[id]) { S.srs[id] = { ef: 2.5, iv: 0, due: TODAY, reps: 0, lapses: 0, seen: false }; a++; } }); save(); return a; }
function cardData(id) {
  const [p, a, b] = id.split(":");
  if (p === "w" || p === "x") { const w = (p === "w" ? MNN[a]?.words : MNN[a]?.extra)?.[b]; return w && { kind: "word", w, src: `Урок ${a}` }; }
  if (p === "h" || p === "k") { const k = KMAP.get(a); return k && { kind: "kana", k, src: p === "h" ? "Хирагана" : "Катакана" }; }
}
const dueIds = () => Object.entries(S.srs).filter(([, c]) => c.seen && c.due <= TODAY).map(([id]) => id);
const newIds = () => Object.entries(S.srs).filter(([, c]) => !c.seen).map(([id]) => id);
const newLeft = () => Math.max(0, S.settings.newPerDay - (S.log[TODAY]?.new || 0));
function nextIv(c, q) {
  if (q === 0) return 0;
  const reps = c.reps + 1;
  if (reps === 1) return q === 5 ? 3 : 1;
  if (reps === 2) return q === 3 ? 2 : q === 4 ? 3 : 6;
  return Math.max(1, Math.round(c.iv * (q === 3 ? 1.2 : q === 4 ? c.ef : c.ef * 1.3)));
}
function gradeCard(id, q) {
  const c = S.srs[id], L = logToday();
  if (!c.seen) { c.seen = true; L.new++; }
  L.rev++;
  if (q === 0) { c.reps = 0; c.lapses++; c.iv = 0; c.due = TODAY; }
  else { c.iv = nextIv(c, q); c.reps++; c.ef = Math.max(1.3, c.ef + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))); c.due = addDays(TODAY, c.iv); }
  save();
}
const ivLabel = d => d === 0 ? "<10 мин" : d === 1 ? "1 день" : d < 5 ? `${d} дня` : d < 30 ? `${d} дн.` : `${Math.round(d / 30)} мес.`;

/* ---------- Навигация ---------- */
const NAV = [["today", "今", "Сегодня"], ["kana", "あ", "Кана"], ["lessons", "課", "Уроки"], ["cards", "札", "Карточки"], ["builder", "文", "Конструктор", "Фразы"], ["cheats", "表", "Шпаргалки", "Шпоры"], ["notes", "記", "Заметки"], ["settings", "設", "Настройки", "Опции"]];
function renderNav(sec) {
  const due = dueIds().length + Math.min(newIds().length, newLeft());
  $("#nav").innerHTML = NAV.map(([id, k, t, short]) => `<a href="#/${id}" class="${sec === id ? "on" : ""}" ${sec === id ? 'aria-current="page"' : ""} aria-label="${t}"><span class="k jp" aria-hidden="true">${k}</span><span class="lbl" data-short="${short || t}">${t}${id === "cards" && due ? `<span class="badge">${due}</span>` : ""}</span></a>`).join("");
}
const head = (big, title, sub, right = "") => `<div class="head"><span class="big jp" aria-hidden="true">${big}</span><div><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ""}</div>${right ? `<div class="right">${right}</div>` : ""}</div>`;

/* ---------- Сегодня ---------- */
function viewToday(arg) {
  const cur = dayNo(), d = +arg || cur, P = PLAN[d - 1];
  const due = dueIds().length, nw = Math.min(newIds().length, newLeft());
  // Активность дня — любая учёба: повторения, новые карточки, раунды тренажёра, отмеченные задачи
  const act = day => { const l = S.log[day] || {}; return (l.rev || 0) + (l.new || 0) + (l.quiz || 0) * 20 + (l.tasks || 0) * 10; };
  const week = [...Array(7)].map((_, i) => { const day = addDays(TODAY, i - 6), l = S.log[day] || {}, r = act(day);
    return `<i class="${r >= 60 ? "l3" : r >= 25 ? "l2" : r ? "l1" : ""}${i === 6 ? " now" : ""}" data-hint="${new Date(day).toLocaleDateString("ru-RU", { day: "numeric", month: "long" })}: повторений ${l.rev || 0}, новых ${l.new || 0}, раундов ${l.quiz || 0}"></i>`; }).join("");
  // Серия не обрывается, пока сегодня ещё не занимались: считаем от вчера
  let streak = 0; for (let i = act(TODAY) ? 0 : 1; act(addDays(TODAY, -i)); i++) streak++;
  const cardsAll = Object.values(S.srs), total = cardsAll.length;
  const learned = cardsAll.filter(c => c.reps >= 2).length, started = cardsAll.filter(c => c.reps === 1).length;
  const doneDays = PLAN.filter(p => p.tasks.every((_, i) => S.done[`${p.d}:${i}`])).length;
  const cells = PLAN.map(p => `<a href="#/today/${p.d}" class="${p.kind === "k" ? "k" : p.kind === "r" || p.kind === "f" ? "r" : ""} ${p.tasks.every((_, i) => S.done[`${p.d}:${i}`]) ? "done" : ""} ${p.d === cur ? "cur" : ""}" data-hint="День ${p.d}: ${esc(p.title)}" aria-label="День ${p.d}: ${esc(p.title)}"></a>`).join("");
  return head("今日", "Сегодня", `${new Date().toLocaleDateString("ru-RU", { weekday: "long", day: "numeric", month: "long" })}`) + `
  <div class="today">
    <section class="day-page" aria-label="План дня">
      <div class="dayno">день<b>${d}</b>из ${PLAN.length}</div>
      <h2>${esc(P.title)}</h2>
      <div class="phase">${esc(P.phase)}${d !== cur ? ` · <a href="#/today">к сегодняшнему дню (${cur})</a>` : ""}</div>
      ${P.tasks.map((t, i) => `<label class="task ${S.done[`${d}:${i}`] ? "done" : ""}"><input type="checkbox" data-task="${d}:${i}" ${S.done[`${d}:${i}`] ? "checked" : ""}><span>${esc(t.t)}${t.quiz ? ` <span class="muted" style="font-size:13px">(${Math.min(S.quizDone?.[`${d}:${i}`] || 0, t.quiz.rounds)}/${t.quiz.rounds})</span>` : ""}</span>${t.h ? `<a class="btn" href="${t.h}">Открыть</a>` : "<span></span>"}</label>`).join("")}
      <div style="display:flex;gap:8px;margin-top:18px">${d > 1 ? `<a class="btn" href="#/today/${d - 1}">← День ${d - 1}</a>` : ""}${d < PLAN.length ? `<a class="btn" href="#/today/${d + 1}">День ${d + 1} →</a>` : ""}</div>
    </section>
    <aside>
      <div class="side-stat"><h3>К повторению</h3>
        <div class="due-stamp ${due + nw ? "" : "zero"}">${due + nw || "✓"}</div>
        <div class="muted" style="font-size:13px">${due} повторить · ${nw} новых</div>
        <a class="btn pri" style="margin-top:10px;display:inline-block" href="#/cards">Начать повторение</a></div>
      <div class="side-stat"><h3>Последние 7 дней · серия ${streak} ${plural(streak, "день", "дня", "дней")}</h3><div class="week">${week}</div></div>
      <div class="side-stat"><h3>Выучено карточек</h3><div style="font-size:22px">${learned} <span class="muted" style="font-size:14px">из ${total} добавленных</span></div>
        ${started ? `<div class="muted" style="font-size:13px;margin-top:2px">ещё ${started} — видели один раз; карточка считается выученной после второго верного ответа в другой день</div>` : ""}
        <div class="bar" style="margin-top:8px"><i style="width:${total ? learned / total * 100 : 0}%"></i></div></div>
    </aside>
  </div>
  <section class="plan-strip"><h3 style="font-weight:500;font-size:15px;margin:0 0 8px">План: ${doneDays} из ${PLAN.length} дней выполнено</h3>
    <div class="cells">${cells}</div>
    <div class="legend"><span class="k">кана</span><span>урок</span><span class="r">повторение</span><span class="d">выполнено</span></div></section>`;
}
function afterToday() {
  $$("[data-task]").forEach(cb => cb.addEventListener("change", () => {
    const d = +cb.dataset.task.split(":")[0];
    S.done[cb.dataset.task] = cb.checked;
    if (cb.checked) { const l = logToday(); l.tasks = (l.tasks || 0) + 1; }
    save();
    // Закрыли день, открытый как «сегодня», — остаёмся на нём, чтобы увидеть отметку; дальше ведёт кнопка следующего дня
    if (!location.hash.split("/")[2] && location.hash.startsWith("#/today")) { history.replaceState(null, "", `#/today/${d}`); lastHash = location.hash; }
    if (cb.checked && dayDone(d)) toast(`День ${d} выполнен`);
    route();
  }));
}

/* ---------- Кана ---------- */
let kanaSel = null;
function viewKana(tab = "table", script = "h", arg) {
  const tabs = `<nav class="tabs" aria-label="Кана"><a href="#/kana/table/h" class="${tab === "table" && script === "h" ? "on" : ""}">Хирагана</a><a href="#/kana/table/k" class="${tab === "table" && script === "k" ? "on" : ""}">Катакана</a><a href="#/kana/quiz" class="${tab === "quiz" ? "on" : ""}">Тренажёр</a><a href="#/kana/rules" class="${tab === "rules" ? "on" : ""}">Правила</a></nav>`;
  const h = head(script === "k" && tab === "table" ? "カナ" : "かな", "Кана", "");
  if (tab === "rules") {
    // #/kana/rules/0,1,5,2 — правила к заданию дня: идут первыми и выделены, остальные ниже
    const pick = String(arg || "").split(",").filter(x => x !== "" && KANA.rules?.[+x]).map(Number);
    const card = (r, hl) => `<div class="sheet${hl ? " rule-hl" : ""}"><h4>${esc(r.title)}</h4><p class="read">${ruText(r.text)}</p>${(r.examples || []).length ? `<ul class="rex">${r.examples.map(e => `<li><button class="rex-say" data-say="${esc(ruleSay(e))}" aria-label="Озвучить ${esc(ruleSay(e))}">${SPK_ICON}</button><span class="jp">${esc(e)}</span></li>`).join("")}</ul>` : ""}</div>`;
    const all = KANA.rules || [];
    if (!pick.length) return h + tabs + `<div class="rules">${all.map(r => card(r)).join("")}</div>`;
    const P = PLAN.find(p => p.tasks.some(t => t.h === `#/kana/rules/${arg}`));
    return h + tabs + `<h3 class="rules-cap">${P ? `К заданию дня ${P.d}: ${esc(P.title)}` : "К заданию дня"}</h3><div class="rules">${pick.map(i => card(all[i], true)).join("")}</div>
      <h3 class="rules-cap">Остальные правила</h3><div class="rules">${all.filter((_, i) => !pick.includes(i)).map(r => card(r)).join("")}</div>`;
  }
  if (tab === "quiz") return h + tabs + viewQuiz(arg);
  const conv = c => c && (script === "k" ? toKata(c) : c);
  const cell = c => {
    if (!c) return `<div class="kcell empty" aria-hidden="true"></div>`;
    const k = conv(c), info = kanaInfo(k), st = S.kana[k];
    const lv = st ? (st.bad > st.ok / 3 ? "bad" : st.ok >= 3 ? "ok" : "") : "";
    return `<button class="kcell jp ${kanaSel === k ? "sel" : ""}" data-kana="${esc(k)}" aria-label="${esc(k)} ${esc(info.ro)}">${lv ? `<i class="lv ${lv}"></i>` : ""}<span class="ch">${esc(k)}</span>${S.settings.romaji ? `<span class="rd">${esc(info.ro)}</span>` : ""}</button>`;
  };
  const grid = (rows, cls = "") => `<div class="kgrid ${cls}">${rows.flat().map(cell).join("")}</div>`;
  const list = script === "h" ? KANA.hiragana : KANA.katakana;
  const inCards = list.filter(x => S.srs[`${script}:${x.k}`]).length;
  return h + tabs + `<div class="kana-wrap"><div>
    <div class="noprint" style="display:flex;gap:8px;align-items:center;margin-bottom:12px;flex-wrap:wrap">
      <button class="btn" data-addkana="${script}">${inCards >= list.length ? "Все знаки в карточках" : `Добавить ${script === "h" ? "хирагану" : "катакану"} в карточки`}</button>
      ${Object.keys(S.kana).length ? `<span class="muted" style="font-size:13px">Точка в углу: зелёная — знаете, красная — часто ошибаетесь</span>` : ""}</div>
    <div class="ksec">Основные знаки</div>${grid(GOJUON)}
    <div class="ksec">Звонкие (дакутэн ゛ и хандакутэн ゜)</div>${grid(DAKU)}
    <div class="ksec">Сочетания с маленькими ゃ ゅ ょ</div>${grid(YOON, "yoon")}
  </div><aside class="kdetail sheet" id="kdetail">${kanaDetail(kanaSel && kanaInfo(kanaSel).script === script ? kanaSel : conv("あ"))}</aside></div>`;
}
function kanaDetail(k) {
  const x = kanaInfo(k);
  const pair = x.hira || (x.script === "h" ? toKata(k) : null);
  return `<div class="square jp"><span>${esc(k)}</span></div>
    <div class="reading">${esc(x.ro)}<small>«${esc(x.ru)}»</small> <button class="icon-btn" data-say="${esc(k)}" aria-label="Озвучить"><svg class="ic" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 8v4h3l4 3V5L6 8z"/><path d="M13.5 7.6a3.4 3.4 0 0 1 0 4.8M15.6 5.5a6.4 6.4 0 0 1 0 9"/></svg></button></div>
    ${x.mnemonic ? `<div class="mn">${esc(x.mnemonic)}</div>` : `<div class="muted">Ассоциация не задана</div>`}
    ${(x.confuse || []).length ? `<div class="confuse">Не путать с ${x.confuse.map(c => `<b class="jp kt" data-kana="${esc(c)}" data-kt="${esc(c)}" role="button" tabindex="0">${esc(c)}</b>`).join("")}</div>` : ""}
    ${x.word ? `<div style="margin-top:14px"><span class="jp" style="font-size:22px">${kanaSpans(x.word.jp)}</span> <button class="icon-btn" data-say="${esc(x.word.jp)}" aria-label="Озвучить слово"><svg class="ic" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 8v4h3l4 3V5L6 8z"/><path d="M13.5 7.6a3.4 3.4 0 0 1 0 4.8M15.6 5.5a6.4 6.4 0 0 1 0 9"/></svg></button><div class="read muted">${esc(x.word.ru)}</div></div>` : ""}
    ${pair ? `<div class="muted" style="margin-top:12px;font-size:14px">${x.script === "h" ? "В катакане" : "В хирагане"}: <span class="jp" style="font-size:20px;color:var(--ink)">${esc(pair)}</span></div>` : ""}`;
}
function afterKana(tab) {
  if (tab === "quiz") return afterQuiz();
  $$("[data-kana]").forEach(b => b.addEventListener("click", () => {
    kanaSel = b.dataset.kana; $$(".kcell.sel").forEach(x => x.classList.remove("sel"));
    $(`.kcell[data-kana="${CSS.escape(kanaSel)}"]`)?.classList.add("sel");
    $("#kdetail").innerHTML = kanaDetail(kanaSel); bindCommon($("#kdetail")); afterKanaDetail(); speak(kanaSel);
    const [, , ta, tb] = location.hash.split("/"); $("#crumbs").outerHTML = crumbsHTML("kana", ta, tb);
  }));
  afterKanaDetail();
  $("[data-addkana]")?.addEventListener("click", e => { const n = addCards(cardIds.kana(e.target.dataset.addkana)); toast(n ? `Добавлено карточек: ${n}` : "Эти знаки уже в карточках"); route(); });
}
function afterKanaDetail() { $$("#kdetail [data-kana]").forEach(b => b.addEventListener("click", () => { kanaSel = b.dataset.kana; route(); })); }

/* Тренажёр каны: раунды по 20 вопросов */
const ROUND = 20;
const plural = (n, one, few, many) => n % 10 === 1 && n % 100 !== 11 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? few : many;
const Q = { script: "h", types: ["base"], mode: "k2r", only: null, onlyLabel: "", preset: null, round: null, cur: null, answered: false };
function quizPool() {
  const src = Q.script === "h" ? KANA.hiragana : Q.script === "k" ? KANA.katakana : [...KANA.hiragana, ...KANA.katakana];
  return src.filter(x => Q.types.includes(x.type || "base") && (!Q.only || Q.only.has(x.k)));
}
const kanaWeight = x => { const s = S.kana[x.k] || { ok: 0, bad: 0 }; return 1 + s.bad * 2 / (1 + s.ok * .5); };
// Раунд: 20 знаков без повторов (слабые знаки попадают чаще); если знаков меньше 20 — второй круг
function newRound(practiceList) {
  const pool = quizPool();
  if (pool.length < 4) { Q.round = null; return; }
  let qs = [];
  if (practiceList) qs = [...practiceList, ...practiceList].sort(() => Math.random() - .5);
  else {
    let bag = [];
    while (qs.length < ROUND) {
      if (!bag.length) bag = pool.filter(x => !qs.slice(-3).includes(x));
      let r = Math.random() * bag.reduce((a, x) => a + kanaWeight(x), 0), i = 0;
      while ((r -= kanaWeight(bag[i])) > 0 && i < bag.length - 1) i++;
      qs.push(bag.splice(i, 1)[0]);
    }
  }
  Q.round = { qs, i: 0, ok: 0, wrong: [], practice: !!practiceList, finished: false };
  Q.cur = null;
}
function makeQuestion() {
  const R = Q.round, x = R.qs[R.i], pool = quizPool();
  // Варианты с одинаковым чтением в один вопрос не ставим: ず и づ — оба «zu», じ и ぢ — оба «ji», あ и ア — оба «a»
  const conf = (x.confuse || []).map(k => pool.find(p => p.k === k)).filter(p => p && p.ro !== x.ro);
  const others = pool.filter(p => p.k !== x.k && !conf.includes(p) && p.ro !== x.ro).sort(() => Math.random() - .5);
  const opts = [], seen = new Set();
  for (const p of [x, ...conf.slice(0, 2), ...others]) { if (opts.length === 4) break; if (!seen.has(p.ro)) { seen.add(p.ro); opts.push(p); } }
  opts.sort(() => Math.random() - .5);
  Q.cur = { x, opts }; Q.answered = false;
}
// Задачи плана с тренажёром задают настройки и число раундов
function applyPreset(day) {
  const P = PLAN[day - 1]; if (!P) return;
  const i = P.tasks.findIndex(t => t.quiz); if (i < 0) return;
  const key = `${day}:${i}`;
  if (Q.preset?.key === key) return;
  const qz = P.tasks[i].quiz;
  Object.assign(Q, { script: qz.script, mode: qz.mode, types: [...qz.types], only: null, onlyLabel: "" });
  if (qz.rows) {
    const chars = qz.rows.flatMap(r => GOJUON[r]).filter(Boolean);
    const set = new Set();
    chars.forEach(c => { if (qz.script !== "k") set.add(c); if (qz.script !== "h") set.add(toKata(c)); });
    Q.only = set;
    const first = qz.script === "k" ? toKata(GOJUON[qz.rows[0]][0]) : GOJUON[qz.rows[0]][0], last = qz.script === "k" ? toKata(GOJUON[qz.rows.at(-1)][0]) : GOJUON[qz.rows.at(-1)][0];
    Q.onlyLabel = `только ряды ${first}–${last} (${set.size} знаков)`;
  }
  Q.preset = { key, day, rounds: qz.rounds, min: qz.min || 0, title: P.tasks[i].t };
  newRound();
}
function finishRound() {
  const R = Q.round; if (R.finished) return; R.finished = true;
  const pct = Math.round(R.ok / R.qs.length * 100);
  const L = logToday(); L.quiz = (L.quiz || 0) + 1;
  if (Q.preset && !R.practice && pct >= Q.preset.min) {
    S.quizDone ||= {};
    const n = S.quizDone[Q.preset.key] = (S.quizDone[Q.preset.key] || 0) + 1;
    if (n >= Q.preset.rounds && !S.done[Q.preset.key]) { S.done[Q.preset.key] = true; toast(`Задача дня ${Q.preset.day} выполнена`); }
  }
  save();
}
function viewQuiz(dayArg) {
  if (dayArg) applyPreset(+dayArg);
  if (!Q.round) newRound();
  if (Q.round && Q.round.i >= Q.round.qs.length) finishRound();
  const ctl = `<div class="noprint" style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;margin-bottom:10px">
    <div class="seg" role="group" aria-label="Азбука">${[["h", "Хирагана"], ["k", "Катакана"], ["hk", "Обе"]].map(([v, t]) => `<button data-qs="${v}" class="${Q.script === v ? "on" : ""}">${t}</button>`).join("")}</div>
    <div class="seg" role="group" aria-label="Режим">${[["k2r", "Знак → чтение"], ["r2k", "Чтение → знак"]].map(([v, t]) => `<button data-qm="${v}" class="${Q.mode === v ? "on" : ""}">${t}</button>`).join("")}</div>
    <div class="seg" role="group" aria-label="Набор">${[["base", "Основные"], ["dakuten", "Звонкие"], ["yoon", "Сочетания"]].map(([v, t]) => `<button data-qt="${v}" class="${Q.types.includes(v) ? "on" : ""}" aria-pressed="${Q.types.includes(v)}">${t}</button>`).join("")}</div>
    ${Q.only ? `<span class="qonly">${esc(Q.onlyLabel)} <button class="icon-btn" id="qall" data-hint="Тренировать все знаки">все знаки ×</button></span>` : ""}</div>`;
  const pr = Q.preset, prDone = pr ? (S.quizDone?.[pr.key] || 0) : 0;
  const presetBar = pr ? `<div class="qpreset">План, день ${pr.day}: ${esc(pr.title)} · засчитано раундов <b>${Math.min(prDone, pr.rounds)} из ${pr.rounds}</b>${pr.min ? ` (нужно от ${pr.min} %)` : ""}${S.done[pr.key] ? " · выполнено ✓" : ""}</div>` : "";
  if (!Q.round) return ctl + `<div class="empty">Выберите хотя бы один набор знаков.</div>`;
  const R = Q.round, today = S.log[TODAY]?.quiz || 0;
  if (R.i >= R.qs.length) {
    const pct = Math.round(R.ok / R.qs.length * 100);
    const uniq = [...new Map(R.wrong.map(x => [x.k, x])).values()];
    return ctl + presetBar + `<div class="quiz sheet">
      <div class="qmeta"><span>${R.practice ? "Работа над ошибками" : "Раунд"} завершён</span><span>Раундов сегодня: ${S.log[TODAY]?.quiz || 0}</span></div>
      <div class="qscore ${pct >= 90 ? "good" : pct >= 70 ? "" : "bad"}">${R.ok} из ${R.qs.length}<small>${pct} %</small></div>
      ${uniq.length ? `<div style="text-align:left"><div class="ksec" style="margin-top:0">Ошибки — повторите ассоциации</div>${uniq.map(x => `<div class="qwrong"><span class="jp kt" data-kt="${esc(x.k)}">${esc(x.k)}</span><b>${esc(x.ro)}</b> «${esc(x.ru)}»<div class="read muted">${esc(x.mnemonic || "")}</div></div>`).join("")}</div>` : `<p class="read">Без единой ошибки!</p>`}
      <div style="display:flex;gap:8px;justify-content:center;margin-top:16px;flex-wrap:wrap">
        ${uniq.length ? `<button class="btn" id="qpractice">Повторить ошибки (${uniq.length * 2} ${plural(uniq.length * 2, "вопрос", "вопроса", "вопросов")})</button>` : ""}
        <button class="btn pri" id="qnewround">Следующий раунд <span class="kbd" style="color:#fff;border-color:#fff8">Enter</span></button></div></div>`;
  }
  if (!Q.cur) makeQuestion();
  const { x, opts } = Q.cur, k2r = Q.mode === "k2r";
  return ctl + presetBar + `<div class="quiz sheet">
    <div class="qmeta"><span>${R.practice ? "Ошибки" : "Вопрос"} ${R.i + 1} из ${R.qs.length}</span><span>Верно: ${R.ok} из ${R.i}</span></div>
    <div class="qprog" aria-hidden="true"><i style="width:${R.i / R.qs.length * 100}%"></i></div>
    <div class="q jp ${k2r ? "" : "small"}">${k2r ? esc(x.k) : `${esc(x.ro)} <span class="muted" style="font-size:.6em">«${esc(x.ru)}»</span>`}</div>
    <div class="opts">${opts.map((o, i) => `<button class="jp" data-opt="${esc(o.k)}"><span class="kbd">${i + 1}</span> ${k2r ? esc(o.ro) : esc(o.k)}</button>`).join("")}</div>
    <div id="qfb" style="min-height:90px;margin-top:14px;text-align:left"></div></div>`;
}
function quizNext() { if (!Q.round) return; Q.round.i++; Q.cur = null; route(); }
function afterQuiz() {
  const reset = () => { Q.preset = null; Q.only = null; Q.onlyLabel = ""; newRound(); if (location.hash !== "#/kana/quiz") location.hash = "#/kana/quiz"; else route(); };
  $$("[data-qs]").forEach(b => b.onclick = () => { Q.script = b.dataset.qs; reset(); });
  $$("[data-qm]").forEach(b => b.onclick = () => { Q.mode = b.dataset.qm; reset(); });
  $$("[data-qt]").forEach(b => b.onclick = () => { const t = b.dataset.qt; Q.types = Q.types.includes(t) ? Q.types.filter(z => z !== t) : [...Q.types, t]; reset(); });
  $$("[data-opt]").forEach(b => b.onclick = () => answerQuiz(b.dataset.opt));
  $("#qnewround")?.addEventListener("click", () => { newRound(); route(); });
  $("#qall")?.addEventListener("click", reset);
  $("#qpractice")?.addEventListener("click", () => { newRound([...new Map(Q.round.wrong.map(x => [x.k, x])).values()]); route(); });
  $("#qnewround")?.focus();
}
function answerQuiz(k) {
  if (!Q.cur) return;
  if (Q.answered) return quizNext();
  Q.answered = true; const x = Q.cur.x, ok = k === x.k || Q.cur.opts.find(o => o.k === k)?.ro === x.ro, R = Q.round;
  const st = (S.kana[x.k] ||= { ok: 0, bad: 0 }); ok ? st.ok++ : st.bad++;
  if (!ok) { const w = (S.kana[k] ||= { ok: 0, bad: 0 }); w.bad += .5; R.wrong.push(x); } else R.ok++;
  save();
  $$("[data-opt]").forEach(b => { if (b.dataset.opt === x.k) b.classList.add("ok"); else if (b.dataset.opt === k) b.classList.add("bad"); b.disabled = true; });
  if (Q.mode === "k2r" || !ok) speak(x.k);
  $("#qfb").innerHTML = `${ok ? `<b style="color:var(--matcha)">Верно.</b>` : `<b style="color:var(--shu)">Правильно: <span class="jp">${esc(x.k)}</span> — ${esc(x.ro)}.</b>`}
    ${x.mnemonic ? `<div class="mn" style="margin-top:6px">${esc(x.mnemonic)}</div>` : ""}
    <div style="text-align:right;margin-top:8px"><button class="btn pri" id="qnext">${R.i + 1 >= R.qs.length ? "Итоги раунда" : "Дальше"} <span class="kbd" style="color:#fff;border-color:#fff8">Enter</span></button></div>`;
  $("#qnext").onclick = quizNext; $("#qnext").focus();
  const mark = R.i;
  if (ok) setTimeout(() => { if (Q.answered && Q.round === R && R.i === mark && location.hash.startsWith("#/kana/quiz")) quizNext(); }, 1100);
}

/* ---------- Уроки ---------- */
function viewLessons() {
  const cards = [];
  for (let n = 1; n <= 25; n++) {
    const L = MNN[n];
    if (!L) { cards.push(`<div class="lcard missing"><span class="num jp">${n}</span><div><b>Урок ${n}</b><small>данные не загружены</small></div></div>`); continue; }
    const ids = cardIds.lesson(n), known = ids.filter(id => (S.srs[id]?.reps || 0) >= 2).length;
    cards.push(`<a class="lcard" href="#/lesson/${n}/words"><span class="num jp">${n}</span><div><b>${esc(L.title)}</b><small>${L.words.length} слов · ${L.grammar.length} правил</small><div class="bar"><i style="width:${ids.length ? known / ids.length * 100 : 0}%"></i></div></div></a>`);
  }
  return head("課", "Уроки Minna no Nihongo I", "") + `<div class="lesson-list">${cards.join("")}</div>`;
}
let wordsView = { hideT: false, hideM: false };
function wordRows(arr, n, p) {
  return arr.map((w, i) => {
    const id = `${p}:${n}:${i}`, my = S.my[id], m = mnemOf(id, w);
    const pos = { verb: `гл.${w.group ? " " + "I".repeat(w.group) : ""}`, "i-adj": "い-прил.", "na-adj": "な-прил.", noun: "сущ.", adv: "нар.", expr: "выраж.", counter: "счёт." }[w.pos] || "";
    return `<div class="wrow" data-id="${id}">
      <button class="icon-btn" data-say="${esc(w.jp)}" aria-label="Озвучить ${esc(w.jp)}"><svg class="ic" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 8v4h3l4 3V5L6 8z"/><path d="M13.5 7.6a3.4 3.4 0 0 1 0 4.8M15.6 5.5a6.4 6.4 0 0 1 0 9"/></svg></button>
      <div class="w jp">${ruby(w)}${S.settings.romaji && w.ro ? `<small>${esc(w.ro)}</small>` : ""}</div>
      <div class="t">${esc(w.ru)}${pos ? `<span class="pos">${pos}</span>` : ""}${w.dict ? `<div class="muted jp" style="font-size:13px">словарная: ${esc(w.dict)}</div>` : ""}</div>
      <div class="m ${my ? "mine" : ""}">${ruText(m)}</div>
      <button class="icon-btn" data-edit="${id}" aria-label="Своя ассоциация" data-hint="Написать свою ассоциацию"><svg class="ic" viewBox="0 0 20 20" aria-hidden="true"><path d="M12.8 4.2l3 3L7.3 15.7 3.8 16.2l.5-3.5z"/></svg></button></div>`;
  }).join("");
}
function viewLesson(n, tab = "words") {
  n = +n; const L = MNN[n];
  if (!L) return head("課", `Урок ${n}`, "") + `<div class="empty">Данные этого урока ещё не загружены.</div>`;
  const ids = cardIds.lesson(n), inC = ids.filter(id => S.srs[id]).length;
  let body = "";
  if (tab === "words") {
    body = `<div class="noprint" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:12px">
        <button class="btn pri" data-addlesson="${n}" ${inC === ids.length ? "disabled" : ""}>${inC === ids.length ? "Все слова в карточках" : `Добавить ${ids.length - inC} слов в карточки`}</button>
        <span style="flex:1"></span>
        <label><input type="checkbox" id="hideT" ${wordsView.hideT ? "checked" : ""}> скрыть перевод</label>
        <label><input type="checkbox" id="hideM" ${wordsView.hideM ? "checked" : ""}> скрыть ассоциации</label></div>
      <div class="words ${wordsView.hideT ? "hide-t" : ""} ${wordsView.hideM ? "hide-m" : ""}">${wordRows(L.words, n, "w")}</div>
      ${(L.extra || []).length ? `<h3 class="extra-h">Справочно: ${esc(L.topic || "")} <button class="btn" data-addextra="${n}" style="margin-left:8px">В карточки</button></h3><div class="words ${wordsView.hideT ? "hide-t" : ""} ${wordsView.hideM ? "hide-m" : ""}">${wordRows(L.extra, n, "x")}</div>` : ""}`;
  } else if (tab === "grammar") {
    body = L.grammar.map((g, i) => `<article class="sheet gram"><div class="pat jp">${patText(g.pattern)}</div><h3>${i + 1}. ${esc(g.title || "")}</h3>
      <div class="read">${ruText(g.explain)}</div>
      ${(g.examples || []).length ? `<ul class="ex">${g.examples.map(e => `<li><div class="jpl jp">${jpText(e.jp)} <button class="icon-btn" data-say="${esc(e.jp)}" aria-label="Озвучить пример"><svg class="ic" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 8v4h3l4 3V5L6 8z"/><path d="M13.5 7.6a3.4 3.4 0 0 1 0 4.8M15.6 5.5a6.4 6.4 0 0 1 0 9"/></svg></button></div><div class="rul">${esc(e.ru)}</div></li>`).join("")}</ul>` : ""}
      ${g.tip ? `<div class="tip">${ruText(g.tip)}</div>` : ""}</article>`).join("") +
      `<p class="muted" style="font-size:13px">Подсказка: наведите на слово в примере — появится перевод; красным выделены частицы.</p>`;
  } else {
    body = `<div class="words">${(L.phrases || []).map(p => `<div class="phr"><button class="icon-btn" data-say="${esc(p.jp)}" aria-label="Озвучить"><svg class="ic" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 8v4h3l4 3V5L6 8z"/><path d="M13.5 7.6a3.4 3.4 0 0 1 0 4.8M15.6 5.5a6.4 6.4 0 0 1 0 9"/></svg></button><div class="jpl jp">${jpText(p.jp)}</div><div><div class="read">${esc(p.ru)}</div><div class="when">${esc(p.when || "")}</div></div></div>`).join("")}</div>
      <p style="margin-top:14px"><a class="btn pri" href="#/builder/${n}">Собрать фразы урока ${n} в конструкторе</a></p>`;
  }
  const tabs = `<nav class="tabs" aria-label="Разделы урока">${[["words", `Слова (${L.words.length})`], ["grammar", `Грамматика (${L.grammar.length})`], ["phrases", "Фразы"]].map(([t, l]) => `<a href="#/lesson/${n}/${t}" class="${tab === t ? "on" : ""}">${l}</a>`).join("")}</nav>`;
  return head(String(n), esc(L.title), esc(L.topic || "")) + tabs + body;
}
function afterLesson(n) {
  $("[data-addlesson]")?.addEventListener("click", () => { toast(`Добавлено карточек: ${addCards(cardIds.lesson(n))}`); route(); });
  $("[data-addextra]")?.addEventListener("click", () => { toast(`Добавлено карточек: ${addCards(cardIds.extra(n))}`); route(); });
  $("#hideT")?.addEventListener("change", e => { wordsView.hideT = e.target.checked; route(); });
  $("#hideM")?.addEventListener("change", e => { wordsView.hideM = e.target.checked; route(); });
  $$(".words .t,.words .m").forEach(el => el.addEventListener("click", () => el.classList.toggle("peek")));
  $$("[data-edit]").forEach(b => b.addEventListener("click", () => {
    const id = b.dataset.edit, row = b.closest(".wrow"), m = row.querySelector(".m"), d = cardData(id);
    m.innerHTML = `<textarea aria-label="Своя ассоциация">${esc(S.my[id] || d.w.mnemonic || "")}</textarea><div style="display:flex;gap:6px;margin-top:4px"><button class="btn pri" data-sv>Сохранить</button>${S.my[id] ? `<button class="btn" data-rs>Вернуть исходную</button>` : ""}</div>`;
    m.classList.remove("mine"); const ta = m.querySelector("textarea"); ta.focus();
    m.querySelector("[data-sv]").onclick = e => { e.stopPropagation(); const v = ta.value.trim(); if (v && v !== d.w.mnemonic) S.my[id] = v; else delete S.my[id]; save(); route(); };
    m.querySelector("[data-rs]")?.addEventListener("click", e => { e.stopPropagation(); delete S.my[id]; save(); route(); });
    ta.addEventListener("click", e => e.stopPropagation());
  }));
}

/* ---------- Карточки ---------- */
let sess = null;
function startSession() {
  const due = dueIds().sort(() => Math.random() - .5);
  const nw = newIds().slice(0, newLeft());
  sess = { q: [...due, ...nw], shown: false, hint: false, done: 0, total: due.length + nw.length };
}
function viewCards() {
  if (!sess || !sess.q.length && sess.total === 0) startSession();
  const total = Object.keys(S.srs).length;
  const dirSeg = `<div class="seg" role="group" aria-label="Направление">${[["jp", "Японский → русский"], ["ru", "Русский → японский"], ["mix", "Вперемешку"]].map(([v, t]) => `<button data-dir="${v}" class="${S.settings.dir === v ? "on" : ""}">${t}</button>`).join("")}</div>`;
  const h = head("札", "Карточки", "", dirSeg);
  if (!total) return h + `<div class="empty sheet"><div class="big jp">空</div><p>Пока нет карточек. Добавьте кану или слова урока.</p><p><a class="btn pri" href="#/kana/table/h">Добавить хирагану</a> <a class="btn" href="#/lesson/1/words">Слова урока 1</a></p></div>`;
  if (!sess.q.length) {
    const nextDue = Object.values(S.srs).filter(c => c.seen).map(c => c.due).sort()[0];
    return h + `<div class="empty sheet"><div class="big jp">完</div><p>На сегодня всё${sess.done ? `: повторено ${sess.done}` : ""}.</p>
      <p class="muted">${newIds().length ? `Новых в очереди: ${newIds().length} (лимит в день — ${S.settings.newPerDay}, меняется в настройках).` : "Новых карточек нет — добавьте следующий урок."}${nextDue ? ` Следующее повторение: ${nextDue}.` : ""}</p>
      ${newIds().length && !newLeft() ? `<button class="btn" id="more">Взять ещё 10 новых</button>` : ""}</div>`;
  }
  const id = sess.q[0], d = cardData(id), c = S.srs[id];
  if (!d) { sess.q.shift(); delete S.srs[id]; save(); return viewCards(); }
  const dir = S.settings.dir === "mix" ? (id.charCodeAt(id.length - 1) + (c.reps || 0)) % 2 ? "ru" : "jp" : S.settings.dir;
  let front, back, hint = "";
  if (d.kind === "kana") {
    front = `<div class="front jp" style="font-size:110px">${esc(d.k.k)}</div>`;
    back = `<div class="a">${esc(d.k.ro)} <span class="muted">«${esc(d.k.ru)}»</span></div>`; hint = d.k.mnemonic;
  } else {
    const w = d.w; hint = mnemOf(id, w);
    const jpBlock = `<div class="${dir === "ru" ? "a" : "front"} jp">${w.kanji ? `<ruby>${esc(w.kanji)}<rt>${esc(w.jp)}</rt></ruby>` : esc(w.jp)}</div>${S.settings.romaji && w.ro ? `<div class="muted">${esc(w.ro)}</div>` : ""}`;
    front = dir === "ru" ? `<div class="front ru">${esc(w.ru)}</div>` : `<div class="front jp">${esc(w.kanji ? (S.settings.furigana ? w.jp : w.kanji) : w.jp)}</div>`;
    back = dir === "ru" ? jpBlock : `${w.kanji ? `<div class="jp" style="font-size:22px">${esc(w.kanji)}</div>` : ""}${S.settings.romaji && w.ro ? `<div class="muted">${esc(w.ro)}</div>` : ""}<div class="a ru">${esc(w.ru)}</div>`;
  }
  const say = d.kind === "kana" ? d.k.k : d.w.jp;
  const grades = [[0, "Не помню", "1"], [3, "Трудно", "2"], [4, "Помню", "3"], [5, "Легко", "4"]];
  return h + `<div class="card-stage">
    <div class="session-top"><span>${d.src}${c.seen ? "" : " · новая"}</span><span>Осталось ${sess.q.length} · сделано ${sess.done}</span></div>
    <div class="fcard" aria-live="polite">
      ${front}
      ${sess.hint && !sess.shown && hint ? `<div class="mn" style="text-align:left">${esc(hint)}</div>` : ""}
      ${sess.shown ? `<div class="back">${back}<div style="margin-top:6px"><button class="icon-btn" data-say="${esc(say)}"><svg class="ic" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 8v4h3l4 3V5L6 8z"/><path d="M13.5 7.6a3.4 3.4 0 0 1 0 4.8M15.6 5.5a6.4 6.4 0 0 1 0 9"/></svg> Озвучить</button></div>${hint ? `<div class="mn" style="text-align:left;margin-top:10px">${esc(hint)}</div>` : ""}</div>` : ""}
    </div>
    ${sess.shown
      ? `<div class="grades">${grades.map(([q, t, k]) => `<button class="g${q}" data-grade="${q}">${t} <span class="kbd">${k}</span><small>${ivLabel(nextIv(c, q))}</small></button>`).join("")}</div>`
      : `<div style="display:flex;gap:8px;justify-content:center;margin-top:14px"><button class="btn" id="hint" ${hint ? "" : "disabled"}>Ассоциация <span class="kbd">H</span></button><button class="btn pri" id="show">Показать ответ <span class="kbd" style="color:#fff;border-color:#fff8">Пробел</span></button></div>`}
  </div>`;
}
function afterCards() {
  $$("[data-dir]").forEach(b => b.onclick = () => { S.settings.dir = b.dataset.dir; save(); route(); });
  $("#show")?.addEventListener("click", reveal);
  $("#hint")?.addEventListener("click", () => { sess.hint = true; route(); });
  $$("[data-grade]").forEach(b => b.onclick = () => grade(+b.dataset.grade));
  $("#more")?.addEventListener("click", () => { S.settings.newPerDay += 10; save(); sess = null; route(); toast("Лимит новых на сегодня увеличен на 10"); });
}
function reveal() { if (!sess || sess.shown) return; sess.shown = true; route(); const d = cardData(sess.q[0]); if (d) speak(d.kind === "kana" ? d.k.k : d.w.jp); }
function grade(q) {
  const id = sess.q.shift(); gradeCard(id, q); sess.done++;
  if (q === 0) sess.q.splice(Math.min(sess.q.length, 4), 0, id);
  sess.shown = false; sess.hint = false; route();
}

/* ---------- Конструктор фраз ---------- */
let B = null;
function builderPool(upTo) {
  const out = [];
  LESSONS.filter(n => !upTo || n <= upTo).forEach(n => {
    const L = MNN[n];
    [...(L.grammar || []).flatMap(g => g.examples || []), ...(L.phrases || [])].forEach(e => {
      const parts = String(e.jp).replace(/[。．]$/, "").split(/[\s　]+/).filter(Boolean);
      if (parts.length >= 3 && parts.length <= 10 && e.ru) out.push({ n, jp: e.jp, ru: e.ru, parts });
    });
  });
  return out;
}
function newBuilder(upTo, only) {
  let pool = builderPool(upTo); if (only) pool = pool.filter(p => p.n === only).concat(pool.filter(p => p.n === only).length ? [] : pool);
  if (!pool.length) { B = { upTo, only, empty: true }; return; }
  const ex = pool[Math.floor(Math.random() * pool.length)];
  let shuffled; do { shuffled = ex.parts.map((t, i) => ({ t, i })).sort(() => Math.random() - .5); } while (shuffled.every((x, j) => x.i === j) && ex.parts.length > 1);
  B = { upTo, only, ex, pool: shuffled, line: [], res: null, score: B?.score || { ok: 0, n: 0 } };
}
function viewBuilder(arg) {
  const only = +arg || 0;
  if (!B || B.only !== only) newBuilder(only ? 0 : 0, only);
  const head_ = head("文", "Конструктор фраз", "",
    `<label class="muted" style="font-size:14px">Уроки: <select id="bLesson"><option value="">все</option>${LESSONS.map(n => `<option value="${n}" ${only === n ? "selected" : ""}>только урок ${n}</option>`).join("")}</select></label>`);
  if (B.empty) return head_ + `<div class="empty">Нет примеров для конструктора.</div>`;
  const { ex } = B;
  return head_ + `<div class="builder sheet">
    <div class="session-top"><span>Урок ${ex.n}</span><span>Собрано верно: ${B.score.ok} из ${B.score.n}</span></div>
    <div class="b-ru">${esc(ex.ru)}</div>
    <div class="b-line jp" aria-label="Ваш ответ">${B.line.map((x, j) => `<button class="tile" data-back="${j}">${jpText(x.t)}</button>`).join("") || `<span class="muted" style="font-size:14px">Нажимайте на плитки ниже по порядку</span>`}</div>
    <div class="b-pool">${B.pool.map((x, j) => `<button class="tile" data-take="${j}">${jpText(x.t)}</button>`).join("")}</div>
    ${B.res ? `<div class="b-res ${B.res}">${B.res === "ok" ? "Верно!" : "Пока не так. Правильный порядок:"} <span class="jp" style="font-size:19px;color:var(--ink)">${jpText(ex.jp)}</span> <button class="icon-btn" data-say="${esc(ex.jp)}"><svg class="ic" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 8v4h3l4 3V5L6 8z"/><path d="M13.5 7.6a3.4 3.4 0 0 1 0 4.8M15.6 5.5a6.4 6.4 0 0 1 0 9"/></svg></button></div>` : ""}
    <div style="display:flex;gap:8px;margin-top:16px;justify-content:flex-end">
      ${B.res ? `<button class="btn pri" id="bNext">Следующая фраза</button>` : `<button class="btn" id="bSkip">Пропустить</button><button class="btn pri" id="bCheck" ${B.pool.length ? "disabled" : ""}>Проверить</button>`}</div></div>`;
}
function afterBuilder() {
  $("#bLesson")?.addEventListener("change", e => { location.hash = e.target.value ? `#/builder/${e.target.value}` : "#/builder"; });
  $$("[data-take]").forEach(b => b.onclick = () => { if (B.res) return; B.line.push(B.pool.splice(+b.dataset.take, 1)[0]); route(); });
  $$("[data-back]").forEach(b => b.onclick = () => { if (B.res) return; B.pool.push(B.line.splice(+b.dataset.back, 1)[0]); route(); });
  $("#bCheck")?.addEventListener("click", () => {
    const ok = B.line.map(x => x.t).join(" ") === B.ex.parts.join(" ");
    B.res = ok ? "ok" : "bad"; B.score.n++; if (ok) B.score.ok++; route(); speak(B.ex.jp);
  });
  $("#bSkip")?.addEventListener("click", () => { newBuilder(B.upTo, B.only); route(); });
  $("#bNext")?.addEventListener("click", () => { newBuilder(B.upTo, B.only); route(); });
}

/* ---------- Шпаргалки ---------- */
function viewCheats() {
  const mini = (rows, sc) => `<div class="mini-kana jp">${rows.flat().map(c => { if (!c) return "<div></div>"; const k = sc === "k" ? toKata(c) : c; return `<div>${esc(k)}<small>${esc(kanaInfo(k).ro)}</small></div>`; }).join("")}</div>`;
  const verbs = [["I", "かきます", "かく", "かいて", "かかない", "かいた"], ["I", "いそぎます", "いそぐ", "いそいで", "いそがない", "いそいだ"], ["I", "のみます", "のむ", "のんで", "のまない", "のんだ"], ["I", "あそびます", "あそぶ", "あそんで", "あそばない", "あそんだ"], ["I", "かいます", "かう", "かって", "かわない", "かった"], ["I", "まちます", "まつ", "まって", "またない", "まった"], ["I", "かえります", "かえる", "かえって", "かえらない", "かえった"], ["I", "はなします", "はなす", "はなして", "はなさない", "はなした"], ["I", "いきます", "いく", "いって ★", "いかない", "いった ★"], ["II", "たべます", "たべる", "たべて", "たべない", "たべた"], ["II", "みます", "みる", "みて", "みない", "みた"], ["III", "します", "する", "して", "しない", "した"], ["III", "きます", "くる", "きて", "こない", "きた"]];
  const daily = [["おはようございます", "Доброе утро"], ["こんにちは", "Добрый день, здравствуйте"], ["こんばんは", "Добрый вечер"], ["おやすみなさい", "Спокойной ночи"], ["ありがとうございます", "Спасибо"], ["すみません", "Извините / простите (и чтобы окликнуть)"], ["いただきます", "Перед едой: «приступаю»"], ["ごちそうさまでした", "После еды: «было вкусно»"], ["いってきます / いってらっしゃい", "Я ушёл (и вернусь) / Возвращайся"], ["ただいま / おかえりなさい", "Я дома / С возвращением"], ["わかりました", "Понял(а)"], ["わかりません", "Не понимаю"], ["もう いちど おねがいします", "Повторите, пожалуйста"], ["〜を ください", "Дайте, пожалуйста, ~"], ["〜は どこですか", "Где ~?"], ["いくらですか", "Сколько стоит?"]];
  const tr = (cells, jpCols = []) => `<tr>${cells.map((c, i) => `<td class="${jpCols.includes(i) ? "jpc jp" : ""}">${esc(c)}</td>`).join("")}</tr>`;
  return head("表", "Шпаргалки", "", `<button class="btn pri" onclick="print()">Распечатать</button>`) + `
  <div class="two">
    <section class="cheat"><h2>Хирагана</h2>${mini(GOJUON, "h")}<div style="height:8px"></div>${mini(DAKU, "h")}</section>
    <section class="cheat"><h2>Катакана</h2>${mini(GOJUON, "k")}<div style="height:8px"></div>${mini(DAKU, "k")}</section>
  </div>
  <section class="cheat"><h2>Правила каны</h2><table class="ctab">${(KANA.rules || []).map(r => `<tr><th style="width:200px">${esc(r.title)}</th><td class="read">${esc(r.text)} <span class="jp">${(r.examples || []).map(esc).join("　")}</span></td></tr>`).join("")}</table></section>
  <section class="cheat"><h2>Частицы</h2><table class="ctab"><tr><th>Частица</th><th>Роль</th><th>Пример</th></tr>${G.particles.slice(0, 16).map(p => `<tr><td class="jpc jp">${esc(p.p)} <span class="muted" style="font-size:12px">${esc(p.ro)}</span></td><td>${esc(p.ru)}</td><td class="jp">${esc(p.ex)}</td></tr>`).join("")}</table></section>
  <section class="cheat"><h2>Формы глагола</h2>
    <table class="ctab"><tr><th>Гр.</th><th>ます-форма</th><th>словарная</th><th>て-форма</th><th>ない-форма</th><th>た-форма</th></tr>${verbs.map(v => tr(v, [1, 2, 3, 4, 5])).join("")}</table>
    <p class="read" style="font-size:14px;margin:10px 0 0">て-форма группы I по последнему слогу словарной формы: <span class="jp">う・つ・る → って</span>; <span class="jp">む・ぶ・ぬ → んで</span>; <span class="jp">く → いて</span>; <span class="jp">ぐ → いで</span>; <span class="jp">す → して</span>. ★ <span class="jp">いく → いって</span> — исключение. た-форма: <span class="jp">て → た, で → だ</span>.</p></section>
  <div class="two">
    <section class="cheat"><h2>Указательные слова こそあど</h2><table class="ctab"><tr><th></th><th>こ (у меня)</th><th>そ (у вас)</th><th>あ (там)</th><th>ど (?)</th></tr>
      ${tr(["предмет", "これ", "それ", "あれ", "どれ"], [1, 2, 3, 4])}${tr(["этот N", "この", "その", "あの", "どの"], [1, 2, 3, 4])}${tr(["место", "ここ", "そこ", "あそこ", "どこ"], [1, 2, 3, 4])}${tr(["вежл.", "こちら", "そちら", "あちら", "どちら"], [1, 2, 3, 4])}</table></section>
    <section class="cheat"><h2>Вопросительные слова</h2><table class="ctab">${[["なに / なん", "что"], ["だれ (どなた)", "кто"], ["どこ", "где"], ["いつ", "когда"], ["いくら", "сколько стоит"], ["いくつ", "сколько штук"], ["なんじ", "который час"], ["どうして", "почему"], ["どう", "как"], ["どんな", "какой"]].map(x => tr(x, [0])).join("")}</table></section>
  </div>
  <div class="two">
    <section class="cheat"><h2>Числа и время</h2><table class="ctab">
      ${tr(["1–10", "いち に さん よん(し) ご ろく なな(しち) はち きゅう(く) じゅう"], [1])}
      ${tr(["100 / 1000 / 10 000", "ひゃく / せん / まん"], [1])}
      ${tr(["Часы: 4, 7, 9", "よじ・しちじ・くじ"], [1])}
      ${tr(["Минуты (ふん/ぷん)", "いっぷん にふん さんぷん よんぷん ごふん ろっぷん ななふん はっぷん きゅうふん じゅっぷん"], [1])}
      ${tr(["Дни недели", "げつ・か・すい・もく・きん・ど・にち + ようび"], [1])}
      ${tr(["Штуки (〜つ)", "ひとつ ふたつ みっつ よっつ いつつ むっつ ななつ やっつ ここのつ とお"], [1])}
      ${tr(["Люди", "ひとり ふたり さんにん よにん"], [1])}</table></section>
    <section class="cheat"><h2>Фразы на каждый день</h2><table class="ctab">${daily.map(x => tr(x, [0])).join("")}</table></section>
  </div>`;
}

/* ---------- Настройки ---------- */
function viewSettings() {
  const st = S.settings;
  return head("設", "Настройки", "Прогресс хранится только в этом браузере — делайте резервную копию в файл") + `<div class="sheet">
    <div class="form-row"><label for="sStart">Дата начала плана</label><div><input type="date" id="sStart" value="${S.start}"> <span class="muted" style="font-size:13px">сейчас вы на дне ${dayNo()} из ${PLAN.length} (по отмеченным задачам)</span></div></div>
    <div class="form-row"><label for="sNew">Новых карточек в день</label><input type="number" id="sNew" min="1" max="100" value="${st.newPerDay}"></div>
    <div class="form-row"><span>Подсказки на экране</span><div>
      <label><input type="checkbox" id="sRo" ${st.romaji ? "checked" : ""}> показывать ромадзи</label><br>
      <label><input type="checkbox" id="sFu" ${st.furigana ? "checked" : ""}> фуригана над кандзи (в карточках — показывать кану вместо кандзи)</label></div></div>
    <div class="form-row"><span>Озвучка</span><div><button class="btn" data-say="こんにちは。わたしは がくせいです。">Проверить голос</button> <span class="muted" style="font-size:13px">Записанная озвучка: ${Object.keys(AUDIO).length} слов и фраз (голос Nanami). ${jaVoice ? `Для остального — системный голос ${esc(jaVoice.name)}.` : ""}</span></div></div>
    <div class="form-row"><span>Резервная копия</span><div style="display:flex;gap:8px;flex-wrap:wrap">
      <button class="btn" id="exp">Сохранить прогресс в файл</button>
      <label class="btn">Загрузить из файла<input type="file" id="imp" accept="application/json" hidden></label>
      <button class="btn" id="rst" style="color:var(--shu)">Сбросить весь прогресс</button></div></div>
  </div>
  <p class="muted" style="font-size:13px;margin-top:14px">Карточек: ${Object.keys(S.srs).length} · своих ассоциаций: ${Object.keys(S.my).length} · загружено уроков: ${LESSONS.length} из 25.</p>`;
}
function afterSettings() {
  $("#sStart").onchange = e => { if (e.target.value) { S.start = e.target.value; save(); route(); } };
  $("#sNew").onchange = e => { S.settings.newPerDay = Math.max(1, Math.min(100, +e.target.value || 15)); save(); };
  $("#sRo").onchange = e => { S.settings.romaji = e.target.checked; save(); };
  $("#sFu").onchange = e => { S.settings.furigana = e.target.checked; save(); };
  $("#exp").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(S, null, 1)], { type: "application/json" })); a.download = `nihongo-progress-${TODAY}.json`; a.click(); toast("Файл сохранён в «Загрузки»"); };
  $("#imp").onchange = e => { const f = e.target.files[0]; if (!f) return; f.text().then(t => { try { const d = JSON.parse(t); if (!d.srs) throw 0; S = Object.assign(DEF(), d); save(); toast("Прогресс загружен"); route(); } catch { toast("Это не файл прогресса приложения"); } }); };
  $("#rst").onclick = () => { if (confirm("Удалить все карточки, отметки плана и свои ассоциации? Отменить будет нельзя.")) { localStorage.removeItem(KEY); S = DEF(); sess = null; save(); route(); toast("Прогресс сброшен"); } };
}

/* ---------- Умные хлебные крошки ---------- */
let origin = null; // откуда пришли: день плана, чтобы вернуться к нему
const CHEAT_SECTIONS = ["Хирагана", "Катакана", "Правила каны", "Частицы", "Формы глагола", "Указательные слова こそあど", "Вопросительные слова", "Числа и время", "Фразы на каждый день"];
const TABS_KANA = [["#/kana/table/h", "Хирагана"], ["#/kana/table/k", "Катакана"], ["#/kana/quiz", "Тренажёр"], ["#/kana/rules", "Правила"]];
const TABS_LESSON = [["words", "Слова"], ["grammar", "Грамматика"], ["phrases", "Фразы"]];
function crumbMenu(label, items, cur, title) {
  return `<details class="cmenu"><summary aria-label="${esc(title)}">${label} <span aria-hidden="true">▾</span></summary><div class="cmenu-list" role="menu">${items.map(([h, t, extra]) => h.startsWith("scroll:")
    ? `<button role="menuitem" data-scroll="${esc(h.slice(7))}">${t}</button>`
    : `<a role="menuitem" href="${h}" class="${h === cur ? "on" : ""}" ${h === cur ? 'aria-current="page"' : ""}>${t}${extra ? `<small>${extra}</small>` : ""}</a>`).join("")}</div></details>`;
}
function crumbsHTML(sec, a, b) {
  const c = [], sep = `<span class="csep" aria-hidden="true">›</span>`;
  let next = null;
  const L = n => MNN[n] ? `«${esc(MNN[n].title)}»` : "";
  switch (sec) {
    case "kana": {
      const tab = a || "table", cur = tab === "table" ? `#/kana/table/${b || "h"}` : `#/kana/${tab}`;
      if (tab === "quiz" && Q.preset) next = ["#/today/" + Q.preset.day, `Вернуться к плану дня ${Q.preset.day}`];
      c.push(`<a href="#/kana/table/h">Кана</a>`, `<span class="ccur">${(TABS_KANA.find(t => t[0] === cur) || TABS_KANA[0])[1]}</span>`);
      if (tab === "table" && kanaSel && kanaInfo(kanaSel).script === (b || "h")) { const x = kanaInfo(kanaSel); c.push(`<span class="ccur"><span class="jp">${esc(x.k)}</span> · ${esc(x.ro)}</span>`); }
      if (tab === "table") next = ["#/kana/quiz", "Проверить себя в тренажёре"];
      if (tab === "quiz" && !next) next = ["#/cards", "Повторить кану в карточках"];
      break;
    }
    case "lessons": c.push(`<span class="ccur">Уроки</span>`); break;
    case "lesson": {
      const n = +a, tab = b || "words";
      if (!MNN[n]) { c.push(`<a href="#/lessons">Уроки</a>`); break; }
      c.push(`<a href="#/lessons">Уроки</a>`,
        crumbMenu(`Урок ${n} <span class="cmuted">${L(n)}</span>`, LESSONS.map(k => [`#/lesson/${k}/${tab}`, `${k}. ${esc(MNN[k].title)}`, `${MNN[k].words.length} слов`]), `#/lesson/${n}/${tab}`, "Выбрать урок"),
        `<span class="ccur">${(TABS_LESSON.find(t => t[0] === tab) || TABS_LESSON[0])[1]}</span>`);
      next = tab === "words" ? [`#/lesson/${n}/grammar`, "Грамматика урока"] : tab === "grammar" ? [`#/lesson/${n}/phrases`, "Фразы урока"] : [`#/builder/${n}`, "Собрать фразы в конструкторе"];
      break;
    }
    case "cards": {
      c.push(`<a href="#/cards">Карточки</a>`);
      const id = sess?.q?.[0], d = id && cardData(id);
      if (d) { const [p, n] = id.split(":"); c.push(p === "w" || p === "x" ? `<a href="#/lesson/${n}/words">${esc(d.src)} ${L(n)}</a>` : `<a href="#/kana/table/${p}">${esc(d.src)}</a>`); }
      break;
    }
    case "builder": {
      const n = +a || 0;
      c.push(`<a href="#/builder">Конструктор</a>`, crumbMenu(n ? `Урок ${n}` : "Все уроки", [["#/builder", "Все уроки"], ...LESSONS.map(k => [`#/builder/${k}`, `Урок ${k}. ${esc(MNN[k].title)}`])], n ? `#/builder/${n}` : "#/builder", "Набор фраз"));
      if (n) next = [`#/lesson/${n}/grammar`, `Грамматика урока ${n}`];
      break;
    }
    case "cheats": c.push(`<span class="ccur">Шпаргалки</span>`, crumbMenu("Перейти к листу", CHEAT_SECTIONS.map((t, i) => [`scroll:${i}`, t]), "", "Лист шпаргалки")); break;
    case "settings": c.push(`<span class="ccur">Настройки</span>`); break;
    case "notes": c.push(`<span class="ccur">Заметки</span>`); break;
    default: {
      const cur = dayNo(), d = +a || cur, P = PLAN[d - 1];
      c.push(`<a href="#/today">Сегодня</a>`, crumbMenu(`День ${d}`, PLAN.map(p => [`#/today/${p.d}`, `День ${p.d}${p.d === cur ? " (сегодня)" : ""}`, esc(p.title)]), `#/today/${d}`, "День плана"));
    }
  }
  if (origin && sec !== "today") c.unshift(`<a href="${origin.href}" class="corigin" data-hint="Вернуться к плану">← ${esc(origin.label)}</a>`);
  return `<nav class="crumbs noprint" id="crumbs" aria-label="Вы здесь">${c.join(sep)}<span class="cright">${next ? `<a class="cnext" href="${next[0]}">Дальше: ${esc(next[1])} →</a>` : ""}${noteBtnHTML()}</span></nav>`;
}
document.addEventListener("click", e => {
  $$("details.cmenu[open]").forEach(d => { if (!d.contains(e.target) || e.target.closest(".cmenu-list a,.cmenu-list button")) d.open = false; });
  const sc = e.target.closest("[data-scroll]");
  if (sc) { const h = $$(".cheat h2")[+sc.dataset.scroll]; if (h) h.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" }); }
});
document.addEventListener("keydown", e => { if (e.key === "Escape") $$("details.cmenu[open]").forEach(d => { d.open = false; d.querySelector("summary").focus(); }); });


/* ---------- Заметки ---------- */
// К чему относится заметка: определяется по открытой странице
function pageCtx(hash = location.hash) {
  const [sec = "today", a, b] = hash.replace(/^#\/?/, "").split("/");
  const lesson = n => MNN[n] ? { key: `lesson:${n}`, label: `Урок ${n} «${MNN[n].title}»`, href: `#/lesson/${n}/words` } : null;
  switch (sec) {
    case "lesson": return lesson(+a);
    case "builder": return +a ? lesson(+a) : { key: "builder", label: "Конструктор фраз", href: "#/builder" };
    case "kana": {
      if ((a || "table") === "table") return (b || "h") === "k" ? { key: "kana:k", label: "Катакана", href: "#/kana/table/k" } : { key: "kana:h", label: "Хирагана", href: "#/kana/table/h" };
      return a === "quiz" ? { key: "kana:quiz", label: "Тренажёр каны", href: "#/kana/quiz" } : { key: "kana:rules", label: "Правила каны", href: "#/kana/rules" };
    }
    case "cards": { const id = sess?.q?.[0]; if (id && /^[wx]:/.test(id)) return lesson(+id.split(":")[1]); return { key: "cards", label: "Карточки", href: "#/cards" }; }
    case "cheats": return { key: "cheats", label: "Шпаргалки", href: "#/cheats" };
    case "notes": case "settings": return null;
    default: { const d = +a || dayNo(); return { key: `day:${d}`, label: `День ${d}`, href: `#/today/${d}` }; }
  }
}
const noteDate = t => new Date(t).toLocaleDateString("ru-RU", { day: "numeric", month: "long" }) + ", " + new Date(t).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
function addNote(text, ctx) {
  text = text.trim(); if (!text) return false;
  const now = Date.now();
  S.notes.unshift({ id: now.toString(36) + Math.random().toString(36).slice(2, 6), text, ctx: ctx ? { key: ctx.key, label: ctx.label, href: ctx.href } : null, created: now, updated: now });
  save(); return true;
}
function noteHTML(n, opts = {}) {
  if (opts.editing === n.id) return `<li class="note editing" data-note="${n.id}"><textarea class="note-input" aria-label="Текст заметки" rows="4">${esc(n.text)}</textarea>
    <div class="note-acts"><button class="btn pri" data-note-save="${n.id}">Сохранить</button><button class="btn" data-note-cancel>Отмена</button></div></li>`;
  return `<li class="note" data-note="${n.id}"><div class="note-text">${esc(n.text)}</div>
    <div class="note-meta">${!opts.hideCtx && n.ctx ? `<a href="${n.ctx.href}">${esc(n.ctx.label)}</a>` : ""}<span>${noteDate(n.updated)}${n.updated !== n.created ? " · изменена" : ""}</span>
    <span class="note-acts"><button class="linkbtn" data-note-edit="${n.id}">Изменить</button><button class="linkbtn danger" data-note-del="${n.id}">Удалить</button></span></div></li>`;
}
let noteEditing = null, noteQuery = "";
function bindNoteList(root, rerender) {
  $$("[data-note-edit]", root).forEach(b => b.onclick = () => { noteEditing = b.dataset.noteEdit; rerender(); const t = $(`[data-note="${noteEditing}"] textarea`, root); if (t) { t.focus(); t.setSelectionRange(t.value.length, t.value.length); } });
  $$("[data-note-cancel]", root).forEach(b => b.onclick = () => { noteEditing = null; rerender(); });
  $$("[data-note-save]", root).forEach(b => b.onclick = () => {
    const n = S.notes.find(x => x.id === b.dataset.noteSave), v = $(`[data-note="${n.id}"] textarea`, root).value.trim();
    if (!v) return toast("Заметка пустая — чтобы убрать её, нажмите «Удалить»");
    if (v !== n.text) { n.text = v; n.updated = Date.now(); save(); }
    noteEditing = null; rerender(); toast("Заметка сохранена");
  });
  $$("[data-note-del]", root).forEach(b => b.onclick = () => {
    const i = S.notes.findIndex(x => x.id === b.dataset.noteDel); if (i < 0) return;
    const [gone] = S.notes.splice(i, 1); save(); rerender();
    undoToast("Заметка удалена", () => { S.notes.splice(i, 0, gone); save(); rerender(); });
  });
  $$(".note textarea", root).forEach(t => t.onkeydown = e => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); $(`[data-note-save]`, t.closest(".note")).click(); } if (e.key === "Escape") { e.stopPropagation(); noteEditing = null; rerender(); } });
}
function undoToast(msg, undo) {
  const t = document.createElement("div"); t.className = "toast"; t.setAttribute("role", "status");
  t.innerHTML = `${esc(msg)} <button class="linkbtn">Вернуть</button>`;
  t.querySelector("button").onclick = () => { undo(); t.remove(); };
  document.body.appendChild(t); setTimeout(() => t.remove(), 6000);
}

// Раздел «Заметки»
function viewNotes() {
  const q = noteQuery.trim().toLowerCase();
  const list = S.notes.filter(n => !q || n.text.toLowerCase().includes(q) || (n.ctx?.label || "").toLowerCase().includes(q));
  const groups = new Map();
  list.forEach(n => { const k = n.ctx?.key || "_"; if (!groups.has(k)) groups.set(k, { label: n.ctx?.label || "Без привязки", href: n.ctx?.href, items: [] }); groups.get(k).items.push(n); });
  return head("記", "Заметки", "") + `
  <div class="sheet note-new"><label for="noteNew" class="note-lbl">Новая заметка</label>
    <textarea id="noteNew" class="note-input" rows="3" placeholder="Что запомнить, что спросить, своя ассоциация…"></textarea>
    <div class="note-acts"><button class="btn pri" id="noteAdd">Сохранить</button><span class="muted" style="font-size:13px">Ctrl+Enter. Заметку к уроку или знаку удобнее писать прямо там — кнопкой «Заметка» вверху страницы.</span></div></div>
  ${S.notes.length ? `<div class="note-search"><input type="search" id="noteQ" value="${esc(noteQuery)}" placeholder="Поиск по заметкам" aria-label="Поиск по заметкам"><span class="muted">${list.length} из ${S.notes.length}</span></div>` : ""}
  <div id="noteList">${[...groups.values()].map(g => `<section class="note-group"><h2>${g.href ? `<a href="${g.href}">${esc(g.label)}</a>` : esc(g.label)}</h2><ul class="notes">${g.items.map(n => noteHTML(n, { hideCtx: true, editing: noteEditing })).join("")}</ul></section>`).join("")
    || (S.notes.length ? `<p class="muted">Ничего не нашлось.</p>` : "")}</div>`;
}
function afterNotes() {
  const rerender = () => { const y = scrollY; route(); scrollTo(0, y); };
  const add = () => { if (addNote($("#noteNew").value, null)) { noteQuery = ""; rerender(); toast("Заметка сохранена"); } else $("#noteNew").focus(); };
  $("#noteAdd").onclick = add;
  $("#noteNew").onkeydown = e => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); add(); } };
  const qi = $("#noteQ"); if (qi) qi.oninput = () => { noteQuery = qi.value; const pos = qi.selectionStart; route(); const n = $("#noteQ"); n.focus(); n.setSelectionRange(pos, pos); };
  bindNoteList($("#noteList"), rerender);
}

// Быстрая заметка: выезжающая панель с заметками к текущей странице
const drawer = document.createElement("aside"); drawer.className = "note-drawer noprint"; drawer.hidden = true; drawer.setAttribute("aria-label", "Заметки к странице");
document.body.appendChild(drawer);
let drawerCtx = null;
function renderDrawer() {
  const ctx = drawerCtx, mine = S.notes.filter(n => n.ctx?.key === ctx.key);
  drawer.innerHTML = `<div class="nd-head"><div><b>Заметки</b><span>${esc(ctx.label)}</span></div><button class="icon-btn" id="ndClose" aria-label="Закрыть">×</button></div>
    <textarea id="ndText" class="note-input" rows="4" placeholder="Заметка к странице «${esc(ctx.label)}»"></textarea>
    <div class="note-acts"><button class="btn pri" id="ndAdd">Сохранить</button><span class="muted" style="font-size:13px">Ctrl+Enter</span></div>
    ${mine.length ? `<ul class="notes">${mine.map(n => noteHTML(n, { hideCtx: true, editing: noteEditing })).join("")}</ul>` : ""}
    <a class="nd-all" href="#/notes">Все заметки (${S.notes.length}) →</a>`;
  $("#ndClose", drawer).onclick = closeDrawer;
  const add = () => { if (addNote($("#ndText", drawer).value, ctx)) { renderDrawer(); updateNoteBtn(); $("#ndText", drawer).focus(); toast("Заметка сохранена"); } };
  $("#ndAdd", drawer).onclick = add;
  $("#ndText", drawer).onkeydown = e => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); add(); } };
  bindNoteList(drawer, () => { renderDrawer(); updateNoteBtn(); });
  $(".nd-all", drawer).onclick = closeDrawer;
}
function openDrawer() { drawerCtx = pageCtx(); if (!drawerCtx) return; noteEditing = null; renderDrawer(); drawer.hidden = false; document.body.classList.add("nd-open"); $("#ndText", drawer).focus(); }
function closeDrawer() { if (drawer.hidden) return; drawer.hidden = true; document.body.classList.remove("nd-open"); noteEditing = null; const b = $("#noteBtn"); if (b) b.focus(); }
const noteBtnHTML = () => { const ctx = pageCtx(); if (!ctx) return ""; const n = S.notes.filter(x => x.ctx?.key === ctx.key).length;
  return `<button class="cnote" id="noteBtn" aria-label="Заметки к странице${n ? `: ${n}` : ""}"><svg class="ic" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 3h7l3 3v11H5z"/><path d="M8 9h5M8 12h5"/></svg> Заметка${n ? ` <b>${n}</b>` : ""}</button>`; };
function updateNoteBtn() { const b = $("#noteBtn"); if (b) b.outerHTML = noteBtnHTML(); const nb = $("#noteBtn"); if (nb) nb.onclick = openDrawer; }
document.addEventListener("keydown", e => { if (e.key === "Escape" && !drawer.hidden && !e.target.closest(".note.editing")) closeDrawer(); });

/* ---------- Роутер ---------- */
function bindCommon(root = document) { $$("[data-say]", root).forEach(b => b.addEventListener("click", e => { e.stopPropagation(); speak(b.dataset.say); })); }
function route() {
  const [sec = "today", a, b] = location.hash.replace(/^#\/?/, "").split("/");
  const main = $("#main"); tip.hidden = true;
  let html = "", after = () => {};
  switch (sec) {
    case "kana": html = viewKana(a || "table", b || "h", b); after = () => afterKana(a || "table"); break;
    case "lessons": html = viewLessons(); break;
    case "lesson": html = viewLesson(a, b || "words"); after = () => afterLesson(+a); break;
    case "cards": html = viewCards(); after = afterCards; break;
    case "builder": html = viewBuilder(a); after = afterBuilder; break;
    case "cheats": html = viewCheats(); break;
    case "settings": html = viewSettings(); after = afterSettings; break;
    case "notes": html = viewNotes(); after = afterNotes; break;
    default: html = viewToday(a); after = afterToday;
  }
  renderNav(sec === "lesson" ? "lessons" : sec);
  main.innerHTML = crumbsHTML(sec, a, b) + html; bindCommon(main); after();
  const nb = $("#noteBtn"); if (nb) nb.onclick = openDrawer;
  if (!drawer.hidden && pageCtx()?.key !== drawerCtx?.key) closeDrawer();
}
let lastHash = location.hash || "#/today";
window.addEventListener("hashchange", () => {
  const prevSec = lastHash.split("/")[1] || "today", sec = location.hash.split("/")[1] || "today";
  if (sec === "today") origin = null;
  else if (prevSec === "today") { const d = +lastHash.split("/")[2] || dayNo(); origin = { href: `#/today/${d}`, label: `День ${d}` }; }
  if (sec !== prevSec) scrollTo(0, 0);
  lastHash = location.hash; route();
});
document.getElementById("nav").addEventListener("click", () => { origin = null; });
document.addEventListener("keydown", e => {
  if (e.target.matches("input,textarea,select")) return;
  const sec = location.hash.split("/")[1];
  if (sec === "cards" && sess?.q.length) {
    if ((e.key === " " || e.key === "Enter") && !sess.shown) { e.preventDefault(); reveal(); }
    else if (sess.shown && "1234".includes(e.key) && e.key) grade([0, 3, 4, 5][+e.key - 1]);
    else if (e.key.toLowerCase() === "h" || e.key === "р") { sess.hint = true; route(); }
  }
  if (sec === "kana" && location.hash.includes("quiz")) {
    if ("1234".includes(e.key) && e.key && !Q.answered) { const b = $$("[data-opt]")[+e.key - 1]; b && answerQuiz(b.dataset.opt); }
    else if (e.key === "Enter" && Q.answered && !e.target.closest("button")) { e.preventDefault(); quizNext(); }
  }
});
route();
})();
