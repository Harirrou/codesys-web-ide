/* PLC Start: timing charts.
 * A chart spec is { len (ms), cell (ms), in: { addr: [[on, off], ...] }, out: [addr], show: [timer], names: { addr: name } }.
 * LL.Timing.run(program, spec) plays the input signals into a PLC and records the outputs every 10 ms.
 * Two uses: "draw the chart" puzzles (LL.Timing.PUZZLES) and Lab tasks with `charts` (the test step "chart k").
 * The model is pure and tested in node; the drawing helpers return HTML strings. */
(function (G) {
  'use strict';
  const LL = (G.LL = G.LL || {});
  const DT = 10;
  const T = (LL.Timing = {});

  T.inAt = (spec, addr, t) => ((spec.in[addr] || []).some((p) => t >= p[0] && t < p[1]) ? 1 : 0);
  // play the chart into a program: one sample per scan (10 ms)
  T.run = function (prog, spec) {
    const n = Math.round(spec.len / DT), rows = {}, m = new LL.Machine(prog);
    const ins = Object.keys(spec.in), outs = spec.out, tim = spec.show || [];
    ins.concat(outs).forEach((a) => (rows[a] = new Uint8Array(n)));
    tim.forEach((a) => (rows[a] = new Float32Array(n)));
    for (let i = 0; i < n; i++) {
      const I = {}; ins.forEach((a) => { I[a] = T.inAt(spec, a, i * DT); rows[a][i] = I[a]; });
      m.setInputs(I); m.scan(DT);
      outs.forEach((a) => (rows[a][i] = m.read(a) ? 1 : 0));
      tim.forEach((a) => { const t = m.timers[+a.slice(1)]; rows[a][i] = t && t.pt ? Math.min(1, t.et / t.pt) : 0; });
      if (m.error) break;
    }
    return { n, rows, error: m.error || null };
  };
  T.cells = (arr, spec) => { const k = spec.cell / DT, out = []; for (let c = 0; c < spec.len / spec.cell; c++) out.push(arr[Math.floor(c * k + k / 2)] ? 1 : 0); return out; };
  // every cell has one clear value: no edge in its middle half
  T.clear = (arr, spec) => { const k = spec.cell / DT; for (let c = 0; c < spec.len / spec.cell; c++) { const a = Math.floor(c * k + k / 4), b = Math.floor(c * k + 3 * k / 4), v = arr[a]; for (let i = a; i <= b; i++) if (arr[i] !== v) return false; } return true; };
  // the wanted outputs of a chart, from the reference program (cached on the spec)
  T.expect = function (spec, text) { if (!spec._exp) spec._exp = T.run(LL.parseProgram(text), spec); return spec._exp; };
  // compare a run with the wanted one: a difference counts only where the wanted signal is steady (± tol ms)
  T.diff = function (spec, got, want, tol) {
    const w = Math.round((tol == null ? 150 : tol) / DT), bad = [];
    spec.out.forEach((a) => {
      const g = got.rows[a], e = want.rows[a];
      for (let i = 0; i < want.n; i++) {
        if (g[i] === e[i]) continue;
        let steady = true; for (let j = Math.max(0, i - w); j <= Math.min(want.n - 1, i + w); j++) if (e[j] !== e[i]) { steady = false; break; }
        if (steady) { bad.push({ a, i, t: i * DT, want: e[i] }); break; }
      }
    });
    return bad.sort((x, y) => x.i - y.i);
  };

  // ───────── puzzles: read the program, draw the output ─────────
  const P = (id, level, title, prog, len, inp, out, names, why, show) => ({ id, level, title, prog, spec: { len, cell: 500, in: inp, out, names, show: show || [] }, why });
  T.PUZZLES = [
    P('tm-no', 1, LL.t('One contact'), 'RUNG Lamp\nNO(I0.0) COIL(Q0.0)', 8000, { 'I0.0': [[1000, 3000], [5000, 6000]] }, ['Q0.0'], { 'I0.0': LL.t('Button'), 'Q0.0': LL.t('Lamp') },
      LL.t('A normally open contact passes power while its signal is 1. The lamp is a copy of the button.')),
    P('tm-nc', 1, LL.t('The other contact'), 'RUNG Lamp\nNC(I0.0) COIL(Q0.0)', 8000, { 'I0.0': [[1000, 3000], [5000, 6000]] }, ['Q0.0'], { 'I0.0': LL.t('Button'), 'Q0.0': LL.t('Lamp') },
      LL.t('A normally closed contact passes power while its signal is 0. The lamp is the opposite of the button. Note: it is ON from the first moment.')),
    P('tm-and', 1, LL.t('Two in a row'), 'RUNG Press\nNO(I0.0) NO(I0.1) COIL(Q0.0)', 8000, { 'I0.0': [[1000, 5000]], 'I0.1': [[3000, 7000]] }, ['Q0.0'], { 'I0.0': LL.t('Left hand'), 'I0.1': LL.t('Right hand'), 'Q0.0': LL.t('Press') },
      LL.t('Contacts in series are an AND. The output is ON only where both signals overlap.')),
    P('tm-or', 1, LL.t('Two ways, one lock'), 'RUNG Fan\nNO(I0.0) | NC(I0.2) COIL(Q0.0)\nNO(I0.1)', 9000, { 'I0.0': [[1000, 2500]], 'I0.1': [[2000, 5000], [7000, 8000]], 'I0.2': [[4000, 7500]] }, ['Q0.0'], { 'I0.0': LL.t('Switch A'), 'I0.1': LL.t('Switch B'), 'I0.2': LL.t('Door open'), 'Q0.0': LL.t('Fan') },
      LL.t('The branch is an OR: A or B. The NC contact after it is a lock: while "door open" is 1, nothing passes.')),
    P('tm-seal', 2, LL.t('Start, stop, memory'), 'RUNG Motor with seal-in\nNO(I0.0) | NC(I0.1) COIL(Q0.0)\nNO(Q0.0)', 10000, { 'I0.0': [[1000, 1500], [6000, 6500], [8000, 9000]], 'I0.1': [[4000, 4500], [8000, 9000]] }, ['Q0.0'], { 'I0.0': 'START', 'I0.1': LL.t('STOP signal'), 'Q0.0': LL.t('Motor') },
      LL.t('The output contact holds the rung after START is released. STOP opens the rung. When both are pressed, STOP wins: it is in series with everything.')),
    P('tm-setrst', 2, LL.t('Set and reset'), 'RUNG Set\nNO(I0.0) SET(Q0.0)\nRUNG Reset\nNO(I0.1) RST(Q0.0)', 10000, { 'I0.0': [[1000, 1500], [5000, 7500]], 'I0.1': [[3000, 3500], [6500, 9000]] }, ['Q0.0'], { 'I0.0': LL.t('ON button'), 'I0.1': LL.t('OFF button'), 'Q0.0': LL.t('Valve') },
      LL.t('SET switches on and stays on. RST switches off. When both are pressed, the lower rung wins, because it runs last in the scan. Here that is the reset.')),
    P('tm-double', 2, LL.t('Two rungs, one coil'), 'RUNG Lamp from switch A\nNO(I0.0) COIL(Q0.0)\nRUNG Lamp from switch B\nNO(I0.1) COIL(Q0.0)', 9000, { 'I0.0': [[1000, 4000], [6000, 7000]], 'I0.1': [[3000, 5000], [7500, 8500]] }, ['Q0.0'], { 'I0.0': LL.t('Switch A'), 'I0.1': LL.t('Switch B'), 'Q0.0': LL.t('Lamp') },
      LL.t('The double coil trap. Both rungs write the same coil in every scan, and the last one wins. Switch A does nothing at all: the lamp is a copy of switch B.')),
    P('tm-ton', 2, LL.t('On-delay'), 'RUNG Wait 2 s\nNO(I0.0) TON(T0,2s)\nRUNG Lamp\nNO(T0) COIL(Q0.0)', 8000, { 'I0.0': [[500, 2000], [3000, 7000]] }, ['Q0.0'], { 'I0.0': LL.t('Switch'), 'Q0.0': LL.t('Lamp') },
      LL.t('A TON counts while its input is 1. The first press is only 1.5 s: too short, and the time falls back to 0. The second one reaches 2 s. The lamp goes off at once when the switch goes off.'), ['T0']),
    P('tm-tof', 2, LL.t('Off-delay'), 'RUNG Stay 2 s longer\nNO(I0.0) TOF(T0,2s)\nRUNG Fan\nNO(T0) COIL(Q0.0)', 9000, { 'I0.0': [[1000, 2000], [5000, 5500]] }, ['Q0.0'], { 'I0.0': LL.t('Switch'), 'Q0.0': LL.t('Fan') },
      LL.t('A TOF switches on at once. It starts counting when the input goes off, and switches off 2 s later.')),
    P('tm-tp', 3, LL.t('Pulse'), 'RUNG A pulse of 1.5 s\nNO(I0.0) TP(T0,1500ms)\nRUNG Glue valve\nNO(T0) COIL(Q0.0)', 10000, { 'I0.0': [[1000, 1500], [2000, 2500], [5000, 9000]] }, ['Q0.0'], { 'I0.0': LL.t('Sensor'), 'Q0.0': LL.t('Glue valve') },
      LL.t('A TP gives a pulse of a fixed length. A second edge during the pulse is ignored. A long signal does not make the pulse longer.')),
    P('tm-edge', 3, LL.t('Start on the edge'), 'RUNG Motor: START must be pressed again\nP(I0.0) | NC(I0.1) COIL(Q0.0)\nNO(Q0.0)', 10000, { 'I0.0': [[1000, 6000], [7500, 8000]], 'I0.1': [[3000, 3500]] }, ['Q0.0'], { 'I0.0': 'START', 'I0.1': LL.t('STOP signal'), 'Q0.0': LL.t('Motor') },
      LL.t('A P contact is on for one scan when the signal goes from 0 to 1. START is still held after STOP, but there is no new edge: the motor stays off until START is pressed again.')),
    P('tm-toggle', 3, LL.t('One button, on and off'), 'RUNG One-scan pulse\nP(I0.0) COIL(M0.0)\nRUNG Flip the lamp\nNO(M0.0) NC(Q0.0) | COIL(Q0.0)\nNC(M0.0) NO(Q0.0)', 9000, { 'I0.0': [[1000, 1500], [3000, 4500], [6000, 6500], [7000, 7500]] }, ['Q0.0'], { 'I0.0': LL.t('Button'), 'Q0.0': LL.t('Lamp') },
      LL.t('Every press makes one pulse. With the pulse the lamp takes the opposite state; without it the lamp keeps its state. How long the button is held does not matter.')),
    P('tm-ctu', 3, LL.t('Count to three'), 'RUNG Count the parts\nNO(I0.0) CTU(C0,3)\nRUNG New box\nNO(I0.1) RST(C0)\nRUNG Box full\nNO(C0) COIL(Q0.0)', 9000, { 'I0.0': [[500, 1000], [1500, 2000], [2500, 3500], [6500, 7000]], 'I0.1': [[5000, 5500]] }, ['Q0.0'], { 'I0.0': LL.t('Part sensor'), 'I0.1': LL.t('New box'), 'Q0.0': LL.t('Box full') },
      LL.t('A CTU counts rising edges. At the third edge the counter is done, at the START of that pulse. The reset clears it. One part after the reset is only 1 of 3.')),
    P('tm-rto', 3, LL.t('The timer that remembers'), 'RUNG Run time\nNO(I0.0) RTO(T0,3s)\nRUNG Service lamp\nNO(T0) COIL(Q0.0)\nRUNG Service done\nNO(I0.1) RST(T0)', 9000, { 'I0.0': [[500, 2000], [3000, 5500]], 'I0.1': [[7000, 7500]] }, ['Q0.0'], { 'I0.0': LL.t('Motor runs'), 'I0.1': LL.t('Service done'), 'Q0.0': LL.t('Service lamp') },
      LL.t('An RTO keeps its time when the input goes off. 1.5 s from the first run plus 1.5 s of the second run make 3 s. It stays done until it is reset.'), ['T0']),
    P('tm-onoff', 3, LL.t('Late on, late off'), 'RUNG On-delay 1 s\nNO(I0.0) TON(T0,1s)\nRUNG Off-delay 2 s\nNO(T0) TOF(T1,2s)\nRUNG Heater\nNO(T1) COIL(Q0.0)', 9000, { 'I0.0': [[1000, 3000], [6000, 6500]] }, ['Q0.0'], { 'I0.0': LL.t('Flow switch'), 'Q0.0': LL.t('Heater') },
      LL.t('Two timers in a row. The TON hides short signals (the second one is only 0.5 s). The TOF keeps the output 2 s after the TON drops.')),
    P('tm-blink', 4, LL.t('The flasher'), 'RUNG Off time\nNO(I0.0) NC(T1) TON(T0,1s)\nRUNG On time\nNO(T0) TON(T1,1s)\nRUNG Lamp\nNO(T0) COIL(Q0.0)', 9000, { 'I0.0': [[1000, 7500]] }, ['Q0.0'], { 'I0.0': LL.t('Alarm'), 'Q0.0': LL.t('Lamp') },
      LL.t('Two timers that reset each other. T0 waits 1 s (lamp off), then T1 waits 1 s (lamp on), then T1 resets T0 and it starts again. The lamp starts with OFF.'), ['T0', 'T1']),
    P('tm-lock', 4, LL.t('Forward and reverse'), 'RUNG Forward\nNO(I0.0) | NC(I0.2) NC(Q0.1) COIL(Q0.0)\nNO(Q0.0)\nRUNG Reverse\nNO(I0.1) | NC(I0.2) NC(Q0.0) COIL(Q0.1)\nNO(Q0.1)', 9000, { 'I0.0': [[1000, 1500], [7000, 7500]], 'I0.1': [[2500, 3000], [5500, 6000]], 'I0.2': [[4000, 4500]] }, ['Q0.0', 'Q0.1'], { 'I0.0': 'FWD', 'I0.1': 'REV', 'I0.2': LL.t('STOP signal'), 'Q0.0': 'Forward', 'Q0.1': 'Reverse' },
      LL.t('Each direction has the other one as an NC contact: an interlock. While one runs, the button of the other does nothing. You must stop first.')),
    P('tm-stardelta', 4, LL.t('Star, then delta'), 'RUNG Main contactor\nNO(I0.0) | NC(I0.1) COIL(Q0.0)\nNO(Q0.0)\nRUNG Star time\nNO(Q0.0) TON(T0,3s)\nRUNG Star\nNO(Q0.0) NC(T0) COIL(Q0.1)\nRUNG Delta\nNO(T0) NC(Q0.1) COIL(Q0.2)', 9000, { 'I0.0': [[1000, 1500]], 'I0.1': [[7000, 7500]] }, ['Q0.0', 'Q0.1', 'Q0.2'], { 'I0.0': 'START', 'I0.1': LL.t('STOP signal'), 'Q0.0': LL.t('Main'), 'Q0.1': LL.t('Star'), 'Q0.2': LL.t('Delta') },
      LL.t('Main and star come on together. After 3 s the timer opens star and closes delta. Star and delta are never on together. STOP drops everything.'), ['T0']),
  ];
  T.PZ_BY_ID = {}; T.PUZZLES.forEach((p) => (T.PZ_BY_ID[p.id] = p));
  T.answer = (p) => p._ans || (p._ans = T.run(LL.parseProgram(p.prog), p.spec));

  // ───────── drawing (HTML strings) ─────────
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // one signal as an SVG that stretches to the row: a step line, filled where it is high
  T.track = function (arr, n, kind, bad) {
    let d = '', fill = '', prev = -1, x0 = 0;
    for (let i = 0; i <= n; i++) {
      const v = i < n ? (arr[i] ? 1 : 0) : -2;
      if (v !== prev) {
        if (prev === 1) fill += `M${x0} 17V4H${i}V17Z`;
        if (i < n) { d += (i === 0 ? `M0 ${v ? 4 : 17}` : `H${i}V${v ? 4 : 17}`); }
        x0 = i; prev = v;
      }
    }
    d += `H${n}`;
    const marks = (bad || []).map((b) => `<rect x="${b[0]}" y="0" width="${Math.max(1, b[1] - b[0])}" height="21" class="tm-bad"/>`).join('');
    return `<svg class="tm-svg ${kind}" viewBox="0 0 ${n} 21" preserveAspectRatio="none" aria-hidden="true">${marks}<path class="tm-fill" d="${fill}"/><path class="tm-line" d="${d}" vector-effect="non-scaling-stroke"/></svg>`;
  };
  T.ramp = function (arr, n) {
    let d = ''; const step = Math.max(1, Math.round(n / 300));
    for (let i = 0; i < n; i += step) d += (i ? 'L' : 'M') + i + ' ' + (17 - 13 * arr[i]).toFixed(1);
    return `<svg class="tm-svg ramp" viewBox="0 0 ${n} 21" preserveAspectRatio="none" aria-hidden="true"><path class="tm-line" d="${d}" vector-effect="non-scaling-stroke"/></svg>`;
  };
  T.grid = (spec) => { const s = spec.len / 1000; let g = ''; for (let k = 1; k < s; k++) g += `<i style="left:${(k / s * 100).toFixed(3)}%"></i>`; return `<span class="tm-grid" aria-hidden="true">${g}</span>`; };
  T.axis = (spec) => { const s = spec.len / 1000, st = s > 10 ? 2 : 1; let g = ''; for (let k = 0; k <= s; k += st) g += `<i${k === s ? ' class="end"' : ''} style="left:${(k / s * 100).toFixed(3)}%">${k}</i>`; return `<div class="tm-row tm-ax"><div class="tm-lab"><small>seconds</small></div><div class="tm-trk tm-axis">${g}</div></div>`; };
  T.row = function (spec, addr, cls, tag, inner) {
    const nm = (spec.names && spec.names[addr]) || '';
    return `<div class="tm-row ${cls}"><div class="tm-lab"><code>${esc(addr)}</code><span>${esc(nm)}</span>${tag ? `<em>${esc(tag)}</em>` : ''}</div><div class="tm-trk">${T.grid(spec)}${inner}</div></div>`;
  };
  // stretches where two signals differ (in samples), merged
  T.spans = function (a, b, n) { const out = []; let s = -1; for (let i = 0; i <= n; i++) { const df = i < n && a[i] !== b[i]; if (df && s < 0) s = i; if (!df && s >= 0) { out.push([s, i]); s = -1; } } return out; };
  // a finished chart: inputs, wanted outputs and (when given) the outputs of the learner's program under them
  T.chartHtml = function (spec, want, got, title, wantTag) {
    const n = want.n; let h = `<div class="tm-chart">${title ? `<div class="tm-title">${esc(title)}</div>` : ''}`;
    Object.keys(spec.in).forEach((a) => (h += T.row(spec, a, 'in', LL.t('input'), T.track(want.rows[a], n, 'in'))));
    (spec.show || []).forEach((a) => (h += T.row(Object.assign({}, spec, { names: { [a]: LL.t('time') } }), a, 'ramp', LL.t('timer'), T.ramp(want.rows[a], n))));
    spec.out.forEach((a) => {
      h += T.row(spec, a, 'want', wantTag || LL.t('wanted'), T.track(want.rows[a], n, 'want'));
      if (got) { const sp = T.spans(got.rows[a], want.rows[a], n).filter((s) => s[1] - s[0] > 15); h += T.row(spec, a, 'got' + (sp.length ? ' off' : ' same'), sp.length ? LL.t('yours: different') : LL.t('yours: the same'), T.track(got.rows[a], n, 'got', sp)); }
    });
    return h + T.axis(spec) + '</div>';
  };
  // the charts of a Lab task (ch.charts), with the learner's program when it is given
  T.taskHtml = function (ch, prog) {
    return ch.charts.map((sp, k) => {
      const want = T.expect(sp, ch.solution); let got = null;
      if (prog) { try { got = T.run(prog, sp); } catch (e) { got = null; } }
      return T.chartHtml(sp, want, got, `${LL.t('Chart')} ${k + 1}${sp.title ? ': ' + sp.title : ''}`);
    }).join('');
  };

  // lesson widget [[hw:tchart]]: the same input signal through each instruction: its "fingerprint"
  T.PRINTS = [
    ['TON', LL.t('On-delay'), 'NO(I0.0) TON(T0,2s)\nNO(T0) COIL(Q0.0)', LL.t('Late on, off at once. A signal shorter than the time gives nothing.')],
    ['TOF', LL.t('Off-delay'), 'NO(I0.0) TOF(T0,2s)\nNO(T0) COIL(Q0.0)', LL.t('On at once, late off. Even a short signal gives the full after-time.')],
    ['TP', LL.t('Pulse'), 'NO(I0.0) TP(T0,2s)\nNO(T0) COIL(Q0.0)', LL.t('Every start gives the same length. The length of the input does not matter.')],
    ['RTO', LL.t('Retentive timer'), 'NO(I0.0) RTO(T0,3s)\nNO(T0) COIL(Q0.0)', LL.t('The time adds up over several signals. The output stays on until a reset.')],
    ['SET', LL.t('Latch'), 'NO(I0.0) SET(Q0.0)', LL.t('On at the first signal, and it stays on. Only a reset from somewhere else ends it.')],
    ['CTU', LL.t('Counter'), 'NO(I0.0) CTU(C0,3)\nNO(C0) COIL(Q0.0)', LL.t('On at the start of the third signal. Count the rising edges.')],
    [LL.t('Toggle'), LL.t('Flip on each edge'), 'P(I0.0) COIL(M0.0)\nNO(M0.0) NC(Q0.0) | COIL(Q0.0)\nNC(M0.0) NO(Q0.0)', LL.t('Each rising edge changes the output. Two signals give one output pulse.')],
  ];
  T.PRINT_SPEC = { len: 13000, cell: 500, in: { 'I0.0': [[1000, 1500], [4000, 7000], [10000, 10500]] }, out: ['Q0.0'], names: { 'I0.0': 'Input', 'Q0.0': 'Output' } };
  if (typeof document === 'undefined') return;
  LL.HW = LL.HW || {};
  LL.HW.tchart = function (ph) {
    const box = document.createElement('div'); box.className = 'hw-box hw-tchart';
    let cur = 0;
    function draw() {
      const p = T.PRINTS[cur], spec = Object.assign({}, T.PRINT_SPEC, { show: /T\(|TON|TOF|TP\(|RTO/.test(p[2]) ? ['T0'] : [] });
      const run = T.run(LL.parseProgram('RUNG\n' + p[2].split('\n').slice(0, 1).join('\n') + (p[2].includes('\n') ? '\nRUNG\n' + p[2].split('\n').slice(1).join('\n') : '')), spec);
      box.innerHTML = `<div class="tm-pick" role="radiogroup" aria-label="Instruction">${T.PRINTS.map((x, k) => `<button type="button" role="radio" aria-checked="${k === cur}" class="${k === cur ? 'on' : ''}" data-k="${k}">${esc(x[0])}</button>`).join('')}</div>
        <p class="tm-how"><b>${esc(p[1])}.</b> ${esc(p[3])}</p>${T.chartHtml(spec, run, null, '', LL.t('output'))}`;
    }
    box.addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (b) { cur = +b.dataset.k; draw(); } });
    ph.replaceWith(box); draw();
  };
})(typeof window !== 'undefined' ? window : globalThis);
