/* Checks a translation file against its English input.
 *   node check.js <lang> <chunk>        e.g. node check.js es ui-3   or   node check.js hi lessons-2
 * Reads i18n/en/<chunk>.json (English) and every i18n/<lang>/<chunk>.<lang>*.json (the translation, may be split in several files).
 * Prints ERRORS (must be fixed) and WARNINGS (look at them). Exit code 1 while there are errors. */
'use strict';
const fs = require('fs');
const P = require('path');
const L = process.argv[3] ? process.argv[2] : 'fr', chunk = process.argv[3] || process.argv[2];
if (!chunk) { console.log('usage: node check.js <lang> <chunk>'); process.exit(2); }
const W = P.join(__dirname, '../../i18n/' + L + '/'), EN = P.join(__dirname, '../../i18n/en/');
const en = JSON.parse(fs.readFileSync(EN + chunk + '.json', 'utf8'));
const parts = fs.existsSync(W) ? fs.readdirSync(W).filter((f) => f.startsWith(chunk + '.' + L + '.') && f.endsWith('.json')).sort() : [];
if (!parts.length) { console.log('ERROR: no translation file yet. Write i18n/' + L + '/' + chunk + '.' + L + '.json (or several: ' + chunk + '.' + L + '.a.json, ' + chunk + '.' + L + '.b.json …)'); process.exit(1); }
let fr = null;
for (const p of parts) {
  let o; try { o = JSON.parse(fs.readFileSync(W + p, 'utf8')); } catch (e) { console.log('ERROR: ' + p + ' is not valid JSON: ' + e.message); process.exit(1); }
  if (Array.isArray(o)) fr = (fr || []).concat(o); else fr = Object.assign(fr || {}, o);
}
const errs = [], warns = [];
const E = (w, m) => errs.push(w + ': ' + m), Wn = (w, m) => warns.push(w + ': ' + m);

