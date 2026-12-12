// node tools/guide-q.js [show] — picks up to 3 quiz questions for each lesson of the ladder path (guided mode asks
// them after the lesson) and writes js/guide-data.js. The pick is by shared words between the lesson and the question;
// FIX holds hand-made lists. Run it again after you add, remove or reorder questions in LL.QUIZ.
const path = require('path'), fs = require('fs'); const root = path.join(__dirname, '..');
const line = fs.readFileSync(path.join(root, 'tests/run.js'), 'utf8').split('\n')[2];
eval(line.slice(0, line.indexOf(']') + 1)).forEach((m) => require(path.join(root, 'js', m + '.js')));
const LL = globalThis.LL;
const FIX = { 'what-is-plc': [115, 116], 'scan-cycle': [60, 116], addresses: [64, 69, 119], 'nc-contact': [117, 65, 66], 'scan-traps': [77, 60], edges: [76, 198, 128],
  'compare-math': [92, 93], 'video-circuit': [254, 107], drives: [32, 33], 'servo-hmi': [217, 218], 'motion-practice': [211, 210], drawings: [20, 21], 'production-data': [256, 9],
  'hmi-texts': [233, 176], 'data-blocks': [236, 235], protocols: [197, 13], heartbeat: [15, 16], modes: [], 'project-setup': [], 'project-method': [], 'lift-control': [] };
const STOP = new Set('the a an of to in is it and or on off for with that this what which when you your does do not no at as by be are was if from then than can will its has have one two after before into only all each how why where same more most must should would there their they them out up down over under between while still also but so any some many much new old use used using set get make made done goes go comes come keep stay next first last time times plc program rung'.split(' '));
const tok = (s) => String(s || '').toLowerCase().replace(/<[^>]+>/g, ' ').match(/[a-z][a-z0-9.-]{2,}/g) || [];
const Q = LL.QUIZ.map((q) => new Set(tok(q.q + ' ' + q.a.join(' ') + ' ' + q.why).filter((w) => !STOP.has(w))));
const df = {}; Q.forEach((s) => s.forEach((w) => { df[w] = (df[w] || 0) + 1; }));
const idf = (w) => Math.log(1 + Q.length / (df[w] || 0.5));
const ids = ['what-is-plc', 'scan-cycle']; LL.PATH_BY_ID.ladder.stages.forEach((st) => st.lessons.forEach((id) => { if (!ids.includes(id)) ids.push(id); }));
const out = {};
ids.forEach((id) => { const l = LL.LESSONS.find((x) => x.id === id); if (!l) throw new Error('no lesson ' + id);
  const w = {}; const add = (s, k) => tok(s).forEach((t) => { if (!STOP.has(t)) w[t] = Math.max(w[t] || 0, k); });
  add(l.title, 3); add(l.summary, 2); add((l.takeaways || []).join(' '), 1.5); add(l.body, 0.6);
  let sc = LL.QUIZ.map((q, i) => { let s = 0; Q[i].forEach((t) => { if (w[t]) s += w[t] * idf(t); }); s /= Math.sqrt(Q[i].size + 4); if (q.l > l.level) s *= 0.35; else if (q.l < l.level - 1) s *= 0.8; return [s, i]; }).sort((a, b) => b[0] - a[0]);
  sc = sc.filter((x) => x[0] >= 4.5 && x[0] >= sc[0][0] * 0.42).slice(0, 3);
  const pick = FIX[id] || sc.map((x) => x[1]);
  if (pick.length >= 2) out[id] = pick;
  if (process.argv[2] === 'show') console.log(`${id} (L${l.level}) ${l.title.slice(0, 40)}\n` + pick.map((i) => `   [${i}] L${LL.QUIZ[i].l} ${LL.QUIZ[i].q.slice(0, 84)}`).join('\n')); });
fs.writeFileSync(path.join(root, 'js/guide-data.js'), `/* PLC Start: the questions guided mode asks after a lesson. Made by tools/guide-q.js: do not edit by hand.\n * lesson id -> indexes in LL.QUIZ. */\n(function (G) { const LL = (G.LL = G.LL || {}); LL.GUIDE_Q = ${JSON.stringify(out)}; })(typeof window !== 'undefined' ? window : globalThis);\n`);
console.log(Object.keys(out).length + ' of ' + ids.length + ' lessons have questions');
