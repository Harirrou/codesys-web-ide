# PLC Start: translation guide for Spanish, Italian, Dutch and Hindi (read all of it first)

PLC Start teaches PLC programming (ladder logic, Structured Text, machines, wiring, networks, fault finding) from beginner
to job-interview level. The readers are technicians, apprentices, students, maintenance staff and engineers. The English
source is deliberately simple. The translation must read as if an experienced automation trainer from that country had
written it: precise, natural, professional, short sentences. **Not** word-for-word. Re-phrase freely when your language says
it better, but never add or drop technical content.

Each language also has its own short guide (STYLE-ES.md, STYLE-IT.md, STYLE-NL.md, STYLE-HI.md): tone, quotes, section names.
Read it too. When the two disagree, the language guide wins.

## Rule 1: keep the English technical words (the owner of the app asked for this)
Automation people in every country use the English words of the PLC software, the manuals and job interviews. Keep these
words **in English, in Latin letters** (also in Hindi), and build a natural sentence around them in your language
(your articles, your verbs, your word order). Do not explain them every time; the glossary explains them.

Keep in English:
- PLC, ladder (ladder logic, ladder diagram), rung, NO / NC contact, coil, SET / RESET coil, seal-in, latch, interlock
- scan, scan cycle, scan time, first scan, rising edge, falling edge, one-shot
- timer, on-delay timer, off-delay timer, pulse timer, retentive timer, TON, TOF, TP, RTO, TONR, preset, elapsed time
- counter, up counter, down counter, CTU, CTD, current value, accumulator
- bit, byte, word, double word, DWORD, tag, retentive (retain), memory bit, address, I/O
- HMI, VFD, PID, setpoint, fieldbus, watchdog, heartbeat, handshake, timeout
- Structured Text (ST), function block (FB), function (FC), data block (DB), instance, OB
- encoder, servo, homing, jog, state machine
- forcing (to force), online, offline, download, upload, watch table, cross-reference
- FAT, SAT, OEE, I/O check, debug
When your language writes the word almost the same way (contact → contacto / contatto / contact; bit; servo), use your
spelling. Use local words for everyday things that are not software jargon: input / output (entrada, ingresso, ingang…
but **Hindi keeps input / output in English**), push button, switch, lamp, motor, pump, valve, cylinder, conveyor, tank,
wire, cabinet, fuse, sensor (Hindi: sensor), machine, fault, alarm, test, lesson, task.
The section names in your language guide are fixed: use them exactly.

## Rule 2: never change
- Addresses and code: I0.0, Q0.3, M10.0, MW10, MD20, AIW30, %IX0.3, %MW2, W2.04, DB1.DBW2, T0, C0, SM0.1, TON(T0,3s),
  NO(I0.0), NC(I0.3), COIL(Q0.0), SET, RST, CMP(MW0>=3), MOV, ADD, CTU, P(…), N(…), CALL(…), IF … THEN, :=, END_IF,
  data types (BOOL, INT, DINT, REAL, WORD, TIME, STRING), FB / FC names (FB_Motor), variable names (Start, Motor_Run).
- Brand and product names: Siemens, TIA Portal, S7-1200, Rockwell, Studio 5000, Allen-Bradley, CODESYS, TwinCAT, Beckhoff,
  Schneider Electric, Modicon, EcoStruxure Machine Expert, Omron, Sysmac Studio, CX-Programmer, Mitsubishi, PROFINET,
  EtherNet/IP, EtherCAT, Modbus, IO-Link, AS-i, HART, OPC UA, MQTT, PLCopen, IEC 61131-3, GRAFCET, PackML…
- The product name « PLC Start ».
- Panel labels written in capitals in the source: START, STOP, RESET, AUTO, MANUAL, RUN, ON, OFF, OK, PB1, SW1, L1, K1, Y1.
  Keep them exactly.
- HTML tags and their attributes, placeholders {0} {1} …, [[hw:…]] and [[sim:…]] markers, entities like &gt; &lt; &amp;.
  Keep the same tags **in the same order** (you may move words around them). Translate the text of title="…",
  aria-label="…", placeholder="…" and alt="…" attributes.
- Program text and code samples (inside <pre class="code">, <code>, program strings): keep the code. Translate only
  comments in code: `// …` and `(* … *)`, and the text after RUNG / NAME on a rung line.
- Decimal point stays a point (1.5 s, 0.1 s) because the PLC values and the code use points. Units: s, ms, mm, bar, %, V,
  A, kW, Hz, °C stay. Digits stay Western digits 0-9 (also in Hindi).

## Rule 3: characters
- Never use the double quote character " in a translation (it breaks the code). Use the quotes of your language guide.
- Apostrophe: write ’ (U+2019) in prose.
- Do not use &, < or > in prose (write the word). They are allowed only where the source already has &amp; &lt; &gt; or code.
- Do not use the em dash (—). Use a colon, a comma or a new sentence.
- No space at the start or the end of a translation.

## Rule 4: special texts
- Short labels (device names, buttons, labels drawn on machine pictures, table headers) must stay short: they are drawn
  in small boxes. Prefer the term a technician would write on a cabinet door or an I/O list.
- Test step descriptions and failure messages are sentence fragments joined by the program: keep the fragment form so it
  still fits (e.g. "press and hold {0}" is a step, use the form your language uses for steps in a test procedure;
  "expected {0} = {1} but it is {2}." is a message).
- Some texts are joined with a value before or after them. Keep the same kind of phrase so the result reads well.
- Single words that are shown alone (e.g. a menu entry) are translated; if the word is a code word, a unit, an address or a
  brand alone, return null in UI files (null = keep the English).

## Quality checklist before you finish
- Same tags, same order. Same placeholders. Code unchanged. No " character added.
- Read each sentence again: would an automation trainer from that country write it like this?
- Consistent vocabulary: the English technical words above, the section names of your guide, and the device names already
  chosen in `i18n/<lang>/devices.md` when it exists.
