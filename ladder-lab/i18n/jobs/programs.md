# Part type: program comments (programs)  — read COMMON.md first

Input en/programs.json: {ladder: [..], st: [..]}. "ladder" are comments that stand on a rung of a ladder program (the text
after RUNG), program names (after NAME), block comments and parameter comments. "st" are comments inside Structured Text
programs (between (* *) or after //).

Output <L>/programs.<L>.json (or .a .b …, each {"ladder": {…}, "st": {…}}, they are merged):
{"ladder": {"English": "yours", …}, "st": {"English": "yours", …}} with EVERY English string as a key, copied exactly.
These comments are short labels on a rung: keep them short, in the style of real PLC comments written by technicians of
your country (English technical words kept, as the guide says). Keep addresses, instruction names, arrows, numbers and
code words unchanged. Never put (* or *) inside an ST comment, and keep line breaks exactly where the English has them.
