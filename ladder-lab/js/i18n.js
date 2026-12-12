/* PLC Start: languages. Loaded first.
 * LL.locale is one of LL.LOCALES (saved in localStorage 'll-locale'; the first time it follows the language of the device).
 * Only the chosen language is loaded: this file adds js/i18n-<locale>.js right after itself (nothing for English).
 * Every visible text in the code goes through LL.t('text') or LL.tf('text with {0}', value):
 * in English they give back the text unchanged; in another language they look it up in LL.I18N[locale].ui.
 * The content (lessons, tasks, quizzes, glossary…) is translated by LL.applyLocale() in js/i18n-apply.js. */
(function (G) {
  'use strict';
  const LL = (G.LL = G.LL || {});
  LL.LOCALES = [{ id: 'en', name: 'English', short: 'EN' }, { id: 'fr', name: 'Français', short: 'FR' }, { id: 'es', name: 'Español', short: 'ES' },
    { id: 'it', name: 'Italiano', short: 'IT' }, { id: 'nl', name: 'Nederlands', short: 'NL' }, { id: 'hi', name: 'हिन्दी', short: 'HI' }];
  const known = (id) => LL.LOCALES.some((x) => x.id === id);
  let loc = 'en';
  try {
    const saved = G.localStorage && G.localStorage.getItem('ll-locale');
    const dev = G.navigator && String(G.navigator.language || '').slice(0, 2).toLowerCase();
    if (known(saved)) loc = saved;
    else if (known(dev)) loc = dev;
  } catch (e) { /* no storage: English */ }
  LL.locale = loc;
  LL.I18N = LL.I18N || {};
  // load the chosen language now, before the other scripts (in the browser; the tests load the file themselves).
  // If the file cannot load (offline and never loaded), the app simply stays in English.
  if (loc !== 'en' && !(LL.I18N_SRC && LL.I18N_SRC[loc]) && G.document && G.document.readyState === 'loading') {
    G.document.write('<script src="js/i18n-' + loc + '.js"><\/script>');
  }
  // the translations are stored as one JSON string (js/i18n-<locale>.js) and parsed only when that language is used
  const data = () => {
    if (LL.locale === 'en') return null;
    if (!LL.I18N[LL.locale] && LL.I18N_SRC && LL.I18N_SRC[LL.locale]) { try { LL.I18N[LL.locale] = JSON.parse(LL.I18N_SRC[LL.locale]); } catch (e) { LL.I18N[LL.locale] = {}; } }
    return LL.I18N[LL.locale] || null;
  };
  LL.i18nData = data;
  const dict = () => { const d = data(); return (d && d.ui) || null; };
  // a text without values
  LL.t = function (s) {
    const d = dict();
    if (!d) return s;
    const v = Object.prototype.hasOwnProperty.call(d, s) ? d[s] : null;
    return v == null ? s : v;
  };
  // a text with values: {0}, {1} … are replaced by the values (in the order of the English text)
  LL.tf = function (key) {
    const d = dict(), tpl = d && Object.prototype.hasOwnProperty.call(d, key) && d[key] != null ? d[key] : key, vals = arguments;
    return tpl.replace(/\{(\d+)\}/g, (m, i) => (+i + 1 < vals.length ? String(vals[+i + 1]) : m));
  };
  // comments inside programs: ladder (RUNG / NAME / BLOCK / PARAM text) and Structured Text ((* … *) and // …)
  LL.trProgram = function (text) {
    const d = data(), P = d && d.prog && d.prog.ladder;
    if (!P || typeof text !== 'string' || text.indexOf('\n') < 0 && !/^(RUNG|NAME)\b/i.test(text)) return text;
    const tr = (c) => { const k = c.trim(); return k && P[k] != null ? c.replace(k, () => P[k]) : c; };
    return text.split('\n').map((l) => {
      let m;
      if ((m = /^(\s*(?:RUNG|NAME)\b\s*)(.*)$/i.exec(l))) return m[1] + tr(m[2]);
      if ((m = /^(\s*(?:BLOCK|FB|FC)\s+[A-Za-z_]\w*\s+)(.+)$/i.exec(l))) return m[1] + tr(m[2]);
      if ((m = /^(\s*PARAM\s+(?:IN|OUT|INOUT)\s+[A-Za-z_]\w*\s*(?:BOOL|INT)?\s+)(.+)$/i.exec(l))) return m[1] + tr(m[2]);
      return l;
    }).join('\n');
  };
  LL.trST = function (src) {
    const d = data(), P = d && d.prog && d.prog.st;
    if (!P || typeof src !== 'string') return src;
    const tr = (c) => { const k = c.trim(); return k && P[k] != null ? c.replace(k, () => P[k]) : c; };
    return src.replace(/\(\*([\s\S]*?)\*\)/g, (m, c) => '(*' + tr(c) + '*)').replace(/\/\/([^\n]*)/g, (m, c) => '//' + tr(c));
  };
  LL.setLocale = function (id) {
    try { G.localStorage.setItem('ll-locale', id); } catch (e) { /* private mode */ }
    if (G.location) G.location.reload();
  };
  if (G.document && G.document.documentElement) G.document.documentElement.lang = loc;
})(typeof window !== 'undefined' ? window : globalThis);
