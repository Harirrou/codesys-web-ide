# Part type: interface texts (ui-N)  — read COMMON.md first

Input en/<part>.json: an array of entries {k, f, at?}: k = an English text exactly as it appears in the app (buttons,
labels, messages, tooltips, page texts, calculator texts…). {0} {1} … are values put in at run time. f = source file.
at = the line of code it comes from (only to help you see where it is used).

Output: ONE JSON object (or several, split as said in COMMON.md) that maps every English k (copied exactly, character for
character) to its translation, or to null when the text must not be translated: CSS, code, identifiers, a brand or
product name alone, a unit alone, an address alone, or a string that the program compares with. If a text is shown to
people, translate it.

Rules:
- Keep every placeholder {0} {1} … (you may move them), every HTML tag with its attributes in the same order. Translate the
  values of title, aria-label and placeholder attributes inside a key.
- A key that starts or ends mid-sentence is a fragment of a longer sentence: translate it so it still fits the same place.
- Buttons and tabs: short. On a phone a button has room for about 14 characters.
- Code samples (Structured Text, Siemens / Rockwell / Omron / Schneider instruction syntax, ladder text): keep the code,
  translate only the comment after // or inside (* *).
- Search keyword lists (words without a sentence, used to find a calculator or a page): ADD your words after the English
  ones instead of replacing them, so both languages find it.
- Calculators: use the correct technical terms of your language (cable cross-section, voltage drop, flow, pressure,
  torque, power, efficiency, slip…).
