/* PLC Start: the memory wall. The memory of a PLC as rows of lamps: put tags on it, write values, see what shares what.
 * One model for every brand. The memory is the same everywhere (bits in bytes in words); only the way to write an
 * address changes:
 *   s7  Siemens              the number is the BYTE where it starts, high byte first:  M1.4  MB2  MW4  MD4
 *   iec CODESYS style        the number counts in the size of the type, low byte first: %MX1.4 %MB2 %MW4 %MD1
 *   mod Schneider Modicon    words are the unit, %MD = two words, %M bits have their own memory: %M5 %MW4 %MW4.3 %MD4
 *   om  Omron CP / CJ        words are the unit, a bit is always a bit of a word:        W4  W4.03  W4 DINT
 *   ab  tags                 Rockwell, Omron NJ / NX, symbolic programming: no addresses, nothing overlaps
 * LL.MemWall is the pure model (tested in node). The drawing, the missions and the page are below it. */
(function (G) {
  'use strict';
  const LL = (G.LL = G.LL || {});
  const BYTES = 16;
  const BR = {
    s7: { name: 'Siemens', sub: 'S7-1200 / 1500 / 300, TIA Portal', cols: 8, rows: 12, le: false, a: ['M1.4', 'MB2', 'MW4', 'MD4'], b: ['MW5', 'MW6', 'M4.0'], start: 'MW4' },
    iec: { name: 'CODESYS', sub: 'CODESYS, TwinCAT (Beckhoff), Wago, Schneider M241 / M251 / M262', cols: 8, rows: 12, le: true, a: ['%MX1.4', '%MB2', '%MW2', '%MD1'], b: ['%MD0', '%MW3', '%MX4.0'], start: '%MW2' },
    mod: { name: 'Schneider', sub: 'Modicon M221, M340, M580', cols: 16, rows: 8, le: true, a: ['%MW2.4', '%MW2', '%MD2', '%M5'], b: ['%MW3', '%MD3', '%MW4'], start: '%MW2' },
    om: { name: 'Omron', sub: 'CP and CJ series, CX-Programmer', cols: 16, rows: 8, le: true, a: ['W2.04', 'W2', 'W2 DINT'], b: ['W3', 'W4', 'W2.08'], start: 'W2' },
    ab: { name: 'Rockwell', sub: 'Studio 5000, and every PLC that is programmed with names: Omron NJ / NX, symbolic TIA, CODESYS variables' },
  };
  const WALL = ['s7', 'iec', 'mod', 'om'];
  const MW = { BYTES, BR, WALL };
  const clean = (t) => String(t || '').trim().replace(/\s+/g, ' ').toUpperCase();

  // text → tag { brand, kind: bit | byte | word | dword | mbit, n, first (byte), len (bytes), bit, w, wb }; null = not an address of this brand
  MW.parse = function (text, brand) {
    const t = clean(text); let m;
    const T = (kind, n, first, len, x) => Object.assign({ brand, kind, n, first, len }, x || {});
    if (brand === 's7') {
      if ((m = /^%?M(\d{1,3})\.([0-7])$/.exec(t))) return T('bit', +m[1], +m[1], 1, { bit: +m[2] });
      if ((m = /^%?M([BWD])(\d{1,3})$/.exec(t))) return T(m[1] === 'B' ? 'byte' : m[1] === 'W' ? 'word' : 'dword', +m[2], +m[2], m[1] === 'B' ? 1 : m[1] === 'W' ? 2 : 4);
    } else if (brand === 'iec') {
      if ((m = /^%?MX?(\d{1,3})\.([0-7])$/.exec(t))) return T('bit', +m[1], +m[1], 1, { bit: +m[2] });
      if ((m = /^%?M([BWD])(\d{1,3})$/.exec(t))) { const len = m[1] === 'B' ? 1 : m[1] === 'W' ? 2 : 4; return T(m[1] === 'B' ? 'byte' : m[1] === 'W' ? 'word' : 'dword', +m[2], +m[2] * len, len); }
    } else if (brand === 'mod') {
      if ((m = /^%?M(\d{1,3})$/.exec(t))) return T('mbit', +m[1], -1, 0);
      if ((m = /^%?MW(\d{1,3})(?:\.|:X)(\d{1,2})$/.exec(t)) && +m[2] < 16) return T('bit', +m[1], 2 * +m[1] + (+m[2] >> 3), 1, { bit: +m[2] & 7, w: +m[1], wb: +m[2] });
      if ((m = /^%?M([WD])(\d{1,3})$/.exec(t))) return T(m[1] === 'W' ? 'word' : 'dword', +m[2], 2 * +m[2], m[1] === 'W' ? 2 : 4);
    } else if (brand === 'om') {
      if ((m = /^W(\d{1,3})\.(\d{1,2})$/.exec(t)) && +m[2] < 16) return T('bit', +m[1], 2 * +m[1] + (+m[2] >> 3), 1, { bit: +m[2] & 7, w: +m[1], wb: +m[2] });
      if ((m = /^W(\d{1,3}) ?(DINT|L)$/.exec(t))) return T('dword', +m[1], 2 * +m[1], 4);
      if ((m = /^W(\d{1,3})$/.exec(t))) return T('word', +m[1], 2 * +m[1], 2);
    }
    return null;
  };
  MW.label = function (a) {
    const k = a.kind, n = a.n;
    if (a.brand === 's7') return k === 'bit' ? 'M' + n + '.' + a.bit : 'M' + (k === 'byte' ? 'B' : k === 'word' ? 'W' : 'D') + n;
    if (a.brand === 'iec') return k === 'bit' ? '%MX' + n + '.' + a.bit : '%M' + (k === 'byte' ? 'B' : k === 'word' ? 'W' : 'D') + n;
    if (a.brand === 'mod') return k === 'mbit' ? '%M' + n : k === 'bit' ? '%MW' + a.w + '.' + a.wb : '%M' + (k === 'word' ? 'W' : 'D') + n;
    return k === 'bit' ? 'W' + a.w + '.' + String(a.wb).padStart(2, '0') : 'W' + n + (k === 'dword' ? ' DINT' : '');
  };
  MW.size = (brand, big) => (big ? BYTES : BR[brand].rows * BR[brand].cols / 8);
  MW.fits = (a, big) => !!a && (a.kind === 'mbit' ? a.n < 16 : a.first + a.len <= MW.size(a.brand, big));
  MW.has = (a, byte, bit) => !!a && a.kind !== 'mbit' && (a.kind === 'bit' ? a.first === byte && a.bit === bit : byte >= a.first && byte < a.first + a.len);
  // the tag of one lamp, and of a word / double word by its word number (w counts 16-bit steps from 0)
  MW.bitAt = (brand, byte, bit) => (BR[brand].cols === 8 ? { brand, kind: 'bit', n: byte, first: byte, len: 1, bit } : { brand, kind: 'bit', n: byte >> 1, first: byte, len: 1, bit, w: byte >> 1, wb: bit + 8 * (byte & 1) });
  MW.make = function (brand, kind, w, b) {   // by meaning: bit b (0..15) of word w, word w, double word that starts at word w, byte number w
    if (kind === 'bit') { const byte = BR[brand].le ? 2 * w + (b >> 3) : 2 * w + (b < 8 ? 1 : 0); return MW.bitAt(brand, byte, b & 7); }
    if (kind === 'byte') return brand === 's7' || brand === 'iec' ? { brand, kind, n: w, first: w, len: 1 } : null;
    if (kind === 'word') return { brand, kind, n: brand === 's7' ? 2 * w : w, first: 2 * w, len: 2 };
    if (brand === 'iec') return w % 2 ? null : { brand, kind, n: w / 2, first: 2 * w, len: 4 };
    return { brand, kind: 'dword', n: brand === 's7' ? 2 * w : w, first: 2 * w, len: 4 };
  };
  // the same place in another brand, by meaning; null when that brand cannot write it
  MW.convert = function (a, to) {
    if (a.kind === 'mbit') return null;
    if (a.kind === 'bit') { const w = a.first >> 1, b = BR[a.brand].le ? a.bit + 8 * (a.first & 1) : (a.first & 1 ? a.bit : a.bit + 8); return MW.make(to, 'bit', w, b); }
    if (a.kind === 'byte') return MW.make(to, 'byte', a.first);
    return a.first % 2 ? null : MW.make(to, a.kind, a.first / 2);
  };
  MW.read = function (mem, a) {
    if (a.kind === 'mbit') return 0;
    if (a.kind === 'bit') return (mem[a.first] >> a.bit) & 1;
    let v = 0; const le = BR[a.brand].le;
    for (let i = 0; i < a.len; i++) v = v * 256 + mem[le ? a.first + a.len - 1 - i : a.first + i];
    return a.kind === 'byte' ? v : a.kind === 'word' ? (v << 16) >> 16 : v | 0;
  };
  MW.write = function (mem, a, v) {
    v = Math.trunc(+v) || 0;
    if (a.kind === 'mbit') return;
    if (a.kind === 'bit') { if (v) mem[a.first] |= 1 << a.bit; else mem[a.first] &= ~(1 << a.bit); return; }
    const le = BR[a.brand].le;
    for (let i = 0; i < a.len; i++) mem[le ? a.first + i : a.first + a.len - 1 - i] = (v >>> (8 * i)) & 255;
  };
  MW.range = (a) => (a.kind === 'bit' || a.kind === 'mbit' ? [0, 1] : a.kind === 'byte' ? [0, 255] : a.kind === 'word' ? [-32768, 32767] : [-2147483648, 2147483647]);
  MW.shared = function (a, b) {
    const out = []; if (!a || !b) return out;
    if (a.kind === 'mbit' || b.kind === 'mbit') return a.kind === b.kind && a.n === b.n ? [[-1, a.n]] : out;
    for (let y = Math.max(a.first, b.first); y < Math.min(a.first + a.len, b.first + b.len); y++) for (let x = 0; x < 8; x++) if (MW.has(a, y, x) && MW.has(b, y, x)) out.push([y, x]);
    return out;
  };
  // every address one lamp belongs to
  MW.names = function (byte, bit, brand) {
    const L = MW.label, w = byte >> 1, out = { bit: L(MW.bitAt(brand, byte, bit)), byte: null, words: [], dwords: [] };
    if (brand === 's7') {
      out.byte = 'MB' + byte;
      if (byte > 0) out.words.push(['MW' + (byte - 1), bit]);
      out.words.push(['MW' + byte, bit + 8]);
      for (let n = Math.max(0, byte - 3); n <= byte; n++) out.dwords.push('MD' + n);
    } else if (brand === 'iec') { out.byte = '%MB' + byte; out.words.push(['%MW' + w, bit + 8 * (byte & 1)]); out.dwords.push('%MD' + (byte >> 2)); }
    else { const wb = bit + 8 * (byte & 1), d = (n) => L({ brand, kind: 'dword', n }); out.words.push([L({ brand, kind: 'word', n: w }), wb]); if (w > 0) out.dwords.push(d(w - 1)); out.dwords.push(d(w)); }
    return out;
  };
  // the bytes of a tag in the order of the VALUE (high part first), as hex
  MW.hex = function (mem, a) { let s = ''; const le = BR[a.brand].le; for (let i = 0; i < a.len; i++) s += mem[le ? a.first + a.len - 1 - i : a.first + i].toString(16).toUpperCase().padStart(2, '0'); return '16#' + s; };
  // the same bytes read as other data types
  MW.views = function (mem, a) {
    if (a.kind === 'bit' || a.kind === 'mbit') return [];
    const s = MW.read(mem, a), u = a.kind === 'word' ? s & 0xffff : a.kind === 'dword' ? s >>> 0 : s, out = [];
    const ch = (c) => (c >= 32 && c < 127 ? String.fromCharCode(c) : '·');
    if (a.kind === 'byte') { out.push(['BYTE (hex)', MW.hex(mem, a)], ['USINT (0 to 255)', u], ['SINT (with sign)', (u << 24) >> 24], ['CHAR', "'" + ch(u) + "'"]); return out; }
    if (a.kind === 'word') {
      const d = [12, 8, 4, 0].map((k) => (u >> k) & 15);
      out.push(['WORD (hex)', MW.hex(mem, a)], ['UINT (0 to 65535)', u], ['INT (with sign)', s], ['BCD', d.every((x) => x < 10) ? d.join('') : 'not a BCD number'], ['2 characters', "'" + ch(u >> 8) + ch(u & 255) + "'"]);
      return out;
    }
    const f = new Float32Array(new Uint32Array([u]).buffer)[0];
    out.push(['DWORD (hex)', MW.hex(mem, a)], ['UDINT (no sign)', u], ['DINT (with sign)', s], ['REAL', isFinite(f) ? (Math.abs(f) >= 1e6 || (f !== 0 && Math.abs(f) < 1e-3) ? f.toExponential(3) : String(+f.toPrecision(6))) : String(f)], ['TIME (ms)', 'T#' + (s / 1000) + 's']);
    return out;
  };
  // "declare, do not address": where a compiler puts a list of variables (the rule of a Siemens standard data block)
  MW.TYPES = { BOOL: 0, BYTE: 1, INT: 2, WORD: 2, DINT: 4, REAL: 4 };
  MW.layout = function (vars) {
    let byte = 0, bit = 0; const out = [];
    vars.forEach((v) => {
      const len = MW.TYPES[v.type];
      if (len === 0) { out.push({ name: v.name, type: v.type, byte, bit, len: 0 }); if (++bit === 8) { bit = 0; byte++; } return; }
      if (bit) { bit = 0; byte++; }
      if (len > 1 && byte % 2) byte++;
      out.push({ name: v.name, type: v.type, byte, bit: 0, len }); byte += len;
    });
    if (bit) byte++;
    return { rows: out, size: byte + (byte % 2) };
  };
  MW.offset = (r) => r.byte + '.' + r.bit;
  MW.dbAddr = (r) => 'DB1.DB' + (r.len === 0 ? 'X' + r.byte + '.' + r.bit : (r.len === 1 ? 'B' : r.len === 2 ? 'W' : 'D') + r.byte);

  // ───────── missions: check(s) with s = { mem, A, B, hit: 'A' | 'B' = a write to that tag changed the other one, mbits }
  const is = (a, txt) => !!a && MW.label(a) === txt;
  const only = (mem, want) => { for (let i = 0; i < BYTES; i++) if (mem[i] !== (want[i] || 0)) return false; return true; };
  MW.MISSIONS = {
    s7: [
      { t: 'Switch on M1.4. Only this lamp.', why: 'M1.4 is byte 1, bit 4. The number before the dot is the byte (the row). The number after the dot is the bit, counted from the right, from 0.', check: (s) => only(s.mem, { 1: 16 }) },
      { t: 'Put tag A on MB2 and make it 255.', why: 'A byte is 8 bits: MB2 is M2.0 to M2.7. All 8 on is 255, the biggest number a byte can hold.', check: (s) => is(s.A, 'MB2') && s.mem[2] === 255 },
      { t: 'Put tag A on MW4 and write 1 into it. Look which lamp goes on.', why: 'It is M5.0, not M4.0. MW4 is byte 4 AND byte 5, and Siemens puts the high byte first. So the small numbers live in byte 5.', check: (s) => is(s.A, 'MW4') && s.mem[4] === 0 && s.mem[5] === 1 },
      { t: 'Tag A is on MW4. Make it exactly 256 by switching on one lamp.', why: '256 is bit 8 of the word. That is the first bit of the high byte: M4.0.', check: (s) => is(s.A, 'MW4') && s.mem[4] === 1 && s.mem[5] === 0 },
      { t: 'The crash test. Tag A on MW4, tag B on MW5. Write 3 into A. Then write 0 into B. Read A.', why: 'MW4 is bytes 4 and 5. MW5 is bytes 5 and 6. They share byte 5, so a write to one changes the other. This is the most common address bug on a Siemens PLC.', check: (s) => is(s.A, 'MW4') && is(s.B, 'MW5') && s.hit === 'B' },
      { t: 'Tag A stays on MW4. Put tag B on the next free word, as close as possible.', why: 'A word takes 2 bytes. So words go in steps of 2: MW4, MW6, MW8.', check: (s) => is(s.A, 'MW4') && is(s.B, 'MW6') },
      { t: 'Put tag A on MD0 (a double word). Put tag B on the next free word.', why: 'MD0 takes bytes 0, 1, 2 and 3. MW2 is inside it. The next free address is 4. Double words go in steps of 4.', check: (s) => is(s.A, 'MD0') && is(s.B, 'MW4') },
      { t: 'Put tag A on MW6. Switch on M7.3 only. What number is in MW6 now?', why: 'M7.3 is bit 3 of the low byte. Bit 3 is worth 2 × 2 × 2 = 8.', check: (s) => is(s.A, 'MW6') && only(s.mem, { 7: 8 }) },
      { t: 'Put tag A on MW0 and write -1 into it.', why: '-1 as an INT is all 16 bits on. The top bit of a word (here M0.7) is the sign.', check: (s) => is(s.A, 'MW0') && s.mem[0] === 255 && s.mem[1] === 255 },
      { t: 'A flag inside a counter. Tag A on MW8 (the counter), tag B on M8.0 (a flag). Write 5 into A. Then switch the flag on. Read the counter.', why: 'M8.0 is bit 8 of MW8, so the counter jumps by 256: from 5 to 261. Keep flag bits out of the bytes of your words.', check: (s) => is(s.A, 'MW8') && is(s.B, 'M8.0') && s.mem[8] === 1 && s.mem[9] === 5 },
    ],
    iec: [
      { t: 'Switch on %MX1.4. Only this lamp.', why: '%MX1.4 is byte 1, bit 4. X means "one bit". The bits count from the right, from 0.', check: (s) => only(s.mem, { 1: 16 }) },
      { t: 'Put tag A on %MW2 and write 1 into it. Look which row it is.', why: '%MW2 is word number 2. Words count 0, 1, 2, and each takes 2 bytes, so word 2 is bytes 4 and 5. The low byte comes first: the lamp is %MX4.0.', check: (s) => is(s.A, '%MW2') && s.mem[4] === 1 && s.mem[5] === 0 },
      { t: 'Put tag A on %MD1. Which words does it cover? Put tag B on the first word inside it.', why: '%MD1 is double word number 1 = bytes 4 to 7. Those are the words %MW2 and %MW3. The rule: %MDn = %MW(2n) and %MW(2n+1).', check: (s) => is(s.A, '%MD1') && is(s.B, '%MW2') },
      { t: 'The crash test. Tag A on %MD0, tag B on %MW1. Write 5 into A. Then write 1 into B. Read A.', why: '%MW1 is the upper half of %MD0. One written into it adds 65536. The numbers %MD0 and %MW1 look far apart, and they are the same memory.', check: (s) => is(s.A, '%MD0') && is(s.B, '%MW1') && s.hit === 'B' },
      { t: 'Tag A on %MD1. Put tag B on the next free word after it.', why: '%MD1 ends at byte 7. The next free byte is 8, and that is word number 4: %MW4.', check: (s) => is(s.A, '%MD1') && is(s.B, '%MW4') },
      { t: 'A flag inside a counter. Tag A on %MW4, tag B on %MX8.0. Write 4 into A. Then switch the flag on. Read A.', why: '%MX8.0 is bit 0 of byte 8, the low byte of %MW4. The counter goes from 4 to 5. This is why you declare variables and let the software place them.', check: (s) => is(s.A, '%MW4') && is(s.B, '%MX8.0') && s.mem[8] === 5 && s.mem[9] === 0 },
    ],
    mod: [
      { t: 'Put tag A on %MW2 and write 1 into it. Look which lamp goes on.', why: 'It is %MW2.0: bit 0 of word 2. In a Modicon PLC the word is the unit. A bit of a word is written %MW2.0 (in the M221 also %MW2:X0).', check: (s) => is(s.A, '%MW2') && s.mem[4] === 1 && s.mem[5] === 0 },
      { t: 'Tag A on %MW2. Switch on the lamp %MW2.4 only. What number is in %MW2?', why: 'Bit 4 is worth 2 × 2 × 2 × 2 = 16. The bits count from 0, from the right end of the word.', check: (s) => is(s.A, '%MW2') && only(s.mem, { 4: 16 }) },
      { t: 'Put tag A on %MD2 (a double word). Which words does it take? Put tag B on the second one.', why: '%MD2 is %MW2 and %MW3. The number of a double word is the number of its FIRST word. The first word holds the low part.', check: (s) => is(s.A, '%MD2') && is(s.B, '%MW3') },
      { t: 'The crash test. Tag A on %MD2, tag B on %MD3. Write 7 into A. Then write 1 into B. Read A.', why: '%MD2 = %MW2 + %MW3. %MD3 = %MW3 + %MW4. They share %MW3. Double words must be 2 apart: %MD0, %MD2, %MD4. This is the classic Schneider trap.', check: (s) => is(s.A, '%MD2') && is(s.B, '%MD3') && s.hit === 'B' },
      { t: 'Tag A on %MD2. Put tag B on the next free word after it.', why: '%MD2 takes %MW2 and %MW3. The next free word is %MW4.', check: (s) => is(s.A, '%MD2') && is(s.B, '%MW4') },
      { t: 'Put tag A on %M5 (a memory bit) and switch it on. Look at the words.', why: 'Nothing on the wall changed. In a Modicon PLC the %M bits have their own memory. %M5 is not a part of any %MW. A flag there can never damage a number.', check: (s) => is(s.A, '%M5') && s.mbits[5] === 1 && only(s.mem, {}) },
    ],
    om: [
      { t: 'Switch on W1.04. Only this lamp.', why: 'W1.04 is word 1, bit 04. In an Omron PLC every bit is a bit of a word, and the bits go from 00 to 15.', check: (s) => only(s.mem, { 2: 16 }) },
      { t: 'Put tag A on W2 and write 1 into it. Look which lamp goes on.', why: 'It is W2.00, the bit at the right end. Bit 00 is worth 1, bit 01 is worth 2, bit 15 is the sign.', check: (s) => is(s.A, 'W2') && s.mem[4] === 1 && s.mem[5] === 0 },
      { t: 'A flag inside a counter. Tag A on W4 (the counter), tag B on W4.08 (a flag). Write 5 into A. Then switch the flag on. Read A.', why: 'W4.08 is bit 8 of the word W4: the counter jumps by 256, from 5 to 261. A word that holds a number must not give away bits as flags. Use other words for the flags.', check: (s) => is(s.A, 'W4') && is(s.B, 'W4.08') && s.mem[9] === 1 && s.mem[8] === 5 },
      { t: 'Put tag A on W2 DINT (a 32-bit number that starts at W2). Which words does it take? Put tag B on the second one.', why: 'A 32-bit value takes two words: W2 (the low part) and W3. The address shows only the first one. The instruction or the data type decides that it is 32 bits (for example +L, or DINT).', check: (s) => is(s.A, 'W2 DINT') && is(s.B, 'W3') },
      { t: 'The crash test. Tag A on W2 DINT, tag B on W3. Write 7 into A. Then write 1 into B. Read A.', why: 'W3 is the upper half of the 32-bit number. Nothing in the address "W2" warns you. Keep a list: which words hold 32-bit values.', check: (s) => is(s.A, 'W2 DINT') && is(s.B, 'W3') && s.hit === 'B' },
      { t: 'Tag A on W2 DINT. Put tag B on the next free word.', why: 'W2 and W3 are taken. The next free word is W4. The same rule holds for the D, H and CIO areas.', check: (s) => is(s.A, 'W2 DINT') && is(s.B, 'W4') },
    ],
  };

  // ───────── address drill: one random question for a brand. rnd() gives 0 ≤ x < 1
  MW.quiz = function (brand, rnd) {
    rnd = rnd || Math.random;
    const ri = (lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1)), pick = (a) => a[Math.floor(rnd() * a.length)], L = MW.label;
    const W = (w) => MW.make(brand, 'word', w), D = (w) => MW.make(brand, 'dword', w), Bt = (w, b) => MW.make(brand, 'bit', w, b);
    const uses = (a) => (brand === 's7' || brand === 'iec' ? 'bytes ' + a.first + ' to ' + (a.first + a.len - 1) : L(W(a.first / 2)) + ' and ' + L(W(a.first / 2 + 1)));
    const done = (q, right, wrong, why, tag) => { const set = [...new Set(wrong.filter((x) => x !== right))].slice(0, 3), a = [right].concat(set); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return { q, a, c: a.indexOf(right), why, tag }; };
    const kind = ri(0, 5), w = ri(1, 12) * (brand === 'iec' ? 2 : 1), d = D(brand === 'iec' ? w : w), wd = W(w);
    if (kind === 0) {   // which memory does a double word use
      const f = d.first, by = brand === 's7' || brand === 'iec';
      return done('Which memory does ' + L(d) + ' use?', uses(d), by ? ['bytes ' + f + ' and ' + (f + 1), 'bytes ' + d.n + ' to ' + (d.n + 3) + ' ', 'bytes ' + (f + 1) + ' to ' + (f + 4), 'bytes ' + 2 * f + ' to ' + (2 * f + 3)].map((x) => x.trim()) : [L(W(w)) + ' only', L(W(w - 1)) + ' and ' + L(W(w)), L(W(2 * w)) + ' and ' + L(W(2 * w + 1))], 'A double word is 32 bits: 4 bytes, or 2 words. ' + L(d) + ' is ' + uses(d) + '.', 'Size');
    }
    if (kind === 1) {   // next free word after a double word
      const nx = W(w + 2);
      return done(L(d) + ' is in use (32 bits). Which is the next free word after it?', L(nx), [L(W(w + 1)), L(W(w + 3)), L(W(w + 4)), brand === 's7' ? 'MW' + (d.n + 1) : L(W(w))], L(d) + ' uses ' + uses(d) + '. The first free place after it is ' + L(nx) + '.', 'Next free');
    }
    if (kind === 2) {   // do two addresses overlap
      const cases = brand === 's7' ? [[W(w), { brand, kind: 'word', n: 2 * w + 1, first: 2 * w + 1, len: 2 }], [W(w), W(w + 1)], [D(w), W(w + 1)], [D(w), W(w + 2)], [W(w), Bt(w, 3)], [W(w), Bt(w + 1, 3)]]
        : brand === 'mod' ? [[D(w), D(w + 1)], [D(w), D(w + 2)], [D(w), W(w + 1)], [D(w), W(w + 2)], [W(w), Bt(w, 3)], [W(w), { brand, kind: 'mbit', n: w, first: -1, len: 0 }]]
        : [[D(w), W(w + 1)], [D(w), W(w + 2)], [W(w), Bt(w, 3)], [W(w), Bt(w + 1, 3)], [W(w), W(w + 1)], [D(w), Bt(w + 1, 9)]];
      const c = pick(cases), sh = MW.shared(c[0], c[1]).length, yes = sh > 0;
      return done('Do ' + L(c[0]) + ' and ' + L(c[1]) + ' use the same memory?', yes ? 'Yes, they overlap' : 'No, they are separate', [yes ? 'No, they are separate' : 'Yes, they overlap'], yes ? 'They share ' + sh + ' ' + (sh === 1 ? 'bit' : 'bits') + '. A write to one changes the other.' : (c[1].kind === 'mbit' ? 'In a Modicon PLC the %M bits have their own memory. They are not a part of the %MW words.' : 'They do not share a bit: ' + L(c[0]) + ' ends before ' + L(c[1]) + ' starts.'), 'Overlap');
    }
    if (kind === 3) {   // write a power of two: which bit goes on
      const b = pick([0, 1, 3, 8, 9, 15]), v = b === 15 ? -32768 : 1 << b, right = Bt(w, b);
      return done('You write ' + v + ' into ' + L(wd) + ' (all other bits are 0). Which bit is on?', L(right), [Bt(w, (b + 8) % 16), Bt(w, b === 0 ? 1 : b - 1), Bt(w + 1, b), Bt(w, (b + 1) % 16)].map(L), v + ' is bit ' + b + ' of the word' + (brand === 's7' ? '. Siemens puts the high byte first, so bits 0 to 7 are in the SECOND byte (' + (2 * w + 1) + ') and bits 8 to 15 in the first.' : '.') + ' That is ' + L(right) + '.', 'Value to bit');
    }
    if (kind === 4) {   // one bit on: what is the value
      const b = pick([0, 2, 4, 7, 8, 10]), right = String(1 << b), bt = Bt(w, b);
      return done('Only the bit ' + L(bt) + ' is on. What number is in ' + L(wd) + '?', right, [String(1 << ((b + 8) % 16)), String(b), String((1 << b) + 1), String(1 << ((b + 1) % 16))], L(bt) + ' is bit ' + b + ' of ' + L(wd) + '. Bit ' + b + ' is worth ' + right + '.', 'Bit to value');
    }
    // is a bit inside a word
    const inside = rnd() < 0.5, bt = Bt(inside ? w : w + pick([1, -1]), pick([0, 5, 8, 12]));
    return done('A counter is in ' + L(wd) + '. Somebody uses ' + L(bt) + ' as a flag. Is that a problem?', inside ? 'Yes: the flag is a bit of the counter' : 'No: the flag is in another word', [inside ? 'No: the flag is in another word' : 'Yes: the flag is a bit of the counter'], inside ? L(bt) + ' is bit ' + (BR[brand].le ? bt.bit + 8 * (bt.first & 1) : (bt.first & 1 ? bt.bit : bt.bit + 8)) + ' of ' + L(wd) + '. Switching it changes the number.' : L(bt) + ' belongs to ' + L(W(bt.first >> 1)) + ', not to ' + L(wd) + '.', 'Flag in a word');
  };

  // ───────── tag tables: give every signal an address with no overlap. Fixed rows are given by meaning (word w, bit b).
  MW.TABLES = [
    { id: 'tt-1', title: 'Four signals', text: 'A small machine needs two flags and two numbers. Give each one an address. No two may share memory.', rows: [{ name: 'Run', type: 'BOOL' }, { name: 'Fault', type: 'BOOL' }, { name: 'Count', type: 'INT' }, { name: 'Setpoint', type: 'INT' }] },
    { id: 'tt-2', title: 'A big total joins', text: 'The shift total needs 32 bits. Place all five. Watch how much room the total takes.', rows: [{ name: 'Run', type: 'BOOL' }, { name: 'Alarm', type: 'BOOL' }, { name: 'Batch_Count', type: 'INT' }, { name: 'Shift_Total', type: 'DINT' }, { name: 'Speed', type: 'INT' }] },
    { id: 'tt-3', title: 'Repair this table', text: 'Somebody made this table in a hurry. Three pairs overlap. Change as few addresses as you can until nothing is red.',
      rows: [{ name: 'Run', type: 'BOOL', pre: ['bit', 2, 8] }, { name: 'Count', type: 'INT', pre: ['word', 2] }, { name: 'Shift_Total', type: 'DINT', pre: ['dword', 4] }, { name: 'Batch', type: 'INT', pre: ['word', 5] }, { name: 'Alarm', type: 'BOOL', pre: ['bit', 4, 0] }, { name: 'Limit', type: 'INT', pre: ['word', 7] }] },
    { id: 'tt-4', title: 'Three new signals, an old table', text: 'The grey rows are in use on a running machine: you cannot move them. Find a free place for the three new signals.',
      rows: [{ name: 'Run', type: 'BOOL', fix: ['bit', 0, 0] }, { name: 'Fault', type: 'BOOL', fix: ['bit', 0, 1] }, { name: 'Count', type: 'INT', fix: ['word', 1] }, { name: 'Setpoint', type: 'INT', fix: ['word', 3] }, { name: 'Total', type: 'DINT', fix: ['dword', 4] }, { name: 'New_Flag', type: 'BOOL' }, { name: 'New_Count', type: 'INT' }, { name: 'New_Total', type: 'DINT' }] },
  ];
  const KIND = { BOOL: 'bit', INT: 'word', DINT: 'dword' };
  MW.given = (brand, row) => { const g = row.fix || row.pre; return g ? MW.label(MW.make(brand, g[0], g[1], g[2])) : ''; };
  // texts: one address text for each row → { rows: [{ tag, err, clash: [row numbers] }], ok }
  MW.checkTable = function (task, brand, texts) {
    const rows = task.rows.map((r, i) => {
      const txt = r.fix ? MW.given(brand, r) : texts[i], a = MW.parse(txt, brand); let err = '';
      if (!clean(txt)) err = 'No address yet.';
      else if (!a) err = 'This is not an address of this brand.';
      else if ((a.kind === 'mbit' ? 'bit' : a.kind) !== KIND[r.type]) err = 'A ' + r.type + ' needs ' + (r.type === 'BOOL' ? 'a bit' : r.type === 'INT' ? 'a word (16 bits)' : 'a double word (32 bits)') + '.';
      else if (!MW.fits(a, true)) err = 'Outside this memory: use the wall.';
      return { tag: err ? null : a, err, clash: [] };
    });
    rows.forEach((x, i) => rows.forEach((y, j) => { if (i < j && x.tag && y.tag && MW.shared(x.tag, y.tag).length) { x.clash.push(j); y.clash.push(i); } }));
    return { rows, ok: rows.every((x) => x.tag && !x.clash.length) };
  };
  LL.MemWall = MW;
  if (typeof document === 'undefined') return;

  // ───────── drawing ─────────
  const STORE = 'll-hw-mem';
  const store = () => { try { const o = JSON.parse(localStorage.getItem(STORE) || '{}'); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch (e) { return {}; } };
  const keep = (fn) => { const o = store(); fn(o); try { localStorage.setItem(STORE, JSON.stringify(o)); } catch (e) { /* private mode */ } };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const COL = ['#2563eb', '#d97706', '#0d9488', '#9333ea', '#db2777', '#65a30d', '#0891b2', '#ea580c'];
  const CSS = `
.hw-mem { --cx: #dc2626; }
.mw-brand { display: inline-flex; flex-wrap: wrap; border: 1px solid var(--edge); border-radius: 9px; overflow: hidden; margin-bottom: 8px; max-width: 100%; }
.mw-brand button { border: 0; background: var(--surface); color: var(--ink-2); padding: 8px 13px; min-height: 42px; font: 600 14px var(--f-body, inherit); cursor: pointer; }
.mw-brand button.on { background: var(--ink); color: var(--surface); }
.mw-note { margin: 0 0 10px; font-size: 14px; line-height: 1.5; color: var(--ink-2); max-width: 74ch; }
.mw-note b { color: var(--ink); }
.mw-cols { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); gap: 16px; align-items: start; }
@media (max-width: 860px) { .mw-cols { grid-template-columns: minmax(0, 1fr); } }
.mw-wall { border: 1px solid var(--line); border-radius: 10px; background: var(--surface-2); padding: 8px 10px 10px; }
.mw-r { display: grid; grid-template-columns: 50px repeat(8, minmax(0, 1fr)) 46px; gap: 3px; align-items: center; }
.mw-r.c16 { grid-template-columns: 50px repeat(16, minmax(0, 1fr)) 40px; gap: 2px; }
.mw-r + .mw-r { margin-top: 3px; }
.mw-h span { font: 600 11px/1.6 var(--f-mono, monospace); color: var(--muted); text-align: center; }
.mw-h span:first-child { text-align: left; }
.mw-by { font: 600 12px var(--f-mono, monospace); color: var(--ink-2); white-space: nowrap; }
.mw-tg { font: 700 9px/1.1 var(--f-body, inherit); letter-spacing: .03em; text-transform: uppercase; padding-left: 4px; display: grid; }
.mw-tg i { font-style: normal; }
.mw-l { height: 30px; min-width: 0; padding: 0; border: 2px solid var(--line); border-radius: 6px; background: var(--surface); cursor: pointer; position: relative; }
.mw-r.c16 .mw-l { border-radius: 4px; } .mw-r.c16 .mw-l.b8 { margin-left: 5px; }
.mw-l.on { background: #22c55e; border-color: #15803d; }
.mw-l.tg { box-shadow: 0 0 0 2px var(--lc); border-color: var(--lc); }
.mw-l.x { box-shadow: 0 0 0 2px var(--cx); border-color: var(--cx); background-image: repeating-linear-gradient(135deg, rgba(220, 38, 38, .5) 0 4px, transparent 4px 8px); }
.mw-l.pad { background-image: repeating-linear-gradient(135deg, var(--line) 0 3px, transparent 3px 7px); cursor: default; }
.mw-l.pick::after { content: ""; position: absolute; inset: 7px; border-radius: 50%; background: var(--ink); opacity: .55; }
.mw-l:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }
.mw-sep { margin: 8px 0 4px; font: 700 11px/1.3 var(--f-body, inherit); letter-spacing: .04em; text-transform: uppercase; color: var(--muted); }
@media (max-width: 600px) {
  .mw-r.c16 { grid-template-columns: repeat(8, minmax(0, 1fr)); gap: 3px; }
  .mw-r.c16 .mw-by, .mw-r.c16.mw-h span:first-child { grid-column: 1 / -1; }
  .mw-r.c16 .mw-tg, .mw-r.c16.mw-h span:last-child { display: none; }
  .mw-r.c16 .mw-l.b8 { margin-left: 0; }
  .mw-r.c16 + .mw-r.c16 { margin-top: 8px; }
  .mw-r.c16 .mw-l { height: 26px; }
}
.mw-who { margin: 8px 0 0; min-height: 40px; font-size: 13px; line-height: 1.45; color: var(--ink-2); }
.mw-who b { color: var(--ink); font-family: var(--f-mono, monospace); }
.mw-side { display: grid; gap: 10px; min-width: 0; }
.mw-tag { border: 1px solid var(--line); border-left: 5px solid var(--tgc); border-radius: 9px; background: var(--surface); padding: 10px 12px; display: grid; gap: 8px; }
.mw-tag h4 { margin: 0; font-size: 13px; text-transform: uppercase; letter-spacing: .04em; color: var(--tgc); }
.mw-line { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.mw-line input, .mw-line select { width: 116px; min-height: 40px; padding: 6px 8px; border: 1.5px solid var(--edge); border-radius: 7px; background: var(--surface); color: var(--ink); font: 600 15px var(--f-mono, monospace); }
.mw-line input.err { border-color: var(--cx); }
.mw-line button, .mw-btn { min-height: 40px; min-width: 40px; padding: 4px 9px; border: 1px solid var(--edge); border-radius: 7px; background: var(--surface-2); color: var(--ink); font: 600 13px var(--f-mono, monospace); cursor: pointer; }
.mw-line label { font-size: 12px; color: var(--muted); min-width: 52px; }
.mw-info { margin: 0; font-size: 13px; line-height: 1.45; color: var(--ink-2); }
.mw-info code, .mw-ros code { font-size: 12px; }
.mw-ros { margin: 0; font-size: 13px; line-height: 1.6; color: var(--ink-2); }
.mw-ros b { font-weight: 600; color: var(--muted); font-size: 11px; text-transform: uppercase; letter-spacing: .03em; }
.mw-views { font-size: 13px; } .mw-views summary { cursor: pointer; color: var(--ink); font-weight: 600; min-height: 32px; display: flex; align-items: center; }
.mw-views table { border-collapse: collapse; width: 100%; } .mw-views td { padding: 3px 6px 3px 0; border-top: 1px solid var(--line-2); } .mw-views td:last-child { font-family: var(--f-mono, monospace); text-align: right; color: var(--ink); }
.mw-crash { margin: 0; padding: 9px 12px; border-radius: 9px; font-size: 14px; line-height: 1.45; background: #fef2f2; color: #7f1d1d; border-left: 5px solid var(--cx); }
.mw-crash.ok { background: color-mix(in srgb, #16a34a 9%, var(--surface)); color: var(--ink); border-left-color: #16a34a; }
.mw-mis { border: 1px solid var(--line); border-left: 5px solid #16a34a; border-radius: 9px; background: var(--surface); padding: 10px 12px; display: grid; gap: 8px; margin-bottom: 12px; }
.mw-mis h4 { margin: 0; font-size: 13px; text-transform: uppercase; letter-spacing: .04em; color: var(--muted); display: flex; justify-content: space-between; gap: 8px; }
.mw-mis p { margin: 0; font-size: 15px; line-height: 1.45; color: var(--ink); }
.mw-mis .why { padding: 8px 10px; border-radius: 7px; background: color-mix(in srgb, #16a34a 9%, var(--surface)); font-size: 14px; }
.mw-dots { display: flex; flex-wrap: wrap; gap: 5px; }
.mw-dots button { width: 30px; height: 30px; border: 1.5px solid var(--edge); border-radius: 50%; background: var(--surface); color: var(--ink-2); font: 600 12px var(--f-mono, monospace); cursor: pointer; padding: 0; }
.mw-dots button.done { background: #16a34a; border-color: #15803d; color: #fff; } .mw-dots button.cur { outline: 2px solid var(--ink); outline-offset: 1px; }
.mw-go { justify-self: start; min-height: 40px; padding: 6px 14px; border: 0; border-radius: 8px; background: var(--ink); color: var(--surface); font: 600 14px var(--f-body, inherit); cursor: pointer; }
.mw-ab { display: grid; gap: 10px; }
.mw-ab .mw-tagrow { border: 1px solid var(--line); border-radius: 9px; background: var(--surface); padding: 10px 12px; }
.mw-ab .mw-bits { display: grid; gap: 3px; margin-top: 6px; max-width: 520px; }
.mw-ab .mw-l { height: 24px; } .mw-ab b { font-family: var(--f-mono, monospace); }
.mw-tbl { width: 100%; border-collapse: collapse; font-size: 14px; }
.mw-tbl th { text-align: left; font: 700 11px/1.3 var(--f-body, inherit); letter-spacing: .04em; text-transform: uppercase; color: var(--muted); padding: 4px 6px; }
.mw-tbl td { padding: 5px 6px; border-top: 1px solid var(--line-2); vertical-align: middle; }
.mw-tbl td.n { font-weight: 600; } .mw-tbl td.m { font-family: var(--f-mono, monospace); font-size: 13px; }
.mw-tbl i.sw { display: inline-block; width: 12px; height: 12px; border-radius: 3px; background: var(--lc); margin-right: 6px; vertical-align: -1px; }
.mw-tbl input { width: 112px; min-height: 38px; padding: 4px 8px; border: 1.5px solid var(--edge); border-radius: 7px; background: var(--surface); color: var(--ink); font: 600 14px var(--f-mono, monospace); }
.mw-tbl input.err { border-color: var(--cx); background: #fef2f2; color: #7f1d1d; } .mw-tbl input:disabled { background: var(--surface-3); color: var(--muted); border-style: dashed; }
.mw-tbl small { display: block; color: #b91c1c; font-size: 12px; line-height: 1.3; }
.mw-card { border: 1px solid var(--line); border-radius: 10px; background: var(--surface); padding: 12px 14px; min-width: 0; }
.mw-card h3 { margin: 0 0 6px; font-size: 16px; }
.mw-io { display: grid; grid-template-columns: repeat(8, minmax(0, 1fr)); gap: 5px; }
.mw-term { display: grid; justify-items: center; gap: 2px; padding: 5px 0 6px; border: 1.5px solid var(--edge); border-radius: 7px; background: var(--surface-2); color: var(--ink); font: 600 11px var(--f-mono, monospace); cursor: pointer; min-width: 0; }
.mw-term i { width: 12px; height: 12px; border-radius: 50%; background: var(--surface-3); border: 1px solid var(--edge); }
.mw-term.on { border-color: #15803d; } .mw-term.on i { background: #22c55e; border-color: #15803d; box-shadow: 0 0 6px #22c55e; }
.mw-term.sel { outline: 2px solid var(--ink); outline-offset: 1px; } .mw-term:disabled { cursor: default; }
.mw-tabs { display: flex; flex-wrap: wrap; gap: 6px; margin: 14px 0 16px; border-bottom: 2px solid var(--line); }
.mw-tabs a { color: var(--ink-2); padding: 10px 14px; min-height: 44px; display: inline-flex; align-items: center; font: 600 15px var(--f-body, inherit); text-decoration: none; border-bottom: 3px solid transparent; margin-bottom: -2px; }
.mw-tabs a.on { color: var(--ink); border-bottom-color: #0d9488; }
.mw-links { display: flex; flex-wrap: wrap; gap: 8px; margin: 18px 0 0; }
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) .mw-crash, :root:not([data-theme="light"]) .mw-tbl input.err { background: #3b1212; color: #fecaca; } }
:root[data-theme="dark"] .mw-crash, :root[data-theme="dark"] .mw-tbl input.err { background: #3b1212; color: #fecaca; }
`;
  function css() { if (!document.getElementById('hw-mem-css')) { const s = document.createElement('style'); s.id = 'hw-mem-css'; s.textContent = CSS; document.head.appendChild(s); } }
  const NOTE = {
    s7: '<b>Siemens.</b> The number in the address is the BYTE where it starts. MW4 = byte 4 and byte 5, high byte first. So MW4 and MW5 overlap, and M4.0 is a bit of MW4.',
    iec: '<b>CODESYS, TwinCAT, Wago, Schneider M241 / M251.</b> The number counts in the size of the type: %MW2 is word number 2 = bytes 4 and 5, %MD1 is double word number 1 = bytes 4 to 7. The low byte comes first. Words cannot overlap each other, but a %MD covers two %MW, and a %MX bit is inside a word. Some controllers count in bytes: check the manual.',
    mod: '<b>Schneider Modicon (M221, M340, M580).</b> The word is the unit: %MW2 is word 2. A double word is two words: %MD2 = %MW2 + %MW3, so %MD2 and %MD3 overlap. The %M bits have their own memory and never touch a word. A bit of a word is written %MW2.4.',
    om: '<b>Omron CP / CJ.</b> The word is the unit, and every bit is a bit of a word: W2.04 is bit 04 of word W2. A 32-bit number takes two words (W2 and W3), and the address shows only the first. The same rules hold for the D, H and CIO areas.',
    ab: '<b>Rockwell Studio 5000.</b> There are no addresses. You make tags, and every tag gets its own memory. Nothing can overlap. A bit of a number is written Count.3. The same idea: Omron NJ / NX (Sysmac Studio), variables in CODESYS, and "optimized" data blocks in TIA Portal.',
  };
  const brandBar = (cur, list) => `<div class="mw-brand" role="radiogroup" aria-label="Brand">${list.map((k) => `<button type="button" role="radio" aria-checked="${cur === k}" data-brand="${k}" class="${cur === k ? 'on' : ''}" title="${esc(BR[k].sub)}">${BR[k].name}</button>`).join('')}</div>`;
  const rowName = (brand, y) => (brand === 's7' ? 'MB' + y : brand === 'iec' ? '%MB' + y : brand === 'mod' ? '%MW' + y : 'W' + y);
  // the wall: o = { brand, mem, tags: [{ a, c, k }], pick, big, pad: Set of bytes, rowLabel(y) }
  function wallHtml(o) {
    const c16 = BR[o.brand].cols === 16, rows = MW.size(o.brand, o.big) / (c16 ? 2 : 1), tags = (o.tags || []).filter((t) => t.a && MW.fits(t.a, o.big));
    const bits = c16 ? [15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0] : [7, 6, 5, 4, 3, 2, 1, 0];
    let h = `<div class="mw-r mw-h${c16 ? ' c16' : ''}"><span>${c16 ? 'word' : 'byte'}</span>${bits.map((b) => `<span${c16 && b === 7 ? ' style="margin-left:5px"' : ''}>${b}</span>`).join('')}<span></span></div>`;
    for (let y = 0; y < rows; y++) {
      h += `<div class="mw-r${c16 ? ' c16' : ''}"><span class="mw-by">${esc(o.rowLabel ? o.rowLabel(y) : rowName(o.brand, y))}</span>`;
      bits.forEach((b) => {
        const byte = c16 ? 2 * y + (b >> 3) : y, bit = b & 7, on = (o.mem[byte] >> bit) & 1, own = tags.filter((t) => MW.has(t.a, byte, bit));
        const pad = o.pad && o.pad.has(byte) && !own.length;
        h += `<button type="button" class="mw-l${on ? ' on' : ''}${own.length ? ' tg' : ''}${own.length > 1 ? ' x' : ''}${pad ? ' pad' : ''}${c16 && b === 7 ? ' b8' : ''}${o.pick && o.pick[0] === byte && o.pick[1] === bit ? ' pick' : ''}"${own.length ? ` style="--lc:${own[0].c}"` : ''} data-y="${byte}" data-x="${bit}" aria-pressed="${on ? 'true' : 'false'}" aria-label="${esc(MW.label(MW.bitAt(o.brand, byte, bit)))}"></button>`;
      });
      const part = tags.filter((t) => t.k && t.a.len > 1).map((t) => {
        const a = t.a; let p = '';
        if (c16) { if (a.len === 4 && 2 * y >= a.first && 2 * y < a.first + 4) p = 2 * y === a.first ? 'low' : 'high'; }
        else if (y >= a.first && y < a.first + a.len) { const hi = BR[o.brand].le ? a.first + a.len - 1 : a.first, lo = BR[o.brand].le ? a.first : a.first + a.len - 1; p = y === hi ? 'high' : y === lo ? 'low' : ''; }
        return p ? `<i style="color:${t.c}">${t.k} ${p}</i>` : '';
      }).join('');
      h += `<span class="mw-tg">${part}</span></div>`;
    }
    return h;
  }

  // ───────── the wall with two tags, the missions and the brand switch (lesson widget and first tab of the page)
  function mountWall(box) {
    css(); box.classList.add('hw-mem');
    const st = { brand: WALL.includes(store().brand) || store().brand === 'ab' ? store().brand : 's7', mem: new Uint8Array(BYTES), mbits: new Uint8Array(16), A: null, B: null, hit: null, txt: { A: '', B: '' }, msg: null, pick: null, cur: 0 };
    const ab = { run: 0, count: 0, total: 0 };
    const doneOf = () => (store().done || {})[st.brand] || [];
    const L = MW.label;
    function setAddr(k, text) { st.txt[k] = text; st[k] = MW.parse(text, st.brand); st.hit = null; st.msg = null; }
    function setBrand(b) {
      st.brand = b; st.mem.fill(0); st.mbits.fill(0); st.pick = null; st.msg = null; st.hit = null; keep((o) => { o.brand = b; });
      if (b !== 'ab') { setAddr('A', BR[b].start); setAddr('B', ''); const d = doneOf(), M = MW.MISSIONS[b]; const i = M.findIndex((m, k) => !d.includes(k)); st.cur = i < 0 ? 0 : i; }
    }
    const ok = (a) => a && MW.fits(a);
    const val = (k) => (ok(st[k]) ? (st[k].kind === 'mbit' ? st.mbits[st[k].n] : MW.read(st.mem, st[k])) : null);
    const put = (a, v) => { if (a.kind === 'mbit') st.mbits[a.n] = v ? 1 : 0; else MW.write(st.mem, a, v); };
    function about(a) {
      if (!a) return 'Type an address, or tap an example.';
      if (!MW.fits(a)) return 'This wall is too small for that address. Take a smaller number.';
      const b = st.brand, f = a.first, by = (n) => rowName(b, n), w = (n) => L(MW.make(b, 'word', n));
      if (a.kind === 'mbit') return 'One memory bit with its own memory. It is not a part of any word.';
      if (a.kind === 'bit') return b === 's7' || b === 'iec' ? '1 bit: bit ' + a.bit + ' of ' + by(f) + '.' : '1 bit: bit ' + a.wb + ' of the word ' + w(a.w) + '.';
      if (a.kind === 'byte') return '8 bits: ' + L(MW.bitAt(b, f, 0)) + ' to ' + L(MW.bitAt(b, f, 7)) + '. Values 0 to 255.';
      if (a.kind === 'word') return (b === 's7' ? '16 bits = 2 bytes: ' + by(f) + ' (high) and ' + by(f + 1) + ' (low).' : b === 'iec' ? '16 bits: word number ' + a.n + ' = ' + by(f) + ' (low) and ' + by(f + 1) + ' (high).' : '16 bits: one word, bits ' + L(MW.bitAt(b, f, 0)) + ' to ' + L(MW.bitAt(b, f + 1, 7)) + '.') + ' As an INT: -32768 to 32767.';
      return (b === 's7' ? '32 bits = 4 bytes: ' + by(f) + ' to ' + by(f + 3) + '.' : b === 'iec' ? '32 bits: double word number ' + a.n + ' = ' + by(f) + ' to ' + by(f + 3) + ' = ' + w(f / 2) + ' and ' + w(f / 2 + 1) + '.' : '32 bits = 2 words: ' + w(f / 2) + ' (low part) and ' + w(f / 2 + 1) + ' (high part).') + ' As a DINT: about ± 2 000 000 000.';
    }
    function rosetta(a) {
      if (!ok(a)) return '';
      const parts = WALL.filter((x) => x !== st.brand).map((x) => { const c = MW.convert(a, x); return `<b>${BR[x].name}</b> ${c ? '<code>' + esc(L(c)) + '</code>' : (a.kind === 'mbit' ? 'a bit in a byte that no word uses' : a.kind === 'byte' ? 'no byte address' : 'cannot start here')}`; });
      parts.push(`<b>${BR.ab.name}</b> a ${a.kind === 'bit' || a.kind === 'mbit' ? 'BOOL' : a.kind === 'byte' ? 'SINT' : a.kind === 'word' ? 'INT' : 'DINT'} tag`);
      return `<p class="mw-ros">The same place in other brands: ${parts.join(' · ')}</p>`;
    }
    function tagHtml(k, c) {
      const a = st[k], good = ok(a), v = good ? val(k) : '';
      const vw = good ? MW.views(st.mem, a) : [];
      return `<div class="mw-tag" style="--tgc:${c}"><h4>Tag ${k}</h4>
        <div class="mw-line"><label for="mw-a-${k}">Address</label><input id="mw-a-${k}" data-addr="${k}" value="${esc(st.txt[k])}" placeholder="${k === 'A' ? esc(BR[st.brand].start) : 'none'}" autocomplete="off" autocapitalize="characters" spellcheck="false" class="${st.txt[k] && !good ? 'err' : ''}">
          ${(k === 'A' ? BR[st.brand].a : BR[st.brand].b.concat([''])).map((x) => `<button type="button" data-set="${k}" data-v="${esc(x)}">${esc(x) || 'none'}</button>`).join('')}</div>
        <p class="mw-info">${esc(about(a))}</p>
        ${good ? `<div class="mw-line"><label for="mw-v-${k}">Value</label><input id="mw-v-${k}" data-val="${k}" value="${v}" inputmode="numeric" autocomplete="off"><button type="button" data-w="${k}" data-v="0">0</button>${a.kind === 'bit' || a.kind === 'mbit' ? `<button type="button" data-w="${k}" data-v="1">1</button>` : `<button type="button" data-w="${k}" data-d="1">+1</button><button type="button" data-w="${k}" data-d="-1">-1</button>`}</div>
        ${vw.length ? `<details class="mw-views"${store().views ? ' open' : ''}><summary>The same bytes, read as another type</summary><table>${vw.map((r) => `<tr><td>${esc(r[0])}</td><td>${esc(r[1])}</td></tr>`).join('')}</table></details>` : ''}${rosetta(a)}` : ''}</div>`;
    }
    function whoHtml() {
      if (!st.pick) return 'Tap a lamp: it changes, and you see every address it belongs to.';
      const n = MW.names(st.pick[0], st.pick[1], st.brand);
      return `This lamp is <b>${esc(n.bit)}</b>. ${n.byte ? `It is bit ${st.pick[1]} of <b>${n.byte}</b>, ` : 'It is '}${n.words.map((w) => `bit ${w[1]} of <b>${esc(w[0])}</b>`).join(' and ')}, and a part of <b>${n.dwords.map(esc).join('</b>, <b>')}</b>.`;
    }
    function crashHtml() {
      const sh = MW.shared(ok(st.A) ? st.A : null, ok(st.B) ? st.B : null); let h = '';
      if (ok(st.A) && ok(st.B)) h += sh.length ? `<p class="mw-crash"><b>${esc(L(st.A))} and ${esc(L(st.B))} overlap.</b> They share ${sh.length} ${sh.length === 1 ? 'lamp' : 'lamps'} (red). A write to one changes the other.</p>` : `<p class="mw-crash ok"><b>No overlap.</b> ${esc(L(st.A))} and ${esc(L(st.B))} do not share a lamp.</p>`;
      if (st.msg) h += `<p class="mw-crash">${st.msg}</p>`;
      return h;
    }
    function misHtml() {
      const M = MW.MISSIONS[st.brand], d = doneOf(), m = M[st.cur], done = d.includes(st.cur);
      return `<div class="mw-mis"><h4><span>Mission ${st.cur + 1} of ${M.length} · ${BR[st.brand].name}</span><span>${d.length} done</span></h4>
        <div class="mw-dots">${M.map((x, i) => `<button type="button" data-m="${i}" class="${d.includes(i) ? 'done' : ''}${i === st.cur ? ' cur' : ''}" aria-label="Mission ${i + 1}">${d.includes(i) ? '✓' : i + 1}</button>`).join('')}</div>
        <p>${esc(m.t)}</p>${done ? `<p class="why"><b>Done.</b> ${esc(m.why)}</p>${st.cur + 1 < M.length ? '<button type="button" class="mw-go" data-next>Next mission</button>' : '<p class="mw-info">All missions of this brand are done. Try another brand, or the address drill in the Quiz.</p>'}` : ''}</div>`;
    }
    function abHtml() {
      const row = (name, type, n, v, key) => `<div class="mw-tagrow"><b>${name}</b> : ${type} = ${v}<div class="mw-bits" style="grid-template-columns:repeat(${Math.min(16, n)},minmax(0,1fr))">${Array.from({ length: n }, (_, i) => n - 1 - i).map((bit) => `<button type="button" class="mw-l${(v >> bit) & 1 ? ' on' : ''}" data-ab="${key}" data-bit="${bit}" aria-label="${name}.${bit}"></button>`).join('')}</div></div>`;
      return `<div class="mw-ab">${row('Motor_Run', 'BOOL', 1, ab.run, 'run')}${row('Count', 'INT', 16, ab.count, 'count')}${row('Total', 'DINT', 32, ab.total, 'total')}<p class="mw-info">Three tags, three pieces of memory. Tap any lamp: only its own tag changes. The price: you cannot "see" the memory, so you must give every tag a clear name and the right type.</p></div>`;
    }
    function check() {
      if (st.brand === 'ab') return;
      if (!doneOf().includes(st.cur) && MW.MISSIONS[st.brand][st.cur].check(st)) keep((o) => { o.done = o.done || {}; (o.done[st.brand] = o.done[st.brand] || []).push(st.cur); });
    }
    function draw() {
      check();
      const act = document.activeElement && box.contains(document.activeElement) ? document.activeElement : null, id = act && act.id;
      const mb = st.brand === 'mod' ? `<p class="mw-sep">%M bits: their own memory</p><div class="mw-r c16"><span class="mw-by">%M</span>${[15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0].map((n) => `<button type="button" class="mw-l${st.mbits[n] ? ' on' : ''}${n === 7 ? ' b8' : ''}${[['A', COL[0]], ['B', COL[1]]].some(([k]) => ok(st[k]) && st[k].kind === 'mbit' && st[k].n === n) ? ' tg' : ''}" style="--lc:${ok(st.A) && st.A.kind === 'mbit' && st.A.n === n ? COL[0] : COL[1]}" data-mb="${n}" aria-label="%M${n}"></button>`).join('')}<span></span></div><p class="mw-sep">%MW words</p>` : '';
      box.innerHTML = `<p class="mw-note" style="margin-bottom:6px">Every PLC has the same memory: bits, in bytes, in words. Only the way to write the address changes. Pick your brand:</p>${brandBar(st.brand, WALL.concat(['ab']))}
        <p class="mw-note">${NOTE[st.brand]}</p>` + (st.brand === 'ab' ? abHtml() :
        `${misHtml()}<div class="mw-cols"><div><div class="mw-wall">${mb}${wallHtml({ brand: st.brand, mem: st.mem, pick: st.pick, tags: [{ a: st.A, c: COL[0], k: 'A' }, { a: st.B, c: COL[1], k: 'B' }] })}</div><p class="mw-who">${whoHtml()}</p><div class="mw-line"><button type="button" data-clear>All lamps off</button></div></div>
          <div class="mw-side">${tagHtml('A', COL[0])}${tagHtml('B', COL[1])}${crashHtml()}</div></div>`);
      if (id) { const e = document.getElementById(id); if (e && box.contains(e)) e.focus(); }
    }
    // a change of the memory: note when it changed the OTHER tag (the crash)
    function change(by, fn) {
      const a0 = val('A'), b0 = val('B'); fn(); const a1 = val('A'), b1 = val('B'); st.msg = null;
      if (by === 'B' && a0 !== a1 && a0 != null) { st.hit = 'B'; st.msg = `You wrote to ${esc(L(st.B))}. <b>${esc(L(st.A))} changed from ${a0} to ${a1}</b>, and nobody wrote to it.`; }
      else if (by === 'A' && b0 !== b1 && b0 != null) { st.hit = 'A'; st.msg = `You wrote to ${esc(L(st.A))}. <b>${esc(L(st.B))} changed from ${b0} to ${b1}</b>, and nobody wrote to it.`; }
    }
    box.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b || !box.contains(b)) return;
      const d = b.dataset;
      if (d.brand) setBrand(d.brand);
      else if (d.ab) { const bit = 1 << +d.bit; if (d.ab === 'run') ab.run ^= 1; else if (d.ab === 'count') ab.count = ((ab.count ^ bit) << 16) >> 16; else ab.total = (ab.total ^ bit) | 0; }
      else if (d.mb != null) { st.mbits[+d.mb] ^= 1; st.msg = null; }
      else if (d.y != null) { const y = +d.y, x = +d.x; st.pick = [y, x]; const inA = MW.has(st.A, y, x), inB = MW.has(st.B, y, x); change(inB && !inA ? 'B' : inA && !inB ? 'A' : 'lamp', () => { st.mem[y] ^= 1 << x; }); }
      else if (d.set) setAddr(d.set, d.v);
      else if (d.w) { const k = d.w, a = st[k]; if (ok(a)) { const r = MW.range(a), cur = val(k); let v = d.d ? cur + +d.d : +d.v; if (v > r[1]) v = r[0]; if (v < r[0]) v = r[1]; change(k, () => put(a, v)); } }
      else if ('clear' in d) { st.mem.fill(0); st.mbits.fill(0); st.msg = null; st.hit = null; st.pick = null; }
      else if (d.m != null) st.cur = +d.m;
      else if ('next' in d) { st.cur = Math.min(MW.MISSIONS[st.brand].length - 1, st.cur + 1); st.mem.fill(0); st.mbits.fill(0); st.msg = null; st.hit = null; st.pick = null; }
      else return;
      draw();
    });
    box.addEventListener('toggle', (e) => { if (e.target.classList && e.target.classList.contains('mw-views')) keep((o) => { o.views = e.target.open ? 1 : 0; }); }, true);
    box.addEventListener('change', (e) => {
      const t = e.target;
      if (t.dataset.addr) { setAddr(t.dataset.addr, t.value.trim().toUpperCase()); draw(); }
      else if (t.dataset.val) { const k = t.dataset.val, a = st[k]; if (ok(a)) { const r = MW.range(a); let v = Math.trunc(+t.value); if (!isFinite(v)) v = 0; v = Math.max(r[0], Math.min(r[1], v)); change(k, () => put(a, v)); draw(); } }
    });
    box.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); e.target.blur(); } });
    setBrand(st.brand); draw();
  }
  LL.HW = LL.HW || {};
  LL.HW.memwall = function (ph) { const box = document.createElement('div'); box.className = 'hw-box'; ph.replaceWith(box); mountWall(box); };

  // ───────── declare, do not address: names and types in, places out
  function mountDeclare(box) {
    css(); box.classList.add('hw-mem');
    let vars = [{ name: 'Run', type: 'BOOL' }, { name: 'Fault', type: 'BOOL' }, { name: 'Count', type: 'INT' }, { name: 'Mode', type: 'BYTE' }, { name: 'Total', type: 'DINT' }], msg = '';
    function draw() {
      const lay = MW.layout(vars), mem = new Uint8Array(BYTES), used = new Set();
      const tags = lay.rows.map((r, i) => { const a = r.len === 0 ? { brand: 's7', kind: 'bit', n: r.byte, first: r.byte, len: 1, bit: r.bit } : { brand: 's7', kind: r.len === 1 ? 'byte' : r.len === 2 ? 'word' : 'dword', n: r.byte, first: r.byte, len: r.len }; for (let k = 0; k < a.len; k++) used.add(r.byte + k); return { a, c: COL[i % COL.length] }; });
      const pad = new Set(); for (let y = 0; y < lay.size; y++) if (!used.has(y)) pad.add(y);
      box.innerHTML = `<p class="mw-note">The modern way, in every brand: you do <b>not</b> choose addresses. You write a <b>name</b> and a <b>type</b>. The software puts each value in a free place. Add a variable, change the order, and watch the places move by themselves. Nothing can overlap.</p>
        <div class="mw-cols"><div class="mw-card"><h3>Your variables</h3>
          <table class="mw-tbl"><tr><th>Name</th><th>Type</th><th>Offset</th><th>Siemens DB address</th><th></th></tr>${lay.rows.map((r, i) => `<tr><td class="n"><i class="sw" style="--lc:${COL[i % COL.length]}"></i>${esc(r.name)}</td><td class="m">${r.type}</td><td class="m">${MW.offset(r)}</td><td class="m">${MW.dbAddr(r)}</td><td><button type="button" class="mw-btn" data-up="${i}" aria-label="Move ${esc(r.name)} up"${i ? '' : ' disabled'}>↑</button> <button type="button" class="mw-btn" data-del="${i}" aria-label="Remove ${esc(r.name)}">×</button></td></tr>`).join('')}</table>
          <div class="mw-line" style="margin-top:10px"><input data-nn placeholder="Name" maxlength="14" aria-label="Name of the new variable" autocomplete="off"><select data-nt aria-label="Type">${Object.keys(MW.TYPES).map((t) => `<option>${t}</option>`).join('')}</select><button type="button" data-add>Add</button></div>
          ${msg ? `<p class="mw-crash" style="margin-top:8px">${esc(msg)}</p>` : ''}
          <p class="mw-info" style="margin-top:10px">${lay.size} bytes in all. The hatched lamps are empty: a number starts at an even byte, so a bit or a byte before it can leave a gap. Put the BOOLs together to save room.</p></div>
          <div><div class="mw-wall">${wallHtml({ brand: 's7', mem, tags, big: true, pad, rowLabel: (y) => 'byte ' + y })}</div>
          <p class="mw-who">Siemens shows these offsets in a "standard" data block: <b>DB1.DBW2</b> is the word at offset 2. In an "optimized" block, in Rockwell tags, in Omron NJ / NX and in CODESYS variables you never see them: you only use the name.</p></div></div>`;
    }
    box.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return; const d = b.dataset; msg = '';
      if (d.up != null) { const i = +d.up; [vars[i - 1], vars[i]] = [vars[i], vars[i - 1]]; }
      else if (d.del != null) vars.splice(+d.del, 1);
      else if ('add' in d) {
        const n = (box.querySelector('[data-nn]').value || '').trim().replace(/[^\w]/g, '_') || 'Var' + (vars.length + 1), t = box.querySelector('[data-nt]').value;
        if (vars.some((v) => v.name.toLowerCase() === n.toLowerCase())) msg = 'The name ' + n + ' is used already. A name must be unique: that is what replaces the address.';
        else if (MW.layout(vars.concat([{ name: n, type: t }])).size > BYTES) msg = 'This wall holds 16 bytes. Remove a variable first.';
        else vars.push({ name: n, type: t });
      } else return;
      draw();
    });
    draw();
  }

  // ───────── a 16-channel card: terminal, LED, bit, address
  const IO = {
    s7: (d, ch) => (d ? 'Q' : 'I') + (ch >> 3) + '.' + (ch & 7), iec: (d, ch) => (d ? '%QX' : '%IX') + (ch >> 3) + '.' + (ch & 7),
    mod: (d, ch) => (d ? '%Q0.' : '%I0.') + ch, om: (d, ch) => (d ? '100.' : '0.') + String(ch).padStart(2, '0'), ab: (d, ch) => (d ? 'Local:2:O.Data.' : 'Local:1:I.Data.') + ch,
  };
  const IOW = { s7: (d) => (d ? 'QW0' : 'IW0'), iec: (d) => (d ? '%QW0' : '%IW0'), mod: () => '', om: (d) => (d ? 'CIO 100' : 'CIO 0'), ab: (d) => (d ? 'Local:2:O.Data' : 'Local:1:I.Data') };
  MW.ioLabel = (brand, out, ch) => IO[brand](out ? 1 : 0, ch);
  function mountIO(box) {
    css(); box.classList.add('hw-mem');
    const st = { brand: store().brand || 's7', out: 0, v: new Uint8Array(2), sel: 3 };
    const NOTES = { s7: 'Byte.bit: channel 0 to 7 is byte 0, channel 8 to 15 is byte 1. The start byte comes from the hardware configuration.', iec: 'Like Siemens, with % and X: %IX0.3. The mapping is set in the device tree.', mod: 'M221 style: %I0.3 = module 0, channel 3. Modicon M340 / M580 add the rack and the slot: %I0.1.3.', om: 'CP1 style: inputs are in CIO 0 (0.00 to 0.11), outputs in CIO 100. On a CJ the word comes from the place of the card in the rack.', ab: 'The address is a tag made by the software: Local = this rack, 1 = slot, I = input, Data.3 = bit 3.' };
    function draw() {
      const d = st.out, b = st.brand, on = (ch) => (st.v[ch >> 3] >> (ch & 7)) & 1;
      const wordTag = b === 'ab' ? MW.make('om', 'word', 0) : MW.make(b, 'word', 0), wv = MW.read(st.v, wordTag) & 0xffff;
      const term = (ch) => `<button type="button" class="mw-term${on(ch) ? ' on' : ''}${st.sel === ch ? ' sel' : ''}" data-ch="${ch}" aria-pressed="${on(ch) ? 'true' : 'false'}" aria-label="Terminal ${ch}"><i></i>${ch}</button>`;
      box.innerHTML = `<p class="mw-note">A wire on a terminal is a bit in memory. The card copies its 16 terminals into 16 bits, and the address tells you which one. Pick your brand:</p>${brandBar(b, WALL.concat(['ab']))}
        <div class="mw-brand" role="radiogroup" aria-label="Card"><button type="button" data-dir="0" class="${d ? '' : 'on'}">Input card</button><button type="button" data-dir="1" class="${d ? 'on' : ''}">Output card</button></div>
        <div class="mw-cols"><div class="mw-card"><h3>${d ? 'Output card: 16 terminals to valves and lamps' : 'Input card: 16 terminals from sensors and buttons'}</h3>
            <p class="mw-info" style="margin-bottom:8px">${d ? 'Tap a terminal number: it is the program that switches this output. The LED shows 24 V on the terminal.' : 'Tap a terminal: you put 24 V on it, like a sensor that switches. The LED on the card goes on.'}</p>
            <div class="mw-io">${Array.from({ length: 16 }, (_, ch) => term(ch)).join('')}</div></div>
          <div class="mw-card"><h3>Terminal ${st.sel} is <code>${esc(IO[b](d, st.sel))}</code></h3>
            <p class="mw-info">${esc(NOTES[b])}</p>
            <p class="mw-info" style="margin-top:8px">${d ? 'A coil with this address in the program switches the terminal.' : 'A contact with this address in the program is 1 while there is 24 V on the terminal.'} Now: <b>${on(st.sel) ? '1' : '0'}</b>.</p>
            <table class="mw-tbl" style="margin-top:8px"><tr><th>Brand</th><th>Terminal ${st.sel}</th><th>All 16 as one word</th></tr>${WALL.concat(['ab']).map((x) => `<tr><td class="n">${BR[x].name}</td><td class="m">${esc(IO[x](d, st.sel))}</td><td class="m">${esc(IOW[x](d)) || 'bits only'}</td></tr>`).join('')}</table>
            ${IOW[b](d) ? `<p class="mw-info" style="margin-top:8px">Read as one word: <code>${esc(IOW[b](d))} = ${wv}</code> (16#${wv.toString(16).toUpperCase().padStart(4, '0')}).${b === 's7' ? ' Siemens: terminals 0 to 7 are the HIGH byte of the word.' : ''}</p>` : ''}</div></div>`;
    }
    box.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
      if (d.brand) { st.brand = d.brand; keep((o) => { o.brand = d.brand; }); }
      else if (d.dir != null) { st.out = +d.dir; st.v.fill(0); }
      else if (d.ch != null) { const ch = +d.ch; st.sel = ch; st.v[ch >> 3] ^= 1 << (ch & 7); }
      else return;
      draw();
    });
    draw();
  }

  // ───────── tag tables: an address for every signal, no overlap
  function mountTables(box) {
    css(); box.classList.add('hw-mem');
    const s0 = store(); const st = { brand: WALL.includes(s0.brand) ? s0.brand : 's7', cur: 0, txt: {} };
    const key = () => MW.TABLES[st.cur].id + ':' + st.brand;
    const texts = () => { const t = MW.TABLES[st.cur]; if (!st.txt[key()]) st.txt[key()] = t.rows.map((r) => (r.pre ? MW.given(st.brand, r) : '')); return st.txt[key()]; };
    const EX = { s7: 'M0.0, MW2, MD4', iec: '%MX0.0, %MW1, %MD1', mod: '%M0 or %MW0.0, %MW1, %MD2', om: 'W0.00, W1, W2 DINT' };
    function draw() {
      const t = MW.TABLES[st.cur], tx = texts(), res = MW.checkTable(t, st.brand, tx), done = (store().tables || {});
      if (res.ok && !done[key()]) keep((o) => { o.tables = o.tables || {}; o.tables[key()] = 1; });
      const act = document.activeElement && box.contains(document.activeElement) ? document.activeElement : null, idx = act && act.dataset.row, pos = act && act.selectionStart;
      const pairs = []; res.rows.forEach((r, i) => r.clash.forEach((j) => { if (i < j) pairs.push(esc(t.rows[i].name) + ' and ' + esc(t.rows[j].name)); }));
      box.innerHTML = `<p class="mw-note">A real job at the start of every project: give each signal an address, with no overlap. Pick your brand and a table.</p>${brandBar(st.brand, WALL)}
        <div class="mw-dots" style="margin-bottom:12px">${MW.TABLES.map((x, i) => `<button type="button" data-t="${i}" class="${(store().tables || {})[x.id + ':' + st.brand] ? 'done' : ''}${i === st.cur ? ' cur' : ''}" aria-label="Table ${i + 1}">${(store().tables || {})[x.id + ':' + st.brand] ? '✓' : i + 1}</button>`).join('')}</div>
        <div class="mw-cols"><div class="mw-card"><h3>${esc(t.title)}</h3><p class="mw-info" style="margin-bottom:8px">${esc(t.text)} Addresses look like: <code>${EX[st.brand]}</code>.</p>
          <table class="mw-tbl"><tr><th>Signal</th><th>Type</th><th>Address</th></tr>${t.rows.map((r, i) => { const x = res.rows[i]; return `<tr><td class="n"><i class="sw" style="--lc:${COL[i % COL.length]}"></i>${esc(r.name)}</td><td class="m">${r.type}</td><td><input data-row="${i}" value="${esc(r.fix ? MW.given(st.brand, r) : tx[i])}" ${r.fix ? 'disabled' : ''} class="${!r.fix && tx[i] && (x.err || x.clash.length) ? 'err' : ''}" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Address of ${esc(r.name)}">${tx[i] && x.err && !r.fix ? `<small>${esc(x.err)}</small>` : ''}${x.clash.length ? `<small>shares memory with ${x.clash.map((j) => esc(t.rows[j].name)).join(', ')}</small>` : ''}</td></tr>`; }).join('')}</table>
          ${res.ok ? `<p class="mw-crash ok" style="margin-top:10px"><b>A clean table.</b> Every signal has its own memory.${st.cur + 1 < MW.TABLES.length ? ' <button type="button" class="mw-go" data-nx style="margin-left:8px">Next table</button>' : ''}</p>` : pairs.length ? `<p class="mw-crash" style="margin-top:10px"><b>${pairs.length} ${pairs.length === 1 ? 'overlap' : 'overlaps'}:</b> ${pairs.join('; ')}.</p>` : ''}</div>
          <div><div class="mw-wall">${wallHtml({ brand: st.brand, mem: new Uint8Array(BYTES), big: true, tags: res.rows.map((r, i) => ({ a: r.tag, c: COL[i % COL.length] })) })}</div><p class="mw-who">The wall shows your table. Each signal has its colour. Red lamps are used twice.</p></div></div>`;
      if (idx != null) { const e = box.querySelector('[data-row="' + idx + '"]'); if (e) { e.focus(); try { e.setSelectionRange(pos, pos); } catch (x) { /* not a text field */ } } }
    }
    box.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
      if (d.brand) { st.brand = d.brand; keep((o) => { o.brand = d.brand; }); }
      else if (d.t != null) st.cur = +d.t;
      else if ('nx' in d) st.cur = Math.min(MW.TABLES.length - 1, st.cur + 1);
      else return;
      draw();
    });
    box.addEventListener('input', (e) => { const t = e.target; if (t.dataset.row != null) { texts()[+t.dataset.row] = t.value.toUpperCase(); draw(); } });
    draw();
  }

  // ───────── the page #memory
  LL.MemPage = function (main, tab) {
    css();
    const TABS = [['wall', 'The wall', mountWall], ['declare', 'Declare', mountDeclare], ['io', 'I/O card', mountIO], ['tables', 'Tag tables', mountTables]];
    const cur = TABS.some((t) => t[0] === tab) ? tab : 'wall';
    const el = document.createElement('div'); el.className = 'wrap mw-page';
    el.innerHTML = `<span class="plate">Tool</span><h1 style="margin:10px 0 4px">Memory &amp; addresses</h1>
      <p class="muted" style="margin:0;max-width:70ch">Where every bit lives, in Siemens, CODESYS, Schneider, Omron and Rockwell. Put addresses on a wall of lamps, see what overlaps, declare variables, follow a wire to its bit, and build a clean tag table.</p>
      <div class="mw-tabs" role="tablist">${TABS.map((t) => `<a role="tab" href="#memory-${t[0]}" class="${t[0] === cur ? 'on' : ''}" aria-selected="${t[0] === cur}">${t[1]}</a>`).join('')}</div>
      <div class="mw-body"></div>
      <div class="mw-links"><a class="btn" href="#quiz-addr">Address drill in the Quiz</a><a class="btn" href="#lesson-memory-map">The lesson</a><a class="btn" href="#lesson-data-sizes">Bits, bytes and words</a><a class="btn" href="#fixit">Fix it cases on real memory</a></div>`;
    main.appendChild(el);
    TABS.find((t) => t[0] === cur)[2](el.querySelector('.mw-body'));
  };
})(typeof window !== 'undefined' ? window : globalThis);
