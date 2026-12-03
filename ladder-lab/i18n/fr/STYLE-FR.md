# PLC Start: French translation guide (read all of it before you start)

PLC Start teaches PLC programming (ladder logic, Structured Text, machines, wiring, networks, fault finding) from beginner
to job-interview level. The readers are French-speaking technicians, apprentices (BTS CRSA, BTS Électrotechnique, Bac Pro
MELEC / MSPC, IUT GEII), maintenance staff and engineers. The English source is deliberately simple. The French must read
as if a French automation trainer had written it: precise, natural, professional, short sentences. **Not** a word-for-word
translation. Re-phrase freely when French says it better, but never add or drop technical content.

## Voice and tone
- Use **vous** everywhere. Imperative for instructions: « Appuyez sur START », « Lancez les tests », « Ajoutez un réseau ».
- Short, clear sentences, like the English. No slang, no exclamation marks unless the English has one.
- Keep the meaning of jokes or images, but make them natural in French (« La scie qui s’est réveillée » is the right kind of title).
- Titles in sentence case: « Temporisation au déclenchement », not « Temporisation Au Déclenchement ».

## Never change
- Addresses and code: I0.0, Q0.3, M10.0, MW10, MD20, AIW30, %IX0.3, %MW2, W2.04, DB1.DBW2, T0, C0, SM0.1, TON(T0,3s),
  NO(I0.0), NC(I0.3), COIL(Q0.0), SET, RST, CMP(MW0>=3), MOV, ADD, CTU, P(…), N(…), CALL(…), IF … THEN, := , END_IF,
  data types (BOOL, INT, DINT, REAL, WORD, TIME, STRING), FB / FC names (FB_Motor), variable names (Start, Motor_Run).
- Brand and product names: Siemens, TIA Portal, S7-1200, Rockwell, Studio 5000, Allen-Bradley, CODESYS, TwinCAT, Beckhoff,
  Schneider Electric, Modicon, EcoStruxure Machine Expert, Omron, Sysmac Studio, CX-Programmer, PROFINET, EtherNet/IP,
  EtherCAT, Modbus, IO-Link, AS-i, HART, OPC UA, MQTT, PLCopen, IEC 61131-3, GRAFCET (keep), PackML…
- The product name « PLC Start ».
- Panel labels written in capitals in the source: START, STOP, RESET, AUTO, MANUAL, RUN, ON, OFF, OK, PB1, SW1, L1, K1, Y1.
  Keep them exactly. (« Appuyez sur START », « le voyant L1 », « la sortie passe à ON ».)
- HTML tags and their attributes, placeholders {0} {1} …, [[hw:…]] and [[sim:…]] markers, entities like &gt; &lt; &amp;.
  Keep the same tags **in the same order**. You may move words around them.
- Program text and code samples (inside <pre class="code">, <code>, program strings): keep the code. You may translate
  only comments in code: `// …` and `(* … *)` and the text after RUNG on a rung line.
- Decimal point stays a point (1.5 s, 0.1 s) because the PLC values and the code use points. Units: s, ms, mm, bar, %, V, A,
  kW, Hz, °C stay.

## Typography
- Write a normal space before « : ; ! ? » and inside « ». A script turns them into non-breaking spaces later.
- Quotes: « … » in prose. Never use the double quote character " in a translation (it breaks HTML attributes).
- Apostrophe: write it as ’ (U+2019) in prose: « l’automate », « d’entrée ».
- Do not use &, < or > in prose: write « et », « inférieur à ». (They are allowed only where the source already has
  &amp; &lt; &gt; or code.)
- Do not use the em dash (—). Use a colon, a comma or a new sentence.

