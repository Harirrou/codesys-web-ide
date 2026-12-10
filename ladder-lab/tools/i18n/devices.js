/* Lists the device names of every Lab machine in English and in one language, for the translators.
 *   node tools/i18n/devices.js <lang>   →  i18n/<lang>/devices.json  { machineId: { machine: [en, xx], inputs: { addr: [en, xx] }, outputs: {…} } }
 * The translation of a name comes from i18n/<lang>/ui-plants-1.<lang>*.json (null or missing = kept in English). */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '../..'), L = process.argv[2];
['i18n', 'engine', 'st', 'plants', 'plants-robot', 'plants-starters', 'plants-valves', 'plants-life'].forEach((f) => require(path.join(ROOT, 'js', f + '.js')));
const LL = globalThis.LL, dir = path.join(ROOT, 'i18n', L);
const dict = {};
fs.readdirSync(dir).filter((f) => f.startsWith('ui-plants-1.' + L + '.') && f.endsWith('.json')).sort().forEach((f) => Object.assign(dict, JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))));
const tr = (s) => [s, typeof dict[s] === 'string' ? dict[s] : s];
const out = {};
LL.PLANT_ORDER.forEach((id) => {
  const p = LL.Plants[id], o = { machine: tr(p.name), inputs: {}, outputs: {} };
  (p.inputs || []).forEach((i) => { if (i.addr && i.name) o.inputs[i.addr] = tr(i.name); });
  (p.outputs || []).forEach((q) => { if (q.addr && q.name) o.outputs[q.addr] = tr(q.name); });
  out[id] = o;
});
fs.writeFileSync(path.join(dir, 'devices.json'), JSON.stringify(out, null, 1));
console.log(L + ': devices of ' + Object.keys(out).length + ' machines, ' + Object.keys(dict).length + ' plant texts');
