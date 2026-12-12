# How to do your part (read all of it)

You translate one part of PLC Start, a PLC / ladder-logic training app (web and Android), from English into the language
<L> named in your message. <L> is the language code: es (Spanish), it (Italian), nl (Dutch) or hi (Hindi).

Folder: /home/user/codesys-web-ide/ladder-lab/i18n/
- STYLE-COMMON.md and <L>/STYLE-<L in capitals>.md: the translation guide, the English technical words to keep, the tone
  and the fixed section names. Read both completely first and follow them strictly.
- <L>/devices.json: the names already chosen for every Lab machine and device: { machineId: { machine: [English, yours],
  inputs: { address: [English, yours] }, outputs: {…} } }. When a text names a machine, button, sensor, lamp or actuator
  of a Lab machine, use exactly that name.
- en/glossary.json (English) and <L>/glossary.<L>*.json (your language, same order): use the same terms.
- en/: the English input files. Never change them.
- <L>/: your output folder. Write only your own output files (Write tool). Do not run git. Do not edit any other file.

Output files: <L>/<part>.<L>.json, or several when it is long: <L>/<part>.<L>.a.json, <L>/<part>.<L>.b.json … (joined in
file-name order). Write at most about 40 000 characters per file, so no single write is too long. The JSON must be valid:
escape " inside JSON strings as \" (the HTML attributes use them), but the translated prose itself must never contain the
" character (use the quotes of your language guide).

When you are done, run: node /home/user/codesys-web-ide/ladder-lab/tools/i18n/check.js <L> <part>
Fix every ERROR. Read every WARNING (addresses that differ, English sentences left, no Devanagari in Hindi) and fix what
is wrong. Run it again until it prints OK. Then reply in at most 5 lines: done or not, and anything you were unsure about.