## Vocabulary (mandatory; consistency matters more than style)
| English | French |
|---|---|
| PLC | automate (programmable), API in short (« l’API », « les API ») |
| ladder logic, ladder diagram | langage à contacts (Ladder, LD); « le Ladder » |
| rung | réseau (pl. réseaux) |
| contact NO / NC | contact NO (normalement ouvert) / contact NF (normalement fermé). In code it stays NC(…) |
| coil | bobine |
| set / reset coil | bobine SET / RESET (mise à 1 / mise à 0) |
| seal-in, latching (circuit) | auto-maintien |
| latch (verb), latched | mémoriser, mémorisé ; « verrouiller » only for interlocks |
| interlock | verrouillage (mutuel) |
| memory bit, internal relay | bit mémoire (M) (Siemens: mémento) |
| bit / byte / word / double word | bit / octet / mot / double mot |
| scan, scan cycle | cycle automate (scrutation) ; « à chaque cycle » |
| scan time | temps de cycle |
| first scan | premier cycle |
| rising / falling edge | front montant / front descendant |
| one-shot, one-scan pulse | impulsion d’un cycle |
| timer | temporisation (tempo) |
| on-delay (TON) | temporisation à la montée (TON) |
| off-delay (TOF) | temporisation à la retombée (TOF) |
| pulse timer (TP) | impulsion (TP) |
| retentive timer (RTO, TONR) | temporisation rémanente (RTO / TONR) |
| elapsed time / preset time | temps écoulé (ET) / durée de consigne (PT) |
| counter, count up / down | compteur, compteur / décompteur |
| preset value / current value | présélection (PV) / valeur courante (CV) |
| retentive (memory) | rémanent(e) |
| power cut | coupure de courant |
| input / output, I/O | entrée / sortie, E/S |
| I/O list | liste des E/S |
| I/O check | test des E/S |
| sensor | capteur |
| photo-eye | cellule photoélectrique |
| proximity sensor (inductive) | détecteur de proximité (inductif) |
| limit switch | fin de course |
| push button / maintained switch | bouton-poussoir / commutateur (à accrochage) |
| selector switch | sélecteur |
| emergency stop, E-stop | arrêt d’urgence (AU) |
| lamp, pilot light | voyant |
| horn, buzzer | klaxon, avertisseur sonore |
| contactor | contacteur |
| overload relay | relais thermique |
| motor protection circuit breaker | disjoncteur moteur |
| fuse | fusible |
| terminal (strip) | borne (bornier) |
| wiring, to wire | câblage, câbler |
| cabinet | armoire électrique |
| drawing, schematic | schéma |
| cylinder (pneumatic) | vérin |
| single-acting / double-acting | simple effet / double effet |
| directional valve, 5/2 valve | distributeur, distributeur 5/2 |
| solenoid (valve coil) | bobine (électrodistributeur), électrovanne for process valves |
| process valve (water, product) | vanne |
| spring return / bistable | rappel par ressort / bistable |
| flow control (throttle) | limiteur de débit (réducteur de débit) |
| vacuum, suction cup, vacuum generator | vide, ventouse, générateur de vide (venturi) |
| conveyor, belt | convoyeur, tapis |
| pump, tank, level | pompe, cuve (réservoir), niveau |
| VFD, frequency inverter | variateur de vitesse (variateur de fréquence) |
| soft starter | démarreur progressif |
| star-delta | étoile-triangle |
| direct-on-line start | démarrage direct |
| servo, axis, homing, jog | servomoteur, axe, prise d’origine, marche par à-coups (jog) |
| encoder | codeur |
| high-speed counter | compteur rapide |
| HMI | IHM (interface homme-machine) |
| alarm, acknowledge | alarme, acquitter (acquittement) |
| setpoint / process value / control output | consigne / mesure / sortie de régulation |
| PID controller, loop | régulateur PID, boucle de régulation |
| analog, scaling | analogique, mise à l’échelle |
| OEE | TRS (taux de rendement synthétique) |
| recipe | recette |
| state machine, step, transition | machine à états, étape, transition |
| sequence | séquence (cycle) |
| function block (FB), function (FC), instance | bloc fonctionnel (FB), fonction (FC), instance |
| data block (DB) | bloc de données (DB) |
| static / temporary variable | variable statique / temporaire |
| Structured Text | texte structuré (ST) |
| tag (Rockwell), symbol | variable (tag chez Rockwell), mnémonique |
| address, overlap | adresse, chevauchement (« se chevauchent ») |
| assignment list | liste d’affectation |
| cross-reference | références croisées |
| watch table | table de visualisation |
| forcing, to force | forçage, forcer |
| online / offline | en ligne / hors ligne |
| download (PC → PLC) / upload (PLC → PC) | charger dans l’automate / charger depuis l’automate |
| diagnostic buffer | mémoire tampon de diagnostic |
| watchdog | chien de garde |
| life word, heartbeat | mot de vie |
| handshake | échange de signaux (handshake) |
| fieldbus | bus de terrain |
| safety relay / safety PLC | relais de sécurité / automate de sécurité |
| light curtain / guard door | barrière immatérielle / protecteur mobile (porte de protection) |
| commissioning | mise en service |
| fault finding, troubleshooting | dépannage, recherche de pannes |
| hand-over (to the customer) | réception (« signer la réception ») |
| FAT / SAT | FAT / SAT (essais de réception en usine / sur site) |
| timing chart | chronogramme |
| trend | courbe (de tendance) |
| lesson / task / challenge | leçon / exercice / exercice (défi only in a playful title) |
| hint / solution / stars | indice / solution / étoiles |
| path, guided path | parcours, parcours guidé |
| topic | thème |
| level | niveau |
| quiz, streak, best | quiz, série, record |
| job interview | entretien d’embauche |
| progress | progression |
| Lab (the simulator page) | Labo |
| Run (the PLC) / Step / Reset | Lancer / Pas à pas / Réinitialiser |
| Run tests | Lancer les tests |

## Section names (use exactly these)
Learn = Apprendre · Lab = Labo · Circuits = Circuits · Path = Parcours · Challenges = Exercices · Fix it = Dépannage ·
Quiz = Quiz · Glossary = Glossaire · Home = Accueil · Tasks = Exercices · Build it = Programmer · Chart it = Chronogrammes ·
Commissioning day = Journée de mise en service · Memory & addresses = Mémoire et adresses · Calculators = Calculateurs ·
Fix it ranks: Easy = Facile, Tricky = Rusé, Nasty = Vicieux, Expert = Expert.

## Quality checklist before you finish
- Same tags, same order. Same placeholders. Code unchanged. No " character added.
- The French is idiomatic. Read each sentence again: would a French trainer write it like this?
- Consistent vocabulary with the table above, and with the device names in `devices-fr.json` when it exists.
