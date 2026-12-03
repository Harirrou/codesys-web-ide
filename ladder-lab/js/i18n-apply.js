/* PLC Start: puts the translated content into the data (lessons, tasks, quizzes, glossary, topics, paths, machine
 * guides, program comments). Loaded after lessons.js, challenges.js and topics.js, before the app draws anything.
 * In English nothing happens. The translations come from js/i18n-<locale>.js (see js/i18n.js). */
(function (G) {
  'use strict';
  const LL = G.LL;
  if (!LL || !LL.i18nData) return;
  const set = (o, k, v) => { if (o && typeof v === 'string' && v) o[k] = v; };
  const setArr = (o, k, v) => { if (o && Array.isArray(o[k]) && Array.isArray(v) && v.length === o[k].length) o[k] = v.slice(); };
  function apply() {
    const D = LL.i18nData();
    if (!D) return false;
    const trLd = (p) => LL.trProgram(p), trSt = (p) => LL.trST(p);
    const trProg = (p, lang) => (typeof p === 'string' ? (lang === 'st' ? trSt(p) : trLd(p)) : p);
    // ── tasks
    const T = D.tasks || {};
    (LL.CHALLENGES || []).forEach((c) => {
      const f = T[c.id];
      c.starter = trProg(c.starter, c.lang); c.solution = trProg(c.solution, c.lang);
      if (!f) return;
      set(c, 'title', f.title); set(c, 'brief', f.brief); set(c, 'proof', f.proof);
      setArr(c, 'hints', f.hints);
      if (Array.isArray(f.tests)) (c.tests || []).forEach((t, i) => set(t, 'name', f.tests[i]));
      if (c.fix && f.fix) ['complaint', 'why', 'real', 'who'].forEach((k) => set(c.fix, k, f.fix[k]));
      if (c.day && f.day) ['who', 'say'].forEach((k) => set(c.day, k, f.day[k]));
      if (c.options && Array.isArray(f.options)) c.options.forEach((o, i) => { const x = f.options[i]; if (x) { set(o, 't', x.t); set(o, 'why', x.why); } });
      if (c.tags && f.tags) Object.keys(c.tags).forEach((a) => set(c.tags, a, f.tags[a]));
      if (c.never && Array.isArray(f.never)) c.never.forEach((n, i) => set(n, 'msg', f.never[i]));
      if (c.forbid && Array.isArray(f.forbid)) { let j = 0; c.forbid.forEach((n) => { if (n && typeof n === 'object' && typeof n.msg === 'string') set(n, 'msg', f.forbid[j++]); }); }
      if (c.charts && Array.isArray(f.charts)) c.charts.forEach((s, i) => { const x = f.charts[i]; if (!x) return; set(s, 'title', x.title); if (s.names && x.names) Object.keys(s.names).forEach((a) => set(s.names, a, x.names[a])); });
    });
    // fix-it cases and commissioning days keep a copy of the complaint: make it again
    (LL.FIX_CASES || []).forEach((x) => { x.f = LL.fixInfo(x.c); });
    (LL.DAYS || []).forEach((d) => (d.jobs || []).forEach((x) => { x.f = LL.fixInfo(x.c); }));
    // ── lessons
    const L = D.lessons || {};
    (LL.LESSONS || []).forEach((l) => {
      Object.values(l.sims || {}).forEach((s) => { s.program = trProg(s.program, s.lang); });
      const f = L[l.id];
      if (!f) return;
      set(l, 'title', f.title); set(l, 'summary', f.summary); set(l, 'body', f.body);
      setArr(l, 'takeaways', f.takeaways); setArr(l, 'mistakes', f.mistakes);
      if (l.sims && f.sims) Object.entries(l.sims).forEach(([k, s]) => {
        const x = f.sims[k]; if (!x) return;
        set(s, 'note', x.note); set(s, 'label', x.label);
        if (s.inputs && x.inputs) Object.keys(s.inputs).forEach((a) => { if (s.inputs[a] && typeof s.inputs[a] === 'object') set(s.inputs[a], 'name', x.inputs[a]); });
        if (s.outputs && x.outputs) Object.keys(s.outputs).forEach((a) => { if (typeof s.outputs[a] === 'string') { if (x.outputs[a]) s.outputs[a] = x.outputs[a]; } else set(s.outputs[a], 'name', x.outputs[a]); });
      });
    });
    Object.values(LL.OPEN_PROGRAMS || {}).forEach((p) => { p.program = trProg(p.program, p.lang); });
    // ── quiz banks: by the English question
    const Q = D.quiz || {};
    ['QUIZ', 'QUIZ_IV', 'QUIZ_NET'].forEach((b) => (LL[b] || []).forEach((q) => {
      const f = Q[q.q];
      if (!f) return;
      set(q, 'why', f.why); setArr(q, 'a', f.a); set(q, 'q', f.q);
    }));
    // ── glossary: [French term, French definition, English term]
    const Gl = D.glossary || {};
    if (LL.GLOSSARY) LL.GLOSSARY = LL.GLOSSARY.map((e) => { const f = Gl[e[0]]; return f ? [f[0], f[1], e[0]] : e; });
    // ── course structure
    const M = D.misc || {};
    (LL.LEVELS || []).forEach((l) => { const f = (M.levels || {})[l.n]; if (f) { set(l, 'name', f.name); set(l, 'sub', f.sub); } });
    (LL.TOPICS || []).forEach((t) => {
      const f = (M.topics || {})[t.id]; if (!f) return;
      set(t, 'title', f.title); set(t, 'blurb', f.blurb); set(t, 'intro', f.intro);
      if (Array.isArray(f.quiz)) (t.quiz || []).forEach((q, i) => set(q, 'label', f.quiz[i]));
      if (t.tool) set(t.tool, 'title', f.tool);
    });
    (LL.PATHS || []).forEach((p) => {
      const f = (M.paths || {})[p.id]; if (!f) return;
      set(p, 'title', f.title); set(p, 'short', f.short); set(p, 'blurb', f.blurb);
      if (Array.isArray(f.stages)) p.stages.forEach((s, i) => { const x = f.stages[i]; if (x) { set(s, 'title', x.title); set(s, 'sub', x.sub); } });
    });
    if (Array.isArray(M.fixRanks)) (LL.FIX_RANKS || []).filter(Boolean).forEach((r, i) => set(r, 'name', M.fixRanks[i]));
    (LL.DAYS || []).forEach((d) => { const f = (M.days || {})[d.id]; if (f) { set(d, 'title', f.title); set(d, 'sub', f.sub); set(d, 'intro', f.intro); } });
    // ── how each Lab machine works
    const Gd = D.guide || {};
    Object.entries(LL.MACHINE_GUIDE || {}).forEach(([k, g]) => { const f = Gd[k]; if (f) setArr(g, 'how', f.how); });
    return true;
  }
  LL.localeApplied = apply();
})(typeof window !== 'undefined' ? window : globalThis);
