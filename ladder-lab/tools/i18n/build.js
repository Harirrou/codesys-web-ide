/* Builds js/i18n-<lang>.js from the translation sources.
 *   node tools/i18n/build.js            every language that has a folder in i18n/ (except en)
 *   node tools/i18n/build.js es         one language
 * English input: i18n/en/<chunk>.json. Translation: i18n/<lang>/<chunk>.<lang>.json (or .<lang>.a.json, .<lang>.b.json …).
 * Sources (English input next to its French output, as the translators made them):
 *   ui-*.json + ui-*.fr*.json     interface texts: [{k}] → { "English": "French" | null }
 *   lessons-*.json / tasks-*.json / quiz-*.json (+ .fr*.json)   content by id (quiz: by bank and index)
 *   glossary.json, misc.json, guide.json, programs.json (+ .fr*.json)
 * French typography is applied here: non-breaking space before : ; ! ? and inside « », typographic apostrophe.
 * Code (<code>, <pre>, texts with := (* //) is left alone. */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '../..'), EN = path.join(ROOT, 'i18n/en/');
const NAMES = { fr: 'French', es: 'Spanish', it: 'Italian', nl: 'Dutch', hi: 'Hindi' };
const langs = process.argv[2] ? [process.argv[2]] : fs.readdirSync(path.join(ROOT, 'i18n')).filter((d) => d !== 'en' && /^[a-z]{2}$/.test(d));
for (const L of langs) build(L);

function build(L) {
const SRC = path.join(ROOT, 'i18n/' + L + '/'), OUT = path.join(ROOT, 'js/i18n-' + L + '.js');
const files = fs.readdirSync(SRC), enFiles = fs.readdirSync(EN);
const read = (f) => JSON.parse(fs.readFileSync(EN + f, 'utf8'));
const readL = (f) => JSON.parse(fs.readFileSync(SRC + f, 'utf8'));
const frOf = (chunk) => {
  let o = null;
  files.filter((f) => f.startsWith(chunk + '.' + L + '.') && f.endsWith('.json')).sort().forEach((f) => { const x = readL(f); o = Array.isArray(x) ? (o || []).concat(x) : Object.assign(o || {}, x); });
  return o;
};
const chunks = (p) => enFiles.filter((f) => new RegExp('^' + p + '-\\d+\\.json$').test(f)).map((f) => f.replace(/\.json$/, '')).sort();
const typo = L === 'fr' ? typoFr : L === 'hi' ? (s) => s : typoApos;
const typoDeep = (o) => (typeof o === 'string' ? typo(o) : Array.isArray(o) ? o.map(typoDeep) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, k === 'id' || k === 'bank' || k === 'i' ? v : typoDeep(v)])) : o);

