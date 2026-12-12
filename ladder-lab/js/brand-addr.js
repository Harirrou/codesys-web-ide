/* PLC Start: the same address, written the way the user's own PLC writes it.
   The simulator is one PLC with one way of writing (I0.0, Q0.0, M0.0, MW10, T0). That stays the
   working language: it is what the learner types. This file only answers "what is I0.3 called in
   my PLC?", so lessons, tasks, the quiz and the Lab can show the brand's address next to ours.
   No mapping (null) means: the brand has no fixed address for it, the programmer gives it a name. */
(function () {
  'use strict';
  const LL = (globalThis.LL = globalThis.LL || {});
  const p2 = (n) => String(n).padStart(2, '0'), p4 = (n) => String(n).padStart(4, '0');
  const BIT = /^([IQM])(\d{1,2})\.([0-7])$/, TC = /^([TC])(\d{1,2})(?:\.(Q|DN|TT|EN|ET|PT|CV|PV))?$/;
  const MW = /^MW(\d{1,3})$/, MD = /^MD(\d{1,3})$/, MR = /^MR(\d{1,2})$/, AI = /^AIW(\d{1,2})$/, AQ = /^AQW(\d{1,2})$/;

  const iec = (x) => (a) => {
    let m;
    if ((m = BIT.exec(a))) return '%' + m[1] + x + m[2] + '.' + m[3];
    if (MW.test(a) || MD.test(a)) return '%' + a;
    if ((m = AI.exec(a))) return '%IW' + m[1];
    if ((m = AQ.exec(a))) return '%QW' + m[1];
    return null;
  };
  const RK_SUB = { Q: 'DN', ET: 'ACC', PT: 'PRE', CV: 'ACC', PV: 'PRE' };
  const MAP = {
    // TIA Portal shows every absolute address with a % sign. A REAL lives in a double word.
    tia: (a) => { const m = MR.exec(a); return m ? '%MD' + (1000 + 4 * +m[1]) : iec('')(a); },
    cds: iec('X'), sch: iec('X'), tc: iec('X'),
    // Studio 5000: one input card in slot 1, one output card in slot 2. Everything else is a tag.
    rk: (a) => {
      let m;
      if ((m = BIT.exec(a)) && m[1] !== 'M') return (m[1] === 'I' ? 'Local:1:I.Data.' : 'Local:2:O.Data.') + (8 * +m[2] + +m[3]);
      if ((m = TC.exec(a)) && RK_SUB[m[3]]) return m[1] + m[2] + '.' + RK_SUB[m[3]];
      return null;
    },
    // CX-Programmer (CP1 / CJ): inputs CIO 0, outputs CIO 100, work bits W, data words D.
    om: (a) => {
      let m;
      if ((m = BIT.exec(a))) return (m[1] === 'M' ? 'W' : '') + (m[1] === 'Q' ? 100 + +m[2] : +m[2]) + '.' + p2(m[3]);
      if ((m = TC.exec(a)) && !m[3]) return m[1] + p4(m[2]);   // T0000 is the done bit and also the value: one name
      if ((m = MW.exec(a))) return 'D' + m[1];
      return null;
    },
  };
  // the brand's address for one of ours, or '' when it is the same or the brand has none
  LL.brandAddr = (a, brand) => {
    const f = MAP[brand || LL.brand];
    const r = f && typeof a === 'string' ? f(a) : null;
    return r && r !== a ? r : '';
  };
  LL.brandAddrHas = (brand) => !!MAP[brand || LL.brand];
  // the tool whose way of writing the addresses follow
  LL.brandAddrName = (brand) => ({ tia: 'TIA Portal', rk: 'Studio 5000', cds: 'CODESYS', sch: 'Machine Expert', tc: 'TwinCAT 3', om: 'CX-Programmer' })[brand || LL.brand] || '';

  // every address of ours inside a text (HTML tags and brand-style addresses are left alone)
  const SCAN = /(?<![%\w.:/#"'&-])(?:[IQM]\d{1,2}\.[0-7]|M[WDR]\d{1,3}|AIW\d{1,2}|AQW\d{1,2}|[TC]\d{1,2}(?:\.(?:Q|DN|TT|EN|ET|PT|CV|PV))?)(?![\w/:]|\.\d)/g;
  const ORDER = (a) => { const k = 'IQMTCA'.indexOf(a[0]); return (k < 0 ? 9 : /^M[WDR]/.test(a) ? 6 : /^[TC]\d+\./.test(a) ? 7 : k) * 1e4 + (+(a.match(/\d+/) || [0])[0]) * 10 + (+(a.match(/\.(\d)/) || [0, 0])[1]); };
  LL.brandAddrScan = (text) => {
    const seen = new Set();
    String(text || '').replace(/<[^>]*>/g, ' ').replace(SCAN, (a) => (seen.add(a), a));
    return Array.from(seen).sort((a, b) => ORDER(a) - ORDER(b));
  };
  // [ours, theirs] pairs for the addresses of a text that the brand writes in another way
  LL.brandAddrPairs = (text, max, brand) => {
    const out = [];
    LL.brandAddrScan(text).forEach((a) => { const b = LL.brandAddr(a, brand); if (b) out.push([a, b]); });
    if (!max || out.length <= max) return out;
    // too many: keep a spread of kinds, the first of each kind first
    const by = {}; out.forEach((p) => { const k = p[0].replace(/\d+/g, ''); (by[k] = by[k] || []).push(p); });
    const pick = []; let more = true;
    for (let i = 0; more && pick.length < max; i++) { more = false; Object.keys(by).forEach((k) => { if (by[k][i] && pick.length < max) { pick.push(by[k][i]); more = true; } }); }
    return pick.sort((a, b) => ORDER(a[0]) - ORDER(b[0]));
  };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  // a row of small "ours = theirs" plates
  LL.brandAddrChips = (pairs) => pairs.map((p) => `<span class="ba-chip"><code>${esc(p[0])}</code><i aria-hidden="true"></i><code>${esc(p[1])}</code></span>`).join('');
  // one line "In <tool>: ours = theirs …" for the addresses a text names ('' when there is nothing to say)
  LL.brandAddrLine = (text, max) => {
    if (!MAP[LL.brand]) return '';
    const pairs = LL.brandAddrPairs(text, max || 4);
    return pairs.length ? `<p class="ba-line"><span class="ba-l">${LL.tf('In {0}', LL.brandAddrName())}</span><span class="ba-row">${LL.brandAddrChips(pairs)}</span></p>` : '';
  };
  // one honest line about how far the brand's addresses go
  LL.brandAddrNote = (brand) => ({
    rk: LL.t('Studio 5000 has fixed addresses only for the input and output cards. Memory bits, numbers, timers and counters are tags: you choose the name.'),
    om: LL.t('Addresses as in CX-Programmer (CP1 / CJ). Sysmac Studio (NJ / NX) uses variable names for everything.'),
    cds: LL.t('In CODESYS you mostly write variable names. The % address ties a variable to a real input or output.'),
    sch: LL.t('In CODESYS you mostly write variable names. The % address ties a variable to a real input or output.'),
    tc: LL.t('In TwinCAT you mostly write variable names. The % address ties a variable to a real input or output.'),
  })[brand || LL.brand] || '';

  // ── the ladder can show the brand's address under each contact and coil (a view, the program does not change) ──
  // A Studio 5000 I/O tag is too long for the space under a contact: the ladder shows it without "Local:".
  LL.addrView = (a) => { const b = LL.brandView && LL.brandAddr(a); return b ? b.replace(/^Local:/, '\u2026') : a; };
  LL.brandViewApply = (root) => {
    if (!root || !root.querySelectorAll) return;
    root.querySelectorAll('.ladder text[data-a]').forEach((t) => {
      const a = t.getAttribute('data-a'), v = LL.addrView(a);
      t.textContent = v;
      if (!t.classList.contains('lb-addr')) return;
      t.classList.toggle('lb-br', v !== a);
      t.classList.toggle('lb-long', v.length > 10);
    });
  };
})();
