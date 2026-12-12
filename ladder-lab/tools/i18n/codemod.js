/* i18n codemod for PLC Start.
 *   node codemod.js extract <out.json> file...   → every visible English text, with context
 *   node codemod.js apply <dict.json> file...    → wrap the texts that have a translation in LL.t / LL.tf (in place)
 * Plain string literals → LL.t('...'). Template literals and '+' chains that start with a string → split into
 * "runs" (text and inline tags between block tags); each run with words becomes ${LL.tf('key', args...)}.
 * Keys use {0}, {1} for the values that are put in. Logic strings (keys, selectors, comparisons, cases,
 * program text, CSS, ids) are never touched. */
'use strict';
const fs = require('fs');
const acorn = require('acorn');
const walk = require('acorn-walk');

const [, , MODE, OUT, ...FILES] = process.argv;
const DICT = MODE === 'apply' ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : null;

const INLINE = new Set(['b', 'i', 'em', 'strong', 'code', 'a', 'small', 'span', 'kbd', 'sub', 'sup', 'br', 'u', 's', 'mark', 'abbr', 'q', 'time', 'var', 'wbr', 'tt']);
const ATTRS = new Set(['title', 'aria-label', 'placeholder', 'alt']);
const NOARG = new Set(['querySelector', 'querySelectorAll', 'closest', 'matches', 'getElementById', 'getElementsByClassName', 'getElementsByTagName', '$', '$$',
  'addEventListener', 'removeEventListener', 'dispatchEvent', 'getAttribute', 'hasAttribute', 'removeAttribute', 'toggleAttribute', 'createElement', 'createElementNS',
  'setProperty', 'getPropertyValue', 'removeProperty', 'getItem', 'setItem', 'removeItem', 'startsWith', 'endsWith', 'includes', 'indexOf', 'lastIndexOf', 'split', 'replace',
  'replaceAll', 'join', 'test', 'match', 'matchAll', 'search', 'padStart', 'padEnd', 'RegExp', 'require', 'fetch', 'parseProgram', 'compileST', 'makeMachine', 'norm', 'res',
  'read', 'bit', 'word', 'setBit', 'setWord', 'str', 'timerFor', 'add', 'remove', 'toggle', 'contains', 'has', 'get', 'set', 'delete', 'parse', 'parseInt', 'parseFloat',
  'getContext', 'toFixed', 'localeCompare', 'execCommand', 'postMessage', 'open', 'go', 'nav', 'isWordAddr', 'isBitAddr', 'isStrAddr', 'runTest', 'runChallenge', 'describeStep',
  'charCodeAt', 'codePointAt', 'normalize', 'scrollIntoView', 'ek', 'tkey', 'ckey', 'timer', 'counter', 'axis', 'dbKey', 'pick', 'setS7', 't', 'tf']);
const CMP = new Set(['===', '!==', '==', '!=', 'in', 'instanceof', '<', '>', '<=', '>=']);