// ── helpers
const tagSeq = (s) => (String(s).match(/<\/?[a-zA-Z][a-zA-Z0-9-]*\b[^>]*>/g) || []).map((t) => t.replace(/\s(title|aria-label|placeholder|alt)=("[^"]*"|'[^']*')/g, '').replace(/\s+/g, ' '));
const ph = (s) => (String(s).match(/\{\d+\}/g) || []).sort().join(',');
const marks = (s) => (String(s).match(/\[\[[^\]]+\]\]/g) || []).join(',');
const ADDR = /(?:%[IQM][XBWD]?\d+(?:\.\d+)*|\b(?:[IQM]\d+\.\d+|[IQM][BWD]\d+|AI?W\d+|AQW\d+|MD\d+|MW\d+|MR\d+|SM0\.\d|DB\d+\.DB[XBWD]\d+(?:\.\d)?|HC\d|AX\d))/g;
const addrs = (s) => (String(s).replace(/<[^>]*>/g, ' ').match(ADDR) || []).sort();
const outsideTags = (s) => String(s).replace(/<pre[\s\S]*?<\/pre>/g, ' ').replace(/<code[\s\S]*?<\/code>/g, ' ').replace(/<[^>]*>/g, ' ');
const ENW = /\b(the|and|with|when|this|that|is|are|you|your|press|button|which|what|then|there|will|must|only|after|before|until|while|because|into|from|have|has|does|not)\b/gi;
function textChecks(w, e, f, opts) {
  opts = opts || {};
  if (typeof f !== 'string') { E(w, 'missing or not a string'); return; }
  if (!f.trim() && String(e).trim()) { E(w, 'empty translation'); return; }
  if (marks(e) !== marks(f)) E(w, 'the [[…]] markers changed: ' + marks(e) + ' → ' + marks(f));
  if (ph(e) !== ph(f)) E(w, 'placeholders changed: ' + ph(e) + ' → ' + ph(f));
  const te = tagSeq(e), tf = tagSeq(f);
  if (te.join('') !== tf.join('')) {
    let i = 0; while (i < te.length && te[i] === tf[i]) i++;
    E(w, 'HTML tags differ (same tags, same order, same attributes are required). First difference at tag ' + (i + 1) + ': EN ' + (te[i] || '(none)') + ' / FR ' + (tf[i] || '(none)'));
  }
  const ae = addrs(e).join(' '), af = addrs(f).join(' ');
  if (ae !== af) Wn(w, 'addresses differ: EN [' + ae + '] FR [' + af + ']');
  const out = outsideTags(f);
  const QUOTES = { fr: '« »', es: '« » or “ ”', it: '« » or “ ”', nl: '‘ ’ or “ ”', hi: '“ ”' }[L] || '“ ”';
  if (/"/.test(out) && !/"/.test(outsideTags(e)) ) E(w, 'a " character in the translation (use ' + QUOTES + ' for quotes)');
  else if (/"/.test(out)) Wn(w, 'a " character in the translation: keep it only if the English has it in code');
  if (L === 'hi' && !opts.code && /[a-z]{3,}\s+[a-z]{2,}\s+[a-z]{2,}/i.test(outsideTags(e)) && !/[\u0900-\u097F]/.test(out)) Wn(w, 'no Hindi (Devanagari) in this text: is it translated? ' + out.trim().slice(0, 80));
  if (/—/.test(f)) E(w, 'em dash (—): use a colon, a comma or a new sentence');
  const n = (out.match(ENW) || []).length;
  if (n >= 3 && out.length > 25 && !opts.code) Wn(w, 'looks untranslated (' + n + ' English words): ' + out.trim().slice(0, 90));
}
const sameLen = (w, a, b, what) => { if (!Array.isArray(b)) { E(w, what + ' must be an array'); return false; } if (a.length !== b.length) { E(w, what + ': ' + a.length + ' items in English, ' + b.length + ' in French'); return false; } return true; };

// ── by kind of chunk
if (/^ui-/.test(chunk)) {
  if (Array.isArray(fr)) { console.log('ERROR: the French UI file must be ONE object { "English key": "French" or null }'); process.exit(1); }
  en.forEach((x) => {
    if (!(x.k in fr)) { E('key ' + JSON.stringify(x.k).slice(0, 70), 'missing'); return; }
    const f = fr[x.k];
    if (f === null) { if (/\s[a-z]+\s[a-z]+\s/.test(x.k) && !/[{};]|:=|\(\*|\/\//.test(x.k)) Wn('key ' + JSON.stringify(x.k).slice(0, 70), 'kept in English (null). Fine only if it is code, a name or not shown to people.'); return; }
    textChecks('key ' + JSON.stringify(x.k).slice(0, 70), x.k, f, { code: /:=|\(\*|\/\/|^[A-Z_]+\(/.test(x.k) });
    if (/^\s|\s$/.test(f)) E('key ' + JSON.stringify(x.k).slice(0, 50), 'no space at the start or the end of a translation');
  });
  Object.keys(fr).forEach((k) => { if (!en.some((x) => x.k === k)) E('key ' + JSON.stringify(k).slice(0, 70), 'not in the English file (a typo in the key?)'); });
} else if (/^(lessons|tasks|quiz)-/.test(chunk)) {
  const byId = {};
  (Array.isArray(fr) ? fr : Object.values(fr)).forEach((o) => { if (o && (o.id != null || o.bank)) byId[o.bank ? o.bank + ':' + o.i : o.id] = o; });
  en.forEach((e) => {
    const id = e.bank ? e.bank + ':' + e.i : e.id, f = byId[id], w = (e.bank ? 'question ' : chunk.startsWith('lessons') ? 'lesson ' : 'task ') + id;
    if (!f) { E(w, 'missing'); return; }
    ['title', 'summary', 'brief', 'proof', 'q', 'why'].forEach((k) => { if (e[k] != null) textChecks(w + ' ' + k, e[k], f[k]); });
    if (e.body != null) textChecks(w + ' body', e.body, f.body);
    ['takeaways', 'mistakes', 'hints', 'tests', 'a', 'never', 'forbid'].forEach((k) => { if (e[k]) { if (sameLen(w + ' ' + k, e[k], f[k], k)) e[k].forEach((x, i) => textChecks(w + ' ' + k + '[' + i + ']', x, f[k][i])); } });
    if (e.fix) { if (!f.fix) E(w, 'fix missing'); else Object.keys(e.fix).forEach((k) => textChecks(w + ' fix.' + k, e.fix[k], f.fix[k])); }
    if (e.day) { if (!f.day) E(w, 'day missing'); else Object.keys(e.day).forEach((k) => textChecks(w + ' day.' + k, e.day[k], f.day[k])); }
    if (e.options) { if (sameLen(w + ' options', e.options, f.options, 'options')) e.options.forEach((o, i) => { textChecks(w + ' option ' + i + ' t', o.t, f.options[i] && f.options[i].t); textChecks(w + ' option ' + i + ' why', o.why, f.options[i] && f.options[i].why); }); }
    if (e.tags) { if (!f.tags) E(w, 'tags missing'); else Object.keys(e.tags).forEach((a) => { if (typeof f.tags[a] !== 'string') E(w, 'tag ' + a + ' missing'); }); }
    if (e.charts) { if (sameLen(w + ' charts', e.charts, f.charts, 'charts')) e.charts.forEach((c, i) => { if (typeof f.charts[i].title !== 'string') E(w, 'chart title ' + i); Object.keys(c.names).forEach((a) => { if (typeof (f.charts[i].names || {})[a] !== 'string') E(w, 'chart ' + i + ' name ' + a + ' missing'); }); }); }
    if (e.sims) { if (!f.sims) E(w, 'sims missing'); else Object.entries(e.sims).forEach(([k, s]) => { const fs2 = f.sims[k]; if (!fs2) { E(w, 'sim ' + k + ' missing'); return; } if (s.note) textChecks(w + ' sim ' + k + ' note', s.note, fs2.note); ['inputs', 'outputs'].forEach((io) => s[io] && Object.keys(s[io]).forEach((a) => { if (typeof (fs2[io] || {})[a] !== 'string') E(w, 'sim ' + k + ' ' + io + ' ' + a + ' missing'); })); }); }
  });
} else if (chunk === 'glossary') {
  if (sameLen('glossary', en, fr, 'glossary')) en.forEach((e, i) => { const f = fr[i]; if (!Array.isArray(f) || f.length !== 2) { E('term ' + i + ' ' + e[0], 'must be [term, definition]'); return; } textChecks('term ' + i + ' ' + e[0], e[0], f[0], { code: true }); textChecks('definition of ' + e[0], e[1], f[1]); });
} else if (chunk === 'guide') {
  Object.keys(en).forEach((k) => { const f = fr[k]; if (!f) { E('machine ' + k, 'missing'); return; } if (sameLen('machine ' + k + ' how', en[k].how, f.how, 'how')) en[k].how.forEach((x, i) => textChecks('machine ' + k + ' how[' + i + ']', x, f.how[i])); });
} else if (chunk === 'programs') {
  ['ladder', 'st'].forEach((t) => en[t].forEach((k) => { const f = (fr[t] || {})[k]; if (typeof f !== 'string') E(t + ' ' + JSON.stringify(k).slice(0, 60), 'missing'); else { textChecks(t + ' ' + JSON.stringify(k).slice(0, 60), k, f, { code: true }); if (/\n/.test(f) !== /\n/.test(k)) E(t + ' ' + k.slice(0, 40), 'line breaks must stay as in English'); if (t === 'st' && /\*\)|\(\*/.test(f)) E('st ' + k.slice(0, 40), 'no (* or *) inside a comment'); } }));
} else if (chunk === 'misc') {
  const walk = (a, b, w) => {
    if (typeof a === 'string') { textChecks(w, a, b); return; }
    if (Array.isArray(a)) { if (sameLen(w, a, b, w)) a.forEach((x, i) => walk(x, b[i], w + '[' + i + ']')); return; }
    if (a && typeof a === 'object') { if (!b || typeof b !== 'object') { E(w, 'missing'); return; } Object.keys(a).forEach((k) => walk(a[k], b[k], w + '.' + k)); }
  };
  walk(en, fr, 'misc');
}
warns.slice(0, 60).forEach((x) => console.log('WARNING ' + x));
if (warns.length > 60) console.log('… ' + (warns.length - 60) + ' more warnings');
errs.slice(0, 80).forEach((x) => console.log('ERROR ' + x));
if (errs.length > 80) console.log('… ' + (errs.length - 80) + ' more errors');
console.log(errs.length ? errs.length + ' errors, ' + warns.length + ' warnings' : 'OK, ' + warns.length + ' warnings');
process.exit(errs.length ? 1 : 0);
