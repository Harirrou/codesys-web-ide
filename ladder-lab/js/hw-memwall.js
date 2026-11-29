/* PLC Start lesson widget: the memory wall. The M area of a PLC as rows of lamps, one row for each byte.
 * Put two tags on the wall (a bit, a byte, a word, a double word), write values, tap lamps, and see what shares what.
 * Missions drill the rules. LL.MemWall is the pure model (tested in node); the drawing is below it.
 * Brands: s7 = Siemens (the number is the byte, high byte first); iec = CODESYS style (%MW4 is word number 4 = bytes
 * 8 and 9, low byte first on most controllers); ab = Rockwell (tags, no addresses, nothing overlaps). */
(function (G) {
  'use strict';
  const LL = (G.LL = G.LL || {});
  const ROWS = 12;
  const MW = {
    ROWS,
    // "M1.4", "%MX1.4", "MB2", "MW4", "MD4" → { kind, n, bit, first, len } (first = first byte, len = bytes); null when it is not an address
    parse(text, brand) {
      const m = /^%?M(?:(X)?(\d{1,3})\.([0-7])|([BWD])(\d{1,3}))$/i.exec(String(text || '').trim().replace(/\s+/g, ''));
      if (!m) return null;
      if (m[2] != null) return { kind: 'bit', n: +m[2], bit: +m[3], first: +m[2], len: 1 };
      const k = m[4].toUpperCase(), n = +m[5], len = k === 'B' ? 1 : k === 'W' ? 2 : 4;
      return { kind: k === 'B' ? 'byte' : k === 'W' ? 'word' : 'dword', n, first: brand === 'iec' ? n * len : n, len };
    },
    label(a, brand) { const p = brand === 'iec' ? '%M' : 'M'; return a.kind === 'bit' ? p + (brand === 'iec' ? 'X' : '') + a.n + '.' + a.bit : p + (a.kind === 'byte' ? 'B' : a.kind === 'word' ? 'W' : 'D') + a.n; },
    fits(a) { return !!a && a.first + a.len <= ROWS; },
    has(a, byte, bit) { return !!a && (a.kind === 'bit' ? a.first === byte && a.bit === bit : byte >= a.first && byte < a.first + a.len); },
    // the byte that holds the lowest 8 bits is the LAST one in Siemens and the FIRST one in the IEC / CODESYS style
    read(mem, a, brand) {
      if (a.kind === 'bit') return (mem[a.first] >> a.bit) & 1;
      let v = 0;
      for (let i = 0; i < a.len; i++) v = v * 256 + mem[brand === 'iec' ? a.first + a.len - 1 - i : a.first + i];
      return a.kind === 'byte' ? v : a.kind === 'word' ? (v << 16) >> 16 : v | 0;
    },
    write(mem, a, v, brand) {
      v = Math.trunc(+v) || 0;
      if (a.kind === 'bit') { if (v) mem[a.first] |= 1 << a.bit; else mem[a.first] &= ~(1 << a.bit); return; }
      for (let i = 0; i < a.len; i++) mem[brand === 'iec' ? a.first + i : a.first + a.len - 1 - i] = (v >>> (8 * i)) & 255;
    },
    range(a) { return a.kind === 'bit' ? [0, 1] : a.kind === 'byte' ? [0, 255] : a.kind === 'word' ? [-32768, 32767] : [-2147483648, 2147483647]; },
    // lamps (as [byte, bit]) that two tags share
    shared(a, b) { const out = []; if (!a || !b) return out; for (let y = 0; y < ROWS; y++) for (let x = 0; x < 8; x++) if (MW.has(a, y, x) && MW.has(b, y, x)) out.push([y, x]); return out; },
    // every address this one lamp belongs to
    names(byte, bit, brand) {
      const L = (a) => MW.label(a, brand), out = { bit: L({ kind: 'bit', n: byte, bit }), byte: L({ kind: 'byte', n: byte }), words: [], dwords: [] };
      if (brand === 'iec') { out.words.push([L({ kind: 'word', n: byte >> 1 }), bit + 8 * (byte & 1)]); out.dwords.push(L({ kind: 'dword', n: byte >> 2 })); return out; }
      if (byte > 0) out.words.push([L({ kind: 'word', n: byte - 1 }), bit]);          // as its low byte
      out.words.push([L({ kind: 'word', n: byte }), bit + 8]);                        // as its high byte
      for (let n = Math.max(0, byte - 3); n <= byte; n++) out.dwords.push(L({ kind: 'dword', n }));
      return out;
    },
    hex(mem, a) { let s = ''; for (let i = 0; i < a.len; i++) s += mem[a.first + i].toString(16).toUpperCase().padStart(2, '0'); return '16#' + s; },
  };
  const eq = (a, kind, n, bit) => !!a && a.kind === kind && a.n === n && (bit == null || a.bit === bit);
  const only = (mem, want) => { for (let i = 0; i < ROWS; i++) if (mem[i] !== (want[i] || 0)) return false; return true; };
  // missions (Siemens addresses): check(st) with st = { mem, A, B, hit: a write to one tag changed the other }
  MW.MISSIONS = [
    { t: 'Switch on M1.4. Only this lamp.', why: 'M1.4 is byte 1, bit 4. The number before the dot is the byte (the row). The number after the dot is the bit, counted from the right, from 0.', check: (s) => only(s.mem, { 1: 16 }) },
    { t: 'Put tag A on MB2 and make it 255.', why: 'A byte is 8 bits: MB2 is M2.0 to M2.7. All 8 on is 255, the biggest number a byte can hold.', check: (s) => eq(s.A, 'byte', 2) && s.mem[2] === 255 },
    { t: 'Put tag A on MW4 and write 1 into it. Look which lamp goes on.', why: 'It is M5.0, not M4.0. MW4 is byte 4 AND byte 5, and Siemens puts the high byte first. So the small numbers live in byte 5.', check: (s) => eq(s.A, 'word', 4) && s.mem[4] === 0 && s.mem[5] === 1 },
    { t: 'Tag A is on MW4. Make it exactly 256 by switching on one lamp.', why: '256 is bit 8 of the word. That is the first bit of the high byte: M4.0.', check: (s) => eq(s.A, 'word', 4) && s.mem[4] === 1 && s.mem[5] === 0 },
    { t: 'The crash test. Tag A on MW4, tag B on MW5. Write 3 into A. Then write 0 into B. Read A.', why: 'MW4 is bytes 4 and 5. MW5 is bytes 5 and 6. They share byte 5, so a write to one changes the other. This is the most common address bug on a Siemens PLC.', check: (s) => eq(s.A, 'word', 4) && eq(s.B, 'word', 5) && s.hit === 'B' },
    { t: 'Tag A stays on MW4. Put tag B on the next free word, as close as possible.', why: 'A word takes 2 bytes. So words go in steps of 2: MW4, MW6, MW8.', check: (s) => eq(s.A, 'word', 4) && eq(s.B, 'word', 6) },
    { t: 'Put tag A on MD0 (a double word). Put tag B on the next free word.', why: 'MD0 takes bytes 0, 1, 2 and 3. MW2 is inside it. The next free address is 4. Double words go in steps of 4.', check: (s) => eq(s.A, 'dword', 0) && eq(s.B, 'word', 4) },
    { t: 'Put tag A on MW6. Switch on M7.3 only. What number is in MW6 now?', why: 'M7.3 is bit 3 of the low byte. Bit 3 is worth 2 × 2 × 2 = 8.', check: (s) => eq(s.A, 'word', 6) && only(s.mem, { 7: 8 }) },
    { t: 'Put tag A on MW0 and write -1 into it.', why: '-1 as an INT is all 16 bits on. The top bit of a word (here M0.7) is the sign.', check: (s) => eq(s.A, 'word', 0) && s.mem[0] === 255 && s.mem[1] === 255 },
    { t: 'A flag inside a counter. Tag A on MW8 (the counter), tag B on M8.0 (a flag). Write 5 into A. Then switch the flag on. Read the counter.', why: 'M8.0 is bit 8 of MW8, so the counter jumps by 256: from 5 to 261. Keep flag bits out of the bytes of your words.', check: (s) => eq(s.A, 'word', 8) && eq(s.B, 'bit', 8, 0) && s.mem[8] === 1 && s.mem[9] === 5 },
  ];
  LL.MemWall = MW;
  if (typeof document === 'undefined') return;

  const STORE = 'll-hw-mem';
  const CSS = `
.hw-mem { --ca: #2563eb; --cb: #d97706; --cx: #dc2626; }
.mw-brand { display: inline-flex; flex-wrap: wrap; border: 1px solid var(--edge); border-radius: 9px; overflow: hidden; margin-bottom: 10px; }
.mw-brand button { border: 0; background: var(--surface); color: var(--ink-2); padding: 8px 14px; min-height: 42px; font: 600 14px var(--f-body, inherit); cursor: pointer; }
.mw-brand button.on { background: var(--ink); color: var(--surface); }
.mw-note { margin: 0 0 10px; font-size: 14px; line-height: 1.5; color: var(--ink-2); max-width: 70ch; }
.mw-cols { display: grid; grid-template-columns: minmax(0, 420px) minmax(0, 1fr); gap: 16px; align-items: start; }
@media (max-width: 820px) { .mw-cols { grid-template-columns: minmax(0, 1fr); } }
.mw-wall { border: 1px solid var(--line); border-radius: 10px; background: var(--surface-2); padding: 8px 10px 10px; }
.mw-r { display: grid; grid-template-columns: 46px repeat(8, minmax(0, 1fr)) 46px; gap: 3px; align-items: center; }
.mw-r + .mw-r { margin-top: 3px; }
.mw-h span { font: 600 11px/1.6 var(--f-mono, monospace); color: var(--muted); text-align: center; }
.mw-h span:first-child { text-align: left; }
.mw-by { font: 600 12px var(--f-mono, monospace); color: var(--ink-2); }
.mw-tg { font: 700 9px/1.1 var(--f-body, inherit); letter-spacing: .03em; text-transform: uppercase; padding-left: 4px; display: grid; }
.mw-tg i { font-style: normal; } .mw-tg .a { color: var(--ca); } .mw-tg .b { color: var(--cb); }
.mw-l { height: 30px; min-width: 0; padding: 0; border: 2px solid var(--line); border-radius: 6px; background: var(--surface); cursor: pointer; position: relative; }
.mw-l.on { background: #22c55e; border-color: #15803d; }
.mw-l.a { box-shadow: 0 0 0 2px var(--ca); border-color: var(--ca); }
.mw-l.b { box-shadow: 0 0 0 2px var(--cb); border-color: var(--cb); }
.mw-l.a.b { box-shadow: 0 0 0 2px var(--cx); border-color: var(--cx); background-image: repeating-linear-gradient(135deg, rgba(220, 38, 38, .5) 0 4px, transparent 4px 8px); }
.mw-l.pick::after { content: ""; position: absolute; inset: 7px; border-radius: 50%; background: var(--ink); opacity: .55; }
.mw-l:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }
.mw-who { margin: 8px 0 0; min-height: 40px; font-size: 13px; line-height: 1.45; color: var(--ink-2); }
.mw-who b { color: var(--ink); font-family: var(--f-mono, monospace); }
.mw-side { display: grid; gap: 10px; min-width: 0; }
.mw-tag { border: 1px solid var(--line); border-left: 5px solid var(--tgc); border-radius: 9px; background: var(--surface); padding: 10px 12px; display: grid; gap: 8px; }
.mw-tag h4 { margin: 0; font-size: 13px; text-transform: uppercase; letter-spacing: .04em; color: var(--tgc); }
.mw-line { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.mw-line input { width: 108px; min-height: 40px; padding: 6px 8px; border: 1.5px solid var(--edge); border-radius: 7px; background: var(--surface); color: var(--ink); font: 600 15px var(--f-mono, monospace); }
.mw-line input.err { border-color: var(--cx); }
.mw-line button { min-height: 40px; min-width: 40px; padding: 4px 9px; border: 1px solid var(--edge); border-radius: 7px; background: var(--surface-2); color: var(--ink); font: 600 13px var(--f-mono, monospace); cursor: pointer; }
.mw-line label { font-size: 12px; color: var(--muted); min-width: 52px; }
.mw-info { margin: 0; font-size: 13px; line-height: 1.45; color: var(--ink-2); }
.mw-info code { font-size: 12px; }
.mw-crash { margin: 0; padding: 9px 12px; border-radius: 9px; font-size: 14px; line-height: 1.45; background: #fef2f2; color: #7f1d1d; border-left: 5px solid var(--cx); }
.mw-crash.ok { background: color-mix(in srgb, #16a34a 9%, var(--surface)); color: var(--ink); border-left-color: #16a34a; }
.mw-mis { border: 1px solid var(--line); border-left: 5px solid #16a34a; border-radius: 9px; background: var(--surface); padding: 10px 12px; display: grid; gap: 8px; margin-bottom: 12px; }
.mw-mis h4 { margin: 0; font-size: 13px; text-transform: uppercase; letter-spacing: .04em; color: var(--muted); display: flex; justify-content: space-between; gap: 8px; }
.mw-mis p { margin: 0; font-size: 15px; line-height: 1.45; color: var(--ink); }
.mw-mis .why { padding: 8px 10px; border-radius: 7px; background: color-mix(in srgb, #16a34a 9%, var(--surface)); font-size: 14px; }
.mw-dots { display: flex; flex-wrap: wrap; gap: 5px; }
.mw-dots button { width: 30px; height: 30px; border: 1.5px solid var(--edge); border-radius: 50%; background: var(--surface); color: var(--ink-2); font: 600 12px var(--f-mono, monospace); cursor: pointer; padding: 0; }
.mw-dots button.done { background: #16a34a; border-color: #15803d; color: #fff; } .mw-dots button.cur { outline: 2px solid var(--ink); outline-offset: 1px; }
.mw-mis .btn-n { justify-self: start; min-height: 40px; padding: 6px 14px; border: 0; border-radius: 8px; background: var(--ink); color: var(--surface); font: 600 14px var(--f-body, inherit); cursor: pointer; }
.mw-ab { display: grid; gap: 10px; }
.mw-ab .mw-tagrow { border: 1px solid var(--line); border-radius: 9px; background: var(--surface); padding: 10px 12px; }
.mw-ab .mw-bits { display: grid; grid-template-columns: repeat(16, minmax(0, 1fr)); gap: 3px; margin-top: 6px; max-width: 520px; }
.mw-ab .mw-l { height: 24px; }
.mw-ab b { font-family: var(--f-mono, monospace); }
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) .mw-crash { background: #3b1212; color: #fecaca; } :root:not([data-theme="light"]) .hw-mem { --ca: #60a5fa; --cb: #fbbf24; } }
:root[data-theme="dark"] .mw-crash { background: #3b1212; color: #fecaca; } :root[data-theme="dark"] .hw-mem { --ca: #60a5fa; --cb: #fbbf24; }
`;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const NOTE = {
    s7: 'Siemens: the number in the address is the BYTE where it starts. MW4 = byte 4 and byte 5, high byte first. Addresses can overlap.',
    iec: 'CODESYS style (TwinCAT, Machine Expert and others): on most controllers the number counts in the size of the type. %MW4 is word number 4 = bytes 8 and 9. %MD1 is double word number 1 = bytes 4 to 7. The low byte comes first. Check the manual of your controller, and better: declare variables without an address.',
    ab: 'Rockwell (Studio 5000): there are no addresses. You make tags, and every tag gets its own memory. Nothing can overlap. A bit of a number is written Count.3.',
  };

  LL.HW = LL.HW || {};
  LL.HW.memwall = function (ph) {
    if (!document.getElementById('hw-mem-css')) { const s = document.createElement('style'); s.id = 'hw-mem-css'; s.textContent = CSS; document.head.appendChild(s); }
    let done = []; try { done = JSON.parse(localStorage.getItem(STORE) || '[]') || []; } catch (e) { done = []; }
    const st = { mem: new Uint8Array(ROWS), A: MW.parse('MW4', 's7'), B: null, hit: null, brand: 's7', txt: { A: 'MW4', B: '' }, msg: null, pick: null, cur: Math.min(MW.MISSIONS.length - 1, MW.MISSIONS.findIndex((m, i) => !done.includes(i)) < 0 ? 0 : MW.MISSIONS.findIndex((m, i) => !done.includes(i))) };
    const ab = { run: 0, count: 0, total: 0 };
    const box = document.createElement('div'); box.className = 'hw-box hw-mem';
    ph.replaceWith(box);
    const L = (a) => MW.label(a, st.brand);
    const about = (a) => {
      if (!a) return 'Type an address: a bit (M1.4), a byte (MB2), a word (MW4) or a double word (MD4).';
      if (!MW.fits(a)) return 'This wall has bytes 0 to ' + (ROWS - 1) + ' only. Take a smaller address.';
      const by = (n) => L({ kind: 'byte', n }), f = a.first;
      if (a.kind === 'bit') return '1 bit: bit ' + a.bit + ' of ' + by(f) + '.';
      if (a.kind === 'byte') return '8 bits: ' + L({ kind: 'bit', n: f, bit: 0 }) + ' to ' + L({ kind: 'bit', n: f, bit: 7 }) + '. Values 0 to 255.';
      if (a.kind === 'word') return '16 bits = 2 bytes: ' + by(f) + ' and ' + by(f + 1) + '. As an INT: -32768 to 32767.';
      return '32 bits = 4 bytes: ' + by(f) + ' to ' + by(f + 3) + '. As a DINT: about ± 2 000 000 000.';
    };
    function tagHtml(k) {
      const a = st[k], ok = a && MW.fits(a), v = ok ? MW.read(st.mem, a, st.brand) : '';
      return `<div class="mw-tag" style="--tgc:var(--c${k.toLowerCase()})"><h4>Tag ${k}</h4>
        <div class="mw-line"><label for="mw-a-${k}">Address</label><input id="mw-a-${k}" data-addr="${k}" value="${esc(st.txt[k])}" placeholder="${k === 'A' ? 'MW4' : 'none'}" autocomplete="off" autocapitalize="characters" spellcheck="false" class="${st.txt[k] && !ok ? 'err' : ''}">
          ${(k === 'A' ? ['M1.4', 'MB2', 'MW4', 'MD4'] : ['MW5', 'MW6', 'M4.0', '']).map((x) => `<button type="button" data-set="${k}" data-v="${x}">${x || 'none'}</button>`).join('')}</div>
        <p class="mw-info">${esc(about(a))}</p>
        ${ok ? `<div class="mw-line"><label for="mw-v-${k}">Value</label><input id="mw-v-${k}" data-val="${k}" value="${v}" inputmode="numeric" autocomplete="off"><button type="button" data-w="${k}" data-v="0">0</button>${a.kind === 'bit' ? `<button type="button" data-w="${k}" data-v="1">1</button>` : `<button type="button" data-w="${k}" data-d="1">+1</button><button type="button" data-w="${k}" data-d="-1">-1</button>`}</div>
        ${a.kind === 'bit' ? '' : `<p class="mw-info"><code>${MW.hex(st.mem, a)}</code>${st.brand === 'iec' && a.len > 1 ? ' (bytes in memory order, low byte first)' : ''}</p>`}` : ''}</div>`;
    }
    function wallHtml() {
      let h = `<div class="mw-r mw-h"><span>byte</span>${[7, 6, 5, 4, 3, 2, 1, 0].map((b) => `<span>${b}</span>`).join('')}<span></span></div>`;
      const okA = MW.fits(st.A) ? st.A : null, okB = MW.fits(st.B) ? st.B : null;
      const part = (a, y) => { if (!a || a.len < 2 || y < a.first || y >= a.first + a.len) return ''; const hi = st.brand === 'iec' ? a.first + a.len - 1 : a.first, lo = st.brand === 'iec' ? a.first : a.first + a.len - 1; return y === hi ? 'high' : y === lo ? 'low' : ''; };
      for (let y = 0; y < ROWS; y++) {
        h += `<div class="mw-r"><span class="mw-by">${L({ kind: 'byte', n: y })}</span>`;
        for (let x = 7; x >= 0; x--) { const on = (st.mem[y] >> x) & 1, a = MW.has(okA, y, x), b = MW.has(okB, y, x); h += `<button type="button" class="mw-l${on ? ' on' : ''}${a ? ' a' : ''}${b ? ' b' : ''}${st.pick && st.pick[0] === y && st.pick[1] === x ? ' pick' : ''}" data-y="${y}" data-x="${x}" aria-pressed="${on ? 'true' : 'false'}" aria-label="${L({ kind: 'bit', n: y, bit: x })}"></button>`; }
        const pa = part(okA, y), pb = part(okB, y);
        h += `<span class="mw-tg">${pa ? `<i class="a">A ${pa}</i>` : ''}${pb ? `<i class="b">B ${pb}</i>` : ''}</span></div>`;
      }
      return h;
    }
    function whoHtml() {
      if (!st.pick) return 'Tap a lamp: it changes, and you see every address it belongs to.';
      const n = MW.names(st.pick[0], st.pick[1], st.brand);
      return `This lamp is <b>${n.bit}</b>. It is also bit ${st.pick[1]} of <b>${n.byte}</b>, ${n.words.map((w) => `bit ${w[1]} of <b>${w[0]}</b>`).join(' and ')}, and a part of <b>${n.dwords.join('</b>, <b>')}</b>.`;
    }
    function crashHtml() {
      const sh = MW.shared(MW.fits(st.A) ? st.A : null, MW.fits(st.B) ? st.B : null);
      let h = '';
      if (st.A && st.B && MW.fits(st.A) && MW.fits(st.B)) h += sh.length ? `<p class="mw-crash"><b>${L(st.A)} and ${L(st.B)} overlap.</b> They share ${sh.length} ${sh.length === 1 ? 'lamp' : 'lamps'} (red). A write to one changes the other.</p>` : `<p class="mw-crash ok"><b>No overlap.</b> ${L(st.A)} and ${L(st.B)} do not share a lamp.</p>`;
      if (st.msg) h += `<p class="mw-crash">${st.msg}</p>`;
      return h;
    }
    function misHtml() {
      const M = MW.MISSIONS, m = M[st.cur], ok = done.includes(st.cur);
      return `<div class="mw-mis"><h4><span>Mission ${st.cur + 1} of ${M.length}</span><span>${done.length} done</span></h4>
        <div class="mw-dots">${M.map((x, i) => `<button type="button" data-m="${i}" class="${done.includes(i) ? 'done' : ''}${i === st.cur ? ' cur' : ''}" aria-label="Mission ${i + 1}">${done.includes(i) ? '✓' : i + 1}</button>`).join('')}</div>
        <p>${esc(m.t)}</p>${ok ? `<p class="why"><b>Done.</b> ${esc(m.why)}</p>${st.cur + 1 < M.length ? '<button type="button" class="btn-n" data-next>Next mission</button>' : ''}` : ''}</div>`;
    }
    function abHtml() {
      const row = (name, type, n, v, key) => `<div class="mw-tagrow"><b>${name}</b> : ${type} = ${v}<div class="mw-bits" style="grid-template-columns:repeat(${Math.min(16, n)},minmax(0,1fr))">${Array.from({ length: n }, (_, i) => n - 1 - i).map((bit) => `<button type="button" class="mw-l${(v >> bit) & 1 ? ' on' : ''}" data-ab="${key}" data-bit="${bit}" aria-label="${name}.${bit}"></button>`).join('')}</div></div>`;
      return `<div class="mw-ab">${row('Motor_Run', 'BOOL', 1, ab.run, 'run')}${row('Count', 'INT', 16, ab.count, 'count')}${row('Total', 'DINT', 32, ab.total, 'total')}<p class="mw-info">Three tags, three pieces of memory. Tap any lamp: only its own tag changes.</p></div>`;
    }
    function check() {
      if (st.brand !== 's7' || done.includes(st.cur)) return;
      if (MW.MISSIONS[st.cur].check(st)) { done.push(st.cur); try { localStorage.setItem(STORE, JSON.stringify(done)); } catch (e) { /* private mode */ } }
    }
    function draw(keepFocus) {
      check();
      const act = keepFocus && document.activeElement && box.contains(document.activeElement) ? document.activeElement : null, id = act && act.id, sel = act && act.selectionStart;
      box.innerHTML = `<div class="mw-brand" role="radiogroup" aria-label="Brand">${[['s7', 'Siemens S7'], ['iec', 'CODESYS style'], ['ab', 'Rockwell']].map(([k, t]) => `<button type="button" role="radio" aria-checked="${st.brand === k}" data-brand="${k}" class="${st.brand === k ? 'on' : ''}">${t}</button>`).join('')}</div>
        <p class="mw-note">${NOTE[st.brand]}</p>` + (st.brand === 'ab' ? abHtml() :
        `${st.brand === 's7' ? misHtml() : ''}<div class="mw-cols"><div><div class="mw-wall">${wallHtml()}</div><p class="mw-who">${whoHtml()}</p><div class="mw-line"><button type="button" data-clear>All lamps off</button></div></div>
          <div class="mw-side">${tagHtml('A')}${tagHtml('B')}${crashHtml()}</div></div>`);
      if (id) { const e = document.getElementById(id); if (e) { e.focus(); try { e.setSelectionRange(sel, sel); } catch (x) { /* number field */ } } }
    }
    const val = (k) => (st[k] && MW.fits(st[k]) ? MW.read(st.mem, st[k], st.brand) : null);
    // a change of the memory: note when it changed the OTHER tag (the crash)
    function change(by, fn) {
      const a0 = val('A'), b0 = val('B');
      fn();
      const a1 = val('A'), b1 = val('B'); st.msg = null;
      if (by === 'B' && a0 !== a1 && a0 != null) { st.hit = 'B'; st.msg = `You wrote to ${L(st.B)}. <b>${L(st.A)} changed from ${a0} to ${a1}</b>, and nobody wrote to it.`; }
      else if (by === 'A' && b0 !== b1 && b0 != null) { st.hit = 'A'; st.msg = `You wrote to ${L(st.A)}. <b>${L(st.B)} changed from ${b0} to ${b1}</b>, and nobody wrote to it.`; }
    }
    function setAddr(k, text) { st.txt[k] = text; st[k] = MW.parse(text, st.brand); st.hit = null; st.msg = null; }
    box.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      const d = b.dataset;
      if (d.brand) { st.brand = d.brand; st.mem.fill(0); st.pick = null; st.msg = null; st.hit = null; if (d.brand === 'iec') { setAddr('A', '%MW4'); setAddr('B', ''); } else { setAddr('A', 'MW4'); setAddr('B', ''); } }
      else if (d.ab) { const bit = 1 << +d.bit; if (d.ab === 'run') ab.run ^= 1; else if (d.ab === 'count') ab.count = ((ab.count ^ bit) << 16) >> 16; else ab.total = (ab.total ^ bit) | 0; }
      else if (d.y != null) { const y = +d.y, x = +d.x; st.pick = [y, x]; const inA = MW.has(st.A, y, x), inB = MW.has(st.B, y, x); change(inB && !inA ? 'B' : inA && !inB ? 'A' : 'lamp', () => { st.mem[y] ^= 1 << x; }); }
      else if (d.set) setAddr(d.set, d.v);
      else if (d.w) { const k = d.w, a = st[k]; if (a && MW.fits(a)) { const r = MW.range(a), cur = MW.read(st.mem, a, st.brand); let v = d.d ? cur + +d.d : +d.v; if (v > r[1]) v = r[0]; if (v < r[0]) v = r[1]; change(k, () => MW.write(st.mem, a, v, st.brand)); } }
      else if ('clear' in d) { st.mem.fill(0); st.msg = null; st.hit = null; st.pick = null; }
      else if (d.m != null) { st.cur = +d.m; }
      else if ('next' in d) { st.cur = Math.min(MW.MISSIONS.length - 1, st.cur + 1); st.mem.fill(0); st.msg = null; st.hit = null; st.pick = null; }
      draw();
    });
    box.addEventListener('change', (e) => {
      const t = e.target;
      if (t.dataset.addr) { setAddr(t.dataset.addr, t.value.trim().toUpperCase()); draw(); }
      else if (t.dataset.val) { const k = t.dataset.val, a = st[k]; if (a && MW.fits(a)) { const r = MW.range(a); let v = Math.trunc(+t.value); if (!isFinite(v)) v = 0; v = Math.max(r[0], Math.min(r[1], v)); change(k, () => MW.write(st.mem, a, v, st.brand)); draw(); } }
    });
    box.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); e.target.blur(); } });
    draw();
  };
})(typeof window !== 'undefined' ? window : globalThis);
