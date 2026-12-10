# Part type: lessons (lessons-N)  — read COMMON.md first

Input en/<part>.json: an array of lessons {id, title, summary, body, takeaways[], mistakes[], sims?}. body is HTML with
markers [[hw:name]] (an interactive simulator) and [[sim:key]] (a live ladder example). sims gives, for each live
example, a note and the names of its inputs and outputs (by address).

Output: an array of the same lessons in the same structure: {id (unchanged), title, summary, body, takeaways, mistakes,
sims (same keys, same addresses, translated note and names)}. When split, each file is an array of whole lessons.

Rules:
- This is a course. Write it as an automation trainer of your country would: clear, precise, natural, short sentences.
  Re-phrase freely; never drop or add technical content.
- Keep every HTML tag with its attributes in the same order, every [[…]] marker, every address and instruction (I0.0,
  Q0.1, MW10, TON(T0,3s), SET, NC(I0.3)…), every number.
- Code inside <pre class="code"> and <code>: keep the code exactly; translate only comments (after //, inside (* *), and
  the text after RUNG on a rung line). Tables: translate the cells.
- Brand-specific names stay (TIA Portal, Studio 5000, OTE, OTL, %MW, TONR…).
- Takeaways and mistakes are short lines: keep them short.
