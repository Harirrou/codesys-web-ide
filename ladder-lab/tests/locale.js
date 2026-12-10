// node ladder-lab/tests/locale.js <fr|es|it|nl|hi> — the app in one language: every task still works, the translations fit their keys.
// (run by tests/run.js for every js/i18n-<lang>.js; exit code 1 on a failure)
const path = require('path');
const L = process.argv[2] || 'fr';
globalThis.localStorage = { _: { 'll-locale': L }, getItem(k) { return this._[k] || null; }, setItem(k, v) { this._[k] = String(v); } };
['i18n', 'i18n-' + L, 'engine', 'st', 'plants', 'plants-robot', 'plants-starters', 'plants-valves', 'plants-life', 'challenges', 'lessons', 'topics', 'i18n-apply', 'quiz-read', 'timing', 'hw-memwall']
  .forEach((f) => require(path.join(__dirname, '../js/' + f + '.js')));
const LL = globalThis.LL;
let fail = 0, pass = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; if (fail < 40) console.log('FAIL ' + L + ':', m); } };
const D = LL.i18nData();
ok(LL.locale === L && D && D.ui, 'the ' + L + ' data loads');
// every key: the French uses only the placeholders of the English, and keeps the inline tags
const ph = (s) => (s.match(/\{\d+\}/g) || []).sort().join();
Object.entries(D.ui).forEach(([k, v]) => {
  ok(typeof v === 'string' && v.length, 'empty translation for ' + k.slice(0, 60));
  ok(ph(v).split(',').every((x) => !x || ph(k).split(',').includes(x)), 'unknown placeholder in the translation of ' + k.slice(0, 60));
  ok(!/<\/?(div|p|li|ul|button|table|tr|td|section)\b/.test(v) || /<\/?(div|p|li|ul|button|table|tr|td|section)\b/.test(k), 'a block tag added in ' + k.slice(0, 60));
});
// the content is in the language (a few typical letters or words of it)
const MARK = { fr: /[éèàùçâêîôû]|\b(le|la|les|des|une|est|pour|avec)\b/i, es: /[áéíóúñ¿¡]|\b(el|los|las|una|es|para|con|del|que|pero|se)\b/i,
  it: /[àèéìòù]|\b(il|gli|una|per|con|del|della|che|un|ma|atteso)\b/i, nl: /\b(de|het|een|en|van|voor|met|is|je|op)\b/i, hi: /[\u0900-\u097F]/ }[L];
const fr = (s) => MARK.test(s);
ok(LL.LESSONS.filter((l) => fr(l.title + ' ' + l.summary)).length >= LL.LESSONS.length * 0.95, 'lessons in French: ' + LL.LESSONS.filter((l) => fr(l.title + ' ' + l.summary)).length + ' of ' + LL.LESSONS.length);
ok(LL.CHALLENGES.filter((c) => fr(c.brief)).length >= LL.CHALLENGES.length * 0.95, 'tasks in French: ' + LL.CHALLENGES.filter((c) => fr(c.brief)).length + ' of ' + LL.CHALLENGES.length);
ok(LL.QUIZ.concat(LL.QUIZ_IV, LL.QUIZ_NET).filter((q) => fr(q.q + ' ' + q.why)).length >= (LL.QUIZ.length + LL.QUIZ_IV.length + LL.QUIZ_NET.length) * 0.95, 'quiz in French');
ok(LL.GLOSSARY.every((g) => g.length === 3 || !fr(g[1])), 'glossary entries keep the English term');
LL.LESSONS.forEach((l) => ok(!/\[\[(hw|sim):/.test(l.body) || (l.body.match(/\[\[[^\]]+\]\]/g) || []).every((m) => { const k = m.slice(2, -2).split(':'); return k[0] === 'hw' || (l.sims && l.sims[k[1]]); }), 'lesson ' + l.id + ': every [[sim:…]] has its example'));
// every task works in French: the solution passes its tests (programs with French comments, French device names)
LL.CHALLENGES.forEach((ch) => {
  if (ch.kind === 'diagnose') return;
  let p;
  try { p = ch.lang === 'st' ? LL.compileST(ch.solution) : LL.parseProgram(ch.solution); } catch (e) { ok(false, ch.id + ' does not parse: ' + e.message); return; }
  const res = LL.runChallenge(p, ch);
  res.forEach((r) => ok(r.ok, ch.id + ' / ' + r.name + ': ' + r.msg));
});
// the generated texts of a failing test are French
const bad = LL.runChallenge(LL.parseProgram('RUNG\nNO(I0.0) COIL(Q0.7)'), LL.CH_BY_ID['first-light'])[1];
ok(bad && !bad.ok && fr(bad.msg), 'a failing test explains itself in the language: ' + (bad && bad.msg));
// the address drill makes French questions
let s = 3; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
for (let i = 0; i < 50; i++) { const q = LL.MemWall.quiz('s7', rnd); ok(q.c >= 0 && new Set(q.a).size === q.a.length, 'drill question: ' + q.q); }
console.log(`${L}: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