// ── typography. Italian, Spanish, Dutch: typographic apostrophe. French also: non-breaking spaces, outside tags and outside code
function typoApos(s) {
  if (typeof s !== 'string' || /:=|\(\*|\s\/\/\s/.test(s)) return s;
  return s.split(/(<pre[\s\S]*?<\/pre>|<code[\s\S]*?<\/code>|<kbd[\s\S]*?<\/kbd>|<[^>]*>)/).map((part, i) => (i % 2 ? part : part.replace(/([A-Za-zÀ-ÿ])'(?=[A-Za-zÀ-ÿ])/g, '$1’'))).join('');
}
const NB = ' ';
function typoFr(s) {
  if (typeof s !== 'string' || /:=|\(\*|\s\/\/\s/.test(s)) return s;
  return s.split(/(<pre[\s\S]*?<\/pre>|<code[\s\S]*?<\/code>|<kbd[\s\S]*?<\/kbd>|<[^>]*>)/).map((part, i) => {
    if (i % 2) return part;                                               // a tag or code: unchanged
    return part
      .replace(/ ([:;!?»])/g, NB + '$1')                                  // space before : ; ! ? »
      .replace(/« /g, '«' + NB)
      .replace(/([A-Za-zÀ-ÿ0-9)\]}»%])([;!?])(?=\s|$)/g, '$1' + NB + '$2')   // missing space before ; ! ?
      .replace(/([A-Za-zÀ-ÿ)\]»])(:)(?=\s|$)/g, '$1' + NB + '$2')          // and before : (not 16:30, not 0:)
      .replace(/([A-Za-zÀ-ÿ])'(?=[A-Za-zÀ-ÿ])/g, '$1’');               // l'API → l’API
  }).join('');
}
const D = { ui: {}, prog: { ladder: {}, st: {} }, lessons: {}, tasks: {}, quiz: {}, glossary: {}, misc: {}, guide: {} };
const report = [];
// ── interface texts
chunks('ui').concat(chunks('ui-plants')).forEach((c) => {
  const fr = frOf(c); if (!fr) { report.push('missing ' + c); return; }
  let n = 0;
  Object.entries(fr).forEach(([k, v]) => { if (typeof v === 'string' && v !== k) { D.ui[k] = typo(v); n++; } });
  report.push(c + ': ' + n);
});
// ── content
chunks('lessons').forEach((c) => { const fr = frOf(c); if (!fr) return report.push('missing ' + c); (Array.isArray(fr) ? fr : Object.values(fr)).forEach((o) => { if (o && o.id) D.lessons[o.id] = typoDeep(o); }); });
chunks('tasks').forEach((c) => { const fr = frOf(c); if (!fr) return report.push('missing ' + c); (Array.isArray(fr) ? fr : Object.values(fr)).forEach((o) => { if (o && o.id) D.tasks[o.id] = typoDeep(o); }); });
chunks('quiz').forEach((c) => {
  const en = read(c + '.json'), fr = frOf(c); if (!fr) return report.push('missing ' + c);
  const by = {}; (Array.isArray(fr) ? fr : Object.values(fr)).forEach((o) => { if (o) by[o.bank + ':' + o.i] = o; });
  en.forEach((e) => { const f = by[e.bank + ':' + e.i]; if (f) D.quiz[e.q] = typoDeep({ q: f.q, a: f.a, why: f.why }); });
});
if (enFiles.includes('glossary.json')) { const en = read('glossary.json'), fr = frOf('glossary'); if (fr) en.forEach((e, i) => { if (fr[i]) D.glossary[e[0]] = typoDeep(fr[i]); }); else report.push('missing glossary'); }
if (enFiles.includes('misc.json')) {
  const en = read('misc.json'), fr = frOf('misc');
  if (fr) {
    D.misc = typoDeep(fr);
    // names that the code keeps in English (quiz topics, kinds of commissioning jobs) are translated through the interface dictionary
    ['quizTopics', 'dayKinds'].forEach((k) => (en[k] || []).forEach((x, i) => { if (fr[k] && fr[k][i]) D.ui[x] = typo(fr[k][i]); }));
  } else report.push('missing misc');
}
if (enFiles.includes('guide.json')) { const fr = frOf('guide'); if (fr) D.guide = typoDeep(fr); else report.push('missing guide'); }
if (enFiles.includes('programs.json')) {
  const fr = frOf('programs');
  if (fr) ['ladder', 'st'].forEach((t) => Object.entries(fr[t] || {}).forEach(([k, v]) => { if (typeof v === 'string' && v !== k) D.prog[t][k] = (L === 'hi' ? v : v.replace(/([A-Za-zÀ-ÿ])'(?=[A-Za-zÀ-ÿ])/g, '$1’')); }));
  else report.push('missing programs');
}
// ── corrections made after the review (win over everything): i18n/fr/overrides.json { ui: {…}, prog: {…} }
if (files.includes('overrides.json')) {
  const o = readL('overrides.json');
  Object.entries(o.ui || {}).forEach(([k, v]) => { if (v == null) delete D.ui[k]; else D.ui[k] = typo(v); });
  ['ladder', 'st'].forEach((t) => Object.entries((o.prog || {})[t] || {}).forEach(([k, v]) => (D.prog[t][k] = v)));
}
// ── a link to another lesson or task shows that lesson's French title (the translators could only guess it)
{
  const enL = {}, enT = {};
  chunks('lessons').forEach((c) => read(c + '.json').forEach((l) => (enL[l.id] = l.title)));
  chunks('tasks').forEach((c) => read(c + '.json').forEach((t) => (enT[t.id] = t.title)));
  const enBody = {}; chunks('lessons').forEach((c) => read(c + '.json').forEach((l) => (enBody[l.id] = l)));
  const enTask = {}; chunks('tasks').forEach((c) => read(c + '.json').forEach((t) => (enTask[t.id] = t)));
  let fixed = 0;
  const fixLinks = (frHtml, enHtml) => {
    if (typeof frHtml !== 'string' || typeof enHtml !== 'string') return frHtml;
    const re = /<a ([^>]*?)href="#(lesson|ch)-([\w-]+)"([^>]*)>([\s\S]*?)<\/a>/g;
    const enLinks = [...enHtml.matchAll(re)];
    let i = 0;
    return frHtml.replace(re, (m, a1, kind, id, a2, txt) => {
      const e = enLinks[i++];
      const enTitle = kind === 'lesson' ? enL[id] : enT[id], frTitle = kind === 'lesson' ? D.lessons[id] && D.lessons[id].title : D.tasks[id] && D.tasks[id].title;
      if (!e || !enTitle || !frTitle || e[5].replace(/<[^>]*>/g, '').trim() !== enTitle) return m;
      if (txt.replace(/<[^>]*>/g, '').trim() === frTitle) return m;
      fixed++;
      return '<a ' + a1 + 'href="#' + kind + '-' + id + '"' + a2 + '>' + frTitle + '</a>';
    });
  };
  Object.values(D.lessons).forEach((l) => { if (enBody[l.id]) l.body = fixLinks(l.body, enBody[l.id].body); });
  Object.values(D.tasks).forEach((t) => { if (enTask[t.id]) { t.brief = fixLinks(t.brief, enTask[t.id].brief); (t.hints || []).forEach((h, i) => { t.hints[i] = fixLinks(h, (enTask[t.id].hints || [])[i]); }); } });
  report.push('links set to the French title: ' + fixed);
}
// ── write: one JSON string, parsed only when French is used
const json = JSON.stringify(D);
const lit = JSON.stringify(json).replace(/<\//g, '<\\/').replace(/<!--/g, '<\\!--');
fs.writeFileSync(OUT, '/* ' + NAMES[L] + ' translations of PLC Start. Made by tools/i18n/build.js from i18n/' + L + '/: do not edit by hand. */\n'
  + '(function (G) { const LL = (G.LL = G.LL || {}); LL.I18N_SRC = LL.I18N_SRC || {}; LL.I18N_SRC.' + L + ' = ' + lit + '; })(typeof window !== \'undefined\' ? window : globalThis);\n');
console.log(L + ': ' + report.join(' · '));
console.log('ui', Object.keys(D.ui).length, '· lessons', Object.keys(D.lessons).length, '· tasks', Object.keys(D.tasks).length, '· quiz', Object.keys(D.quiz).length, '· glossary', Object.keys(D.glossary).length, '· program comments', Object.keys(D.prog.ladder).length + Object.keys(D.prog.st).length, '·', (fs.statSync(OUT).size / 1024).toFixed(0) + ' KB');
// for the code change (tools/i18n/codemod.js apply): every key that has a translation
fs.writeFileSync(path.join(ROOT, 'i18n/' + L + '/.ui-dict.json'), JSON.stringify(D.ui));
}
