/* PLC Start lesson widget: a power cut. Two shelves of PLC memory (normal and retentive), a main switch, a motor,
 * a part button. Cut the power and see what is lost and what is kept. The model (LL.RetainSim) is pure and tested. */
(function (G) {
  'use strict';
  const LL = (G.LL = G.LL || {});

  // every memory cell of the small PLC: keep = survives a power cut
  const CELLS = [
    { a: 'M0.0', n: LL.t('Run memory'), keep: 0, bit: 1 },
    { a: 'MW10', n: LL.t('Part count'), keep: 0 },
    { a: 'T0', n: LL.t('TON time (run time)'), keep: 0, time: 1 },
    { a: 'EDGE', n: LL.t('Edge memory of P contacts'), keep: 0, bit: 1 },
    { a: 'M50.0', n: LL.t('Run memory'), keep: 1, bit: 1 },
    { a: 'MW50', n: LL.t('Part count'), keep: 1 },
    { a: 'C0', n: LL.t('Counter CTU'), keep: 1 },
    { a: 'T1', n: LL.t('RTO time (run hours)'), keep: 1, time: 1 },
  ];
  const RetainSim = {
    CELLS,
    init() { const v = {}; CELLS.forEach((c) => (v[c.a] = 0)); return { on: true, v, q: 0, runBit: 'M0.0', firstRst: false, first: 0, lost: {}, kept: {}, selfStart: false, cuts: 0 }; },
    // one "scan" of the little program
    logic(st, firstScan) {
      if (!st.on) { st.q = 0; return; }
      if (firstScan && st.firstRst) st.v['M50.0'] = 0;
      st.q = st.v[st.runBit] ? 1 : 0;
    },
    start(st) { if (!st.on) return; st.v['M0.0'] = 1; st.v['M50.0'] = 1; st.selfStart = false; RetainSim.logic(st); },
    stop(st) { if (!st.on) return; st.v['M0.0'] = 0; st.v['M50.0'] = 0; st.selfStart = false; RetainSim.logic(st); },
    part(st) { if (!st.on) return; st.v.EDGE = 1; ['MW10', 'MW50', 'C0'].forEach((a) => (st.v[a] = Math.min(999, st.v[a] + 1))); },
    tick(st, dt) {
      if (st.first > 0) st.first = Math.max(0, st.first - dt);
      if (st.on && st.q) { st.v.T0 = Math.min(999000, st.v.T0 + dt); st.v.T1 = Math.min(999000, st.v.T1 + dt); }
    },
    cut(st) {
      if (!st.on) return;
      st.on = false; st.cuts++; st.lost = {}; st.kept = {}; st.selfStart = false;
      CELLS.forEach((c) => { if (c.keep) { if (st.v[c.a]) st.kept[c.a] = 1; } else { if (st.v[c.a]) st.lost[c.a] = 1; st.v[c.a] = 0; } });
      st.q = 0;
    },
    powerOn(st) {
      if (st.on) return;
      st.on = true; st.first = 1500;
      const was = st.v['M50.0'];
      RetainSim.logic(st, true);
      st.selfStart = !!st.q;
      if (was && !st.v['M50.0']) st.kept['M50.0'] = 0;
    },
  };
  LL.RetainSim = RetainSim;
  if (typeof document === 'undefined') return;

  const CSS = `
.hw-retain { --rt: #7c3aed; }
.rt-top { display: flex; gap: 14px; align-items: stretch; flex-wrap: wrap; }
.rt-feed { flex: 1 1 250px; min-width: 0; border: 1px solid var(--line); border-radius: 10px; background: var(--surface-2); padding: 6px 8px; }
.rt-feed svg { display: block; width: 100%; height: auto; }
.rt-ctl { flex: 1 1 220px; display: grid; grid-template-columns: 1fr 1fr; gap: 8px; align-content: start; }
.rt-ctl button { min-height: 44px; border: 1.5px solid var(--edge); border-radius: 9px; background: var(--surface); color: var(--ink); font: 600 14px var(--f-sans, inherit); cursor: pointer; }
.rt-ctl button:disabled { opacity: .4; cursor: default; }
.rt-ctl .rt-go { border-color: #16a34a; color: #15803d; } .rt-ctl .rt-st { border-color: #dc2626; color: #b91c1c; }
.rt-ctl .rt-pw { grid-column: 1 / -1; min-height: 52px; background: #1f2937; color: #fff; border-color: #1f2937; font-size: 15px; }
.rt-ctl .rt-pw.off { background: #d97706; border-color: #b45309; }
.rt-opt { display: flex; gap: 8px 16px; flex-wrap: wrap; margin: 12px 0 10px; font-size: 14px; align-items: center; }
.rt-opt .seg2 { display: inline-flex; border: 1px solid var(--edge); border-radius: 8px; overflow: hidden; }
.rt-opt .seg2 button { border: 0; background: var(--surface); color: var(--ink-2); padding: 8px 12px; font: 600 13px var(--f-mono, monospace); cursor: pointer; min-height: 40px; }
.rt-opt .seg2 button.on { background: var(--ink); color: var(--surface); }
.rt-opt label { display: inline-flex; gap: 8px; align-items: center; cursor: pointer; min-height: 40px; }
.rt-opt input { width: 20px; height: 20px; accent-color: var(--rt); }
.rt-shelves { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
@media (max-width: 640px) { .rt-shelves { grid-template-columns: 1fr; } }
.rt-shelf { border: 1.5px solid var(--line); border-radius: 10px; overflow: hidden; background: var(--surface); }
.rt-shelf h4 { margin: 0; padding: 8px 12px; font-size: 14px; display: flex; justify-content: space-between; gap: 8px; align-items: baseline; background: var(--surface-3); color: var(--ink); }
.rt-shelf h4 small { font-weight: 500; font-size: 12px; color: var(--muted); }
.rt-shelf.keep { border-color: color-mix(in srgb, var(--rt) 55%, var(--line)); }
.rt-shelf.keep h4 { background: color-mix(in srgb, var(--rt) 14%, var(--surface)); color: color-mix(in srgb, var(--rt) 70%, var(--ink)); }
.rt-cell { display: grid; grid-template-columns: 64px 1fr auto; gap: 8px; align-items: center; padding: 8px 12px; border-top: 1px solid var(--line-2); min-height: 46px; }
.rt-cell code { font: 600 13px var(--f-mono, monospace); background: none; padding: 0; color: var(--ink); }
.rt-cell span { font-size: 13px; color: var(--ink-2); }
.rt-cell b { font: 700 16px var(--f-mono, monospace); min-width: 58px; text-align: right; color: var(--ink); position: relative; }
.rt-cell b.one { color: #15803d; }
.rt-cell i { font: 700 10px var(--f-sans, inherit); font-style: normal; text-transform: uppercase; letter-spacing: .06em; padding: 2px 6px; border-radius: 4px; margin-left: 8px; }
.rt-cell i.lost { background: #fee2e2; color: #b91c1c; } .rt-cell i.kept { background: #ede9fe; color: #6d28d9; }
.rt-cell.flash { animation: rt-flash .7s ease-out; }
@keyframes rt-flash { 0% { background: #fecaca; } 100% { background: transparent; } }
.rt-shelf.dead .rt-cell b { color: var(--muted); }
.rt-say { margin-top: 12px; padding: 10px 12px; border-radius: 9px; background: var(--surface-2); border-left: 4px solid var(--edge); font-size: 14px; line-height: 1.5; color: var(--ink); min-height: 44px; }
.rt-say.bad { border-left-color: #dc2626; background: #fef2f2; color: #7f1d1d; } .rt-say.good { border-left-color: #16a34a; }
.rt-spin { transform-origin: center; transform-box: fill-box; animation: rt-spin 1s linear infinite; }
@keyframes rt-spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .rt-spin, .rt-cell.flash { animation: none; } }
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) .rt-say.bad { background: #3b1212; color: #fecaca; } :root:not([data-theme="light"]) .rt-cell i.lost { background: #4c1616; color: #fca5a5; } :root:not([data-theme="light"]) .rt-cell i.kept { background: #2e1f5e; color: #c4b5fd; } :root:not([data-theme="light"]) .rt-cell b.one { color: #4ade80; } }
:root[data-theme="dark"] .rt-say.bad { background: #3b1212; color: #fecaca; } :root[data-theme="dark"] .rt-cell i.lost { background: #4c1616; color: #fca5a5; } :root[data-theme="dark"] .rt-cell i.kept { background: #2e1f5e; color: #c4b5fd; } :root[data-theme="dark"] .rt-cell b.one { color: #4ade80; }
`;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  LL.HW = LL.HW || {};
  LL.HW.retain = function (ph) {
    if (!document.getElementById('hw-retain-css')) { const s = document.createElement('style'); s.id = 'hw-retain-css'; s.textContent = CSS; document.head.appendChild(s); }
    const S = RetainSim; let st = S.init(), say = LL.t('Press START, add some parts, then cut the power.'), sayCls = '', flash = {};
    const box = document.createElement('div'); box.className = 'hw-box hw-retain';
    const shelf = (keep) => `<div class="rt-shelf${keep ? ' keep' : ''}" data-keep="${keep}"><h4>${keep ? LL.t('Retentive memory') : LL.t('Normal memory')}<small>${keep ? LL.t('survives a power cut') : LL.t('lost in a power cut')}</small></h4>${S.CELLS.filter((c) => c.keep === keep).map((c) => `<div class="rt-cell" data-a="${c.a}"><code>${c.a === 'EDGE' ? 'P' : c.a}</code><span>${esc(c.n)}</span><b></b></div>`).join('')}</div>`;
    box.innerHTML = `<div class="rt-top"><div class="rt-feed"></div>
        <div class="rt-ctl"><button type="button" class="rt-go" data-do="start">START</button><button type="button" class="rt-st" data-do="stop">STOP</button><button type="button" data-do="part" style="grid-column:1/-1">${LL.t('+1 part at the sensor')}</button><button type="button" class="rt-pw" data-do="power"></button></div></div>
      <div class="rt-opt">${LL.t('<span>The motor follows</span><span class="seg2" role="radiogroup" aria-label="Run memory">')}<button type="button" data-run="M0.0">M0.0 (normal)</button><button type="button" data-run="M50.0">${LL.t('M50.0 (retentive)')}</button></span>
        <label><input type="checkbox" data-first> ${LL.t('First-scan rung: <code>SM0.1 → RST M50.0</code>')}</label></div>
      <div class="rt-shelves">${shelf(0)}${shelf(1)}</div>
      <div class="rt-say" aria-live="polite"></div>`;
    ph.replaceWith(box);
    const $ = (q) => box.querySelector(q);
    function feed() {
      const on = st.on, q = st.q, first = st.first > 0;
      const wire = on ? '#16a34a' : 'var(--edge)';
      return `<svg viewBox="0 0 330 120" role="img" aria-label="${LL.t('Power supply, PLC and motor')}">
        <text x="6" y="16" font-size="11" fill="var(--muted)">${LL.t('24 V supply')}</text>
        <line x1="6" y1="34" x2="52" y2="34" stroke="#16a34a" stroke-width="3"/>
        <circle cx="52" cy="34" r="4" fill="var(--ink)"/><circle cx="92" cy="34" r="4" fill="var(--ink)"/>
        <line x1="52" y1="34" x2="${on ? 92 : 86}" y2="${on ? 34 : 12}" stroke="var(--ink)" stroke-width="3.5" stroke-linecap="round"/>
        <line x1="92" y1="34" x2="108" y2="34" stroke="${wire}" stroke-width="3"/>
        <rect x="108" y="10" width="136" height="100" rx="7" fill="var(--surface)" stroke="var(--ink)" stroke-width="1.8"/>
        <text x="176" y="29" text-anchor="middle" font-size="13" font-weight="700" fill="var(--ink)">PLC</text>
        <circle cx="124" cy="50" r="6" fill="${on ? '#22c55e' : 'var(--surface-3)'}" stroke="var(--ink)"/><text x="136" y="54" font-size="11" fill="var(--ink-2)">${on ? 'RUN' : LL.t('no power')}</text>
        <circle cx="124" cy="72" r="6" fill="${first ? '#f59e0b' : 'var(--surface-3)'}" stroke="var(--ink)"/><text x="136" y="76" font-size="11" fill="var(--ink-2)">${LL.t('SM0.1 first scan')}</text>
        <circle cx="124" cy="94" r="6" fill="${q ? '#22c55e' : 'var(--surface-3)'}" stroke="var(--ink)"/><text x="136" y="98" font-size="11" fill="var(--ink-2)">Q0.0</text>
        <line x1="244" y1="94" x2="264" y2="94" stroke="${q ? '#16a34a' : 'var(--edge)'}" stroke-width="3"/>
        <circle cx="290" cy="80" r="28" fill="var(--surface)" stroke="var(--ink)" stroke-width="1.8"/>
        <g class="${q ? 'rt-spin' : ''}"><path d="M290 58v44M268 80h44" stroke="${q ? '#16a34a' : 'var(--edge)'}" stroke-width="5" stroke-linecap="round"/></g>
        <circle cx="290" cy="80" r="5" fill="var(--ink)"/>
        <text x="290" y="24" text-anchor="middle" font-size="11" fill="${q ? '#15803d' : 'var(--muted)'}" font-weight="600">${q ? LL.t('motor runs') : LL.t('motor off')}</text></svg>`;
    }
    let lastKey = '';
    function draw() {
      const key = [st.on, st.q, st.first > 0].join();
      if (key !== lastKey) { $('.rt-feed').innerHTML = feed(); lastKey = key; }
      S.CELLS.forEach((c) => {
        const row = box.querySelector('.rt-cell[data-a="' + c.a + '"]'), b = row.querySelector('b'), v = st.v[c.a];
        const txt = c.time ? (v / 1000).toFixed(1) + ' s' : String(v);
        const tag = !st.on || st.first > 0 || st.cuts ? (st.lost[c.a] && !v ? '<i class="lost">lost</i>' : st.kept[c.a] ? '<i class="kept">kept</i>' : '') : '';
        const html = esc(txt) + tag;
        if (b._h !== html) { b.innerHTML = html; b._h = html; }
        b.classList.toggle('one', !!c.bit && v === 1);
        if (flash[c.a]) { row.classList.remove('flash'); void row.offsetWidth; row.classList.add('flash'); }
      });
      flash = {};
      box.querySelectorAll('.rt-shelf').forEach((s) => s.classList.toggle('dead', !st.on && s.dataset.keep === '0'));
      box.querySelectorAll('[data-run]').forEach((b) => b.classList.toggle('on', b.dataset.run === st.runBit));
      const pw = $('.rt-pw'); pw.textContent = st.on ? LL.t('Cut the power') : LL.t('Switch the power on'); pw.classList.toggle('off', !st.on);
      box.querySelectorAll('[data-do="start"],[data-do="stop"],[data-do="part"]').forEach((b) => (b.disabled = !st.on));
      const s = $('.rt-say'); if (s._t !== say) { s.textContent = say; s._t = say; } s.className = 'rt-say ' + sayCls;
    }
    box.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.run) { st.runBit = b.dataset.run; S.logic(st); say = st.runBit === 'M50.0' ? LL.t('The motor now follows the retentive bit M50.0. Start it and cut the power.') : LL.t('The motor now follows the normal bit M0.0.'); sayCls = ''; }
      const d = b.dataset.do;
      if (d === 'start') { S.start(st); st.lost = {}; st.kept = {}; say = LL.t('START sets the run memory. The timers run while the motor runs.'); sayCls = ''; }
      if (d === 'stop') { S.stop(st); say = LL.t('STOP resets the run memory.'); sayCls = ''; }
      if (d === 'part') { S.part(st); st.lost = {}; st.kept = {}; say = LL.t('One part: +1 in MW10, in MW50 and in the counter C0.'); sayCls = ''; }
      if (d === 'power') {
        if (st.on) { S.cut(st); Object.keys(st.lost).forEach((a) => (flash[a] = 1)); say = LL.t('No power. The outputs are off. Normal memory is gone: bits, words, TON times, edge memory. The retentive side still holds its values.'); sayCls = ''; }
        else {
          S.powerOn(st);
          if (st.selfStart) { say = LL.t('Power is back. M50.0 was still ON, so the motor started by itself. Nobody pressed START. Use normal memory for a run command, or tick the first-scan rung.'); sayCls = 'bad'; }
          else { say = `${LL.tf('Power is back. The first scan runs with SM0.1 on. Normal memory starts at 0: MW10 = 0. The retentive count is still {0}. The motor waits for START.', st.v.MW50)}`; sayCls = 'good'; }
        }
      }
      draw();
    });
    $('[data-first]').addEventListener('change', (e) => { st.firstRst = e.target.checked; say = st.firstRst ? LL.t('Now the first scan resets M50.0. Start the motor on M50.0 and cut the power again.') : LL.t('The first-scan rung is off.'); sayCls = ''; draw(); });
    let last = performance.now();
    let seen = false;
    (function loop(now) {
      if (box.isConnected) seen = true; else if (seen) return;
      const dt = Math.min(100, now - last); last = now;
      S.tick(st, dt); draw();
      requestAnimationFrame(loop);
    })(last);
  };
})(typeof window !== 'undefined' ? window : globalThis);
