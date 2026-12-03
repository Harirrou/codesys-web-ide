/* PLC Start — virtual machines ("plants") that the ladder program controls.
 * Each plant: inputs (operator devices + sensors), outputs (actuators),
 * actions (things that happen in the world), init(), step() physics, draw().
 * Input kinds: pb = push button wired NO, pbnc = push button wired NC
 * (reads 1 until pressed), sw = maintained switch, sensor = driven by the plant.
 */
(function (G) {
  'use strict';
  const LL = (G.LL = G.LL || {});
  const P = (LL.Plants = {});

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  function devices(plant, ctrl) {
    const o = {};
    plant.inputs.forEach((i) => {
      const on = !!ctrl[i.addr];
      if (i.kind === 'pb' || i.kind === 'sw') o[i.addr] = on ? 1 : 0;
      else if (i.kind === 'pbnc') o[i.addr] = on ? 0 : 1;
      else if (i.kind === 'ana') o[i.addr] = ctrl[i.addr] == null ? (i.value == null ? 0 : i.value) : +ctrl[i.addr];
      else if (i.kind === 'hmi') o[i.addr] = on ? 1 : 0;
      else if (i.kind === 'sel3') { const v = ctrl[i.addr] === undefined ? i.def || 0 : +ctrl[i.addr]; o[i.addr] = v === 1 ? 1 : 0; o[i.addr2] = v === 2 ? 1 : 0; }
    });
    return o;
  }
  LL.plantDevices = devices;

  /* Field faults for fault-finding exercises (a list of {kind, addr, addr2}):
   * in-stuck0 / in-stuck1: an input never changes (broken cable, sensor stuck);
   * in-invert: an input reads the opposite (NO wired instead of NC);
   * swap: two input wires swapped; out-dead: an output never reaches its actuator;
   * out-swap: two output wires swapped at the terminals. */
  LL.faultIn = function (I, faults) {
    (faults || []).forEach((f) => {
      if (f.kind === 'in-stuck0') I[f.addr] = 0;
      else if (f.kind === 'in-stuck1') I[f.addr] = 1;
      else if (f.kind === 'in-invert') I[f.addr] = I[f.addr] ? 0 : 1;
      else if (f.kind === 'swap') { const t = I[f.addr]; I[f.addr] = I[f.addr2]; I[f.addr2] = t; }
    });
    return I;
  };
  LL.faultOut = function (Q, faults) {
    (faults || []).forEach((f) => { if (f.kind === 'out-dead') Q[f.addr] = 0; else if (f.kind === 'out-swap') { Q = Object.assign({}, Q); const t = Q[f.addr]; Q[f.addr] = Q[f.addr2]; Q[f.addr2] = t; } });
    return Q;
  };

  // ───────────── drawing helpers (logical canvas 640 × 360) ─────────────
  const D = (LL.Draw = {});
  D.rr = function (c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  };
  D.text = function (c, s, x, y, o) {
    o = o || {};
    c.font = (o.weight || 500) + ' ' + (o.size || 12) + 'px ' + (o.mono ? 'var(--mono-stack, ui-monospace, monospace)' : 'system-ui, sans-serif');
    if (o.mono) c.font = (o.weight || 500) + ' ' + (o.size || 12) + 'px "IBM Plex Mono", ui-monospace, monospace';
    else c.font = (o.weight || 500) + ' ' + (o.size || 12) + 'px "IBM Plex Sans", system-ui, sans-serif';
    c.fillStyle = o.color || '#000';
    c.textAlign = o.align || 'center';
    c.textBaseline = o.base || 'middle';
    c.fillText(s, x, y);
  };
  D.lamp = function (c, th, x, y, r, on, color, label, sub) {
    const col = th[color] || color;
    if (on) {
      const g = c.createRadialGradient(x, y, 0, x, y, r * 2.4);
      g.addColorStop(0, col + 'aa'); g.addColorStop(1, col + '00');
      c.fillStyle = g; c.beginPath(); c.arc(x, y, r * 2.4, 0, 7); c.fill();
    }
    c.fillStyle = th.bezel; c.beginPath(); c.arc(x, y, r + 4, 0, 7); c.fill();
    c.fillStyle = on ? col : th.lampOff; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
    if (on) { c.fillStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.arc(x - r * 0.3, y - r * 0.35, r * 0.3, 0, 7); c.fill(); }
    if (label) D.text(c, label, x, y + r + 14, { size: 11, weight: 600, color: th.ink });
    if (sub) D.text(c, sub, x, y + r + 27, { size: 10, mono: true, color: th.muted });
  };
  D.sensorDot = function (c, th, x, y, on, label, align) {
    c.fillStyle = th.bezel; D.rr(c, x - 7, y - 7, 14, 14, 3); c.fill();
    c.fillStyle = on ? th.red : th.lampOff; c.beginPath(); c.arc(x, y, 4.5, 0, 7); c.fill();
    if (label) D.text(c, label, x + (align === 'left' ? -12 : 12), y, { size: 10, mono: true, color: th.muted, align: align === 'left' ? 'right' : 'left' });
  };
  D.tag = function (c, th, x, y, s, on) {
    c.font = '600 10px "IBM Plex Mono", ui-monospace, monospace';
    const w = c.measureText(s).width + 10;
    c.fillStyle = on ? th.on : th.chip; D.rr(c, x - w / 2, y - 8, w, 16, 4); c.fill();
    D.text(c, s, x, y + 0.5, { size: 10, mono: true, weight: 600, color: on ? th.onInk : th.muted });
  };
  D.pipe = function (c, th, pts, flowing, t) {
    c.lineCap = 'round'; c.lineJoin = 'round';
    c.strokeStyle = th.metalDark; c.lineWidth = 10; c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.stroke();
    c.strokeStyle = flowing ? th.water : th.pipe; c.lineWidth = 6; c.stroke();
    if (flowing) { c.setLineDash([6, 10]); c.lineDashOffset = -t * 0.06; c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = 2; c.stroke(); c.setLineDash([]); }
  };
  D.contactor = function (c, th, x, y, label, on, sub) {
    c.fillStyle = th.panel2; D.rr(c, x - 26, y - 22, 52, 44, 6); c.fill();
    c.strokeStyle = on ? th.on : th.line; c.lineWidth = 2; c.stroke();
    D.text(c, label, x, y - 6, { size: 13, weight: 700, color: th.ink });
    D.text(c, on ? 'CLOSED' : 'open', x, y + 10, { size: 9, mono: true, weight: 600, color: on ? th.on : th.muted });
    if (sub) D.text(c, sub, x, y + 34, { size: 10, color: th.muted });
  };
  D.fault = function (c, th, msg) {
    if (!msg) return;
    c.fillStyle = th.red; D.rr(c, 20, 300, 600, 44, 8); c.fill();
    D.text(c, msg, 320, 322, { size: 13, weight: 700, color: '#fff' });
  };

  // ───────────────────────── trainer panel ─────────────────────────
  P.panel = {
    id: 'panel', name: LL.t('Trainer panel'), blurb: LL.t('Push buttons, switches and 8 pilot lamps. The simplest test bench.'),
    inputs: [
      { addr: 'I0.0', name: 'PB1', kind: 'pb', color: 'green' },
      { addr: 'I0.1', name: 'PB2', kind: 'pb', color: 'green' },
      { addr: 'I0.2', name: 'PB3', kind: 'pb', color: 'black' },
      { addr: 'I0.3', name: 'STOP', kind: 'pbnc', color: 'red' },
      { addr: 'I0.4', name: 'SW1', kind: 'sw' },
      { addr: 'I0.5', name: 'SW2', kind: 'sw' },
      { addr: 'I0.6', name: 'SW3', kind: 'sw' },
      { addr: 'I0.7', name: 'SW4', kind: 'sw' },
    ],
    outputs: ['green', 'green', 'amber', 'amber', 'red', 'red', 'blue', 'white'].map((col, i) => ({ addr: 'Q0.' + i, name: 'L' + (i + 1), color: col })),
    actions: [],
    init() { return { t: 0 }; },
    step(st, ctrl, Q, dt) { st.t += dt; return devices(this, ctrl); },
    draw(c, st, th, Q, I, tags) {
      c.fillStyle = th.panel; D.rr(c, 16, 16, 608, 328, 14); c.fill();
      c.strokeStyle = th.line; c.lineWidth = 1; c.stroke();
      D.text(c, LL.t('PILOT LAMPS'), 40, 40, { size: 10, weight: 700, color: th.muted, align: 'left' });
      this.outputs.forEach((o, i) => {
        const x = 70 + i * 71;
        D.lamp(c, th, x, 88, 18, !!Q[o.addr], o.color, (tags && tags[o.addr]) || o.name, o.addr);
      });
      D.text(c, LL.t('OPERATOR DEVICES'), 40, 172, { size: 10, weight: 700, color: th.muted, align: 'left' });
      this.inputs.forEach((d, i) => {
        const x = 70 + i * 71, y = 222, pressed = d.kind === 'sw' ? !!I[d.addr] : d.kind === 'pbnc' ? !I[d.addr] : !!I[d.addr];
        if (d.kind === 'sw') {
          c.fillStyle = th.bezel; c.beginPath(); c.arc(x, y, 20, 0, 7); c.fill();
          c.save(); c.translate(x, y); c.rotate(pressed ? 0.6 : -0.6);
          c.fillStyle = th.knob; D.rr(c, -5, -18, 10, 36, 4); c.fill(); c.restore();
          D.text(c, pressed ? 'ON' : 'OFF', x, y - 30, { size: 9, mono: true, weight: 700, color: pressed ? th.on : th.muted });
        } else {
          const col = d.color === 'red' ? th.red : d.color === 'black' ? th.knob : th.green;
          c.fillStyle = th.bezel; c.beginPath(); c.arc(x, y, 21, 0, 7); c.fill();
          c.fillStyle = col; c.beginPath(); c.arc(x, y, pressed ? 13 : 16, 0, 7); c.fill();
          D.text(c, d.kind === 'pbnc' ? 'NC' : 'NO', x, y - 32, { size: 9, mono: true, weight: 700, color: th.muted });
        }
        D.text(c, (tags && tags[d.addr]) || d.name, x, y + 36, { size: 11, weight: 600, color: th.ink });
        D.tag(c, th, x, y + 54, d.addr + '=' + (I[d.addr] ? 1 : 0), !!I[d.addr]);
      });
    },
  };

  // ───────────────────────── reversing motor ─────────────────────────
  P.motor = {
    id: 'motor', name: LL.t('Reversing motor'), blurb: LL.t('A 3-phase motor with forward (K1) and reverse (K2) contactors and a thermal overload relay.'),
    inputs: [
      { addr: 'I0.0', name: 'FWD', kind: 'pb', color: 'green' },
      { addr: 'I0.1', name: 'REV', kind: 'pb', color: 'green' },
      { addr: 'I0.2', name: 'STOP', kind: 'pbnc', color: 'red' },
      { addr: 'I0.3', name: LL.t('OL ok'), kind: 'sensor', note: LL.t('Overload relay NC contact: 1 = healthy, 0 = tripped') },
    ],
    outputs: [
      { addr: 'Q0.0', name: LL.t('K1 Forward'), color: 'green' },
      { addr: 'Q0.1', name: LL.t('K2 Reverse'), color: 'blue' },
      { addr: 'Q0.2', name: LL.t('Run lamp'), color: 'green' },
      { addr: 'Q0.3', name: LL.t('Fault lamp'), color: 'red' },
    ],
    actions: [{ id: 'trip', label: LL.t('Trip overload'), toggle: true, run(st) { st.tripped = !st.tripped; } }],
    init() { return { speed: 0, ang: 0, tripped: false, fault: null, t: 0 }; },
    step(st, ctrl, Q, dt) {
      st.t += dt;
      const k1 = Q['Q0.0'], k2 = Q['Q0.1'];
      if (k1 && k2) st.fault = st.fault || LL.t('Short circuit: K1 and K2 closed together.');
      const target = st.fault || st.tripped ? 0 : k1 && !k2 ? 1 : k2 && !k1 ? -1 : 0;
      st.speed += (target - st.speed) * Math.min(1, (dt / 1000) * 2.2);
      st.ang += st.speed * dt * 0.012;
      const o = devices(this, ctrl);
      o['I0.3'] = st.tripped ? 0 : 1;
      return o;
    },
    draw(c, st, th, Q) {
      const k1 = !!Q['Q0.0'], k2 = !!Q['Q0.1'];
      // supply lines
      ['L1', 'L2', 'L3'].forEach((l, i) => {
        const y = 40 + i * 12;
        c.strokeStyle = th.line; c.lineWidth = 2; c.beginPath(); c.moveTo(40, y); c.lineTo(330, y); c.stroke();
        D.text(c, l, 28, y, { size: 9, mono: true, color: th.muted });
      });
      c.strokeStyle = th.line; c.lineWidth = 2;
      [[120, k1], [230, k2]].forEach(([x, on]) => { c.strokeStyle = on ? th.on : th.line; c.beginPath(); c.moveTo(x, 64); c.lineTo(x, 108); c.stroke(); });
      D.contactor(c, th, 120, 130, 'K1', k1, LL.t('Forward Q0.0'));
      D.contactor(c, th, 230, 130, 'K2', k2, LL.t('Reverse Q0.1'));
      c.strokeStyle = k1 || k2 ? th.on : th.line;
      c.beginPath(); c.moveTo(120, 152); c.lineTo(120, 190); c.lineTo(330, 190); c.moveTo(230, 152); c.lineTo(230, 190); c.stroke();
      if (k2) { D.text(c, LL.t('⇄ L1/L3 swapped'), 230, 205, { size: 9, mono: true, color: th.blue }); }
      // OL relay
      c.fillStyle = th.panel2; D.rr(c, 330, 166, 70, 48, 6); c.fill(); c.strokeStyle = st.tripped ? th.red : th.line; c.stroke();
      D.text(c, 'OL', 365, 182, { size: 13, weight: 700, color: th.ink });
      D.text(c, st.tripped ? 'TRIPPED' : 'I0.3 = 1', 365, 199, { size: 9, mono: true, weight: 600, color: st.tripped ? th.red : th.muted });
      c.strokeStyle = th.line; c.beginPath(); c.moveTo(400, 190); c.lineTo(440, 190); c.stroke();
      // motor
      const mx = 510, my = 160;
      c.fillStyle = th.metal; D.rr(c, mx - 70, my - 55, 120, 110, 12); c.fill();
      for (let i = 0; i < 7; i++) { c.fillStyle = th.metalDark; c.fillRect(mx - 62 + i * 16, my - 55, 6, 110); }
      c.fillStyle = th.metalDark; c.fillRect(mx + 50, my - 8, 40, 16);
      c.save(); c.translate(mx + 92, my); c.rotate(st.ang);
      c.fillStyle = th.amber; for (let i = 0; i < 4; i++) { c.rotate(Math.PI / 2); D.rr(c, -4, 0, 8, 34, 4); c.fill(); }
      c.restore();
      c.fillStyle = th.bezel; c.beginPath(); c.arc(mx + 92, my, 6, 0, 7); c.fill();
      D.text(c, 'M 3~', mx - 10, my + 72, { size: 12, weight: 700, color: th.ink });
      const rpm = Math.round(Math.abs(st.speed) * 1450);
      D.text(c, (st.speed > 0.02 ? '↻ FWD ' : st.speed < -0.02 ? '↺ REV ' : '') + rpm + ' rpm', mx - 10, my + 90, { size: 11, mono: true, color: th.muted });
      D.lamp(c, th, 80, 260, 11, !!Q['Q0.2'], 'green', LL.t('Run'), 'Q0.2');
      D.lamp(c, th, 150, 260, 11, !!Q['Q0.3'], 'red', LL.t('Fault'), 'Q0.3');
      D.fault(c, th, st.fault);
    },
  };

  // ───────────────────────── conveyor ─────────────────────────
  P.conveyor = {
    id: 'conveyor', name: LL.t('Box conveyor'), blurb: LL.t('A belt conveyor with a photo-eye that sees boxes passing. Boxes drop into a bin at the end.'),
    inputs: [
      { addr: 'I0.0', name: 'START', kind: 'pb', color: 'green' },
      { addr: 'I0.1', name: 'STOP', kind: 'pbnc', color: 'red' },
      { addr: 'I0.2', name: LL.t('Photo-eye'), kind: 'sensor', note: LL.t('1 while a box blocks the light beam') },
    ],
    outputs: [
      { addr: 'Q0.0', name: LL.t('Belt motor'), color: 'green' },
      { addr: 'Q0.1', name: LL.t('Batch done'), color: 'amber' },
      { addr: 'Q0.2', name: LL.t('Feeder'), color: 'blue' },
    ],
    actions: [{ id: 'box', label: LL.t('Drop a box'), run(st) { if (!st.boxes.some((b) => b.x < 0.16)) st.boxes.push({ x: 0.05, h: 0.8 + Math.random() * 0.4 }); } }],
    init() { return { boxes: [], off: 0, bin: 0, feedT: 0, t: 0 }; },
    step(st, ctrl, Q, dt) {
      st.t += dt;
      const run = Q['Q0.0'];
      if (Q['Q0.2']) { st.feedT += dt; if (st.feedT >= 1500) { st.feedT = 0; this.actions[0].run(st); } } else st.feedT = 1500;
      if (run) {
        const v = 0.25 * dt / 1000;
        st.off += v;
        st.boxes.forEach((b) => (b.x += v));
        const before = st.boxes.length;
        st.boxes = st.boxes.filter((b) => b.x < 1.04);
        st.bin += before - st.boxes.length;
      }
      const o = devices(this, ctrl);
      o['I0.2'] = st.boxes.some((b) => Math.abs(b.x - 0.7) < 0.045) ? 1 : 0;
      return o;
    },
    draw(c, st, th, Q, I) {
      const x0 = 50, x1 = 540, y = 200, L = x1 - x0;
      // belt
      c.fillStyle = th.metalDark; D.rr(c, x0 - 18, y, L + 36, 26, 13); c.fill();
      c.strokeStyle = th.pipe; c.lineWidth = 2;
      for (let i = 0; i < 30; i++) { const xx = x0 + (((i / 30) + st.off) % 1) * L; c.beginPath(); c.moveTo(xx, y + 3); c.lineTo(xx - 6, y + 23); c.stroke(); }
      [x0, x1].forEach((xx) => { c.fillStyle = Q['Q0.0'] ? th.on : th.metal; c.beginPath(); c.arc(xx, y + 13, 10, 0, 7); c.fill(); });
      // legs
      c.fillStyle = th.metal; [x0 + 20, x1 - 20, (x0 + x1) / 2].forEach((xx) => c.fillRect(xx - 4, y + 26, 8, 60));
      // photo eye
      const px = x0 + 0.7 * L;
      c.fillStyle = th.bezel; D.rr(c, px - 9, y - 96, 18, 24, 4); c.fill();
      c.strokeStyle = I['I0.2'] ? th.red : 'rgba(239,68,68,.35)'; c.lineWidth = 2; c.setLineDash([4, 4]);
      c.beginPath(); c.moveTo(px, y - 72); c.lineTo(px, y); c.stroke(); c.setLineDash([]);
      D.sensorDot(c, th, px + 22, y - 84, !!I['I0.2'], LL.t('I0.2 photo-eye'));
      // boxes
      st.boxes.forEach((b) => {
        const bx = x0 + b.x * L, bw = 0.08 * L, bh = 34 * b.h;
        c.fillStyle = th.box; D.rr(c, bx - bw / 2, y - bh, bw, bh, 3); c.fill();
        c.strokeStyle = th.boxEdge; c.lineWidth = 1.5; c.stroke();
        c.beginPath(); c.moveTo(bx - bw / 2, y - bh + 8); c.lineTo(bx + bw / 2, y - bh + 8); c.stroke();
      });
      // bin
      c.fillStyle = th.panel2; D.rr(c, x1 + 30, y + 30, 64, 60, 6); c.fill(); c.strokeStyle = th.line; c.stroke();
      D.text(c, String(st.bin), x1 + 62, y + 56, { size: 22, weight: 700, color: th.ink });
      D.text(c, LL.t('in bin'), x1 + 62, y + 78, { size: 10, color: th.muted });
      D.text(c, Q['Q0.0'] ? 'BELT RUNNING  →' : LL.t('belt stopped'), x0, y + 50, { size: 11, mono: true, weight: 600, color: Q['Q0.0'] ? th.on : th.muted, align: 'left' });
      D.lamp(c, th, 80, 60, 12, !!Q['Q0.1'], 'amber', LL.t('Batch done'), 'Q0.1');
      D.lamp(c, th, 180, 60, 12, !!Q['Q0.2'], 'blue', LL.t('Feeder'), 'Q0.2');
      D.lamp(c, th, 280, 60, 12, !!Q['Q0.0'], 'green', LL.t('Motor'), 'Q0.0');
    },
  };

  // ───────────────────────── tank ─────────────────────────
  P.tank = {
    id: 'tank', name: LL.t('Water tank'), blurb: LL.t('A tank with a fill pump, drain valve, mixer and two level switches (low 20 %, high 80 %).'),
    inputs: [
      { addr: 'I0.0', name: 'START', kind: 'pb', color: 'green' },
      { addr: 'I0.1', name: 'STOP', kind: 'pbnc', color: 'red' },
      { addr: 'I0.2', name: LL.t('Low level'), kind: 'sensor', note: LL.t('1 while water is above 20 %') },
      { addr: 'I0.3', name: LL.t('High level'), kind: 'sensor', note: LL.t('1 while water is above 80 %') },
    ],
    outputs: [
      { addr: 'Q0.0', name: LL.t('Fill pump'), color: 'green' },
      { addr: 'Q0.1', name: LL.t('Drain valve'), color: 'blue' },
      { addr: 'Q0.2', name: LL.t('Mixer'), color: 'amber' },
      { addr: 'Q0.3', name: LL.t('Alarm'), color: 'red' },
    ],
    actions: [{ id: 'demand', label: LL.t('Consumer demand'), toggle: true, run(st) { st.demand = !st.demand; } }],
    init() { return { level: 0.1, demand: false, ang: 0, t: 0, fault: null }; },
    step(st, ctrl, Q, dt) {
      st.t += dt;
      const s = dt / 1000;
      st.level += ((Q['Q0.0'] ? 0.1 : 0) - (Q['Q0.1'] ? 0.12 : 0) - (st.demand ? 0.04 : 0)) * s;
      if (st.level >= 1) { st.level = 1; if (Q['Q0.0']) st.fault = st.fault || LL.t('Tank overflowed: the pump kept running when it was full.'); }
      st.level = clamp(st.level, 0, 1);
      if (Q['Q0.2']) st.ang += dt * 0.012;
      const o = devices(this, ctrl);
      o['I0.2'] = st.level > 0.2 ? 1 : 0;
      o['I0.3'] = st.level > 0.8 ? 1 : 0;
      return o;
    },
    draw(c, st, th, Q, I) {
      const tx = 250, ty = 50, tw = 170, tb = 270, th_ = tb - ty;
      // liquid
      c.fillStyle = th.water; c.globalAlpha = 0.85;
      const ly = tb - st.level * th_;
      c.beginPath(); c.moveTo(tx, ly);
      for (let x = 0; x <= tw; x += 10) c.lineTo(tx + x, ly + Math.sin(x / 18 + st.t / 300) * (Q['Q0.2'] ? 3 : 1));
      c.lineTo(tx + tw, tb); c.lineTo(tx, tb); c.closePath(); c.fill(); c.globalAlpha = 1;
      c.strokeStyle = th.ink; c.lineWidth = 3; c.beginPath(); c.moveTo(tx, ty); c.lineTo(tx, tb); c.lineTo(tx + tw, tb); c.lineTo(tx + tw, ty); c.stroke();
      // scale
      for (let i = 0; i <= 10; i++) { const y = tb - (i / 10) * th_; c.strokeStyle = th.line; c.lineWidth = 1; c.beginPath(); c.moveTo(tx + tw, y); c.lineTo(tx + tw + (i % 5 ? 5 : 10), y); c.stroke(); }
      D.text(c, Math.round(st.level * 100) + ' %', tx + tw / 2, ty - 16, { size: 14, weight: 700, mono: true, color: th.ink });
      // level switches
      D.sensorDot(c, th, tx + tw + 24, tb - 0.8 * th_, !!I['I0.3'], LL.t('I0.3 high 80%'));
      D.sensorDot(c, th, tx + tw + 24, tb - 0.2 * th_, !!I['I0.2'], LL.t('I0.2 low 20%'));
      // mixer
      c.strokeStyle = th.metalDark; c.lineWidth = 4; c.beginPath(); c.moveTo(tx + tw / 2, ty - 4); c.lineTo(tx + tw / 2, tb - 40); c.stroke();
      c.fillStyle = Q['Q0.2'] ? th.amber : th.metal; D.rr(c, tx + tw / 2 - 16, ty - 22, 32, 18, 4); c.fill();
      const w = Math.cos(st.ang) * 26;
      c.strokeStyle = th.metalDark; c.lineWidth = 5; c.beginPath(); c.moveTo(tx + tw / 2 - w, tb - 40); c.lineTo(tx + tw / 2 + w, tb - 40); c.stroke();
      // fill pump + pipe
      D.pipe(c, th, [[40, 280], [140, 280], [140, 30], [tx + 30, 30], [tx + 30, ty + 6]], !!Q['Q0.0'], st.t);
      c.fillStyle = Q['Q0.0'] ? th.on : th.metal; c.beginPath(); c.arc(140, 220, 22, 0, 7); c.fill();
      D.text(c, 'P', 140, 220, { size: 14, weight: 700, color: Q['Q0.0'] ? th.onInk : th.ink });
      D.text(c, LL.t('Fill pump Q0.0'), 140, 256, { size: 10, color: th.muted });
      // drain
      D.pipe(c, th, [[tx + tw - 30, tb], [tx + tw - 30, 310], [600, 310]], !!Q['Q0.1'] && st.level > 0, st.t);
      c.fillStyle = Q['Q0.1'] ? th.on : th.metal; c.save(); c.translate(tx + tw - 30, 296); c.beginPath(); c.moveTo(-12, -8); c.lineTo(12, 8); c.lineTo(12, -8); c.lineTo(-12, 8); c.closePath(); c.fill(); c.restore();
      D.text(c, LL.t('Drain Q0.1'), tx + tw + 20, 296, { size: 10, color: th.muted, align: 'left' });
      if (st.demand) { D.pipe(c, th, [[tx, tb - 10], [tx - 50, tb - 10], [tx - 50, 330]], st.level > 0, st.t); D.text(c, 'demand', tx - 50, 344, { size: 10, color: th.muted }); }
      D.lamp(c, th, 570, 60, 13, !!Q['Q0.3'] && (st.t % 600 < 400), 'red', LL.t('Alarm'), 'Q0.3');
      D.fault(c, th, st.fault);
    },
  };

  // ───────────────────────── traffic light ─────────────────────────
  P.traffic = {
    id: 'traffic', name: LL.t('Traffic crossing'), blurb: LL.t('A road with car signals and a pedestrian crossing.'),
    inputs: [
      { addr: 'I0.0', name: 'RUN', kind: 'sw' },
      { addr: 'I0.1', name: LL.t('Ped button'), kind: 'pb', color: 'black' },
    ],
    outputs: [
      { addr: 'Q0.0', name: LL.t('Red'), color: 'red' },
      { addr: 'Q0.1', name: LL.t('Yellow'), color: 'amber' },
      { addr: 'Q0.2', name: LL.t('Green'), color: 'green' },
      { addr: 'Q0.3', name: LL.t('Walk'), color: 'green' },
      { addr: 'Q0.4', name: LL.t('Don\'t walk'), color: 'red' },
    ],
    actions: [],
    init() { return { cars: [{ x: -40 }, { x: 140 }], t: 0, spawn: 0, fault: null }; },
    step(st, ctrl, Q, dt) {
      st.t += dt;
      if ((Q['Q0.2'] || Q['Q0.1']) && Q['Q0.3']) st.fault = st.fault || LL.t('Walk signal shown while cars still have green/yellow.');
      if (Q['Q0.0'] && Q['Q0.2']) st.fault = st.fault || LL.t('Red and green lit at the same time.');
      const stopLine = 330, go = !!Q['Q0.2'];
      const v = 0.12 * dt;
      st.cars.sort((a, b) => b.x - a.x);
      st.cars.forEach((car, i) => {
        let lim = Infinity;
        if (i > 0) lim = st.cars[i - 1].x - 70;
        if (!go && car.x <= stopLine - 60) lim = Math.min(lim, stopLine - 60);
        car.x = Math.min(car.x + v, lim);
      });
      st.cars = st.cars.filter((c2) => c2.x < 700);
      st.spawn -= dt;
      if (st.spawn <= 0 && !st.cars.some((c2) => c2.x < 40)) { st.cars.push({ x: -60, hue: Math.random() }); st.spawn = 1200 + Math.random() * 1800; }
      return devices(this, ctrl);
    },
    draw(c, st, th, Q) {
      c.fillStyle = th.road; c.fillRect(0, 150, 640, 110);
      c.strokeStyle = th.roadLine; c.lineWidth = 3; c.setLineDash([24, 18]); c.beginPath(); c.moveTo(0, 205); c.lineTo(640, 205); c.stroke(); c.setLineDash([]);
      c.fillStyle = th.zebra; for (let i = 0; i < 6; i++) c.fillRect(340, 156 + i * 18, 60, 10);
      c.fillStyle = th.on; c.fillRect(326, 150, 4, 55);
      st.cars.forEach((car) => {
        c.fillStyle = th.carBody; D.rr(c, car.x - 50, 166, 56, 28, 6); c.fill();
        c.fillStyle = th.carGlass; D.rr(c, car.x - 30, 170, 22, 20, 3); c.fill();
      });
      // car signal head
      c.fillStyle = th.bezel; D.rr(c, 280, 20, 40, 112, 8); c.fill();
      D.lamp(c, th, 300, 42, 11, !!Q['Q0.0'], 'red');
      D.lamp(c, th, 300, 76, 11, !!Q['Q0.1'], 'amber');
      D.lamp(c, th, 300, 110, 11, !!Q['Q0.2'], 'green');
      c.fillStyle = th.metal; c.fillRect(297, 132, 6, 18);
      D.text(c, 'Q0.0 / Q0.1 / Q0.2', 300, 10 + 2, { size: 9, mono: true, color: th.muted });
      // ped head
      c.fillStyle = th.bezel; D.rr(c, 430, 270, 70, 60, 8); c.fill();
      c.globalAlpha = Q['Q0.3'] ? 1 : 0.15; c.fillStyle = th.green; c.beginPath(); c.arc(450, 300, 14, 0, 7); c.fill(); c.globalAlpha = Q['Q0.4'] ? 1 : 0.15; c.fillStyle = th.red; c.beginPath(); c.arc(482, 300, 14, 0, 7); c.fill(); c.globalAlpha = 1;
      // the two figures of a pedestrian signal: walking and standing, drawn (no emoji)
      const ped = (x, walk, lit) => {
        c.save(); c.strokeStyle = c.fillStyle = lit ? th.bezel : th.lampOff; c.lineWidth = 2.4; c.lineCap = 'round';
        c.beginPath(); c.arc(x, 291, 2.6, 0, 7); c.fill();
        c.beginPath(); c.moveTo(x, 295); c.lineTo(x, 302);
        if (walk) { c.moveTo(x, 302); c.lineTo(x - 4.5, 309); c.moveTo(x, 302); c.lineTo(x + 4.5, 309); c.moveTo(x - 4, 299.5); c.lineTo(x + 4.5, 297); }
        else { c.moveTo(x - 1.7, 302); c.lineTo(x - 1.7, 309); c.moveTo(x + 1.7, 302); c.lineTo(x + 1.7, 309); c.moveTo(x - 4.2, 296.5); c.lineTo(x - 4.2, 302); c.moveTo(x + 4.2, 296.5); c.lineTo(x + 4.2, 302); }
        c.stroke(); c.restore();
      };
      ped(450, true, !!Q['Q0.3']); ped(482, false, !!Q['Q0.4']);
      D.text(c, LL.t('WALK'), 450, 300, { size: 8, weight: 700, color: '#fff' });
      D.text(c, LL.t('WAIT'), 482, 300, { size: 8, weight: 700, color: '#fff' });
      D.text(c, 'Q0.3 / Q0.4', 465, 342, { size: 9, mono: true, color: th.muted });
      D.fault(c, th, st.fault);
    },
  };

  // ───────────────────────── three cylinders ─────────────────────────
  P.cylinders = {
    id: 'cylinders', name: LL.t('Three pneumatic cylinders'), blurb: LL.t('Cylinders A, B, C with spring-return solenoid valves and reed switches at both ends.'),
    inputs: [
      { addr: 'I0.0', name: 'START', kind: 'pb', color: 'green' },
      { addr: 'I0.1', name: 'STOP', kind: 'pbnc', color: 'red' },
      { addr: 'I0.2', name: LL.t('A0 A home'), kind: 'sensor' },
      { addr: 'I0.3', name: LL.t('A1 A out'), kind: 'sensor' },
      { addr: 'I0.4', name: LL.t('B0 B home'), kind: 'sensor' },
      { addr: 'I0.5', name: LL.t('B1 B out'), kind: 'sensor' },
      { addr: 'I0.6', name: LL.t('C0 C home'), kind: 'sensor' },
      { addr: 'I0.7', name: LL.t('C1 C out'), kind: 'sensor' },
      { addr: 'I1.0', addr2: 'I1.1', name: 'Mode', kind: 'sel3', labels: ['OFF', 'MAN', 'AUTO'], def: 2 },
      { addr: 'I1.2', name: LL.t('Jog A'), kind: 'pb', color: 'black' },
      { addr: 'I1.3', name: LL.t('Jog B'), kind: 'pb', color: 'black' },
      { addr: 'I1.4', name: LL.t('Jog C'), kind: 'pb', color: 'black' },
    ],
    outputs: [
      { addr: 'Q0.0', name: LL.t('Y1 valve A'), color: 'blue' },
      { addr: 'Q0.1', name: LL.t('Y2 valve B'), color: 'green' },
      { addr: 'Q0.2', name: LL.t('Y3 valve C'), color: 'amber' },
      { addr: 'Q0.3', name: LL.t('Alarm lamp'), color: 'red' },
    ],
    actions: [{ id: 'slowC', label: LL.t('Throttle cylinder C (slow, 2 s)'), toggle: true, run(st) { st.slowC = !st.slowC; } },
      { id: 'stuckB1', label: LL.t('Sensor B1 misadjusted: always on'), toggle: true, run(st) { st.stuckB1 = !st.stuckB1; } },
      { id: 'deadC1', label: LL.t('Sensor C1 cable broken'), toggle: true, run(st) { st.deadC1 = !st.deadC1; } },
      { id: 'jamB', label: LL.t('Cylinder B jammed (no air)'), toggle: true, run(st) { st.jamB = !st.jamB; } }],
    init() { return { pos: [0, 0, 0], t: 0 }; },
    step(st, ctrl, Q, dt) {
      st.t += dt;
      ['Q0.0', 'Q0.1', 'Q0.2'].forEach((q, i) => { if (i === 1 && st.jamB) return; st.pos[i] = clamp(st.pos[i] + (Q[q] ? 1 : -1) * dt / 1000 * (i === 2 && st.slowC ? 0.5 : 1), 0, 1); });
      const o = devices(this, ctrl);
      st.pos.forEach((p, i) => { o['I0.' + (2 + i * 2)] = p < 0.03 ? 1 : 0; o['I0.' + (3 + i * 2)] = p > 0.97 ? 1 : 0; });
      if (st.stuckB1) o['I0.5'] = 1;
      if (st.deadC1) o['I0.7'] = 0;
      return o;
    },
    draw(c, st, th, Q, I) {
      const cols = [th.blue, th.green, th.amber];
      ['A', 'B', 'C'].forEach((n, i) => {
        const x = 110 + i * 200, top = 130, bot = 290, on = !!Q['Q0.' + i];
        const rod = st.pos[i] * 90;
        // rod
        c.fillStyle = th.metalDark; c.fillRect(x - 6, top - 20 - rod, 12, 30 + rod);
        c.fillStyle = cols[i]; D.rr(c, x - 22, top - 34 - rod, 44, 16, 4); c.fill();
        // barrel
        c.fillStyle = th.metal; D.rr(c, x - 36, top - 10, 72, 16, 4); c.fill();
        c.fillStyle = th.glass; c.fillRect(x - 28, top + 6, 56, bot - top - 26);
        c.fillStyle = th.metal; D.rr(c, x - 36, bot - 22, 72, 16, 4); c.fill();
        c.strokeStyle = th.metalDark; c.lineWidth = 2; [x - 24, x + 24].forEach((xx) => { c.beginPath(); c.moveTo(xx, top + 6); c.lineTo(xx, bot - 22); c.stroke(); });
        // piston
        const py = bot - 34 - st.pos[i] * (bot - top - 52);
        c.fillStyle = th.metalDark; c.fillRect(x - 26, py, 52, 10);
        c.fillStyle = th.metalDark; c.fillRect(x - 4, top - 10, 8, py - top + 10);
        // sensors
        D.sensorDot(c, th, x + 44, top + 16, !!I['I0.' + (3 + i * 2)], n + '1 I0.' + (3 + i * 2));
        D.sensorDot(c, th, x + 44, bot - 34, !!I['I0.' + (2 + i * 2)], n + '0 I0.' + (2 + i * 2));
        // valve
        c.fillStyle = on ? cols[i] : th.metal; D.rr(c, x - 60, bot - 26, 20, 26, 3); c.fill();
        c.strokeStyle = on ? th.on : th.line; c.lineWidth = 2; c.stroke();
        D.text(c, `${LL.t('Cylinder')} ${n}`, x, bot + 18, { size: 12, weight: 700, color: th.ink });
        D.tag(c, th, x, bot + 38, 'Y' + (i + 1) + ' Q0.' + i, on);
      });
      D.lamp(c, th, 600, 30, 8, !!Q['Q0.3'], 'red', '', 'alarm');
      if (st.jamB) D.text(c, LL.t('B jammed'), 310, 22, { size: 11, mono: true, weight: 700, color: th.red });
    },
  };

  // ───────────────────────── garage door ─────────────────────────
  P.garage = {
    id: 'garage', name: LL.t('Garage door'), blurb: LL.t('A roll-up door with up/down motor, limit switches and a safety photo-beam.'),
    inputs: [
      { addr: 'I0.0', name: 'OPEN', kind: 'pb', color: 'green' },
      { addr: 'I0.1', name: 'CLOSE', kind: 'pb', color: 'black' },
      { addr: 'I0.2', name: 'STOP', kind: 'pbnc', color: 'red' },
      { addr: 'I0.3', name: LL.t('LS open'), kind: 'sensor', note: LL.t('Upper limit: 1 when fully open') },
      { addr: 'I0.4', name: LL.t('LS closed'), kind: 'sensor', note: LL.t('Lower limit: 1 when fully closed') },
      { addr: 'I0.5', name: LL.t('Beam clear'), kind: 'sensor', note: LL.t('Safety beam: 1 = clear, 0 = blocked') },
    ],
    outputs: [
      { addr: 'Q0.0', name: LL.t('Motor UP'), color: 'green' },
      { addr: 'Q0.1', name: LL.t('Motor DOWN'), color: 'blue' },
      { addr: 'Q0.2', name: LL.t('Warning light'), color: 'amber' },
    ],
    actions: [{ id: 'obstacle', label: LL.t('Obstacle in doorway'), toggle: true, run(st) { st.obstacle = !st.obstacle; } }],
    init() { return { pos: 0, obstacle: false, stall: 0, t: 0, fault: null }; },
    step(st, ctrl, Q, dt) {
      st.t += dt;
      const up = Q['Q0.0'], dn = Q['Q0.1'];
      if (up && dn) st.fault = st.fault || LL.t('Motor UP and DOWN energised together.');
      if (!st.fault) {
        let np = clamp(st.pos + ((up ? 1 : 0) - (dn ? 1 : 0)) * 0.25 * dt / 1000, 0, 1);
        if (st.obstacle && dn && !up && st.pos >= 0.3 && np < 0.3) { np = 0.3; st.fault = LL.t('The door closed onto the obstacle!'); }
        st.pos = np;
      }
      if ((up && st.pos >= 1) || (dn && st.pos <= 0)) st.stall += dt; else st.stall = 0;
      if (st.stall > 1500) st.fault = st.fault || LL.t('Motor stalled at the end of travel. Use the limit switch to stop it.');
      const o = devices(this, ctrl);
      o['I0.3'] = st.pos >= 0.99 ? 1 : 0;
      o['I0.4'] = st.pos <= 0.01 ? 1 : 0;
      o['I0.5'] = st.obstacle ? 0 : 1;
      return o;
    },
    draw(c, st, th, Q, I) {
      const x = 170, y = 50, w = 300, h = 220;
      c.fillStyle = th.wall; c.fillRect(x - 40, y - 30, w + 80, h + 40);
      c.fillStyle = th.inside; c.fillRect(x, y, w, h);
      if (st.obstacle) { c.fillStyle = th.carBody; D.rr(c, x + 70, y + h - 46, 160, 40, 10); c.fill(); c.fillStyle = th.carGlass; D.rr(c, x + 110, y + h - 70, 80, 28, 8); c.fill(); }
      const dh = (1 - st.pos) * h;
      for (let i = 0; i < dh; i += 18) { c.fillStyle = (i / 18) % 2 ? th.door : th.door2; c.fillRect(x, y + i, w, Math.min(18, dh - i)); }
      c.fillStyle = th.metalDark; c.fillRect(x, y + dh - 4, w, 6);
      c.fillStyle = th.ground; c.fillRect(x - 60, y + h, w + 120, 12);
      // beam
      c.strokeStyle = st.obstacle ? th.red : 'rgba(239,68,68,.35)'; c.lineWidth = 2; c.setLineDash([4, 5]);
      c.beginPath(); c.moveTo(x - 10, y + h - 12); c.lineTo(x + w + 10, y + h - 12); c.stroke(); c.setLineDash([]);
      D.sensorDot(c, th, x - 22, y + h - 12, !I['I0.5'], LL.t('beam I0.5'), 'left');
      D.sensorDot(c, th, x + w + 22, y + 6, !!I['I0.3'], LL.t('LS open I0.3'));
      D.sensorDot(c, th, x + w + 22, y + h - 6, !!I['I0.4'], LL.t('LS closed I0.4'));
      D.lamp(c, th, x + w / 2, y - 14, 9, !!Q['Q0.2'], 'amber');
      D.text(c, Q['Q0.0'] ? '▲ UP' : Q['Q0.1'] ? '▼ DOWN' : LL.t('■ stopped'), 70, 120, { size: 13, weight: 700, mono: true, color: Q['Q0.0'] || Q['Q0.1'] ? th.on : th.muted });
      D.text(c, `${(Math.round(st.pos * 100))}${LL.t('% open')}`, 70, 142, { size: 11, mono: true, color: th.muted });
      D.fault(c, th, st.fault);
    },
  };

  // ───────────────────────── parking lot ─────────────────────────
  P.parking = {
    id: 'parking', name: LL.t('Parking lot'), blurb: LL.t('Entry and exit sensors pulse when a car passes. Signs show FULL or SPACES.'),
    inputs: [
      { addr: 'I0.0', name: LL.t('Entry sensor'), kind: 'sensor' },
      { addr: 'I0.1', name: LL.t('Exit sensor'), kind: 'sensor' },
      { addr: 'I0.2', name: 'RESET', kind: 'pb', color: 'black' },
    ],
    outputs: [
      { addr: 'Q0.0', name: LL.t('FULL sign'), color: 'red' },
      { addr: 'Q0.1', name: LL.t('SPACES sign'), color: 'green' },
    ],
    actions: [
      { id: 'enter', label: LL.t('Car enters'), run(st) { if (st.cars < 8) { st.cars++; st.ent = 300; } } },
      { id: 'leave', label: LL.t('Car leaves'), run(st) { if (st.cars > 0) { st.cars--; st.ex = 300; } } },
    ],
    init() { return { cars: 0, ent: 0, ex: 0, t: 0 }; },
    step(st, ctrl, Q, dt) {
      st.t += dt;
      const o = devices(this, ctrl);
      o['I0.0'] = st.ent > 0 ? 1 : 0; o['I0.1'] = st.ex > 0 ? 1 : 0;
      st.ent = Math.max(0, st.ent - dt); st.ex = Math.max(0, st.ex - dt);
      return o;
    },
    draw(c, st, th, Q, I) {
      c.fillStyle = th.road; c.fillRect(150, 60, 460, 250);
      for (let i = 0; i < 8; i++) {
        const x = 170 + (i % 4) * 108, y = i < 4 ? 70 : 220;
        c.strokeStyle = th.roadLine; c.lineWidth = 2; c.strokeRect(x, y, 96, 80);
        if (i < st.cars) { c.fillStyle = th.carBody; D.rr(c, x + 18, y + 10, 60, 60, 10); c.fill(); c.fillStyle = th.carGlass; D.rr(c, x + 26, y + 18, 44, 18, 4); c.fill(); }
        D.text(c, String(i + 1), x + 10, y + 12, { size: 9, mono: true, color: th.roadLine });
      }
      c.fillStyle = th.road; c.fillRect(40, 160, 120, 50);
      D.sensorDot(c, th, 70, 150, !!I['I0.0'], LL.t('entry I0.0'), 'left');
      D.sensorDot(c, th, 70, 222, !!I['I0.1'], LL.t('exit I0.1'), 'left');
      c.fillStyle = th.bezel; D.rr(c, 16, 20, 120, 88, 8); c.fill();
      D.text(c, LL.t('FULL'), 76, 46, { size: 18, weight: 800, color: Q['Q0.0'] ? th.red : th.lampOff });
      D.text(c, LL.t('SPACES'), 76, 78, { size: 16, weight: 800, color: Q['Q0.1'] ? th.green : th.lampOff });
      D.text(c, `${(st.cars)} ${LL.t('cars parked (real count)')}`, 380, 340, { size: 11, mono: true, color: th.muted });
    },
  };

  // ───────────────────────── star-delta starter ─────────────────────────
  P.stardelta = {
    id: 'stardelta', name: LL.t('Star-delta starter'), blurb: LL.t('Starts a big motor in star (low current), then switches to delta for full power.'),
    inputs: [
      { addr: 'I0.0', name: 'START', kind: 'pb', color: 'green' },
      { addr: 'I0.1', name: 'STOP', kind: 'pbnc', color: 'red' },
      { addr: 'I0.2', name: LL.t('OL ok'), kind: 'sensor', note: LL.t('Overload relay: 1 = healthy') },
    ],
    outputs: [
      { addr: 'Q0.0', name: LL.t('KM main'), color: 'green' },
      { addr: 'Q0.1', name: LL.t('KY star'), color: 'amber' },
      { addr: 'Q0.2', name: LL.t('KΔ delta'), color: 'blue' },
      { addr: 'Q0.3', name: LL.t('Fault lamp'), color: 'red' },
    ],
    actions: [{ id: 'trip', label: LL.t('Trip overload'), toggle: true, run(st) { st.tripped = !st.tripped; } }],
    init() { return { speed: 0, ang: 0, amps: 0, tripped: false, fault: null, t: 0 }; },
    step(st, ctrl, Q, dt) {
      st.t += dt;
      const km = Q['Q0.0'], ky = Q['Q0.1'], kd = Q['Q0.2'];
      if (ky && kd) st.fault = st.fault || LL.t('Short circuit: star and delta contactors closed together.');
      if (km && kd && !ky && st.speed < 0.35) st.fault = st.fault || LL.t('Started directly in delta: inrush current tripped the breaker.');
      const run = !st.fault && !st.tripped && km;
      const target = run && ky ? 0.85 : run && kd ? 1 : 0;
      st.speed += (target - st.speed) * Math.min(1, (dt / 1000) * (target > st.speed ? 0.9 : 0.6));
      st.amps = run ? (ky ? 18 + (0.85 - st.speed) * 40 : kd ? 30 + (1 - st.speed) * 120 : 0) : 0;
      st.ang += st.speed * dt * 0.012;
      const o = devices(this, ctrl);
      o['I0.2'] = st.tripped ? 0 : 1;
      return o;
    },
    draw(c, st, th, Q) {
      D.contactor(c, th, 90, 70, 'KM', !!Q['Q0.0'], LL.t('main Q0.0'));
      D.contactor(c, th, 90, 160, 'KY', !!Q['Q0.1'], LL.t('star Q0.1'));
      D.contactor(c, th, 90, 250, 'KΔ', !!Q['Q0.2'], LL.t('delta Q0.2'));
      // windings diagram
      const cx = 290, cy = 160;
      c.lineWidth = 4;
      if (Q['Q0.1']) {
        c.strokeStyle = th.amber;
        for (let i = 0; i < 3; i++) { const a = -Math.PI / 2 + i * 2.094; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(a) * 60, cy + Math.sin(a) * 60); c.stroke(); }
        D.text(c, LL.t('STAR  Y'), cx, cy + 90, { size: 13, weight: 700, color: th.amber });
      } else if (Q['Q0.2']) {
        c.strokeStyle = th.blue; c.beginPath();
        for (let i = 0; i <= 3; i++) { const a = -Math.PI / 2 + i * 2.094; const px = cx + Math.cos(a) * 60, py = cy + Math.sin(a) * 60; i ? c.lineTo(px, py) : c.moveTo(px, py); }
        c.stroke(); D.text(c, 'DELTA  Δ', cx, cy + 90, { size: 13, weight: 700, color: th.blue });
      } else { D.text(c, LL.t('windings open'), cx, cy, { size: 12, color: th.muted }); }
      // motor
      const mx = 500, my = 140;
      c.fillStyle = th.metal; c.beginPath(); c.arc(mx, my, 62, 0, 7); c.fill();
      c.save(); c.translate(mx, my); c.rotate(st.ang); c.fillStyle = th.metalDark;
      for (let i = 0; i < 6; i++) { c.rotate(Math.PI / 3); D.rr(c, -5, 10, 10, 44, 4); c.fill(); } c.restore();
      D.text(c, Math.round(st.speed * 1480) + ' rpm', mx, my + 84, { size: 13, mono: true, weight: 700, color: th.ink });
      // ammeter
      const a = Math.min(st.amps, 150) / 150;
      c.strokeStyle = th.line; c.lineWidth = 8; c.beginPath(); c.arc(mx, 300, 36, Math.PI, 0); c.stroke();
      c.strokeStyle = a > 0.6 ? th.red : th.on; c.beginPath(); c.arc(mx, 300, 36, Math.PI, Math.PI + a * Math.PI); c.stroke();
      D.text(c, Math.round(st.amps) + ' A', mx, 292, { size: 12, mono: true, weight: 700, color: th.ink });
      D.lamp(c, th, 600, 40, 10, !!Q['Q0.3'], 'red', LL.t('Fault'), 'Q0.3');
      D.text(c, st.tripped ? 'OL TRIPPED' : '', 600, 100, { size: 10, mono: true, weight: 700, color: th.red });
      D.fault(c, th, st.fault);
    },
  };

  // ───────────────────────── bottle filling line ─────────────────────────
  P.bottling = {
    id: 'bottling', name: LL.t('Bottle filling line'), blurb: LL.t('Bottles ride a conveyor to a filler. A sensor sees a bottle in position; a level probe in the filler head says it is full.'),
    inputs: [
      { addr: 'I0.0', name: 'START', kind: 'pb', color: 'green' },
      { addr: 'I0.1', name: 'STOP', kind: 'pbnc', color: 'red' },
      { addr: 'I0.2', name: LL.t('Bottle in place'), kind: 'sensor', note: LL.t('1 while a bottle stands under the filler') },
      { addr: 'I0.3', name: LL.t('Bottle full'), kind: 'sensor', note: LL.t('1 when the bottle under the filler is full') },
    ],
    outputs: [
      { addr: 'Q0.0', name: LL.t('Conveyor'), color: 'green' },
      { addr: 'Q0.1', name: LL.t('Fill valve'), color: 'blue' },
      { addr: 'Q0.2', name: LL.t('Running lamp'), color: 'green' },
    ],
    actions: [],
    init() { return { b: [{ x: 0.25, l: 0 }, { x: 0, l: 0 }], off: 0, filled: 0, under: 0, t: 0, fault: null }; },
    step(st, ctrl, Q, dt) {
      st.t += dt;
      const s = dt / 1000;
      const at = st.b.find((b) => Math.abs(b.x - 0.5) < 0.012);
      if (Q['Q0.1']) {
        if (!at) st.fault = st.fault || LL.t('Fill valve opened with no bottle under it: product spilled.');
        else { at.l += 0.5 * s; if (at.l > 1.15) st.fault = st.fault || LL.t('Bottle overflowed: the valve stayed open after it was full.'); }
      }
      if (Q['Q0.0']) {
        if (Q['Q0.1'] && at) st.fault = st.fault || LL.t('Conveyor moved while filling: product sprayed everywhere.');
        const v = 0.2 * s;
        st.off += v;
        st.b.forEach((b) => (b.x += v));
        st.b = st.b.filter((b) => { if (b.x > 1.03) { if (b.l >= 0.9) st.filled++; else st.under++; return false; } return true; });
        if (!st.b.length || Math.min(...st.b.map((b) => b.x)) >= 0.25) st.b.push({ x: 0, l: 0 });
      }
      const o = devices(this, ctrl);
      o['I0.2'] = at ? 1 : 0;
      o['I0.3'] = at && at.l >= 0.95 ? 1 : 0;
      return o;
    },
    draw(c, st, th, Q, I) {
      const x0 = 40, L = 560, y = 250;
      c.fillStyle = th.metalDark; D.rr(c, x0 - 14, y, L + 28, 20, 10); c.fill();
      c.strokeStyle = th.pipe; c.lineWidth = 2;
      for (let i = 0; i < 34; i++) { const xx = x0 + (((i / 34) + st.off) % 1) * L; c.beginPath(); c.moveTo(xx, y + 3); c.lineTo(xx - 5, y + 17); c.stroke(); }
      const fx = x0 + 0.5 * L;
      // filler head
      c.fillStyle = th.metal; D.rr(c, fx - 40, 40, 80, 50, 8); c.fill();
      c.fillStyle = Q['Q0.1'] ? th.blue : th.metalDark; c.fillRect(fx - 6, 90, 12, 46);
      if (Q['Q0.1']) { c.fillStyle = th.water; c.fillRect(fx - 3, 136, 6, 70); }
      D.text(c, LL.t('FILLER'), fx, 58, { size: 11, weight: 700, color: th.ink });
      D.text(c, LL.t('Q0.1 valve'), fx, 76, { size: 9, mono: true, color: th.muted });
      st.b.forEach((b) => {
        const bx = x0 + b.x * L, bw = 34, bh = 80;
        c.fillStyle = th.glass; D.rr(c, bx - bw / 2, y - bh, bw, bh, 8); c.fill();
        c.fillStyle = th.water; const lh = Math.min(1, b.l) * (bh - 14);
        D.rr(c, bx - bw / 2 + 3, y - lh - 3, bw - 6, lh, 5); c.fill();
        c.strokeStyle = th.metalDark; c.lineWidth = 2; D.rr(c, bx - bw / 2, y - bh, bw, bh, 8); c.stroke();
        c.fillStyle = th.metalDark; c.fillRect(bx - 8, y - bh - 10, 16, 10);
      });
      D.sensorDot(c, th, fx - 60, y - 30, !!I['I0.2'], LL.t('I0.2 in place'), 'left');
      D.sensorDot(c, th, fx + 56, 112, !!I['I0.3'], LL.t('I0.3 full'));
      D.lamp(c, th, 70, 60, 12, !!Q['Q0.2'], 'green', LL.t('Running'), 'Q0.2');
      D.text(c, `${LL.tf('filled {0}   under-filled', st.filled)} ${st.under}`, 600, 310, { size: 12, mono: true, weight: 600, color: st.under ? th.red : th.ink, align: 'right' });
      D.text(c, Q['Q0.0'] ? 'CONVEYOR →' : LL.t('conveyor stopped'), x0, 310, { size: 11, mono: true, weight: 600, color: Q['Q0.0'] ? th.on : th.muted, align: 'left' });
      D.fault(c, th, st.fault);
    },
  };

  // ───────────────────────── batch mixer ─────────────────────────
  P.mixer = {
    id: 'mixer', name: LL.t('Batch mixer'), blurb: LL.t('A mixing vessel with two ingredient valves, a heater, a mixer and a drain. Each batch is checked for recipe, mixing time and temperature.'),
    inputs: [
      { addr: 'I0.0', name: 'START', kind: 'pb', color: 'green' },
      { addr: 'I0.1', name: 'STOP', kind: 'pbnc', color: 'red' },
      { addr: 'I0.2', name: LL.t('Level 40%'), kind: 'sensor' },
      { addr: 'I0.3', name: LL.t('Level 80%'), kind: 'sensor' },
      { addr: 'I0.4', name: LL.t('Not empty'), kind: 'sensor', note: LL.t('1 while there is liquid in the vessel (> 3 %)') },
      { addr: 'I0.5', name: LL.t('Temp ≥ 60 °C'), kind: 'sensor' },
    ],
    outputs: [
      { addr: 'Q0.0', name: LL.t('Valve A'), color: 'blue' },
      { addr: 'Q0.1', name: LL.t('Valve B'), color: 'amber' },
      { addr: 'Q0.2', name: LL.t('Mixer'), color: 'green' },
      { addr: 'Q0.3', name: LL.t('Heater'), color: 'red' },
      { addr: 'Q0.4', name: LL.t('Drain valve'), color: 'blue' },
      { addr: 'Q0.5', name: LL.t('Batch done'), color: 'green' },
    ],
    actions: [],
    init() { return { a: 0, b: 0, temp: 20, mixT: 0, maxT: 20, ang: 0, draining: false, good: 0, bad: 0, last: '', t: 0, fault: null }; },
    step(st, ctrl, Q, dt) {
      st.t += dt;
      const s = dt / 1000;
      if (Q['Q0.0']) st.a += 0.1 * s;
      if (Q['Q0.1']) st.b += 0.1 * s;
      let lv = st.a + st.b;
      if (Q['Q0.4'] && lv > 0) {
        if (!st.draining) { st.draining = true; st.ratio = st.a / lv; st.vol = lv; }
        const k = Math.max(0, lv - 0.15 * s) / lv; st.a *= k; st.b *= k; lv = st.a + st.b;
      }
      if (!Q['Q0.4'] && st.draining && lv < 0.05) {
        st.draining = false;
        const why = [];
        if (st.vol < 0.75) why.push(LL.t('too little product'));
        if (Math.abs(st.ratio - 0.5) > 0.1) why.push(`${LL.tf('recipe ratio {0}/{1} instead of 50/50', Math.round(st.ratio * 100), Math.round((1 - st.ratio) * 100))}`);
        if (st.mixT < 4000) why.push(`${LL.tf('mixed only {0} s', (st.mixT / 1000).toFixed(1))}`);
        if (st.maxT < 60) why.push(`${LL.tf('only heated to {0} °C', Math.round(st.maxT))}`);
        if (why.length) { st.bad++; st.last = `${LL.t('Bad batch:')} ${why.join(', ')}`; } else { st.good++; st.last = LL.t('Good batch'); }
        st.a = st.b = 0; st.mixT = 0; st.maxT = st.temp;
      }
      if (lv >= 1) { st.fault = st.fault || LL.t('Vessel overflowed.'); }
      if (Q['Q0.3'] && lv <= 0.03) st.fault = st.fault || LL.t('Heater switched on in an empty vessel: it burned out.');
      st.temp += (Q['Q0.3'] && lv > 0.03 ? 10 : -1.5) * s;
      st.temp = Math.max(20, st.temp);
      st.maxT = Math.max(st.maxT, st.temp);
      if (Q['Q0.2']) { st.ang += dt * 0.012; if (lv > 0.3) st.mixT += dt; }
      const o = devices(this, ctrl);
      o['I0.2'] = lv > 0.4 ? 1 : 0; o['I0.3'] = lv > 0.8 ? 1 : 0; o['I0.4'] = lv > 0.03 ? 1 : 0; o['I0.5'] = st.temp >= 60 ? 1 : 0;
      return o;
    },
    draw(c, st, th, Q, I) {
      const tx = 230, ty = 70, tw = 180, tb = 280, H = tb - ty;
      const lv = Math.min(1, st.a + st.b);
      const mixCol = st.a + st.b > 0 ? (st.b / (st.a + st.b) > 0.5 ? th.amber : th.water) : th.water;
      c.fillStyle = mixCol; c.globalAlpha = 0.8; c.fillRect(tx, tb - lv * H, tw, lv * H); c.globalAlpha = 1;
      c.strokeStyle = th.ink; c.lineWidth = 3; c.beginPath(); c.moveTo(tx, ty); c.lineTo(tx, tb); c.lineTo(tx + tw, tb); c.lineTo(tx + tw, ty); c.stroke();
      D.pipe(c, th, [[60, 30], [tx + 40, 30], [tx + 40, ty + 4]], !!Q['Q0.0'], st.t);
      D.pipe(c, th, [[580, 30], [tx + tw - 40, 30], [tx + tw - 40, ty + 4]], !!Q['Q0.1'], st.t);
      D.text(c, 'A  Q0.0', 70, 16, { size: 10, mono: true, color: th.blue, align: 'left' });
      D.text(c, 'B  Q0.1', 570, 16, { size: 10, mono: true, color: th.amber, align: 'right' });
      D.pipe(c, th, [[tx + tw / 2, tb], [tx + tw / 2, 320], [600, 320]], !!Q['Q0.4'] && lv > 0, st.t);
      D.text(c, LL.t('drain Q0.4'), tx + tw / 2 + 12, 306, { size: 10, mono: true, color: th.muted, align: 'left' });
      // mixer
      c.strokeStyle = th.metalDark; c.lineWidth = 4; c.beginPath(); c.moveTo(tx + tw / 2, ty - 20); c.lineTo(tx + tw / 2, tb - 30); c.stroke();
      c.fillStyle = Q['Q0.2'] ? th.on : th.metal; D.rr(c, tx + tw / 2 - 18, ty - 38, 36, 20, 4); c.fill();
      const w = Math.cos(st.ang) * 30; c.lineWidth = 6; c.beginPath(); c.moveTo(tx + tw / 2 - w, tb - 30); c.lineTo(tx + tw / 2 + w, tb - 30); c.stroke();
      // heater coil
      c.strokeStyle = Q['Q0.3'] ? th.red : th.metalDark; c.lineWidth = 3; c.beginPath();
      for (let i = 0; i <= 12; i++) c.lineTo(tx + 20 + i * 12, tb - 10 + (i % 2 ? -6 : 6)); c.stroke();
      D.sensorDot(c, th, tx - 20, tb - 0.8 * H, !!I['I0.3'], 'I0.3 80%', 'left');
      D.sensorDot(c, th, tx - 20, tb - 0.4 * H, !!I['I0.2'], 'I0.2 40%', 'left');
      D.sensorDot(c, th, tx - 20, tb - 0.03 * H - 6, !!I['I0.4'], LL.t('I0.4 not empty'), 'left');
      D.text(c, Math.round(st.temp) + ' °C', tx + tw + 50, 110, { size: 18, mono: true, weight: 700, color: st.temp >= 60 ? th.red : th.ink });
      D.sensorDot(c, th, tx + tw + 20, 136, !!I['I0.5'], 'I0.5 ≥ 60°C');
      D.text(c, Math.round(lv * 100) + ' %', tx + tw / 2, ty - 52, { size: 12, mono: true, weight: 700, color: th.ink });
      D.lamp(c, th, 560, 210, 12, !!Q['Q0.5'], 'green', LL.t('Done'), 'Q0.5');
      D.text(c, 'good ' + st.good + '  bad ' + st.bad, 20, 250, { size: 12, mono: true, weight: 700, color: st.bad ? th.red : th.ink, align: 'left' });
      if (st.last) D.text(c, st.last.length > 34 ? st.last.slice(0, 33) + '…' : st.last, 20, 270, { size: 10, color: st.last.startsWith('Good') ? th.on : th.red, align: 'left' });
      D.fault(c, th, st.fault);
    },
  };

  // ───────────────────────── elevator ─────────────────────────
  P.elevator = {
    id: 'elevator', name: LL.t('3-floor elevator'), blurb: LL.t('A lift car with up/down motor, a sensor at each floor, an automatic door and call buttons.'),
    inputs: [
      { addr: 'I0.0', name: 'Call 1', kind: 'pb', color: 'black' },
      { addr: 'I0.1', name: 'Call 2', kind: 'pb', color: 'black' },
      { addr: 'I0.2', name: 'Call 3', kind: 'pb', color: 'black' },
      { addr: 'I0.3', name: LL.t('At floor 1'), kind: 'sensor' },
      { addr: 'I0.4', name: LL.t('At floor 2'), kind: 'sensor' },
      { addr: 'I0.5', name: LL.t('At floor 3'), kind: 'sensor' },
      { addr: 'I0.6', name: LL.t('Door closed'), kind: 'sensor' },
    ],
    outputs: [
      { addr: 'Q0.0', name: LL.t('Motor UP'), color: 'green' },
      { addr: 'Q0.1', name: LL.t('Motor DOWN'), color: 'blue' },
      { addr: 'Q0.2', name: LL.t('Door open'), color: 'amber' },
    ],
    actions: [],
    init() { return { pos: 0, door: 0, s1: 0, s2: 0, s3: 0, opened: false, t: 0, fault: null }; },
    step(st, ctrl, Q, dt) {
      st.t += dt;
      const s = dt / 1000, up = Q['Q0.0'], dn = Q['Q0.1'];
      if (up && dn) st.fault = st.fault || LL.t('Motor UP and DOWN energised together.');
      if ((up || dn) && st.door > 0.02) st.fault = st.fault || LL.t('The car moved with the door open!');
      if (!st.fault) st.pos += ((up ? 1 : 0) - (dn ? 1 : 0)) * 0.5 * s;
      if (st.pos < -0.06) st.fault = st.fault || LL.t('Car overran floor 1 into the pit.');
      if (st.pos > 2.06) st.fault = st.fault || LL.t('Car overran floor 3 into the roof.');
      st.door = clamp(st.door + (Q['Q0.2'] ? 1 : -1) * s, 0, 1);
      const fl = [0, 1, 2].find((k) => Math.abs(st.pos - k) < 0.02);
      if (st.door >= 0.99 && !st.opened && fl != null) { st['s' + (fl + 1)]++; st.opened = true; }
      if (st.door < 0.5) st.opened = false;
      const o = devices(this, ctrl);
      [0, 1, 2].forEach((k) => (o['I0.' + (3 + k)] = fl === k ? 1 : 0));
      o['I0.6'] = st.door <= 0.02 ? 1 : 0;
      return o;
    },
    draw(c, st, th, Q, I) {
      const sx = 250, sw = 140, top = 20, fh = 100;
      const yOf = (p) => top + (2 - p) * fh;
      c.fillStyle = th.inside; c.fillRect(sx, top, sw, fh * 3);
      for (let k = 0; k < 3; k++) {
        const y = yOf(k) + fh;
        c.fillStyle = th.wall; c.fillRect(sx - 160, y - 4, 160, 6); c.fillRect(sx + sw, y - 4, 160, 6);
        D.text(c, `${LL.t('Floor')} ${k + 1}`, sx - 150, y - 20, { size: 12, weight: 700, color: th.ink, align: 'left' });
        D.sensorDot(c, th, sx + sw + 24, y - 50, !!I['I0.' + (3 + k)], 'I0.' + (3 + k));
        D.text(c, 'served ' + st['s' + (k + 1)], sx - 150, y - 40, { size: 10, mono: true, color: th.muted, align: 'left' });
      }
      const cy = yOf(st.pos);
      c.strokeStyle = th.metalDark; c.lineWidth = 2; c.beginPath(); c.moveTo(sx + sw / 2, 0); c.lineTo(sx + sw / 2, cy + 6); c.stroke();
      c.fillStyle = th.metal; D.rr(c, sx + 12, cy + 6, sw - 24, fh - 10, 6); c.fill();
      const dw = (sw - 40) / 2 * (1 - st.door);
      c.fillStyle = th.door; c.fillRect(sx + 20, cy + 14, dw, fh - 26); c.fillRect(sx + sw - 20 - dw, cy + 14, dw, fh - 26);
      c.strokeStyle = th.metalDark; c.strokeRect(sx + 20, cy + 14, sw - 40, fh - 26);
      D.text(c, Q['Q0.0'] ? '▲' : Q['Q0.1'] ? '▼' : '', sx + sw / 2, cy - 8 + fh / 2, { size: 22, weight: 700, color: th.on });
      D.text(c, 'UP Q0.0', 560, 60, { size: 11, mono: true, weight: 700, color: Q['Q0.0'] ? th.on : th.muted });
      D.text(c, 'DOWN Q0.1', 560, 80, { size: 11, mono: true, weight: 700, color: Q['Q0.1'] ? th.on : th.muted });
      D.text(c, 'DOOR Q0.2', 560, 100, { size: 11, mono: true, weight: 700, color: Q['Q0.2'] ? th.amber : th.muted });
      D.sensorDot(c, th, 540, 124, !!I['I0.6'], LL.t('I0.6 closed'));
      D.fault(c, th, st.fault);
    },
  };

  // ───────────────────────── building elevator (5 floors, collective control) ─────────────────────────
  const LIFT_NAMES = ['G', '1', '2', '3', '4'];
  const LIFT_Y = (k) => 12 + (4 - k) * 62;            // top of floor band k
  const LIFT_COP = [[0, 4], [1, 4], [2, 4], [3, 4], [4, 4]];
  P.lift = {
    id: 'lift', name: LL.t('Building elevator (5 floors)'), blurb: LL.t('A passenger lift for a 5-storey building: car buttons and up/down hall buttons with call lamps, two-speed hoist with slow-down vanes, a door operator with limit switches and a photo-eye, overload, inspection and fire service.'),
    hmi: ['MW20'],
    groups: { car: LL.t('Car operating panel'), hall: LL.t('Hall call buttons') },
    inputs: [
      ...LIFT_NAMES.map((n, k) => ({ addr: 'I0.' + k, name: `${LL.t('Car button')} ${n}`, kind: 'pb', color: 'black', group: 'car' })),
      { addr: 'I0.5', name: LL.t('Door open button'), kind: 'pb', color: 'black', group: 'car' },
      { addr: 'I0.6', name: LL.t('Door close button'), kind: 'pb', color: 'black', group: 'car' },
      { addr: 'I0.7', name: LL.t('Car stop switch'), kind: 'pbnc', color: 'red', note: LL.t('Part of the safety chain: 1 = OK, 0 = pressed') },
      ...[0, 1, 2, 3].map((k) => ({ addr: 'I1.' + k, name: `${LL.tf('Hall {0} UP', LIFT_NAMES[k])}`, kind: 'pb', color: 'black', group: 'hall' })),
      ...[1, 2, 3, 4].map((k) => ({ addr: 'I1.' + (k + 3), name: `${LL.tf('Hall {0} DOWN', LIFT_NAMES[k])}`, kind: 'pb', color: 'black', group: 'hall' })),
      ...LIFT_NAMES.map((n, k) => ({ addr: 'I2.' + k, name: `${LL.t('Level at')} ${n}`, kind: 'sensor', note: `${LL.t('Door-zone sensor: 1 only while the car is level with floor')} ${n}` })),
      { addr: 'I3.0', name: LL.t('Slow-down vane UP'), kind: 'sensor', note: LL.t('1 in the last 0.35 floor below every floor (travelling up)') },
      { addr: 'I3.1', name: LL.t('Slow-down vane DOWN'), kind: 'sensor', note: LL.t('1 in the last 0.35 floor above every floor (travelling down)') },
      { addr: 'I3.2', name: LL.t('Overload'), kind: 'sensor', note: LL.t('Load weighing: 1 = too many passengers') },
      { addr: 'I3.3', name: LL.t('Door photo-eye clear'), kind: 'sensor', note: LL.t('1 = nobody in the doorway') },
      { addr: 'I3.4', name: LL.t('Door open limit'), kind: 'sensor' },
      { addr: 'I3.5', name: LL.t('Door closed limit'), kind: 'sensor' },
      { addr: 'I3.6', name: LL.t('Fire service key'), kind: 'sw' },
      { addr: 'I3.7', name: LL.t('Inspection mode'), kind: 'sw' },
      { addr: 'I4.0', name: LL.t('Inspection UP'), kind: 'pb', color: 'black' },
      { addr: 'I4.1', name: LL.t('Inspection DOWN'), kind: 'pb', color: 'black' },
    ],
    outputs: [
      { addr: 'Q0.0', name: LL.t('Hoist UP'), color: 'green' },
      { addr: 'Q0.1', name: LL.t('Hoist DOWN'), color: 'green' },
      { addr: 'Q0.2', name: LL.t('FAST speed'), color: 'amber' },
      { addr: 'Q0.3', name: LL.t('Door OPEN motor'), color: 'blue' },
      { addr: 'Q0.4', name: LL.t('Door CLOSE motor'), color: 'blue' },
      { addr: 'Q0.5', name: LL.t('Arrival gong'), color: 'amber' },
      { addr: 'Q0.6', name: LL.t('Overload buzzer'), color: 'red' },
      { addr: 'Q0.7', name: LL.t('Fire service lamp'), color: 'red' },
      { addr: 'Q1.0', name: LL.t('Lantern UP'), color: 'green' },
      { addr: 'Q1.1', name: LL.t('Lantern DOWN'), color: 'green' },
      ...LIFT_NAMES.map((n, k) => ({ addr: 'Q2.' + k, name: `${LL.t('Car call lamp')} ${n}`, color: 'white' })),
      ...[0, 1, 2, 3].map((k) => ({ addr: 'Q3.' + k, name: `${LL.tf('Hall {0} UP lamp', LIFT_NAMES[k])}`, color: 'white' })),
      ...[1, 2, 3, 4].map((k) => ({ addr: 'Q3.' + (k + 3), name: `${LL.tf('Hall {0} DOWN lamp', LIFT_NAMES[k])}`, color: 'white' })),
    ],
    actions: [
      { id: 'block', label: LL.t('Passenger blocks the door (2 s)'), run(st) { if (st.door > 0.3) st.personT = 2000; } },
      { id: 'overload', label: LL.t('Overload (too many people)'), toggle: true, run(st) { st.over = !st.over; } },
    ],
    hmiButtons(st) {
      const b = [];
      [0, 1, 2, 3].forEach((k) => b.push({ x: 108, y: LIFT_Y(k) + 18, w: 22, h: 22, addr: 'I1.' + k, label: '▲' }));
      [1, 2, 3, 4].forEach((k) => b.push({ x: 134, y: LIFT_Y(k) + 18, w: 22, h: 22, addr: 'I1.' + (k + 3), label: '▼' }));
      LIFT_NAMES.forEach((n, k) => b.push({ x: 392 + (k % 2) * 40, y: 110 + Math.floor(k / 2) * 36, w: 32, h: 30, addr: 'I0.' + k, label: n }));
      b.push({ x: 392, y: 222, w: 32, h: 28, addr: 'I0.5', label: '◀▶' }, { x: 432, y: 222, w: 32, h: 28, addr: 'I0.6', label: '▶◀' });
      return b;
    },
    init() { return { pos: 0, v: 0, door: 0, personT: 0, over: false, rough: 0, s0: 0, s1: 0, s2: 0, s3: 0, s4: 0, served: 0, opened: false, last: '', t: 0, fault: null }; },
    step(st, ctrl, Q, dt) {
      st.t += dt;
      const s = dt / 1000, up = Q['Q0.0'], dn = Q['Q0.1'];
      const level = [0, 1, 2, 3, 4].find((k) => Math.abs(st.pos - k) < 0.02);
      if (!st.fault) {
        if (up && dn) st.fault = LL.t('Hoist UP and DOWN energised together.');
        if ((up || dn) && st.door > 0.01) st.fault = st.fault || LL.t('The car moved with the door open!');
        if (Q['Q0.3'] && Q['Q0.4']) st.fault = st.fault || LL.t('Door OPEN and CLOSE motors on together.');
        if (Q['Q0.3'] && level === undefined && st.door < 0.02) st.fault = st.fault || LL.t('The door was opened between floors!');
        // hoist with acceleration; two speeds
        const want = up || dn ? (Q['Q0.2'] ? 1.0 : 0.25) : 0;
        if (want === 0) { if (st.v > 0.45) { st.rough++; st.last = `${LL.tf('Hard stop from full speed near floor {0}. Switch to slow speed at the slow-down vane.', LIFT_NAMES[Math.round(clamp(st.pos, 0, 4))])}`; } st.v = 0; }
        else st.v = st.v < want ? Math.min(want, st.v + 2 * s) : Math.max(want, st.v - 2 * s);
        st.pos += (up ? 1 : dn ? -1 : 0) * st.v * s;
        if (st.pos < -0.06) st.fault = st.fault || LL.t('The car ran through floor G into the pit (final limit).');
        if (st.pos > 4.06) st.fault = st.fault || LL.t('The car ran past floor 4 into the headroom (final limit).');
        // door operator
        st.door = clamp(st.door + ((Q['Q0.3'] ? 1 : 0) - (Q['Q0.4'] ? 1 : 0)) * s / 1.2, 0, 1);
        if (st.personT > 0) { st.personT -= dt; if (Q['Q0.4'] && st.door < 0.2) st.fault = st.fault || LL.t('The door closed on a passenger! Reopen when the photo-eye is interrupted.'); }
        const lv = [0, 1, 2, 3, 4].find((k) => Math.abs(st.pos - k) < 0.02);
        if (st.door > 0.98 && !st.opened && lv !== undefined) { st.opened = true; st['s' + lv]++; st.served++; }
        if (st.door < 0.5) st.opened = false;
      }
      const o = devices(this, ctrl);
      const lv = [0, 1, 2, 3, 4].find((k) => Math.abs(st.pos - k) < 0.02);
      for (let k = 0; k < 5; k++) o['I2.' + k] = lv === k ? 1 : 0;
      o['I3.0'] = [1, 2, 3, 4].some((k) => st.pos > k - 0.35 && st.pos < k - 0.03) ? 1 : 0;
      o['I3.1'] = [0, 1, 2, 3].some((k) => st.pos < k + 0.35 && st.pos > k + 0.03) ? 1 : 0;
      o['I3.2'] = st.over ? 1 : 0;
      o['I3.3'] = st.personT > 0 && st.door > 0.05 ? 0 : 1;
      o['I3.4'] = st.door > 0.98 ? 1 : 0;
      o['I3.5'] = st.door < 0.01 ? 1 : 0;
      return o;
    },
    draw(c, st, th, Q, I) {
      const sx = 204, sw = 92, fh = 62;
      // building
      c.fillStyle = th.inside; c.fillRect(sx, 12, sw, fh * 5);
      for (let k = 0; k < 5; k++) {
        const y = LIFT_Y(k);
        c.fillStyle = th.wall; c.fillRect(10, y + fh - 4, sx - 10, 5); c.fillRect(sx + sw, y + fh - 4, 50, 5);
        D.text(c, LIFT_NAMES[k], 22, y + 30, { size: 18, weight: 800, color: th.ink });
        D.text(c, 'served ' + st['s' + k], 44, y + 30, { size: 9, mono: true, color: th.muted, align: 'left' });
        // hall buttons with call lamps
        const btn = (x, a, lamp, sym) => { c.fillStyle = th.bezel; c.beginPath(); c.arc(x + 11, y + 29, 11, 0, 7); c.fill(); c.fillStyle = Q[lamp] ? th.amber : (I[a] ? th.on : th.knob); c.beginPath(); c.arc(x + 11, y + 29, 8, 0, 7); c.fill(); D.text(c, sym, x + 11, y + 29.5, { size: 9, weight: 800, color: Q[lamp] ? '#1d232a' : '#fff' }); };
        if (k < 4) btn(108, 'I1.' + k, 'Q3.' + k, '▲');
        if (k > 0) btn(134, 'I1.' + (k + 3), 'Q3.' + (k + 3), '▼');
        // hall lanterns at the floor where the car stands
        const here = Math.abs(st.pos - k) < 0.02;
        D.text(c, '▲', 176, y + 22, { size: 12, weight: 800, color: here && Q['Q1.0'] ? th.green : th.lampOff });
        D.text(c, '▼', 176, y + 38, { size: 12, weight: 800, color: here && Q['Q1.1'] ? th.green : th.lampOff });
        // shaft sensors
        D.sensorDot(c, th, sx + sw + 12, y + fh - 22, !!I['I2.' + k], 'I2.' + k);
        if (k < 4) { c.fillStyle = th.blue; c.globalAlpha = 0.25; c.fillRect(sx + sw + 2, y + fh + 2, 4, 0.35 * fh - 4); c.globalAlpha = 1; }
        if (k > 0) { c.fillStyle = th.amber; c.globalAlpha = 0.25; c.fillRect(sx - 6, y + fh - 4 - 0.35 * fh + 2, 4, 0.35 * fh - 4); c.globalAlpha = 1; }
      }
      // car
      const cy = 12 + (4 - st.pos) * fh;
      c.strokeStyle = th.metalDark; c.lineWidth = 2; c.beginPath(); c.moveTo(sx + sw / 2, 0); c.lineTo(sx + sw / 2, cy + 4); c.stroke();
      c.fillStyle = th.metal; D.rr(c, sx + 6, cy + 4, sw - 12, fh - 8, 5); c.fill();
      const dw = (sw - 28) / 2 * (1 - st.door);
      c.fillStyle = th.door; c.fillRect(sx + 14, cy + 10, dw, fh - 20); c.fillRect(sx + sw - 14 - dw, cy + 10, dw, fh - 20);
      c.strokeStyle = th.metalDark; c.lineWidth = 1; c.strokeRect(sx + 14, cy + 10, sw - 28, fh - 20);
      if (st.personT > 0 && st.door > 0.05) { c.fillStyle = th.red; c.beginPath(); c.arc(sx + sw / 2, cy + 22, 5, 0, 7); c.fill(); c.fillRect(sx + sw / 2 - 4, cy + 28, 8, 18); }
      if (st.over) D.text(c, LL.t('OVERLOAD'), sx + sw / 2, cy + fh / 2, { size: 10, mono: true, weight: 700, color: th.red });
      // car operating panel
      c.fillStyle = th.panel2; D.rr(c, 380, 20, 96, 240, 10); c.fill(); c.strokeStyle = th.line; c.stroke();
      c.fillStyle = '#16191b'; D.rr(c, 392, 32, 72, 62, 6); c.fill();
      const fl = Q['MW20'];
      D.text(c, fl >= 0 && fl <= 4 ? LIFT_NAMES[fl] : '–', 440, 64, { size: 34, weight: 800, mono: true, color: '#e9a100' });
      D.text(c, Q['Q1.0'] ? '▲' : Q['Q1.1'] ? '▼' : '', 408, 64, { size: 14, weight: 800, color: '#e9a100' });
      D.text(c, 'MW20', 428, 102, { size: 8, mono: true, color: th.muted });
      LIFT_NAMES.forEach((n, k) => {
        const x = 392 + (k % 2) * 40, y = 110 + Math.floor(k / 2) * 36;
        c.fillStyle = th.bezel; D.rr(c, x, y, 32, 30, 15); c.fill();
        c.strokeStyle = Q['Q2.' + k] ? th.amber : th.line; c.lineWidth = 2; c.stroke();
        D.text(c, n, x + 16, y + 15.5, { size: 12, weight: 800, color: Q['Q2.' + k] ? th.amber : (I['I0.' + k] ? th.on : '#e6e9ee') });
      });
      [['◀▶', 'I0.5', 392], ['▶◀', 'I0.6', 432]].forEach(([s2, a, x]) => { c.fillStyle = th.bezel; D.rr(c, x, 222, 32, 28, 6); c.fill(); D.text(c, s2, x + 16, 236, { size: 10, weight: 800, color: I[a] ? th.on : '#e6e9ee' }); });
      // status column
      const sp = Q['Q0.0'] || Q['Q0.1'] ? (Q['Q0.2'] ? 'FAST' : 'SLOW') : 'stopped';
      D.text(c, 'hoist  ' + (Q['Q0.0'] ? '▲ ' : Q['Q0.1'] ? '▼ ' : '') + sp, 492, 30, { size: 11, mono: true, weight: 700, color: Q['Q0.0'] || Q['Q0.1'] ? th.on : th.muted, align: 'left' });
      D.text(c, 'door   ' + (I['I3.5'] ? 'closed' : I['I3.4'] ? 'open' : Q['Q0.3'] ? 'opening' : Q['Q0.4'] ? 'closing' : 'stopped'), 492, 48, { size: 11, mono: true, weight: 700, color: th.ink, align: 'left' });
      const dots = [['I3.0', LL.t('slow-down ▲')], ['I3.1', LL.t('slow-down ▼')], ['I3.4', LL.t('door open lim')], ['I3.5', LL.t('door closed lim')], ['I3.3', 'photo-eye clear'], ['I3.2', 'overload'], ['I0.7', LL.t('car stop OK')]];
      dots.forEach(([a, n], i) => D.sensorDot(c, th, 500, 72 + i * 19, !!I[a], n));
      D.lamp(c, th, 506, 222, 6, !!Q['Q0.5'], 'amber', null); D.text(c, 'gong', 520, 222, { size: 9, mono: true, color: th.muted, align: 'left' });
      D.lamp(c, th, 506, 242, 6, !!Q['Q0.6'], 'red', null); D.text(c, 'overload', 520, 242, { size: 9, mono: true, color: th.muted, align: 'left' });
      D.lamp(c, th, 576, 222, 6, !!Q['Q0.7'], 'red', null); D.text(c, 'fire', 590, 222, { size: 9, mono: true, color: th.muted, align: 'left' });
      if (I['I3.7']) D.text(c, 'INSPECTION', 576, 244, { size: 9, mono: true, weight: 700, color: th.amber, align: 'left' });
      if (I['I3.6']) D.text(c, LL.t('FIRE SERVICE'), 492, 270, { size: 11, mono: true, weight: 800, color: th.red, align: 'left' });
      D.text(c, `${LL.t('hard stops')} ${st.rough}`, 632, 290, { size: 10, mono: true, weight: 700, color: st.rough ? th.red : th.muted, align: 'right' });
      D.fault(c, th, st.fault);
    },
  };

  // ───────────────────────── inspection conveyor with part tracking ─────────────────────────
  // Pockets (cleats) one pitch apart. Stations measured in pitches after the load point:
  // load 0, inspection 2, label printer 5 (= inspection + 3), reject jet 8 (= inspection + 6), end 11.
  const TRK_PATTERN = 'GGBGEGBBGGEGBGGB';
  const TRK = { insp: 2, label: 5, reject: 8, end: 11 };
  P.tracking = {
    id: 'tracking', name: LL.t('Inspection conveyor (part tracking)'), blurb: LL.t('Parts ride in pockets on a conveyor. A camera checks each part, a printer must label the good ones 3 pockets later and an air jet must blow the bad ones off 6 pockets later, while other parts are still in between. The classic job for a shift register.'),
    inputs: [
      { addr: 'I0.0', name: 'START', kind: 'pb', color: 'green' },
      { addr: 'I0.1', name: 'STOP', kind: 'pbnc', color: 'red' },
      { addr: 'I0.2', name: LL.t('Pitch cam'), kind: 'sensor', note: LL.t('On while a pocket is aligned with the stations: one rising edge per pocket') },
      { addr: 'I0.3', name: LL.t('Part present'), kind: 'sensor', note: LL.t('At the inspection station, valid while the cam is on') },
      { addr: 'I0.4', name: LL.t('Part OK (camera)'), kind: 'sensor', note: LL.t('1 = good part, valid while the cam is on') },
      { addr: 'I0.5', name: 'RESET', kind: 'pb', color: 'black' },
    ],
    outputs: [
      { addr: 'Q0.0', name: LL.t('Conveyor motor'), color: 'green' },
      { addr: 'Q0.1', name: LL.t('Label printer'), color: 'blue' },
      { addr: 'Q0.2', name: LL.t('Reject air jet'), color: 'amber' },
      { addr: 'Q0.3', name: LL.t('Running lamp'), color: 'green' },
      { addr: 'Q0.4', name: LL.t('Alarm lamp'), color: 'red' },
    ],
    actions: [
      { id: 'badBatch', label: LL.t('Bad batch (next 3 parts bad)'), run(st) { st.queue.push('B', 'B', 'B'); } },
      { id: 'gaps', label: LL.t('Feed gaps (next 2 pockets empty)'), run(st) { st.queue.push('E', 'E'); } },
    ],
    init() {
      const st = { x: 0.35, pk: {}, lab: {}, labT: {}, air: {}, gone: {}, next: 0, queue: [], goodOut: 0, nolabel: 0, rejected: 0, inspG: 0, inspB: 0, err: 0, last: '', prevCam: 0, t: 0, fault: null };
      for (let k = -11; k <= 0; k++) st.pk[k] = k >= -1 ? TRK_PATTERN[((k % 16) + 16) % 16] : 'E';
      st.next = 1;
      return st;
    },
    step(st, ctrl, Q, dt) {
      st.t += dt;
      const s = dt / 1000;
      if (Q['Q0.0']) st.x += s / 0.6;
      while (st.next <= Math.floor(st.x)) { const k = st.next++; st.pk[k] = st.queue.length ? st.queue.shift() : TRK_PATTERN[k % 16]; }
      const fr = st.x - Math.floor(st.x), cam = fr < 0.3 ? 1 : 0, base = Math.floor(st.x);
      const at = (d) => base - d;          // pocket index aligned with a station d pitches after the load
      const bad = (msg) => { st.err++; st.last = msg; };
      if (cam && !st.prevCam) { const c = st.pk[at(TRK.insp)]; if (c === 'G') st.inspG++; if (c === 'B') st.inspB++; }
      st.prevCam = cam;
      // label printer
      if (cam && Q['Q0.1']) {
        const k = at(TRK.label);
        st.labT[k] = (st.labT[k] || 0) + dt;
        if (st.labT[k] >= 100 && !st.lab[k]) { st.lab[k] = true; if (st.pk[k] === 'B') bad(LL.t('A BAD part was labelled.')); else if (st.pk[k] === 'E') bad(LL.t('A label was printed into an empty pocket.')); }
      }
      // reject jet
      if (cam && Q['Q0.2']) {
        const k = at(TRK.reject);
        st.air[k] = (st.air[k] || 0) + dt;
        if (st.air[k] >= 60 && !st.gone[k] && st.pk[k] !== 'E') { st.gone[k] = true; if (st.pk[k] === 'B') st.rejected++; else bad(LL.t('A GOOD part was blown off at the reject station.')); }
      }
      // end of the belt
      Object.keys(st.pk).forEach((key) => {
        const k = +key;
        if (st.x - k < TRK.end) return;
        const c = st.pk[k];
        if (!st.gone[k]) {
          if (c === 'G') { if (st.lab[k]) st.goodOut++; else { st.nolabel++; st.last = LL.t('A good part left without a label.'); } }
          if (c === 'B') bad(LL.t('A BAD part escaped to the customer.'));
        }
        delete st.pk[k]; delete st.lab[k]; delete st.labT[k]; delete st.air[k]; delete st.gone[k];
      });
      const o = devices(this, ctrl);
      const ins = st.pk[at(TRK.insp)];
      o['I0.2'] = cam; o['I0.3'] = cam && ins && ins !== 'E' ? 1 : 0; o['I0.4'] = cam && ins === 'G' ? 1 : 0;
      return o;
    },
    draw(c, st, th, Q, I) {
      const P0 = 30, PW = 52, belt = 210;
      const X = (d) => P0 + d * PW;          // screen x of a position d pitches after the load point
      // belt
      c.fillStyle = th.metalDark; D.rr(c, X(-0.4), belt, X(TRK.end + 0.3) - X(-0.4), 16, 8); c.fill();
      c.fillStyle = th.ground; c.fillRect(0, 300, 640, 6);
      // stations
      const stn = (d, name, sub, on) => { c.fillStyle = on ? th.amber : th.panel2; D.rr(c, X(d) - 22, 60, 44, 30, 6); c.fill(); c.strokeStyle = th.line; c.stroke(); D.text(c, name, X(d), 44, { size: 10, weight: 700, color: th.ink }); D.text(c, sub, X(d), 75, { size: 9, mono: true, color: on ? '#1d232a' : th.muted }); c.strokeStyle = th.line; c.setLineDash([3, 4]); c.beginPath(); c.moveTo(X(d), 92); c.lineTo(X(d), belt - 36); c.stroke(); c.setLineDash([]); };
      stn(0, 'load', '', false);
      stn(TRK.insp, 'camera', 'I0.3/4', !!I['I0.2'] && !!I['I0.3']);
      stn(TRK.label, 'printer', 'Q0.1', !!Q['Q0.1']);
      stn(TRK.reject, LL.t('air jet'), 'Q0.2', !!Q['Q0.2']);
      D.text(c, '+3', X(TRK.label), 104, { size: 10, mono: true, weight: 700, color: th.muted }); D.text(c, '+6', X(TRK.reject), 104, { size: 10, mono: true, weight: 700, color: th.muted });
      if (Q['Q0.2']) { c.strokeStyle = 'rgba(120,180,255,.8)'; c.lineWidth = 2; for (let i = -1; i <= 1; i++) { c.beginPath(); c.moveTo(X(TRK.reject) + i * 6, 96); c.lineTo(X(TRK.reject) + i * 12, belt - 30); c.stroke(); } }
      // reject bin
      c.fillStyle = th.panel2; c.fillRect(X(TRK.reject) - 26, belt + 34, 52, 50); c.strokeStyle = th.line; c.strokeRect(X(TRK.reject) - 26, belt + 34, 52, 50);
      for (let i = 0; i < Math.min(st.rejected, 6); i++) { c.fillStyle = '#d9534f'; D.rr(c, X(TRK.reject) - 22 + (i % 3) * 15, belt + 70 - Math.floor(i / 3) * 12, 13, 10, 2); c.fill(); }
      D.text(c, 'rejects ' + st.rejected, X(TRK.reject) + 32, belt + 62, { size: 10, mono: true, weight: 700, color: th.ink, align: 'left' });
      // pockets and parts
      Object.keys(st.pk).forEach((key) => {
        const k = +key, d = st.x - k;
        if (d < -0.4 || d > TRK.end + 0.3) return;
        const px = X(d);
        c.fillStyle = th.metal; c.fillRect(px - 24, belt - 6, 4, 8); c.fillRect(px + 20, belt - 6, 4, 8);
        const ct = st.pk[k];
        if (ct !== 'E' && !st.gone[k]) {
          c.fillStyle = ct === 'G' ? '#7fb3d5' : '#d9534f'; D.rr(c, px - 16, belt - 28, 32, 26, 4); c.fill();
          if (ct === 'B') { c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.moveTo(px - 6, belt - 20); c.lineTo(px + 6, belt - 9); c.moveTo(px + 6, belt - 20); c.lineTo(px - 6, belt - 9); c.stroke(); }
          if (st.lab[k]) { c.fillStyle = '#fff'; c.fillRect(px - 8, belt - 25, 16, 8); D.text(c, 'OK', px, belt - 20.5, { size: 7, weight: 800, color: '#1d232a' }); }
        }
      });
      // sensors and lamps
      D.sensorDot(c, th, X(TRK.insp) - 30, belt + 34, !!I['I0.2'], LL.t('cam I0.2'), 'left');
      D.sensorDot(c, th, X(TRK.insp) + 10, belt + 34, !!I['I0.3'], 'part');
      D.sensorDot(c, th, X(TRK.insp) + 10, belt + 52, !!I['I0.4'], 'OK');
      D.lamp(c, th, 560, 40, 7, !!Q['Q0.3'], 'green', null); D.lamp(c, th, 586, 40, 7, !!Q['Q0.4'], 'red', null);
      D.text(c, 'good out ' + st.goodOut + (st.nolabel ? '  unlabelled ' + st.nolabel : ''), 630, belt + 40, { size: 11, mono: true, weight: 700, color: th.ink, align: 'right' });
      D.text(c, 'errors ' + st.err, 630, belt + 58, { size: 11, mono: true, weight: 700, color: st.err ? th.red : th.muted, align: 'right' });
      if (st.last && st.err) D.text(c, st.last, 320, 332, { size: 11, weight: 700, color: th.red });
      D.fault(c, th, st.fault);
    },
  };

  // ───────────────────────── heat-treatment furnace (PT100, setpoint pot, blower VFD) ─────────────────────────
  const wob = (t, a) => Math.round(a * Math.sin(t / 370) + a * 0.6 * Math.sin(t / 133));   // deterministic sensor noise
  P.furnace = {
    id: 'furnace', name: LL.t('Heat-treatment furnace (analog)'), blurb: LL.t('An electric furnace with a PT100 temperature sensor (read in 0.1 °C), a setpoint potentiometer (0–10 V), a heater contactor, a safety trip and a cooling blower on a variable-speed drive (analog output).'),
    inputs: [
      { addr: 'I0.0', name: 'START', kind: 'pb', color: 'green' },
      { addr: 'I0.1', name: 'STOP', kind: 'pbnc', color: 'red' },
      { addr: 'I0.2', name: 'RESET', kind: 'pb', color: 'black' },
      { addr: 'I0.3', name: LL.t('Door closed'), kind: 'sensor', note: LL.t('1 = door closed') },
      { addr: 'AIW4', name: LL.t('Temperature (PT100)'), kind: 'sensor', note: LL.t('RTD module: value in 0.1 °C (253 = 25.3 °C). Wire break = 32767, short circuit = −32768.') },
      { addr: 'AIW6', name: LL.t('Setpoint knob'), kind: 'ana', min: 0, max: 27648, value: 18432, unit: 'V', note: '0–10 V = 0–27648 = 0–300 °C' },
    ],
    outputs: [
      { addr: 'Q0.0', name: LL.t('Heater contactor'), color: 'red' },
      { addr: 'Q0.1', name: LL.t('Circulation fan'), color: 'green' },
      { addr: 'Q0.2', name: LL.t('Alarm lamp'), color: 'red' },
      { addr: 'Q0.3', name: LL.t('Ready lamp'), color: 'green' },
      { addr: 'Q0.4', name: LL.t('Safety trip'), color: 'amber' },
      { addr: 'AQW4', name: LL.t('Cooling blower speed'), color: 'blue' },
    ],
    actions: [
      { id: 'door', label: LL.t('Open / close the door'), toggle: true, run(st) { st.door = !st.door; } },
      { id: 'wire', label: LL.t('Sensor wire break'), toggle: true, run(st) { st.wire = !st.wire; } },
      { id: 'short', label: LL.t('Sensor short circuit'), toggle: true, run(st) { st.short = !st.short; } },
      { id: 'weld', label: LL.t('Heater contactor welded'), toggle: true, run(st) { st.weld = !st.weld; } },
    ],
    init() { return { T: 20, Ts: 20, door: false, wire: false, short: false, weld: false, maxT: 20, t: 0, fault: null, last: '' }; },
    step(st, ctrl, Q, dt) {
      st.t += dt;
      const s = dt / 1000;
      const heat = !Q['Q0.4'] && (Q['Q0.0'] || st.weld) ? 12 : 0;
      const blower = Math.max(0, Math.min(27648, +Q['AQW4'] || 0)) / 27648;
      if (!st.fault) {
        st.T += (heat - (0.015 + (Q['Q0.1'] ? 0.004 : 0) + blower * 0.06 + (st.door ? 0.05 : 0)) * (st.T - 20)) * s;
        st.Ts += (st.T - st.Ts) * Math.min(1, s / 1.2);            // sensor lag 1.2 s
        st.maxT = Math.max(st.maxT, st.T);
        if (st.T > 400) st.fault = LL.t('The furnace overheated (over 400 °C): the parts are ruined.');
      }
      const o = devices(this, ctrl);
      o['I0.3'] = st.door ? 0 : 1;
      o['AIW4'] = st.wire ? 32767 : st.short ? -32768 : Math.round(st.Ts * 10) + wob(st.t, 3);
      return o;
    },
    draw(c, st, th, Q, I) {
      const x = 150, y = 40, w = 230, h = 220;
      c.fillStyle = th.metalDark; D.rr(c, x - 14, y - 14, w + 28, h + 28, 14); c.fill();
      const glow = Math.max(0, Math.min(1, (st.T - 60) / 300));
      c.fillStyle = `rgb(${Math.round(40 + 200 * glow)},${Math.round(40 + 70 * glow)},${Math.round(45 + 10 * glow)})`; D.rr(c, x, y, w, h, 8); c.fill();
      // heater coils
      c.strokeStyle = !Q['Q0.4'] && (Q['Q0.0'] || st.weld) ? '#ff7a2f' : th.metal; c.lineWidth = 4;
      for (let k = 0; k < 2; k++) { c.beginPath(); for (let i = 0; i <= 20; i++) { const xx = x + 18 + i * ((w - 36) / 20); c.lineTo(xx, y + (k ? h - 22 : 22) + (i % 2 ? 7 : -7)); } c.stroke(); }
      // parts on a tray
      c.fillStyle = th.metal; c.fillRect(x + 40, y + 150, w - 80, 8);
      for (let i = 0; i < 4; i++) { c.fillStyle = glow > 0.5 ? '#ffb070' : '#8c96a0'; D.rr(c, x + 50 + i * 36, y + 124, 26, 26, 3); c.fill(); }
      // door
      if (st.door) { c.fillStyle = th.panel2; c.globalAlpha = 0.85; c.fillRect(x + w + 14, y - 10, 30, h + 20); c.globalAlpha = 1; D.text(c, LL.t('DOOR OPEN'), x + w / 2, y + h / 2, { size: 14, weight: 800, color: '#fff' }); }
      // fan + blower
      const fanOn = !!Q['Q0.1'], bl = Math.max(0, Math.min(27648, +Q['AQW4'] || 0));
      c.save(); c.translate(x + w / 2, y + 70); c.rotate(fanOn ? st.t / 60 : 0); c.fillStyle = fanOn ? th.green : th.metal; for (let k = 0; k < 4; k++) { c.rotate(Math.PI / 2); c.fillRect(-3, 0, 6, 20); } c.restore();
      D.text(c, LL.t('circulation fan Q0.1'), x + w / 2, y + 102, { size: 9, mono: true, color: '#e6e9ee' });
      c.fillStyle = bl ? th.blue : th.metal; D.rr(c, x - 110, y + 150, 70, 46, 6); c.fill();
      D.text(c, 'blower', x - 75, y + 164, { size: 10, weight: 700, color: '#fff' });
      D.text(c, Math.round(bl / 27648 * 100) + ' %  AQW4', x - 75, y + 182, { size: 9, mono: true, color: '#fff' });
      if (bl) { c.strokeStyle = 'rgba(120,180,255,.7)'; c.lineWidth = 2; for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(x - 40, y + 160 + i * 12); c.lineTo(x - 4, y + 160 + i * 12); c.stroke(); } }
      // instruments
      const raw = I['AIW4'];
      c.fillStyle = '#16191b'; D.rr(c, 420, 30, 200, 92, 8); c.fill();
      D.text(c, raw === 32767 ? 'WIRE BREAK' : raw === -32768 ? 'SHORT' : (raw / 10).toFixed(1) + ' °C', 520, 62, { size: 24, weight: 800, mono: true, color: raw === 32767 || raw === -32768 ? '#ff6b6b' : '#e9a100' });
      D.text(c, 'AIW4 = ' + raw, 520, 92, { size: 11, mono: true, color: '#9fb0c4' });
      D.text(c, `${LL.tf('real {0} °C · max', st.T.toFixed(0))} ${st.maxT.toFixed(0)}`, 520, 110, { size: 9, mono: true, color: '#6c7f95' });
      const sp = +I['AIW6'] || 0;
      D.text(c, `${LL.tf('setpoint knob AIW6 = {0}  ({1} V)', sp, (sp / 2764.8).toFixed(1))}`, 420, 140, { size: 10, mono: true, color: th.ink, align: 'left' });
      D.lamp(c, th, 440, 180, 8, !!Q['Q0.3'], 'green', 'ready'); D.lamp(c, th, 490, 180, 8, !!Q['Q0.2'], 'red', 'alarm');
      D.lamp(c, th, 540, 180, 8, !!Q['Q0.4'], 'amber', 'trip'); D.lamp(c, th, 590, 180, 8, !!Q['Q0.0'], 'red', 'heater');
      D.sensorDot(c, th, 440, 236, !!I['I0.3'], LL.t('door closed I0.3'));
      if (st.weld) D.text(c, LL.t('contactor welded!'), 520, 262, { size: 11, weight: 700, color: th.red });
      D.fault(c, th, st.fault);
    },
  };

  // ───────────────────────── bag-filling scale (load cell) ─────────────────────────
  const BAG_TARE = [80, 90, 70, 85, 100, 75];   // empty bag weights in 10 g units
  P.weigher = {
    id: 'weigher', name: LL.t('Bag-filling scale (load cell)'), blurb: LL.t('A load cell weighs the bag while two gates feed material: a coarse gate for speed and a fine gate for accuracy. Material still falling when a gate closes ("in flight") lands in the bag afterwards. Every bag must hold 25.00 kg ± 0.05 kg net.'),
    inputs: [
      { addr: 'I0.0', name: 'START', kind: 'pb', color: 'green' },
      { addr: 'I0.1', name: 'STOP', kind: 'pbnc', color: 'red' },
      { addr: 'I0.2', name: 'RESET', kind: 'pb', color: 'black' },
      { addr: 'I0.3', name: LL.t('Bag in place'), kind: 'sensor' },
      { addr: 'AIW8', name: LL.t('Weight (load cell)'), kind: 'sensor', note: LL.t('Weighing module: gross weight in 10 g units (2534 = 25.34 kg), bag included') },
    ],
    outputs: [
      { addr: 'Q0.0', name: LL.t('Coarse gate'), color: 'amber' },
      { addr: 'Q0.1', name: LL.t('Fine gate'), color: 'amber' },
      { addr: 'Q0.2', name: LL.t('Release bag'), color: 'blue' },
      { addr: 'Q0.3', name: LL.t('OK lamp'), color: 'green' },
      { addr: 'Q0.4', name: LL.t('Out of tolerance lamp'), color: 'red' },
    ],
    actions: [
      { id: 'faster', label: LL.t('Wetter material (flows faster)'), toggle: true, run(st) { st.fast = !st.fast; } },
    ],
    init() { return { bag: true, tare: BAG_TARE[0], n: 0, w: 0, pipe: [], relT: 0, newT: 0, fast: false, good: 0, bad: 0, lastNet: 0, last: '', t: 0, fault: null }; },
    step(st, ctrl, Q, dt) {
      st.t += dt;
      const s = dt / 1000, k = st.fast ? 1.5 : 1;
      // material leaving the gates now lands 0.3 s later (in flight)
      st.pipe.push({ t: st.t, c: Q['Q0.0'] ? 300 * k * s : 0, f: Q['Q0.1'] ? 40 * k * s : 0 });
      while (st.pipe.length && st.t - st.pipe[0].t >= 300) { const p = st.pipe.shift(), m = p.c + p.f; if (m) { if (st.bag) st.w += m; else st.fault = st.fault || LL.t('Material poured onto the floor: no bag under the spout.'); } }
      if (st.bag && st.w > 4000) st.fault = st.fault || LL.t('The bag overflowed (over 40 kg).');
      if (Q['Q0.2'] && st.bag) { st.relT += dt; if (st.relT >= 300) {
        const net = Math.round(st.w);
        st.lastNet = net;
        if (Math.abs(net - 2500) <= 5) st.good++; else { st.bad++; st.last = `${LL.tf('Bag with {0} kg net (25.00 ± 0.05 required).', (net / 100).toFixed(2))}`; }
        st.bag = false; st.w = 0; st.relT = 0; st.newT = 1500;
      } } else st.relT = 0;
      if (!st.bag && st.newT > 0) { st.newT -= dt; if (st.newT <= 0) { st.bag = true; st.n++; st.tare = BAG_TARE[st.n % BAG_TARE.length]; } }
      const o = devices(this, ctrl);
      o['I0.3'] = st.bag ? 1 : 0;
      const coarse = st.pipe.some((p) => p.c > 0);      // the coarse stream shakes the reading
      o['AIW8'] = st.bag ? Math.round(st.tare + st.w + (coarse ? wob(st.t * 3, 6) : 0)) : 0;
      return o;
    },
    draw(c, st, th, Q, I) {
      // hopper
      c.fillStyle = th.metal; c.beginPath(); c.moveTo(150, 20); c.lineTo(330, 20); c.lineTo(260, 110); c.lineTo(220, 110); c.closePath(); c.fill();
      c.fillStyle = '#b8a07a'; c.beginPath(); c.moveTo(160, 30); c.lineTo(320, 30); c.lineTo(300, 55); c.lineTo(180, 55); c.closePath(); c.fill();
      // gates
      c.fillStyle = Q['Q0.0'] ? th.amber : th.metalDark; c.fillRect(214, 112, 26, 12); D.text(c, 'coarse', 200, 118, { size: 9, mono: true, color: th.muted, align: 'right' });
      c.fillStyle = Q['Q0.1'] ? th.amber : th.metalDark; c.fillRect(244, 112, 16, 12); D.text(c, 'fine', 266, 118, { size: 9, mono: true, color: th.muted, align: 'left' });
      // falling material
      st.pipe.forEach((p) => { const yy = 128 + (st.t - p.t) / 300 * 70; c.fillStyle = '#b8a07a'; if (p.c) c.fillRect(220, yy, 16, 3); if (p.f) c.fillRect(248, yy, 6, 3); });
      // bag on the scale
      if (st.bag) {
        const fill = Math.min(1, st.w / 3000);
        c.fillStyle = '#e9e1cf'; D.rr(c, 190, 230 - 30, 100, 70, 10); c.fill();
        c.fillStyle = '#b8a07a'; c.fillRect(196, 266 - fill * 60, 88, fill * 60);
        D.text(c, 'bag', 240, 214, { size: 10, weight: 700, color: '#6b5a3a' });
      }
      c.fillStyle = th.metalDark; c.fillRect(160, 272, 160, 12); c.fillRect(170, 284, 10, 20); c.fillRect(300, 284, 10, 20);
      D.text(c, LL.t('load cell'), 240, 296, { size: 9, mono: true, color: th.muted });
      if (Q['Q0.2']) D.text(c, LL.t('→ release'), 340, 240, { size: 12, weight: 700, color: th.blue, align: 'left' });
      // indicator
      c.fillStyle = '#16191b'; D.rr(c, 400, 30, 220, 96, 8); c.fill();
      const raw = I['AIW8'] || 0;
      D.text(c, (raw / 100).toFixed(2) + ' kg', 510, 64, { size: 26, weight: 800, mono: true, color: '#7CFC9A' });
      D.text(c, `${LL.tf('AIW8 = {0}  (gross)', raw)}`, 510, 96, { size: 11, mono: true, color: '#9fb0c4' });
      D.text(c, `${LL.tf('empty bag {0} kg', (st.tare / 100).toFixed(2))}`, 510, 114, { size: 9, mono: true, color: '#6c7f95' });
      D.lamp(c, th, 430, 160, 8, !!Q['Q0.3'], 'green', 'OK'); D.lamp(c, th, 480, 160, 8, !!Q['Q0.4'], 'red', 'tolerance');
      D.sensorDot(c, th, 540, 160, !!I['I0.3'], LL.t('bag I0.3'));
      D.text(c, 'good ' + st.good + '   bad ' + st.bad, 620, 210, { size: 12, mono: true, weight: 700, color: st.bad ? th.red : th.ink, align: 'right' });
      D.text(c, `${LL.tf('last bag {0} kg net', (st.lastNet / 100).toFixed(2))}`, 620, 230, { size: 10, mono: true, color: th.muted, align: 'right' });
      if (st.fast) D.text(c, LL.t('material flows faster'), 620, 250, { size: 10, mono: true, weight: 700, color: th.amber, align: 'right' });
      D.fault(c, th, st.fault);
    },
  };

  // ───────────────────────── conveyor line with three variable-speed drives ─────────────────────────
  const VFD_K = [1, 2, 3];
  P.vfdline = {
    id: 'vfdline', name: LL.t('Conveyor line with 3 drives (VFD)'), blurb: LL.t('Three conveyors in a row, each on a variable-speed drive with Ready / Running / Fault feedback, a run command, a fault reset and an analog speed reference. Boxes travel from conveyor 1 to 3. The same drive logic three times: the perfect job for a reusable block.'),
    inputs: [
      { addr: 'I0.0', name: 'START', kind: 'pb', color: 'green' },
      { addr: 'I0.1', name: 'STOP', kind: 'pbnc', color: 'red' },
      { addr: 'I0.2', name: 'RESET', kind: 'pb', color: 'black' },
      { addr: 'AIW0', name: LL.t('Speed knob'), kind: 'ana', min: 0, max: 27648, value: 20736, unit: 'V', note: LL.t('0–10 V = 0 … 27648 = 0 … 100 % speed') },
      ...VFD_K.flatMap((k) => [
        { addr: 'I' + k + '.0', name: `${LL.tf('Drive {0} ready', k)}`, kind: 'sensor', note: LL.t('Drive healthy and able to run') },
        { addr: 'I' + k + '.1', name: `${LL.tf('Drive {0} running', k)}`, kind: 'sensor', note: LL.t('Drive output active (it received the run command)') },
        { addr: 'I' + k + '.2', name: `${LL.tf('Drive {0} fault', k)}`, kind: 'sensor', note: LL.t('Drive tripped; needs a fault reset') },
      ]),
    ],
    outputs: [
      { addr: 'Q0.0', name: LL.t('Line running lamp'), color: 'green' },
      { addr: 'Q0.1', name: LL.t('Fault lamp'), color: 'red' },
      ...VFD_K.flatMap((k) => [
        { addr: 'Q' + k + '.0', name: `${LL.tf('Drive {0} run', k)}`, color: 'green' },
        { addr: 'Q' + k + '.1', name: `${LL.tf('Drive {0} fault reset', k)}`, color: 'amber' },
        { addr: 'AQW' + 2 * k, name: `${LL.tf('Drive {0} speed ref', k)}`, color: 'blue' },
      ]),
    ],
    actions: [
      ...VFD_K.map((k) => ({ id: 'jam' + k, label: `${LL.tf('Jam conveyor {0} (overload)', k)}`, toggle: true, run(st) { st.d[k].jam = !st.d[k].jam; } })),
      { id: 'wire2', label: LL.t('Drive 2 run wire broken'), toggle: true, run(st) { st.d[2].wire = !st.d[2].wire; } },
      { id: 'wire3', label: LL.t('Drive 3 run wire broken'), toggle: true, run(st) { st.d[3].wire = !st.d[3].wire; } },
      { id: 'wire3', label: LL.t('Drive 3 run wire broken'), toggle: true, run(st) { st.d[3].wire = !st.d[3].wire; } },
    ],
    init() {
      const d = {};
      VFD_K.forEach((k) => (d[k] = { v: 0, fault: false, jam: false, wire: false, olT: 0, prevRst: 0, trips: 0, resets: 0 }));
      return { d, boxes: [], spawnT: 0, out: 0, pileT: [0, 0, 0, 0], t: 0, fault: null, last: '' };
    },
    step(st, ctrl, Q, dt) {
      st.t += dt;
      const s = dt / 1000;
      VFD_K.forEach((k) => {
        const d = st.d[k];
        const rst = Q['Q' + k + '.1'] ? 1 : 0;
        if (rst && !d.prevRst && d.fault && !d.jam) { d.fault = false; d.resets++; }
        d.prevRst = rst;
        d.run = !!Q['Q' + k + '.0'] && !d.wire && !d.fault;
        const ref = Math.max(0, Math.min(27648, +Q['AQW' + 2 * k] || 0)) / 27648;
        const target = d.run ? ref : 0;
        d.v = d.v < target ? Math.min(target, d.v + 0.5 * s) : Math.max(target, d.v - (d.fault ? 1.2 : 0.5) * s);
        if (d.run && d.jam) { d.olT += dt; if (d.olT > 800) { d.fault = true; d.trips++; d.olT = 0; } } else d.olT = 0;
        if (d.jam) d.v = Math.min(d.v, 0.03);
      });
      // a conveyor must not feed a conveyor that stands still
      if (!st.fault) [1, 2].forEach((k) => {
        if (st.d[k].v > 0.05 && st.d[k + 1].v < 0.02) { st.pileT[k] += dt; if (st.pileT[k] > 1500) st.fault = `${LL.tf('Conveyor {0} kept running while conveyor {1} stood still: boxes piled up at the transfer. Start downstream first, stop upstream first.', k, k + 1)}`; }
        else st.pileT[k] = 0;
      });
      // boxes
      if (!st.fault) {
        if (st.d[1].v > 0.05) { st.spawnT += dt; if (st.spawnT > 3000 && !st.boxes.some((b) => b.x < 0.3)) { st.boxes.push({ x: 0 }); st.spawnT = 0; } }
        st.boxes.forEach((b) => { const k = Math.min(3, Math.floor(b.x) + 1); b.x += st.d[k].v * 0.4 * s; });
        const before = st.boxes.length; st.boxes = st.boxes.filter((b) => b.x < 3); st.out += before - st.boxes.length;
      }
      const o = devices(this, ctrl);
      VFD_K.forEach((k) => { const d = st.d[k]; o['I' + k + '.0'] = d.fault ? 0 : 1; o['I' + k + '.1'] = d.run ? 1 : 0; o['I' + k + '.2'] = d.fault ? 1 : 0; });
      return o;
    },
    draw(c, st, th, Q, I) {
      const X0 = 30, W = 190, Y = 150;
      VFD_K.forEach((k, i) => {
        const d = st.d[k], x = X0 + i * (W + 6);
        c.fillStyle = th.metalDark; D.rr(c, x, Y, W, 18, 9); c.fill();
        if (d.v > 0.01) { c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 2; c.setLineDash([6, 8]); c.lineDashOffset = -st.t * 0.03 * d.v * 3; c.beginPath(); c.moveTo(x + 8, Y + 9); c.lineTo(x + W - 8, Y + 9); c.stroke(); c.setLineDash([]); }
        if (d.jam) D.text(c, LL.t('JAMMED'), x + W / 2, Y + 36, { size: 10, weight: 800, color: th.red });
        // drive cabinet
        const dx = x + W / 2 - 50, dy = 210;
        c.fillStyle = th.panel2; D.rr(c, dx, dy, 100, 92, 8); c.fill(); c.strokeStyle = d.fault ? th.red : th.line; c.lineWidth = d.fault ? 2.5 : 1; c.stroke();
        D.text(c, LL.t('DRIVE ') + k, dx + 50, dy + 13, { size: 10, weight: 800, color: th.ink });
        c.fillStyle = '#16191b'; D.rr(c, dx + 10, dy + 22, 80, 22, 4); c.fill();
        D.text(c, d.fault ? 'FAULT' : (d.v * 50).toFixed(1) + ' Hz', dx + 50, dy + 33.5, { size: 12, weight: 800, mono: true, color: d.fault ? '#ff6b6b' : '#7CFC9A' });
        D.sensorDot(c, th, dx + 14, dy + 56, !!I['I' + k + '.0'], 'rdy'); D.sensorDot(c, th, dx + 14, dy + 72, !!I['I' + k + '.1'], 'run');
        D.sensorDot(c, th, dx + 60, dy + 56, !!I['I' + k + '.2'], 'flt');
        D.text(c, `${LL.tf('ref {0}%', Math.round((+Q['AQW' + 2 * k] || 0) / 276.48))}`, dx + 70, dy + 72, { size: 9, mono: true, color: th.muted });
        if (d.wire) D.text(c, LL.t('run wire broken'), dx + 50, dy + 86, { size: 9, weight: 700, color: th.red });
        D.text(c, 'conveyor ' + k, x + W / 2, Y - 50, { size: 10, mono: true, color: th.muted });
      });
      st.boxes.forEach((b) => { const k = Math.min(2, Math.floor(b.x)); const x = X0 + k * (W + 6) + (b.x - k) * W; c.fillStyle = th.box; D.rr(c, x - 14, Y - 26, 28, 26, 3); c.fill(); c.strokeStyle = th.boxEdge; c.lineWidth = 1.5; c.stroke(); });
      D.lamp(c, th, 560, 40, 8, !!Q['Q0.0'], 'green', 'running'); D.lamp(c, th, 610, 40, 8, !!Q['Q0.1'], 'red', 'fault');
      D.text(c, `${LL.t('boxes out')} ${st.out}`, 30, 30, { size: 12, mono: true, weight: 700, color: th.ink, align: 'left' });
      D.fault(c, th, st.fault);
    },
  };

  // ───────────────────────── booster pump station (PID pressure control) ─────────────────────────
  P.booster = {
    id: 'booster', name: LL.t('Booster pump station (PID)'), blurb: LL.t('A pump on a variable-speed drive keeps the water pressure in a building constant while people open and close taps. The pressure sensor (IO-Link) gives the pressure directly in 0.01 bar. The classic job for a PID controller.'),
    inputs: [
      { addr: 'I0.0', name: 'START', kind: 'pb', color: 'green' },
      { addr: 'I0.1', name: 'STOP', kind: 'pbnc', color: 'red' },
      { addr: 'I0.2', name: LL.t('Drive ready'), kind: 'sensor' },
      { addr: 'AIW0', name: LL.t('Pressure (0.01 bar)'), kind: 'sensor', note: LL.t('IO-Link pressure sensor: 400 = 4.00 bar') },
    ],
    outputs: [
      { addr: 'Q0.0', name: LL.t('Pump drive run'), color: 'green' },
      { addr: 'Q0.1', name: LL.t('Running lamp'), color: 'green' },
      { addr: 'Q0.2', name: LL.t('Low pressure alarm'), color: 'red' },
      { addr: 'AQW0', name: LL.t('Pump speed ref'), color: 'blue' },
    ],
    actions: [
      { id: 'more', label: LL.t('Open more taps (+2)'), run(st) { st.taps = Math.min(6, st.taps + 2); } },
      { id: 'less', label: LL.t('Close taps (−2)'), run(st) { st.taps = Math.max(0, st.taps - 2); } },
      { id: 'burst', label: LL.t('Pipe burst'), toggle: true, run(st) { st.burst = !st.burst; } },
    ],
    init() { return { P: 0, Ps: 0, v: 0, taps: 2, maxP: 0, maxCb: 0, t: 0, fault: null, hist: [] }; },
    step(st, ctrl, Q, dt) {
      st.t += dt;
      const s = dt / 1000;
      const run = !!Q['Q0.0'];
      const ref = run ? Math.max(0, Math.min(27648, +Q['AQW0'] || 0)) / 27648 : 0;
      st.v = st.v < ref ? Math.min(ref, st.v + 0.6 * s) : Math.max(ref, st.v - 0.6 * s);
      const H0 = 7 * st.v * st.v;                                   // shut-off pressure at this speed
      const qp = st.P < H0 ? 160 * st.v * Math.sqrt(1 - st.P / H0) : 0;   // pump flow, l/min
      const qd = (st.taps + 0.4 + (st.burst ? 30 : 0)) * 9 * Math.sqrt(Math.max(0, st.P));        // taps + a small leak, l/min
      st.P = Math.max(0, st.P + (qp - qd) * 0.012 * s);
      st.Ps += (st.P - st.Ps) * Math.min(1, s / 0.3);
      if (st.t > 1500) { st.maxP = Math.max(st.maxP, st.P); st.maxCb = Math.round(st.maxP * 100); }
      if (st.P > 6.5) st.fault = st.fault || LL.t('Pressure above 6.5 bar: the safety valve blew.');
      if (st.t % 100 < dt) { st.hist.push(st.P); if (st.hist.length > 240) st.hist.shift(); }
      const o = devices(this, ctrl);
      o['I0.2'] = 1;
      o['AIW0'] = Math.round(st.Ps * 100 + wob(st.t, 0.6));
      return o;
    },
    draw(c, st, th, Q, I) {
      // pipe & pump
      c.fillStyle = th.pipe; c.fillRect(40, 220, 360, 14);
      c.fillStyle = Q['Q0.0'] ? th.blue : th.metal; c.beginPath(); c.arc(90, 227, 30, 0, 7); c.fill();
      c.save(); c.translate(90, 227); c.rotate(st.t / 1000 * st.v * 12); c.strokeStyle = '#fff'; c.lineWidth = 3; for (let k = 0; k < 3; k++) { c.rotate(2.09); c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 22); c.stroke(); } c.restore();
      D.text(c, `${LL.tf('pump {0} %', Math.round(st.v * 100))}`, 90, 275, { size: 11, mono: true, weight: 700, color: th.ink });
      // pressure tank
      c.fillStyle = th.metal; D.rr(c, 170, 150, 50, 70, 20); c.fill();
      // taps
      for (let k = 0; k < 6; k++) { const x = 260 + k * 22, on = k < st.taps; c.fillStyle = on ? th.water : th.metalDark; c.fillRect(x, 234, 8, 18); if (on) { c.fillStyle = th.water; c.fillRect(x + 2, 252, 4, 20 + Math.min(20, st.P * 4)); } }
      D.text(c, `${(st.taps)} ${LL.t('taps open')}`, 315, 300, { size: 11, mono: true, color: th.muted });
      // gauge
      c.fillStyle = '#16191b'; D.rr(c, 430, 30, 190, 80, 8); c.fill();
      D.text(c, (I['AIW0'] / 100).toFixed(2) + ' bar', 525, 62, { size: 24, weight: 800, mono: true, color: '#7CFC9A' });
      D.text(c, 'AIW0 = ' + I['AIW0'], 525, 92, { size: 11, mono: true, color: '#9fb0c4' });
      // trend
      const tx = 40, ty = 30, tw = 360, tht = 100;
      c.fillStyle = th.panel2; D.rr(c, tx, ty, tw, tht, 6); c.fill();
      const yOf = (p) => ty + tht - (p / 7) * tht;
      c.strokeStyle = th.amber; c.setLineDash([4, 4]); c.beginPath(); c.moveTo(tx, yOf(4)); c.lineTo(tx + tw, yOf(4)); c.stroke(); c.setLineDash([]);
      c.strokeStyle = th.blue; c.lineWidth = 2; c.beginPath(); st.hist.forEach((p, i) => { const x = tx + (i / 240) * tw; if (i) c.lineTo(x, yOf(p)); else c.moveTo(x, yOf(p)); }); c.stroke();
      D.text(c, LL.t('pressure trend (24 s) · dashed = 4 bar'), tx + 6, ty + 10, { size: 9, mono: true, color: th.muted, align: 'left' });
      D.lamp(c, th, 460, 150, 8, !!Q['Q0.1'], 'green', 'running'); D.lamp(c, th, 520, 150, 8, !!Q['Q0.2'], 'red', LL.t('low P'));
      D.text(c, `${LL.tf('speed ref {0} %', Math.round((+Q['AQW0'] || 0) / 276.48))}`, 525, 200, { size: 11, mono: true, color: th.ink });
      D.fault(c, th, st.fault);
    },
  };

  // ───────────────────────── pump station alarm panel (annunciator) ─────────────────────────
  const ALARM_NAMES = ['—', LL.t('Oil pressure low'), LL.t('Motor overload'), LL.t('Bearing hot')];
  P.alarms = {
    id: 'alarms', name: LL.t('Pump station: alarm panel'), blurb: LL.t('A large pump with three protection signals: oil pressure, motor overload and bearing temperature. The operator panel has an alarm lamp for each, a horn and an ACK button. When something goes wrong, the pump must stop and the operator must see what happened, even if it was short.'),
    inputs: [
      { addr: 'I0.0', name: LL.t('Oil pressure low'), kind: 'sensor', note: LL.t('1 = oil pressure too low (pressure switch)') },
      { addr: 'I0.1', name: LL.t('Motor overload'), kind: 'sensor', note: LL.t('1 = the overload relay tripped') },
      { addr: 'I0.2', name: LL.t('Bearing hot'), kind: 'sensor', note: LL.t('1 = bearing temperature too high') },
      { addr: 'I0.3', name: 'START', kind: 'pb', color: 'green' },
      { addr: 'I0.4', name: 'STOP', kind: 'pbnc', color: 'red' },
      { addr: 'I0.5', name: 'ACK', kind: 'pb', color: 'black' },
    ],
    outputs: [
      { addr: 'Q0.0', name: LL.t('Oil lamp'), color: 'red' },
      { addr: 'Q0.1', name: LL.t('Overload lamp'), color: 'red' },
      { addr: 'Q0.2', name: LL.t('Bearing lamp'), color: 'red' },
      { addr: 'Q0.4', name: LL.t('Pump motor'), color: 'green' },
      { addr: 'Q0.5', name: LL.t('Horn'), color: 'amber' },
    ],
    hmi: ['MW20'],
    actions: [
      { id: 'oil', label: LL.t('Oil pressure low'), toggle: true, run(st) { st.c[0] = !st.c[0]; } },
      { id: 'ovl', label: LL.t('Motor overload'), toggle: true, run(st) { st.c[1] = !st.c[1]; } },
      { id: 'temp', label: LL.t('Bearing hot'), toggle: true, run(st) { st.c[2] = !st.c[2]; } },
      { id: 'spike', label: LL.t('Oil pressure dips for 0.3 s'), run(st) { st.spike = 300; } },
      { id: 'cascade', label: LL.t('Oil pump breaks (chain of alarms)'), run(st) { st.casc = 1; } },
      { id: 'fix', label: LL.t('Repair the oil pump'), run(st) { st.casc = 0; } },
    ],
    init() { return { c: [false, false, false], spike: 0, casc: 0, raw: [0, 0, 0], dry: 0, hot: 0, horn: 0, t: 0, fault: null }; },
    step(st, ctrl, Q, dt) {
      st.t += dt;
      if (st.spike > 0) st.spike -= dt;
      if (st.casc > 0) st.casc += dt;
      st.raw = [st.c[0] || st.spike > 0 || st.casc > 0, st.c[1] || st.casc > 1200, st.c[2] || st.casc > 600].map((x) => (x ? 1 : 0));
      const run = !!Q['Q0.4'];
      st.dry = run && st.raw[0] ? st.dry + dt : 0;
      st.hot = run && st.raw[1] ? st.hot + dt : 0;
      if (st.dry > 2500) st.fault = st.fault || LL.t('The pump ran without oil pressure for 2.5 s: the bearings seized.');
      if (st.hot > 3000) st.fault = st.fault || LL.t('The motor kept running on overload for 3 s: the winding burnt.');
      if (Q['Q0.5']) st.horn += dt;
      const o = devices(this, ctrl);
      o['I0.0'] = st.raw[0]; o['I0.1'] = st.raw[1]; o['I0.2'] = st.raw[2];
      return o;
    },
    draw(c, st, th, Q, I, tags) {
      // annunciator
      c.fillStyle = th.panel; D.rr(c, 20, 20, 360, 150, 12); c.fill(); c.strokeStyle = th.line; c.lineWidth = 1; c.stroke();
      D.text(c, LL.t('ALARM PANEL'), 36, 36, { size: 10, weight: 700, color: th.muted, align: 'left' });
      ['Q0.0', 'Q0.1', 'Q0.2'].forEach((q, i) => {
        const x = 36 + i * 114, on = !!Q[q];
        c.fillStyle = on ? th.red : th.lampOff; D.rr(c, x, 50, 104, 60, 6); c.fill();
        if (on) { c.shadowColor = th.red; c.shadowBlur = 16; c.fill(); c.shadowBlur = 0; }
        D.text(c, ALARM_NAMES[i + 1].toUpperCase(), x + 52, 74, { size: 11, weight: 800, color: on ? '#fff' : th.muted });
        D.text(c, q, x + 52, 94, { size: 10, mono: true, color: on ? '#ffe' : th.muted });
        D.text(c, 'field: ' + (st.raw[i] ? 'FAULT' : 'ok'), x + 52, 126, { size: 10, mono: true, weight: 700, color: st.raw[i] ? th.red : th.muted });
      });
      // first-out display
      const fo = Q['MW20'] | 0;
      c.fillStyle = '#16191b'; D.rr(c, 36, 140, 330, 22, 4); c.fill();
      D.text(c, 'FIRST OUT (MW20 = ' + fo + '): ' + (ALARM_NAMES[fo] || '?'), 46, 151, { size: 10, mono: true, weight: 700, color: fo ? '#ffb4b4' : '#7d8b9c', align: 'left' });
      // horn
      const hx = 450, hy = 80, on = !!Q['Q0.5'];
      c.fillStyle = on ? th.amber : th.metal; c.beginPath(); c.moveTo(hx - 24, hy - 12); c.lineTo(hx, hy - 12); c.lineTo(hx + 26, hy - 30); c.lineTo(hx + 26, hy + 30); c.lineTo(hx, hy + 12); c.lineTo(hx - 24, hy + 12); c.closePath(); c.fill();
      if (on) { c.strokeStyle = th.amber; c.lineWidth = 3; for (let k = 1; k <= 3; k++) { const r = 16 + k * 12 + (st.t / 40) % 12; c.globalAlpha = 1 - k * 0.25; c.beginPath(); c.arc(hx + 26, hy, r, -0.6, 0.6); c.stroke(); } c.globalAlpha = 1; }
      D.text(c, 'HORN Q0.5', hx, hy + 48, { size: 11, weight: 700, color: th.ink });
      // pump + motor
      const px = 120, py = 250, run = !!Q['Q0.4'];
      c.fillStyle = th.metalDark; c.fillRect(40, py - 6, 300, 12);
      c.fillStyle = run ? th.green : th.metal; D.rr(c, px - 50, py - 34, 100, 68, 10); c.fill();
      D.text(c, LL.t('MOTOR'), px, py - 8, { size: 12, weight: 800, color: '#fff' });
      D.text(c, run ? 'RUNNING' : 'stopped', px, py + 12, { size: 10, mono: true, weight: 700, color: '#fff' });
      c.fillStyle = th.blue; c.beginPath(); c.arc(px + 160, py, 34, 0, 7); c.fill();
      c.save(); c.translate(px + 160, py); c.rotate(run ? st.t / 120 : 0); c.strokeStyle = '#fff'; c.lineWidth = 4; for (let k = 0; k < 4; k++) { c.rotate(1.57); c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 26); c.stroke(); } c.restore();
      D.text(c, LL.t('PUMP'), px + 160, py + 50, { size: 11, weight: 700, color: th.ink });
      D.text(c, `${LL.tf('oil {0}   bearing', st.raw[0] ? 'LOW' : 'ok')} ${st.raw[2] ? 'HOT' : 'ok'}`, 490, py - 10, { size: 11, mono: true, color: st.raw[0] || st.raw[2] ? th.red : th.muted });
      if (st.casc > 0) D.text(c, LL.t('oil pump broken: alarms follow'), 490, py + 12, { size: 10, mono: true, color: th.red });
      D.fault(c, th, st.fault);
    },
  };

  // ───────────────────────── cut-to-length line with an encoder ─────────────────────────
  P.feeder = {
    id: 'feeder', name: LL.t('Cut-to-length line (encoder)'), blurb: LL.t('Steel strip comes off a coil and a feed roll pushes it under a knife. A measuring wheel with an encoder (10 pulses per mm) tells the PLC exactly how far the strip moved. Pieces must be cut to length within ±1.5 mm.'),
    inputs: [
      { addr: 'I0.0', name: LL.t('Encoder track A'), kind: 'sensor', note: LL.t('10 pulses per mm: up to 4000 pulses/s, far too fast for a normal input') },
      { addr: 'I0.1', name: LL.t('Knife up'), kind: 'sensor' },
      { addr: 'I0.2', name: LL.t('Knife down'), kind: 'sensor' },
      { addr: 'I0.3', name: 'START', kind: 'pb', color: 'green' },
      { addr: 'I0.4', name: 'STOP', kind: 'pbnc', color: 'red' },
      { addr: 'HC0', name: LL.t('High-speed counter'), kind: 'sensor', note: LL.t('Counts every encoder pulse in hardware: 10 pulses = 1 mm') },
    ],
    outputs: [
      { addr: 'Q0.0', name: LL.t('Feed fast'), color: 'green' },
      { addr: 'Q0.1', name: LL.t('Feed slow (creep)'), color: 'green' },
      { addr: 'Q0.2', name: LL.t('Knife down'), color: 'amber' },
      { addr: 'Q0.3', name: LL.t('Reset counter HC0'), color: 'blue' },
      { addr: 'Q0.4', name: LL.t('Running lamp'), color: 'green' },
    ],
    hmi: ['MW10'],
    actions: [],
    init() { return { v: 0, pos: 0, cnt: 0, k: 0, cut: false, pieces: 0, good: 0, bad: 0, lastLen: 0, rest: 0, log: [], t: 0, fault: null }; },
    step(st, ctrl, Q, dt) {
      st.t += dt;
      const s = dt / 1000;
      const tgt = Q['Q0.0'] ? 400 : Q['Q0.1'] ? 40 : 0;
      st.v = st.v < tgt ? Math.min(tgt, st.v + 4000 * s) : Math.max(tgt, st.v - 4000 * s);
      const d = st.v * s;
      st.pos += d; st.cnt += d * 10;
      if (Q['Q0.3']) st.cnt = 0;
      st.k = clamp(st.k + (Q['Q0.2'] ? 1 : -1) * s / 0.25, 0, 1);
      if (st.k > 0.05 && st.v > 1) st.fault = st.fault || LL.t('The strip was pushed against the knife: feed only with the knife up.');
      if (st.k >= 1 && !st.cut) {
        st.cut = true;
        const len = st.pos, target = (+Q['MW10'] || 0) > 0 ? +Q['MW10'] : 500;
        st.pos = 0; st.pieces++; st.lastLen = Math.round(len * 10);
        if (Math.abs(len - target) <= 1.5) st.good++;
        else { st.bad++; st.last = `${LL.tf('piece {0} is {1} mm, it should be {2} mm', st.pieces, len.toFixed(1), target)}`; }
        st.log.push(len); if (st.log.length > 6) st.log.shift();
      }
      if (st.k < 0.5) st.cut = false;
      st.rest = Math.round(st.pos);
      if (st.pos > 3500) st.fault = st.fault || LL.t('The strip ran into the end stop (3.5 m): it was never stopped at the length.');
      const o = devices(this, ctrl);
      o['I0.0'] = Math.floor(st.cnt * 2) % 2;
      o['I0.1'] = st.k < 0.02 ? 1 : 0;
      o['I0.2'] = st.k > 0.98 ? 1 : 0;
      o['HC0'] = Math.floor(st.cnt);
      return o;
    },
    draw(c, st, th, Q, I) {
      const y = 190, kx = 330;
      // coil
      c.fillStyle = th.metalDark; c.beginPath(); c.arc(70, y - 50, 48, 0, 7); c.fill();
      c.fillStyle = th.metal; c.beginPath(); c.arc(70, y - 50, 18, 0, 7); c.fill();
      c.save(); c.translate(70, y - 50); c.rotate(-st.cnt / 3000); c.strokeStyle = th.pipe; c.lineWidth = 2; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 46); c.stroke(); c.restore();
      // strip: from coil to the knife, then the piece being measured beyond the knife
      c.fillStyle = th.metal; c.fillRect(70, y - 4, kx - 70, 8);
      const scale = 0.4, pieceW = Math.min(st.pos * scale, 260);
      c.fillStyle = th.metal; c.fillRect(kx, y - 4, pieceW, 8);
      // feed rolls + measuring wheel with encoder
      [[200, y - 16], [200, y + 16]].forEach(([x, yy], k) => { c.fillStyle = Q['Q0.0'] || Q['Q0.1'] ? th.green : th.metalDark; c.beginPath(); c.arc(x, yy, 12, 0, 7); c.fill(); c.save(); c.translate(x, yy); c.rotate((k ? -1 : 1) * st.cnt / 200); c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.moveTo(-10, 0); c.lineTo(10, 0); c.stroke(); c.restore(); });
      D.text(c, LL.t('feed roll'), 200, y + 42, { size: 10, color: th.muted });
      c.fillStyle = th.blue; c.beginPath(); c.arc(270, y - 18, 13, 0, 7); c.fill();
      c.save(); c.translate(270, y - 18); c.rotate(st.cnt / 150); c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 11); c.stroke(); c.restore();
      D.text(c, 'encoder', 270, y - 42, { size: 10, color: th.muted });
      // knife
      const ky = y - 70 + st.k * 62;
      c.fillStyle = th.metalDark; c.fillRect(kx - 14, 40, 28, ky - 40);
      c.fillStyle = Q['Q0.2'] ? th.amber : th.pipe; c.beginPath(); c.moveTo(kx - 16, ky); c.lineTo(kx + 16, ky); c.lineTo(kx + 4, ky + 10); c.lineTo(kx - 16, ky + 10); c.closePath(); c.fill();
      D.sensorDot(c, th, kx + 34, 52, !!I['I0.1'], 'up');
      D.sensorDot(c, th, kx + 34, 74, !!I['I0.2'], 'down');
      // ruler from the knife
      c.strokeStyle = th.muted; c.lineWidth = 1;
      for (let mm = 0; mm <= 600; mm += 50) { const x = kx + mm * scale; c.beginPath(); c.moveTo(x, y + 12); c.lineTo(x, y + (mm % 100 ? 17 : 22)); c.stroke(); if (mm % 100 === 0) D.text(c, mm, x, y + 32, { size: 9, mono: true, color: th.muted }); }
      const tgt = (+Q['MW10'] || 0) > 0 ? +Q['MW10'] : 500;
      c.strokeStyle = th.amber; c.setLineDash([4, 3]); c.beginPath(); c.moveTo(kx + tgt * scale, y - 26); c.lineTo(kx + tgt * scale, y + 12); c.stroke(); c.setLineDash([]);
      D.text(c, `${LL.tf('target {0} mm', tgt)}`, kx + tgt * scale, y - 34, { size: 9, mono: true, color: th.amber });
      // readout
      c.fillStyle = '#16191b'; D.rr(c, 410, 26, 210, 92, 8); c.fill();
      D.text(c, 'HC0 = ' + (I['HC0'] || 0), 515, 46, { size: 15, weight: 800, mono: true, color: '#7CFC9A' });
      D.text(c, `${LL.tf('= {0} mm since reset', ((I['HC0'] || 0) / 10).toFixed(1))}`, 515, 66, { size: 10, mono: true, color: '#9fb0c4' });
      D.text(c, `${LL.tf('strip past knife {0} mm', st.pos.toFixed(1))}`, 515, 84, { size: 10, mono: true, color: '#9fb0c4' });
      D.text(c, `${LL.tf('speed {0} mm/s', Math.round(st.v))}`, 515, 102, { size: 10, mono: true, color: '#9fb0c4' });
      D.text(c, `${LL.tf('pieces {0}   good {1}   bad', st.pieces, st.good)} ${st.bad}`, 320, 262, { size: 12, mono: true, weight: 700, color: st.bad ? th.red : th.ink });
      D.text(c, 'last: ' + st.log.slice(-4).map((x) => x.toFixed(1)).join('  ') + (st.log.length ? ' mm' : '—'), 320, 282, { size: 10, mono: true, color: th.muted });
      D.lamp(c, th, 590, 160, 8, !!Q['Q0.4'], 'green', 'running');
      D.fault(c, th, st.fault);
    },
  };

  // ───────────────────────── two machines on a network (handshake) ─────────────────────────
  const PART_TYPES = [1, 2, 2, 1, 2, 1, 1, 2, 2, 2, 1, 2];
  P.handover = {
    id: 'handover', name: LL.t('Two machines on a network'), blurb: LL.t('Machine A, with its own PLC, makes parts and hands them over to your machine B. The two PLCs talk over PROFINET: the signals from A appear in your PLC as inputs I8.x and the word AIW20, and what you write to Q8.x and AQW20 arrives in A. A part may only move when both sides agree.'),
    inputs: [
      { addr: 'I0.0', name: LL.t('Part at infeed'), kind: 'sensor' },
      { addr: 'I0.1', name: LL.t('Part at outfeed'), kind: 'sensor', note: LL.t('A robot takes the part once it has stood here for 1 s') },
      { addr: 'I0.2', name: 'RESET', kind: 'pb', color: 'blue' },
      { addr: 'I0.3', name: 'START', kind: 'pb', color: 'green' },
      { addr: 'I0.4', name: 'STOP', kind: 'pbnc', color: 'red' },
      { addr: 'I8.0', name: LL.t('From A: heartbeat'), kind: 'sensor', note: LL.t('Over the network: A toggles it every 0.5 s while A runs and the link is up') },
      { addr: 'I8.1', name: LL.t('From A: part ready'), kind: 'sensor', note: LL.t('A has a part for you. AIW20 is valid while this is on') },
      { addr: 'AIW20', name: LL.t('From A: part type'), kind: 'sensor', note: LL.t('1 = red, 2 = blue, 0 = no part offered') },
    ],
    outputs: [
      { addr: 'Q0.0', name: LL.t('Conveyor B'), color: 'green' },
      { addr: 'Q0.1', name: LL.t('Comm fault lamp'), color: 'red' },
      { addr: 'Q0.2', name: LL.t('Running lamp'), color: 'green' },
      { addr: 'Q8.0', name: LL.t('To A: heartbeat'), color: 'blue' },
      { addr: 'Q8.1', name: LL.t('To A: ready to receive'), color: 'blue' },
      { addr: 'Q8.2', name: LL.t('To A: part received'), color: 'blue' },
      { addr: 'AQW20', name: LL.t('To A: parts counted'), color: 'blue' },
    ],
    hmi: ['MW10', 'MW12'],
    actions: [
      { id: 'cable', label: LL.t('Unplug the network cable'), toggle: true, run(st) { st.cable = !st.cable; } },
    ],
    init() { return { t: 0, cable: false, hbA: 0, hbT: 0, seenHb: 0, hbAge: 0, aErr: 0, make: 1200, has: false, type: 0, n: 0, as: 0, aT: 0, parts: [], stood: 0, out: 0, red: 0, blue: 0, sentRed: 0, sentBlue: 0, sent: 0, cntErr: 0, totErr: 0, fault: null }; },
    step(st, ctrl, Q, dt) {
      st.t += dt;
      const s = dt / 1000, link = !st.cable;
      const QA = link ? Q : {};                              // what machine A receives from you
      // A's heartbeat and A's watchdog on yours
      st.hbT += dt; if (st.hbT >= 500) { st.hbT = 0; st.hbA = st.hbA ? 0 : 1; }
      const hb = QA['Q8.0'] ? 1 : 0;
      if (hb !== st.seenHb) { st.seenHb = hb; st.hbAge = 0; } else st.hbAge += dt;
      st.aErr = st.hbAge > 2000 ? 1 : 0;
      // A makes parts
      if (!st.has) { st.make -= dt; if (st.make <= 0) { st.has = true; st.type = PART_TYPES[st.n++ % PART_TYPES.length]; st.make = 2500; } }
      // A's side of the handshake
      st.aT += dt;
      const go = (n) => { st.as = n; st.aT = 0; };
      if ((!link || st.aErr) && st.as !== 2) { if (st.as === 3 || st.as === 4) go(0); if (st.as === 1) go(0); }
      else if (st.as === 0) { if (st.has) go(1); }
      else if (st.as === 1) { if (QA['Q8.1']) go(2); }
      else if (st.as === 2) {
        if (st.aT >= 600) {
          if (st.parts.some((p) => p.x < 0.3)) st.fault = st.fault || LL.t('Machine A pushed a part onto a part that was still at your infeed: collision.');
          st.parts.push({ x: 0, type: st.type, st: 0 });
          if (st.type === 1) st.sentRed++; else st.sentBlue++;
          st.sent++; st.has = false; go(3);
        }
      } else if (st.as === 3) {
        if (QA['Q8.2']) go(4);
        else if (st.aT > 5000) st.fault = st.fault || LL.t('Machine A: handshake timeout. The part arrived but "part received" (Q8.2) never came.');
      } else if (st.as === 4) {
        if (!QA['Q8.2']) go(0);
        else if (st.aT > 5000) st.fault = st.fault || LL.t('Machine A: "part received" (Q8.2) stayed on: A cannot offer the next part.');
      }
      // your conveyor and the robot
      if (Q['Q0.0']) st.parts.forEach((p) => (p.x += 0.4 * s));
      st.parts.forEach((p) => { if (p.x >= 0.9 && !Q['Q0.0']) p.st += dt; else p.st = 0; });
      if (st.parts.some((p) => p.x > 1.02)) st.fault = st.fault || LL.t('A part fell off the end of conveyor B: stop it at the outfeed.');
      st.parts = st.parts.filter((p) => { if (p.st >= 1000) { st.out++; if (p.type === 1) st.red++; else st.blue++; return false; } return true; });
      st.cntErr = Math.abs((Q['MW10'] | 0) - st.sentRed) + Math.abs((Q['MW12'] | 0) - st.sentBlue);
      st.totErr = Math.abs((Q['AQW20'] | 0) - st.sent);
      const o = devices(this, ctrl);
      o['I0.0'] = st.parts.some((p) => p.x < 0.1) ? 1 : 0;
      o['I0.1'] = st.parts.some((p) => p.x >= 0.9) ? 1 : 0;
      const offer = st.as >= 1 && st.as <= 3;
      o['I8.0'] = link ? st.hbA : 0;
      o['I8.1'] = link && offer ? 1 : 0;
      o['AIW20'] = link && offer ? st.type : 0;
      return o;
    },
    draw(c, st, th, Q, I) {
      const col = (t) => (t === 1 ? th.red : th.blue);
      // machine A
      c.fillStyle = th.panel2; D.rr(c, 20, 40, 190, 170, 10); c.fill(); c.strokeStyle = th.line; c.lineWidth = 1; c.stroke();
      D.text(c, 'MACHINE A  (PLC A)', 115, 56, { size: 11, weight: 800, color: th.ink });
      const aTxt = st.cable ? LL.t('no link') : st.aErr ? LL.t('comm fault: B silent') : ['idle', LL.t('offering a part'), 'pushing', LL.t('waiting: received?'), LL.t('waiting: received off')][st.as];
      D.text(c, aTxt, 115, 76, { size: 10, mono: true, weight: 700, color: st.cable || st.aErr ? th.red : th.muted });
      c.fillStyle = th.metalDark; c.fillRect(40, 150, 170, 12);
      if (st.has) { const px = st.as === 2 ? 150 + Math.min(1, st.aT / 600) * 70 : 150; c.fillStyle = col(st.type); D.rr(c, px, 126, 26, 24, 4); c.fill(); }
      D.lamp(c, th, 60, 98, 6, !st.cable && !!st.hbA, 'green', '', 'heartbeat');
      D.text(c, `${LL.t('counted by B:')} ${Q['AQW20'] | 0}`, 140, 98, { size: 10, mono: true, color: th.muted });
      // network
      c.strokeStyle = st.cable ? th.red : th.green; c.lineWidth = 3; c.setLineDash(st.cable ? [6, 6] : []);
      c.beginPath(); c.moveTo(115, 40); c.lineTo(115, 20); c.lineTo(520, 20); c.lineTo(520, 40); c.stroke(); c.setLineDash([]);
      D.text(c, st.cable ? 'PROFINET: CABLE UNPLUGGED' : 'PROFINET', 318, 30, { size: 10, mono: true, weight: 700, color: st.cable ? th.red : th.muted });
      // signals table
      const sig = [[LL.t('I8.0 heartbeat A'), I['I8.0']], [LL.t('I8.1 part ready'), I['I8.1']], ['AIW20 type ' + (I['AIW20'] | 0), (I['AIW20'] | 0) > 0], [LL.t('Q8.0 heartbeat B'), Q['Q8.0']], [LL.t('Q8.1 ready to receive'), Q['Q8.1']], [LL.t('Q8.2 part received'), Q['Q8.2']]];
      sig.forEach(([t, v], k) => { const x = 236 + (k > 2 ? 140 : 0), y = 52 + (k % 3) * 18; c.fillStyle = v ? th.on : th.chip; D.rr(c, x, y - 7, 10, 10, 2); c.fill(); D.text(c, t, x + 14, y - 2, { size: 10, mono: true, color: th.ink, align: 'left' }); });
      // machine B
      const x0 = 236, x1 = 600, y = 162;
      c.fillStyle = th.metalDark; D.rr(c, x0, y, x1 - x0, 14, 7); c.fill();
      st.parts.forEach((p) => { c.fillStyle = col(p.type); D.rr(c, x0 + p.x * (x1 - x0 - 26), y - 24, 26, 24, 4); c.fill(); });
      D.sensorDot(c, th, x0 + 8, y + 32, !!I['I0.0'], 'infeed');
      D.sensorDot(c, th, x0 + 0.92 * (x1 - x0 - 26), y + 32, !!I['I0.1'], 'outfeed');
      D.text(c, LL.t('MACHINE B  (your PLC)'), 418, 118, { size: 11, weight: 800, color: th.ink });
      D.text(c, `${LL.tf('robot took: {0} red, {1} blue   ·   your count MW10 = {2}, MW12 =', st.red, st.blue, Q['MW10'] | 0)} ${Q['MW12'] | 0}`, 320, 236, { size: 10, mono: true, color: th.muted });
      D.lamp(c, th, 470, 268, 7, !!Q['Q0.2'], 'green', 'running'); D.lamp(c, th, 540, 268, 7, !!Q['Q0.1'], 'red', LL.t('comm fault'));
      D.fault(c, th, st.fault);
    },
  };

  // ───────────────────────── worn operator panel: bouncing buttons, noisy knob ─────────────────────────
  P.oldpanel = {
    id: 'oldpanel', name: LL.t('Worn operator panel'), blurb: LL.t('An old panel on a real machine: the push buttons bounce (the contact chatters for about 60 ms each time it is pressed or released) and the speed knob has electrical noise on its cable. Programs that work on the trainer panel can go wrong here.'),
    inputs: [
      { addr: 'I0.0', name: 'PB1', kind: 'pb', color: 'green', note: LL.t('Worn: bounces for about 60 ms on press and on release') },
      { addr: 'I0.1', name: 'PB2', kind: 'pb', color: 'green', note: LL.t('Worn: bounces for about 60 ms on press and on release') },
      { addr: 'I0.2', name: 'PB3', kind: 'pb', color: 'black', note: LL.t('Worn: bounces for about 60 ms on press and on release') },
      { addr: 'I0.3', name: 'STOP', kind: 'pbnc', color: 'red' },
      { addr: 'AIW0', name: LL.t('Speed knob'), kind: 'ana', min: 0, max: 27648, value: 13824, unit: 'V', note: LL.t('0–10 V = 0–27648, with a little noise on the cable') },
    ],
    outputs: ['green', 'amber', 'blue', 'red'].map((col, i) => ({ addr: 'Q0.' + i, name: 'L' + (i + 1), color: col })),
    actions: [
      { id: 'newbtn', label: LL.t('Fit new buttons (no bounce)'), toggle: true, run(st) { st.newbtn = !st.newbtn; } },
      { id: 'quiet', label: LL.t('Shielded knob cable (no noise)'), toggle: true, run(st) { st.quiet = !st.quiet; } },
    ],
    init() { return { t: 0, last: {}, chg: {}, bounces: 0, hist: [], newbtn: false, quiet: false }; },
    step(st, ctrl, Q, dt) {
      st.t += dt;
      const o = devices(this, ctrl);
      ['I0.0', 'I0.1', 'I0.2'].forEach((a) => {
        const raw = o[a];
        if (st.last[a] !== raw) { if (st.last[a] !== undefined) st.chg[a] = st.t; st.last[a] = raw; }
        const age = st.chg[a] == null ? 1e9 : st.t - st.chg[a];
        if (!st.newbtn && age < 60) { const flip = (age >= 20 && age < 30) || (age >= 50 && age < 60); o[a] = flip ? (raw ? 0 : 1) : raw; if (flip) st.bounces++; }   // uneven bounce: 20 on, 10 off, 20 on, 10 off
      });
      if (!st.quiet) o['AIW0'] = clamp(Math.round(o['AIW0'] + wob(st.t * 7, 15)), 0, 27648);
      st.hist.push(o['I0.1']); if (st.hist.length > 60) st.hist.shift();
      return o;
    },
    draw(c, st, th, Q, I, tags) {
      c.fillStyle = th.panel; D.rr(c, 16, 16, 608, 328, 14); c.fill(); c.strokeStyle = th.line; c.lineWidth = 1; c.stroke();
      this.outputs.forEach((o, i) => D.lamp(c, th, 90 + i * 110, 80, 18, !!Q[o.addr], o.color, (tags && tags[o.addr]) || o.name, o.addr));
      D.text(c, LL.t('PB2 AS THE PLC SEES IT (last 0.6 s)'), 40, 160, { size: 10, weight: 700, color: th.muted, align: 'left' });
      c.fillStyle = '#16191b'; D.rr(c, 40, 172, 560, 60, 6); c.fill();
      c.strokeStyle = '#7CFC9A'; c.lineWidth = 2; c.beginPath();
      st.hist.forEach((v, i) => { const x = 50 + i * 9.1, y = v ? 186 : 218; if (i) { c.lineTo(x, c._py); c.lineTo(x, y); } else c.moveTo(x, y); c._py = y; });
      c.stroke();
      D.text(c, st.newbtn ? LL.t('new buttons: clean signal') : `${LL.tf('worn buttons: {0} bounce flips so far', st.bounces)}`, 320, 250, { size: 11, mono: true, color: st.newbtn ? th.muted : th.amber });
      D.text(c, `${LL.t('knob AIW0 =')} ${I['AIW0'] || 0}${st.quiet ? '  (shielded)' : '  (noisy)'}`, 320, 290, { size: 13, mono: true, weight: 700, color: th.ink });
    },
  };

  // ───────────────────────── servo gantry (motion control) ─────────────────────────
  const GANTRY_TYPES = [1, 0, 0, 1, 0, 1, 1, 0];   // 1 = metal, 0 = plastic
  P.gantry = {
    id: 'gantry', name: LL.t('Servo gantry (motion control)'), blurb: LL.t('A pick-and-place gantry with two servo axes: X moves left / right on a toothed belt (0 … 600 mm), Z moves the vacuum gripper down (0 = top … 200 mm). The PLC drives them with motion instructions (PLCopen MC_…). Parts arrive at the pick station at X = 100 mm; box A is at X = 350 mm, box B at X = 550 mm.'),
    axes: { AX0: { name: 'X', min: 0, max: 600, acc: 3000, vmax: 800, homeVel: 80 }, AX1: { name: 'Z', min: 0, max: 200, acc: 3000, vmax: 400, homeVel: 40 } },
    inputs: [
      { addr: 'I0.0', name: LL.t('X home switch'), kind: 'sensor', note: LL.t('At the left end of X (reference switch for homing)') },
      { addr: 'I0.1', name: LL.t('Z home switch'), kind: 'sensor', note: LL.t('Gripper at the top (reference switch for homing Z)') },
      { addr: 'I0.2', name: LL.t('Vacuum OK'), kind: 'sensor', note: LL.t('The gripper holds a part') },
      { addr: 'I0.3', name: LL.t('Part at pick'), kind: 'sensor' },
      { addr: 'I0.4', name: LL.t('Metal part'), kind: 'sensor', note: LL.t('Inductive sensor at the pick station') },
      { addr: 'I0.5', name: 'START', kind: 'pb', color: 'green' },
      { addr: 'I0.6', name: 'STOP', kind: 'pbnc', color: 'red' },
      { addr: 'I0.7', name: 'RESET', kind: 'pb', color: 'blue' },
      { addr: 'I1.0', name: 'SERVO ON', kind: 'sw' },
      { addr: 'I1.1', name: 'JOG X+', kind: 'pb', color: 'black' },
      { addr: 'I1.2', name: 'JOG X−', kind: 'pb', color: 'black' },
    ],
    outputs: [
      { addr: 'Q0.0', name: LL.t('Vacuum'), color: 'blue' },
      { addr: 'Q0.1', name: LL.t('Ready lamp'), color: 'green' },
      { addr: 'Q0.2', name: LL.t('Fault lamp'), color: 'red' },
      { addr: 'Q0.3', name: LL.t('Running lamp'), color: 'green' },
    ],
    hmi: ['MW10'],
    actions: [
      { id: 'jam', label: LL.t('X belt jammed (drive overload)'), toggle: true, run(st) { st.jam = !st.jam; } },
      { id: 'zdown', label: LL.t('Power cut left Z down (80 mm)'), run(st) { st.z = 80; } },
      { id: 'vacloss', label: LL.t('Vacuum leak'), toggle: true, run(st) { st.vacloss = !st.vacloss; } },
    ],
    init() { return { x: 230, z: 0, hold: null, part: null, next: 600, n: 0, picked: 0, placed: 0, inA: 0, inB: 0, wrong: 0, dropped: 0, jam: false, xfault: 0, vacloss: false, boxA: [], boxB: [], t: 0, fault: null }; },
    step(st, ctrl, Q, dt) {
      st.t += dt;
      const s = dt / 1000;
      const vx = +Q['AX0.V'] || 0, vz = +Q['AX1.V'] || 0;
      if (st.jam && Math.abs(vx) > 1) st.xfault = 1;
      if (!st.jam) st.xfault = 0;
      if (!st.xfault) st.x += vx * s;
      st.z += vz * s;
      if (st.x < -15 || st.x > 615) st.fault = st.fault || LL.t('X ran into its mechanical end stop.');
      if (st.z < -10) st.fault = st.fault || LL.t('Z ran into its upper end stop.');
      if (Math.abs(vx) > 1 && st.z > 40) st.fault = st.fault || `${LL.tf('X moved while the gripper was down (Z = {0} mm): it hit the boxes. Lift Z first.', Math.round(st.z))}`;
      const atPick = Math.abs(st.x - 100) < 6;
      if (st.z > 185) st.fault = st.fault || `${LL.tf('The gripper hit the table (Z = {0} mm).', Math.round(st.z))}`;
      if (atPick && st.part && !st.hold && st.z > 176) st.fault = st.fault || LL.t('The gripper crushed the part: pick at Z = 170 mm.');
      // parts arrive at the pick station
      if (!st.part && !(st.hold && atPick && st.z > 150)) { st.next -= dt; if (st.next <= 0) { st.part = { metal: GANTRY_TYPES[st.n++ % GANTRY_TYPES.length] }; st.next = 1500; } }
      // vacuum
      const vac = !!Q['Q0.0'] && !st.vacloss;
      if (vac && !st.hold && st.part && atPick && st.z >= 164 && st.z <= 176) { st.hold = st.part; st.part = null; st.picked++; }
      if (st.hold && st.vacloss && st.z < 150) { st.dropped++; st.hold = null; st.last = LL.t('the part fell off the gripper'); }
      if (st.hold && !Q['Q0.0']) {
        const inA = Math.abs(st.x - 350) < 12, inB = Math.abs(st.x - 550) < 12;
        if ((inA || inB) && st.z >= 100) {
          st.placed++;
          if (inA) { st.inA++; st.boxA.push(st.hold.metal); } else { st.inB++; st.boxB.push(st.hold.metal); }
          if ((inA && !st.hold.metal) || (inB && st.hold.metal)) st.wrong++;
        } else { st.dropped++; st.last = `${LL.tf('the part was released at X = {0}, Z = {1} mm', Math.round(st.x), Math.round(st.z))}`; }
        st.hold = null;
      }
      st.xr = Math.round(st.x); st.zr = Math.round(st.z);
      const o = devices(this, ctrl);
      o['I0.0'] = st.x <= 1 ? 1 : 0;
      o['I0.1'] = st.z <= 1 ? 1 : 0;
      o['I0.2'] = st.hold && vac ? 1 : 0;
      o['I0.3'] = st.part ? 1 : 0;
      o['I0.4'] = st.part && st.part.metal ? 1 : 0;
      o['AX0.FAULT'] = st.xfault;
      return o;
    },
    draw(c, st, th, Q, I) {
      const X = (mm) => 40 + mm * 0.9, Y = (mm) => 70 + mm * 0.9;
      // rail
      c.fillStyle = th.metalDark; D.rr(c, X(-20), 40, X(620) - X(-20), 16, 4); c.fill();
      for (let k = 0; k <= 600; k += 100) { D.text(c, k, X(k), 32, { size: 9, mono: true, color: th.muted }); }
      // table, pick station, boxes
      c.fillStyle = th.metal; c.fillRect(X(-20), Y(186), X(620) - X(-20), 10);
      c.fillStyle = th.metalDark; c.fillRect(X(60), Y(180), X(140) - X(60), 6);
      D.text(c, 'pick', X(100), Y(204) + 6, { size: 10, color: th.muted });
      [[350, LL.t('A metal'), st.boxA], [550, LL.t('B plastic'), st.boxB]].forEach(([x, label, list]) => {
        c.strokeStyle = th.ink; c.lineWidth = 2; c.beginPath(); c.moveTo(X(x - 30), Y(110)); c.lineTo(X(x - 30), Y(186)); c.lineTo(X(x + 30), Y(186)); c.lineTo(X(x + 30), Y(110)); c.stroke();
        list.slice(-6).forEach((m, k) => { c.fillStyle = m ? th.metal : th.amber; c.fillRect(X(x - 24) + (k % 3) * 16, Y(176) - Math.floor(k / 3) * 12, 14, 10); });
        D.text(c, 'box ' + label, X(x), Y(204) + 6, { size: 10, color: th.muted });
      });
      if (st.part) { c.fillStyle = st.part.metal ? th.metal : th.amber; c.strokeStyle = th.ink; c.lineWidth = 1; c.fillRect(X(88), Y(170), 22, Y(180) - Y(170)); c.strokeRect(X(88), Y(170), 22, Y(180) - Y(170)); }
      // carriage + Z column
      const cx = X(st.x), gz = Y(st.z);
      c.fillStyle = Q['AX0.ON'] ? th.blue : th.metal; D.rr(c, cx - 24, 34, 48, 28, 5); c.fill();
      c.fillStyle = th.metalDark; c.fillRect(cx - 4, 62, 8, Math.max(0, gz - 62));
      c.fillStyle = Q['AX1.ON'] ? th.blue : th.metal; D.rr(c, cx - 14, gz - 4, 28, 10, 3); c.fill();
      c.fillStyle = Q['Q0.0'] ? th.on : th.pipe; c.fillRect(cx - 10, gz + 6, 20, 4);
      if (st.hold) { c.fillStyle = st.hold.metal ? th.metal : th.amber; c.fillRect(cx - 11, gz + 10, 22, 9); }
      // readout
      c.fillStyle = '#16191b'; D.rr(c, 470, 62, 156, 96, 8); c.fill();
      const ax = (n, nm) => 'AX' + n + ' ' + nm + ' ' + (Q['AX' + n + '.ON'] ? (Q['AX' + n + '.ERR'] ? 'ERROR' : Q['AX' + n + '.HOMED'] ? 'homed' : LL.t('not homed')) : 'off');
      D.text(c, ax(0, 'X'), 548, 76, { size: 10, mono: true, weight: 700, color: Q['AX0.ERR'] ? '#ff8a8a' : '#7CFC9A' });
      D.text(c, `${LL.tf('PLC {0} mm · real', Math.round(+Q['AX0.POS'] || 0))} ${Math.round(st.x)}`, 548, 92, { size: 10, mono: true, color: '#9fb0c4' });
      D.text(c, ax(1, 'Z'), 548, 112, { size: 10, mono: true, weight: 700, color: Q['AX1.ERR'] ? '#ff8a8a' : '#7CFC9A' });
      D.text(c, `${LL.tf('PLC {0} mm · real', Math.round(+Q['AX1.POS'] || 0))} ${Math.round(st.z)}`, 548, 128, { size: 10, mono: true, color: '#9fb0c4' });
      D.text(c, `${LL.tf('placed {0}  wrong {1}  drop', st.placed, st.wrong)} ${st.dropped}`, 548, 146, { size: 9, mono: true, color: '#9fb0c4' });
      if (st.jam) D.text(c, LL.t('X belt jammed'), 120, 300, { size: 10, mono: true, weight: 700, color: th.red });
      D.lamp(c, th, 400, 290, 7, !!Q['Q0.1'], 'green', 'ready'); D.lamp(c, th, 480, 290, 7, !!Q['Q0.3'], 'green', 'running'); D.lamp(c, th, 560, 290, 7, !!Q['Q0.2'], 'red', 'fault');
      D.fault(c, th, st.fault);
    },
  };

  // ───────────────────────── servo axis station with a touch HMI ─────────────────────────
  const SVB = [
    ['M30.0', 'MAN'], ['M30.1', 'AUTO'], ['M30.2', 'ENABLE'],
    ['M30.3', 'JOG −'], ['M30.4', 'JOG +'], ['M30.7', 'RESET'],
    ['M30.5', 'HOME'], ['M30.6', 'SET HOME'], ['M31.5', 'STOP'],
    ['M31.0', 'TEACH P1'], ['M31.1', 'TEACH P2'], ['M31.4', 'START'],
    ['M31.2', 'GO P1'], ['M31.3', 'GO P2'],
  ];
  const SVF = [['MW20', LL.t('Jog speed'), 'mm/s'], ['MW22', LL.t('Move speed'), 'mm/s'], ['MW24', LL.t('P1 position'), 'mm'], ['MW28', LL.t('P2 position'), 'mm'], ['MW26', LL.t('Home value'), 'mm']];
  P.servohmi = {
    id: 'servohmi', name: LL.t('Servo axis station with HMI'), blurb: LL.t('One servo axis (a slide on a ball screw, 0 … 500 mm) operated from a touch panel, as on real machines: MANUAL mode to jog, home and teach positions, AUTO mode to run between the taught positions. The HMI buttons write M bits and the number fields write words straight into the PLC. The machine has a LOAD station and a WORK station, marked on the frame.'),
    axes: { AX0: { name: LL.t('Slide'), min: 0, max: 500, acc: 2500, vmax: 600, homeVel: 60 } },
    inputs: [{ addr: 'I0.0', name: LL.t('Home switch'), kind: 'sensor', note: LL.t('Reference switch at the left end of the slide') }]
      .concat(SVB.map(([a, n]) => ({ addr: a, name: 'HMI ' + n, kind: 'hmi' })))
      .concat(SVF.map(([a, n, u]) => ({ addr: a, name: 'HMI ' + n + ' (' + u + ')', kind: 'hmiw' }))),
    outputs: [],
    hmi: ['MW20', 'MW22', 'MW24', 'MW26', 'MW28', 'M40.0', 'M40.1', 'M40.2'],
    hmiButtons() { return SVB.map(([addr, label], k) => ({ addr, label, x: 336 + (k % 3) * 99, y: 168 + Math.floor(k / 3) * 36, w: 93, h: 30 })); },
    hmiFields: SVF.map(([addr, label, unit], k) => ({ addr, label, unit, x: 336 + (k % 2) * 148, y: 82 + Math.floor(k / 2) * 27, w: 142, h: 23 })),
    actions: [{ id: 'jam', label: LL.t('Slide jammed (drive overload)'), toggle: true, run(st) { st.jam = !st.jam; } }],
    init() { return { x: 230, xfault: 0, jam: false, still: 0, stops: [], atLoad: 0, atWork: 0, offset: 0, t: 0, fault: null }; },
    step(st, ctrl, Q, dt) {
      st.t += dt;
      const v = +Q['AX0.V'] || 0;
      if (st.jam && Math.abs(v) > 1) st.xfault = 1;
      if (!st.jam) st.xfault = 0;
      if (!st.xfault) st.x += v * dt / 1000;
      if (st.x < -12 || st.x > 512) st.fault = st.fault || LL.t('The slide ran into its mechanical end stop.');
      st.xr = Math.round(st.x);
      st.offset = Math.round(st.x - (+Q['AX0.POS'] || 0));
      // count stops at the stations (standing still for 0.3 s after a move)
      if (Math.abs(v) > 0.5) st.still = 0;
      else { st.still += dt; if (st.still === 300) { if (Math.abs(st.x - 120) <= 2) st.atLoad++; if (Math.abs(st.x - 380) <= 2) st.atWork++; st.stops.push(Math.round(st.x)); if (st.stops.length > 5) st.stops.shift(); } }
      const o = devices(this, ctrl);
      o['I0.0'] = st.x <= 1 ? 1 : 0;
      o['AX0.FAULT'] = st.xfault;
      return o;
    },
    draw(c, st, th, Q, I) {
      // ── mechanics (left) ──
      const X = (mm) => 24 + mm * 0.58, y = 210;
      c.fillStyle = th.metalDark; D.rr(c, X(-10), y, X(510) - X(-10), 14, 4); c.fill();
      c.strokeStyle = th.pipe; c.lineWidth = 2; for (let k = -10; k < 510; k += 12) { c.beginPath(); c.moveTo(X(k), y + 3); c.lineTo(X(k + 6), y + 11); c.stroke(); }
      for (let mm = 0; mm <= 500; mm += 100) { c.strokeStyle = th.muted; c.lineWidth = 1; c.beginPath(); c.moveTo(X(mm), y + 18); c.lineTo(X(mm), y + 26); c.stroke(); D.text(c, mm, X(mm), y + 36, { size: 9, mono: true, color: th.muted }); }
      [[120, 'LOAD'], [380, 'WORK']].forEach(([mm, lab]) => { c.fillStyle = th.amber; c.beginPath(); c.moveTo(X(mm), y - 34); c.lineTo(X(mm) - 6, y - 44); c.lineTo(X(mm) + 6, y - 44); c.closePath(); c.fill(); D.text(c, lab + ' station', X(mm), y - 52, { size: 10, weight: 700, color: th.ink }); });
      D.sensorDot(c, th, X(-4), y + 52, !!I['I0.0'], LL.t('home switch I0.0'));
      const cx = X(st.x);
      c.fillStyle = Q['AX0.ON'] ? th.blue : th.metal; D.rr(c, cx - 22, y - 30, 44, 28, 5); c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.moveTo(cx, y - 30); c.lineTo(cx - 5, y - 37); c.lineTo(cx + 5, y - 37); c.closePath(); c.fill();
      D.text(c, `${LL.tf('real {0} mm', st.x.toFixed(1))}`, 160, 92, { size: 12, mono: true, weight: 700, color: th.ink });
      D.text(c, `${LL.tf('the PLC believes {0} mm', (+Q['AX0.POS'] || 0).toFixed(1))}`, 160, 112, { size: 11, mono: true, color: Q['AX0.HOMED'] ? th.muted : th.amber });
      if (!Q['AX0.HOMED']) D.text(c, LL.t('not homed: the PLC does not know where the slide is'), 160, 132, { size: 10, color: th.amber });
      if (st.jam) D.text(c, LL.t('slide jammed'), 160, 150, { size: 11, mono: true, weight: 700, color: th.red });
      D.text(c, `${LL.tf('stops at LOAD {0} · WORK', st.atLoad)} ${st.atWork}`, 160, 290, { size: 10, mono: true, color: th.muted });
      // ── HMI (right) ──
      c.fillStyle = '#16191b'; D.rr(c, 328, 6, 306, 348, 12); c.fill();
      c.fillStyle = '#22272a'; D.rr(c, 334, 12, 294, 336, 8); c.fill();
      const auto = !!Q['M40.0'];
      D.text(c, 'AXIS 1', 344, 26, { size: 11, weight: 800, color: '#d2d6d2', align: 'left' });
      c.fillStyle = auto ? '#1a9b4b' : '#e9a100'; D.rr(c, 400, 17, 66, 18, 4); c.fill();
      D.text(c, auto ? 'AUTO' : 'MANUAL', 433, 26, { size: 10, weight: 800, mono: true, color: '#16191b' });
      const tag = (x, txt, on, col) => { c.fillStyle = on ? col : '#353b3f'; D.rr(c, x, 17, 50, 18, 4); c.fill(); D.text(c, txt, x + 25, 26, { size: 9, weight: 700, mono: true, color: on ? '#16191b' : '#8d969b' }); };
      tag(472, 'ON', !!Q['AX0.ON'], '#1a9b4b'); tag(526, 'HOMED', !!Q['AX0.HOMED'], '#1a9b4b'); tag(580, 'ERROR', !!Q['AX0.ERR'], '#cf3a2e');
      D.text(c, (+Q['AX0.POS'] || 0).toFixed(1) + ' mm', 344, 52, { size: 20, weight: 800, mono: true, color: '#7CFC9A', align: 'left' });
      D.text(c, Q['M40.2'] ? LL.t('cycle running') : '', 620, 52, { size: 10, mono: true, color: '#7CFC9A', align: 'right' });
      const msg = Q['AX0.MSG'] || Q['MC.MSG'] || '';
      D.text(c, msg ? '! ' + (msg.length > 52 ? msg.slice(0, 51) + '…' : msg) : LL.t('no messages'), 344, 72, { size: 9, mono: true, color: msg ? '#f2c9c4' : '#5d666b', align: 'left' });
      this.hmiFields.forEach((f) => {
        c.fillStyle = '#16191b'; D.rr(c, f.x, f.y, f.w, f.h, 4); c.fill(); c.strokeStyle = '#4b5257'; c.lineWidth = 1; c.stroke();
        D.text(c, f.label, f.x + 6, f.y + 12, { size: 9, color: '#8d969b', align: 'left' });
        D.text(c, String(Q[f.addr] | 0), f.x + f.w - 6, f.y + 12, { size: 11, weight: 700, mono: true, color: '#d2d6d2', align: 'right' });
      });
      this.hmiButtons().forEach((b) => {
        const lit = (b.addr === 'M30.0' && !auto) || (b.addr === 'M30.1' && auto) || (b.addr === 'M30.2' && Q['M40.1']) || (b.addr === 'M31.4' && Q['M40.2']);
        const down = !!I[b.addr];
        c.fillStyle = down ? '#2c6cc4' : lit ? '#2c6cc4' : '#353b3f'; D.rr(c, b.x, b.y, b.w, b.h, 5); c.fill();
        D.text(c, b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, { size: 10, weight: 700, color: '#eceeeb' });
      });
      D.fault(c, th, st.fault);
    },
  };

  // ───────────────────────── safety cell: safety relay or safety PLC ─────────────────────────
  function makeSafeCell(relay) {
    const inputs = [
      { addr: 'I0.0', name: LL.t('E-stop channel A'), kind: 'sensor', note: LL.t('NC contact: 1 = not pressed') },
      { addr: 'I0.1', name: LL.t('E-stop channel B'), kind: 'sensor', note: LL.t('second NC contact of the same E-stop') },
      { addr: 'I0.2', name: LL.t('Guard door channel A'), kind: 'sensor', note: LL.t('1 = door closed') },
      { addr: 'I0.3', name: LL.t('Guard door channel B'), kind: 'sensor', note: LL.t('second switch on the door (different principle)') },
    ];
    if (relay) inputs.push({ addr: 'I0.4', name: LL.t('Safety relay OK'), kind: 'sensor', note: LL.t('auxiliary contact of the safety relay outputs: 1 = safe, enabled') });
    inputs.push(
      { addr: 'I0.5', name: LL.t('K1 feedback'), kind: 'sensor', note: LL.t('NC auxiliary contact of K1: 1 = K1 open (released)') },
      { addr: 'I0.6', name: LL.t('K2 feedback'), kind: 'sensor', note: LL.t('NC auxiliary contact of K2: 1 = K2 open') },
      { addr: 'I0.7', name: 'RESET', kind: 'pb', color: 'blue' },
      { addr: 'I1.0', name: 'START', kind: 'pb', color: 'green' },
      { addr: 'I1.1', name: 'STOP', kind: 'pbnc', color: 'red' });
    return {
      id: relay ? 'safecell' : 'safeplc', name: relay ? LL.t('Safety cell with a safety relay') : LL.t('Safety cell with a safety PLC'),
      blurb: relay
        ? LL.t('A machine with a dangerous blade, an E-stop and a guard door, both with two channels. A safety relay (like a PNOZ, a Schneider XPS or an Omron G9SE) watches them and switches the power of the two motor contactors K1 and K2 in hardware. The standard PLC only sees the relay status and must never restart the machine on its own.')
        : LL.t('The same machine, but the E-stop, the door and the contactor feedback go to a safety PLC (Siemens F-CPU, GuardLogix, Omron NX-SL, TwinSAFE …). Here the two contactors K1 and K2 are switched directly by safety outputs, so your safety program does the job of the relay: two channels, discrepancy, reset and feedback monitoring.'),
      inputs,
      outputs: [
        { addr: 'Q0.0', name: LL.t('K1 contactor'), color: 'green' },
        { addr: 'Q0.1', name: LL.t('K2 contactor'), color: 'green' },
        { addr: 'Q0.2', name: LL.t('Reset lamp'), color: 'blue' },
        { addr: 'Q0.3', name: LL.t('Running lamp'), color: 'green' },
        { addr: 'Q0.5', name: LL.t('Safety fault lamp'), color: 'red' },
      ],
      actions: [
        { id: 'estop', label: LL.t('Press / release the E-stop'), toggle: true, run(st) { st.estop = !st.estop; } },
        { id: 'door', label: LL.t('Open / close the guard door'), toggle: true, run(st) { st.door = !st.door; } },
        { id: 'wireA', label: LL.t('E-stop channel A: wire broken'), toggle: true, run(st) { st.wireA = !st.wireA; } },
        { id: 'weldA', label: LL.t('E-stop channel A: contact welded shut'), toggle: true, run(st) { st.weldA = !st.weldA; } },
        { id: 'weldK1', label: LL.t('K1 contacts welded'), toggle: true, run(st) { st.weldK1 = !st.weldK1; } },
      ],
      init() { return { estop: false, door: false, wireA: false, weldK1: false, relayOK: 0, prevRst: 0, k1: 0, k2: 0, speed: 0, powered: 0, danger: 0, needReset: 1, needStart: 1, t: 0, fault: null }; },
      step(st, ctrl, Q, dt) {
        st.t += dt;
        const chA = st.weldA ? 1 : st.estop || st.wireA ? 0 : 1, chB = st.estop ? 0 : 1;
        const dA = st.door ? 0 : 1, dB = st.door ? 0 : 1;
        const allOK = chA && chB && dA && dB && !st.estop;
        const rst = !!ctrl['I0.7'];
        const fb1 = st.k1 ? 0 : 1, fb2 = st.k2 ? 0 : 1;
        if (relay) {
          // the safety relay: both channels of both devices, feedback loop closed, manual reset on the RESET button
          if (!allOK) st.relayOK = 0;
          else if (rst && !st.prevRst && fb1 && fb2) st.relayOK = 1;
        }
        st.prevRst = rst;
        const en = relay ? st.relayOK : 1;
        st.k1 = (Q['Q0.0'] && en) || st.weldK1 ? 1 : 0;
        st.k2 = Q['Q0.1'] && en ? 1 : 0;
        st.powered = st.k1 && st.k2 ? 1 : 0;
        st.speed = Math.max(0, Math.min(1, st.speed + (st.powered ? 1 : -0.5) * dt / 1000));
        // what the machine checks (as an assessor would)
        if (!allOK) { st.needReset = 1; st.needStart = 1; }
        if (rst && allOK) st.needReset = 0;
        if (ctrl['I1.0'] && !st.needReset) st.needStart = 0;
        st.danger = st.powered && !allOK ? st.danger + dt : 0;
        if (st.danger > 60) st.fault = st.fault || `${LL.tf('DANGER: the blade motor was powered while the {0}.', st.estop ? LL.t('E-stop was pressed') : st.door ? LL.t('guard door was open') : LL.t('safety circuit was open'))}`;
        if (st.powered && !st.prevPowered && (st.needReset || st.needStart)) st.fault = st.fault || LL.t('DANGER: the machine started again without RESET and START after the safety device was released.');
        st.prevPowered = st.powered;
        const o = devices(this, ctrl);
        o['I0.0'] = chA; o['I0.1'] = chB; o['I0.2'] = dA; o['I0.3'] = dB;
        if (relay) o['I0.4'] = st.relayOK;
        o['I0.5'] = st.k1 ? 0 : 1; o['I0.6'] = st.k2 ? 0 : 1;
        return o;
      },
      draw(c, st, th, Q, I) {
        // guard + blade
        c.strokeStyle = th.ink; c.lineWidth = 2; c.strokeRect(30, 40, 230, 200);
        c.fillStyle = st.door ? th.amber : th.metal; c.fillRect(st.door ? 30 : 255, 60, 8, 160);
        D.text(c, st.door ? 'GUARD OPEN' : LL.t('guard closed'), 145, 30, { size: 11, weight: 700, color: st.door ? th.red : th.muted });
        c.save(); c.translate(145, 140); c.rotate(st.t / 1000 * st.speed * 20);
        c.fillStyle = st.speed > 0.02 ? th.red : th.metalDark; for (let k = 0; k < 6; k++) { c.rotate(Math.PI / 3); c.beginPath(); c.moveTo(0, 0); c.lineTo(46, -8); c.lineTo(46, 8); c.closePath(); c.fill(); }
        c.restore();
        D.text(c, st.powered ? 'BLADE POWERED' : st.speed > 0.02 ? LL.t('running down') : 'stopped', 145, 214, { size: 11, mono: true, weight: 700, color: st.powered ? th.red : th.muted });
        // E-stop
        c.fillStyle = '#e9a100'; c.beginPath(); c.arc(320, 80, 30, 0, 7); c.fill();
        c.fillStyle = th.red; c.beginPath(); c.arc(320, st.estop ? 84 : 78, 22, 0, 7); c.fill();
        D.text(c, st.estop ? 'E-STOP PRESSED' : 'E-stop', 320, 126, { size: 10, weight: 700, color: st.estop ? th.red : th.ink });
        D.text(c, `${LL.tf('ch A {0}  ch B', I['I0.0'] ? '1' : '0')} ${I['I0.1'] ? '1' : '0'}${st.wireA ? '  ' + LL.t('(wire A broken)') + '' : st.weldA ? '  ' + LL.t('(A welded)') + '' : ''}`, 320, 142, { size: 9, mono: true, color: st.wireA ? th.red : th.muted });
        // safety relay with its real terminals (names as on a Pilz PNOZ / Schneider XPS; other brands differ, see the datasheet)
        if (relay) {
          const rx = 280, ry = 165, rw = 140, rh = 110;
          c.fillStyle = '#d2d6d2'; D.rr(c, rx, ry, rw, rh, 6); c.fill(); c.strokeStyle = th.ink; c.lineWidth = 1; c.stroke();
          D.text(c, LL.t('SAFETY RELAY'), rx + rw / 2, ry + 11, { size: 9, weight: 800, color: '#111' });
          D.lamp(c, th, rx + 40, ry + 26, 4, true, 'green', ''); D.text(c, 'PWR', rx + 54, ry + 26, { size: 7, mono: true, color: '#111', align: 'left' });
          D.lamp(c, th, rx + 90, ry + 26, 4, !!st.relayOK, 'green', ''); D.text(c, 'CH1/2', rx + 104, ry + 26, { size: 7, mono: true, color: '#111', align: 'left' });
          const live = (on) => (on ? '#1a9b4b' : '#8d969b');
          const fbLoop = !st.k1 && !st.k2;
          const rows = [ry + 44, ry + 60, ry + 76, ry + 94];
          const term = (x, y, name, on, right) => { c.fillStyle = live(on); c.beginPath(); c.arc(x, y, 3.5, 0, 7); c.fill(); D.text(c, name, x + (right ? -7 : 7), y, { size: 8, mono: true, weight: 700, color: '#111', align: right ? 'right' : 'left' }); };
          const chA = !!I['I0.0'] && !!I['I0.2'], chB = !!I['I0.1'] && !!I['I0.3'];
          term(rx, rows[0], 'S11-S12', chA); term(rx, rows[1], 'S21-S22', chB); term(rx, rows[2], 'S33-S34', fbLoop); term(rx, rows[3], 'A1 A2', true);
          term(rx + rw, rows[0], '13-14', !!st.relayOK, true); term(rx + rw, rows[1], '23-24', !!st.relayOK, true); term(rx + rw, rows[2], 'Y32', !!st.relayOK, true); term(rx + rw, rows[3], '41-42', !st.relayOK, true);
          c.lineWidth = 2;
          c.strokeStyle = live(st.relayOK && Q['Q0.0']); c.beginPath(); c.moveTo(rx + rw + 4, rows[0]); c.lineTo(505, rows[0]); c.lineTo(505, 112); c.stroke();
          c.strokeStyle = live(st.relayOK && Q['Q0.1']); c.beginPath(); c.moveTo(rx + rw + 4, rows[1]); c.lineTo(585, rows[1]); c.lineTo(585, 112); c.stroke();
          D.text(c, '→ PLC I0.4', rx + rw + 8, rows[2], { size: 8, mono: true, color: th.muted, align: 'left' });
          D.text(c, LL.t('ch 1 / ch 2: E-stop + door in series'), 30, 256, { size: 8, color: th.muted, align: 'left' });
          D.text(c, 'S33-S34 = RESET + K1 NC + K2 NC', 30, 270, { size: 8, mono: true, color: th.muted, align: 'left' });
          if (!fbLoop) D.text(c, LL.t('reset loop OPEN: a contactor is closed'), 30, 284, { size: 8, mono: true, weight: 700, color: th.red, align: 'left' });
        } else {
          c.fillStyle = '#fde047'; D.rr(c, 280, 168, 80, 62, 6); c.fill();
          D.text(c, LL.t('SAFETY PLC'), 320, 184, { size: 9, weight: 800, color: '#111' }); D.text(c, 'F-outputs', 320, 202, { size: 9, mono: true, color: '#111' });
        }
        // contactors
        D.contactor(c, th, relay ? 505 : 430, 90, 'K1', !!st.k1, `${LL.t('fb I0.5 =')} ${I['I0.5'] ? 1 : 0}${st.weldK1 ? ' WELDED' : ''}`);
        D.contactor(c, th, relay ? 585 : 520, 90, 'K2', !!st.k2, `${LL.t('fb I0.6 =')} ${I['I0.6'] ? 1 : 0}`);
        D.text(c, relay ? LL.t('blade runs only with K1 AND K2 closed') : LL.t('the blade runs only when K1 AND K2 are closed'), relay ? 540 : 475, relay ? 140 : 150, { size: 9, color: th.muted });
        const ly = relay ? 300 : 230;
        D.lamp(c, th, 470, ly, 8, !!Q['Q0.2'], 'blue', 'reset'); D.lamp(c, th, 530, ly, 8, !!Q['Q0.3'], 'green', 'running'); D.lamp(c, th, 590, ly, 8, !!Q['Q0.5'], 'red', 'fault');
        D.fault(c, th, st.fault);
      },
    };
  }
  P.safecell = makeSafeCell(true);
  P.safeplc = makeSafeCell(false);

  // ───────────────────────── labelling line: barcode reader → label printer → check scanner ─────────────────────────
  const LBL_CODES = ['A100', 'B205', 'A100', 'C310', 'B205', 'D402', 'A100', 'C310'];
  const LBL_TEXTS = ['', LL.t('Stopped: press START'), LL.t('Running'), LL.t('Waiting for the printer'), LL.t('No read: box rejected'), LL.t('Label check failed: box rejected'), LL.t('Printer not ready: check the labels')];
  const LBL = { scan: 0.2, print: 0.45, verify: 0.65, reject: 0.82 };
  P.labeler = {
    id: 'labeler', name: LL.t('Labelling line: scanner, printer, check scanner'), blurb: LL.t('Boxes carry a product barcode. A barcode reader (BCR) reads it, a print-and-apply printer prints a label for the box, a second scanner checks the printed label, and a pusher can reject a box. Strings travel between the PLC and the devices (ISTR = text from a device, QSTR = text to a device), and the HMI shows messages from a text list chosen by a number.'),
    inputs: [
      { addr: 'I0.0', name: 'START', kind: 'pb', color: 'green' },
      { addr: 'I0.1', name: 'STOP', kind: 'pbnc', color: 'red' },
      { addr: 'I0.2', name: LL.t('Box at scanner'), kind: 'sensor' },
      { addr: 'I0.3', name: LL.t('BCR read OK'), kind: 'sensor', note: LL.t('On after a read, until the next trigger. The code is in ISTR0') },
      { addr: 'I0.4', name: LL.t('BCR no read'), kind: 'sensor', note: LL.t('On when the last trigger found no readable code') },
      { addr: 'I0.5', name: LL.t('Box at printer'), kind: 'sensor' },
      { addr: 'I0.6', name: LL.t('Printer ready'), kind: 'sensor', note: LL.t('Idle and has labels') },
      { addr: 'I0.7', name: LL.t('Label applied'), kind: 'sensor', note: LL.t('On after print & apply, until the next print command') },
      { addr: 'I1.0', name: LL.t('Box at check scanner'), kind: 'sensor' },
      { addr: 'I1.1', name: LL.t('Check read OK'), kind: 'sensor', note: LL.t('The printed label text is in ISTR1') },
      { addr: 'I1.2', name: LL.t('Box at reject'), kind: 'sensor' },
      { addr: 'I1.3', name: LL.t('Check no read'), kind: 'sensor' },
      { addr: 'ISTR0', name: LL.t('BCR data'), kind: 'sensor', note: LL.t('Text read by the barcode reader') },
      { addr: 'ISTR1', name: LL.t('Check scanner data'), kind: 'sensor', note: LL.t('Text read from the printed label') },
    ],
    outputs: [
      { addr: 'Q0.0', name: LL.t('Conveyor'), color: 'green' },
      { addr: 'Q0.1', name: LL.t('BCR trigger'), color: 'blue' },
      { addr: 'Q0.2', name: LL.t('Print & apply'), color: 'amber' },
      { addr: 'Q0.3', name: LL.t('Reject pusher'), color: 'red' },
      { addr: 'Q0.4', name: LL.t('Running lamp'), color: 'green' },
      { addr: 'Q0.5', name: LL.t('Alarm lamp'), color: 'red' },
      { addr: 'Q0.6', name: LL.t('Check scanner trigger'), color: 'blue' },
      { addr: 'QSTR0', name: LL.t('Print data'), color: 'blue' },
    ],
    hmi: ['MW10', 'MW50'],
    actions: [
      { id: 'damaged', label: LL.t('Damaged barcodes (every 3rd box)'), toggle: true, run(st) { st.damaged = !st.damaged; } },
      { id: 'smudge', label: LL.t('Printer smudges labels'), toggle: true, run(st) { st.smudge = !st.smudge; } },
      { id: 'nolabels', label: LL.t('Printer out of labels'), toggle: true, run(st) { st.nolabels = !st.nolabels; } },
    ],
    init() { return { boxes: [], n: 0, gap: 0.3, t: 0, bcr: { trig: 0, t: -1, ok: 0, no: 0, data: '' }, chk: { trig: 0, t: -1, ok: 0, no: 0, data: '' }, prn: { trig: 0, busy: 0, applied: 0, data: '' }, lastSerial: null, printed: 0, shipped: 0, okPlain: 0, okSerial: 0, badShipped: 0, noLabel: 0, rejected: 0, goodRejected: 0, wasted: 0, lastLabel: '', fault: null }; },
    step(st, ctrl, Q, dt) {
      st.t += dt;
      const s = dt / 1000, run = !!Q['Q0.0'];
      // boxes
      if (run) {
        st.boxes.forEach((b) => (b.x += 0.15 * s));
        st.gap += 0.15 * s;
        if (st.gap >= 0.45) { st.gap = 0; const k = st.n++; st.boxes.push({ x: 0, code: LBL_CODES[k % LBL_CODES.length], readable: !(st.damaged && k % 3 === 2), label: null, id: k }); }
      }
      const near = (pos, w) => st.boxes.find((b) => Math.abs(b.x - pos) < w);
      // barcode reader: result 150 ms after the rising edge of the trigger
      const sense = (dev, trig, pos, readFn) => {
        if (trig && !dev.trig) { dev.t = 150; dev.ok = 0; dev.no = 0; dev.data = ''; }
        dev.trig = trig ? 1 : 0;
        if (dev.t >= 0) { dev.t -= dt; if (dev.t < 0) { const b = near(pos, 0.04); const r = b ? readFn(b) : null; if (r) { dev.ok = 1; dev.data = r; } else dev.no = 1; } }
      };
      sense(st.bcr, !!Q['Q0.1'], LBL.scan, (b) => (b.readable ? b.code : null));
      sense(st.chk, !!Q['Q0.6'], LBL.verify, (b) => b.label);
      // printer: print & apply 600 ms after the rising edge, if ready
      const ready = !st.nolabels && !st.prn.busy;
      if (Q['Q0.2'] && !st.prn.trig) { st.prn.applied = 0; if (ready) { st.prn.busy = 600; st.prn.data = String(Q['QSTR0'] || ''); } }
      st.prn.trig = Q['Q0.2'] ? 1 : 0;
      if (st.prn.busy) {
        st.prn.busy = Math.max(0, st.prn.busy - dt);
        if (!st.prn.busy) {
          const b = near(LBL.print, 0.05);
          let txt = st.prn.data; if (st.smudge && txt) txt = txt.slice(0, -1) + '#';
          st.printed++; st.lastLabel = st.prn.data;
          if (b) { b.label = txt; b.sent = st.prn.data; } else st.wasted++;
          st.prn.applied = 1;
          // serial check: CODE-nnnn with nnnn one more than the last label (9999 → 0001)
          const m = /^([A-Z0-9]+)-(\d{4})$/.exec(st.prn.data);
          if (m) { const v = +m[2]; const okNext = st.lastSerial == null || v === (st.lastSerial >= 9999 ? 1 : st.lastSerial + 1); if (b && b.code === m[1] && okNext && v >= 1) st.okSerial++; st.lastSerial = v; }
          if (b && st.prn.data === b.code) st.okPlain++;
        }
      }
      if (run && st.prn.busy && near(LBL.print, 0.05)) st.fault = st.fault || LL.t('The conveyor moved the box away while the printer was applying the label: stop the conveyor until "Label applied".');
      // reject pusher
      if (Q['Q0.3']) st.boxes = st.boxes.filter((b) => { if (Math.abs(b.x - LBL.reject) < 0.05) { st.rejected++; if (b.readable && b.label && b.label === b.sent) st.goodRejected++; return false; } return true; });
      // boxes leaving the line
      st.boxes = st.boxes.filter((b) => { if (b.x > 1.03) { st.shipped++; if (!b.label) st.noLabel++; if (!b.readable || !b.label || b.label !== b.sent) st.badShipped++; return false; } return true; });
      const o = devices(this, ctrl);
      const at = (pos) => (st.boxes.some((b) => Math.abs(b.x - pos) < 0.012) ? 1 : 0);
      o['I0.2'] = at(LBL.scan); o['I0.3'] = st.bcr.ok; o['I0.4'] = st.bcr.no; o['ISTR0'] = st.bcr.data;
      o['I0.5'] = at(LBL.print); o['I0.6'] = ready ? 1 : 0; o['I0.7'] = st.prn.applied;
      o['I1.0'] = at(LBL.verify); o['I1.1'] = st.chk.ok; o['I1.3'] = st.chk.no; o['ISTR1'] = st.chk.data;
      o['I1.2'] = at(LBL.reject);
      return o;
    },
    draw(c, st, th, Q, I) {
      const x0 = 30, L = 560, y = 210, X = (f) => x0 + f * L;
      c.fillStyle = th.metalDark; D.rr(c, x0 - 10, y, L + 20, 16, 8); c.fill();
      // stations
      const station = (f, label, active, color) => { c.strokeStyle = active ? color : th.line; c.lineWidth = 2; c.setLineDash([4, 3]); c.beginPath(); c.moveTo(X(f), y - 70); c.lineTo(X(f), y); c.stroke(); c.setLineDash([]); D.text(c, label, X(f), y - 80, { size: 10, weight: 700, color: th.ink }); };
      station(LBL.scan, 'BCR', !!Q['Q0.1'], th.blue); station(LBL.verify, 'CHECK', !!Q['Q0.6'], th.blue);
      c.fillStyle = Q['Q0.2'] || st.prn.busy ? th.amber : th.metal; D.rr(c, X(LBL.print) - 26, y - 100, 52, 40, 5); c.fill();
      D.text(c, LL.t('PRINTER'), X(LBL.print), y - 88, { size: 9, weight: 800, color: '#111' }); D.text(c, st.nolabels ? LL.t('NO LABELS') : st.prn.busy ? 'printing' : 'ready', X(LBL.print), y - 72, { size: 9, mono: true, color: '#111' });
      c.fillStyle = Q['Q0.3'] ? th.red : th.metal; c.fillRect(X(LBL.reject) - 8, y + 18, 16, Q['Q0.3'] ? 30 : 14);
      D.text(c, 'reject', X(LBL.reject), y + 60, { size: 10, color: th.muted });
      // boxes
      st.boxes.forEach((b) => {
        const bx = X(b.x);
        c.fillStyle = th.box; c.strokeStyle = th.boxEdge; c.lineWidth = 1; c.fillRect(bx - 22, y - 34, 44, 34); c.strokeRect(bx - 22, y - 34, 44, 34);
        D.text(c, b.readable ? b.code : '▒▒▒', bx, y - 26, { size: 9, mono: true, weight: 700, color: '#111' });
        if (b.label) { c.fillStyle = '#fff'; c.fillRect(bx - 21, y - 18, 42, 14); D.text(c, b.label.length > 9 ? b.label.slice(-9) : b.label, bx, y - 11, { size: 8, mono: true, color: '#111' }); }
      });
      // HMI
      c.fillStyle = '#16191b'; D.rr(c, 20, 16, 600, 62, 8); c.fill();
      const msg = LBL_TEXTS[Q['MW50'] | 0];
      D.text(c, `${LL.tf('HMI  message {0}:', Q['MW50'] | 0)} ${msg === undefined ? LL.t('(no text for this number)') : msg || '—'}`, 32, 32, { size: 12, weight: 700, color: msg === undefined ? '#f2c9c4' : '#d2d6d2', align: 'left' });
      D.text(c, `${LL.tf('serial MW10 = {0}   to printer: {1}   last label:', String(Q['MW10'] | 0).padStart(4, '0'), Q['QSTR0'] || "''")} ${st.lastLabel || '—'}`, 32, 52, { size: 10, mono: true, color: '#9fb0c4', align: 'left' });
      D.text(c, `${LL.tf('shipped {0} · no label {1} · rejected {2} · bad shipped', st.shipped, st.noLabel, st.rejected)} ${st.badShipped}`, 32, 68, { size: 10, mono: true, color: '#9fb0c4', align: 'left' });
      D.lamp(c, th, 540, 290, 7, !!Q['Q0.4'], 'green', 'running'); D.lamp(c, th, 600, 290, 7, !!Q['Q0.5'], 'red', 'alarm');
      D.fault(c, th, st.fault);
    },
  };

  // ───────────────────────── Modbus RTU line: master module, temperature controller, energy meter ─────────────────────────
  const crc16 = (bytes) => { let c = 0xffff; bytes.forEach((b) => { c ^= b; for (let k = 0; k < 8; k++) c = c & 1 ? (c >> 1) ^ 0xa001 : c >> 1; }); return [c & 255, c >> 8]; };
  const hex = (b) => b.map((x) => x.toString(16).toUpperCase().padStart(2, '0')).join(' ');
  P.modbus = {
    id: 'modbus', name: LL.t('Modbus RTU line (RS-485)'), blurb: LL.t('A Modbus RTU master module in the PLC rack, wired with one RS-485 pair (19200 baud, 8E1) to a temperature controller (slave 1) and an energy meter (slave 2), with 120 Ω termination at both ends. The PLC fills in a request (slave, function, register, count or value) and sets REQ; the module sends the bytes, waits for the answer and reports DONE or ERROR. Every frame is shown in hex, with its CRC.'),
    inputs: [
      { addr: 'I0.0', name: 'DONE', kind: 'sensor', note: LL.t('module: the answer arrived and is OK (stays 1 until REQ goes 0)') },
      { addr: 'I0.1', name: 'BUSY', kind: 'sensor', note: LL.t('module: request on the line, waiting for the answer') },
      { addr: 'I0.2', name: 'ERROR', kind: 'sensor', note: LL.t('module: no or bad answer (stays 1 until REQ goes 0); the reason is in STATUS') },
      { addr: 'AIW0', name: 'STATUS', kind: 'sensor', note: LL.t('0 = OK, 1 = timeout (no answer), 2 = CRC error, 3 = exception: illegal register') },
      { addr: 'AIW1', name: 'DATA 1', kind: 'sensor', note: LL.t('first register of the answer') },
      { addr: 'AIW2', name: 'DATA 2', kind: 'sensor', note: LL.t('second register') },
      { addr: 'AIW3', name: 'DATA 3', kind: 'sensor', note: LL.t('third register') },
    ],
    outputs: [
      { addr: 'Q0.0', name: LL.t('REQ (start request)'), color: 'blue' },
      { addr: 'Q0.1', name: LL.t('Comm alarm: temperature controller'), color: 'red' },
      { addr: 'Q0.2', name: LL.t('Comm alarm: energy meter'), color: 'red' },
      { addr: 'AQW0', name: LL.t('Slave address'), color: 'blue' },
      { addr: 'AQW1', name: LL.t('Function code (3 = read, 6 = write)'), color: 'blue' },
      { addr: 'AQW2', name: LL.t('Register address (0 = 40001)'), color: 'blue' },
      { addr: 'AQW3', name: LL.t('Count (read) or value (write)'), color: 'blue' },
    ],
    actions: [
      { id: 'unplug1', label: LL.t('Temperature controller unplugged (again = back)'), toggle: true, run(st) { st.dead1 = !st.dead1; } },
      { id: 'unplug2', label: LL.t('Energy meter unplugged (again = back)'), toggle: true, run(st) { st.dead2 = !st.dead2; } },
      { id: 'noise', label: LL.t('Noise on the line: every 3rd answer damaged'), toggle: true, run(st) { st.noise = !st.noise; } },
    ],
    init() { return { pv: 21.5, sp: 60, out: 0, kw: 45.2, kwh: 2 * 65536 + 1000, kwhMs: 0, ph: 'idle', pt: 0, req: null, prevReq: 0, done: 0, err: 0, status: 0, data: [0, 0, 0], log: [], reads1: 0, reads2: 0, writes: 0, errors: 0, nAns: 0, dead1: false, dead2: false, noise: false, lastSlave: 0, lastFc: 0, lastAddr: 0, lastCount: 0, spW: 0, t: 0, fault: null, last: '' }; },
    regs(st, slave) {
      if (slave === 1) return [Math.round(st.pv * 10), Math.round(st.sp * 10), Math.round(st.out), st.pv < st.sp - 0.5 ? 1 : 0];
      if (slave === 2) return [Math.round(st.kw * 10), st.kwh & 0xffff, st.kwh >>> 16];
      return null;
    },
    step(st, ctrl, Q, dt) {
      st.t += dt;
      const s = dt / 1000;
      // the processes behind the devices
      st.out = st.pv < st.sp ? Math.min(100, (st.sp - st.pv) * 20) : 0;
      st.pv += (st.out / 100 * 1.2 - (st.pv - 20) * 0.004) * s;
      st.kwhMs += dt; while (st.kwhMs >= 1000) { st.kwhMs -= 1000; st.kwh++; }
      st.kw = 45.2 + 3 * Math.sin(st.t / 4000);
      // the master module
      const req = !!Q['Q0.0'], CH = 11 / 19.2;            // one character at 19200 baud, 11 bits = 0.57 ms
      if (req && !st.prevReq && st.ph === 'idle') {
        const r = { slave: (+Q['AQW0']) & 255, fc: (+Q['AQW1']) & 255, addr: (+Q['AQW2']) & 0xffff, val: (+Q['AQW3']) & 0xffff };
        st.req = r; st.lastSlave = r.slave; st.lastFc = r.fc; st.lastAddr = r.addr; st.lastCount = r.val;
        const pdu = [r.slave, r.fc, r.addr >> 8, r.addr & 255, r.val >> 8, r.val & 255];
        st.log.unshift({ dir: 'req', b: pdu.concat(crc16(pdu)), t: st.t }); st.log.length = Math.min(st.log.length, 4);
        st.ph = 'tx'; st.pt = 8 * CH; st.done = 0; st.err = 0;
      }
      if (!req && st.prevReq) { st.ph = 'idle'; st.done = 0; st.err = 0; }
      st.prevReq = req;
      if (st.ph === 'tx') { st.pt -= dt; if (st.pt <= 0) { const r = st.req, dead = (r.slave === 1 && st.dead1) || (r.slave === 2 && st.dead2) || (r.slave !== 1 && r.slave !== 2); st.ph = dead ? 'wait' : 'turn'; st.pt = dead ? 300 : 12; } }
      else if (st.ph === 'turn') { st.pt -= dt; if (st.pt <= 0) { st.ph = 'rx'; const r = st.req; const regs = this.regs(st, r.slave); let ans;
        if (r.fc === 3 && r.val >= 1 && r.val <= 3 && r.addr + r.val <= regs.length) { const d = regs.slice(r.addr, r.addr + r.val); ans = { ok: 1, d, b: [r.slave, 3, 2 * r.val].concat(...d.map((v) => [v >> 8 & 255, v & 255])) }; }
        else if (r.fc === 6 && r.slave === 1 && r.addr === 1) { ans = { ok: 1, d: [], b: [r.slave, 6, 0, 1, r.val >> 8, r.val & 255], write: r.val }; }
        else { const ex = r.fc === 3 || r.fc === 6 ? 2 : 1; ans = { ok: 0, ex, b: [r.slave, r.fc | 0x80, ex] }; }   // 01 = function not supported, 02 = no such register
        st.ans = ans; st.pt = (ans.b.length + 2) * CH; } }
      else if (st.ph === 'rx') { st.pt -= dt; if (st.pt <= 0) {
        const a = st.ans, r = st.req; st.nAns++;
        const damaged = st.noise && st.nAns % 3 === 0;
        const crc = crc16(a.b); if (damaged) crc[0] ^= 0x5a;
        st.log.unshift({ dir: 'ans', b: a.b.concat(crc), bad: damaged, t: st.t }); st.log.length = Math.min(st.log.length, 4);
        if (damaged) { st.err = 1; st.status = 2; st.errors++; }
        else if (!a.ok) { st.err = 1; st.status = 3; st.errors++; }
        else { st.done = 1; st.status = 0; st.data = (a.d || []).concat([0, 0, 0]).slice(0, 3); if (a.write != null) { st.sp = a.write / 10; st.writes++; st.spW = a.write; } else if (r.slave === 1) st.reads1++; else st.reads2++; }
        st.ph = 'held'; } }
      else if (st.ph === 'wait') { st.pt -= dt; if (st.pt <= 0) { st.err = 1; st.status = 1; st.errors++; st.ph = 'held'; st.log.unshift({ dir: 'none', b: [], t: st.t }); st.log.length = Math.min(st.log.length, 4); } }
      st.spInt = Math.round(st.sp * 10); st.pvInt = Math.round(st.pv * 10);
      const o = devices(this, ctrl);
      o['I0.0'] = st.done; o['I0.1'] = st.ph === 'tx' || st.ph === 'turn' || st.ph === 'rx' || st.ph === 'wait' ? 1 : 0; o['I0.2'] = st.err;
      o['AIW0'] = st.status; o['AIW1'] = st.done ? st.data[0] : 0; o['AIW2'] = st.done ? st.data[1] : 0; o['AIW3'] = st.done ? st.data[2] : 0;
      return o;
    },
    draw(c, st, th, Q, I) {
      const BUS = 200, M = [90, 150], S1 = [330, 255], S2 = [520, 255];
      // the RS-485 pair and terminators
      c.strokeStyle = th.ink; c.lineWidth = 2; [BUS - 3, BUS + 3].forEach((y) => { c.beginPath(); c.moveTo(40, y); c.lineTo(600, y); c.stroke(); });
      [40, 600].forEach((x) => { c.fillStyle = th.amber; c.fillRect(x - 6, BUS - 12, 12, 24); D.text(c, '120 Ω', x, BUS + 24, { size: 9, mono: true, color: th.muted }); });
      D.text(c, 'RS-485  19200 8E1', 200, BUS + 18, { size: 10, mono: true, color: th.muted });
      // PLC + module
      c.fillStyle = th.metalDark; D.rr(c, M[0] - 50, M[1] - 30, 100, 60, 8); c.fill();
      D.text(c, LL.t('PLC + Modbus'), M[0], M[1] - 8, { size: 11, weight: 700, color: '#fff' }); D.text(c, 'master', M[0], M[1] + 10, { size: 10, color: '#b3b9b5' });
      c.strokeStyle = th.ink; c.beginPath(); c.moveTo(M[0], M[1] + 30); c.lineTo(M[0], BUS); c.stroke();
      D.lamp(c, th, M[0] - 30, M[1] - 52, 5, !!I['I0.1'], 'amber', ''); D.text(c, 'BUSY', M[0] - 30, M[1] - 66, { size: 8, mono: true, color: th.muted });
      D.lamp(c, th, M[0], M[1] - 52, 5, !!I['I0.0'], 'green', ''); D.text(c, 'DONE', M[0], M[1] - 66, { size: 8, mono: true, color: th.muted });
      D.lamp(c, th, M[0] + 30, M[1] - 52, 5, !!I['I0.2'], 'red', ''); D.text(c, LL.t('ERROR'), M[0] + 30, M[1] - 66, { size: 8, mono: true, color: th.muted });
      // slaves
      const dev = (p, name, l1, l2, dead, alarm) => {
        c.strokeStyle = th.ink; c.beginPath(); c.moveTo(p[0], BUS); c.lineTo(p[0], dead ? BUS + 18 : p[1] - 26); c.stroke();
        c.fillStyle = dead ? th.lampOff : th.panel2 || '#fff'; c.strokeStyle = alarm ? th.red : th.line; c.lineWidth = alarm ? 3 : 1.5; D.rr(c, p[0] - 70, p[1] - 26, 140, 52, 8); c.fill(); c.stroke();
        D.text(c, name, p[0], p[1] - 12, { size: 10, weight: 700, color: th.ink });
        D.text(c, dead ? 'UNPLUGGED' : l1, p[0], p[1] + 4, { size: 11, mono: true, weight: 700, color: dead ? th.red : th.ink });
        if (!dead) D.text(c, l2, p[0], p[1] + 18, { size: 9, mono: true, color: th.muted });
      };
      dev(S1, LL.t('slave 1: temp. controller'), 'PV ' + st.pv.toFixed(1) + ' °C', `${LL.tf('SP {0} °C  out {1} %', st.sp.toFixed(1), Math.round(st.out))}`, st.dead1, Q['Q0.1']);
      dev(S2, LL.t('slave 2: energy meter'), st.kw.toFixed(1) + ' kW', st.kwh + ' kWh', st.dead2, Q['Q0.2']);
      // the bytes on the line
      const phase = st.ph;
      if (phase === 'tx' || phase === 'rx') { const tgt = st.req && st.req.slave === 2 ? S2[0] : S1[0]; const k = 1 - Math.max(0, st.pt) / ((phase === 'tx' ? 8 : ((st.ans && st.ans.b.length) || 5) + 2) * 11 / 19.2); const x = phase === 'tx' ? M[0] + (tgt - M[0]) * k : tgt - (tgt - M[0]) * k; c.fillStyle = phase === 'tx' ? th.blue : th.green; D.rr(c, x - 16, BUS - 10, 32, 20, 5); c.fill(); }
      if (phase === 'wait') D.text(c, `${LL.tf('waiting for an answer… {0} ms', Math.round(st.pt))}`, 330, BUS - 22, { size: 11, mono: true, weight: 700, color: th.red });
      // frame log
      D.text(c, LL.t('last frames (hex)'), 160, 16, { size: 10, weight: 700, color: th.muted, align: 'left' });
      st.log.slice(0, 4).forEach((f, k) => {
        const y = 34 + k * 19;
        const tag = f.dir === 'req' ? 'PLC →' : f.dir === 'ans' ? '← ' + (f.bad ? 'BAD CRC' : 'answer') : LL.t('← (nothing)');
        D.text(c, tag, 160, y, { size: 10, mono: true, weight: 700, align: 'left', color: f.dir === 'req' ? th.blue : f.bad || f.dir === 'none' ? th.red : th.green });
        if (f.b.length) { const n = f.b.length; D.text(c, hex(f.b.slice(0, n - 2)), 238, y, { size: 10, mono: true, align: 'left', color: th.ink }); c.font = '500 10px "IBM Plex Mono", monospace'; const w = c.measureText(hex(f.b.slice(0, n - 2)) + ' ').width; D.text(c, hex(f.b.slice(n - 2)), 238 + w, y, { size: 10, mono: true, align: 'left', color: th.amber }); }
      });
      D.text(c, LL.t('address · function · data · CRC'), 238, 112, { size: 9, mono: true, align: 'left', color: th.muted });
      D.text(c, LL.t('STATUS ') + (I['AIW0'] || 0), M[0] + 58, M[1] + 22, { size: 9, mono: true, color: th.muted, align: 'left' });
      D.fault(c, th, st.fault);
    },
  };

  // ───────────────────────── production cell (counters, downtime, OEE) ─────────────────────────
  P.prodcell = {
    id: 'prodcell', name: LL.t('Production cell with andon light'), blurb: LL.t('An automatic assembly machine that makes one part every 2 s while it is enabled, has material and no fault. At the end of each cycle it gives a "cycle done" pulse with a "part OK" signal from its own check. An andon light (green / amber / red) shows the state to the shift leader.'),
    inputs: [
      { addr: 'I0.0', name: 'START production', kind: 'pb', color: 'green' },
      { addr: 'I0.1', name: 'STOP production', kind: 'pbnc', color: 'red' },
      { addr: 'I0.2', name: LL.t('Cycle done'), kind: 'sensor', note: LL.t('200 ms pulse at the end of every machine cycle') },
      { addr: 'I0.3', name: LL.t('Part OK'), kind: 'sensor', note: LL.t('valid with "cycle done": 1 = good part, 0 = reject') },
      { addr: 'I0.4', name: LL.t('Machine fault'), kind: 'sensor', note: LL.t('1 = jam / fault, the machine has stopped') },
      { addr: 'I0.5', name: LL.t('Material present'), kind: 'sensor', note: LL.t('0 = starved: the feeder is empty') },
      { addr: 'I0.6', name: LL.t('New shift'), kind: 'pb', color: 'blue' },
    ],
    outputs: [
      { addr: 'Q0.0', name: LL.t('Production enabled'), color: 'green' },
      { addr: 'Q0.1', name: LL.t('Andon green: producing'), color: 'green' },
      { addr: 'Q0.2', name: LL.t('Andon amber: waiting for material'), color: 'amber' },
      { addr: 'Q0.3', name: LL.t('Andon red: machine fault'), color: 'red' },
      { addr: 'Q0.4', name: LL.t('Slow cycle lamp'), color: 'amber' },
    ],
    actions: [
      { id: 'jam', label: LL.t('Machine jams (again = cleared)'), toggle: true, run(st) { st.jam = !st.jam; } },
      { id: 'starve', label: LL.t('Feeder empty (again = refilled)'), toggle: true, run(st) { st.starve = !st.starve; } },
      { id: 'scrap', label: LL.t('Worn tool: every 4th part is a reject'), toggle: true, run(st) { st.scrap = !st.scrap; } },
      { id: 'slow', label: LL.t('Machine runs slow: 3 s per cycle'), toggle: true, run(st) { st.slow = !st.slow; } },
    ],
    init() { return { cyc: 0, pulse: 0, ok: 1, parts: 0, good: 0, bad: 0, jam: false, starve: false, scrap: false, slow: false, runMs: 0, faultMs: 0, starveMs: 0, t: 0, fault: null, last: '' }; },
    step(st, ctrl, Q, dt) {
      st.t += dt;
      const en = !!Q['Q0.0'];
      const running = en && !st.jam && !st.starve;
      if (en) { if (st.jam) st.faultMs += dt; else if (st.starve) st.starveMs += dt; else st.runMs += dt; }
      st.runS = Math.round(st.runMs / 1000); st.faultS = Math.round(st.faultMs / 1000); st.starveS = Math.round(st.starveMs / 1000);
      if (running) {
        st.cyc += dt;
        if (st.cyc >= (st.slow ? 3000 : 2000)) { st.cyc = 0; st.parts++; st.ok = st.scrap && st.parts % 4 === 0 ? 0 : 1; if (st.ok) st.good++; else st.bad++; st.pulse = 200; }
      }
      if (st.pulse > 0) st.pulse -= dt;
      const o = devices(this, ctrl);
      o['I0.2'] = st.pulse > 0 ? 1 : 0;
      o['I0.3'] = st.pulse > 0 ? st.ok : 0;
      o['I0.4'] = st.jam ? 1 : 0;
      o['I0.5'] = st.starve ? 0 : 1;
      return o;
    },
    draw(c, st, th, Q, I) {
      // machine body
      c.fillStyle = th.metalDark; D.rr(c, 170, 90, 220, 150, 10); c.fill();
      c.fillStyle = th.panel2 || th.metal; D.rr(c, 190, 110, 180, 80, 6); c.fill();
      const run = Q['Q0.0'] && !st.jam && !st.starve;
      const ang = run ? st.cyc / (st.slow ? 3000 : 2000) * Math.PI * 2 : 0;
      c.save(); c.translate(280, 150); c.rotate(ang); c.fillStyle = run ? th.green : th.metal; c.fillRect(-4, -30, 8, 30); c.restore();
      c.fillStyle = th.metal; c.beginPath(); c.arc(280, 150, 10, 0, 7); c.fill();
      D.text(c, LL.t('assembly machine'), 280, 220, { size: 11, weight: 700, color: '#fff' });
      if (st.jam) D.text(c, LL.t('JAM'), 280, 175, { size: 14, weight: 800, color: th.red });
      // feeder
      c.fillStyle = th.metal; c.fillRect(60, 120, 90, 70);
      c.fillStyle = st.starve ? th.panel2 || '#ddd' : th.amber; c.fillRect(66, st.starve ? 180 : 130, 78, st.starve ? 4 : 54);
      D.text(c, st.starve ? LL.t('feeder EMPTY') : 'feeder', 105, 205, { size: 10, mono: true, weight: 700, color: st.starve ? th.red : th.ink });
      // output: good and reject bins
      D.text(c, 'good ' + st.good, 450, 150, { size: 12, mono: true, weight: 700, color: th.ink });
      D.text(c, 'reject ' + st.bad, 450, 172, { size: 12, mono: true, weight: 700, color: st.bad ? th.red : th.muted });
      if (I['I0.2']) D.text(c, I['I0.3'] ? LL.t('✓ part OK') : LL.t('✗ reject'), 450, 125, { size: 11, weight: 800, color: I['I0.3'] ? th.green : th.red });
      // andon tower
      const ax = 560;
      c.fillStyle = th.metalDark; c.fillRect(ax - 3, 150, 6, 110);
      [['Q0.3', 'red', 60], ['Q0.2', 'amber', 90], ['Q0.1', 'green', 120]].forEach(([q, col, y]) => { c.fillStyle = Q[q] ? th[col] : th.lampOff; D.rr(c, ax - 16, y, 32, 28, 4); c.fill(); });
      D.text(c, 'andon', ax, 46, { size: 10, weight: 700, color: th.muted });
      D.lamp(c, th, 470, 240, 6, !!Q['Q0.4'], 'amber', LL.t('slow cycle'));
      D.text(c, `${LL.tf('machine time  run {0} s   fault {1} s   starved {2} s', st.runS, st.faultS, st.starveS)}`, 290, 290, { size: 10, mono: true, color: th.muted });
      D.fault(c, th, st.fault);
    },
  };

  // ───────────────────────── hydraulic axis with a proportional valve ─────────────────────────
  P.propaxis = {
    id: 'propaxis', name: LL.t('Hydraulic axis with a proportional valve'), blurb: LL.t('A hydraulic cylinder (stroke 500 mm) moved by a proportional valve: the analog output sets the oil flow, so the speed, not just the direction. A position transducer reports the position in 0.1 mm. Valves that jump from 0 to full flow cause pressure peaks; the cylinder must not hit its ends at speed.'),
    inputs: [
      { addr: 'I0.0', name: LL.t('Jog FORWARD'), kind: 'pb', color: 'black' },
      { addr: 'I0.1', name: LL.t('Jog BACKWARD'), kind: 'pb', color: 'black' },
      { addr: 'I0.2', name: LL.t('GO to target'), kind: 'pb', color: 'green' },
      { addr: 'I0.3', name: 'STOP', kind: 'pbnc', color: 'red' },
      { addr: 'AIW0', name: LL.t('Position transducer'), kind: 'sensor', note: LL.t('position in 0.1 mm: 0 … 5000 (0 … 500 mm)') },
    ],
    outputs: [
      { addr: 'Q0.0', name: LL.t('Valve amplifier enable'), color: 'green' },
      { addr: 'Q0.1', name: LL.t('In position lamp'), color: 'green' },
      { addr: 'AQW0', name: LL.t('Proportional valve'), color: 'blue' },
    ],
    actions: [],
    init() { return { pos: 100, v: 0, spool: 0, hist: [], t: 0, p10: 1000, maxP10: 1000, minP10: 1000, peaks: 0, fault: null, last: '' }; },
    step(st, ctrl, Q, dt) {
      st.t += dt;
      const s = dt / 1000;
      const cmd = Q['Q0.0'] ? Math.max(-100, Math.min(100, (+Q['AQW0'] || 0) / 276.48)) : 0;   // % of full flow
      st.hist.push([st.t, cmd]); while (st.hist.length && st.hist[0][0] < st.t - 100) st.hist.shift();
      const old = st.hist[0][1];
      if (Math.abs(cmd - old) > 25) st.fault = st.fault || `${LL.tf('Pressure peak: the valve command jumped from {0} % to {1} % within 0.1 s. Ramp the output (about 10 % per 0.1 s).', Math.round(old), Math.round(cmd))}`;
      st.spool += (cmd - st.spool) * Math.min(1, s / 0.03);
      st.v = st.spool * 2;                                      // 100 % = 200 mm/s
      st.pos += st.v * s;
      if (st.pos <= 0 || st.pos >= 500) { if (Math.abs(st.v) > 30) st.fault = st.fault || `${LL.tf('The piston hit the end of the cylinder at {0} mm/s. Slow down before the ends (soft limits).', Math.round(Math.abs(st.v)))}`; st.pos = Math.max(0, Math.min(500, st.pos)); st.spool = 0; st.v = 0; }
      st.p10 = Math.round(st.pos * 10);
      if (ctrl['I0.2'] && !st.prevGo) { st.maxP10 = st.p10; st.minP10 = st.p10; }   // overshoot is measured from each GO
      st.prevGo = !!ctrl['I0.2'];
      st.maxP10 = Math.max(st.maxP10, st.p10); st.minP10 = Math.min(st.minP10, st.p10);
      const o = devices(this, ctrl);
      o['AIW0'] = st.p10;
      return o;
    },
    draw(c, st, th, Q, I) {
      const x0 = 70, x1 = 520, y = 150, X = (mm) => x0 + mm / 500 * (x1 - x0);
      c.fillStyle = th.metalDark; D.rr(c, x0 - 30, y - 30, x1 - x0 + 60, 60, 10); c.fill();
      c.fillStyle = '#9a5c00'; c.globalAlpha = 0.5; c.fillRect(x0 - 24, y - 24, X(st.pos) - x0 + 24, 48); c.globalAlpha = 1;
      c.fillStyle = th.metal; c.fillRect(X(st.pos) - 6, y - 26, 12, 52);
      c.fillStyle = th.metal; c.fillRect(X(st.pos), y - 6, x1 + 60 - X(st.pos), 12);
      c.fillStyle = th.amber; D.rr(c, x1 + 50, y - 30, 30, 60, 4); c.fill();
      // scale
      for (let mm = 0; mm <= 500; mm += 100) { c.fillStyle = th.muted; c.fillRect(X(mm), y + 40, 1, 8); D.text(c, mm + '', X(mm), y + 58, { size: 9, mono: true, color: th.muted }); }
      D.text(c, 'position ' + (st.pos).toFixed(1) + ' mm', 180, 60, { size: 13, mono: true, weight: 800, color: th.ink });
      D.text(c, `${LL.tf('speed {0} mm/s', Math.round(st.v))}`, 180, 82, { size: 11, mono: true, color: th.muted });
      // valve command bar
      const cmd = Q['Q0.0'] ? (+Q['AQW0'] || 0) / 276.48 : 0;
      c.fillStyle = th.panel2 || '#ddd'; c.fillRect(360, 230, 200, 14);
      c.fillStyle = th.blue; c.fillRect(460, 230, Math.max(-100, Math.min(100, cmd)), 14);
      c.fillStyle = th.ink; c.fillRect(459, 226, 2, 22);
      D.text(c, `${LL.tf('proportional valve {0}{1} %', cmd > 0 ? '+' : '', Math.round(cmd))}`, 460, 262, { size: 11, mono: true, weight: 700, color: th.ink });
      D.text(c, Q['Q0.0'] ? LL.t('amplifier ON') : LL.t('amplifier off'), 460, 282, { size: 9, mono: true, color: Q['Q0.0'] ? th.green : th.muted });
      D.lamp(c, th, 420, 70, 7, !!Q['Q0.1'], 'green', LL.t('in position'));
      D.fault(c, th, st.fault);
    },
  };

  // ───────────────────────── building services on the PLC clock ─────────────────────────
  const DAYS = ['', LL.t('Mon'), LL.t('Tue'), LL.t('Wed'), LL.t('Thu'), LL.t('Fri'), LL.t('Sat'), LL.t('Sun')];
  P.building = {
    id: 'building', name: LL.t('Factory building on a time schedule'), blurb: LL.t('The PLC clock (read into AIW10 = hour, AIW11 = minute, AIW12 = weekday 1 = Monday … 7 = Sunday) runs 60 × faster here: one clock minute every second. The PLC rings the shift bell, runs the heating and the outdoor lights by the clock and a twilight sensor.'),
    inputs: [
      { addr: 'I0.0', name: LL.t('Office light button'), kind: 'pb', color: 'black' },
      { addr: 'I0.1', name: LL.t('Holiday switch'), kind: 'sw', note: LL.t('1 = factory closed today') },
      { addr: 'I0.2', name: LL.t('Twilight sensor'), kind: 'sensor', note: LL.t('1 = dark outside') },
      { addr: 'AIW10', name: LL.t('Clock: hour'), kind: 'sensor', note: LL.t('0 … 23 (read from the PLC clock)') },
      { addr: 'AIW11', name: LL.t('Clock: minute'), kind: 'sensor', note: '0 … 59' },
      { addr: 'AIW12', name: LL.t('Clock: weekday'), kind: 'sensor', note: LL.t('1 = Monday … 7 = Sunday') },
    ],
    outputs: [
      { addr: 'Q0.0', name: LL.t('Office lights'), color: 'amber' },
      { addr: 'Q0.1', name: LL.t('Heating and ventilation'), color: 'red' },
      { addr: 'Q0.2', name: LL.t('Outdoor lights'), color: 'amber' },
      { addr: 'Q0.3', name: LL.t('Shift bell'), color: 'red' },
    ],
    actions: [
      { id: 'hour', label: LL.t('Clock +1 hour'), run(st) { st.min += 60; } },
      { id: 'day', label: LL.t('Clock +1 day'), run(st) { st.min += 1440; } },
      { id: 'cloud', label: LL.t('Dark clouds (dark in the day)'), toggle: true, run(st) { st.cloud = !st.cloud; } },
    ],
    init() { return { min: 5 * 60, ms: 0, cloud: false, rings: 0, bellMs: 0, prevBell: 0, heatMin: 0, t: 0, fault: null, last: '' }; },   // Monday 05:00
    step(st, ctrl, Q, dt) {
      st.t += dt; st.ms += dt;
      while (st.ms >= 1000) { st.ms -= 1000; st.min++; if (Q['Q0.1']) st.heatMin++; }
      st.min %= 7 * 1440;
      const day = Math.floor(st.min / 1440) + 1, hm = st.min % 1440;
      st.hour = Math.floor(hm / 60); st.minute = hm % 60; st.wday = day; st.hm = hm;
      const bell = Q['Q0.3'] ? 1 : 0;
      if (bell && !st.prevBell) st.rings++;
      st.bellMs = bell ? st.bellMs + dt : 0;
      if (st.bellMs > 10000) st.fault = st.fault || LL.t('The shift bell rang for more than 10 s: it must ring a few seconds only.');
      st.prevBell = bell;
      st.dark = st.cloud || hm < 6 * 60 + 30 || hm >= 18 * 60 ? 1 : 0;
      const o = devices(this, ctrl);
      o['I0.2'] = st.dark;
      o['AIW10'] = st.hour; o['AIW11'] = st.minute; o['AIW12'] = day;
      return o;
    },
    draw(c, st, th, Q, I) {
      // sky
      c.fillStyle = st.dark ? '#22272a' : '#c5d7ee'; c.fillRect(0, 0, 640, 200);
      if (!st.dark) { c.fillStyle = '#e9a100'; c.beginPath(); c.arc(80, 60, 22, 0, 7); c.fill(); } else { c.fillStyle = '#d2d6d2'; c.beginPath(); c.arc(80, 60, 16, 0, 7); c.fill(); }
      c.fillStyle = th.ground || '#5d666b'; c.fillRect(0, 200, 640, 100);
      // building
      c.fillStyle = th.metalDark; c.fillRect(200, 80, 260, 140);
      for (let r = 0; r < 2; r++) for (let k = 0; k < 5; k++) { c.fillStyle = Q['Q0.0'] ? '#f3dfa6' : '#353b3f'; c.fillRect(215 + k * 50, 100 + r * 50, 34, 30); }
      // chimney / heating
      c.fillStyle = th.metal; c.fillRect(420, 50, 18, 30);
      if (Q['Q0.1']) { c.fillStyle = 'rgba(203,213,225,.8)'; [0, 1, 2].forEach((k) => { c.beginPath(); c.arc(429 + k * 8, 40 - k * 12 - ((st.t / 40) % 10), 7 + k * 2, 0, 7); c.fill(); }); }
      // outdoor lamps
      [140, 520].forEach((x) => { c.fillStyle = th.metal; c.fillRect(x - 2, 140, 4, 80); c.fillStyle = Q['Q0.2'] ? '#fde047' : '#4b5257'; c.beginPath(); c.arc(x, 136, 9, 0, 7); c.fill(); if (Q['Q0.2']) { c.fillStyle = 'rgba(253,224,71,.25)'; c.beginPath(); c.arc(x, 150, 34, 0, 7); c.fill(); } });
      // bell
      D.lamp(c, th, 330, 250, 8, !!Q['Q0.3'], 'red', LL.t('shift bell'));
      // clock
      const pad = (n) => (n < 10 ? '0' : '') + n;
      c.fillStyle = '#16191b'; D.rr(c, 470, 228, 150, 52, 8); c.fill();
      D.text(c, DAYS[st.wday] + ' ' + pad(st.hour) + ':' + pad(st.minute), 545, 248, { size: 18, mono: true, weight: 800, color: '#a3e635' });
      D.text(c, LL.t('PLC clock ×60'), 545, 270, { size: 9, mono: true, color: '#8d969b' });
      if (I['I0.1']) D.text(c, LL.t('HOLIDAY'), 330, 70, { size: 12, weight: 800, color: th.red });
      D.text(c, `${LL.tf('heating {0} h', Math.round(st.heatMin / 60 * 10) / 10)}`, 110, 270, { size: 10, mono: true, color: '#fff' });
      D.fault(c, th, st.fault);
    },
  };

  // ───────────────────────── pump motor with a soft starter and bypass ─────────────────────────
  P.softstart = {
    id: 'softstart', name: LL.t('Pump with a soft starter and bypass'), blurb: LL.t('A 55 kW water pump started by a soft starter (like a Siemens 3RW, ABB PSE, Schneider ATS). The line contactor KM1 feeds the starter; at the end of the ramp the bypass contactor KM2 takes over the current so the starter does not overheat. Stopping with the starter\'s stop ramp avoids water hammer in the pipe.'),
    inputs: [
      { addr: 'I0.0', name: 'START', kind: 'pb', color: 'green' },
      { addr: 'I0.1', name: 'STOP', kind: 'pbnc', color: 'red' },
      { addr: 'I0.2', name: LL.t('Top of ramp'), kind: 'sensor', note: LL.t('soft starter relay: 1 = motor at full speed') },
      { addr: 'I0.3', name: LL.t('Soft starter fault'), kind: 'sensor', note: LL.t('soft starter relay: 1 = fault') },
      { addr: 'I0.4', name: 'RESET', kind: 'pb', color: 'blue' },
    ],
    outputs: [
      { addr: 'Q0.0', name: LL.t('KM1 line contactor'), color: 'green' },
      { addr: 'Q0.1', name: LL.t('Soft starter RUN'), color: 'blue' },
      { addr: 'Q0.2', name: LL.t('KM2 bypass contactor'), color: 'green' },
      { addr: 'Q0.3', name: LL.t('Running lamp'), color: 'green' },
      { addr: 'Q0.4', name: LL.t('Fault lamp'), color: 'red' },
    ],
    actions: [{ id: 'sfault', label: LL.t('Soft starter fault (overheat / phase loss); again = cleared'), toggle: true, run(st) { st.sfault = !st.sfault; } }],
    init() { return { n: 0, km2: 0, km2Off: 999, heat: 0, starts: 0, prevRun: 0, t: 0, fault: null, last: '', rpm: 0 }; },
    step(st, ctrl, Q, dt) {
      st.t += dt;
      const s = dt / 1000, km1 = !!Q['Q0.0'], run = !!Q['Q0.1'] && !st.sfault;
      // KM2 contacts follow the coil after ~60 ms
      if (Q['Q0.2']) { st.km2 = 1; st.km2Off = 0; } else { st.km2Off += dt; if (st.km2Off >= 60) st.km2 = 0; }
      if (st.km2 && km1 && st.n < 0.97 && !st.sfault) st.fault = st.fault || `${LL.tf('The bypass KM2 closed before the end of the ramp: the motor got full voltage at {0} % speed (inrush, the breaker trips). Close KM2 only on "top of ramp".', Math.round(st.n * 100))}`;
      if (!!Q['Q0.1'] !== !!st.prevRun && !Q['Q0.1'] && st.km2 && km1 && !st.sfault) st.fault = st.fault || LL.t('RUN was removed while KM2 was still closed: the soft starter cannot make its stop ramp (water hammer). Open KM2 first, then remove RUN.');
      st.prevRun = !!Q['Q0.1'];
      if (st.km2 && km1) st.n = Math.min(1, st.n + s);
      else if (km1 && run) st.n = Math.min(1, st.n + s / 3);           // 3 s start ramp
      else if (km1 && !run && st.n > 0) st.n = Math.max(0, st.n - s / 3); // 3 s stop ramp
      else st.n = Math.max(0, st.n - s / 0.8);                          // coasting: fast stop → water hammer
      if (!km1 && st.prevKm1 && st.n > 0.15 && !st.sfault && !st.coastOk) st.fault = st.fault || `${LL.tf('KM1 opened while the motor was still at {0} %: no stop ramp (water hammer) and arcing on KM1. Keep KM1 on until the stop ramp has finished.', Math.round(st.n * 100))}`;
      st.prevKm1 = km1;
      st.heat = km1 && run && !st.km2 && st.n >= 0.97 ? st.heat + dt : 0;
      if (st.heat > 8000) st.fault = st.fault || LL.t('The soft starter overheated: it carried the full motor current for 8 s. Close the bypass KM2 at the top of the ramp.');
      st.rpm = Math.round(st.n * 1480);
      const o = devices(this, ctrl);
      o['I0.2'] = km1 && st.n >= 0.97 && (run || st.km2) ? 1 : 0;
      o['I0.3'] = st.sfault ? 1 : 0;
      return o;
    },
    draw(c, st, th, Q, I) {
      // single-line diagram
      const x = 120;
      c.strokeStyle = th.ink; c.lineWidth = 2;
      c.beginPath(); c.moveTo(x, 20); c.lineTo(x, 60); c.stroke(); D.text(c, '400 V', x + 24, 26, { size: 9, mono: true, color: th.muted });
      const contact = (y, on, name) => { c.strokeStyle = on ? th.green : th.ink; c.beginPath(); c.moveTo(x, y); c.lineTo(on ? x : x + 12, y + 20); c.stroke(); D.text(c, name, x - 30, y + 10, { size: 10, mono: true, weight: 700, color: on ? th.green : th.ink }); };
      contact(60, !!Q['Q0.0'], 'KM1');
      c.strokeStyle = th.ink; c.beginPath(); c.moveTo(x, 80); c.lineTo(x, 110); c.stroke();
      c.beginPath(); c.moveTo(x, 100); c.lineTo(x + 70, 100); c.lineTo(x + 70, 120); c.stroke();
      // soft starter box
      c.fillStyle = Q['Q0.1'] ? th.blue : th.metal; D.rr(c, x - 30, 110, 60, 60, 6); c.fill();
      D.text(c, 'soft', x, 132, { size: 10, weight: 700, color: '#fff' }); D.text(c, 'starter', x, 146, { size: 10, weight: 700, color: '#fff' });
      if (st.heat > 3000) D.text(c, LL.t('HOT'), x, 162, { size: 9, weight: 800, color: th.red });
      // bypass
      c.strokeStyle = st.km2 ? th.green : th.ink; c.beginPath(); c.moveTo(x + 70, 120); c.lineTo(st.km2 ? x + 70 : x + 82, 140); c.stroke();
      D.text(c, 'KM2 bypass', x + 112, 130, { size: 10, mono: true, weight: 700, color: st.km2 ? th.green : th.ink });
      c.strokeStyle = th.ink; c.beginPath(); c.moveTo(x + 70, 140); c.lineTo(x + 70, 190); c.lineTo(x, 190); c.stroke();
      c.beginPath(); c.moveTo(x, 170); c.lineTo(x, 210); c.stroke();
      // motor + pump
      c.fillStyle = th.metalDark; c.beginPath(); c.arc(x, 235, 24, 0, 7); c.fill();
      c.save(); c.translate(x, 235); c.rotate(st.t / 1000 * st.n * 20); c.fillStyle = st.n > 0.01 ? th.green : th.metal; for (let k = 0; k < 3; k++) { c.rotate(2.09); c.fillRect(-3, 0, 6, 18); } c.restore();
      D.text(c, `${LL.tf('M  {0} rpm', st.rpm)}`, x, 274, { size: 10, mono: true, weight: 700, color: th.ink });
      // speed curve area
      c.fillStyle = th.panel2 || '#eef'; D.rr(c, 330, 40, 280, 120, 8); c.fill();
      c.fillStyle = th.blue; c.fillRect(340, 140 - st.n * 90, 30, st.n * 90);
      D.text(c, `${LL.tf('speed {0} %', Math.round(st.n * 100))}`, 470, 70, { size: 13, mono: true, weight: 800, color: th.ink });
      D.text(c, I['I0.2'] ? LL.t('top of ramp') : st.n > 0.01 ? (Q['Q0.1'] ? 'ramping' : LL.t('stop ramp / coasting')) : 'stopped', 470, 95, { size: 10, mono: true, color: th.muted });
      // pipe and pressure
      c.strokeStyle = th.water || th.blue; c.lineWidth = 8; c.beginPath(); c.moveTo(x + 24, 235); c.lineTo(600, 235); c.stroke();
      D.lamp(c, th, 380, 200, 6, !!Q['Q0.3'], 'green', 'running'); D.lamp(c, th, 460, 200, 6, !!Q['Q0.4'], 'red', 'fault');
      if (st.sfault) D.text(c, LL.t('SOFT STARTER FAULT'), 470, 125, { size: 11, weight: 800, color: th.red });
      D.fault(c, th, st.fault);
    },
  };

  // ───────────────────────── hydraulic accumulator charging (clamping system) ─────────────────────────
  P.accu = {
    id: 'accu', name: LL.t('Hydraulic accumulator and clamps'), blurb: LL.t('A small hydraulic power unit charges a gas accumulator that supplies the clamping cylinders of a machining fixture. The pump only charges between 140 and 160 bar and runs unloaded the rest of the time; a dump valve empties the accumulator when the unit stops.'),
    inputs: [
      { addr: 'I0.0', name: LL.t('Pump START'), kind: 'pb', color: 'green' },
      { addr: 'I0.1', name: LL.t('Pump STOP'), kind: 'pbnc', color: 'red' },
      { addr: 'I0.2', name: LL.t('Clamp switch'), kind: 'sw', note: LL.t('1 = clamp the part') },
      { addr: 'I0.3', name: LL.t('Oil level OK'), kind: 'sensor', note: LL.t('1 = enough oil') },
      { addr: 'I0.4', name: LL.t('Pump motor overload OK'), kind: 'sensor', note: LL.t('NC contact: 1 = OK') },
      { addr: 'I0.5', name: LL.t('Clamps closed'), kind: 'sensor', note: LL.t('1 = clamp cylinders at the part') },
      { addr: 'I0.6', name: 'RESET', kind: 'pb', color: 'blue' },
      { addr: 'AIW0', name: LL.t('Accumulator pressure'), kind: 'sensor', note: LL.t('transducer 0–250 bar = 0–27648 (1 bar ≈ 110.6)') },
    ],
    outputs: [
      { addr: 'Q0.0', name: LL.t('Pump motor'), color: 'green' },
      { addr: 'Q0.1', name: LL.t('Y0 charge (unloading valve, 1 = charging)'), color: 'amber' },
      { addr: 'Q0.2', name: LL.t('Y1 clamp valve'), color: 'blue' },
      { addr: 'Q0.3', name: LL.t('Pressure OK lamp'), color: 'green' },
      { addr: 'Q0.4', name: LL.t('Fault lamp'), color: 'red' },
      { addr: 'Q0.5', name: LL.t('Y9 dump valve closed (1 = hold pressure)'), color: 'amber' },
    ],
    actions: [
      { id: 'burst', label: LL.t('Hose bursts (again = repaired)'), toggle: true, run(st) { st.burst = !st.burst; } },
      { id: 'leak', label: LL.t('Oil level low (again = refilled)'), toggle: true, run(st) { st.leak = !st.leak; } },
    ],
    init() { return { p: 0, bar: 0, run: 0, cl: 0, prevY1: 0, burst: false, leak: false, dry: 0, relief: 0, t: 0, fault: null, last: '' }; },
    step(st, ctrl, Q, dt) {
      st.t += dt;
      const s = dt / 1000, motor = !!Q['Q0.0'];
      st.run = motor ? st.run + dt : 0;
      if (motor && Q['Q0.1'] && st.run > 0 && st.run < 800) st.fault = st.fault || LL.t('The pump motor tripped: it was started charging (Y0 on). Start unloaded, charge after about 2 s.');
      const pump = motor && st.run >= 500;
      st.dry = pump && st.leak ? st.dry + dt : 0;
      if (st.dry > 1000) st.fault = st.fault || LL.t('The pump ran with too little oil: pump damaged. Stop it at once on low level.');
      if (pump && Q['Q0.1']) st.p = Math.min(200, st.p + 30 * s);
      st.relief = pump && Q['Q0.1'] && st.p >= 199.5 ? st.relief + dt : 0;
      if (st.relief > 3000) st.fault = st.fault || LL.t('The accumulator is full and the pump kept charging: all the oil goes over the relief valve (heat). Stop charging (Y0 off) at 160 bar.');
      st.p -= (0.8 + (st.burst ? 60 : 0)) * s;
      if (!Q['Q0.5']) st.p -= st.p * Math.min(1, 1.5 * s);           // dump valve open: the accumulator empties to the tank
      const y1 = !!Q['Q0.2'];
      if (y1 !== !!st.prevY1 && st.p > 20) st.p -= 20;                // each clamp stroke takes oil from the accumulator
      st.prevY1 = y1;
      st.p = Math.max(0, st.p);
      if (st.p >= 60) st.cl = Math.max(0, Math.min(1, st.cl + (y1 ? 3 : -3) * s));
      st.bar = Math.round(st.p);
      const o = devices(this, ctrl);
      o['I0.3'] = st.leak ? 0 : 1; o['I0.4'] = 1;
      o['I0.5'] = st.cl >= 0.99 ? 1 : 0;
      o['AIW0'] = Math.round(st.p / 250 * 27648);
      return o;
    },
    draw(c, st, th, Q, I) {
      // tank, pump, accumulator, clamps
      c.fillStyle = th.metalDark; D.rr(c, 30, 200, 170, 70, 6); c.fill();
      c.fillStyle = '#9a5c00'; c.globalAlpha = 0.85; c.fillRect(36, st.leak ? 250 : 222, 158, st.leak ? 14 : 42); c.globalAlpha = 1;
      D.text(c, LL.t('oil tank'), 115, 212, { size: 10, weight: 700, color: '#fff' });
      const motor = Q['Q0.0'];
      c.fillStyle = th.metalDark; c.beginPath(); c.arc(70, 160, 16, 0, 7); c.fill();
      c.save(); c.translate(70, 160); c.rotate(motor ? st.t / 50 : 0); c.fillStyle = motor ? th.green : th.metal; for (let k = 0; k < 3; k++) { c.rotate(2.09); c.fillRect(-2.5, 0, 5, 13); } c.restore();
      D.text(c, 'pump', 70, 132, { size: 9, mono: true, weight: 700, color: th.ink });
      c.strokeStyle = Q['Q0.1'] ? th.amber : th.line; c.lineWidth = 4; c.beginPath(); c.moveTo(86, 160); c.lineTo(250, 160); c.stroke();
      D.lamp(c, th, 160, 120, 6, !!Q['Q0.1'], 'amber', 'Y0 ' + (Q['Q0.1'] ? 'charging' : 'unloaded'));
      // accumulator (bladder): fill shows pressure
      const ax = 270, ay = 60, ah = 150;
      c.fillStyle = th.metalDark; D.rr(c, ax - 30, ay, 60, ah, 28); c.fill();
      const f = Math.min(1, st.p / 200);
      c.fillStyle = '#9a5c00'; D.rr(c, ax - 24, ay + 6 + (ah - 12) * (1 - f), 48, (ah - 12) * f, 22); c.fill();
      D.text(c, 'accumulator', ax, ay - 12, { size: 10, weight: 700, color: th.ink });
      D.text(c, st.bar + ' bar', ax, ay + ah + 16, { size: 13, mono: true, weight: 800, color: st.bar >= 130 ? th.ink : th.red });
      [[140, 'charge'], [160, 'stop']].forEach(([b, n]) => { const yy = ay + 6 + (ah - 12) * (1 - b / 200); c.strokeStyle = th.muted; c.lineWidth = 1; c.setLineDash([3, 3]); c.beginPath(); c.moveTo(ax + 32, yy); c.lineTo(ax + 50, yy); c.stroke(); c.setLineDash([]); D.text(c, b + ' ' + n, ax + 54, yy, { size: 8, mono: true, align: 'left', color: th.muted }); });
      // dump valve
      D.lamp(c, th, 200, 60, 6, !!Q['Q0.5'], 'amber', LL.t('Y9 dump'), Q['Q0.5'] ? 'closed' : 'OPEN');
      // clamp cylinders on the part
      const px = 400, py = 150;
      c.fillStyle = th.box; c.strokeStyle = th.boxEdge; c.fillRect(px, py, 90, 50); c.strokeRect(px, py, 90, 50);
      [[px - 90, 1], [px + 130, -1]].forEach(([x0, d]) => { c.fillStyle = th.metalDark; c.fillRect(x0, py + 10, 50, 30); c.fillStyle = th.metal; const r = 20 + st.cl * 20; c.fillRect(d > 0 ? x0 + 50 : x0 - r, py + 20, r, 10); });
      c.strokeStyle = Q['Q0.2'] ? th.blue : th.line; c.lineWidth = 3; c.beginPath(); c.moveTo(ax + 30, 160); c.lineTo(px - 90, 160); c.stroke();
      D.text(c, Q['Q0.2'] ? (I['I0.5'] ? 'CLAMPED' : 'clamping…') : 'open', px + 45, py + 70, { size: 11, weight: 800, color: Q['Q0.2'] && I['I0.5'] ? th.green : th.muted });
      if (st.burst) D.text(c, LL.t('HOSE BURST'), px + 45, py - 30, { size: 12, weight: 800, color: th.red });
      D.lamp(c, th, 470, 50, 7, !!Q['Q0.3'], 'green', LL.t('pressure OK')); D.lamp(c, th, 550, 50, 7, !!Q['Q0.4'], 'red', 'fault');
      D.fault(c, th, st.fault);
    },
  };

  // ───────────────────────── hydraulic press with its power unit (HPU) ─────────────────────────
  const HP = { slow: 0.6, contact: 0.78, squash: 0.03 };
  P.hpress = {
    id: 'hpress', name: LL.t('Hydraulic press with power unit'), blurb: LL.t('A 4-column hydraulic press. A hydraulic power unit (oil tank, pump motor, unloading valve, relief valve, oil cooler, filter) feeds a double-acting cylinder through a 4/3 valve with a closed centre (Y1 down, Y2 up, both off = the ram stops and holds). Fast approach, slow pressing until a pressure switch, dwell, decompression, return.'),
    inputs: [
      { addr: 'I0.0', name: LL.t('Pump START'), kind: 'pb', color: 'green' },
      { addr: 'I0.1', name: LL.t('Pump STOP'), kind: 'pbnc', color: 'red' },
      { addr: 'I0.2', name: LL.t('Cycle START (left hand)'), kind: 'pb', color: 'green' },
      { addr: 'I0.3', name: LL.t('Right hand button'), kind: 'pb', color: 'green' },
      { addr: 'I0.4', name: LL.t('B1 ram at top'), kind: 'sensor', note: LL.t('1 = ram fully up') },
      { addr: 'I0.5', name: LL.t('B2 slow-down point'), kind: 'sensor', note: LL.t('1 = ram below the slow-down point (just above the part)') },
      { addr: 'I0.6', name: LL.t('Pressure switch 150 bar'), kind: 'sensor', note: LL.t('1 = cylinder pressure ≥ 150 bar (pressing force reached)') },
      { addr: 'I0.7', name: LL.t('Pump motor overload OK'), kind: 'sensor', note: LL.t('NC contact of the motor protection: 1 = OK, 0 = tripped') },
      { addr: 'I1.0', name: LL.t('Oil level OK'), kind: 'sensor', note: LL.t('float switch in the tank: 1 = enough oil') },
      { addr: 'I1.1', name: LL.t('Filter clogged'), kind: 'sensor', note: LL.t('differential pressure switch on the return filter: 1 = change the filter') },
      { addr: 'I1.2', name: 'RESET', kind: 'pb', color: 'blue' },
      { addr: 'AIW0', name: LL.t('Oil temperature'), kind: 'sensor', note: LL.t('PT100 in the tank, in 0.1 °C (452 = 45.2 °C)') },
      { addr: 'AIW2', name: LL.t('Cylinder pressure'), kind: 'sensor', note: LL.t('transducer 0–250 bar = 0–27648') },
    ],
    outputs: [
      { addr: 'Q0.0', name: LL.t('Pump motor'), color: 'green' },
      { addr: 'Q0.1', name: LL.t('Y0 unloading valve (1 = pressure on)'), color: 'amber' },
      { addr: 'Q0.2', name: LL.t('Y1 ram DOWN'), color: 'blue' },
      { addr: 'Q0.3', name: LL.t('Y2 ram UP'), color: 'blue' },
      { addr: 'Q0.4', name: LL.t('Y3 fast approach'), color: 'blue' },
      { addr: 'Q0.5', name: LL.t('Oil cooler fan'), color: 'green' },
      { addr: 'Q0.6', name: LL.t('Fault lamp'), color: 'red' },
      { addr: 'Q0.7', name: LL.t('Filter warning lamp'), color: 'amber' },
      { addr: 'Q1.0', name: LL.t('Pump ready lamp'), color: 'green' },
      { addr: 'Q1.1', name: LL.t('Batch complete lamp'), color: 'white' },
    ],
    actions: [
      { id: 'leak', label: LL.t('Oil leak: level low (again = refilled)'), toggle: true, run(st) { st.leak = !st.leak; } },
      { id: 'ovl', label: LL.t('Pump motor overload trips (again = reset by hand)'), toggle: true, run(st) { st.ovl = !st.ovl; } },
      { id: 'filter', label: LL.t('Return filter clogged'), toggle: true, run(st) { st.filter = !st.filter; } },
      { id: 'weak', label: LL.t('Worn pump: reaches only 120 bar'), toggle: true, run(st) { st.weak = !st.weak; } },
      { id: 'coolfail', label: LL.t('Oil cooler blocked (fan runs, no cooling)'), toggle: true, run(st) { st.coolfail = !st.coolfail; } },
    ],
    init() { return { weak: false, coolfail: false, pos: 0, posm: 0, p: 0, pc: 0, pcb: 0, T: 38, tC: 380, run: 0, leak: false, ovl: false, filter: false, dry: 0, hold: 0, touched: false, good: 0, bad: 0, relief: 0, t: 0, prevUp: 0, fault: null, last: '' }; },
    step(st, ctrl, Q, dt) {
      st.t += dt;
      const s = dt / 1000, dn = !!Q['Q0.2'], up = !!Q['Q0.3'];
      const motor = !!Q['Q0.0'] && !st.ovl;
      st.run = motor ? st.run + dt : 0;
      if (motor && Q['Q0.1'] && st.run > 0 && st.run < 800) st.fault = st.fault || LL.t('The pump motor tripped: it was started against full pressure (Y0 on). Start the pump unloaded and switch Y0 on after about 2 s.');
      const pump = motor && st.run >= 500, loaded = pump && !!Q['Q0.1'];
      st.dry = pump && st.leak ? st.dry + dt : 0;
      if (st.dry > 1000) st.fault = st.fault || LL.t('The pump ran with too little oil (it sucks air, cavitation): the pump is damaged. Stop it at once when the level switch drops.');
      if (dn && up) st.fault = st.fault || LL.t('Y1 and Y2 are on together: the 4/3 valve cannot be in two positions at once (the solenoids fight and burn).');
      let moving = false;
      if (loaded && dn && !up) {
        if (st.pos < HP.contact) {
          const v = Q['Q0.4'] ? 0.45 : 0.1;
          if (Q['Q0.4'] && st.pos + v * s >= HP.contact - 0.002) st.fault = st.fault || LL.t('The ram hit the part at fast speed: tool and part damaged. Switch to slow speed at the slow-down point B2.');
          st.pos = Math.min(HP.contact, st.pos + v * s); st.pc = Q['Q0.4'] ? 60 : 40; moving = true;
        } else {
          st.touched = true;
          st.pc = Math.min(st.weak ? 120 : 200, Math.max(st.pc, 40) + 250 * s);
          st.pos = HP.contact + HP.squash * Math.max(0, Math.min(1, (st.pc - 40) / 110));
          if (st.pc >= 150) st.hold += dt;
        }
      } else if (!dn) st.pc -= st.pc * Math.min(1, s * 12);             // decompression through the valve's small orifice
      if (up && !st.prevUp && st.pc > 60) st.fault = st.fault || `${LL.tf('Pressure shock: Y2 (up) opened while the cylinder was still at {0} bar. Centre the valve for about 0.3 s first (decompression), then go up.', Math.round(st.pc))}`;
      st.prevUp = up;
      if (loaded && up && !dn) {
        if (st.pos > 0) {
          if (st.touched && st.pos > HP.contact - 0.01) { const ok = st.hold >= 1000; if (ok) st.good++; else st.bad++; st.last = 'part ' + (st.good + st.bad) + (ok ? ' good' : ' ' + LL.t('bad: left the part before 1 s at full pressure') + ''); st.touched = false; st.hold = 0; }
          st.pos = Math.max(0, st.pos - 0.35 * s); moving = true;
        }
      }
      if (st.pos <= 0 && st.touched === false) st.hold = 0;
      // system pressure: unloaded ≈ 5 bar; moving ≈ load pressure; nothing moving with Y0 on → relief valve (200 bar) → heat
      const blocked = loaded && !moving && !(dn && st.pos >= HP.contact && st.pc < (st.weak ? 119 : 199));
      st.p = !pump ? st.p - st.p * Math.min(1, s * 8) : !Q['Q0.1'] ? 5 : blocked ? 200 : moving ? Math.max(st.pc, 40) : Math.max(st.pc, 40);
      if (blocked && !dn) st.relief += dt;           // oil over the relief valve while the press is NOT pressing (waste)
      // oil temperature (time-lapse): the pump warms the oil, oil through the relief valve heats it fast
      st.T += ((pump ? 0.5 : 0) + (blocked ? 2.5 : 0) - (st.T - 25) * (Q['Q0.5'] && !st.coolfail ? 0.065 : 0.005)) * s;
      st.tC = Math.round(st.T * 10); st.posm = Math.round(st.pos * 1000);
      if (st.T > 70) st.fault = st.fault || LL.t('The oil overheated (over 70 °C): seals and oil are damaged. Unload the pump (Y0 off) when nothing moves, never leave a valve on at an end stop, and run the cooler.');
      const o = devices(this, ctrl);
      o['I0.4'] = st.pos <= 0.003 ? 1 : 0;
      o['I0.5'] = st.pos >= HP.slow ? 1 : 0;
      o['I0.6'] = st.pc >= 150 ? 1 : 0;
      o['I0.7'] = st.ovl ? 0 : 1;
      o['I1.0'] = st.leak ? 0 : 1;
      o['I1.1'] = st.filter ? 1 : 0;
      o['AIW0'] = Math.round(st.T * 10);
      o['AIW2'] = Math.round(Math.max(0, st.pc) / 250 * 27648);
      return o;
    },
    draw(c, st, th, Q, I) {
      // press frame
      const fx = 360, top = 30, bed = 250, cx = fx + 90;
      c.fillStyle = th.metalDark; c.fillRect(fx, top, 180, 26); c.fillRect(fx, bed, 180, 22);
      c.fillStyle = th.metal; c.fillRect(fx + 10, top + 26, 10, bed - top - 26); c.fillRect(fx + 160, top + 26, 10, bed - top - 26);
      // cylinder + ram
      c.fillStyle = th.metalDark; D.rr(c, cx - 26, top - 6, 52, 70, 6); c.fill();
      const ry = top + 64 + st.pos * 120;
      c.fillStyle = th.metal; c.fillRect(cx - 7, top + 60, 14, ry - top - 60);
      c.fillStyle = Q['Q0.2'] && st.pos >= HP.contact ? th.red : th.metalDark; c.fillRect(cx - 48, ry, 96, 22);
      D.text(c, 'ram', cx, ry + 11, { size: 9, weight: 700, color: '#fff' });
      // part on the bed
      const ph = 40 - (st.pos > HP.contact ? (st.pos - HP.contact) / HP.squash * 12 : 0);
      c.fillStyle = th.amber; c.fillRect(cx - 30, bed - ph, 60, ph);
      // sensors B1, B2 (left of the frame)
      [[0, 'B1', I['I0.4']], [HP.slow, 'B2', I['I0.5']]].forEach(([f, n, on]) => { const yy = top + 64 + f * 120 + 11; c.fillStyle = on ? th.green : th.metal; c.beginPath(); c.arc(fx + 194, yy, 5, 0, 7); c.fill(); D.text(c, n, fx + 212, yy, { size: 9, mono: true, weight: 700, color: th.muted }); });
      // valve symbol: 4/3 closed centre
      const vx = 235, vy = 96, w = 32;
      const pos = Q['Q0.2'] && !Q['Q0.3'] ? 0 : Q['Q0.3'] && !Q['Q0.2'] ? 2 : 1;
      ['Y1↓', 'stop', 'Y2↑'].forEach((n, k) => { c.strokeStyle = th.ink; c.lineWidth = 1.5; c.fillStyle = k === pos ? th.blue : th.metal; c.globalAlpha = k === pos ? 0.55 : 0.2; c.fillRect(vx + k * w, vy, w, 28); c.globalAlpha = 1; c.strokeRect(vx + k * w, vy, w, 28); D.text(c, n, vx + k * w + w / 2, vy + 38, { size: 8, mono: true, color: th.muted }); });
      D.text(c, LL.t('4/3 valve'), vx - 8, vy + 14, { size: 9, weight: 700, align: 'right', color: th.ink });
      // pipes valve → cylinder (cap side red when under pressure)
      c.lineWidth = 4;
      c.strokeStyle = st.pc > 100 ? th.red : th.line; c.beginPath(); c.moveTo(vx + 40, vy); c.lineTo(vx + 40, top + 6); c.lineTo(cx - 26, top + 6); c.stroke();
      c.strokeStyle = th.line; c.beginPath(); c.moveTo(vx + 56, vy); c.lineTo(vx + 56, top + 50); c.lineTo(cx - 26, top + 50); c.stroke();
      // power unit: tank, motor + pump, pressure line to the valve
      const tx = 20, ty = 190;
      c.strokeStyle = st.p > 195 ? th.red : th.line; c.beginPath(); c.moveTo(tx + 46, ty - 26); c.lineTo(vx + 32, ty - 26); c.lineTo(vx + 32, vy + 28); c.stroke();
      c.fillStyle = th.metalDark; D.rr(c, tx, ty, 160, 76, 6); c.fill();
      c.fillStyle = st.T > 60 ? '#c4551f' : '#9a5c00'; c.globalAlpha = 0.85; c.fillRect(tx + 6, ty + (st.leak ? 56 : 26), 148, st.leak ? 14 : 44); c.globalAlpha = 1;
      D.text(c, `${LL.tf('oil {0} °C', st.T.toFixed(1))}`, tx + 80, ty + 13, { size: 10, mono: true, weight: 700, color: '#fff' });
      if (st.leak) D.text(c, LL.t('LEVEL LOW'), tx + 80, ty + 40, { size: 10, weight: 800, color: '#fff' });
      const motor = Q['Q0.0'] && !st.ovl;
      c.fillStyle = th.metalDark; c.beginPath(); c.arc(tx + 30, ty - 26, 15, 0, 7); c.fill();
      c.save(); c.translate(tx + 30, ty - 26); c.rotate(motor ? st.t / 50 : 0); c.fillStyle = motor ? th.green : th.metal; for (let k = 0; k < 3; k++) { c.rotate(2.09); c.fillRect(-2.5, 0, 5, 13); } c.restore();
      D.text(c, st.ovl ? 'MOTOR TRIPPED' : 'pump', tx + 30, ty - 50, { size: 9, mono: true, weight: 700, color: st.ovl ? th.red : th.ink });
      // Y0 unloading valve as a lamp on the pressure line
      D.lamp(c, th, tx + 120, ty - 64, 6, !!Q['Q0.1'], 'amber', 'Y0 ' + (Q['Q0.1'] ? 'loaded' : 'unloaded'));
      if (st.p > 195) D.text(c, LL.t('RELIEF VALVE OPEN: the oil heats up'), tx + 80, ty + 90, { size: 9, mono: true, weight: 700, color: th.red });
      // cooler fan
      c.save(); c.translate(tx + 190, ty + 30); c.rotate(Q['Q0.5'] ? st.t / 60 : 0); c.fillStyle = Q['Q0.5'] ? th.blue : th.metal; for (let k = 0; k < 4; k++) { c.rotate(Math.PI / 2); c.fillRect(-2, 0, 4, 12); } c.restore();
      D.text(c, 'cooler', tx + 190, ty + 54, { size: 8, mono: true, color: th.muted });
      // pressures and lamps
      D.text(c, `${LL.tf('system {0} bar', Math.round(st.p))}`, 20, 22, { size: 11, mono: true, weight: 700, align: 'left', color: st.p > 195 ? th.red : th.ink });
      D.text(c, `${LL.tf('cylinder {0} bar', Math.round(Math.max(0, st.pc)))}`, 20, 40, { size: 11, mono: true, weight: 700, align: 'left', color: I['I0.6'] ? th.red : th.ink });
      D.text(c, `${LL.t('pressure switch 150 bar:')} ${I['I0.6'] ? 1 : 0}`, 20, 57, { size: 9, mono: true, align: 'left', color: th.muted });
      D.lamp(c, th, 32, 90, 6, !!Q['Q0.6'], 'red', 'fault'); D.lamp(c, th, 82, 90, 6, !!Q['Q0.7'], 'amber', 'filter'); D.lamp(c, th, 132, 90, 6, !!Q['Q1.0'], 'green', 'ready'); if (Q['Q1.1']) D.text(c, LL.t('BATCH COMPLETE'), 90, 128, { size: 10, weight: 800, color: th.blue });
      D.text(c, `${LL.tf('parts good {0}  bad', st.good)} ${st.bad}`, fx + 90, 290, { size: 11, mono: true, weight: 700, color: th.ink });
      D.fault(c, th, st.fault);
    },
  };

  // ───────────────────────── safety light curtain with muting (palletizer exit) ─────────────────────────
  const LC = { a: 0.48, b: 0.54, curtain: 0.6, len: 0.12 };
  P.curtain = {
    id: 'curtain', name: LL.t('Light curtain with muting (palletizer exit)'), blurb: LL.t('A palletizer cell. Full pallets leave on a conveyor through an opening protected by a safety light curtain (two OSSD outputs, like a SICK deTec4, Keyence GL-R, Omron F3SG or Schneider XUSL). Two muting sensors in front of the curtain recognise a pallet, so the pallet may pass; a person must stop the cell at once.'),
    inputs: [
      { addr: 'I0.0', name: LL.t('Curtain OSSD1'), kind: 'sensor', note: LL.t('Safety output 1 of the light curtain: 1 = protective field clear') },
      { addr: 'I0.1', name: LL.t('Curtain OSSD2'), kind: 'sensor', note: LL.t('Safety output 2 (both switch together)') },
      { addr: 'I0.2', name: LL.t('Muting sensor A'), kind: 'sensor', note: LL.t('first muting sensor, 1 = something there') },
      { addr: 'I0.3', name: LL.t('Muting sensor B'), kind: 'sensor', note: LL.t('second muting sensor, a bit further') },
      { addr: 'I0.4', name: 'RESET', kind: 'pb', color: 'blue' },
      { addr: 'I0.5', name: 'START', kind: 'pb', color: 'green' },
      { addr: 'I0.6', name: 'STOP', kind: 'pbnc', color: 'red' },
    ],
    outputs: [
      { addr: 'Q0.0', name: LL.t('Palletizer (safe output)'), color: 'green' },
      { addr: 'Q0.1', name: LL.t('Exit conveyor (safe output)'), color: 'green' },
      { addr: 'Q0.2', name: LL.t('Muting lamp'), color: 'white' },
      { addr: 'Q0.3', name: LL.t('Reset lamp'), color: 'blue' },
      { addr: 'Q0.4', name: LL.t('Running lamp'), color: 'green' },
    ],
    actions: [
      { id: 'person', label: LL.t('A person walks into the opening'), toggle: true, run(st) { st.person = !st.person; } },
      { id: 'stuckA', label: LL.t('Muting sensor A stuck on (dirty)'), toggle: true, run(st) { st.stuckA = !st.stuckA; } },
      { id: 'short1', label: LL.t('OSSD1 wire shorted to +24 V'), toggle: true, run(st) { st.short1 = !st.short1; } },
    ],
    init() { return { pallets: [], make: 2000, out: 0, t: 0, arm: 0, person: false, stuckA: false, danger: 0, fault: null }; },
    step(st, ctrl, Q, dt) {
      st.t += dt;
      const s = dt / 1000;
      if (Q['Q0.0']) { st.arm += s * 3; if (!st.pallets.some((p) => p.x < 0.35)) { st.make -= dt; if (st.make <= 0) { st.pallets.push({ x: 0.2 }); st.make = 4000; } } }
      if (Q['Q0.1']) st.pallets.forEach((p) => (p.x += 0.15 * s));
      st.pallets = st.pallets.filter((p) => { if (p.x - LC.len > 1.05) { st.out++; return false; } return true; });
      const covers = (pos) => st.pallets.some((p) => p.x - LC.len <= pos && pos <= p.x);
      const broken = covers(LC.curtain) || st.person;
      st.danger = st.person && (Q['Q0.0'] || Q['Q0.1']) ? st.danger + dt : 0;
      if (st.danger > 100) st.fault = st.fault || LL.t('DANGER: the palletizer kept running while a person was in the light curtain.');
      const o = devices(this, ctrl);
      o['I0.0'] = broken && !st.short1 ? 0 : 1; o['I0.1'] = broken ? 0 : 1;
      o['I0.2'] = st.stuckA || covers(LC.a) ? 1 : 0;
      o['I0.3'] = st.person || covers(LC.b) ? 1 : 0;
      return o;
    },
    draw(c, st, th, Q, I) {
      const X = (f) => 30 + f * 560, y = 220;
      // cell fence and palletizer
      c.strokeStyle = th.ink; c.lineWidth = 2; c.setLineDash([6, 4]); c.strokeRect(20, 40, X(LC.curtain) - 20, 230); c.setLineDash([]);
      D.text(c, LL.t('palletizer cell'), 120, 30, { size: 10, weight: 700, color: th.muted });
      c.save(); c.translate(110, 150); c.rotate(Math.sin(st.arm) * 0.8); c.fillStyle = Q['Q0.0'] ? th.amber : th.metal; c.fillRect(-6, -60, 12, 60); c.restore();
      c.fillStyle = th.metalDark; c.beginPath(); c.arc(110, 150, 16, 0, 7); c.fill();
      // conveyor
      c.fillStyle = th.metalDark; D.rr(c, X(0.15), y, X(1.02) - X(0.15), 14, 7); c.fill();
      st.pallets.forEach((p) => { c.fillStyle = th.box; c.strokeStyle = th.boxEdge; c.lineWidth = 1; c.fillRect(X(p.x - LC.len), y - 30, X(p.x) - X(p.x - LC.len), 30); c.strokeRect(X(p.x - LC.len), y - 30, X(p.x) - X(p.x - LC.len), 30); });
      // muting sensors (beams across the conveyor)
      [[LC.a, 'A', I['I0.2']], [LC.b, 'B', I['I0.3']]].forEach(([f, n, on]) => { c.strokeStyle = on ? th.amber : th.line; c.lineWidth = 2; c.setLineDash([2, 3]); c.beginPath(); c.moveTo(X(f), y - 50); c.lineTo(X(f), y); c.stroke(); c.setLineDash([]); D.text(c, n, X(f), y - 58, { size: 10, weight: 700, color: th.ink }); });
      // light curtain: two posts and beams
      const clear = I['I0.0'] && I['I0.1'];
      c.fillStyle = th.ink; c.fillRect(X(LC.curtain) - 4, 64, 8, 166);
      for (let k = 0; k < 14; k++) { const yy = 70 + k * 11; c.strokeStyle = Q['Q0.2'] ? 'rgba(250,204,21,.5)' : clear ? 'rgba(34,197,94,.45)' : 'rgba(226,59,59,.7)'; c.lineWidth = 1; c.beginPath(); c.moveTo(X(LC.curtain) - 4, yy); c.lineTo(X(LC.curtain) + 4, yy); c.stroke(); }
      D.text(c, LL.t('LIGHT CURTAIN'), X(LC.curtain), 46, { size: 10, weight: 800, color: th.ink });
      D.text(c, 'OSSD1 ' + (I['I0.0'] ? 1 : 0) + '  OSSD2 ' + (I['I0.1'] ? 1 : 0), X(LC.curtain), 262, { size: 9, mono: true, color: clear ? th.muted : th.red });
      // muting lamp on top
      D.lamp(c, th, X(LC.curtain) + 30, 66, 7, !!Q['Q0.2'], 'white', '', 'muting');
      // person
      if (st.person) { const px = X(LC.curtain) + 6; c.fillStyle = th.red; c.beginPath(); c.arc(px, 120, 10, 0, 7); c.fill(); c.fillRect(px - 7, 132, 14, 40); c.fillRect(px - 7, 172, 5, 34); c.fillRect(px + 2, 172, 5, 34); }
      if (st.stuckA) D.text(c, LL.t('sensor A dirty: always on'), X(LC.a), y + 34, { size: 9, mono: true, color: th.red });
      D.text(c, `${LL.t('pallets out:')} ${st.out}`, 520, 290, { size: 11, mono: true, weight: 700, color: th.ink });
      D.lamp(c, th, 470, 120, 7, !!Q['Q0.3'], 'blue', 'reset'); D.lamp(c, th, 530, 120, 7, !!Q['Q0.4'], 'green', 'running');
      D.fault(c, th, st.fault);
    },
  };

  // ───────────────────────── box sorter ─────────────────────────
  const SORT_PATTERN = [1, 0, 0, 1, 1, 0, 1, 0, 0, 1];
  P.sorter = {
    id: 'sorter', name: LL.t('Box sorter'), blurb: LL.t('Boxes are measured at the check station (a low and a high photo-eye). Tall boxes must be pushed off at the pusher; short ones ride to the end.'),
    inputs: [
      { addr: 'I0.0', name: 'START', kind: 'pb', color: 'green' },
      { addr: 'I0.1', name: 'STOP', kind: 'pbnc', color: 'red' },
      { addr: 'I0.2', name: LL.t('Box at check'), kind: 'sensor', note: LL.t('Low photo-eye: any box') },
      { addr: 'I0.3', name: LL.t('Tall box'), kind: 'sensor', note: LL.t('High photo-eye at the same spot: tall boxes only') },
      { addr: 'I0.4', name: LL.t('Box at pusher'), kind: 'sensor' },
      { addr: 'I0.5', name: LL.t('Pusher out'), kind: 'sensor' },
      { addr: 'I0.6', name: LL.t('Pusher home'), kind: 'sensor' },
    ],
    outputs: [
      { addr: 'Q0.0', name: LL.t('Conveyor'), color: 'green' },
      { addr: 'Q0.1', name: LL.t('Pusher'), color: 'amber' },
    ],
    actions: [],
    init() { return { b: [], n: 0, p: 0, off: 0, tallBin: 0, shortBin: 0, wrong: 0, t: 0, fault: null }; },
    step(st, ctrl, Q, dt) {
      st.t += dt;
      const s = dt / 1000;
      st.p = clamp(st.p + (Q['Q0.1'] ? 2 : -2) * s, 0, 1);
      if (st.p > 0.6) st.b = st.b.filter((b) => { if (Math.abs(b.x - 0.7) < 0.04) { if (b.tall) st.tallBin++; else st.wrong++; return false; } return true; });
      if (Q['Q0.0']) {
        if (st.p > 0.3 && st.b.some((b) => Math.abs(b.x - 0.7) < 0.07)) st.fault = st.fault || LL.t('A box jammed against the extended pusher.');
        const v = 0.2 * s;
        st.off += v;
        st.b.forEach((b) => (b.x += v));
        st.b = st.b.filter((b) => { if (b.x > 1.03) { if (b.tall) st.wrong++; else st.shortBin++; return false; } return true; });
        if (!st.b.length || Math.min(...st.b.map((b) => b.x)) >= 0.45) st.b.push({ x: 0, tall: SORT_PATTERN[st.n++ % SORT_PATTERN.length] });
      }
      const o = devices(this, ctrl);
      const chk = st.b.find((b) => Math.abs(b.x - 0.3) < 0.035);
      o['I0.2'] = chk ? 1 : 0;
      o['I0.3'] = chk && chk.tall ? 1 : 0;
      o['I0.4'] = st.b.some((b) => Math.abs(b.x - 0.7) < 0.012) ? 1 : 0;
      o['I0.5'] = st.p > 0.97 ? 1 : 0;
      o['I0.6'] = st.p < 0.03 ? 1 : 0;
      return o;
    },
    draw(c, st, th, Q, I) {
      const x0 = 40, L = 520, y = 220;
      c.fillStyle = th.metalDark; D.rr(c, x0 - 14, y, L + 28, 20, 10); c.fill();
      c.strokeStyle = th.pipe; c.lineWidth = 2;
      for (let i = 0; i < 30; i++) { const xx = x0 + (((i / 30) + st.off) % 1) * L; c.beginPath(); c.moveTo(xx, y + 3); c.lineTo(xx - 5, y + 17); c.stroke(); }
      st.b.forEach((b) => {
        const bx = x0 + b.x * L, bw = 0.07 * L, bh = b.tall ? 70 : 34;
        c.fillStyle = th.box; D.rr(c, bx - bw / 2, y - bh, bw, bh, 3); c.fill(); c.strokeStyle = th.boxEdge; c.lineWidth = 1.5; c.stroke();
      });
      const cx = x0 + 0.3 * L;
      c.strokeStyle = 'rgba(239,68,68,.45)'; c.setLineDash([4, 4]); c.lineWidth = 2;
      c.beginPath(); c.moveTo(cx, y - 20); c.lineTo(cx, y - 6); c.moveTo(cx, y - 62); c.lineTo(cx, y - 48); c.stroke(); c.setLineDash([]);
      D.sensorDot(c, th, cx - 18, y - 14, !!I['I0.2'], LL.t('I0.2 low'), 'left');
      D.sensorDot(c, th, cx - 18, y - 56, !!I['I0.3'], LL.t('I0.3 tall'), 'left');
      const px = x0 + 0.7 * L;
      D.sensorDot(c, th, px - 18, y - 90, !!I['I0.4'], 'I0.4', 'left');
      // pusher from the back (top of drawing) pushing down off the belt
      c.fillStyle = th.metal; D.rr(c, px - 26, 40, 52, 40, 6); c.fill();
      c.fillStyle = Q['Q0.1'] ? th.amber : th.metalDark; c.fillRect(px - 5, 80, 10, 20 + st.p * 70);
      c.fillStyle = th.metalDark; D.rr(c, px - 22, 96 + st.p * 70, 44, 10, 3); c.fill();
      D.text(c, LL.t('Pusher Q0.1'), px + 34, 52, { size: 10, mono: true, color: th.muted, align: 'left' });
      D.sensorDot(c, th, px + 40, 70, !!I['I0.6'], LL.t('home I0.6'));
      D.sensorDot(c, th, px + 40, 92, !!I['I0.5'], LL.t('out I0.5'));
      D.text(c, `${LL.tf('tall bin {0}   short {1}   wrong', st.tallBin, st.shortBin)} ${st.wrong}`, x0, 300, { size: 12, mono: true, weight: 600, color: st.wrong ? th.red : th.ink, align: 'left' });
      D.fault(c, th, st.fault);
    },
  };

  // ───────────────────────── car wash ─────────────────────────
  P.carwash = {
    id: 'carwash', name: LL.t('Automatic car wash'), blurb: LL.t('A wash bay with a travelling gantry (soap, brushes, rinse) and a dryer. Each car that leaves is inspected: soap, brushes and rinse must cover the whole car, then at least 3 s of drying.'),
    inputs: [
      { addr: 'I0.0', name: LL.t('START (coin)'), kind: 'pb', color: 'green' },
      { addr: 'I0.1', name: 'STOP', kind: 'pbnc', color: 'red' },
      { addr: 'I0.2', name: LL.t('Car in position'), kind: 'sensor' },
      { addr: 'I0.3', name: LL.t('Gantry home'), kind: 'sensor', note: LL.t('Front end of travel') },
      { addr: 'I0.4', name: LL.t('Gantry at end'), kind: 'sensor', note: LL.t('Back end of travel') },
    ],
    outputs: [
      { addr: 'Q0.0', name: LL.t('Gantry forward'), color: 'green' },
      { addr: 'Q0.1', name: LL.t('Gantry back'), color: 'blue' },
      { addr: 'Q0.2', name: LL.t('Soap spray'), color: 'white' },
      { addr: 'Q0.3', name: LL.t('Brushes'), color: 'blue' },
      { addr: 'Q0.4', name: LL.t('Rinse'), color: 'blue' },
      { addr: 'Q0.5', name: LL.t('Dryer'), color: 'amber' },
      { addr: 'Q0.6', name: LL.t('Green light'), color: 'green' },
      { addr: 'Q0.7', name: LL.t('Red light'), color: 'red' },
    ],
    actions: [
      { id: 'in', label: LL.t('Car drives in'), run(st) { if (st.car === 'none') { st.car = 'entering'; st.ct = 0; } } },
      { id: 'out', label: LL.t('Car drives out'), run(st) { if (st.car === 'in') { st.car = 'leaving'; st.ct = 0; st.checkOut = true; } } },
    ],
    init() { return { g: 0, car: 'none', ct: 0, soap: {}, brush: {}, rinse: {}, dry: 0, clean: 0, dirty: 0, last: '', stall: 0, ang: 0, t: 0, fault: null }; },
    step(st, ctrl, Q, dt) {
      st.t += dt;
      const s = dt / 1000, f = Q['Q0.0'], b = Q['Q0.1'];
      const busy = f || b || Q['Q0.2'] || Q['Q0.3'] || Q['Q0.4'] || Q['Q0.5'];
      if (f && b) st.fault = st.fault || LL.t('Gantry driven forward and back at the same time.');
      if (st.checkOut) {
        st.checkOut = false;
        if (busy || st.g > 0.03) st.fault = st.fault || LL.t('The car drove out while the wash was still running!');
        const cov = (o) => Object.keys(o).length / 20;
        const why = [];
        if (cov(st.soap) < 0.9) why.push(`${LL.tf('soap {0}%', Math.round(cov(st.soap) * 100))}`);
        if (cov(st.brush) < 0.9) why.push(`${LL.tf('brushes {0}%', Math.round(cov(st.brush) * 100))}`);
        if (cov(st.rinse) < 0.9) why.push(`${LL.tf('rinse {0}%', Math.round(cov(st.rinse) * 100))}`);
        if (st.dry < 3000) why.push(`${LL.tf('dried {0} s', (st.dry / 1000).toFixed(1))}`);
        if (why.length) { st.dirty++; st.last = `${LL.t('Dirty car:')} ${why.join(', ')}`; } else { st.clean++; st.last = LL.t('Clean car'); }
        st.soap = {}; st.brush = {}; st.rinse = {}; st.dry = 0;
      }
      if (st.car === 'entering' || st.car === 'leaving') { st.ct += dt; if (st.ct >= 1500) st.car = st.car === 'entering' ? 'in' : 'none'; }
      const carIn = st.car === 'in';
      if ((Q['Q0.2'] || Q['Q0.4']) && !carIn) st.fault = st.fault || LL.t('Sprayed water into a bay with no car in position.');
      if (!st.fault) st.g = clamp(st.g + ((f ? 1 : 0) - (b ? 1 : 0)) * 0.25 * s, 0, 1);
      if ((f && st.g >= 1) || (b && st.g <= 0)) st.stall += dt; else st.stall = 0;
      if (st.stall > 1000) st.fault = st.fault || LL.t('Gantry motor stalled at the end of travel. Stop it with the limit switch.');
      const seg = Math.min(19, Math.floor(st.g * 20));
      if (carIn && (f || b)) { if (Q['Q0.2']) st.soap[seg] = 1; if (Q['Q0.3']) st.brush[seg] = 1; if (Q['Q0.4']) st.rinse[seg] = 1; }
      if (carIn && Q['Q0.5']) st.dry += dt;
      if (Q['Q0.3']) st.ang += dt * 0.02;
      const o = devices(this, ctrl);
      o['I0.2'] = carIn ? 1 : 0; o['I0.3'] = st.g <= 0.01 ? 1 : 0; o['I0.4'] = st.g >= 0.99 ? 1 : 0;
      return o;
    },
    draw(c, st, th, Q, I) {
      const bx = 120, bw = 400, gy = 270;
      c.fillStyle = th.ground; c.fillRect(0, gy, 640, 10);
      c.fillStyle = th.wall; c.fillRect(bx - 10, 40, 10, gy - 40); c.fillRect(bx + bw, 40, 10, gy - 40); c.fillRect(bx - 10, 30, bw + 20, 12);
      // car
      let cx = null;
      if (st.car === 'in') cx = bx + bw / 2;
      else if (st.car === 'entering') cx = -80 + (bx + bw / 2 + 80) * (st.ct / 1500);
      else if (st.car === 'leaving') cx = bx + bw / 2 + (st.ct / 1500) * 420;
      if (cx != null) {
        c.fillStyle = th.carBody; D.rr(c, cx - 110, gy - 56, 220, 40, 12); c.fill(); D.rr(c, cx - 60, gy - 86, 120, 34, 12); c.fill();
        c.fillStyle = th.carGlass; D.rr(c, cx - 50, gy - 80, 44, 24, 5); c.fill(); D.rr(c, cx + 4, gy - 80, 44, 24, 5); c.fill();
        c.fillStyle = th.knob; c.beginPath(); c.arc(cx - 66, gy - 14, 14, 0, 7); c.arc(cx + 66, gy - 14, 14, 0, 7); c.fill();
      }
      // gantry
      const gx = bx + 20 + st.g * (bw - 40);
      c.fillStyle = th.metal; c.fillRect(gx - 16, 42, 32, 12); c.fillRect(gx - 16, 42, 8, gy - 42); c.fillRect(gx + 8, 42, 8, gy - 42);
      if (Q['Q0.3']) { c.strokeStyle = th.blue; c.lineWidth = 3; for (let i = 0; i < 6; i++) { const y = 70 + i * 32; c.beginPath(); c.moveTo(gx - 8, y + Math.sin(st.ang + i) * 6); c.lineTo(gx + 8, y - Math.sin(st.ang + i) * 6); c.stroke(); } }
      if (Q['Q0.2'] || Q['Q0.4']) { c.fillStyle = Q['Q0.2'] ? 'rgba(255,255,255,.75)' : th.water; for (let i = 0; i < 18; i++) { const yy = 60 + ((i * 37 + st.t * 0.2) % (gy - 70)); c.beginPath(); c.arc(gx + ((i % 3) - 1) * 10, yy, 2.5, 0, 7); c.fill(); } }
      if (Q['Q0.5']) { c.fillStyle = th.amber; D.rr(c, bx + bw / 2 - 30, 46, 60, 14, 4); c.fill(); D.text(c, '≋ DRYER ≋', bx + bw / 2, 72, { size: 10, mono: true, weight: 700, color: th.amber }); }
      D.sensorDot(c, th, bx + 20, gy + 26, !!I['I0.3'], LL.t('home I0.3'));
      D.sensorDot(c, th, bx + bw - 90, gy + 26, !!I['I0.4'], LL.t('end I0.4'));
      D.sensorDot(c, th, bx + bw / 2 - 40, gy + 26, !!I['I0.2'], LL.t('car I0.2'));
      D.lamp(c, th, 40, 70, 12, !!Q['Q0.6'], 'green', 'GO', 'Q0.6');
      D.lamp(c, th, 40, 140, 12, !!Q['Q0.7'], 'red', 'WAIT', 'Q0.7');
      D.text(c, `${LL.tf('clean {0}  dirty', st.clean)} ${st.dirty}`, 630, 20, { size: 12, mono: true, weight: 700, color: st.dirty ? th.red : th.ink, align: 'right' });
      if (st.last) D.text(c, st.last.length > 40 ? st.last.slice(0, 39) + '…' : st.last, 630, 300, { size: 10, color: st.last.startsWith('Clean') ? th.on : th.red, align: 'right' });
      D.fault(c, th, st.fault);
    },
  };

  // ───────────────────────── pump station ─────────────────────────
  P.pumps = {
    id: 'pumps', name: LL.t('Two-pump station'), blurb: LL.t('A wastewater sump with two identical pumps. One pump normally does the work (duty), the other is standby. Level switches at 20 %, 70 % and 85 %.'),
    inputs: [
      { addr: 'I0.0', name: 'AUTO', kind: 'sw' },
      { addr: 'I0.1', name: LL.t('Level > 20%'), kind: 'sensor', note: LL.t('Low switch: pumps may run while this is 1') },
      { addr: 'I0.2', name: LL.t('Level > 70%'), kind: 'sensor', note: LL.t('High switch: start the duty pump') },
      { addr: 'I0.3', name: LL.t('Level > 85%'), kind: 'sensor', note: LL.t('High-high switch: alarm, start standby') },
      { addr: 'I0.4', name: LL.t('Pump 1 OK'), kind: 'sensor', note: LL.t('0 when pump 1 has tripped') },
      { addr: 'I0.5', name: LL.t('Pump 2 OK'), kind: 'sensor', note: LL.t('0 when pump 2 has tripped') },
    ],
    outputs: [
      { addr: 'Q0.0', name: LL.t('Pump 1'), color: 'green' },
      { addr: 'Q0.1', name: LL.t('Pump 2'), color: 'green' },
      { addr: 'Q0.2', name: LL.t('High-level alarm'), color: 'red' },
    ],
    actions: [
      { id: 'storm', label: LL.t('Storm inflow'), toggle: true, run(st) { st.storm = !st.storm; } },
      { id: 'trip1', label: LL.t('Trip pump 1'), toggle: true, run(st) { st.trip1 = !st.trip1; } },
      { id: 'trip2', label: LL.t('Trip pump 2'), toggle: true, run(st) { st.trip2 = !st.trip2; } },
    ],
    init() { return { level: 0.5, storm: false, trip1: false, trip2: false, p1Starts: 0, p2Starts: 0, r1: 0, r2: 0, both: 0, a1: 0, a2: 0, t: 0, fault: null }; },
    step(st, ctrl, Q, dt) {
      st.t += dt;
      const s = dt / 1000;
      const r1 = Q['Q0.0'] && !st.trip1 ? 1 : 0, r2 = Q['Q0.1'] && !st.trip2 ? 1 : 0;
      if (r1 && !st.r1) st.p1Starts++;
      if (r2 && !st.r2) st.p2Starts++;
      st.r1 = r1; st.r2 = r2;
      if (r1 && r2) st.both = 1;
      st.level += ((st.storm ? 0.16 : 0.06) - 0.1 * (r1 + r2)) * s;
      if (st.level >= 1) { st.level = 1; st.fault = st.fault || LL.t('The sump overflowed: sewage in the street!'); }
      if ((r1 || r2) && st.level < 0.05) st.fault = st.fault || LL.t('A pump ran dry and was damaged.');
      st.level = clamp(st.level, 0, 1);
      if (r1) st.a1 += dt * 0.02; if (r2) st.a2 += dt * 0.02;
      const o = devices(this, ctrl);
      o['I0.1'] = st.level > 0.2 ? 1 : 0; o['I0.2'] = st.level > 0.7 ? 1 : 0; o['I0.3'] = st.level > 0.85 ? 1 : 0;
      o['I0.4'] = st.trip1 ? 0 : 1; o['I0.5'] = st.trip2 ? 0 : 1;
      return o;
    },
    draw(c, st, th, Q, I) {
      const tx = 200, ty = 40, tw = 240, tb = 290, H = tb - ty;
      c.fillStyle = th.water; c.globalAlpha = 0.75; c.fillRect(tx, tb - st.level * H, tw, st.level * H); c.globalAlpha = 1;
      c.strokeStyle = th.ink; c.lineWidth = 3; c.beginPath(); c.moveTo(tx, ty); c.lineTo(tx, tb); c.lineTo(tx + tw, tb); c.lineTo(tx + tw, ty); c.stroke();
      [[0.85, 'I0.3', '85%'], [0.7, 'I0.2', '70%'], [0.2, 'I0.1', '20%']].forEach(([lv, a, l]) => D.sensorDot(c, th, tx - 20, tb - lv * H, !!I[a], a + ' ' + l, 'left'));
      D.pipe(c, th, [[20, 60], [tx + 20, 60], [tx + 20, ty + 6]], true, st.t * (st.storm ? 2.5 : 1));
      D.text(c, st.storm ? LL.t('STORM inflow') : 'inflow', 20, 46, { size: 10, mono: true, weight: 700, color: st.storm ? th.red : th.muted, align: 'left' });
      [[1, tx + 70], [2, tx + 170]].forEach(([n, x]) => {
        const run = n === 1 ? st.r1 : st.r2, trip = n === 1 ? st.trip1 : st.trip2;
        c.fillStyle = trip ? th.red : run ? th.on : th.metal; c.beginPath(); c.arc(x, tb - 24, 18, 0, 7); c.fill();
        c.save(); c.translate(x, tb - 24); c.rotate(n === 1 ? st.a1 : st.a2); c.fillStyle = th.metalDark; c.fillRect(-2, -14, 4, 28); c.fillRect(-14, -2, 28, 4); c.restore();
        D.pipe(c, th, [[x, tb - 42], [x, 20], [620, 20]], !!run, st.t);
        D.text(c, 'P' + n + (trip ? ' TRIPPED' : ''), x, tb + 16, { size: 11, weight: 700, color: trip ? th.red : th.ink });
        D.text(c, 'starts ' + (n === 1 ? st.p1Starts : st.p2Starts), x, tb + 32, { size: 10, mono: true, color: th.muted });
      });
      D.lamp(c, th, 560, 120, 12, !!Q['Q0.2'] && st.t % 600 < 400, 'red', LL.t('Alarm'), 'Q0.2');
      D.text(c, Math.round(st.level * 100) + ' %', tx + tw / 2, ty + 20, { size: 16, mono: true, weight: 700, color: th.ink });
      D.fault(c, th, st.fault);
    },
  };

  // ───────────────────────── analog tank ─────────────────────────
  P.atank = {
    id: 'atank', name: LL.t('Analog level tank'), blurb: LL.t('A level transmitter sends 4–20 mA (read as AIW0 = 6400…32000). A control valve opens 0–100 % from AQW0 = 0…32000. Water is drawn off continuously.'),
    hmi: ['MW10'],
    inputs: [
      { addr: 'I0.0', name: 'AUTO', kind: 'sw' },
      { addr: 'AIW0', name: LL.t('Level transmitter'), kind: 'sensor', note: LL.t('4–20 mA: 0 % = 6400, 100 % = 32000') },
    ],
    outputs: [
      { addr: 'Q0.0', name: LL.t('High alarm'), color: 'red' },
      { addr: 'Q0.1', name: LL.t('Low alarm'), color: 'amber' },
      { addr: 'AQW0', name: LL.t('Inlet valve'), color: 'blue' },
    ],
    actions: [
      { id: 'bypass', label: LL.t('Manual bypass fill'), toggle: true, run(st) { st.bypass = !st.bypass; } },
      { id: 'demand', label: LL.t('High demand'), toggle: true, run(st) { st.hi = !st.hi; } },
    ],
    init() { return { level: 0.205, valve: 0, bypass: false, hi: false, hist: [], ht: 0, lvlPct: 21, t: 0, fault: null }; },
    step(st, ctrl, Q, dt) {
      st.t += dt;
      const s = dt / 1000;
      const cmd = clamp((Q['AQW0'] || 0) / 32000, 0, 1);
      st.valve += (cmd - st.valve) * Math.min(1, s * 3);
      const inflow = 0.12 * st.valve + (st.bypass ? 0.1 : 0);
      st.level += (inflow - (st.level > 0 ? (st.hi ? 0.08 : 0.05) : 0)) * s;
      if (st.level >= 1) { st.level = 1; if (inflow > 0.01) st.fault = st.fault || LL.t('Tank overflowed.'); }
      st.level = clamp(st.level, 0, 1);
      st.lvlPct = Math.round(st.level * 100);
      st.ht += dt; if (st.ht >= 200) { st.ht = 0; st.hist.push(st.level); if (st.hist.length > 120) st.hist.shift(); }
      // litres check for the 32-bit maths task: MW10 must equal (AIW0 − 6400) × 5000 / 25600 of the value the PLC read
      if (st.lastAIW != null && st.t > 100) { const want = Math.trunc((st.lastAIW - 6400) * 5000 / 25600); st.litErrMax = Math.max(st.litErrMax || 0, Math.abs((Q['MW10'] | 0) - want)); }
      const o = devices(this, ctrl);
      o['AIW0'] = Math.round(6400 + st.level * 25600);
      st.lastAIW = o['AIW0'];
      return o;
    },
    draw(c, st, th, Q, I) {
      const tx = 60, ty = 50, tw = 130, tb = 290, H = tb - ty;
      c.fillStyle = th.water; c.globalAlpha = 0.8; c.fillRect(tx, tb - st.level * H, tw, st.level * H); c.globalAlpha = 1;
      c.strokeStyle = th.ink; c.lineWidth = 3; c.beginPath(); c.moveTo(tx, ty); c.lineTo(tx, tb); c.lineTo(tx + tw, tb); c.lineTo(tx + tw, ty); c.stroke();
      D.pipe(c, th, [[tx + 30, ty - 30], [tx + 30, ty + 4]], st.valve > 0.02, st.t);
      c.fillStyle = th.blue; D.rr(c, tx + 14, ty - 44, 32, 16, 3); c.fill();
      D.text(c, `${LL.tf('valve {0}%', Math.round(st.valve * 100))}`, tx + 54, ty - 36, { size: 11, mono: true, weight: 700, color: th.ink, align: 'left' });
      D.text(c, 'AQW0 = ' + (Q['AQW0'] || 0), tx + 54, ty - 20, { size: 10, mono: true, color: th.muted, align: 'left' });
      // transmitter
      const ma = 4 + 16 * st.level;
      c.fillStyle = th.panel2; D.rr(c, tx + tw + 12, 120, 86, 56, 6); c.fill(); c.strokeStyle = th.line; c.lineWidth = 1; c.stroke();
      D.text(c, 'LT 101', tx + tw + 55, 134, { size: 10, weight: 700, color: th.muted });
      D.text(c, ma.toFixed(2) + ' mA', tx + tw + 55, 152, { size: 13, mono: true, weight: 700, color: th.ink });
      D.text(c, 'AIW0 ' + (I['AIW0'] || 0), tx + tw + 55, 168, { size: 10, mono: true, color: th.muted });
      D.text(c, st.lvlPct + ' %', tx + tw / 2, tb - st.level * H - 12, { size: 13, mono: true, weight: 700, color: th.ink });
      // trend
      const gx = 320, gy = 50, gw = 290, gh = 200;
      c.fillStyle = th.panel; D.rr(c, gx, gy, gw, gh, 8); c.fill(); c.strokeStyle = th.line; c.stroke();
      [0, 25, 50, 75, 100].forEach((v) => { const y = gy + gh - (v / 100) * gh; c.strokeStyle = th.line; c.globalAlpha = 0.5; c.beginPath(); c.moveTo(gx, y); c.lineTo(gx + gw, y); c.stroke(); c.globalAlpha = 1; D.text(c, v + '', gx - 6, y, { size: 9, mono: true, color: th.muted, align: 'right' }); });
      c.setLineDash([6, 5]); c.strokeStyle = th.amber; c.lineWidth = 1.5; c.beginPath(); c.moveTo(gx, gy + gh / 2); c.lineTo(gx + gw, gy + gh / 2); c.stroke(); c.setLineDash([]);
      D.text(c, LL.t('setpoint 50 %'), gx + gw - 6, gy + gh / 2 - 10, { size: 9, mono: true, color: th.amber, align: 'right' });
      c.strokeStyle = th.water; c.lineWidth = 2.5; c.beginPath();
      st.hist.forEach((v, i) => { const x = gx + (i / 119) * gw, y = gy + gh - v * gh; i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.stroke();
      D.text(c, LL.t('level trend · last 24 s'), gx + 8, gy + 12, { size: 10, weight: 600, color: th.muted, align: 'left' });
      D.lamp(c, th, 380, 290, 10, !!Q['Q0.0'], 'red', LL.t('High'), 'Q0.0');
      D.lamp(c, th, 460, 290, 10, !!Q['Q0.1'], 'amber', LL.t('Low'), 'Q0.1');
      D.text(c, (st.bypass ? 'BYPASS ' : '') + (st.hi ? 'HIGH DEMAND' : ''), 600, 290, { size: 10, mono: true, weight: 700, color: th.red, align: 'right' });
      D.fault(c, th, st.fault);
    },
  };

  // ───────────────────────── drilling station ─────────────────────────
  P.drill = {
    id: 'drill', name: LL.t('Drilling station'), blurb: LL.t('A part is clamped, drilled with a spindle on a feed slide, and ejected. Drilling needs the spindle running and the part clamped.'),
    inputs: [
      { addr: 'I0.0', name: 'START', kind: 'pb', color: 'green' },
      { addr: 'I0.1', name: 'STOP', kind: 'pbnc', color: 'red' },
      { addr: 'I0.2', name: LL.t('Part present'), kind: 'sensor' },
      { addr: 'I0.3', name: LL.t('Clamped'), kind: 'sensor' },
      { addr: 'I0.4', name: LL.t('Drill up'), kind: 'sensor', note: LL.t('Top limit of the feed slide') },
      { addr: 'I0.5', name: LL.t('Drill down'), kind: 'sensor', note: LL.t('Bottom limit: hole depth reached') },
    ],
    outputs: [
      { addr: 'Q0.0', name: LL.t('Clamp'), color: 'blue' },
      { addr: 'Q0.1', name: LL.t('Spindle'), color: 'green' },
      { addr: 'Q0.2', name: LL.t('Feed down'), color: 'amber' },
      { addr: 'Q0.3', name: LL.t('Feed up'), color: 'amber' },
      { addr: 'Q0.4', name: LL.t('Ejector'), color: 'blue' },
      { addr: 'Q0.5', name: LL.t('Cycle lamp'), color: 'green' },
    ],
    actions: [{ id: 'load', label: LL.t('Load a part'), run(st) { if (!st.part) { st.part = true; st.drilled = false; } } }],
    init() { return { part: true, drilled: false, clamp: 0, z: 0, ej: 0, ejT: 0, ang: 0, good: 0, bad: 0, stall: 0, t: 0, fault: null }; },
    step(st, ctrl, Q, dt) {
      st.t += dt;
      const s = dt / 1000;
      const dn = Q['Q0.2'], up = Q['Q0.3'];
      if (dn && up) st.fault = st.fault || LL.t('Feed down and feed up together.');
      st.clamp = clamp(st.clamp + (Q['Q0.0'] ? 2 : -2) * s, 0, 1);
      if (!st.fault) st.z = clamp(st.z + ((dn ? 0.25 : 0) - (up ? 0.5 : 0)) * s, 0, 1);
      if (dn && st.z >= 1) st.stall += dt; else st.stall = 0;
      if (st.stall > 500) st.fault = st.fault || LL.t('Feed kept pushing at the bottom: use the "drill down" limit switch.');
      if (st.z > 0.4 && st.part && dn) {
        if (!Q['Q0.1']) st.fault = st.fault || LL.t('Drill bit broke: it fed into the part without the spindle running.');
        if (st.clamp < 0.97) st.fault = st.fault || LL.t('The part spun loose: it was not clamped while drilling.');
      }
      if (st.z >= 0.98 && st.part && Q['Q0.1']) st.drilled = true;
      if (Q['Q0.4']) {
        if (st.clamp > 0.05 && st.part) st.fault = st.fault || LL.t('The ejector hit a part that was still clamped.');
        if (st.z > 0.05) st.fault = st.fault || LL.t('The ejector hit the drill: retract it first.');
        st.ejT += dt;
        if (st.ejT >= 300 && st.part) { st.part = false; if (st.drilled) st.good++; else st.bad++; }
      } else st.ejT = 0;
      st.ej += ((Q['Q0.4'] ? 1 : 0) - st.ej) * Math.min(1, s * 8);
      if (Q['Q0.1']) st.ang += dt * 0.05;
      const o = devices(this, ctrl);
      o['I0.2'] = st.part ? 1 : 0; o['I0.3'] = st.part && st.clamp > 0.97 ? 1 : 0;
      o['I0.4'] = st.z <= 0.01 ? 1 : 0; o['I0.5'] = st.z >= 0.99 ? 1 : 0;
      return o;
    },
    draw(c, st, th, Q, I) {
      const tx = 180, ty = 250;
      c.fillStyle = th.metalDark; c.fillRect(tx - 60, ty, 300, 18);
      c.fillStyle = th.metal; c.fillRect(tx + 160, 30, 26, ty - 30);
      // drill head
      const hy = 60 + st.z * 110;
      c.fillStyle = Q['Q0.1'] ? th.on : th.metal; D.rr(c, tx + 40, hy, 120, 46, 6); c.fill();
      D.text(c, LL.t('SPINDLE'), tx + 100, hy + 23, { size: 11, weight: 700, color: Q['Q0.1'] ? th.onInk : th.ink });
      c.fillStyle = th.metalDark; c.fillRect(tx + 94, hy + 46, 12, 40);
      c.save(); c.translate(tx + 100, hy + 92); c.strokeStyle = th.ink; c.lineWidth = 3; c.beginPath();
      for (let i = 0; i < 4; i++) { c.moveTo(-5, i * 8); c.lineTo(5, i * 8 + 4 * Math.sin(st.ang + i)); } c.stroke(); c.restore();
      // part
      if (st.part) {
        const ex = st.ej * 160;
        c.fillStyle = th.box; D.rr(c, tx + 50 + ex, ty - 50, 100, 50, 4); c.fill(); c.strokeStyle = th.boxEdge; c.lineWidth = 1.5; c.stroke();
        if (st.drilled) { c.fillStyle = th.inside; c.fillRect(tx + 94 + ex, ty - 50, 12, 40); }
      }
      // clamp
      c.fillStyle = Q['Q0.0'] ? th.blue : th.metal; c.fillRect(tx - 40 + st.clamp * 88, ty - 40, 14, 30);
      c.fillStyle = th.metalDark; c.fillRect(tx - 60, ty - 30, 20 + st.clamp * 88, 10);
      // ejector
      c.fillStyle = Q['Q0.4'] ? th.amber : th.metal; c.fillRect(tx - 60 + st.ej * 100, ty - 22, 16, 18);
      D.sensorDot(c, th, tx + 210, 70, !!I['I0.4'], LL.t('up I0.4'));
      D.sensorDot(c, th, tx + 210, 180, !!I['I0.5'], LL.t('down I0.5'));
      D.sensorDot(c, th, tx + 60, ty + 34, !!I['I0.2'], LL.t('part I0.2'));
      D.sensorDot(c, th, tx - 50, ty - 60, !!I['I0.3'], LL.t('clamped I0.3'));
      D.lamp(c, th, 50, 60, 12, !!Q['Q0.5'], 'green', 'Cycle', 'Q0.5');
      D.text(c, 'good ' + st.good + '  bad ' + st.bad, 620, 300, { size: 12, mono: true, weight: 700, color: st.bad ? th.red : th.ink, align: 'right' });
      D.fault(c, th, st.fault);
    },
  };

  // ───────────────────────── industrial oven ─────────────────────────
  P.oven = {
    id: 'oven', name: LL.t('Industrial oven'), blurb: LL.t('A baking oven with heater, circulation fan and door switch. Two thermostats: 170 °C and 180 °C. Each tray taken out is checked: 10 s at baking temperature, never above 205 °C.'),
    inputs: [
      { addr: 'I0.0', name: 'START', kind: 'pb', color: 'green' },
      { addr: 'I0.1', name: 'STOP', kind: 'pbnc', color: 'red' },
      { addr: 'I0.2', name: LL.t('Door closed'), kind: 'sensor' },
      { addr: 'I0.3', name: LL.t('Temp ≥ 180 °C'), kind: 'sensor' },
      { addr: 'I0.4', name: LL.t('Temp ≥ 170 °C'), kind: 'sensor' },
    ],
    outputs: [
      { addr: 'Q0.0', name: LL.t('Heater'), color: 'red' },
      { addr: 'Q0.1', name: LL.t('Fan'), color: 'blue' },
      { addr: 'Q0.2', name: LL.t('Baking lamp'), color: 'amber' },
      { addr: 'Q0.3', name: LL.t('Buzzer'), color: 'green' },
    ],
    actions: [{ id: 'door', label: LL.t('Open / close door'), toggle: true, run(st) { st.open = !st.open; if (st.open) st.check = true; } }],
    init() { return { temp: 20, open: false, bakeT: 0, maxT: 20, noFan: 0, good: 0, bad: 0, last: '', ang: 0, check: false, t: 0, fault: null }; },
    step(st, ctrl, Q, dt) {
      st.t += dt;
      const s = dt / 1000;
      if (Q['Q0.0'] && st.open) { st.openHeat = (st.openHeat || 0) + dt; if (st.openHeat > 200) st.fault = st.fault || LL.t('Heater on with the door open: the operator got burned.'); } else st.openHeat = 0;
      if (Q['Q0.0'] && !Q['Q0.1']) { st.noFan += dt; if (st.noFan > 2000) st.fault = st.fault || LL.t('Heater element overheated: the fan must run whenever the heater is on.'); } else st.noFan = 0;
      st.temp += ((Q['Q0.0'] ? 25 : 0) - (st.temp - 20) * (st.open ? 0.3 : 0.04)) * s;
      if (st.temp > 250) st.fault = st.fault || LL.t('Oven overheated.');
      st.maxT = Math.max(st.maxT, st.temp);
      if (!st.open && st.temp >= 165) st.bakeT += dt;
      if (st.check) {
        st.check = false;
        if (st.bakeT > 500 || st.maxT > 100) {
          const why = [];
          if (st.bakeT < 9500) why.push(`${LL.tf('under-baked ({0} s)', (st.bakeT / 1000).toFixed(1))}`);
          if (st.maxT > 205) why.push(`${LL.tf('burned ({0} °C)', Math.round(st.maxT))}`);
          if (why.length) { st.bad++; st.last = `${LL.t('Bad tray:')} ${why.join(', ')}`; } else { st.good++; st.last = LL.t('Good tray'); }
        }
        st.bakeT = 0; st.maxT = st.temp;
      }
      if (Q['Q0.1']) st.ang += dt * 0.03;
      const o = devices(this, ctrl);
      o['I0.2'] = st.open ? 0 : 1; o['I0.3'] = st.temp >= 180 ? 1 : 0; o['I0.4'] = st.temp >= 170 ? 1 : 0;
      return o;
    },
    draw(c, st, th, Q, I) {
      const ox = 150, oy = 40, ow = 300, oh = 230;
      c.fillStyle = th.metal; D.rr(c, ox, oy, ow, oh, 12); c.fill();
      const glow = Math.max(0, Math.min(1, (st.temp - 20) / 200));
      c.fillStyle = th.inside; D.rr(c, ox + 20, oy + 20, ow - 40, oh - 40, 8); c.fill();
      c.fillStyle = 'rgba(255,120,30,' + (glow * 0.55).toFixed(2) + ')'; D.rr(c, ox + 20, oy + 20, ow - 40, oh - 40, 8); c.fill();
      c.strokeStyle = Q['Q0.0'] ? th.red : th.metalDark; c.lineWidth = 4; c.beginPath();
      for (let i = 0; i <= 14; i++) c.lineTo(ox + 40 + i * 16, oy + oh - 40 + (i % 2 ? -8 : 8)); c.stroke();
      c.save(); c.translate(ox + ow / 2, oy + 70); c.rotate(st.ang); c.fillStyle = th.metalDark; for (let i = 0; i < 4; i++) { c.rotate(Math.PI / 2); D.rr(c, -4, 0, 8, 26, 4); c.fill(); } c.restore();
      c.fillStyle = th.box; D.rr(c, ox + 90, oy + 120, 120, 26, 6); c.fill();
      if (st.open) { c.fillStyle = th.door; c.globalAlpha = 0.9; c.fillRect(ox + ow, oy + 10, 60, oh - 20); c.globalAlpha = 1; D.text(c, LL.t('DOOR OPEN'), ox + ow + 30, oy + oh / 2, { size: 10, weight: 700, color: th.ink }); }
      else { c.strokeStyle = th.metalDark; c.lineWidth = 3; D.rr(c, ox + 14, oy + 14, ow - 28, oh - 28, 10); c.stroke(); }
      D.text(c, Math.round(st.temp) + ' °C', 560, 70, { size: 22, mono: true, weight: 700, color: st.temp >= 170 ? th.red : th.ink });
      D.sensorDot(c, th, 520, 104, !!I['I0.3'], '≥180 I0.3');
      D.sensorDot(c, th, 520, 124, !!I['I0.4'], '≥170 I0.4');
      D.sensorDot(c, th, 520, 144, !!I['I0.2'], LL.t('door I0.2'));
      D.lamp(c, th, 70, 70, 12, !!Q['Q0.2'], 'amber', LL.t('Baking'), 'Q0.2');
      D.lamp(c, th, 70, 150, 12, !!Q['Q0.3'] && st.t % 500 < 300, 'green', LL.t('Buzzer'), 'Q0.3');
      D.text(c, 'good ' + st.good + '  bad ' + st.bad, 20, 250, { size: 12, mono: true, weight: 700, color: st.bad ? th.red : th.ink, align: 'left' });
      if (st.last) D.text(c, st.last.length > 40 ? st.last.slice(0, 39) + '…' : st.last, 20, 300, { size: 10, color: st.last.startsWith('Good') ? th.on : th.red, align: 'left' });
      D.fault(c, th, st.fault);
    },
  };

  // ───────────────────────── washing machine ─────────────────────────
  P.washer = {
    id: 'washer', name: LL.t('Washing machine'), blurb: LL.t('Door lock, water valve, heater, a drum that turns left/right, a drain pump and high-speed spin. Each load is checked when the door is opened.'),
    inputs: [
      { addr: 'I0.0', name: 'START', kind: 'pb', color: 'green' },
      { addr: 'I0.1', name: 'STOP', kind: 'pbnc', color: 'red' },
      { addr: 'I0.2', name: LL.t('Door closed'), kind: 'sensor' },
      { addr: 'I0.3', name: LL.t('Door locked'), kind: 'sensor' },
      { addr: 'I0.4', name: LL.t('Water level OK'), kind: 'sensor', note: LL.t('1 when the drum is filled to wash level (60 %)') },
      { addr: 'I0.5', name: LL.t('Drum empty'), kind: 'sensor', note: LL.t('1 when the water is drained') },
      { addr: 'I0.6', name: LL.t('Water ≥ 40 °C'), kind: 'sensor' },
    ],
    outputs: [
      { addr: 'Q0.0', name: LL.t('Door lock'), color: 'amber' },
      { addr: 'Q0.1', name: LL.t('Water valve'), color: 'blue' },
      { addr: 'Q0.2', name: LL.t('Heater'), color: 'red' },
      { addr: 'Q0.3', name: LL.t('Drum left'), color: 'green' },
      { addr: 'Q0.4', name: LL.t('Drum right'), color: 'green' },
      { addr: 'Q0.5', name: LL.t('Drain pump'), color: 'blue' },
      { addr: 'Q0.6', name: LL.t('Spin (fast)'), color: 'amber' },
      { addr: 'Q0.7', name: LL.t('End lamp'), color: 'green' },
    ],
    actions: [{ id: 'door', label: LL.t('Open / close door'), toggle: true, run(st) { if (st.lock > 0.5) { st.note = LL.t('The door is locked'); return; } st.open = !st.open; if (st.open) st.check = true; } }],
    init() { return { open: false, lock: 0, water: 0, temp: 20, ang: 0, washT: 0, spinT: 0, dirs: 0, lastDir: 0, clean: 0, dirty: 0, last: '', note: '', check: false, t: 0, fault: null }; },
    step(st, ctrl, Q, dt) {
      st.t += dt;
      const s = dt / 1000, L = Q['Q0.3'], R = Q['Q0.4'];
      st.lock = clamp(st.lock + (Q['Q0.0'] && !st.open ? 1 : -1) * 2 * s, 0, 1);
      const locked = st.lock > 0.95 && !st.open;
      if (L && R) st.fault = st.fault || LL.t('Drum motor driven left and right together.');
      if ((L || R) && !locked) st.fault = st.fault || LL.t('The drum turned with the door not locked.');
      if (Q['Q0.1'] && !locked) st.fault = st.fault || LL.t('Water valve opened with the door unlocked: water on the floor.');
      if (Q['Q0.2'] && st.water < 0.5) st.fault = st.fault || LL.t('Heater switched on without enough water: it burned out.');
      if (Q['Q0.6'] && st.water > 0.1) st.fault = st.fault || LL.t('Spun with water in the drum: the machine walked across the room.');
      if (!Q['Q0.0'] && st.water > 0.05) st.fault = st.fault || LL.t('Door unlocked with water in the drum: flood!');
      st.water += ((Q['Q0.1'] ? 0.12 : 0) - (Q['Q0.5'] ? 0.2 : 0)) * s;
      if (st.water >= 1) st.fault = st.fault || LL.t('The drum overflowed.');
      st.water = clamp(st.water, 0, 1);
      st.temp += ((Q['Q0.2'] && st.water > 0.5 ? 5 : 0) - (st.temp - 20) * 0.01) * s;
      if (st.water < 0.05) st.temp += (20 - st.temp) * Math.min(1, s * 0.5);
      const dir = L ? -1 : R ? 1 : 0;
      if (dir && dir !== st.lastDir && st.lastDir) st.dirs++;
      if (dir) st.lastDir = dir;
      if (dir && st.water >= 0.5 && st.temp >= 35) st.washT += dt;
      if (Q['Q0.6'] && R && st.water < 0.05) st.spinT += dt;
      st.ang += dir * dt * (Q['Q0.6'] ? 0.04 : 0.006);
      if (st.check) {
        st.check = false;
        if (st.washT > 0 || st.spinT > 0) {
          const why = [];
          if (st.washT < 8000) why.push(`${LL.tf('washed {0} s', (st.washT / 1000).toFixed(1))}`);
          if (st.dirs < 2) why.push(LL.t('drum never reversed'));
          if (st.spinT < 3000) why.push(`${LL.tf('spun {0} s', (st.spinT / 1000).toFixed(1))}`);
          if (why.length) { st.dirty++; st.last = `${LL.t('Dirty load:')} ${why.join(', ')}`; } else { st.clean++; st.last = LL.t('Clean load'); }
        }
        st.washT = 0; st.spinT = 0; st.dirs = 0; st.lastDir = 0;
      }
      const o = devices(this, ctrl);
      o['I0.2'] = st.open ? 0 : 1; o['I0.3'] = locked ? 1 : 0; o['I0.4'] = st.water >= 0.6 ? 1 : 0; o['I0.5'] = st.water < 0.02 ? 1 : 0; o['I0.6'] = st.temp >= 40 ? 1 : 0;
      return o;
    },
    draw(c, st, th, Q, I) {
      const cx = 280, cy = 170, R = 105;
      c.fillStyle = th.panel2; D.rr(c, cx - 150, 30, 300, 290, 16); c.fill(); c.strokeStyle = th.line; c.lineWidth = 2; c.stroke();
      c.fillStyle = th.inside; c.beginPath(); c.arc(cx, cy, R, 0, 7); c.fill();
      c.save(); c.beginPath(); c.arc(cx, cy, R - 6, 0, 7); c.clip();
      c.fillStyle = th.water; c.globalAlpha = 0.75; c.fillRect(cx - R, cy + R - st.water * 2 * R, 2 * R, st.water * 2 * R); c.globalAlpha = 1;
      c.translate(cx, cy); c.rotate(st.ang); c.fillStyle = th.box;
      for (let i = 0; i < 5; i++) { c.rotate((Math.PI * 2) / 5); D.rr(c, 20, -14, 46, 28, 8); c.fill(); }
      c.restore();
      c.strokeStyle = st.open ? th.amber : th.metalDark; c.lineWidth = 10; c.beginPath(); c.arc(cx, cy, R + 4, 0, 7); c.stroke();
      if (st.open) D.text(c, LL.t('DOOR OPEN'), cx, cy, { size: 14, weight: 800, color: th.amber });
      D.text(c, st.lock > 0.95 ? 'LOCKED' : 'unlocked', cx, 52, { size: 11, mono: true, weight: 700, color: st.lock > 0.95 ? th.amber : th.muted });
      D.text(c, `${(Math.round(st.water * 100))}${LL.tf('% water · {0} °C', Math.round(st.temp))}`, cx, 300, { size: 12, mono: true, weight: 600, color: th.ink });
      D.text(c, Q['Q0.3'] ? '↺ LEFT' : Q['Q0.4'] ? (Q['Q0.6'] ? '↻ SPIN' : '↻ RIGHT') : '', cx + 140, 60, { size: 12, mono: true, weight: 700, color: th.on, align: 'right' });
      D.sensorDot(c, th, 470, 70, !!I['I0.4'], LL.t('level I0.4'));
      D.sensorDot(c, th, 470, 92, !!I['I0.5'], LL.t('empty I0.5'));
      D.sensorDot(c, th, 470, 114, !!I['I0.6'], '40°C I0.6');
      D.sensorDot(c, th, 470, 136, !!I['I0.3'], LL.t('locked I0.3'));
      D.lamp(c, th, 500, 200, 11, !!Q['Q0.7'], 'green', LL.t('End'), 'Q0.7');
      D.text(c, `${LL.tf('clean {0}  dirty', st.clean)} ${st.dirty}`, 630, 290, { size: 12, mono: true, weight: 700, color: st.dirty ? th.red : th.ink, align: 'right' });
      if (st.last) D.text(c, st.last.length > 30 ? st.last.slice(0, 29) + '…' : st.last, 630, 310, { size: 10, color: st.last.startsWith('Clean') ? th.on : th.red, align: 'right' });
      D.fault(c, th, st.fault);
    },
  };

  // ───────────────────────── overhead crane ─────────────────────────
  P.crane = {
    id: 'crane', name: LL.t('Overhead crane'), blurb: LL.t('A crane bridge travels between stations A, B and C. Its hook has a lifting magnet. Loads arrive at A and must be delivered to C.'),
    inputs: [
      { addr: 'I0.0', name: 'START', kind: 'pb', color: 'green' },
      { addr: 'I0.1', name: 'STOP', kind: 'pbnc', color: 'red' },
      { addr: 'I0.2', name: LL.t('At station A'), kind: 'sensor' },
      { addr: 'I0.3', name: LL.t('At station B'), kind: 'sensor' },
      { addr: 'I0.4', name: LL.t('At station C'), kind: 'sensor' },
      { addr: 'I0.5', name: LL.t('Hook up'), kind: 'sensor' },
      { addr: 'I0.6', name: LL.t('Hook down'), kind: 'sensor' },
      { addr: 'I0.7', name: LL.t('Load waiting at A'), kind: 'sensor' },
    ],
    outputs: [
      { addr: 'Q0.0', name: LL.t('Travel left'), color: 'green' },
      { addr: 'Q0.1', name: LL.t('Travel right'), color: 'green' },
      { addr: 'Q0.2', name: LL.t('Hoist up'), color: 'blue' },
      { addr: 'Q0.3', name: LL.t('Hoist down'), color: 'blue' },
      { addr: 'Q0.4', name: LL.t('Magnet'), color: 'red' },
      { addr: 'Q0.5', name: LL.t('Beacon'), color: 'amber' },
    ],
    actions: [{ id: 'place', label: LL.t('Place a load at A'), run(st) { if (!st.loadA && !(st.hook && st.x < 0.2)) st.loadA = true; } }],
    init() { return { x: 0.1, z: 0, loadA: true, hook: false, loadC: 0, delivered: 0, t: 0, fault: null }; },
    step(st, ctrl, Q, dt) {
      st.t += dt;
      const s = dt / 1000, Lf = Q['Q0.0'], Rt = Q['Q0.1'], Up = Q['Q0.2'], Dn = Q['Q0.3'];
      if (Lf && Rt) st.fault = st.fault || LL.t('Travel left and right together.');
      if (Up && Dn) st.fault = st.fault || LL.t('Hoist up and down together.');
      if ((Lf || Rt) && st.z > 0.03) st.fault = st.fault || LL.t('The crane travelled with the hook lowered: the load swung into the racks.');
      if (!st.fault) {
        st.x += ((Rt ? 1 : 0) - (Lf ? 1 : 0)) * 0.2 * s;
        st.z = clamp(st.z + ((Dn ? 1 : 0) - (Up ? 1 : 0)) * 0.5 * s, 0, 1);
      }
      if (st.x < 0 || st.x > 1) st.fault = st.fault || LL.t('The crane hit the end stop of the runway.');
      const at = (p) => Math.abs(st.x - p) < 0.01;
      if (Q['Q0.4'] && st.z >= 0.98 && !st.hook) {
        if (at(0.1) && st.loadA) { st.loadA = false; st.hook = true; }
      }
      if (!Q['Q0.4'] && st.hook) {
        if (st.z < 0.95) st.fault = st.fault || LL.t('The magnet let go in mid-air: the load was dropped!');
        else if (at(0.9)) { st.hook = false; st.delivered++; st.loadC = 1500; }
        else if (at(0.1)) { st.hook = false; st.loadA = true; }
        else { st.hook = false; st.fault = st.fault || LL.t('Load set down in the aisle, not at a station.'); }
      }
      if (st.loadC > 0) st.loadC -= dt;
      const o = devices(this, ctrl);
      o['I0.2'] = at(0.1) ? 1 : 0; o['I0.3'] = at(0.5) ? 1 : 0; o['I0.4'] = at(0.9) ? 1 : 0;
      o['I0.5'] = st.z <= 0.01 ? 1 : 0; o['I0.6'] = st.z >= 0.99 ? 1 : 0; o['I0.7'] = st.loadA ? 1 : 0;
      return o;
    },
    draw(c, st, th, Q, I) {
      const x0 = 40, W = 560, top = 40, floor = 290;
      c.fillStyle = th.metalDark; c.fillRect(x0 - 10, top - 10, W + 20, 12);
      c.fillStyle = th.ground; c.fillRect(0, floor, 640, 12);
      [['A', 0.1, 'I0.2'], ['B', 0.5, 'I0.3'], ['C', 0.9, 'I0.4']].forEach(([n, p, a]) => {
        const xx = x0 + p * W;
        D.text(c, `${LL.t('Station')} ${n}`, xx, floor + 26, { size: 11, weight: 700, color: th.ink });
        D.sensorDot(c, th, xx, top - 22, !!I[a], a);
      });
      if (st.loadA) { c.fillStyle = th.box; D.rr(c, x0 + 0.1 * W - 26, floor - 40, 52, 40, 4); c.fill(); }
      if (st.loadC > 0) { c.fillStyle = th.box; D.rr(c, x0 + 0.9 * W - 26, floor - 40, 52, 40, 4); c.fill(); }
      const bx = x0 + st.x * W;
      c.fillStyle = (Q['Q0.0'] || Q['Q0.1']) ? th.amber : th.metal; D.rr(c, bx - 40, top, 80, 24, 5); c.fill();
      const hy = top + 30 + st.z * (floor - top - 100);
      c.strokeStyle = th.metalDark; c.lineWidth = 2; c.beginPath(); c.moveTo(bx - 8, top + 24); c.lineTo(bx - 8, hy); c.moveTo(bx + 8, top + 24); c.lineTo(bx + 8, hy); c.stroke();
      c.fillStyle = Q['Q0.4'] ? th.red : th.metalDark; D.rr(c, bx - 30, hy, 60, 14, 4); c.fill();
      if (st.hook) { c.fillStyle = th.box; D.rr(c, bx - 26, hy + 14, 52, 40, 4); c.fill(); }
      if (Q['Q0.5']) D.lamp(c, th, bx, top + 12, 5, true, 'amber');
      D.sensorDot(c, th, 600, 80, !!I['I0.5'], LL.t('up I0.5'), 'left');
      D.sensorDot(c, th, 600, 100, !!I['I0.6'], LL.t('down I0.6'), 'left');
      D.text(c, 'delivered ' + st.delivered, 600, 130, { size: 12, mono: true, weight: 700, color: th.ink, align: 'right' });
      D.fault(c, th, st.fault);
    },
  };

  // ───────────────────────── rotary indexing table ─────────────────────────
  P.indexer = {
    id: 'indexer', name: LL.t('Rotary indexing table'), blurb: LL.t('A turntable with 3 pockets moves parts from the load station to a press and then to an ejector. It must only index when every station is clear.'),
    inputs: [
      { addr: 'I0.0', name: 'AUTO', kind: 'sw' },
      { addr: 'I0.1', name: LL.t('Table in position'), kind: 'sensor', note: LL.t('Index cam: 1 when a pocket is exactly at each station') },
      { addr: 'I0.2', name: LL.t('Part at load'), kind: 'sensor' },
      { addr: 'I0.3', name: LL.t('Part at press'), kind: 'sensor' },
      { addr: 'I0.4', name: LL.t('Press up'), kind: 'sensor' },
      { addr: 'I0.5', name: LL.t('Press down'), kind: 'sensor' },
      { addr: 'I0.6', name: LL.t('Part at eject'), kind: 'sensor' },
      { addr: 'I0.7', name: LL.t('Ejector home'), kind: 'sensor' },
    ],
    outputs: [
      { addr: 'Q0.0', name: LL.t('Index motor'), color: 'green' },
      { addr: 'Q0.1', name: LL.t('Press down'), color: 'red' },
      { addr: 'Q0.2', name: LL.t('Ejector'), color: 'amber' },
      { addr: 'Q0.3', name: LL.t('Running lamp'), color: 'green' },
    ],
    actions: [{ id: 'load', label: LL.t('Load a part'), run(st) { const k = st.slot(0); if (st.inPos() && !st.pk[k]) st.pk[k] = { pressed: false }; } }],
    init() {
      const st = { a: 0, pk: [null, null, null], press: 0, ej: 0, ejT: 0, good: 0, bad: 0, t: 0, fault: null };
      st.inPos = () => { const f = st.a - Math.floor(st.a); return f < 0.015 || f > 0.985; };
      st.slot = (station) => ((station - Math.round(st.a)) % 3 + 3) % 3;
      return st;
    },
    step(st, ctrl, Q, dt) {
      st.t += dt;
      const s = dt / 1000;
      if (Q['Q0.0']) {
        if (st.press > 0.05) st.fault = st.fault || LL.t('The table turned while the press was down: crash!');
        if (st.ej > 0.05) st.fault = st.fault || LL.t('The table turned with the ejector out.');
        if (!st.fault) st.a += s / 1.2;
      }
      st.press = clamp(st.press + (Q['Q0.1'] ? 2 : -2) * s, 0, 1);
      st.ej = clamp(st.ej + (Q['Q0.2'] ? 4 : -4) * s, 0, 1);
      if (Q['Q0.1'] && !st.inPos()) st.fault = st.fault || LL.t('Press came down between stations.');
      const pp = st.pk[st.slot(1)];
      if (st.press > 0.97 && pp && st.inPos()) pp.pressed = true;
      const pe = st.slot(2);
      if (Q['Q0.2'] && st.inPos() && st.pk[pe]) { st.ejT += dt; if (st.ejT >= 200) { if (st.pk[pe].pressed) st.good++; else st.bad++; st.pk[pe] = null; } } else st.ejT = 0;
      const o = devices(this, ctrl);
      const ip = st.inPos();
      o['I0.1'] = ip ? 1 : 0;
      o['I0.2'] = ip && st.pk[st.slot(0)] ? 1 : 0; o['I0.3'] = ip && st.pk[st.slot(1)] ? 1 : 0; o['I0.6'] = ip && st.pk[st.slot(2)] ? 1 : 0;
      o['I0.4'] = st.press < 0.03 ? 1 : 0; o['I0.5'] = st.press > 0.97 ? 1 : 0; o['I0.7'] = st.ej < 0.03 ? 1 : 0;
      return o;
    },
    draw(c, st, th, Q, I) {
      const cx = 300, cy = 175, R = 110;
      c.fillStyle = th.metal; c.beginPath(); c.arc(cx, cy, R, 0, 7); c.fill();
      c.strokeStyle = th.metalDark; c.lineWidth = 3; c.stroke();
      const stAng = [Math.PI / 2, Math.PI / 2 + 2.094, Math.PI / 2 + 4.189];
      ['LOAD', 'PRESS', 'EJECT'].forEach((n, i) => { const a = stAng[i]; D.text(c, n, cx + Math.cos(a) * (R + 38), cy + Math.sin(a) * (R + 38), { size: 11, weight: 800, color: th.ink }); });
      for (let k = 0; k < 3; k++) {
        const a = stAng[0] + (k + st.a) * 2.094;
        const px = cx + Math.cos(a) * 70, py = cy + Math.sin(a) * 70;
        c.fillStyle = th.inside; c.beginPath(); c.arc(px, py, 24, 0, 7); c.fill();
        const part = st.pk[k];
        if (part) { c.fillStyle = part.pressed ? th.on : th.box; D.rr(c, px - 16, py - 16, 32, 32, 5); c.fill(); }
      }
      // press at station 1, ejector at station 2
      const pa = stAng[1], ex = cx + Math.cos(pa) * 70, ey = cy + Math.sin(pa) * 70;
      c.fillStyle = Q['Q0.1'] ? th.red : th.metalDark; c.globalAlpha = 0.4 + 0.6 * st.press; c.beginPath(); c.arc(ex, ey, 14 + st.press * 8, 0, 7); c.fill(); c.globalAlpha = 1;
      const ea = stAng[2], jx = cx + Math.cos(ea) * (R + 6), jy = cy + Math.sin(ea) * (R + 6);
      c.fillStyle = Q['Q0.2'] ? th.amber : th.metalDark; c.fillRect(jx - 8 - st.ej * 20, jy - 6, 22, 12);
      D.sensorDot(c, th, 560, 60, !!I['I0.1'], LL.t('in pos I0.1'), 'left');
      D.sensorDot(c, th, 560, 82, !!I['I0.4'], LL.t('press up I0.4'), 'left');
      D.sensorDot(c, th, 560, 104, !!I['I0.5'], LL.t('press dn I0.5'), 'left');
      D.sensorDot(c, th, 560, 126, !!I['I0.7'], LL.t('ejector home I0.7'), 'left');
      D.text(c, 'good ' + st.good + '  bad ' + st.bad, 620, 300, { size: 12, mono: true, weight: 700, color: st.bad ? th.red : th.ink, align: 'right' });
      D.text(c, Q['Q0.0'] ? 'INDEXING ↻' : '', 40, 40, { size: 12, mono: true, weight: 700, color: th.on, align: 'left' });
      D.fault(c, th, st.fault);
    },
  };

  // ───────────────────────── greenhouse ─────────────────────────
  P.greenhouse = {
    id: 'greenhouse', name: LL.t('Greenhouse climate'), blurb: LL.t('Temperature transmitter (0–50 °C as 4–20 mA, AIW0), heater, roof vent with open/closed limits, circulation fan and drip irrigation with a soil-dry sensor.'),
    inputs: [
      { addr: 'I0.0', name: 'AUTO', kind: 'sw' },
      { addr: 'AIW0', name: LL.t('Temperature'), kind: 'sensor', note: LL.t('0 °C = 6400, 50 °C = 32000 (512 counts per °C)') },
      { addr: 'I0.2', name: LL.t('Vent open'), kind: 'sensor' },
      { addr: 'I0.3', name: LL.t('Vent closed'), kind: 'sensor' },
      { addr: 'I0.4', name: LL.t('Soil dry'), kind: 'sensor' },
    ],
    outputs: [
      { addr: 'Q0.0', name: LL.t('Heater'), color: 'red' },
      { addr: 'Q0.1', name: LL.t('Vent open motor'), color: 'blue' },
      { addr: 'Q0.2', name: LL.t('Vent close motor'), color: 'blue' },
      { addr: 'Q0.3', name: LL.t('Fan'), color: 'green' },
      { addr: 'Q0.4', name: LL.t('Irrigation valve'), color: 'blue' },
      { addr: 'Q0.5', name: LL.t('Temp alarm'), color: 'amber' },
    ],
    actions: [
      { id: 'sunny', label: LL.t('Sunny day'), toggle: true, run(st) { st.sunny = !st.sunny; } },
      { id: 'cold', label: LL.t('Cold night'), toggle: true, run(st) { st.cold = !st.cold; } },
    ],
    init() { return { T: 15, vent: 0, moist: 0.25, sunny: false, cold: false, stall: 0, ang: 0, tC: 15, moistPct: 25, hist: [], ht: 0, t: 0, fault: null }; },
    step(st, ctrl, Q, dt) {
      st.t += dt;
      const s = dt / 1000, op = Q['Q0.1'], cl = Q['Q0.2'];
      if (op && cl) st.fault = st.fault || LL.t('Vent motor driven open and close together.');
      st.vent = clamp(st.vent + ((op ? 1 : 0) - (cl ? 1 : 0)) * 0.25 * s, 0, 1);
      if ((op && st.vent >= 1) || (cl && st.vent <= 0)) st.stall += dt; else st.stall = 0;
      if (st.stall > 1500) st.fault = st.fault || LL.t('Vent motor stalled at the end: stop it with the limit switch.');
      const To = st.cold ? 5 : 18;
      st.T += ((Q['Q0.0'] ? 1.5 : 0) + (st.sunny ? 0.6 : 0) - (st.T - To) * (0.01 + 0.08 * st.vent)) * s;
      st.moist += ((Q['Q0.4'] ? 0.15 : 0) - (st.sunny ? 0.03 : 0.015)) * s;
      if (st.moist > 1) st.fault = st.fault || LL.t('Over-watered: the beds are flooded.');
      st.moist = clamp(st.moist, 0, 1);
      if (Q['Q0.3']) st.ang += dt * 0.03;
      st.tC = Math.round(st.T); st.moistPct = Math.round(st.moist * 100);
      st.ht += dt; if (st.ht >= 250) { st.ht = 0; st.hist.push(st.T); if (st.hist.length > 120) st.hist.shift(); }
      const o = devices(this, ctrl);
      o['AIW0'] = Math.round(6400 + clamp(st.T, 0, 50) * 512);
      o['I0.2'] = st.vent >= 0.99 ? 1 : 0; o['I0.3'] = st.vent <= 0.01 ? 1 : 0; o['I0.4'] = st.moist < 0.3 ? 1 : 0;
      return o;
    },
    draw(c, st, th, Q, I) {
      const x = 40, y = 90, w = 300, h = 190;
      c.fillStyle = st.sunny ? 'rgba(253,230,138,.55)' : th.panel; D.rr(c, 10, 10, 360, 320, 10); c.fill();
      if (st.sunny) { c.fillStyle = '#e9a100'; c.beginPath(); c.arc(330, 36, 20, 0, 7); c.fill(); }
      c.fillStyle = th.glass; c.beginPath(); c.moveTo(x, y); c.lineTo(x + w / 2, y - 60); c.lineTo(x + w, y); c.lineTo(x + w, y + h); c.lineTo(x, y + h); c.closePath(); c.fill();
      c.strokeStyle = th.metalDark; c.lineWidth = 3; c.stroke();
      // vent flap on the right roof slope
      c.save(); c.translate(x + w / 2, y - 60); c.rotate(-st.vent * 0.6); c.fillStyle = Q['Q0.1'] || Q['Q0.2'] ? th.blue : th.metal; c.fillRect(0, -4, 90, 8); c.restore();
      // plants
      for (let i = 0; i < 6; i++) { const px = x + 30 + i * 45; c.fillStyle = st.moist < 0.3 ? '#9a5c00' : '#1a9b4b'; c.beginPath(); c.ellipse(px, y + h - 30, 14, 20, 0, 0, 7); c.fill(); }
      if (Q['Q0.4']) { c.fillStyle = th.water; for (let i = 0; i < 12; i++) c.fillRect(x + 20 + i * 24, y + h - 70 + ((st.t / 10 + i * 7) % 30), 2, 6); }
      if (Q['Q0.0']) { c.fillStyle = th.red; D.rr(c, x + 10, y + h - 14, 60, 8, 3); c.fill(); }
      c.save(); c.translate(x + w - 40, y + 30); c.rotate(st.ang); c.fillStyle = Q['Q0.3'] ? th.on : th.metalDark; for (let i = 0; i < 3; i++) { c.rotate(2.094); D.rr(c, -3, 0, 6, 18, 3); c.fill(); } c.restore();
      D.text(c, st.T.toFixed(1) + ' °C', 190, 140, { size: 20, mono: true, weight: 700, color: th.ink });
      D.text(c, `${LL.tf('soil {0}%', st.moistPct)}`, 190, 164, { size: 11, mono: true, color: th.muted });
      D.sensorDot(c, th, 400, 262, !!I['I0.2'], LL.t('vent open I0.2'));
      D.sensorDot(c, th, 400, 282, !!I['I0.3'], LL.t('vent closed I0.3'));
      D.sensorDot(c, th, 400, 302, !!I['I0.4'], LL.t('soil dry I0.4'));
      // trend
      const gx = 390, gy = 40, gw = 230, gh = 200;
      c.fillStyle = th.panel; D.rr(c, gx, gy, gw, gh, 8); c.fill(); c.strokeStyle = th.line; c.lineWidth = 1; c.stroke();
      const yy = (v) => gy + gh - ((v - 0) / 40) * gh;
      c.fillStyle = 'rgba(34,197,94,.14)'; c.fillRect(gx, yy(26), gw, yy(20) - yy(26));
      [10, 20, 26, 35].forEach((v) => D.text(c, v + '°', gx - 4, yy(v), { size: 9, mono: true, color: th.muted, align: 'right' }));
      c.strokeStyle = th.red; c.lineWidth = 2.5; c.beginPath();
      st.hist.forEach((v, i) => { const px = gx + (i / 119) * gw, py = yy(clamp(v, 0, 40)); i ? c.lineTo(px, py) : c.moveTo(px, py); }); c.stroke();
      D.text(c, LL.t('temperature · 30 s · band 20–26 °C'), gx + 6, gy + 12, { size: 9, weight: 600, color: th.muted, align: 'left' });
      D.lamp(c, th, 600, 290, 10, !!Q['Q0.5'], 'amber', LL.t('Alarm'), 'Q0.5');
      D.text(c, (st.cold ? 'COLD NIGHT ' : '') + (st.sunny ? 'SUNNY' : ''), 520, 262, { size: 10, mono: true, weight: 700, color: th.blue, align: 'left' });
      D.fault(c, th, st.fault);
    },
  };

  // ───────────────────────── sliding gate ─────────────────────────
  P.gate = {
    id: 'gate', name: LL.t('Automatic sliding gate'), blurb: LL.t('A sliding gate with one remote button, open/closed limit switches, a photocell across the gateway and a rubber safety edge. A car in the gateway blocks the photocell.'),
    inputs: [
      { addr: 'I0.0', name: 'Remote', kind: 'pb', color: 'black' },
      { addr: 'I0.1', name: 'STOP', kind: 'pbnc', color: 'red' },
      { addr: 'I0.2', name: LL.t('Gate open'), kind: 'sensor' },
      { addr: 'I0.3', name: LL.t('Gate closed'), kind: 'sensor' },
      { addr: 'I0.4', name: LL.t('Photocell clear'), kind: 'sensor', note: LL.t('1 = beam clear, 0 = something in the gateway') },
      { addr: 'I0.5', name: LL.t('Safety edge OK'), kind: 'sensor', note: LL.t('NC rubber edge: 0 when the gate touches something') },
    ],
    outputs: [
      { addr: 'Q0.0', name: LL.t('Motor open'), color: 'green' },
      { addr: 'Q0.1', name: LL.t('Motor close'), color: 'blue' },
      { addr: 'Q0.2', name: LL.t('Flashing lamp'), color: 'amber' },
    ],
    actions: [
      { id: 'car', label: LL.t('Car in gateway'), toggle: true, run(st) { st.car = !st.car; } },
      { id: 'edge', label: LL.t('Hit safety edge'), run(st) { st.edgeT = 300; } },
    ],
    init() { return { pos: 0, car: false, edgeT: 0, stall: 0, t: 0, fault: null }; },
    step(st, ctrl, Q, dt) {
      st.t += dt;
      const s = dt / 1000, op = Q['Q0.0'], cl = Q['Q0.1'];
      if (op && cl) st.fault = st.fault || LL.t('Motor driven open and close together.');
      if (!st.fault) st.pos = clamp(st.pos + ((op ? 1 : 0) - (cl ? 1 : 0)) * 0.2 * s, 0, 1);
      if (st.car && cl && st.pos < 0.45) st.fault = st.fault || LL.t('The gate closed onto the car!');
      if ((op && st.pos >= 1) || (cl && st.pos <= 0)) st.stall += dt; else st.stall = 0;
      if (st.stall > 1500) st.fault = st.fault || LL.t('Gate motor stalled at the end of travel.');
      st.edgeT = Math.max(0, st.edgeT - dt);
      const o = devices(this, ctrl);
      o['I0.2'] = st.pos >= 0.99 ? 1 : 0; o['I0.3'] = st.pos <= 0.01 ? 1 : 0;
      o['I0.4'] = st.car ? 0 : 1; o['I0.5'] = st.edgeT > 0 ? 0 : 1;
      return o;
    },
    draw(c, st, th, Q, I) {
      const gx = 120, gw = 360, gy = 120;
      c.fillStyle = th.ground; c.fillRect(0, 250, 640, 14);
      c.fillStyle = th.wall; c.fillRect(gx - 30, 90, 26, 160); c.fillRect(gx + gw + 4, 90, 26, 160);
      if (st.car) { c.fillStyle = th.carBody; D.rr(c, gx + 90, 190, 180, 50, 12); c.fill(); c.fillStyle = th.carGlass; D.rr(c, gx + 130, 168, 90, 28, 8); c.fill(); }
      const off = st.pos * gw;
      c.strokeStyle = th.metalDark; c.lineWidth = 4;
      c.save(); c.beginPath(); c.rect(gx - 4, 60, gw + 8, 200); c.clip();
      const x0 = gx - off;
      c.strokeRect(x0, gy, gw, 120);
      for (let i = 1; i < 12; i++) { c.beginPath(); c.moveTo(x0 + i * gw / 12, gy); c.lineTo(x0 + i * gw / 12, gy + 120); c.stroke(); }
      c.fillStyle = st.edgeT > 0 ? th.red : th.knob; c.fillRect(x0 + gw - 6, gy, 8, 120);
      c.restore();
      c.strokeStyle = st.car ? th.red : 'rgba(239,68,68,.35)'; c.setLineDash([4, 5]); c.lineWidth = 2; c.beginPath(); c.moveTo(gx - 4, 230); c.lineTo(gx + gw + 4, 230); c.stroke(); c.setLineDash([]);
      D.lamp(c, th, gx - 17, 76, 9, !!Q['Q0.2'], 'amber');
      D.text(c, Q['Q0.0'] ? '◀ OPENING' : Q['Q0.1'] ? 'CLOSING ▶' : `${(Math.round(st.pos * 100))}${LL.t('% open')}`, 320, 40, { size: 13, mono: true, weight: 700, color: Q['Q0.0'] || Q['Q0.1'] ? th.on : th.muted });
      D.sensorDot(c, th, 560, 100, !!I['I0.2'], LL.t('open I0.2'));
      D.sensorDot(c, th, 560, 122, !!I['I0.3'], LL.t('closed I0.3'));
      D.sensorDot(c, th, 560, 144, !I['I0.4'], LL.t('photocell I0.4'));
      D.sensorDot(c, th, 560, 166, !I['I0.5'], LL.t('edge I0.5'));
      D.fault(c, th, st.fault);
    },
  };

  // ───────────────────────── compressor station ─────────────────────────
  P.compressor = {
    id: 'compressor', name: LL.t('Air compressor station'), blurb: LL.t('A screw compressor fills an air receiver. Pressure switches at 6, 8 and 10 bar. The load valve makes it compress; unloaded it idles. The motor may start at most 3 times per minute.'),
    inputs: [
      { addr: 'I0.0', name: 'START', kind: 'pb', color: 'green' },
      { addr: 'I0.1', name: 'STOP / reset', kind: 'pbnc', color: 'red' },
      { addr: 'I0.2', name: 'P ≥ 6 bar', kind: 'sensor' },
      { addr: 'I0.3', name: 'P ≥ 8 bar', kind: 'sensor' },
      { addr: 'I0.4', name: LL.t('OL ok'), kind: 'sensor', note: LL.t('Overload relay: 1 = healthy') },
      { addr: 'I0.5', name: 'P ≥ 10 bar', kind: 'sensor', note: LL.t('Safety high-pressure switch') },
    ],
    outputs: [
      { addr: 'Q0.0', name: LL.t('Motor'), color: 'green' },
      { addr: 'Q0.1', name: LL.t('Load valve'), color: 'blue' },
      { addr: 'Q0.2', name: LL.t('Fault lamp'), color: 'red' },
      { addr: 'Q0.3', name: LL.t('Running lamp'), color: 'green' },
    ],
    actions: [
      { id: 'demand', label: LL.t('Low air demand'), toggle: true, run(st) { st.low = !st.low; } },
      { id: 'trip', label: LL.t('Trip overload'), toggle: true, run(st) { st.tripped = !st.tripped; } },
    ],
    init() { return { P: 3, low: false, tripped: false, run: 0, runT: 0, starts: 0, startTimes: [], ang: 0, hist: [], ht: 0, t: 0, fault: null }; },
    step(st, ctrl, Q, dt) {
      st.t += dt;
      const s = dt / 1000;
      const run = Q['Q0.0'] && !st.tripped ? 1 : 0;
      if (run && !st.run) {
        st.starts++; st.runT = 0; st.startTimes.push(st.t);
        st.startTimes = st.startTimes.filter((x) => st.t - x < 60000);
        if (st.startTimes.length > 3) st.fault = st.fault || LL.t('Motor overheated: more than 3 starts in one minute. Keep it idling (run-on) instead of stopping.');
      }
      st.run = run;
      if (run) st.runT += dt;
      if (run && Q['Q0.1'] && st.runT < 1500) st.fault = st.fault || LL.t('Started under load: the motor stalled. Start unloaded, then load.');
      st.P += ((run && Q['Q0.1'] ? 0.6 : 0) - (st.low ? 0.05 : 0.2) * Math.min(1, st.P / 2)) * s;
      if (st.P > 10.6) st.fault = st.fault || LL.t('Safety valve blew at 10.6 bar.');
      st.P = clamp(st.P, 0, 11);
      if (run) st.ang += dt * (Q['Q0.1'] ? 0.03 : 0.015);
      st.ht += dt; if (st.ht >= 250) { st.ht = 0; st.hist.push(st.P); if (st.hist.length > 160) st.hist.shift(); }
      const o = devices(this, ctrl);
      o['I0.2'] = st.P >= 6 ? 1 : 0; o['I0.3'] = st.P >= 8 ? 1 : 0; o['I0.4'] = st.tripped ? 0 : 1; o['I0.5'] = st.P >= 10 ? 1 : 0;
      return o;
    },
    draw(c, st, th, Q, I) {
      // motor + compressor
      c.fillStyle = st.run ? th.on : th.metal; D.rr(c, 40, 150, 100, 70, 10); c.fill();
      D.text(c, 'M', 90, 185, { size: 18, weight: 800, color: st.run ? th.onInk : th.ink });
      c.save(); c.translate(190, 185); c.rotate(st.ang); c.fillStyle = th.metalDark; for (let i = 0; i < 4; i++) { c.rotate(Math.PI / 2); D.rr(c, -4, 0, 8, 30, 4); c.fill(); } c.restore();
      D.pipe(c, th, [[220, 185], [300, 185]], st.run && Q['Q0.1'], st.t);
      c.fillStyle = Q['Q0.1'] ? th.blue : th.metal; D.rr(c, 240, 172, 30, 26, 4); c.fill();
      D.text(c, LL.t('load valve'), 255, 214, { size: 9, mono: true, color: th.muted });
      // receiver
      c.fillStyle = th.metal; D.rr(c, 300, 110, 90, 160, 40); c.fill();
      D.text(c, st.P.toFixed(1) + ' bar', 345, 190, { size: 15, mono: true, weight: 800, color: st.P >= 10 ? th.red : th.ink });
      D.sensorDot(c, th, 410, 120, !!I['I0.5'], '10 bar');
      D.sensorDot(c, th, 410, 142, !!I['I0.3'], '8 bar');
      D.sensorDot(c, th, 410, 164, !!I['I0.2'], '6 bar');
      // trend
      const gx = 470, gy = 40, gw = 150, gh = 200;
      c.fillStyle = th.panel; D.rr(c, gx, gy, gw, gh, 8); c.fill();
      const yy = (v) => gy + gh - (v / 11) * gh;
      c.fillStyle = 'rgba(34,197,94,.14)'; c.fillRect(gx, yy(8), gw, yy(6) - yy(8));
      c.strokeStyle = th.blue; c.lineWidth = 2; c.beginPath(); st.hist.forEach((v, i) => { const px = gx + (i / 159) * gw, py = yy(v); i ? c.lineTo(px, py) : c.moveTo(px, py); }); c.stroke();
      D.text(c, LL.t('pressure · 40 s'), gx + 6, gy + 12, { size: 9, color: th.muted, align: 'left' });
      D.text(c, 'starts ' + st.starts + (st.tripped ? '  OL TRIPPED' : '') + (st.low ? '  ' + LL.t('low demand') + '' : ''), 40, 290, { size: 11, mono: true, weight: 700, color: st.tripped ? th.red : th.ink, align: 'left' });
      D.lamp(c, th, 60, 60, 11, !!Q['Q0.3'], 'green', LL.t('Running'), 'Q0.3');
      D.lamp(c, th, 140, 60, 11, !!Q['Q0.2'], 'red', LL.t('Fault'), 'Q0.2');
      D.fault(c, th, st.fault);
    },
  };

  // ───────────────────────── filling & capping line ─────────────────────────
  P.capline = {
    id: 'capline', name: LL.t('Filling & capping line'), blurb: LL.t('Bottles move one pitch at a time. When a bottle stops at the filler, the bottle ahead stands at the capper: both stations work at the same time. Every bottle leaving must be full and capped.'),
    inputs: [
      { addr: 'I0.0', name: 'START', kind: 'pb', color: 'green' },
      { addr: 'I0.1', name: 'STOP', kind: 'pbnc', color: 'red' },
      { addr: 'I0.2', name: LL.t('Bottle at filler'), kind: 'sensor' },
      { addr: 'I0.3', name: LL.t('Bottle full'), kind: 'sensor' },
      { addr: 'I0.4', name: LL.t('Bottle at capper'), kind: 'sensor' },
      { addr: 'I0.5', name: LL.t('Capper up'), kind: 'sensor' },
      { addr: 'I0.6', name: LL.t('Capper down'), kind: 'sensor' },
    ],
    outputs: [
      { addr: 'Q0.0', name: LL.t('Conveyor'), color: 'green' },
      { addr: 'Q0.1', name: LL.t('Fill valve'), color: 'blue' },
      { addr: 'Q0.2', name: LL.t('Capper down'), color: 'amber' },
      { addr: 'Q0.3', name: LL.t('Capper twist'), color: 'green' },
      { addr: 'Q0.4', name: LL.t('Running lamp'), color: 'green' },
    ],
    actions: [],
    init() { return { b: [{ x: 0.15, l: 0, cap: 0 }], cz: 0, off: 0, ang: 0, good: 0, bad: 0, last: '', t: 0, fault: null }; },
    step(st, ctrl, Q, dt) {
      st.t += dt;
      const s = dt / 1000;
      const atF = st.b.find((b) => Math.abs(b.x - 0.4) < 0.012), atC = st.b.find((b) => Math.abs(b.x - 0.65) < 0.012);
      st.cz = clamp(st.cz + (Q['Q0.2'] ? 3 : -3) * s, 0, 1);
      if (Q['Q0.1']) { if (!atF) st.fault = st.fault || LL.t('Fill valve opened with no bottle: product spilled.'); else { atF.l += 0.5 * s; if (atF.l > 1.15) st.fault = st.fault || LL.t('Bottle overflowed.'); } }
      if (Q['Q0.0']) {
        if (Q['Q0.1'] && atF) st.fault = st.fault || LL.t('Conveyor moved while filling.');
        if (st.cz > 0.1) st.fault = st.fault || LL.t('Conveyor moved with the capper down: bottles smashed.');
        const v = 0.2 * s; st.off += v; st.b.forEach((b) => (b.x += v));
        st.b = st.b.filter((b) => { if (b.x > 1.03) { const ok = b.l >= 0.9 && b.cap >= 800; if (ok) st.good++; else { st.bad++; st.last = `${LL.t('Bad bottle:')} ${b.l < 0.9 ? 'under-filled ' : ''}${b.cap < 800 ? LL.t('not capped') : ''}`; } return false; } return true; });
        if (Math.min(...st.b.map((b) => b.x)) >= 0.25) st.b.push({ x: 0, l: 0, cap: 0 });
      }
      if (Q['Q0.3'] && st.cz > 0.97 && atC) { atC.cap += dt; if (atC.l < 0.9) st.fault = st.fault || LL.t('Capped an empty bottle.'); }
      if (Q['Q0.3']) st.ang += dt * 0.03;
      const o = devices(this, ctrl);
      o['I0.2'] = atF ? 1 : 0; o['I0.3'] = atF && atF.l >= 0.95 ? 1 : 0; o['I0.4'] = atC ? 1 : 0;
      o['I0.5'] = st.cz < 0.03 ? 1 : 0; o['I0.6'] = st.cz > 0.97 ? 1 : 0;
      return o;
    },
    draw(c, st, th, Q, I) {
      const x0 = 30, L = 580, y = 250;
      c.fillStyle = th.metalDark; D.rr(c, x0 - 10, y, L + 20, 18, 9); c.fill();
      c.strokeStyle = th.pipe; c.lineWidth = 2;
      for (let i = 0; i < 36; i++) { const xx = x0 + (((i / 36) + st.off) % 1) * L; c.beginPath(); c.moveTo(xx, y + 3); c.lineTo(xx - 5, y + 15); c.stroke(); }
      const fx = x0 + 0.4 * L, cx = x0 + 0.65 * L;
      c.fillStyle = th.metal; D.rr(c, fx - 34, 50, 68, 44, 6); c.fill(); D.text(c, LL.t('FILLER'), fx, 72, { size: 10, weight: 700, color: th.ink });
      c.fillStyle = Q['Q0.1'] ? th.blue : th.metalDark; c.fillRect(fx - 5, 94, 10, 50); if (Q['Q0.1']) { c.fillStyle = th.water; c.fillRect(fx - 2, 144, 4, 30); }
      c.fillStyle = th.metal; D.rr(c, cx - 34, 50, 68, 44, 6); c.fill(); D.text(c, LL.t('CAPPER'), cx, 72, { size: 10, weight: 700, color: th.ink });
      const ch = 94 + st.cz * 66;
      c.fillStyle = th.metalDark; c.fillRect(cx - 4, 94, 8, ch - 94);
      c.save(); c.translate(cx, ch + 6); c.rotate(st.ang); c.fillStyle = Q['Q0.3'] ? th.on : th.amber; D.rr(c, -14, -6, 28, 12, 3); c.fill(); c.restore();
      st.b.forEach((b) => {
        const bx = x0 + b.x * L, bw = 30, bh = 74;
        c.fillStyle = th.glass; D.rr(c, bx - bw / 2, y - bh, bw, bh, 7); c.fill();
        c.fillStyle = th.water; const lh = Math.min(1, b.l) * (bh - 14); D.rr(c, bx - bw / 2 + 3, y - lh - 3, bw - 6, lh, 4); c.fill();
        c.fillStyle = b.cap >= 800 ? th.red : th.metalDark; c.fillRect(bx - 7, y - bh - 8, 14, 8);
      });
      D.sensorDot(c, th, fx - 50, y - 24, !!I['I0.2'], 'I0.2', 'left');
      D.sensorDot(c, th, fx + 44, 116, !!I['I0.3'], LL.t('full I0.3'));
      D.sensorDot(c, th, cx + 50, y - 24, !!I['I0.4'], 'I0.4');
      D.sensorDot(c, th, cx + 44, 60, !!I['I0.5'], LL.t('up I0.5'));
      D.sensorDot(c, th, cx + 44, 82, !!I['I0.6'], LL.t('down I0.6'));
      D.text(c, 'good ' + st.good + '  bad ' + st.bad, 620, 300, { size: 12, mono: true, weight: 700, color: st.bad ? th.red : th.ink, align: 'right' });
      D.lamp(c, th, 50, 60, 10, !!Q['Q0.4'], 'green', LL.t('Running'), 'Q0.4');
      D.fault(c, th, st.fault);
    },
  };

  // ───────────────────────── palletizer ─────────────────────────
  P.palletizer = {
    id: 'palletizer', name: LL.t('Palletizer'), blurb: LL.t('Boxes arrive on the infeed. The box pusher forms rows of 3, the row pusher moves each row onto the pallet (2 rows = 1 layer), and the elevator lowers the pallet one layer. 3 layers make a full pallet.'),
    inputs: [
      { addr: 'I0.0', name: 'START', kind: 'pb', color: 'green' },
      { addr: 'I0.1', name: 'STOP', kind: 'pbnc', color: 'red' },
      { addr: 'I0.2', name: LL.t('Box at pusher'), kind: 'sensor' },
      { addr: 'I0.3', name: LL.t('Box pusher home'), kind: 'sensor' },
      { addr: 'I0.4', name: LL.t('Box pusher out'), kind: 'sensor' },
      { addr: 'I0.5', name: LL.t('Row pusher home'), kind: 'sensor' },
      { addr: 'I0.6', name: LL.t('Row pusher out'), kind: 'sensor' },
      { addr: 'I0.7', name: LL.t('Elevator at layer'), kind: 'sensor', note: LL.t('Index sensor: 1 when the pallet is at a layer height') },
      { addr: 'I1.0', name: LL.t('Pallet present'), kind: 'sensor' },
    ],
    outputs: [
      { addr: 'Q0.0', name: LL.t('Infeed conveyor'), color: 'green' },
      { addr: 'Q0.1', name: LL.t('Box pusher'), color: 'amber' },
      { addr: 'Q0.2', name: LL.t('Row pusher'), color: 'amber' },
      { addr: 'Q0.3', name: LL.t('Elevator down'), color: 'blue' },
      { addr: 'Q0.4', name: LL.t('Pallet out'), color: 'green' },
      { addr: 'Q0.5', name: LL.t('Pallet full lamp'), color: 'green' },
    ],
    actions: [],
    init() { return { q: [0.7, 0.45, 0.2], bp: 0, rp: 0, row: 0, rows: 0, layers: [], z: 0, pallet: true, px: 0, newT: 0, pallets: 0, bad: 0, last: '', off: 0, t: 0, fault: null }; },
    step(st, ctrl, Q, dt) {
      st.t += dt;
      const s = dt / 1000;
      // infeed
      if (Q['Q0.0']) {
        st.off += 0.25 * s;
        if (st.bp > 0.05 && st.q.some((x) => x > 0.88)) st.fault = st.fault || LL.t('A box jammed against the extended box pusher.');
        let lim = 1;
        st.q.sort((a, b) => b - a);
        st.q = st.q.map((x) => { const nx = Math.min(x + 0.25 * s, lim); lim = nx - 0.2; return nx; });
        if (!st.q.length || Math.min(...st.q) > 0.2) st.q.push(0);
      }
      const boxAt = st.q.some((x) => x >= 0.99);
      // box pusher
      if (Q['Q0.1'] && st.rp > 0.05) st.fault = st.fault || LL.t('Box pushed into the row pusher.');
      st.bp = clamp(st.bp + (Q['Q0.1'] ? 2 : -2) * s, 0, 1);
      if (st.bp > 0.97 && boxAt) { st.q = st.q.filter((x) => x < 0.99); st.row++; if (st.row > 3) st.fault = st.fault || LL.t('Row overfilled: a 4th box fell off the table.'); }
      // row pusher
      if (Q['Q0.2'] && st.bp > 0.05) st.fault = st.fault || LL.t('Row pusher moved with the box pusher out.');
      st.rp = clamp(st.rp + (Q['Q0.2'] ? 1 : -1) * s, 0, 1);
      if (st.rp > 0.97 && st.row > 0) {
        if (!st.pallet) st.fault = st.fault || LL.t('Row pushed with no pallet: boxes on the floor.');
        const L = Math.round(st.z);
        st.layers[L] = st.layers[L] || [];
        st.layers[L].push(st.row);
        if (st.layers[L].length > 2) st.fault = st.fault || LL.t('Layer overfilled: lower the elevator after 2 rows.');
        st.row = 0;
      }
      // elevator
      if (Q['Q0.3']) { if (st.rp > 0.05) st.fault = st.fault || LL.t('Elevator moved with the row pusher out.'); st.z += 0.5 * s; if (st.z > 3.05) st.fault = st.fault || LL.t('Elevator ran past the bottom.'); }
      // pallet out
      if (Q['Q0.4'] && st.pallet) {
        st.px += 0.5 * s;
        if (st.px >= 1) {
          st.pallet = false; st.px = 0;
          const ok = st.layers.length === 3 && st.layers.every((l) => l && l.length === 2 && l.every((r) => r === 3));
          if (ok) st.pallets++; else { st.bad++; st.last = `${LL.t('Bad pallet:')} ${st.layers.map((l) => (l || []).join('+')).join(' | ')}`; }
          st.layers = []; st.newT = 1500;
        }
      }
      if (!st.pallet && st.newT > 0) { st.newT -= dt; if (st.newT <= 0) { st.pallet = true; st.z = 0; } }
      const o = devices(this, ctrl);
      o['I0.2'] = boxAt ? 1 : 0; o['I0.3'] = st.bp < 0.03 ? 1 : 0; o['I0.4'] = st.bp > 0.97 ? 1 : 0;
      o['I0.5'] = st.rp < 0.03 ? 1 : 0; o['I0.6'] = st.rp > 0.97 ? 1 : 0;
      o['I0.7'] = Math.abs(st.z - Math.round(st.z)) < 0.02 ? 1 : 0; o['I1.0'] = st.pallet ? 1 : 0;
      return o;
    },
    draw(c, st, th, Q, I) {
      // infeed (left, horizontal)
      const ix = 20, iw = 260, iy = 120;
      c.fillStyle = th.metalDark; D.rr(c, ix, iy, iw, 16, 8); c.fill();
      st.q.forEach((x) => { c.fillStyle = th.box; D.rr(c, ix + x * (iw - 40), iy - 30, 36, 30, 3); c.fill(); });
      D.text(c, LL.t('infeed Q0.0'), ix, iy + 30, { size: 9, mono: true, color: Q['Q0.0'] ? th.on : th.muted, align: 'left' });
      // row table
      const tx = 300, ty = 80;
      c.fillStyle = th.panel2; D.rr(c, tx, ty, 140, 60, 6); c.fill(); c.strokeStyle = th.line; c.stroke();
      for (let i = 0; i < st.row; i++) { c.fillStyle = th.box; D.rr(c, tx + 6 + i * 44, ty + 12, 40, 36, 3); c.fill(); }
      c.fillStyle = Q['Q0.1'] ? th.amber : th.metal; c.fillRect(tx - 30 + st.bp * 20, ty + 20, 24, 20);
      D.text(c, LL.t('box pusher'), tx + 70, ty + 74, { size: 9, mono: true, color: th.muted });
      c.fillStyle = Q['Q0.2'] ? th.amber : th.metal; c.fillRect(tx, ty - 22 + st.rp * 30, 140, 10);
      D.text(c, 'row pusher', tx + 70, ty - 30, { size: 9, mono: true, color: th.muted });
      // pallet (side view)
      const pxx = 300 + st.px * 300, py = 200 + Math.min(3, st.z) * 18;
      if (st.pallet) {
        c.fillStyle = th.wall; c.fillRect(pxx, py + 60, 150, 14);
        st.layers.forEach((l, li) => (l || []).forEach((r, ri) => { for (let k = 0; k < r; k++) { c.fillStyle = th.box; D.rr(c, pxx + 4 + ri * 72 + k * 22, py + 40 - li * 22, 20, 20, 2); c.fill(); } }));
      }
      D.text(c, `${LL.tf('layer {0}/3', Math.min(3, Math.round(st.z)))}`, 520, 120, { size: 12, mono: true, weight: 700, color: th.ink });
      D.sensorDot(c, th, 600, 150, !!I['I0.7'], LL.t('at layer I0.7'), 'left');
      D.sensorDot(c, th, 600, 172, !!I['I1.0'], LL.t('pallet I1.0'), 'left');
      D.text(c, `${LL.tf('pallets {0}  bad', st.pallets)} ${st.bad}`, 620, 310, { size: 12, mono: true, weight: 700, color: st.bad ? th.red : th.ink, align: 'right' });
      D.lamp(c, th, 40, 40, 10, !!Q['Q0.5'], 'green', LL.t('Full'), 'Q0.5');
      D.fault(c, th, st.fault);
    },
  };

  // ───────────────────────── pick & place handling station ─────────────────────────
  // X axis: rodless cylinder with a 5/3 closed-centre valve (Q0.1 right, Q0.2 left, both off = stop where it is).
  // Z axis: double-acting cylinder with a bistable 5/2 valve (Q0.3 down coil, Q0.4 up coil: the valve remembers).
  // Ejector: spring-return cylinder (Q0.0). Vacuum gripper (Q0.5) with vacuum switch (I1.5).
  const PP_X = [0, 1, 2];   // stations: 0 pickup, 1 reject chute, 2 conveyor
  const PP_PATTERN = ['M', 'M', 'P', 'M', 'P', 'M'];
  P.pickplace = {
    id: 'pickplace', name: LL.t('Pick & place station'), blurb: LL.t('An ejector pushes parts out of a magazine. A gantry with a vacuum gripper picks them up and puts metal parts on the conveyor and plastic parts into the reject chute. The axis stops wherever its station sensor tells you.'),
    inputs: [
      { addr: 'I0.0', name: 'START', kind: 'pb', color: 'green' },
      { addr: 'I0.1', name: 'STOP', kind: 'pbnc', color: 'red' },
      { addr: 'I0.2', name: 'RESET', kind: 'pb', color: 'black' },
      { addr: 'I0.3', name: LL.t('A0 ejector home'), kind: 'sensor' },
      { addr: 'I0.4', name: LL.t('A1 ejector out'), kind: 'sensor' },
      { addr: 'I0.5', name: LL.t('Part at pickup'), kind: 'sensor' },
      { addr: 'I0.6', name: LL.t('Magazine has parts'), kind: 'sensor' },
      { addr: 'I0.7', name: LL.t('Metal part'), kind: 'sensor', note: LL.t('Inductive sensor at the pickup: 1 = the part there is metal. Only valid while the part sits at the pickup.') },
      { addr: 'I1.0', name: LL.t('X at pickup'), kind: 'sensor' },
      { addr: 'I1.1', name: LL.t('X at chute'), kind: 'sensor' },
      { addr: 'I1.2', name: LL.t('X at conveyor'), kind: 'sensor' },
      { addr: 'I1.3', name: LL.t('Z up'), kind: 'sensor' },
      { addr: 'I1.4', name: LL.t('Z down'), kind: 'sensor' },
      { addr: 'I1.5', name: LL.t('Vacuum OK'), kind: 'sensor', note: LL.t('Vacuum switch: 1 = a part is held by the suction cup') },
      { addr: 'I1.6', name: LL.t('Conveyor place free'), kind: 'sensor', note: LL.t('Photo-eye at the place position: 1 = free') },
      { addr: 'I1.7', name: LL.t('Step mode'), kind: 'sw' },
    ],
    outputs: [
      { addr: 'Q0.0', name: LL.t('Ejector valve'), color: 'blue' },
      { addr: 'Q0.1', name: LL.t('X right'), color: 'green' },
      { addr: 'Q0.2', name: LL.t('X left'), color: 'green' },
      { addr: 'Q0.3', name: LL.t('Z down coil'), color: 'blue' },
      { addr: 'Q0.4', name: LL.t('Z up coil'), color: 'blue' },
      { addr: 'Q0.5', name: LL.t('Vacuum'), color: 'red' },
      { addr: 'Q0.6', name: LL.t('Conveyor motor'), color: 'green' },
      { addr: 'Q0.7', name: LL.t('Green lamp (running)'), color: 'green' },
      { addr: 'Q1.0', name: LL.t('Red lamp (alarm)'), color: 'red' },
      { addr: 'Q1.1', name: LL.t('Amber lamp (no parts)'), color: 'amber' },
    ],
    actions: [
      { id: 'refill', label: LL.t('Refill magazine (6 parts)'), run(st) { st.mag = st.mag.concat(PP_PATTERN); } },
      { id: 'addM', label: LL.t('Add a metal part to the magazine'), run(st) { st.mag.push('M'); } },
      { id: 'addP', label: LL.t('Add a plastic part to the magazine'), run(st) { st.mag.push('P'); } },
      { id: 'empty', label: LL.t('Empty the magazine'), run(st) { st.mag = []; } },
      { id: 'putM', label: LL.t('Put a metal part at the pickup'), run(st) { if (!st.pick && !(st.z > 0.3 && st.x < 0.05)) st.pick = 'M'; } },
      { id: 'putP', label: LL.t('Put a plastic part at the pickup'), run(st) { if (!st.pick && !(st.z > 0.3 && st.x < 0.05)) st.pick = 'P'; } },
      { id: 'take', label: LL.t('Take the part from the pickup'), run(st) { st.pick = null; } },
      { id: 'jamA', label: LL.t('Jam the magazine'), toggle: true, run(st) { st.jamA = !st.jamA; } },
      { id: 'jamX', label: LL.t('Jam the X axis'), toggle: true, run(st) { st.jamX = !st.jamX; } },
      { id: 'jamConv', label: LL.t('Block the conveyor'), toggle: true, run(st) { st.jamConv = !st.jamConv; } },
      { id: 'powercut', label: LL.t('Power cut mid-cycle (gripper down at the chute)'), run(st) { if (!st.held) { st.x = 1; st.z = 1; st.zv = 1; } } },
      { id: 'between', label: LL.t('Stopped between stations'), run(st) { if (!st.held && st.z < 0.05) st.x = 1.5; } },
    ],
    init() { return { x: 0, z: 0, zv: 0, a: 0, mag: PP_PATTERN.slice(), pick: null, held: null, grip: 0, pushed: false, conv: [], onConv: 0, chute: 0, chuteList: [], good: 0, wrong: 0, out: 0, jamA: false, jamX: false, jamConv: false, t: 0, fault: null, last: '' }; },
    step(st, ctrl, Q, dt) {
      st.t += dt;
      const s = dt / 1000;
      const near = (k) => Math.abs(st.x - k) < 0.02;
      const station = () => PP_X.find((k) => Math.abs(st.x - k) < 0.03);
      if (!st.fault) {
        // ejector (spring return)
        const aMax = st.jamA && st.mag.length ? 0.45 : 1;
        st.a = clamp(st.a + (Q['Q0.0'] ? 1.25 : -1.25) * s, 0, aMax);
        if (st.a > 0.97 && !st.pushed && st.mag.length) {
          st.pushed = true;
          if (st.pick) st.fault = LL.t('The ejector pushed a part into the occupied pickup: jam!');
          else if (st.x < 0.1 && st.z > 0.3) st.fault = LL.t('The ejector pushed a part into the lowered gripper.');
          else st.pick = st.mag.shift();
        }
        if (st.a < 0.03) st.pushed = false;
        // X axis: 5/3 closed centre
        const R = Q['Q0.1'], L = Q['Q0.2'];
        if (R && L) st.fault = LL.t('X right and X left were on together.');
        else if ((R && st.x < 2) || (L && st.x > 0)) {
          if (st.z > 0.05) st.fault = LL.t('The axis moved with the gripper down: crash! Always wait for "Z up" before moving X.');
          else if (!st.jamX) st.x = clamp(st.x + (R ? 0.8 : -0.8) * s, 0, 2);
        }
        // Z axis: bistable valve remembers the last coil
        const Dn = Q['Q0.3'], Up = Q['Q0.4'];
        if (Dn && Up) st.fault = LL.t('Both coils of the bistable Z valve were on together. Switch on only one coil at a time.');
        if (Dn && !Up) st.zv = 1;
        if (Up && !Dn) st.zv = 0;
        if (!st.fault) {
          if (st.zv && station() === undefined && st.z < 0.05) st.fault = LL.t('The gripper was lowered between two stations.');
          st.z = clamp(st.z + (st.zv ? 1.6 : -1.6) * s, 0, 1);
        }
        // vacuum gripper
        if (Q['Q0.5']) {
          if (!st.held && st.z > 0.97 && near(0) && st.pick) { st.grip += dt; if (st.grip >= 150) { st.held = st.pick; st.pick = null; st.grip = 0; } }
        } else {
          st.grip = 0;
          if (st.held) {
            const k = station();
            if (st.z < 0.95 || k === undefined) st.fault = LL.t('The vacuum was switched off in mid-air: the part fell!');
            else if (k === 0) { if (st.pick) st.fault = LL.t('Part put down on top of another part.'); else st.pick = st.held; }
            else if (k === 1) { st.chute++; st.chuteList.push(st.held); if (st.held === 'P') st.good++; else { st.wrong++; st.last = LL.t('A metal part went into the reject chute.'); } }
            else {
              if (st.conv.some((p) => p.p < 0.25)) st.fault = LL.t('Part put down on top of another part on the conveyor.');
              else { st.conv.push({ p: 0, k: st.held }); st.onConv++; if (st.held === 'M') st.good++; else { st.wrong++; st.last = LL.t('A plastic part went onto the conveyor.'); } }
            }
            st.held = null;
          }
        }
        if (st.held && st.z < 0.97 && st.zv && Math.abs(st.x) < 0.03 && st.pick) st.fault = st.fault || LL.t('Part put down on top of another part.');
        // conveyor
        if (Q['Q0.6'] && !st.jamConv) st.conv.forEach((p) => (p.p += 0.6 * s));
        if (Q['Q0.6'] && st.z > 0.5 && near(2)) st.fault = st.fault || LL.t('The conveyor ran while the gripper was down on it.');
        const before = st.conv.length;
        st.conv = st.conv.filter((p) => p.p < 1);
        st.out += before - st.conv.length;
      }
      const o = devices(this, ctrl);
      o['I0.3'] = st.a < 0.03 ? 1 : 0; o['I0.4'] = st.a > 0.97 ? 1 : 0;
      o['I0.5'] = st.pick ? 1 : 0; o['I0.6'] = st.mag.length ? 1 : 0; o['I0.7'] = st.pick === 'M' ? 1 : 0;
      o['I1.0'] = near(0) ? 1 : 0; o['I1.1'] = near(1) ? 1 : 0; o['I1.2'] = near(2) ? 1 : 0;
      o['I1.3'] = st.z < 0.03 ? 1 : 0; o['I1.4'] = st.z > 0.97 ? 1 : 0;
      o['I1.5'] = st.held && Q['Q0.5'] ? 1 : 0;
      o['I1.6'] = st.conv.some((p) => p.p < 0.25) ? 0 : 1;
      return o;
    },
    draw(c, st, th, Q, I) {
      const PX = (x) => 150 + x * 170, beamY = 52, table = 236;
      const part = (x, y, k) => {
        c.fillStyle = k === 'M' ? '#9aa6b2' : '#e8833a'; D.rr(c, x - 19, y, 38, 22, 4); c.fill();
        c.fillStyle = k === 'M' ? 'rgba(255,255,255,.45)' : 'rgba(255,255,255,.25)'; c.fillRect(x - 15, y + 4, 30, 4);
        D.text(c, k === 'M' ? 'Fe' : 'PL', x, y + 15, { size: 8, mono: true, weight: 700, color: '#1d232a' });
      };
      // floor and frame
      c.fillStyle = th.ground; c.fillRect(0, 296, 640, 8);
      c.fillStyle = th.metalDark; c.fillRect(36, beamY - 8, 530, 14); c.fillRect(40, beamY, 8, 244); c.fillRect(554, beamY, 8, table - beamY);
      // station sensors on the beam
      [['pickup', 'I1.0'], ['chute', 'I1.1'], ['conveyor', 'I1.2']].forEach(([n, a], k) => { D.text(c, n, PX(k), 12, { size: 9, mono: true, weight: 700, color: th.muted }); D.sensorDot(c, th, PX(k) - 14, beamY - 22, !!I[a], a); });
      // magazine + ejector
      c.fillStyle = th.glass; c.fillRect(60, 92, 40, table - 92 - 2); c.strokeStyle = th.metalDark; c.lineWidth = 2; c.strokeRect(60, 92, 40, table - 92 - 2);
      st.mag.slice(0, 6).forEach((k, i) => part(80, table - 24 - i * 23, k));
      if (st.mag.length > 6) D.text(c, '+' + (st.mag.length - 6), 80, 84, { size: 10, mono: true, weight: 700, color: th.ink });
      c.fillStyle = th.panel2; c.fillRect(52, table, 130, 10);
      c.fillStyle = Q['Q0.0'] ? th.blue : th.metal; D.rr(c, 4, table - 28, 46, 24, 4); c.fill();
      c.fillStyle = th.metalDark; c.fillRect(50, table - 20, 4 + st.a * 60, 8);
      D.sensorDot(c, th, 14, table + 18, !!I['I0.3'], 'A0'); D.sensorDot(c, th, 14, table + 36, !!I['I0.4'], 'A1');
      // pickup table
      c.fillStyle = th.metal; c.fillRect(PX(0) - 26, table, 52, 10);
      if (st.pick) part(PX(0), table - 22, st.pick);
      D.sensorDot(c, th, PX(0) - 10, table + 24, !!I['I0.5'], 'part'); D.sensorDot(c, th, PX(0) - 10, table + 42, !!I['I0.7'], 'metal');
      // reject chute
      c.fillStyle = th.metal; c.beginPath(); c.moveTo(PX(1) - 30, table); c.lineTo(PX(1) + 30, table); c.lineTo(PX(1) + 18, 290); c.lineTo(PX(1) - 18, 290); c.closePath(); c.fill();
      c.fillStyle = th.inside || th.panel2; c.fillRect(PX(1) - 16, table + 4, 32, 50);
      st.chuteList.slice(-2).forEach((k, i) => part(PX(1), 266 - i * 24, k));
      D.text(c, 'reject ' + st.chute, PX(1) + 40, table + 40, { size: 10, mono: true, weight: 700, color: th.ink, align: 'left' });
      // conveyor
      c.fillStyle = th.metalDark; D.rr(c, PX(2) - 36, table, 150, 14, 7); c.fill();
      if (Q['Q0.6']) { c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 2; c.setLineDash([6, 8]); c.lineDashOffset = -st.t * 0.03; c.beginPath(); c.moveTo(PX(2) - 30, table + 7); c.lineTo(PX(2) + 108, table + 7); c.stroke(); c.setLineDash([]); }
      st.conv.forEach((p) => part(PX(2) + p.p * 100, table - 22, p.k));
      D.sensorDot(c, th, PX(2) - 26, table + 28, !I['I1.6'], LL.t('place I1.6'));
      D.text(c, 'out ' + st.out, PX(2) + 112, table + 28, { size: 10, mono: true, weight: 700, color: th.ink, align: 'right' });
      // carriage + Z cylinder + gripper
      const cx = PX(st.x);
      c.fillStyle = (Q['Q0.1'] || Q['Q0.2']) ? th.amber : th.metal; D.rr(c, cx - 30, beamY - 12, 60, 24, 5); c.fill();
      D.text(c, Q['Q0.1'] ? '▶' : Q['Q0.2'] ? '◀' : '■', cx, beamY, { size: 11, weight: 700, color: th.ink });
      c.fillStyle = th.metal; D.rr(c, cx - 12, beamY + 12, 24, 54, 4); c.fill();
      const gy = beamY + 66 + st.z * (table - 22 - 16 - beamY - 66);
      c.fillStyle = th.metalDark; c.fillRect(cx - 4, beamY + 60, 8, gy - beamY - 60);
      c.fillStyle = Q['Q0.5'] ? th.red : th.metalDark; D.rr(c, cx - 22, gy, 44, 16, 4); c.fill();
      if (st.held) part(cx, gy + 16, st.held);
      // bistable Z valve on the carriage: two coils and the remembered position
      c.fillStyle = Q['Q0.3'] ? th.blue : th.lampOff; c.fillRect(cx + 15, beamY + 18, 9, 9);
      c.fillStyle = Q['Q0.4'] ? th.blue : th.lampOff; c.fillRect(cx + 15, beamY + 31, 9, 9);
      D.text(c, st.zv ? '▼' : '▲', cx + 32, beamY + 30, { size: 10, weight: 700, color: th.muted });
      // side panel: Z, vacuum, lamps, counters
      D.sensorDot(c, th, 626, 80, !!I['I1.3'], LL.t('Z up'), 'left'); D.sensorDot(c, th, 626, 98, !!I['I1.4'], LL.t('Z down'), 'left'); D.sensorDot(c, th, 626, 116, !!I['I1.5'], 'vacuum', 'left');
      D.lamp(c, th, 584, 150, 6, !!Q['Q0.7'], 'green'); D.lamp(c, th, 604, 150, 6, !!Q['Q1.0'], 'red'); D.lamp(c, th, 624, 150, 6, !!Q['Q1.1'], 'amber');
      D.text(c, 'good ' + st.good, 632, 176, { size: 10, mono: true, weight: 700, color: th.ink, align: 'right' });
      D.text(c, 'wrong ' + st.wrong, 632, 192, { size: 10, mono: true, weight: 700, color: st.wrong ? th.red : th.ink, align: 'right' });
      if (I['I1.7']) D.text(c, LL.t('STEP MODE'), 632, 210, { size: 10, mono: true, weight: 700, color: th.amber, align: 'right' });
      D.fault(c, th, st.fault);
    },
  };

  // ───────────────────────── flexible fixture station (2 tools, barcode, HMI) ─────────────────────────
  const TOOLS = {
    A: { name: LL.t('Tool A'), code: 1001, n: 3, groups: [[0], [1], [2]], unclamp: 'reverse', procT: 2000, color: '#5b8def' },
    B: { name: LL.t('Tool B'), code: 2002, n: 6, groups: [[0, 1], [2, 3], [4, 5]], unclamp: 'together', procT: 3000, color: '#3fae6b' },
    C: { name: LL.t('Tool C'), code: 4004, n: 4, groups: [[0, 1], [2], [3]], unclamp: 'together', procT: 1500, color: '#e08a2c' },
    X: { name: LL.t('Tool X'), code: 3003, n: 3, groups: [[0], [1], [2]], unclamp: 'reverse', procT: 2000, color: '#9b6bd6' },
  };
  const HMI_MSG = ['', LL.t('Insert a tool'), LL.t('Reading tool barcode…'), LL.t('Tool A ready: load part, START'), LL.t('Tool B ready: load part, START'), LL.t('Clamping…'), LL.t('Processing…'), LL.t('Unclamping…'), LL.t('Remove the part'), LL.t('ALARM: press RESET'), LL.t('MANUAL: use the clamp keys'), LL.t('Not home: RESET = go home'), LL.t('Changeover: fit Tool A'), LL.t('Changeover: fit Tool B'), LL.t('Changeover: fit Tool C'), LL.t('Tool C ready: load part, START'), LL.t('Order list complete'), 'Machine OFF'];
  const HMI_ALM = ['', LL.t('Barcode not readable'), LL.t('Unknown tool code'), LL.t('Clamp did not close in time'), LL.t('STOP pressed'), LL.t('Tool removed during cycle'), LL.t('Wrong tool for this order'), LL.t('Mode changed during cycle')];
  LL.FIXTURE = { TOOLS, HMI_MSG, HMI_ALM };
  P.fixture = {
    id: 'fixture', name: LL.t('Flexible fixture station (3 tools)'), blurb: LL.t('One station, interchangeable tools identified by barcode. Tool A has 3 clamps, Tool B has 6, Tool C has 4, each with its own clamp sequence and process time. Mode selector OFF / MAN / AUTO, and a small HMI that shows the messages your program selects in MW20–MW32.'),
    hmi: ['MW20', 'MW21', 'MW22', 'MW24', 'MW25', 'MW26', 'MW27', 'MW30', 'MW31', 'MW32'],
    hmiButtons(st, I) {
      const b = [{ x: 414, y: 280, w: 64, h: 32, addr: 'I0.0', label: 'START' }, { x: 484, y: 280, w: 64, h: 32, addr: 'I0.2', label: 'RESET' }, { x: 554, y: 280, w: 64, h: 32, addr: 'I3.7', label: 'C/O' }];
      if (I && I['I4.0']) { for (let i = 0; i < 6; i++) b.push({ x: 414 + i * 34, y: 170, w: 30, h: 26, addr: 'I3.' + i, label: 'C' + (i + 1) }); b.push({ x: 414, y: 202, w: 98, h: 26, addr: 'I3.6', label: LL.t('SCREW (hold)') }); }
      return b;
    },
    inputs: [
      { addr: 'I0.0', name: 'HMI START', kind: 'pb', color: 'green' },
      { addr: 'I0.1', name: 'STOP', kind: 'pbnc', color: 'red' },
      { addr: 'I0.2', name: 'HMI RESET', kind: 'pb', color: 'black' },
      { addr: 'I0.3', name: LL.t('Part present'), kind: 'sensor' },
      { addr: 'I0.4', name: LL.t('Tool present'), kind: 'sensor', note: LL.t('Tool docked and locked') },
      { addr: 'I0.5', name: LL.t('Scanner read OK'), kind: 'sensor', note: LL.t('Valid while the trigger is on') },
      { addr: 'I0.6', name: LL.t('Scanner no read'), kind: 'sensor', note: LL.t('Valid while the trigger is on') },
      { addr: 'AIW2', name: LL.t('Barcode value'), kind: 'sensor', note: LL.t('%IW2: the code read from the tool label (1001 = Tool A, 2002 = Tool B, 4004 = Tool C)') },
      ...[0, 1, 2, 3, 4, 5].map((i) => ({ addr: 'I1.' + i, name: `${LL.tf('Clamp {0} closed', i + 1)}`, kind: 'sensor' })),
      ...[0, 1, 2, 3, 4, 5].map((i) => ({ addr: 'I2.' + i, name: `${LL.tf('Clamp {0} open', i + 1)}`, kind: 'sensor' })),
      { addr: 'I4.0', addr2: 'I4.1', name: 'Mode', kind: 'sel3', labels: ['OFF', 'MAN', 'AUTO'], def: 2 },
      ...[0, 1, 2, 3, 4, 5].map((i) => ({ addr: 'I3.' + i, name: `${LL.t('HMI clamp')} ${i + 1}`, kind: 'pb', color: 'black', group: 'hmi' })),
      { addr: 'I3.6', name: LL.t('HMI screw (hold)'), kind: 'pb', color: 'black', group: 'hmi' },
      { addr: 'I3.7', name: LL.t('HMI changeover'), kind: 'pb', color: 'black', group: 'hmi' },
    ],
    outputs: [
      ...[0, 1, 2, 3, 4, 5].map((i) => ({ addr: 'Q0.' + i, name: `${LL.tf('Clamp {0} valve', i + 1)}`, color: 'blue' })),
      { addr: 'Q0.6', name: LL.t('Process (screwdriver)'), color: 'amber' },
      { addr: 'Q0.7', name: LL.t('Scanner trigger'), color: 'red' },
      { addr: 'Q1.0', name: LL.t('Green lamp (ready)'), color: 'green' },
      { addr: 'Q1.1', name: LL.t('Red lamp (alarm)'), color: 'red' },
      { addr: 'Q1.2', name: LL.t('Amber lamp (operator)'), color: 'amber' },
    ],
    actions: [
      { id: 'toolA', label: LL.t('Change to Tool A'), run(st) { st.change('A', false); } },
      { id: 'toolB', label: LL.t('Change to Tool B'), run(st) { st.change('B', false); } },
      { id: 'toolC', label: LL.t('Change to Tool C'), run(st) { st.change('C', false); } },
      { id: 'toolX', label: LL.t('Unknown tool'), run(st) { st.change('X', false); } },
      { id: 'toolBad', label: LL.t('Tool A, damaged label'), run(st) { st.change('A', true); } },
      { id: 'load', label: LL.t('Load part'), run(st) { if (st.tool && !st.part) { st.part = true; st.cyc = { closeOn: {}, closedAt: {}, openOff: {}, openAt: {}, proc: 0, procOk: true, orderOk: null }; } } },
      { id: 'remove', label: LL.t('Remove part'), run(st) { st.removeReq = true; } },
      { id: 'jam', label: LL.t('Jam clamp 2'), toggle: true, run(st) { st.jam = !st.jam; } },
    ],
    init() {
      const st = { tool: { type: 'A', bad: false }, next: null, chg: 0, part: false, pos: [0, 0, 0, 0, 0, 0], prevV: [0, 0, 0, 0, 0, 0], scanT: 0, result: null, code: 0, prevTrig: 0, jam: false, cyc: null, removeReq: false, goodA: 0, goodB: 0, goodC: 0, bad: 0, last: '', proc: 0, t: 0, fault: null };
      st.change = (type, bad) => {
        if (st.pos.some((p) => p > 0.05)) { st.fault = st.fault || LL.t('Tool removed while clamps were closed.'); return; }
        if (st.part) { st.fault = st.fault || LL.t('Remove the part before changing the tool.'); return; }
        st.tool = null; st.next = { type, bad }; st.chg = 1500;
      };
      return st;
    },
    step(st, ctrl, Q, dt) {
      st.t += dt;
      const s = dt / 1000;
      if (st.chg > 0) { st.chg -= dt; if (st.chg <= 0) { st.tool = st.next; st.next = null; } }
      const T = st.tool ? TOOLS[st.tool.type] : null;
      const n = T ? T.n : 0;
      // clamps
      for (let i = 0; i < 6; i++) {
        const v = Q['Q0.' + i] ? 1 : 0;
        if (v && i >= n) st.fault = st.fault || (T ? `${(T.name)} ${LL.tf('has no clamp {0}: the valve blew air into an open port. Only drive the clamps the tool has.', i + 1)}` : LL.t('Clamp valve on with no tool fitted.'));
        const canClose = !(st.jam && i === 1);
        if (i < n) st.pos[i] = clamp(st.pos[i] + (v ? (canClose ? 4 : 0.3) : -4) * s, 0, canClose ? 1 : 0.4);
        if (st.cyc && v && !st.prevV[i]) st.cyc.closeOn[i] = st.cyc.closeOn[i] == null ? st.t : st.cyc.closeOn[i];
        if (st.cyc && !v && st.prevV[i]) st.cyc.openOff[i] = st.t;
        if (st.cyc && st.pos[i] > 0.97 && st.cyc.closedAt[i] == null) st.cyc.closedAt[i] = st.t;
        if (st.cyc && st.cyc.openOff[i] != null && st.pos[i] < 0.03 && st.cyc.openAt[i] == null) st.cyc.openAt[i] = st.t;
        st.prevV[i] = v;
      }
      // scanner
      const trig = Q['Q0.7'] ? 1 : 0;
      if (trig && !st.prevTrig) { st.scanT = 300; st.result = null; }
      if (trig && st.scanT > 0) { st.scanT -= dt; if (st.scanT <= 0) { if (st.tool && !st.tool.bad) { st.result = 'ok'; st.code = T.code; } else { st.result = 'fail'; st.code = 0; } } }
      if (!trig) st.result = null;
      st.prevTrig = trig;
      // process
      if (Q['Q0.6']) {
        if (!st.part) st.fault = st.fault || LL.t('The screwdriver ran with no part in the fixture.');
        else if (!T) st.fault = st.fault || LL.t('Process ran with no tool.');
        else {
          const allClosed = [...Array(n).keys()].every((i) => st.pos[i] > 0.97);
          if (!allClosed) st.cyc.procOk = false;
          if (st.cyc.orderOk == null) {
            let ok = true;
            T.groups.forEach((g, k) => {
              const on = g.map((i) => st.cyc.closeOn[i]);
              if (on.some((x) => x == null)) ok = false;
              else if (Math.max(...on) - Math.min(...on) > 60) ok = false;
              if (k > 0 && ok) { const prevClosed = Math.max(...T.groups[k - 1].map((i) => st.cyc.closedAt[i] || Infinity)); if (Math.min(...on) < prevClosed - 15) ok = false; }
            });
            st.cyc.orderOk = ok;
          }
          st.cyc.proc += dt;
        }
      }
      // part removal → grade
      if (st.removeReq) {
        st.removeReq = false;
        if (st.part) {
          if (st.pos.some((p) => p > 0.05)) st.fault = st.fault || LL.t('Part pulled out of closed clamps.');
          else if (st.cyc) {
            const why = [];
            if (!T) why.push(LL.t('no tool'));
            else {
              if (st.cyc.orderOk !== true) why.push(LL.t('wrong clamp order'));
              if (!st.cyc.procOk) why.push(LL.t('processed with a clamp open'));
              if (st.cyc.proc < T.procT - 50 || st.cyc.proc > T.procT + 600) why.push(`${LL.tf('process {0} s instead of {1} s', (st.cyc.proc / 1000).toFixed(1), T.procT / 1000)}`);
              const off = [...Array(n).keys()].map((i) => st.cyc.openOff[i]);
              if (off.some((x) => x == null)) why.push(LL.t('not unclamped'));
              else if (T.unclamp === 'together') { if (Math.max(...off) - Math.min(...off) > 60) why.push(LL.t('clamps not released together')); }
              else for (let i = n - 1; i > 0; i--) if (off[i - 1] < (st.cyc.openAt[i] || Infinity) - 15) why.push(`${LL.t('unclamp order should be')} ${[...Array(n).keys()].reverse().map((x) => x + 1).join(' → ')}`);
            }
            if (why.length) { st.bad++; st.last = `${LL.t('Bad part:')} ${[...new Set(why)].join(', ')}`; }
            else { st['good' + st.tool.type] = (st['good' + st.tool.type] || 0) + 1; st.last = `${LL.tf('Good part ({0})', T.name)}`; }
          }
          st.part = false; st.cyc = null;
        }
      }
      if (Q['Q0.6']) st.proc += dt;
      const o = devices(this, ctrl);
      o['I0.3'] = st.part ? 1 : 0; o['I0.4'] = st.tool ? 1 : 0;
      o['I0.5'] = trig && st.result === 'ok' ? 1 : 0; o['I0.6'] = trig && st.result === 'fail' ? 1 : 0;
      o['AIW2'] = st.code;
      for (let i = 0; i < 6; i++) { o['I1.' + i] = i < n && st.pos[i] > 0.97 ? 1 : 0; o['I2.' + i] = i < n && st.pos[i] < 0.03 ? 1 : 0; }
      return o;
    },
    draw(c, st, th, Q, I) {
      const T = st.tool ? TOOLS[st.tool.type] : null;
      // base
      c.fillStyle = th.metalDark; D.rr(c, 20, 50, 350, 270, 12); c.fill();
      if (T) {
        c.fillStyle = T.color; c.globalAlpha = 0.85; D.rr(c, 34, 64, 322, 242, 10); c.fill(); c.globalAlpha = 1;
        D.text(c, T.name.toUpperCase() + ' · ' + T.n + ' CLAMPS', 196, 82, { size: 12, weight: 800, color: '#fff' });
        // barcode label
        c.fillStyle = '#fff'; D.rr(c, 44, 270, 120, 30, 4); c.fill();
        c.fillStyle = '#111'; const bars = String(T.code) + 'X7'; for (let i = 0; i < 26; i++) { const w = ((bars.charCodeAt(i % bars.length) + i) % 3) + 1; c.fillRect(50 + i * 4, 274, w, 16); }
        D.text(c, String(T.code), 104, 296, { size: 8, mono: true, color: '#111' });
        if (st.tool.bad) { c.strokeStyle = '#a02a22'; c.lineWidth = 3; c.beginPath(); c.moveTo(48, 272); c.lineTo(150, 298); c.moveTo(60, 298); c.lineTo(140, 274); c.stroke(); }
      } else D.text(c, st.chg > 0 ? LL.t('Tool change…') : LL.t('No tool'), 196, 185, { size: 16, weight: 700, color: th.lampOff });
      // scanner
      c.fillStyle = th.bezel; D.rr(c, 6, 252, 22, 40, 4); c.fill();
      if (Q['Q0.7']) { c.strokeStyle = 'rgba(239,68,68,.85)'; c.lineWidth = 2; c.beginPath(); c.moveTo(28, 272); c.lineTo(104, 285); c.stroke(); }
      // part
      if (st.part) { c.fillStyle = th.box; D.rr(c, 90, 140, 212, 90, 6); c.fill(); c.strokeStyle = th.boxEdge; c.lineWidth = 2; c.stroke(); }
      // clamps
      const pos = (i) => [104 + (i % 3) * 92, i < 3 ? 118 : 252];
      for (let i = 0; i < 6; i++) {
        const [x, y] = pos(i), fitted = T && i < T.n;
        if (!fitted) { c.strokeStyle = 'rgba(255,255,255,.35)'; c.setLineDash([3, 3]); c.strokeRect(x - 16, y - 12, 32, 24); c.setLineDash([]); continue; }
        c.fillStyle = th.bezel; D.rr(c, x - 16, y - 12, 32, 24, 4); c.fill();
        const arm = st.pos[i];
        c.save(); c.translate(x, y + (i < 3 ? 10 : -10)); c.rotate((i < 3 ? 1 : -1) * (1 - arm) * 1.2);
        c.fillStyle = Q['Q0.' + i] ? '#e9a100' : '#b3b9b5'; c.fillRect(-4, 0, 8, (i < 3 ? 1 : -1) * 26); c.restore();
        D.text(c, String(i + 1), x, y, { size: 11, weight: 800, color: '#fff' });
        c.fillStyle = I['I1.' + i] ? th.red : th.lampOff; c.beginPath(); c.arc(x + 22, y - 6, 4, 0, 7); c.fill();
        c.fillStyle = I['I2.' + i] ? th.green : th.lampOff; c.beginPath(); c.arc(x + 22, y + 6, 4, 0, 7); c.fill();
      }
      if (Q['Q0.6']) { c.fillStyle = 'rgba(250,204,21,.9)'; for (let k = 0; k < 8; k++) { const a = k * 0.785 + st.t / 120; c.beginPath(); c.arc(196 + Math.cos(a) * 18, 185 + Math.sin(a) * 18, 3, 0, 7); c.fill(); } }
      // tower lamp
      [['Q1.1', 'red'], ['Q1.2', 'amber'], ['Q1.0', 'green']].forEach(([a, col], k) => D.lamp(c, th, 386, 70 + k * 30, 9, !!Q[a], col));
      c.fillStyle = th.metalDark; c.fillRect(383, 150, 6, 50);
      // HMI
      const hx = 404, hy = 34, hw = 226, hh = 292;
      c.fillStyle = th.bezel; D.rr(c, hx, hy, hw, hh, 12); c.fill();
      c.fillStyle = '#0f2233'; D.rr(c, hx + 10, hy + 10, hw - 20, hh - 64, 6); c.fill();
      const txt = (s2, y, o) => D.text(c, s2, hx + 20, y, Object.assign({ size: 11, color: '#d6e6f5', align: 'left' }, o || {}));
      txt('FIXTURE STATION · HMI', hy + 26, { size: 10, weight: 800, color: '#7fb3e6' });
      const tool = Q['MW21'] || 0;
      txt(`${LL.tf('Tool:  {0}     code', ['—', 'A', 'B', 'C'][tool] || '—')} ${I['AIW2'] || '—'}`, hy + 50, { mono: true });
      const mode = I['I4.1'] ? 'AUTO' : I['I4.0'] ? 'MANUAL' : 'OFF';
      txt(`${LL.tf('Step:  {0}     Mode:', Q['MW22'] || 0)} ${mode}`, hy + 70, { mono: true, color: mode === 'MANUAL' ? '#e9a100' : '#d6e6f5' });
      const msg = HMI_MSG[Q['MW20'] || 0] || ('message ' + Q['MW20']);
      c.fillStyle = '#16324a'; D.rr(c, hx + 16, hy + 84, hw - 32, 44, 5); c.fill();
      txt(msg.length > 30 ? msg.slice(0, 29) + '…' : msg, hy + 106, { size: 12, weight: 700, color: '#fff' });
      const alm = Q['MW26'] || 0;
      if (alm) { c.fillStyle = '#a02a22'; D.rr(c, hx + 16, hy + 136, hw - 32, 30, 5); c.fill(); txt((HMI_ALM[alm] || 'alarm ' + alm), hy + 151, { size: 11, weight: 700, color: '#fff' }); }
      if (!I['I4.0']) {
        txt(`${LL.tf('Parts  A: {0}  B: {1}  C:', Q['MW24'] || 0, Q['MW25'] || 0)} ${Q['MW27'] || 0}`, hy + 186, { mono: true });
        if (Q['MW30']) txt(`${LL.tf('Order: Tool {0}   {1} /', ['—', 'A', 'B', 'C'][Q['MW30']] || '?', Q['MW31'] || 0)} ${Q['MW32'] || 0}`, hy + 206, { mono: true, color: '#e9a100' });
        txt(LL.t('MW20 msg · MW21 tool · MW22 step'), hy + 226, { size: 8, mono: true, color: '#6b8aa6' });
      }
      this.hmiButtons(st, I).forEach((b) => {
        const on = !!I[b.addr], col = b.addr === 'I0.0' ? '#1a9b4b' : b.addr === 'I3.7' ? '#9a5c00' : '#4b5257';
        c.fillStyle = on ? '#8d969b' : col; D.rr(c, b.x, b.y, b.w, b.h, 5); c.fill();
        D.text(c, b.label, b.x + b.w / 2, b.y + b.h / 2, { size: b.h < 30 ? 9 : 11, weight: 800, color: '#fff' });
      });
      D.text(c, `${LL.tf('A {0} · B {1} · C {2} · bad', st.goodA, st.goodB, st.goodC)} ${st.bad}`, 196, 340, { size: 11, mono: true, weight: 700, color: st.bad ? th.red : th.ink });
      if (st.last) D.text(c, st.last.length > 52 ? st.last.slice(0, 51) + '…' : st.last, 196, 26, { size: 10, color: st.last.startsWith('Good') ? th.on : th.red });
      D.fault(c, th, st.fault);
    },
  };

  LL.PLANT_ORDER = ['panel', 'oldpanel', 'motor', 'conveyor', 'tank', 'traffic', 'cylinders', 'pickplace', 'hpress', 'accu', 'propaxis', 'garage', 'parking', 'stardelta', 'softstart', 'bottling', 'mixer', 'elevator', 'lift', 'sorter', 'tracking', 'carwash', 'pumps', 'atank', 'furnace', 'weigher', 'vfdline', 'booster', 'gantry', 'servohmi', 'safecell', 'safeplc', 'curtain', 'labeler', 'alarms', 'feeder', 'handover', 'modbus', 'drill', 'oven', 'washer', 'crane', 'indexer', 'greenhouse', 'gate', 'compressor', 'capline', 'palletizer', 'fixture', 'prodcell', 'building'];

  // Outputs a plant sees: Q bits, AQW words, plus any memory words its HMI displays
  LL.plantOutputs = function (plant, m) {
    if (plant.axes && m.axisCfg !== plant.axes) m.axisCfg = plant.axes;
    const o = m.outputs();
    for (const n in m.axes || {}) { const x = m.axes[n]; o['AX' + n + '.V'] = x.v; o['AX' + n + '.POS'] = x.pos; o['AX' + n + '.ON'] = x.on; o['AX' + n + '.HOMED'] = x.homed; o['AX' + n + '.ERR'] = x.err; }
    (plant.hmi || []).forEach((a) => (o[a] = /STR/.test(a) ? m.str(a) : /^M\d/.test(a) ? m.bit(a) : m.word(a)));
    if (m.axes) { for (const n in m.axes) if (m.axes[n].msg) o['AX' + n + '.MSG'] = m.axes[n].msg; for (const t in m.mcs || {}) if (m.mcs[t].err && m.mcs[t].msg) o['MC.MSG'] = t + ': ' + m.mcs[t].msg; }
    return o;
  };

  // ───────────────────────── automated test runner ─────────────────────────
  /* Test steps (strings):
   *   press A / release A / on A / off A      operate a device
   *   tap A [ms]                               press, wait, release, wait
   *   wait ms                                  run the PLC + machine
   *   action id                                something happens in the plant
   *   expect A=1 B=0 MW0=3                     check values now
   *   waitfor A=1 ms                           run until true (fail on timeout)
   *   order Q0.0+ Q0.1+ Q0.0- ms               output edges must happen in this order
   *   pulses A ms min max                      count rising edges over a window
   *   stays A=0 ms                             value must hold for the whole window
   *   chart k                                  play timing chart k of the task (ch.charts) and compare the outputs
   *   power ms                                 power cut: outputs off, normal memory lost; then the PLC starts again
   */
  // The values and names a test looks at. env: { m, plant, ctrl, st, I } (the Lab passes getters, so a reset is followed).
  function testVals(env, opts) {
    const name = (a) => (opts.tags && opts.tags[a] ? opts.tags[a] + ' (' + a + ')' : a);
    const val = (a) => { const I = env.I || {}; return /^ISTR/.test(a) ? String(I[a] || '') : /^I\d/.test(a) || /^AIW/.test(a) ? (I[a] || 0) : env.m.read(a); };
    const parseConds = (arr) => arr.map((s) => { const i = s.indexOf('='); const a = s.slice(0, i), v = s.slice(i + 1); return { a: LL.norm(a), v: /^'.*'$/.test(v) ? v.slice(1, -1) : +v }; });
    const condOk = (cs) => cs.every((x) => val(x.a) === x.v);
    const fmt = (v, a) => (LL.isBitAddr(a) || /^[IQM]\d+\.[0-7]$/.test(a) || /\.(Q|Q1)$/.test(a) ? (v ? 'ON' : 'OFF') : String(v));
    return { name, val, parseConds, condOk, fmt };
  }
  // Checked after every scan: machine fault, PLC stop, and the "never" rules of the task.
  function testAfterTick(env, opts) {
    opts = opts || {};
    if (env.st.fault) throw new Error(`${LL.t('Machine fault:')} ${env.st.fault}`);
    if (env.m.error) throw new Error(`${LL.t('PLC stopped:')} ${env.m.error}`);
    const never = opts.never || [];
    if (never.length) { const V = testVals(env, opts); for (const n of never) if (V.condOk(V.parseConds(n.when.split(/\s+/)))) throw new Error(n.msg); }
  }
  // The steps of one test as a generator: every `yield` asks the caller to run ONE scan (10 ms) of machine + PLC.
  // The test runner drives it at full speed; the Lab drives the very same steps live ("Watch it").
  // An error from the scan is thrown into the generator (gen.throw), so it gets the "Step n" text too.
  function* testSteps(env, steps, opts) {
    opts = opts || {};
    const dt = 10;
    const { name, val, parseConds, condOk, fmt } = testVals(env, opts);
    function* run(ms) { for (let k = 0; k < ms / dt; k++) yield; }
    for (let idx = 0; idx < steps.length; idx++) {
      const step = steps[idx];
      env.idx = idx;
      const p = step.trim().split(/\s+/);
      const cmd = p[0];
      const where = `${LL.tf('Step {0} ({1}):', idx + 1, LL.describeStep(step, opts.tags))} `;
      try {
        switch (cmd) {
          case 'press': case 'on': env.ctrl[p[1]] = true; yield* run(30); break;
          case 'set': env.ctrl[p[1]] = +p[2]; yield* run(30); break;
          case 'release': case 'off': env.ctrl[p[1]] = false; yield* run(30); break;
          case 'tap': env.ctrl[p[1]] = true; yield* run(+(p[2] || 150)); env.ctrl[p[1]] = false; yield* run(150); break;
          case 'wait': yield* run(+p[1]); break;
          case 'poke': env.m.setWord(LL.norm(p[1]), +p[2]); yield* run(10); break;
          case 'chart': {
            // play the input signals of a timing chart and compare the outputs with the chart (edges may be ±150 ms off)
            const sp = opts.charts[+p[1]], want = LL.Timing.expect(sp, opts.sol), ins = Object.keys(sp.in), w = 15;
            for (let i = 0; i < want.n; i++) {
              ins.forEach((a) => (env.ctrl[a] = !!LL.Timing.inAt(sp, a, i * dt)));
              yield;
              for (const a of sp.out) {
                const v = val(a) ? 1 : 0, e = want.rows[a];
                if (v === e[i]) continue;
                let steady = true;
                for (let j = Math.max(0, i - w); j <= Math.min(want.n - 1, i + w); j++) if (e[j] !== e[i]) { steady = false; break; }
                if (steady) throw new Error(`${LL.tf('at {0} s {1} is {2}, but the chart says {3}.', (i * dt / 1000).toFixed(1), name(a), v ? 'ON' : 'OFF', e[i] ? 'ON' : 'OFF')}`);
              }
            }
            ins.forEach((a) => (env.ctrl[a] = false));
            break;
          }
          case 'power': env.m.powerDown(); if (env.onPower) env.onPower(false); yield* run(+(p[1] || 1000)); env.m.powerUp(); if (env.onPower) env.onPower(true); yield* run(30); break;
          case 'same': { const a = LL.norm(p[1]), b = LL.norm(p[2]), tol = +(p[3] || 0); if (Math.abs(val(a) - val(b)) > tol) throw new Error(`${(name(a))} ${LL.tf('is {0} but {1} is {2}; they should be equal.', val(a), name(b), val(b))}`); break; }
          case 'action': { const a = env.plant.actions.find((x) => x.id === p[1]); a.run(env.st); env.acted = a; yield* run(20); break; }
          case 'expect': {
            parseConds(p.slice(1)).forEach((x) => { const v = val(x.a); if (v !== x.v) throw new Error(`${LL.tf('expected {0} = {1} but it is {2}.', name(x.a), fmt(x.v, x.a), fmt(v, x.a))}`); });
            break;
          }
          case 'waitfor': {
            const cs = parseConds(p.slice(1, -1)), lim = +p[p.length - 1];
            let w = 0;
            while (!condOk(cs)) { if (w >= lim) throw new Error(`${LL.tf('waited {0} s but it never happened.', lim / 1000)}`); yield; w += dt; }
            break;
          }
          case 'stays': {
            const cs = parseConds(p.slice(1, -1)), lim = +p[p.length - 1];
            for (let w = 0; w < lim; w += dt) { yield; if (!condOk(cs)) throw new Error(`${(cs.map((x) => name(x.a)).join(', '))} ${LL.tf('changed after {0} s; it should have held.', (w / 1000).toFixed(1))}`); }
            break;
          }
          case 'order': {
            const want = p.slice(1, -1), lim = +p[p.length - 1];
            const addrs = [...new Set(want.map((s) => s.slice(0, -1)))];
            const prev = {}; addrs.forEach((a) => (prev[a] = val(a)));
            const got = [];
            for (let w = 0; w < lim && got.length < want.length; w += dt) {
              yield;
              addrs.forEach((a) => { const v = val(a); if (v !== prev[a]) { got.push(a + (v ? '+' : '-')); prev[a] = v; } });
            }
            for (let k = 0; k < want.length; k++) if (got[k] !== want[k]) {
              const pretty = (s) => (s ? name(s.slice(0, -1)) + (s.endsWith('+') ? ' ON' : ' OFF') : 'nothing');
              throw new Error(`${LL.tf('event {0} should be {1} but was {2}.', k + 1, pretty(want[k]), pretty(got[k]))}`);
            }
            break;
          }
          case 'pulses': {
            const a = p[1], win = +p[2], mn = +p[3], mx = +p[4];
            let n = 0, pv = val(a);
            for (let w = 0; w < win; w += dt) { yield; const v = val(a); if (v && !pv) n++; pv = v; }
            if (n < mn || n > mx) throw new Error(`${(name(a))} ${LL.tf('switched on {0} times in {1} s; expected {2}.', n, win / 1000, mn === mx ? mn : mn + '–' + mx)}`);
            break;
          }
          case 'range': {
            const a = LL.norm(p[1]), lo = +p[2], hi = +p[3], v = val(a);
            if (!(v >= lo && v <= hi)) throw new Error(`${(name(a))} ${LL.tf('is {0}, expected between {1} and {2}.', v, lo, hi)}`);
            break;
          }
          case 'plant': {
            p.slice(1).forEach((cond) => {
              const m2 = /^(\w+)(>=|<=|=|>|<)(-?\d+)$/.exec(cond);
              const st = env.st, v = st[m2[1]], w = +m2[3];
              const ok = { '>=': v >= w, '<=': v <= w, '=': v === w, '>': v > w, '<': v < w }[m2[2]];
              if (!ok) throw new Error(`${LL.tf('machine check failed: {0} is {1}, expected {2} {3}{4}.', m2[1], v, m2[2], w, st.last ? ' (' + st.last + ')' : '')}`);
            });
            break;
          }
          default: throw new Error(LL.t('unknown test step'));
        }
      } catch (e) { if (e.step == null) { e.message = where + e.message; e.step = idx; } throw e; }
    }
  }
  LL.testSteps = testSteps;
  LL.testAfterTick = testAfterTick;

  function runTest(prog, plantId, steps, opts) {
    opts = opts || {};
    const plant = P[plantId];
    const m = LL.makeMachine(prog);
    if (opts.s7 && m.setS7) m.setS7(true);                                     // the task runs on real S7 memory: bits and words overlap
    const st = plant.init();
    (opts.faults || []).forEach((f) => { if (f.kind === 'plant') st[f.flag] = f.value; });   // a fault inside the machine (e.g. a welded contactor)
    const env = { m, plant, ctrl: {}, st, I: {} };
    const dt = 10;
    function tick() {
      env.I = LL.faultIn(plant.step(st, env.ctrl, LL.faultOut(LL.plantOutputs(plant, m), opts.faults), dt), opts.faults);
      m.setInputs(env.I);
      m.scan(dt);
      testAfterTick(env, opts);
    }
    tick();
    const g = testSteps(env, steps, opts);
    let r = g.next();
    while (!r.done) {
      let err = null;
      try { tick(); } catch (e) { err = e; }
      r = err ? g.throw(err) : g.next();
    }
    return true;
  }

  LL.describeStep = function (step, tags) {
    const p = step.trim().split(/\s+/);
    const n = (a) => (tags && tags[a] ? tags[a] : a);
    const cond = (s) => { const [a, v] = s.split('='); const bit = LL.isBitAddr(a) || /\.(Q|Q1)$/i.test(a); return n(a) + (!bit ? ' = ' + v : v === '1' ? ' ON' : ' OFF'); };
    switch (p[0]) {
      case 'press': return `${LL.t('press and hold')} ${n(p[1])}`;
      case 'set': return `${LL.tf('turn {0} to', n(p[1]).replace(/ MANUAL$/, ''))} ${['OFF', 'MANUAL', 'AUTO'][+p[2]] || p[2]}`;
      case 'release': return LL.t('release') + ' ' + n(p[1]);
      case 'on': return `${LL.tf('switch {0} on', n(p[1]))}`;
      case 'off': return `${LL.tf('switch {0} off', n(p[1]))}`;
      case 'tap': return LL.t('tap') + ' ' + n(p[1]) + (p[2] ? ` ${LL.tf('for {0} s', +p[2] / 1000)}` : '');
      case 'wait': return `${LL.tf('wait {0} s', +p[1] / 1000)}`;
      case 'poke': return `${LL.tf('write {0} into', p[2])} ${n(p[1])}`;
      case 'chart': return `${LL.tf('play chart {0} and compare the outputs', +p[1] + 1)}`;
      case 'power': return `${LL.tf('power cut for {0} s, then power back', +(p[1] || 1000) / 1000)}`;
      case 'same': return `${LL.tf('check {0} =', n(p[1]))} ${n(p[2])}`;
      case 'action': return p[1];
      case 'expect': return LL.t('check') + ' ' + p.slice(1).map(cond).join(', ');
      case 'waitfor': return `${LL.tf('wait up to {0} s for', +p[p.length - 1] / 1000)} ${p.slice(1, -1).map(cond).join(', ')}`;
      case 'stays': return `${(p.slice(1, -1).map(cond).join(', '))} ${LL.tf('for {0} s', +p[p.length - 1] / 1000)}`;
      case 'order': return LL.t('sequence') + ' ' + p.slice(1, -1).map((s) => n(s.slice(0, -1)) + (s.endsWith('+') ? '↑' : '↓')).join(' → ');
      case 'plant': return `${LL.t('check the machine:')} ${p.slice(1).join(', ')}`;
      case 'range': return `${LL.tf('check {0} is {1}…', n(p[1]), p[2])}${p[3]}`;
      case 'pulses': return `${(n(p[1]))} ${LL.tf('flashes {0}× in {1} s', p[3] === p[4] ? p[3] : p[3] + '–' + p[4], +p[2] / 1000)}`;
    }
    return step;
  };

  LL.runChallenge = function (prog, ch, ropts) {
    ropts = ropts || {};
    if (prog.lang === 'st' && !prog.ok) return ch.tests.map((t, i) => ({ name: t.name, ok: false, pre: true, msg: i === 0 ? `${LL.tf('Fix the compile error first: line {0}:', prog.error.line)} ${prog.error.msg}` : LL.t('Not run.') }));
    const errs = prog.lang === 'st' ? [] : LL.lint(prog).filter((x) => x.level === 'error');
    if (errs.length) return ch.tests.map((t, i) => ({ name: t.name, ok: false, pre: true, msg: i === 0 ? `${LL.tf('Fix program errors first: {0}rung {1}:', errs[0].block ? `${LL.tf('block {0},', errs[0].block)} ` : '', errs[0].rung)} ${errs[0].msg}` : LL.t('Not run.') }));
    if (ch.needCalls && prog.lang !== 'st') {
      const cnt = {};
      (prog.rungs || []).forEach((r) => r.cells.forEach((row) => row.forEach((c) => { if (c && c.type === 'CALL') cnt[c.block] = (cnt[c.block] || 0) + 1; })));
      const best = Math.max(0, ...Object.values(cnt));
      if (best < ch.needCalls) return ch.tests.map((t, i) => ({ name: t.name, ok: false, pre: true, msg: i === 0 ? `${LL.tf('This project is about reusable code: write the logic once as a block (+ Block) and CALL it {0} times from the main program (found {1} call{2} of one block).', ch.needCalls, best, best === 1 ? '' : 's')}` : LL.t('Not run.') }));
    }
    if (ch.forbid && prog.lang !== 'st') {
      const found = new Set();
      [prog.rungs || []].concat((prog.blocks || []).map((b) => b.rungs)).forEach((rs) => rs.forEach((r) => r.cells.forEach((row) => row.forEach((c) => { if (c && ch.forbid.includes(c.type)) found.add(c.type); }))));
      if (found.size) return ch.tests.map((t, i) => ({ name: t.name, ok: false, pre: true, msg: i === 0 ? `${LL.tf('This task is about building it yourself: do it without {0} elements (found {1}).', ch.forbid.join(' / '), [...found].join(', '))}` : LL.t('Not run.') }));
    }
    if (ch.needTypes && prog.lang !== 'st') {
      // a task about one instruction: it must really be used (in the main program)
      const have = new Set();
      (prog.rungs || []).forEach((r) => r.cells.forEach((row) => row.forEach((c) => { if (c) have.add(c.type); })));
      const miss = ch.needTypes.filter((t) => !have.has(t));
      const nice = (t) => ({ FFL: LL.t('FIFO in (FFL)'), FFU: LL.t('FIFO out (FFU)'), LFU: LL.t('LIFO out (LFU)'), LBL: LL.t('LBL (label)'), JMP: LL.t('JMP (jump)') }[t] || t);
      if (miss.length) return ch.tests.map((t, i) => ({ name: t.name, ok: false, pre: true, msg: i === 0 ? `${LL.tf('This task is about {0}: build it with {1} (not used yet: {2}).', ch.needTypes.map(nice).join(' and '), ch.needTypes.length > 1 ? LL.t('these instructions') : LL.t('this instruction'), miss.map(nice).join(', '))}` : LL.t('Not run.') }));
    }
    if (ch.needKind && prog.lang !== 'st') {
      const cnt = {};
      (prog.rungs || []).forEach((r) => r.cells.forEach((row) => row.forEach((c) => { if (c && c.type === 'CALL') cnt[c.block] = (cnt[c.block] || 0) + 1; })));
      const name = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0];
      const b = (prog.blocks || []).find((x) => x.name === name);
      const kind = b && b.kind === 'FC' ? 'FC' : 'FB';
      if (b && kind !== ch.needKind) return ch.tests.map((t, i) => ({ name: t.name, ok: false, pre: true, msg: i === 0 ? `${LL.tf('This task wants the block to be an {0}{1}. {2} is an {3}: change its Kind in the block tab.', ch.needKind, ch.needKind === 'FC' ? ' ' + LL.t('(no memory: it only works out its outputs from its inputs)') + '' : ' ' + LL.t('(with memory: it holds timers, so every call needs its own instance)') + '', name, kind)}` : LL.t('Not run.') }));
    }
    const tags = Object.assign({}, LL.plantTags(ch.plant), ch.tags || {});
    return ch.tests.map((t) => {
      try { runTest(prog, ch.plant, t.steps, { never: ch.never, tags, faults: ropts.faults, charts: ch.charts, sol: ch.solution, s7: ch.s7 }); return { name: t.name, ok: true }; }
      catch (e) { return { name: t.name, ok: false, msg: e.message }; }
    });
  };

  LL.plantTags = function (id) {
    const p = P[id], o = {};
    if (!p) return o;
    p.inputs.concat(p.outputs).forEach((x) => { if (x.kind === 'sel3') { o[x.addr] = x.name + ' MANUAL'; o[x.addr2] = x.name + ' AUTO'; } else o[x.addr] = x.name; });
    return o;
  };
  LL.runTest = runTest;
})(typeof window !== 'undefined' ? window : globalThis);
