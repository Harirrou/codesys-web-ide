# Prompt for Claude in Chrome: release 1.16.0 and add 4 store languages

Copy everything below the line into Claude in Chrome, with Google Play Console open and you logged in.
Have this file on your computer: `plc-start-1.16.0.aab`.

---

You are helping me update my Android app "PLC Start" (package `com.tryplc.app`) in Google Play Console
(https://play.google.com/console). I am logged in. Do the 2 jobs below with the exact texts given. Rules:

- Do NOT pay anything, do NOT accept new legal agreements, do NOT change account settings, do NOT delete anything.
- Do NOT change the English listing, the images, the price, the countries or the app content forms.
- When a step needs me (choosing a file from my computer, a password, an identity check, a legal checkbox,
  or anything not written here), STOP and tell me exactly what to do.
- Do NOT press "Send for review", "Start rollout" or "Publish" without asking me first.
- Copy the texts exactly as they are (letters, accents, spaces, line breaks). Do not translate or shorten them.
- After each page, press Save and tell me in short simple English what you filled in.
- If a page looks different from these notes, or a language is already there with other text, tell me before you change it.

## Job 1: new release 1.16.0

1. Go to Test and release, open the same track as my last release (if you are not sure which one, ask me).
2. Create a new release.
3. App bundle: `plc-start-1.16.0.aab` (ask me to choose the file). Version code is 16, version name 1.16.0.
   It is signed with my upload key; no password is needed.
4. Release name: `1.16.0`
5. Release notes. Add one entry for each language below:

```
<en-US>
The app is now in 6 languages: English, French, Spanish, Italian, Dutch and Hindi. Change the language with the language button at the top of the screen. The app loads only the language you choose.
</en-US>
<fr-FR>
L’application est maintenant disponible en 6 langues : anglais, français, espagnol, italien, néerlandais et hindi. Changez de langue avec le bouton de langue en haut de l’écran. L’application ne charge que la langue choisie.
</fr-FR>
<es-ES>
La aplicación ya está disponible en 6 idiomas: inglés, francés, español, italiano, neerlandés y hindi. Cambia de idioma con el botón de idioma en la parte superior de la pantalla. La aplicación solo carga el idioma que eliges.
</es-ES>
<es-419>
La aplicación ya está disponible en 6 idiomas: inglés, francés, español, italiano, neerlandés y hindi. Cambia de idioma con el botón de idioma en la parte superior de la pantalla. La aplicación solo carga el idioma que eliges.
</es-419>
<it-IT>
L’app ora è disponibile in 6 lingue: inglese, francese, spagnolo, italiano, olandese e hindi. Cambia lingua con il pulsante della lingua in alto sullo schermo. L’app carica solo la lingua che scegli.
</it-IT>
<nl-NL>
De app is nu beschikbaar in 6 talen: Engels, Frans, Spaans, Italiaans, Nederlands en Hindi. Wissel van taal met de taalknop bovenaan het scherm. De app laadt alleen de taal die je kiest.
</nl-NL>
<hi-IN>
अब app 6 भाषाओं में है: English, French, Spanish, Italian, Dutch और हिंदी। भाषा बदलने के लिए स्क्रीन के ऊपर भाषा वाला बटन दबाएँ। App सिर्फ़ वही भाषा load करता है जो आप चुनते हैं।
</hi-IN>
```

   If a language is not in the store listing yet, Play Console may ignore its note: that is OK.
6. Save, then show me the summary and any errors or warnings. Ask me before you roll it out.

## Job 2: add 4 languages to the store listing

Go to Grow users → Store presence → Main store listing → Manage translations → Add your own translations.
Add each language below, paste its 3 texts, and use the same images as the English listing.
Check that each text is not longer than the limit (name 30, short description 80, full description 4000).

### Spanish (Spain) – es-ES

App name:
```
PLC Start: Aprende Ladder
```
Short description:
```
Aprende Ladder: 94 lecciones, simulador de 58 máquinas, 278 ejercicios.
```
Full description:
```
PLC Start te enseña a programar un PLC en lenguaje ladder, desde el primer contacto hasta el nivel de una entrevista de trabajo. No solo lees: escribes el programa, lo ejecutas en una máquina en pantalla y unas pruebas lo comprueban como lo haría un técnico de puesta en marcha.

QUÉ ENCONTRARÁS

• 94 lecciones cortas. Cada una explica qué es una instrucción, para qué sirve y dónde se usa, con un rung en vivo que puedes pulsar.
• El Lab: un editor ladder y un simulador de PLC. Contactos, coils, SET / RESET, timers, counters, comparaciones, cálculos, registros de desplazamiento, function blocks, data blocks, PID y control de ejes. El verde muestra por dónde pasa la corriente. Avanza scan a scan, fuerza entradas, observa valores y una gráfica de tendencia.
• 58 máquinas que controlar: motor, cinta transportadora, tanque de agua, semáforo, cilindros neumáticos, línea de embotellado, túnel de lavado, ascensor, paletizador, celda robotizada, eje servo y muchas más.
• 278 ejercicios, de fáciles a difíciles. Pulsa «Ejecutar pruebas»: la aplicación pulsa los botones, espera y comprueba las salidas. Primero las pistas, la solución al final.
• Diagnóstico: máquinas que casi funcionan. Una queja del operario, un programa que parece correcto y una situación en la que todo falla. Encuentra la falla y gana estrellas.
• Día de puesta en marcha: un puesto de taladrado, ocho misiones, desde la prueba de I/O hasta el ensayo de corte de corriente y la entrega al cliente.
• Diagramas de tiempo: lee un programa y dibuja sus salidas, o lee un diagrama de tiempo y escribe el programa.
• Memoria y direcciones: un panel de pilotos para entender dónde está cada bit en Siemens, CODESYS, Schneider, Omron y Rockwell, y por qué dos direcciones pueden solaparse.
• Circuitos: cablea esquemas de mando reales con contactores, timers y relés térmicos (arranque directo, inversión de giro, estrella-triángulo y más), ponlos en tensión y pruébalos.
• Structured Text (ST) como segundo lenguaje después del ladder.
• Quizzes con más de 650 preguntas: predecir una salida, leer un programa, timers y counters, redes industriales, direcciones de memoria y las preguntas de las entrevistas de trabajo con una respuesta modelo.
• 76 calculadoras para tus proyectos: llenar un tanque, dimensionar una bomba, una tubería, un cable o una fuente de alimentación, escalar un valor analógico. Cada una muestra la fórmula con tus valores.
• Un glosario de 373 términos (con el término en inglés) y una hoja de referencia para imprimir.

PENSADO PARA APRENDER

• Funciona sin internet.
• Sin cuenta, sin publicidad, sin seguimiento. Tu progreso se queda en tu teléfono.
• Tema claro y oscuro, teléfono y tablet.
• En 6 idiomas: inglés, francés, español, italiano, neerlandés y hindi. La aplicación solo carga el idioma que eliges.
• Exporta tu trabajo a un archivo e impórtalo en otro dispositivo.
• El programa puede mostrarse al estilo de las grandes familias de PLC, para llevar lo aprendido al software que usas en el trabajo.

PARA QUIÉN

Estudiantes, electricistas, técnicos de mantenimiento e ingenieros que empiezan con los PLC, o que se preparan para un examen o una entrevista de trabajo.

IMPORTANTE

PLC Start es un simulador de formación. No se conecta a un PLC real y no debe usarse para controlar ni supervisar una máquina real. Sigue siempre la documentación del fabricante y las normas de seguridad de tu planta.

PLC Start es una aplicación independiente. No ha sido creada, ni está vinculada, ni está aprobada por ningún fabricante de PLC. Los nombres de productos de otras empresas pertenecen a sus propietarios y se usan solo para describir lo que puedes aprender.
```
Then add Spanish (Latin America) – es-419 with exactly the same 4 texts.

### Italian – it-IT

App name:
```
PLC Start: Impara il Ladder
```
Short description:
```
Impara il Ladder: 94 lezioni, simulatore con 58 macchine, 278 esercizi.
```
Full description:
```
PLC Start ti insegna a programmare un PLC in linguaggio ladder, dal primo contatto fino al livello di un colloquio di lavoro. Non ti limiti a leggere: scrivi il programma, lo fai girare su una macchina a schermo e dei test lo verificano come farebbe un tecnico di messa in servizio.

COSA TROVI

• 94 lezioni brevi. Ognuna spiega cos’è un’istruzione, a cosa serve e dove si usa, con un rung dal vivo che puoi premere.
• Il Lab: un editor ladder e un simulatore di PLC. Contatti, coil, SET / RESET, timer, counter, confronti, calcoli, registri a scorrimento, function block, data block, PID e controllo assi. Il verde mostra dove passa la corrente. Avanza scan per scan, forza gli ingressi, osserva i valori e un grafico di andamento.
• 58 macchine da controllare: motore, nastro trasportatore, serbatoio dell’acqua, semaforo, cilindri pneumatici, linea di imbottigliamento, impianto di lavaggio, ascensore, pallettizzatore, cella robotizzata, asse servo e molte altre.
• 278 esercizi, dai più facili ai più difficili. Premi «Avvia i test»: l’app preme i pulsanti, aspetta e controlla le uscite. Prima i suggerimenti, la soluzione per ultima.
• Ricerca guasti: macchine che funzionano quasi. La segnalazione dell’operatore, un programma che sembra giusto e una situazione in cui tutto va in tilt. Trova il guasto e guadagna stelle.
• Giornata di messa in servizio: una postazione di foratura, otto missioni, dal test degli I/O alla prova di mancanza di tensione fino al collaudo con il cliente.
• Diagrammi temporali: leggi un programma e disegna le sue uscite, oppure leggi un diagramma temporale e scrivi il programma.
• Memoria e indirizzi: una parete di spie per capire dove si trova ogni bit in Siemens, CODESYS, Schneider, Omron e Rockwell, e perché due indirizzi possono sovrapporsi.
• Circuiti: cabla veri schemi di comando con contattori, timer e relè termici (avviamento diretto, inversione di marcia, stella-triangolo e altro), dai tensione e provali.
• Structured Text (ST) come seconda lingua dopo il ladder.
• Quiz con oltre 650 domande: prevedere un’uscita, leggere un programma, timer e counter, reti industriali, indirizzi di memoria e le domande dei colloqui di lavoro con una risposta modello.
• 76 calcolatori per i tuoi progetti: riempire un serbatoio, dimensionare una pompa, una tubazione, un cavo o un alimentatore, scalare un valore analogico. Ognuno mostra la formula con i tuoi valori.
• Un glossario di 373 termini (con il termine inglese) e un promemoria da stampare.

PENSATA PER IMPARARE

• Funziona senza internet.
• Nessun account, nessuna pubblicità, nessun tracciamento. I tuoi progressi restano sul tuo telefono.
• Tema chiaro e scuro, telefono e tablet.
• In 6 lingue: inglese, francese, spagnolo, italiano, olandese e hindi. L’app carica solo la lingua che scegli.
• Esporta il tuo lavoro in un file e importalo su un altro dispositivo.
• Il programma può essere mostrato nello stile delle principali famiglie di PLC, per portare ciò che hai imparato nel software che usi al lavoro.

PER CHI È

Studenti, elettricisti, tecnici di manutenzione e ingegneri che iniziano con i PLC, o che si preparano a un esame o a un colloquio di lavoro.

IMPORTANTE

PLC Start è un simulatore didattico. Non si collega a un PLC reale e non deve essere usato per comandare o controllare una macchina reale. Rispetta sempre la documentazione del costruttore e le norme di sicurezza del tuo stabilimento.

PLC Start è un’app indipendente. Non è prodotta, collegata né approvata da alcun costruttore di PLC. I nomi dei prodotti di altre aziende appartengono ai rispettivi proprietari e sono usati solo per descrivere ciò che puoi imparare.
```

### Dutch – nl-NL

App name:
```
PLC Start: Leer Ladder
```
Short description:
```
Leer Ladder: 94 lessen, simulator met 58 machines, 278 opdrachten.
```
Full description:
```
PLC Start leert je een PLC programmeren in ladder, van het eerste contact tot het niveau van een sollicitatiegesprek. Je leest niet alleen: je schrijft het programma, laat het draaien op een machine op het scherm en tests controleren het zoals een monteur bij de inbedrijfstelling dat zou doen.

WAT JE VINDT

• 94 korte lessen. Elke les legt uit wat een instructie is, waarvoor je haar gebruikt en waar ze voorkomt, met een live rung waarop je kunt drukken.
• Het Lab: een ladder-editor en een PLC-simulator. Contacten, coils, SET / RESET, timers, counters, vergelijkingen, berekeningen, schuifregisters, function blocks, data blocks, PID en asbesturing. Groen laat zien waar de stroom loopt. Ga scan voor scan vooruit, forceer ingangen, bekijk waarden en een trend.
• 58 machines om te besturen: motor, transportband, watertank, verkeerslicht, pneumatische cilinders, bottellijn, wasstraat, lift, palletiseerder, robotcel, servoas en nog veel meer.
• 278 opdrachten, van makkelijk tot moeilijk. Druk op «Tests starten»: de app drukt de knoppen in, wacht en controleert de uitgangen. Eerst hints, de oplossing als laatste.
• Storingzoeken: machines die bijna werken. Een klacht van de operator, een programma dat goed lijkt en een situatie waarin alles misgaat. Vind de storing en verdien sterren.
• Dag van de inbedrijfstelling: een boorstation, acht opdrachten, van de I/O-check tot de test met spanningsuitval en de oplevering aan de klant.
• Tijddiagrammen: lees een programma en teken de uitgangen, of lees een tijddiagram en schrijf het programma.
• Geheugen en adressen: een wand met signaallampjes om te begrijpen waar elke bit staat bij Siemens, CODESYS, Schneider, Omron en Rockwell, en waarom twee adressen elkaar kunnen overlappen.
• Schakelingen: bedraad echte stuurstroomschema’s met magneetschakelaars, timers en thermische relais (directe start, omkeren van draairichting, ster-driehoek en meer), zet ze onder spanning en test ze.
• Structured Text (ST) als tweede taal na ladder.
• Quizzen met meer dan 650 vragen: een uitgang voorspellen, een programma lezen, timers en counters, industriële netwerken, geheugenadressen en de vragen uit sollicitatiegesprekken met een voorbeeldantwoord.
• 76 rekenhulpen voor je projecten: een tank vullen, een pomp, een leiding, een kabel of een voeding dimensioneren, een analoge waarde schalen. Elke rekenhulp toont de formule met jouw waarden.
• Een woordenlijst met 373 termen (met de Engelse term) en een spiekbriefje om af te drukken.

GEMAAKT OM TE LEREN

• Werkt zonder internet.
• Geen account, geen advertenties, geen tracking. Je voortgang blijft op je telefoon.
• Licht en donker thema, telefoon en tablet.
• In 6 talen: Engels, Frans, Spaans, Italiaans, Nederlands en Hindi. De app laadt alleen de taal die je kiest.
• Exporteer je werk naar een bestand en importeer het op een ander apparaat.
• Het programma kan worden getoond in de stijl van de grote PLC-families, zodat je wat je leert meeneemt naar de software die je op je werk gebruikt.

VOOR WIE

Studenten, elektriciens, onderhoudstechnici en ingenieurs die beginnen met PLC’s, of die zich voorbereiden op een examen of een sollicitatiegesprek.

BELANGRIJK

PLC Start is een trainingssimulator. Hij maakt geen verbinding met een echte PLC en mag niet worden gebruikt om een echte machine te besturen of te bewaken. Volg altijd de documentatie van de fabrikant en de veiligheidsregels van je bedrijf.

PLC Start is een onafhankelijke app. Hij is niet gemaakt door, niet verbonden met en niet goedgekeurd door een PLC-fabrikant. Productnamen van andere bedrijven zijn eigendom van hun eigenaars en worden alleen gebruikt om te beschrijven wat je kunt leren.
```

### Hindi – hi-IN

App name:
```
PLC Start: Ladder सीखें
```
Short description:
```
Ladder सीखें: 94 पाठ, 58 मशीनों का simulator, 278 अभ्यास।
```
Full description:
```
PLC Start आपको ladder में PLC program बनाना सिखाता है, पहले contact से लेकर job interview के स्तर तक। आप सिर्फ़ पढ़ते नहीं: आप program लिखते हैं, उसे स्क्रीन पर एक मशीन पर चलाते हैं, और tests उसे वैसे ही जाँचते हैं जैसे commissioning engineer जाँचता है।

इसमें क्या है

• 94 छोटे पाठ। हर पाठ बताता है कि instruction क्या है, क्यों है और कहाँ इस्तेमाल होता है, साथ में एक live rung जिसे आप दबाकर देख सकते हैं।
• Lab: एक ladder editor और PLC simulator। Contacts, coils, SET / RESET, timers, counters, compare, maths, shift registers, function blocks, data blocks, PID और motion control। हरा रंग दिखाता है कि current कहाँ से बह रहा है। scan-by-scan आगे बढ़ें, inputs को force करें, values और trend देखें।
• 58 मशीनें control करने के लिए: motor, conveyor, पानी का tank, traffic light, pneumatic cylinders, bottle filling line, car wash, elevator, palletizer, robot cell, servo axis और भी बहुत कुछ।
• 278 अभ्यास, आसान से कठिन तक। “Tests चलाएँ” दबाएँ: app खुद buttons दबाता है, इंतज़ार करता है और outputs जाँचता है। पहले संकेत, हल सबसे अंत में।
• Fault खोजें: ऐसी मशीनें जो लगभग ठीक चलती हैं। operator की शिकायत, एक program जो सही दिखता है, और एक स्थिति जिसमें सब बिगड़ जाता है। गलती ढूँढें और स्टार जीतें।
• Commissioning का दिन: एक drilling station, आठ missions, I/O check से लेकर power-failure test और customer को हैंडओवर तक।
• Timing charts: program पढ़कर उसके outputs बनाएँ, या timing chart पढ़कर program लिखें।
• Memory और addresses: indicator lamps की एक दीवार, ताकि आप समझ सकें कि Siemens, CODESYS, Schneider, Omron और Rockwell में हर bit कहाँ रहता है, और दो addresses आपस में overlap क्यों कर सकते हैं।
• Circuits: contactors, timers और overload relays के साथ असली control circuits की wiring करें (direct start, reversing, star-delta और अन्य), उन्हें power दें और test करें।
• Ladder के बाद दूसरी भाषा के रूप में Structured Text (ST)।
• 650 से ज़्यादा सवालों वाले quizzes: output का अनुमान लगाना, program पढ़ना, timers और counters, industrial networks, memory addresses, और job interview में पूछे जाने वाले सवाल, आदर्श उत्तर के साथ।
• आपके projects के लिए 76 calculators: tank भरना, pump, pipe, cable या power supply का size तय करना, analog value को scale करना। हर calculator आपकी values के साथ formula दिखाता है।
• 373 शब्दों का शब्दकोश (अंग्रेज़ी term के साथ) और print करने लायक cheat sheet।

सीखने के लिए बना

• बिना internet के चलता है।
• कोई account नहीं, कोई ads नहीं, कोई tracking नहीं। आपकी प्रगति आपके फ़ोन में ही रहती है।
• Light और dark theme, फ़ोन और tablet।
• 6 भाषाओं में: English, French, Spanish, Italian, Dutch और हिंदी। App सिर्फ़ वही भाषा load करता है जो आप चुनते हैं।
• अपना काम एक file में export करें और दूसरे device पर import करें।
• Program को प्रमुख PLC families की style में दिखाया जा सकता है, ताकि जो आपने सीखा वह आप काम में इस्तेमाल होने वाले software में ले जा सकें।

किसके लिए

Students, electricians, maintenance technicians और engineers जो PLC से शुरुआत करना चाहते हैं, या exam या job interview की तैयारी कर रहे हैं।

ज़रूरी बात

PLC Start एक training simulator है। यह किसी असली PLC से connect नहीं होता और इसे असली मशीन को control या check करने के लिए इस्तेमाल नहीं करना चाहिए। हमेशा निर्माता के documents और अपनी site के safety rules का पालन करें।

PLC Start एक independent app है। इसे किसी PLC निर्माता ने नहीं बनाया है, और यह किसी से जुड़ा या किसी से approved नहीं है। दूसरी कंपनियों के product names उनके मालिकों के हैं और सिर्फ़ यह बताने के लिए इस्तेमाल हुए हैं कि आप क्या सीख सकते हैं।
```

When all languages are saved, tell me the list of languages the listing now has. Then stop.