// ── is this text (tags and {n} removed) something a person reads?
function isText(s) {
  const t = s.replace(/<[^>]*>/g, ' ').replace(/\{\d+\}/g, ' ').replace(/&[a-z]+;|&#\d+;/g, ' ').trim();
  if (!/[A-Za-z]{2,}/.test(t)) return false;
  if (/^(https?:|data:|mailto:|#|\.\/|\/)/.test(t)) return false;
  if (/\.(js|css|png|svg|json|woff2?|html|aab|apk|zip|md)$/.test(t)) return false;
  if (/var\(--|\d(px|rem|em|vh|vw)\b|rgba?\(|color-mix|@media|!important|\{[^}]*:[^}]*\}/.test(t)) return false;      // CSS
  if (/[{};]/.test(t) && /:/.test(t) && !/\s[a-z]+\s[a-z]+\s/.test(t)) return false;                // CSS / code
  if (/\bRUNG\b|^NAME |\bCOIL\(|\bNO\(|\bNC\(|:=|END_(IF|VAR|CASE|FOR|WHILE|PROGRAM)|^\s*(PROGRAM|VAR|FUNCTION_BLOCK)\b/.test(t)) return false; // program text
  if (/^[MmLlHhVvCcSsQqTtAaZz0-9 .,\-]+$/.test(t) && /\d/.test(t)) return false;                         // SVG path
  if (!/\s/.test(t)) {
    if (/^[A-Z][a-z]+[.!?:…]?$/.test(t)) return true;               // Run, Step, Done.
    if (/^[A-Z][a-z]+(-[a-z]+)+[.!?]?$/.test(t)) return true;        // Cross-ref, Re-run
    return false;                                                    // ids, classes, ADDRESSES, CAPS words
  }
  if (!/[a-z]/.test(t)) {                                            // ALL CAPS with spaces: a few are UI ("POWER OFF")
    return /^[A-Z ]+$/.test(t) && t.split(/\s+/).length <= 4 && /[A-Z]{3,}/.test(t) && /^(POWER|PLC|SCAN|NO |ALL )/.test(t);
  }
  if (/^[a-z0-9_\- .:#\[\]=>*+(),]+$/.test(t) && !/\s(a|an|the|is|of|to|and|or|in|on|for|it|this|not|no|with|by|at|from)\s/.test(' ' + t + ' ') && t.split(/\s+/).every((w) => /[-_.:#\[\]=]/.test(w) || /^[a-z]+$/.test(w)) && /^[a-z]+(-[a-z0-9]+)+(\s|$)|^(btn|chip|card|lt-|mw-|fx-|tm-|dy-|hw-|on|off|ok|bad|good|row|wrap|muted|small|ghost|primary|active|hot|kind|ld-only|st-only)\b/.test(t)) return false; // class lists
  return true;
}

// ── tokenize a flat string (placeholders \u0001n\u0002) into tags and text
const PH = (i) => '\u0001' + i + '\u0002';
function tokens(flat) {
  const out = []; const re = /<\/?([a-zA-Z][a-zA-Z0-9-]*)\b[^>]*?\/?>|<!--[\s\S]*?-->/g; let last = 0, m;
  while ((m = re.exec(flat))) {
    if (m.index > last) out.push({ t: 'text', s: flat.slice(last, m.index) });
    out.push({ t: 'tag', s: m[0], name: (m[1] || '').toLowerCase(), inline: m[1] ? INLINE.has(m[1].toLowerCase()) : false });
    last = re.lastIndex;
  }
  if (last < flat.length) out.push({ t: 'text', s: flat.slice(last) });
  return out;
}

const found = [];   // extract: { k, file, line, ctx }
let FILE = '', SRC = '';
const lineOf = (pos) => SRC.slice(0, pos).split('\n').length;
const ctxOf = (node) => { const a = SRC.lastIndexOf('\n', node.start - 1) + 1, e = SRC.indexOf('\n', node.end); return SRC.slice(a, e < 0 ? undefined : e).trim().slice(0, 300); };

// a key from a run (array of parts: {s} text or {e} expression index): leading/trailing placeholders and spaces stay outside
function runKey(parts) {
  let a = 0, b = parts.length;
  const blank = (p) => p.s != null && !p.s.trim();
  while (a < b && (parts[a].e != null || blank(parts[a]))) a++;
  while (b > a && (parts[b - 1].e != null || blank(parts[b - 1]))) b--;
  if (a >= b) return null;
  // whitespace at the edges of the inner part also stays outside
  const inner = parts.slice(a, b).map((p) => Object.assign({}, p));
  let lead = '', trail = '';
  if (inner[0].s != null) { const m = /^\s*/.exec(inner[0].s)[0]; lead = m; inner[0].s = inner[0].s.slice(m.length); }
  const L = inner[inner.length - 1]; if (L.s != null) { const m = /\s*$/.exec(L.s)[0]; trail = m; L.s = L.s.slice(0, L.s.length - m.length); }
  const exprs = []; let key = '';
  inner.forEach((p) => { if (p.e != null) { key += '{' + exprs.length + '}'; exprs.push(p.e); } else key += p.s; });
  return { a, b, key, exprs, lead, trail };
}

/* Turn a sequence of parts (text with tags, and expressions) into new template source.
 * exprSrc[i] = transformed source of expression i. Returns { src, keys } where src is template body (no backticks). */
const escTpl = (s) => s.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${');
const jsStr = (s) => "'" + s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n').replace(/\r/g, '\\r').split(String.fromCharCode(0x2028)).join('\\u2028') + "'";
function processParts(seq, exprSrc, node) {
  // flat string with placeholders
  let flat = ''; seq.forEach((p) => { flat += p.s != null ? p.s : PH(p.e); });
  const toks = tokens(flat);
  // attributes first: title="..." etc. inside tags (their values may hold placeholders)
  const out = []; let changed = false; const keys = [];
  const parts = (s) => { const r = []; const re = /\u0001(\d+)\u0002/g; let l = 0, m; while ((m = re.exec(s))) { if (m.index > l) r.push({ s: s.slice(l, m.index) }); r.push({ e: +m[1] }); l = re.lastIndex; } if (l < s.length) r.push({ s: s.slice(l) }); return r; };
  // a tag's text attributes alone (used when the run around it is not translated as a whole)
  const tagAttrs = (tagStr) => tagStr.replace(/\b(title|aria-label|placeholder|alt)=("([^"\u0003]*)"|'([^'\u0003]*)')/g, (m, a, q, v1, v2) => {
    const v = v1 != null ? v1 : v2, k = v.trim();
    if (!k || !isText(k)) return m;
    if (MODE === 'extract') { found.push({ k, file: FILE, line: lineOf(node.start), ctx: ctxOf(node) }); return m; }
    if (DICT[k] != null && DICT[k] !== k) { changed = true; return a + '=' + q[0] + '\u0005' + k + '\u0006' + q[0]; }
    return m;
  });
  const emitRun = (runParts) => {
    const orig = runParts.map((p) => Object.assign({}, p));
    const k = runKey(runParts);
    if (!k || !isText(k.key) || (MODE === 'apply' && !(DICT[k.key] != null && DICT[k.key] !== k.key))) {
      // not translated as a whole: keep it, but translate the attributes of its inline tags
      const hasTag = orig.some((p) => p.tag);
      if (hasTag) {
        const out = orig.map((p) => (p.s != null ? (p.tag ? escTpl(tagAttrs(p.s)) : escTpl(p.s)) : '${' + exprSrc[p.e] + '}')).join('');
        if (k && isText(k.key) && MODE === 'extract') { keys.push(k.key); found.push({ k: k.key, file: FILE, line: lineOf(node.start), ctx: ctxOf(node) }); }
        return out.replace(/\u0005([^\u0006]*)\u0006/g, (m, key) => '${LL.t(' + jsStr(key) + ')}');
      }
    }
    if (!k || !isText(k.key)) return runParts.map((p) => (p.s != null ? escTpl(p.s) : '${' + exprSrc[p.e] + '}')).join('');
    keys.push(k.key);
    if (MODE === 'extract') found.push({ k: k.key, file: FILE, line: lineOf(node.start), ctx: ctxOf(node) });
    if (MODE === 'apply' && DICT[k.key] != null && DICT[k.key] !== k.key) {
      changed = true;
      const before = runParts.slice(0, k.a).map((p) => (p.s != null ? escTpl(p.s) : '${' + exprSrc[p.e] + '}')).join('') + escTpl(k.lead);
      const after = escTpl(k.trail) + runParts.slice(k.b).map((p) => (p.s != null ? escTpl(p.s) : '${' + exprSrc[p.e] + '}')).join('');
      const call = k.exprs.length ? 'LL.tf(' + jsStr(k.key) + ', ' + k.exprs.map((i) => exprSrc[i]).join(', ') + ')' : 'LL.t(' + jsStr(k.key) + ')';
      return before + '${' + call + '}' + after;
    }
    return runParts.map((p) => (p.s != null ? escTpl(p.s) : '${' + exprSrc[p.e] + '}')).join('');
  };
  let run = [];
  const flush = () => { if (run.length) { out.push(emitRun(run)); run = []; } };
  toks.forEach((tk) => {
    if (tk.t === 'text') { run.push(...parts(tk.s)); return; }
    if (tk.inline) { run.push({ s: tk.s.replace(/\u0001(\d+)\u0002/g, (x, i) => '\u0003' + i + '\u0004'), tag: true }); return; }   // keep inline tags in the run
    flush();
    // a block tag: translate its text attributes
    let tagSrc = '';
    const re = /([a-zA-Z-]+)(=)("([^"]*)"|'([^']*)')/g; let l = 0, m; const s = tk.s;
    while ((m = re.exec(s))) {
      if (!ATTRS.has(m[1].toLowerCase())) continue;
      const v = m[4] != null ? m[4] : m[5], q = m[3][0];
      const vs = v.indexOf('\u0001') >= 0 || 1 ? parts(v) : [{ s: v }];
      tagSrc += partsSrc(parts(s.slice(l, m.index + m[1].length + 2)));
      tagSrc += emitRun(vs);
      tagSrc += q; l = m.index + m[0].length;
    }
    tagSrc += partsSrc(parts(s.slice(l)));
    out.push(tagSrc);
  });
  flush();
  function partsSrc(ps) { return ps.map((p) => (p.s != null ? escTpl(p.s) : '${' + exprSrc[p.e] + '}')).join(''); }
  // inline tags with placeholders were marked \u0003n\u0004: turn them back into expressions
  const src = out.join('').replace(/\u0003(\d+)\u0004/g, (x, i) => '${' + exprSrc[+i] + '}');
  return { src, changed, keys };
}
// inline tags inside a run may carry placeholders (marked \u0003n\u0004). Inside a key they become {n} too.
// (handled by runKey through the text: replace marks with real placeholders before keying)
const _runKey = runKey;
runKey = function (ps) {   // eslint-disable-line no-func-assign
  const exp = [];
  ps.forEach((p) => {
    if (p.s != null && /\u0003\d+\u0004/.test(p.s)) { const re = /\u0003(\d+)\u0004/g; let l = 0, m; while ((m = re.exec(p.s))) { if (m.index > l) exp.push({ s: p.s.slice(l, m.index) }); exp.push({ e: +m[1], inTag: true }); l = re.lastIndex; } if (l < p.s.length) exp.push({ s: p.s.slice(l) }); }
    else exp.push(p);
  });
  // merge adjacent text
  const m2 = []; exp.forEach((p) => { if (p.s != null && m2.length && m2[m2.length - 1].s != null) m2[m2.length - 1].s += p.s; else m2.push(Object.assign({}, p)); });
  ps.length = 0; m2.forEach((p) => ps.push(p));
  return _runKey(ps);
};

// ── logic positions where a string must never change
function logicPos(node, anc) {
  const p = anc[anc.length - 2], gp = anc[anc.length - 3];
  if (!p) return false;
  if (p.type === 'Property' && p.key === node) return true;
  if (p.type === 'MethodDefinition' || p.type === 'PropertyDefinition') return true;
  if (p.type === 'MemberExpression' && p.property === node) return true;
  if (p.type === 'BinaryExpression' && CMP.has(p.operator)) return true;
  if (p.type === 'SwitchCase' && p.test === node) return true;
  if (p.type === 'ImportDeclaration' || p.type === 'ExportNamedDeclaration') return true;
  if (p.type === 'ExpressionStatement' && node.value === 'use strict') return true;
  if ((p.type === 'CallExpression' || p.type === 'NewExpression') && p.arguments.includes(node)) {
    const c = p.callee, name = c.type === 'Identifier' ? c.name : c.type === 'MemberExpression' && !c.computed ? c.property.name : '';
    if (name === 'setAttribute') { const a0 = p.arguments[0]; return p.arguments[0] === node || !(a0 && a0.type === 'Literal' && ATTRS.has(String(a0.value))); }
    if (NOARG.has(name)) return true;
  }
  if (p.type === 'TaggedTemplateExpression') return true;
  if (p.type === 'ArrayExpression' && gp && gp.type === 'CallExpression' && gp.callee.type === 'MemberExpression' && !gp.callee.computed && gp.callee.property.name === 'includes') return true;   // ['a','b'].includes(x)
  // [['key', 'Label', ...]]: the first item of a small array of strings is often a key; leave lowercase ones (isText does)
  return false;
}

// flatten a left-nested '+' chain into leaves
function leaves(n) { if (n.type === 'BinaryExpression' && n.operator === '+') return leaves(n.left).concat([n.right]); return [n]; }
const isStr = (n) => (n.type === 'Literal' && typeof n.value === 'string') || n.type === 'TemplateLiteral';

function run(file) {
  FILE = file; SRC = fs.readFileSync(file, 'utf8');
  const ast = acorn.parse(SRC, { ecmaVersion: 'latest', sourceType: 'script', allowHashBang: true, allowReturnOutsideFunction: true });
  const edits = [];   // {s, e, text}
  const consumed = new Set();
  // transformed source of a node range: original with inner edits applied
  function srcOf(s, e) {
    const inner = edits.filter((x) => x.s >= s && x.e <= e).sort((a, b) => a.s - b.s);
    let out = '', pos = s;
    inner.forEach((x) => { out += SRC.slice(pos, x.s) + x.text; pos = x.e; });
    return out + SRC.slice(pos, e);
  }
  function setEdit(s, e, text) { for (let i = edits.length - 1; i >= 0; i--) if (edits[i].s >= s && edits[i].e <= e) edits.splice(i, 1); edits.push({ s, e, text }); }
  // a sequence (from a template or a chain) → replace the node range when something changed
  function doSeq(node, seq, exprNodes, wrapTpl) {
    const exprSrc = exprNodes.map((x) => (x.type === 'Literal' || x.type === 'TemplateLiteral' || x.type === 'Identifier' || x.type === 'MemberExpression' || x.type === 'CallExpression' || x.type === 'ConditionalExpression' || x.type === 'LogicalExpression' || x.type === 'BinaryExpression' || true ? srcOf(x.start, x.end) : ''));
    const r = processParts(seq, exprSrc, node);
    if (MODE === 'apply' && r.changed) setEdit(node.start, node.end, '`' + r.src + '`');
  }
  walk.fullAncestor(ast, () => {}, walk.base);   // warm-up (acorn-walk needs base)
  // post-order: visit children first
  (function visit(node, anc) {
    anc = anc.concat([node]);
    for (const key of Object.keys(node)) {
      const v = node[key];
      if (Array.isArray(v)) v.forEach((c) => { if (c && typeof c.type === 'string') visit(c, anc); });
      else if (v && typeof v.type === 'string' && key !== 'loc') visit(v, anc);
    }
    if (consumed.has(node)) return;
    const p = anc[anc.length - 2];
    // '+' chains: only at the top of the chain
    if (node.type === 'BinaryExpression' && node.operator === '+' && !(p && p.type === 'BinaryExpression' && p.operator === '+' && p.left === node)) {
      const L = leaves(node), k = L.findIndex(isStr);
      if (k < 0 || logicPos(node, anc)) return;
      // leaves before the first string are one expression
      const seq = [], exprs = [];
      if (k > 0) {
        // the part before the first string is one expression: take the '+' node that holds it (its range keeps the parentheses)
        const spine = []; let n = node; while (n.type === 'BinaryExpression' && n.operator === '+') { spine.unshift(n); n = n.left; }
        const holder = k === 1 ? L[0] : spine[k - 2];
        exprs.push({ start: holder.start, end: holder.end, type: 'X' }); seq.push({ e: 0 });
      }
      for (let i = k; i < L.length; i++) {
        const x = L[i];
        if (x.type === 'Literal' && typeof x.value === 'string') { seq.push({ s: x.value }); consumed.add(x); }
        else if (x.type === 'TemplateLiteral') {
          x.quasis.forEach((q, j) => { seq.push({ s: q.value.cooked }); if (j < x.expressions.length) { seq.push({ e: exprs.length }); exprs.push(x.expressions[j]); } });
          consumed.add(x);
        } else { seq.push({ e: exprs.length }); exprs.push(x); }
      }
      // a chain that starts after k>0: the part before must keep its parentheses
      const exprsSrcNodes = exprs.map((x, i) => (x.type === 'X' ? { start: x.start, end: x.end, type: 'X', paren: true } : x));
      const exprSrc = exprsSrcNodes.map((x) => (x.paren ? '(' + srcOf(x.start, x.end) + ')' : srcOf(x.start, x.end)));
      const r = processParts(seq, exprSrc, node);
      if (MODE === 'apply' && r.changed) setEdit(node.start, node.end, '`' + r.src + '`');
      return;
    }
    if (node.type === 'TemplateLiteral') {
      if (p && p.type === 'TaggedTemplateExpression') return;
      if (logicPos(node, anc)) return;
      const seq = [];
      node.quasis.forEach((q, j) => { seq.push({ s: q.value.cooked == null ? q.value.raw : q.value.cooked }); if (j < node.expressions.length) seq.push({ e: j }); });
      doSeq(node, seq, node.expressions);
      return;
    }
    if (node.type === 'Literal' && typeof node.value === 'string') {
      if (logicPos(node, anc)) return;
      const v = node.value;
      if (/<[a-zA-Z]/.test(v) && tokens(v).some((t) => t.t === 'tag' && !t.inline)) { doSeq(node, [{ s: v }], []); return; }
      const k = runKey([{ s: v }]);
      if (!k || !isText(k.key)) return;
      if (MODE === 'extract') { found.push({ k: k.key, file: FILE, line: lineOf(node.start), ctx: ctxOf(node) }); return; }
      if (DICT[k.key] != null && DICT[k.key] !== k.key) {
        const call = 'LL.t(' + jsStr(k.key) + ')';
        setEdit(node.start, node.end, k.lead || k.trail ? jsStr(k.lead) + ' + ' + call + ' + ' + jsStr(k.trail) : call);
      }
    }
  })(ast, []);
  if (MODE === 'apply' && edits.length) {
    const out = srcOf(0, SRC.length);
    try { acorn.parse(out, { ecmaVersion: 'latest', sourceType: 'script', allowReturnOutsideFunction: true }); }   // must still parse
    catch (e) { const ln = out.split('\n')[e.loc.line - 1] || ''; console.log('NOT WRITTEN ' + file + ': ' + e.message + '\n   ' + ln.slice(Math.max(0, e.loc.column - 160), e.loc.column + 120)); return; }
    fs.writeFileSync(file, out);
    console.log('wrapped', edits.length, 'in', file);
  }
}

FILES.forEach(run);
if (MODE === 'extract') {
  const by = {};
  found.forEach((f) => { (by[f.k] = by[f.k] || { k: f.k, n: 0, at: [] }); by[f.k].n++; if (by[f.k].at.length < 3) by[f.k].at.push(f.file.replace(/.*\/js\//, '') + ':' + f.line + '  ' + f.ctx); });
  const list = Object.values(by);
  fs.writeFileSync(OUT, JSON.stringify(list, null, 1));
  console.log(list.length, 'keys', list.reduce((a, x) => a + x.k.length, 0), 'chars');
}
