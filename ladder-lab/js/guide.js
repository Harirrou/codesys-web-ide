/* PLC Start — guided mode ("one next step"), the welcome choice, "My PLC" (the brand names in lessons),
 * the day streak and the badges, the one-minute first program in the Lab, and "Report a problem".
 * app.js calls LL.Guide.init(ctx) once and then the functions it returns. Nothing here locks content:
 * guided mode only says what comes next. */
(function () {
  'use strict';
  const LL = (window.LL = window.LL || {});
  const SUPPORT = 'support@tryplc.com';

  // the brand of the user in the words each simulator uses for it: LL.brandPick((k) => !!BR[k], 'siemens')
  const FAMILY = { tia: ['tia', 'siemens', 's7'], rk: ['rk', 'rockwell', 'ab'], cds: ['cds', 'codesys', 'schneider', 'sch', 'iec'], sch: ['sch', 'schneider', 'codesys', 'mod', 'iec'], tc: ['tc', 'twincat', 'codesys', 'iec'], om: ['om', 'omron'] };
  LL.brandPick = (has, def) => (FAMILY[LL.brand] || []).find((k) => has(k)) || def;

  // the two lessons before the path, the start stage of each level, the placement test
  const INTRO = ['what-is-plc', 'scan-cycle'];
  const TOUR_TASK = 'first-light';
  const START = { new: 0, some: 2, adv: 8 };
  const PLACE = [{ to: 0, q: [62, 66] }, { to: 1, q: [70, 77] }, { to: 2, q: [80, 82] }, { to: 4, q: [141, 93] }];
  const PLACE_TOP = 8;
  // column of LL.BRAND_XREF for each brand, and what in a lesson's text calls for each row
  const XCOL = { tia: 2, rk: 3, cds: 4, sch: 4, tc: 6, om: 7 };
  const XROW = [/-\| \|-|\bNO\(/, /-\|\/\|-|\bNC\(/, /-\|P\|-|\bP\(I|R_TRIG/, /-\|N\|-|\bN\(I|F_TRIG/, /-\( \)-|\bCOIL\(/, /\bSET\(|\bRST\(|-\(S\)-/, /\bTON\b/, /\bTOF\b|\bTP\b/, /\bRTO\b/, /\bT\d\.ET\b|\bT\d\.Q\b/,
    /\bCTU\b|\bCTD\b/, /\bCMP\(/, /\bMOV\(|\bADD\(/, /\bI0\.\d/, /\bQ0\.\d/, /\bM\d\.\d/, /\bMW\d|\bMD\d/, /\bMW\d+\.\d/, /16#/, /\bWAND\b|\bWOR\b|\bWXOR\b/, /\bLIM\(/, /I_BCD|BCD_I/, /\bMR\d/, /\bCONV\b|\bTRUNC\b/,
    /NORM_X|SCALE_X/, /\bAIW\d/, /SM0\.1/, /SM0\.5/, /\bBLOCK\b|\bFB\b/, /\bFC\b/, /\bMC_[A-Z]/, /\bPID\b/, /END_IF|END_CASE/];
  const XWEAK = { 13: 1, 14: 1, 15: 1 };   // addresses are in nearly every lesson: they come last

  function init(c) {
    const { S, save, saveNow, h, $, $$, esc, modal, toast, I, main, rerender } = c;
    const t = LL.t, tf = LL.tf;
    S.g = S.g && typeof S.g === 'object' ? S.g : {};
    S.g.qz = S.g.qz && typeof S.g.qz === 'object' ? S.g.qz : {};
    S.g.skip = S.g.skip && typeof S.g.skip === 'object' ? S.g.skip : {};
    S.sk = S.sk && typeof S.sk === 'object' ? S.sk : { n: 0, best: 0, last: '' };
    S.rm = S.rm && typeof S.rm === 'object' ? S.rm : {};   // daily reminder: { on, h, m, asked } (Android app only)
    const LBY = {}; LL.LESSONS.forEach((l) => { LBY[l.id] = l; });
    const GQ = LL.GUIDE_Q || {};
    const stages = () => (LL.PATH_BY_ID.ladder || { stages: [] }).stages;
    const nDone = () => ({ l: LL.LESSONS.filter((l) => S.lessons[l.id]).length, c: LL.CHALLENGES.filter((x) => S.ch[x.id]).length });
    const isNew = () => { const d = nDone(); return !d.l && !d.c; };
    const guided = () => S.g.mode === 'guide';

    // ───────────────────────── day streak ─────────────────────────
    const dayKey = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const today = () => dayKey(new Date());
    const yesterday = () => { const d = new Date(); d.setDate(d.getDate() - 1); return dayKey(d); };
    const streakNow = () => (S.sk.last === today() || S.sk.last === yesterday() ? S.sk.n || 0 : 0);   // a missed day: back to 0
    function countDay() {
      const td = today();
      if (S.sk.last === td) return;
      S.sk.n = S.sk.last === yesterday() ? (S.sk.n || 0) + 1 : 1;
      S.sk.best = Math.max(S.sk.best || 0, S.sk.n);
      S.sk.last = td;
    }

    // ───────────────────────── badges ─────────────────────────
    const BADGES = [
      ['l1', 'l', 1, () => t('First lesson')], ['l10', 'l', 10], ['l25', 'l', 25], ['l50', 'l', 50], ['lall', 'l', LL.LESSONS.length, () => t('All lessons')],
      ['c1', 'c', 1, () => t('First task')], ['c10', 'c', 10], ['c50', 'c', 50], ['c100', 'c', 100],
      ['s3', 's', 3], ['s7', 's', 7], ['s30', 's', 30],
    ].map(([id, fam, need, name]) => ({ id, fam, need, name: name ? name() : fam === 'l' ? tf('{0} lessons', need) : fam === 'c' ? tf('{0} tasks', need) : tf('{0} days in a row', need), mark: id === 'lall' ? t('ALL') : fam === 's' ? need + t('d') : String(need) }));
    const have = (b) => { const d = nDone(); return b.fam === 'l' ? d.l : b.fam === 'c' ? d.c : Math.max(S.sk.best || 0, streakNow()); };
    function badgeCheck(quiet) {
      const first = !S.bd || typeof S.bd !== 'object';
      if (first) S.bd = {};
      const got = BADGES.filter((b) => !S.bd[b.id] && have(b) >= b.need);
      got.forEach((b) => { S.bd[b.id] = today(); });
      if (got.length) save();
      if (got.length && !quiet && !first) setTimeout(() => toast(t('New badge:') + ' ' + got[got.length - 1].name, { ms: 3600, top: true }), 900);
    }
    badgeCheck(true);   // progress from before this version: the badges are simply there

    // a lesson is read, the questions are answered, a task is passed
    function done(kind, id) {
      if (kind === 'q') S.g.qz[id] = 1;
      countDay(); badgeCheck(); save(); rmDone();
    }

    // ───────────────────────── daily reminder (Android app only: the phone shows it, see Reminder.java) ─────────────────────────
    const AND = () => window.LLAndroid;
    const canRemind = () => !!AND() && typeof AND().remindSet === 'function';
    const rmH = () => (S.rm.h == null ? 19 : +S.rm.h), rmM = () => (S.rm.m == null ? 0 : +S.rm.m);
    const hhmm = (hh, mm) => { try { return new Date(2000, 0, 1, hh, mm).toLocaleTimeString(LL.locale || 'en', { hour: 'numeric', minute: '2-digit' }); } catch (e) { return hh + ':' + String(mm).padStart(2, '0'); } };
    const rmState = () => { try { return JSON.parse(AND().remindState()); } catch (e) { return {}; } };
    // the texts of the notification go to the phone in the user's language, with the time
    function rmSync() {
      if (!canRemind()) return;
      try {
        AND().remindSet(!!S.rm.on, rmH(), rmM(), 'PLC Start', t('A few minutes of PLC today? Your next step is ready.'), t('{0} days in a row. One short step today keeps your streak going.'), t('Daily reminder'));
        rmDone();
      } catch (e) { /* an older app without the reminder */ }
    }
    function rmDone() { if (canRemind() && S.sk.last) { try { AND().remindDone(S.sk.last, S.sk.n || 0); } catch (e) { /* older app */ } } }
    const rmSelect = (id) => { const o = []; for (let x = 6 * 60; x <= 23 * 60; x += 30) { const hh = Math.floor(x / 60), mm = x % 60; o.push(`<option value="${hh}:${mm}"${hh === rmH() && mm === rmM() ? ' selected' : ''}>${esc(hhmm(hh, mm))}</option>`); } return `<select id="${id}" class="rm-time" aria-label="${esc(t('Time'))}">${o.join('')}</select>`; };
    const rmRead = (sel) => { const [hh, mm] = String(sel.value).split(':').map(Number); S.rm.h = hh; S.rm.m = mm; };
    // turn on: Android asks the user for notifications (Android 13+) and answers through window.LLRemind
    function rmOn(after) {
      S.rm.on = 1; S.rm.asked = 1; saveNow(); rmSync();
      window.LLRemind = (ok) => {
        window.LLRemind = null;
        if (ok) toast(tf('Reminder on: every day at {0}.', hhmm(rmH(), rmM())), { ms: 3200 });
        else {
          S.rm.on = 0; saveNow(); rmSync();
          modal(t('Notifications are off'), `<p>${t('Android does not allow PLC Start to show notifications. To get the reminder, allow notifications for PLC Start in the phone settings, then turn the reminder on again.')}</p>`,
            [{ label: t('Open the settings'), cls: 'primary', run: () => { try { AND().remindSettings(); } catch (e) { /* older app */ } } }, { label: t('Close') }]);
        }
        if (after) after(ok);
      };
      try { AND().remindAsk(); } catch (e) { window.LLRemind(false); }
    }
    function rmOff() { S.rm.on = 0; S.rm.asked = 1; saveNow(); rmSync(); toast(t('Reminder off.'), { ms: 2200 }); }
    const RM_IC = '<svg class="rm-ic" viewBox="0 0 40 40" fill="none" stroke-linecap="round" aria-hidden="true"><path d="M1.5 20h6M32.5 20h6" class="rm-w"/><path d="M12.5 7.5a17 17 0 0 0 0 25M27.5 7.5a17 17 0 0 1 0 25" class="rm-c"/><path d="M20 12.5V20l5 3" class="rm-h"/></svg>';
    // once, after the first finished step: would you like a reminder?
    function rmAsk() {
      const el = h(`<section class="rm-ask" aria-label="${esc(t('Daily reminder'))}">${RM_IC}<div class="rm-b"><b>${t('A daily reminder?')}</b><p>${t('One short note a day, at the time you choose. Only on days when you have not done a step yet.')}</p>
        <div class="rm-row"><label class="rm-at">${t('At')} ${rmSelect('rm-t1')}</label><button class="btn go small" data-y>${t('Yes, remind me')}</button><button class="btn ghost small" data-n>${t('No, thanks')}</button></div></div></section>`);
      $('[data-y]', el).onclick = () => { rmRead($('#rm-t1', el)); rmOn(() => rerender()); };
      $('[data-n]', el).onclick = () => { S.rm.asked = 1; saveNow(); el.remove(); toast(t('You can turn it on later, under the day streak.'), { ms: 3200 }); };
      return el;
    }
    // the line under the day streak, and the dialog behind it
    function rmLine() {
      if (!canRemind()) return '';
      const st = rmState(), on = !!S.rm.on, blocked = on && st.ok === false;
      return `<button type="button" class="rm-l${on ? ' on' : ''}${blocked ? ' warn' : ''}" data-rm>${RM_IC}<span>${on ? tf('Reminder: {0}', esc(hhmm(rmH(), rmM()))) + (blocked ? ' · ' + t('notifications are off') : '') : t('Reminder: off')}</span></button>`;
    }
    function rmDialog() {
      const on = !!S.rm.on;
      const m = modal(t('Daily reminder'), `<div class="rm-dlg"><p>${t('One short note a day, at the time you choose. Only on days when you have not done a step yet.')}</p><label class="rm-at">${t('At')} ${rmSelect('rm-t2')}</label><p class="my-n">${t('The phone makes the reminder itself. Nothing is sent over the internet.')}</p></div>`,
        [{ label: on ? t('Save') : t('Turn on'), cls: 'primary', run: () => { rmRead($('#rm-t2')); rmOn(() => rerender()); } }].concat(on ? [{ label: t('Turn off'), run: () => { rmOff(); rerender(); } }] : [], [{ label: t('Close') }]));
      // when it is on: a test, to see the note now
      if (on && typeof AND().remindTest === 'function') {
        const tb = h(`<button type="button" class="lnk rm-test">${t('Send a test reminder now')}</button>`);
        tb.onclick = () => {
          window.LLRemind = (ok) => { window.LLRemind = null; if (!ok) { S.rm.on = 0; saveNow(); rmSync(); m.remove(); rmOn(() => rerender()); } };
          try { rmSync(); AND().remindTest(); toast(t('Look at the top of your screen.'), { ms: 2600 }); } catch (e) { /* older app */ }
        };
        $('.rm-dlg', m).appendChild(tb);
      }
      return m;
    }

    // ───────────────────────── the plan: one list of steps ─────────────────────────
    const key = (s) => s.t + ':' + (s.id || '');
    function plan() {
      const out = [];
      const lesson = (id, si) => { if (!LBY[id]) return; out.push({ t: 'l', id, si }); if (GQ[id]) out.push({ t: 'q', id, si }); };
      stages().forEach((st, si) => {
        const left = st.ids.filter((id) => LL.CH_BY_ID[id]);
        if (si === 0) { INTRO.forEach((id) => lesson(id, 0)); if (LL.CH_BY_ID[TOUR_TASK]) out.push({ t: 'tour', id: TOUR_TASK, si: 0 }); }
        st.lessons.forEach((id) => {
          lesson(id, si);
          ((LBY[id] || {}).challenges || []).forEach((cid) => { const k = left.indexOf(cid); if (k >= 0) { left.splice(k, 1); out.push({ t: 'c', id: cid, si }); } });
        });
        left.forEach((cid) => out.push({ t: 'c', id: cid, si }));
      });
      const seen = {};
      return out.filter((s) => (seen[key(s)] ? false : (seen[key(s)] = 1)));
    }
    const isDone = (s) => (s.t === 'l' ? !!S.lessons[s.id] : s.t === 'q' ? !!S.g.qz[s.id] : s.t === 'c' ? !!S.ch[s.id] : !!(S.g.tour || S.ch[s.id]));
    const open = (s) => !isDone(s) && !S.g.skip[key(s)];
    function nextStep() {
      const all = plan().filter(open), from = S.g.from || 0;
      return all.find((s) => s.si >= from) || all[0] || null;
    }
    const href = (s) => (s.t === 'l' ? '#lesson-' + s.id : s.t === 'q' ? '#check-' + s.id : '#ch-' + s.id);
    const KIND = { l: () => t('Lesson'), q: () => t('3 questions'), c: () => t('Task'), tour: () => t('First program') };
    const kindIc = (s) => (s.t === 'l' ? I.learn : s.t === 'q' ? I.quiz : s.t === 'c' ? I.target : I.play);
    const title = (s) => (s.t === 'tour' ? t('Your first program, in one minute') : s.t === 'c' ? LL.CH_BY_ID[s.id].title : LBY[s.id].title);
    const meta = (s) => (s.t === 'l' ? tf('{0} min', LBY[s.id].min) : s.t === 'q' ? t('about the lesson you just read') : s.t === 'tour' ? t('the app shows you every tap') : t('in the simulator'));
    function go(s) {
      if (!s) { location.hash = 'home'; return; }
      if (s.t === 'tour') S.g.tourGo = 1;
      location.hash = href(s).slice(1);
    }

    // the button under a finished step: where guided mode goes next
    function nextBox(msg) {
      if (!guided()) return null;
      const s = nextStep();
      const el = h(`<div class="gd-nx"><div class="gd-nx-t"><span class="eyebrow">${t('Guided mode')}</span><b>${esc(msg || '')}</b></div>${s
        ? `<button class="btn go" data-go><span class="gd-nx-k">${t('Next step')}: ${esc(KIND[s.t]())}</span><span class="gd-nx-n">${esc(title(s))}</span>${I.arrow}</button>`
        : `<a class="btn go" href="#home">${t('The path is complete')} ${I.arrow}</a>`}</div>`);
      const b = $('[data-go]', el); if (b) b.onclick = () => go(s);
      return el;
    }

    // ───────────────────────── Home ─────────────────────────
    function rungHtml(cur) {
      const st = plan().filter((s) => s.si === cur.si);
      const k = st.findIndex((s) => key(s) === key(cur));
      return `<div class="gd-rung" role="img" aria-label="${esc(tf('Step {0} of {1} in this stage', k + 1, st.length))}">${st.map((s, i) => `<span class="gd-c${isDone(s) ? ' done' : i === k ? ' cur' : S.g.skip[key(s)] ? ' skip' : ''}"><i></i></span>`).join('')}<span class="gd-c coil"><i></i></span><span class="gd-fill"></span></div>`;
    }
    function homeCard() {
      const s = nextStep();
      if (!s) {
        const el = h(`<section class="card gd-card gd-end"><div class="gd-top"><span class="plate">${t('Guided mode')}</span><button class="btn small ghost" data-set>${t('Change')}</button></div><h1>${t('The ladder path is complete.')}</h1><p class="lead">${t('Every stage is done. Take another path, or go on in free mode.')}</p><div class="row"><a class="btn primary" href="#path-seq">${t('Other paths')} ${I.arrow}</a><a class="btn" href="#fixit">${t('Fix it')}</a></div></section>`);
        $('[data-set]', el).onclick = () => hello(true);
        return el;
      }
      const ss = stages(), stg = ss[s.si];
      const el = h(`<section class="card gd-card">
        <div class="gd-top"><span class="plate">${t('Guided mode')}</span><button class="btn small ghost" data-set>${t('Change')}</button></div>
        <div class="gd-stage"><span class="eyebrow">${tf('Stage {0} of {1}', s.si + 1, ss.length)}</span><b>${esc(stg.title)}</b></div>
        ${rungHtml(s)}
        <div class="gd-next"><span class="gd-ic k-${s.t}">${kindIc(s)}</span><div><span class="eyebrow">${t('Next step')} · ${esc(KIND[s.t]())} · ${esc(meta(s))}</span><h1>${esc(title(s))}</h1></div></div>
        <div class="row gd-act"><button class="btn go gd-go" data-go>${isNew() ? t('Start') : t('Continue')} ${I.arrow}</button><button class="btn ghost small" data-skip>${t('Skip this step')}</button></div>
      </section>`);
      $('[data-go]', el).onclick = () => go(s);
      $('[data-skip]', el).onclick = () => { S.g.skip[key(s)] = 1; save(); rerender(); };
      $('[data-set]', el).onclick = () => hello(true);
      return el;
    }
    function ctuHtml() {
      const n = streakNow(), goal = [3, 7, 14, 30, 60, 100, 365].find((g) => g > n) || n + 1, on = S.sk.last === today();
      return `<div class="sk${on ? ' on' : ''}">
        <div class="sk-blk" role="img" aria-label="${esc(tf('Day streak: {0}', n))}"><span class="sk-w l"></span>
          <div class="sk-box"><span class="sk-h">C0 · CTU</span><span class="sk-p cu">CU</span><span class="sk-p q">Q</span><b class="sk-cv">${n}</b><span class="sk-pv">PV ${goal}</span></div>
          <span class="sk-w r"></span><span class="sk-coil"><i></i></span></div>
        <div class="sk-t"><b>${tf('Day streak: {0}', n)}</b><span>${on ? t('Today counts. Come back tomorrow to count up.') : n ? t('Do one step today to keep your streak.') : t('One lesson or task a day counts one up.')}</span><span class="sk-best">${tf('Best: {0}', Math.max(S.sk.best || 0, n))} · ${tf('Next goal: {0}', goal)}</span>${rmLine()}</div>
      </div>`;
    }
    function badgesHtml() {
      return `<div class="bd" role="list">${BADGES.map((b) => `<button type="button" role="listitem" class="bd-i f-${b.fam}${S.bd[b.id] ? ' on' : ''}" data-bd="${b.id}"><span class="bd-coil"><b>${esc(b.mark)}</b></span><span class="bd-n">${esc(b.name)}</span></button>`).join('')}</div>`;
    }
    function home(el) {
      const hero = $('.hero', el), heroT = $('.hero-t', el);
      if (guided() && heroT) { heroT.replaceWith(homeCard()); hero.classList.add('gd-on'); }
      else if (heroT) {
        // free mode: one quiet line under the buttons; a user from before this version sees what is new once
        const line = h(`<p class="gd-mode"><span>${t('Mode: free. You choose.')}</span> <button class="lnk" data-set>${S.g.hello ? t('Switch to guided mode') : t('New: guided mode. One next step at a time.')}</button></p>`);
        $('[data-set]', line).onclick = () => hello(true);
        heroT.appendChild(line);
      }
      const strip = $('.levels-strip', el);
      if (strip) {
        const box = h(`<div class="gm">${ctuHtml()}${badgesHtml()}</div>`);
        if (canRemind() && !S.rm.asked && !isNew()) box.prepend(rmAsk());
        box.addEventListener('click', (e) => { if (e.target.closest('[data-rm]')) { rmDialog(); return; } const b = e.target.closest('[data-bd]'); if (!b) return; const B = BADGES.find((x) => x.id === b.dataset.bd); toast(B.name + ': ' + Math.min(have(B), B.need) + ' / ' + B.need, { ms: 2600 }); });
        strip.before(box);
      }
      rmSync();
      const foot = $('.app-foot', el);
      if (foot) { const a = h(`<button class="lnk" data-rep>${t('Report a problem')}</button>`); a.onclick = () => report(); foot.prepend(a); }
      if (!S.g.hello && isNew()) setTimeout(() => { if (!S.g.hello && !$('.modal') && /^#?(home)?$/.test(location.hash)) hello(false); }, 350);
    }

    // ───────────────────────── welcome / change ─────────────────────────
    const MY = [['tia', 'Siemens', 'TIA Portal'], ['rk', 'Rockwell', 'Studio 5000'], ['cds', 'CODESYS', 'Wago, Eaton, ifm…'], ['sch', 'Schneider', 'Machine Expert'], ['tc', 'Beckhoff', 'TwinCAT 3'], ['om', 'Omron', 'Sysmac Studio']];
    function hello(again) {
      const v = { mode: S.g.mode || 'guide', lvl: S.g.lvl || 'new', from: S.g.from || 0, brand: S.brand || 'll' };
      let step = 0;
      const m = h(`<div class="modal gd-hello" role="dialog" aria-modal="true" aria-label="${esc(t('How do you want to learn?'))}"><div class="card"><div class="gh-top"><span class="gh-dots"></span>${again ? `<button class="iconbtn" data-x aria-label="${t('Close')}">${I.x}</button>` : ''}</div><div class="gh-body"></div><div class="row gh-act"></div></div></div>`);
      const close = () => { m.remove(); document.removeEventListener('keydown', onKey); };
      const onKey = (e) => { if (e.key === 'Escape' && again) close(); };
      document.addEventListener('keydown', onKey);
      m.addEventListener('click', (e) => { if (e.target.closest('[data-x]')) close(); });
      const tile = (k, val, name, sub, extra) => `<button type="button" class="gh-tile${v[k] === val ? ' on' : ''}" data-k="${k}" data-v="${esc(val)}"><span class="gh-radio"></span><span class="gh-tt"><b>${name}</b>${sub ? `<span>${sub}</span>` : ''}${extra || ''}</span></button>`;
      const screens = () => [
        () => `<h2>${t('How do you want to learn?')}</h2><div class="gh-tiles">${tile('mode', 'guide', t('Guide me'), t('One clear next step: a lesson, 3 short questions, then a task in the simulator.'), isNew() ? `<span class="chip ok">${t('good for a start')}</span>` : '')}${tile('mode', 'free', t('Free'), t('I choose lessons and tasks myself.'))}</div><p class="gh-note">${t('Nothing is locked in either mode. You can change this on the Home page at any time.')}</p>`,
        ...(v.mode === 'guide' ? [() => `<h2>${t('Where do you start?')}</h2><div class="gh-tiles">${tile('lvl', 'new', t('I am new to PLCs'), t('What a PLC is, then your first program in one minute.'))}${tile('lvl', 'some', t('I know contacts and latches'), t('Start at timers.'))}${tile('lvl', 'adv', t('I already program PLCs'), t('Start at sequences and whole machines.'))}${tile('lvl', 'test', t('Not sure: test me'), t('8 questions, about 2 minutes.'))}${again ? tile('lvl', 'pick', t('I pick the stage'), `<select class="gh-sel" aria-label="${esc(t('Stage'))}">${stages().map((s, i) => `<option value="${i}"${i === v.from ? ' selected' : ''}>${i + 1}. ${esc(s.title)}</option>`).join('')}</select>`) : ''}</div>`] : []),
        () => `<h2>${t('Which PLC do you use, or want to learn?')}</h2><div class="gh-tiles gh-br">${MY.map(([id, a, b]) => tile('brand', id, a, b)).join('')}${tile('brand', 'll', t('Not sure yet'), t('neutral names'))}</div><p class="gh-note">${t('Lessons and the Lab use neutral names like I0.0 and Q0.0. With a brand chosen, each lesson also shows the names of your brand, and the simulators open on it.')}</p>`,
      ];
      const draw = () => {
        const sc = screens(); step = Math.min(step, sc.length - 1);
        $('.gh-dots', m).innerHTML = sc.map((_, i) => `<i class="${i < step ? 'done' : i === step ? 'cur' : ''}"></i>`).join('');
        $('.gh-body', m).innerHTML = sc[step]();
        const act = $('.gh-act', m); act.innerHTML = '';
        if (step > 0) { const b = h(`<button class="btn">${I.back} ${t('Back')}</button>`); b.onclick = () => { step--; draw(); }; act.appendChild(b); }
        const last = step === sc.length - 1;
        const n = h(`<button class="btn go">${last ? (v.mode === 'guide' && v.lvl === 'test' ? t('Start the test') : t('Done')) : t('Next')} ${I.arrow}</button>`);
        n.onclick = () => { if (!last) { step++; draw(); return; } apply(); };
        act.appendChild(n);
        const sel = $('.gh-sel', m); if (sel) { sel.onclick = (e) => e.stopPropagation(); sel.onchange = () => { v.from = +sel.value; v.lvl = 'pick'; draw(); }; }
      };
      m.addEventListener('click', (e) => { const b = e.target.closest('.gh-tile'); if (!b || e.target.closest('select')) return; v[b.dataset.k] = b.dataset.v; draw(); });
      const apply = () => {
        S.g.hello = 1; S.g.mode = v.mode;
        if (v.mode === 'guide') { S.g.lvl = v.lvl; if (own(START, v.lvl)) S.g.from = START[v.lvl]; else if (v.lvl === 'pick') S.g.from = v.from; S.g.skip = {}; }
        S.brand = v.brand; LL.brand = v.brand;
        saveNow(); close();
        if (v.mode === 'guide' && v.lvl === 'test') { location.hash = 'place'; return; }
        if (/^#?(home)?$/.test(location.hash)) rerender(); else location.hash = 'home';
      };
      draw();
      document.body.appendChild(m);
    }
    const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

    // ───────────────────────── questions: after a lesson, and the placement test ─────────────────────────
    function ask(area, qs, o) {
      let i = 0, score = 0; const wrong = [];
      const dots = () => `<span class="gq-dots">${qs.map((_, k) => `<i class="${k < i ? (wrong.includes(k) ? 'bad' : 'ok') : k === i ? 'cur' : ''}"></i>`).join('')}</span>`;
      const show = () => {
        if (i >= qs.length) { o.end(score, wrong); return; }
        const q = qs[i];
        area.innerHTML = `<div class="card qcard gq"><div class="row" style="justify-content:space-between">${dots()}<span class="eyebrow">${i + 1} / ${qs.length}</span></div><h2>${esc(q.q)}</h2><div class="opts">${q.a.map((a, k) => `<button class="opt" data-k="${k}"><span class="k">${'ABCD'[k]}</span>${esc(a)}</button>`).join('')}</div><div class="fb"></div></div>`;
        let lock = 0;
        $$('.opt', area).forEach((b) => (b.onclick = () => {
          if (lock) return; lock = 1;
          const ok = +b.dataset.k === q.c;
          if (ok) score++; else wrong.push(i);
          b.classList.add(ok ? 'right' : 'wrong'); $$('.opt', area)[q.c].classList.add('right');
          $('.fb', area).innerHTML = `<div class="why"><b>${ok ? t('Correct.') : t('Not quite.')}</b> ${esc(q.why)}</div>${LL.brandAddrLine(q.q + ' ' + q.a.join(' ') + ' ' + q.why)}<div class="row" style="margin-top:12px"><button class="btn primary" data-n>${i + 1 < qs.length ? t('Next') : t('See result')} ${I.arrow}</button></div>`;
          $('[data-n]', area).onclick = () => { i++; show(); };
          $('[data-n]', area).scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        }));
      };
      show();
    }
    function pageCheck(id) {
      const l = LBY[id], qs = (GQ[id] || []).map((k) => LL.QUIZ[k]).filter(Boolean);
      if (!l || !qs.length) { location.hash = l ? 'lesson-' + id : 'home'; return; }
      const el = h(`<div class="wrap gq-page"><a class="btn small ghost" href="#lesson-${id}">${I.back} ${esc(l.title)}</a><div class="gq-head"><span class="plate">${tf('{0} questions', qs.length)}</span><h1>${esc(l.title)}</h1><p class="muted">${t('A quick check of the lesson. A wrong answer only shows you what to read again.')}</p></div><div class="gq-area"></div></div>`);
      main().appendChild(el);
      const area = $('.gq-area', el);
      const run = () => ask(area, qs, { end: (score) => {
        const pass = score >= Math.ceil(qs.length * 0.6);
        if (pass) done('q', id);
        area.innerHTML = `<div class="card qcard gq-res ${pass ? 'ok' : 'no'}"><span class="eyebrow">${t('Result')}</span><h2>${score} / ${qs.length}</h2><p>${pass ? (score === qs.length ? t('All right. This lesson sits.') : t('Good. You have the main idea.')) : t('Read the lesson once more, then try again. It is short.')}</p><div class="gq-nx"></div><div class="row">${pass ? '' : `<a class="btn primary" href="#lesson-${id}">${I.learn} ${t('Back to the lesson')}</a>`}<button class="btn" data-again>${t('Try again')}</button>${pass || !guided() ? '' : `<button class="btn ghost" data-on>${t('Go on anyway')}</button>`}</div></div>`;
        $('[data-again]', area).onclick = run;
        const on = $('[data-on]', area); if (on) on.onclick = () => { S.g.skip['q:' + id] = 1; save(); go(nextStep()); };
        const nb = pass && nextBox(t('Lesson and questions done.')); if (nb) $('.gq-nx', area).appendChild(nb);
        else if (pass) $('.gq-nx', area).appendChild(h(`<div class="row"><a class="btn primary" href="#learn">${t('Lessons')} ${I.arrow}</a></div>`));
      } });
      run();
    }
    function pagePlace() {
      const blocks = PLACE.map((b) => ({ to: b.to, q: b.q.map((k) => LL.QUIZ[k]).filter(Boolean) })).filter((b) => b.q.length);
      const qs = [].concat(...blocks.map((b) => b.q));
      const el = h(`<div class="wrap gq-page"><a class="btn small ghost" href="#home">${I.back} ${t('Home')}</a><div class="gq-head"><span class="plate">${t('Placement test')}</span><h1>${t('Where should you start?')}</h1><p class="muted">${tf('{0} questions, from easy to hard. Do not guess: if you do not know, pick any answer and go on.', qs.length)}</p></div><div class="gq-area"></div></div>`);
      main().appendChild(el);
      const area = $('.gq-area', el);
      ask(area, qs, { end: (score, wrong) => {
        let n = 0, to = PLACE_TOP;
        for (const b of blocks) { if (wrong.some((w) => w >= n && w < n + b.q.length)) { to = b.to; break; } n += b.q.length; }
        const ss = stages(); to = Math.min(to, ss.length - 1);
        S.g.hello = 1; S.g.mode = 'guide'; S.g.lvl = 'test'; S.g.from = to; S.g.skip = {}; saveNow();
        area.innerHTML = `<div class="card qcard gq-res ok"><span class="eyebrow">${t('Result')} · ${score} / ${qs.length}</span><h2>${tf('Start at stage {0}: {1}', to + 1, esc(ss[to].title))}</h2><p>${to === 0 ? t('We start at the beginning. It goes fast.') : t('The stages before it stay open: go back to them whenever you want.')}</p><div class="row"><a class="btn go" href="#home">${t('Start here')} ${I.arrow}</a><button class="btn" data-ch>${t('Choose another start')}</button></div></div>`;
        $('[data-ch]', area).onclick = () => hello(true);
      } });
    }

    // ───────────────────────── lesson page: my brand, the next step, report ─────────────────────────
    function brandCard(l) {
      const col = XCOL[S.brand];
      if (!col || !LL.BRAND_XREF) return null;
      const txt = (l.title + ' ' + l.body).replace(/&[a-z]+;/g, ' ');
      const rows = LL.BRAND_XREF.map((r, i) => ({ r, i, hit: XROW[i] && XROW[i].test(txt) ? (XWEAK[i] ? 1 : 2) : 0 })).filter((x) => x.hit && x.r[col] && x.r[col] !== x.r[1]).sort((a, b) => b.hit - a.hit || a.i - b.i).slice(0, 6).sort((a, b) => a.i - b.i);
      // the addresses this lesson uses (its text and its ladder examples), written the way the brand writes them
      const pairs = LL.brandAddrPairs(txt + ' ' + JSON.stringify(l.sims || '').replace(/["\\]/g, ' '), 8);
      if (!rows.length && !pairs.length) return null;
      const note = pairs.length ? LL.brandAddrNote() : '';
      const el = h(`<section class="my-plc"><div class="my-h"><span class="eyebrow">${t('In your PLC')}</span><b>${esc(LL.BRAND_COLS[col - 1])}</b><button class="lnk" data-set>${t('Change')}</button></div>${rows.length ? `<div class="tbl"><table><tr><th>${t('What')}</th><th>${t('In this app')}</th><th>${esc(LL.BRANDS[S.brand].name)}</th></tr>${rows.map((x) => `<tr><td>${esc(x.r[0])}</td><td><code>${esc(x.r[1])}</code></td><td><code>${esc(x.r[col])}</code></td></tr>`).join('')}</table></div>` : ''}${pairs.length ? `<div class="my-ad"><span class="ba-l">${tf('Addresses of this lesson in {0}', esc(LL.brandAddrName()))}</span><span class="ba-row">${LL.brandAddrChips(pairs)}</span>${note ? `<p class="my-n">${esc(note)}</p>` : ''}<button type="button" class="ba-sw${LL.brandView ? ' on' : ''}" data-bav aria-pressed="${LL.brandView ? 'true' : 'false'}"><i aria-hidden="true"></i><span>${tf('Ladder: show the {0} addresses', esc(LL.brandAddrName()))}</span></button></div>` : ''}<p class="my-n">${t('The logic is the same in every brand. Only the names and the addresses change.')}</p></section>`);
      $('[data-set]', el).onclick = () => hello(true);
      return el;
    }
    function lesson(el, l) {
      const nav = $('.lesson-nav', el);
      const bc = brandCard(l);
      if (bc && nav) nav.before(bc);
      if (nav && guided() && S.lessons[l.id]) { const nb = nextBox(t('You have read this lesson.')); if (nb) nav.after(nb); }
      const art = $('article', el);
      if (art) { const p = h(`<p class="rep-line"><button class="lnk" data-rep>${t('Something wrong or not clear on this page? Report it.')}</button></p>`); $('[data-rep]', p).onclick = () => report(); art.appendChild(p); }
    }
    // "Mark complete" in guided mode: on to the questions of this lesson, not to the next lesson of the topic
    function lessonDone(id) {
      done('l', id);
      if (!guided()) return false;
      const s = GQ[id] && !S.g.qz[id] ? { t: 'q', id } : nextStep();
      go(s);
      return true;
    }
    function taskDone(lab) {
      done('c', lab.ch.id);
      if (tourOff) return;          // the tour says it itself
      const box = $('.results', lab.el), nb = box && nextBox(t('Task passed.'));
      if (nb) { const pb = $('.passed-banner', box); if (pb) pb.after(nb); else box.prepend(nb); }
    }

    // ───────────────────────── the first program: a tour over the real Lab ─────────────────────────
    let tourOff = null;
    function labReady(lab) {
      if (tourOff) tourOff();
      if (!lab.ch || lab.ch.id !== TOUR_TASK || lab.lang === 'st') return;
      if (S.g.tourGo) { delete S.g.tourGo; setTimeout(() => tour(lab), 450); return; }
      if (!S.ch[TOUR_TASK]) {
        const b = h(`<button class="btn small tr-offer">${I.play} ${t('Show me how (1 minute)')}</button>`);
        b.onclick = () => { b.remove(); tour(lab); };
        const row = $('.chal .row', lab.el); if (row) row.appendChild(b);
      }
    }
    function tour(lab) {
      const E = () => lab.prog.rungs[0], has = (ty) => !!E() && E().cells.some((row) => row.some((x) => x && x.type === ty));
      const vis = (e) => !!e && e.getClientRects().length > 0;
      const first = (sel) => $$(sel, lab.el).find(vis);
      const steps = [
        { view: 'program', el: () => first('.tool[data-tool="NO"]'), txt: t('Tap the contact <b>-| |-</b>. A contact reads an input, here the push button PB1.'), ok: () => lab.tool === 'NO' || has('NO') },
        { view: 'program', el: () => first('.ladder-host rect.ph'), txt: t('Tap the first dashed box. The contact goes on the rung.'), ok: () => has('NO') },
        { view: 'program', el: () => first('.tool[data-tool="COIL"]'), txt: t('Now tap the coil <b>-( )-</b>. A coil switches an output, here the lamp L1.'), ok: () => lab.tool === 'COIL' || has('COIL') },
        { view: 'program', el: () => first('.ladder-host rect.ph-out') || first('.ladder-host svg'), txt: t('Tap the amber box on the right. Outputs always go there.'), ok: () => has('COIL') },
        { view: 'program', el: () => (lab.devButtons || []).find(vis), txt: t('The PLC runs already. Hold <b>PB1</b>: the rung turns green and lamp L1 goes on.'), ok: () => { let on = false; try { on = !!lab.m.bit('Q0.0'); } catch (e) { /* no machine yet */ } if (on) lit = 1; return !!lit && !on; } },   // seen on, and released again
        { view: 'task', el: () => first('[data-a="tests"]'), txt: t('Last step: tap <b>Run tests</b>. The app checks your program like a real commissioning.'), ok: () => !!$('.passed-banner', lab.el) },
      ];
      let i = -1, timer = 0, raf = 0, dead = false, lit = 0;
      const ring = h('<div class="tr-ring" aria-hidden="true"></div>');
      const tip = h(`<div class="tr-tip" role="status"><div class="tr-h"><span class="tr-n"></span><button class="lnk" data-skip>${t('Stop the tour')}</button></div><p></p></div>`);
      document.body.append(ring, tip);
      const stop = () => { if (dead) return; dead = true; clearInterval(timer); cancelAnimationFrame(raf); ring.remove(); tip.remove(); window.removeEventListener('hashchange', stop); tourOff = null; };
      tourOff = stop;
      window.addEventListener('hashchange', stop);
      $('[data-skip]', tip).onclick = stop;
      const place = () => {
        if (dead) return;
        const e = i >= 0 && steps[i] && steps[i].el();
        if (e) {
          const r = e.getBoundingClientRect(), pad = 6, W = window.innerWidth, H = window.innerHeight;
          ring.style.cssText = `left:${r.left - pad}px;top:${r.top - pad}px;width:${r.width + pad * 2}px;height:${r.height + pad * 2}px;display:block`;
          const tw = Math.min(340, W - 20), th = tip.offsetHeight || 110;
          const below = r.bottom + pad + 12 + th < H - 70 || r.top - pad - 12 - th < 62;
          tip.style.width = tw + 'px';
          tip.style.left = Math.max(10, Math.min(W - tw - 10, r.left + r.width / 2 - tw / 2)) + 'px';
          tip.style.top = (below ? Math.min(H - th - 10, r.bottom + pad + 12) : r.top - pad - 12 - th) + 'px';
          tip.classList.toggle('up', !below);
          tip.style.setProperty('--ax', Math.max(18, Math.min(tw - 18, r.left + r.width / 2 - parseFloat(tip.style.left))) + 'px');
        } else ring.style.display = 'none';
        raf = requestAnimationFrame(place);
      };
      const show = () => {
        const s = steps[i];
        if (s.view && lab.view !== s.view && window.innerWidth <= 1000) lab.setView(s.view);
        $('.tr-n', tip).innerHTML = steps.map((_, k) => `<i class="${k < i ? 'done' : k === i ? 'cur' : ''}"></i>`).join('') + `<span>${i + 1} / ${steps.length}</span>`;
        $('p', tip).innerHTML = s.txt;
        setTimeout(() => { const e = !dead && s.el(); if (e && e.scrollIntoView) e.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' }); }, 60);
      };
      const next = () => {
        if (dead) return;
        let k = Math.max(i, 0);
        if (i >= 0 && !steps[i].ok()) return;
        while (k < steps.length && steps[k].ok()) k++;    // what is already there needs no step
        if (k >= steps.length) { stop(); S.g.tour = 1; save(); finish(); return; }
        if (k !== i) { i = k; show(); }
      };
      const finish = () => {
        const s = guided() ? nextStep() : null;
        modal(t('Your first PLC program works'), `<div class="tr-end"><div class="tr-end-r"><span class="gd-c done"><i></i></span><span class="gd-c done coil"><i></i></span></div><p>${t('One contact, one coil: the button switches the lamp. Every PLC program, even a big one, is built from rungs like this.')}</p></div>`,
          [s ? { label: t('Next step') + ': ' + title(s), cls: 'go', run: () => go(s) } : { label: t('More tasks'), cls: 'go', run: () => { location.hash = 'path'; } }, { label: t('Stay here') }]);
      };
      i = -1; next(); if (!dead && i < 0) { i = 0; show(); }
      timer = setInterval(next, 220);
      place();
    }

    // ───────────────────────── report a problem ─────────────────────────
    function report() {
      const A = LL.APP, page = location.hash || '#home';
      const info = [`${A.name} ${A.version}`, `${t('Page')}: ${page}`, `${t('Language')}: ${LL.locale || 'en'}`, `${t('My PLC')}: ${(LL.BRANDS[S.brand] || LL.BRANDS.ll).name}`, `${t('Screen')}: ${window.innerWidth} x ${window.innerHeight} (x${window.devicePixelRatio || 1})`, `${t('Device')}: ${navigator.userAgent}`].join('\n');
      const body = `${t('What is wrong or not clear?')}\n\n\n\n${t('(If you can, add a picture of the screen.)')}\n\n-----\n${info}`;
      const url = `mailto:${SUPPORT}?subject=${encodeURIComponent(A.name + ' ' + A.version + ' · ' + page)}&body=${encodeURIComponent(body)}`;
      const m = modal(t('Report a problem'), `<div class="rep"><p>${tf('This opens your mail app with a message to {0}. Write what is wrong, add a picture of the screen if you can, and send it.', `<b>${SUPPORT}</b>`)}</p><p class="muted">${t('The app sends nothing by itself. These lines are put in the mail so the problem can be found:')}</p><pre>${esc(info)}</pre></div>`,
        [{ label: t('Open my mail app'), cls: 'go', run: () => { const a = document.createElement('a'); a.href = url; a.target = '_top'; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove(); } },
          { label: t('Copy the details'), run: () => { const txt = SUPPORT + '\n\n' + info; const ok = () => toast(t('Copied. Paste it into a mail.')); try { navigator.clipboard.writeText(txt).then(ok, () => toast(SUPPORT)); } catch (e) { toast(SUPPORT); } return false; } }, { label: t('Close') }]);
      return m;
    }

    return { home, done, lesson, lessonDone, taskDone, labReady, pageCheck, pagePlace, report, hello, guided, nextStep, plan, streakNow };
  }

  LL.Guide = { init };
})();
