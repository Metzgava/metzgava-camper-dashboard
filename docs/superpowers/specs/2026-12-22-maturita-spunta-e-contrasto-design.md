# Quello che è maturo, quello che è scelto, e quello che si legge — disegno

22/12/2026 · Camper Viaggi

## Perché

Sei richieste in un messaggio solo, tenute insieme da un filo: **l'app deve
dire quello che è, non quello che potrebbe essere** — e deve dirlo in modo
che si legga.

1. I totali dei viaggi sommano chilometri che non hai ancora guidato.
2. La tendina dei giorni deve partire da nessuna scelta.
3. Nei giri in bici sta scritto dove la ferrovia **non** c'è.
4. Su tappe e soste manca la spunta per dire «questa la scelgo».
5. Soste e visite non hanno le opzioni di spesa dei viaggi conclusi.
6. Lettere e sfondi, in più punti, non si leggono.

La 1 e la 6 sono difetti misurati, non impressioni: i numeri stanno qui
sotto. La 3 è contenuto del viaggio di Scozia, non codice, e viaggia a
parte. La 2 è già così e aspetta che tu dica dove la vedi diversa.

## Cosa si vuole

### 1. Ogni riga conta dalla data sua

Oggi la regola è tutta del viaggio: un pianificato entra nei totali il
giorno in cui parte, e da quel momento ci entra **per intero**, comprese
le tappe di tre settimane dopo. Le spese non hanno nessuna regola: ci sono
sempre.

La regola nuova, scelta fra le due messe a confronto: **una tappa conta dal
giorno in cui è datata, una spesa dalla data che porta.** Il 20 maggio
contano le tappe già guidate; l'acconto pagato a dicembre conta a dicembre;
una spesa datata nel futuro aspetta il suo giorno.

### 2. La tendina dei giorni

Fa già così: «nessun giorno» in cima, poi «giorno 1 · 8 maggio», «giorno
2 · 9 maggio». Non c'è niente da costruire finché non arriva la schermata
dove la vedi diversa.

### 3. La ferrovia nei giri in bici

La frase da riscrivere sta in «📎 Info e dati utili → Komoot» del viaggio
38: «Nelle Ebridi NON esiste nessuna ferrovia». Va detto il contrario:
dove il treno **c'è** e porta su la bici. È un testo del viaggio: si
approva come frase e si scrive nel database, senza passare da qui.

### 4. «Questa è quella scelta»

Una spunta su ogni tappa e su ogni sosta che dice, in positivo, qual è
quella scelta. Oggi esiste solo il suo rovescio: sulle soste la spunta
«🔄 Riserva: un'alternativa vicina, non il posto scelto», e in Pianificati
il 📌 «da confermare», che è un'altra cosa (vuol dire «questa ancora non
la so», non «questa non la prendo»).

### 5. Costo e tipo di spesa su soste e visite

Oggi il costo di una sosta finisce in una categoria decisa dal programma:
camping → Campeggi, appartamento → Altro, tutto il resto → Aree sosta. Il
tipo non lo scegli. E una visita («👀 Da vedere») non ha nessun campo
costo: fu una scelta di ieri, ed è quella che stai correggendo — un
castello da 12 £ è una spesa come le altre.

### 6. Lettere e sfondi che si leggano

Misurato sul contrasto richiesto per il testo (4,5:1). Quello che oggi non
ci arriva, nel tema chiaro:

| Dove | Oggi | Serve |
|---|---|---|
| Etichetta «bozza» sulle schede dei pianificati | **2,63** | 4,5 |
| Filtri spenti (`.chip.spenta`, opacità .45) | **2,83** | 4,5 |
| Colore «attenzione» usato come testo | 2,72–3,19 | 4,5 |
| Colore «fatto» usato come testo | 2,81–3,30 | 4,5 |
| Etichette grigie su fondo tinto | 4,24 | 4,5 |
| Etichette grigie su fondo grigio | 4,39 | 4,5 |
| Rosso del pericolo su fondo tinto | 4,12 | 4,5 |

Nel tema scuro: il rosso del pericolo sta fra 2,48 e 3,89, il grigio su
fondo tinto a 4,00, i filtri spenti a 3,73.

### Obiettivi

1. I quattro riquadri di «I tuoi viaggi» dicono il vero: **Km in camper** e
   **Spesa totale** contano solo righe mature, e **sotto c'è scritto cosa è
   rimasto fuori** quando qualcosa resta fuori.
   In chiaro, perché è la richiesta da cui nasce tutto: **i chilometri di un
   viaggio in pianificazione non si sommano al totale dei viaggi finché la
   data non è matura.** I 4.329 km della Scozia restano il conto della sua
   pagina — lì sono l'itinerario, ed è giusto vederli — e non entrano nel
   riquadro «Km in camper» prima che ogni tappa abbia la sua data e quella
   data sia passata.
2. La regola della maturità vive in **un posto solo** e vale per tutte le
   query che la usano, come quella di adesso.
3. Una spunta sola, con le stesse parole, su tappe e soste: «✅ Questa è
   quella scelta».
4. Ogni sosta e ogni visita può portare un costo **e il suo tipo di spesa**,
   scelto dalla stessa tendina delle spese dei viaggi conclusi, gasolio
   compreso.
5. Ogni testo dell'app arriva a 4,5:1 sul fondo su cui sta, nei due temi.

### Non obiettivi

- I riquadri dentro al viaggio restano come sono. La pagina «Numeri» cambia
  solo per quello che le arriva dalla regola condivisa: oggi in produzione
  **non c'è nessuna tappa senza data fuori dalle bozze** (0 su 76 fra viaggi
  conclusi e aperti) e **non esiste nessun viaggio aperto**, quindi il
  grafico non perde niente. Se un giorno dovesse perdere qualcosa, lo si
  scopre da lì e si decide allora: due frammenti con due regole diverse
  sarebbero il contrario dell'obiettivo 2.
- Le schede dei viaggi in elenco non cambiano: la scheda della Scozia dice
  4.329 km, che è il suo itinerario, non una bugia su quanto hai guidato.
- La tendina dei giorni non si tocca (vedi sopra).
- I colori delle serie dei grafici (`--c1`…`--c15`) non si toccano: sono
  riempimenti e linee, non testo.
- Non si aggiungono date alle tappe per farle maturare. Le date arrivano da
  «✅ Fissa la partenza», che c'è già.

### Anti-obiettivi — come si capisce che è andata male

- **Una spesa vera che sparisce dai totali.** L'acconto DFDS di 101,62 €
  è uscito dal conto corrente: se smette di comparire, abbiamo sbagliato
  dalla parte che rassicura meno ma mente di più.
- **I 1.595,93 € di gasolio dei dodici viaggi conclusi che si assottigliano**
  perché una riga vecchia non ha la data giusta.
- **Un totale più piccolo senza che nessuno dica perché.** Un numero che
  cala in silenzio è peggio di uno sbagliato: non si può nemmeno dubitare.
- **Un euro al chilometro calcolato con numeratore maturo e denominatore
  intero.** Due misure diverse nello stesso rapporto danno un numero che
  non vuol dire niente.
- **Una spunta che toglie qualcosa dalla mappa o dai conti senza averlo
  detto.** È un contrassegno, non un interruttore.
- Un colore cambiato «per sicurezza» dove il contrasto era già buono: il
  verde e l'ambra dei riempimenti devono restare vivi.

## Vincoli

- `public/app.js` è uno script, non un modulo: niente `import`, tutto dentro
  la sua funzione anonima.
- Le prove leggono il sorgente ed **eseguono** le dichiarazioni di primo
  livello (`test/sorgente.js`): quello che va provato va estratto in una
  dichiarazione di primo livello, in JavaScript nel browser e in un modulo
  sotto `src/lib/` per il server.
- Le prove si lanciano con `TZ=UTC node --test "test/*.test.js"` (non
  esiste `npm test`). Oggi sono 648 e passano tutte.
- Ogni modifica a `src/` vuole il riavvio del server; `public/index.html` e
  `public/ospite.html` portano `?v=128` e vanno alzate insieme.
- Il database di produzione si tocca **prima** del push: il push non
  costruisce finché Railway non ha finito, il database risponde subito.
- Niente valori inventati: `null` vuol dire «non lo so», `0` vuol dire
  «uno zero che conosco».

## Approcci messi a confronto

### Dove si conta quello che è maturo

**(a) Nel browser, filtrando le righe già scaricate.** Escluso: l'elenco
dei viaggi non si porta dietro né le tappe né le spese — solo quattro
numeri riassunti per viaggio (`elencoViaggi`, `src/routes/trips.js:522`).
Filtrare nel browser vorrebbe dire scaricare 92 tappe e tutte le spese a
ogni apertura della pagina, per mostrare quattro numeri.

**(b) Nel database, accanto ai numeri interi.** ← scelto. Ogni viaggio
porta `km_maturi` e `spese_mature` insieme a `km` e `total`: la query c'è
già, si allunga di due sottoquery. Il browser somma quello che gli arriva.
Costo: due numeri in più su ogni viaggio, anche dove non servono.

**(c) Una query a parte solo per i totali.** Escluso: due viaggi dello
stesso elenco finirebbero per rispondere a due domande diverse, e il giorno
in cui una delle due query cambia, l'altra resta indietro in silenzio.

### Dove vive la regola

**(a) In ogni query che ne ha bisogno.** Escluso: è esattamente il difetto
che `src/lib/viaggi-maturi.js` esiste per non avere. Oggi il frammento SQL
sta in un posto solo e una prova lo tiene insieme alla sua gemella in
JavaScript.

**(b) Nello stesso file, come frammento nuovo.** ← scelto. Il frammento
`SOLO_VIAGGI_MATURI` diventa `SOLO_RIGHE_MATURE` (uno per le tappe, uno per
le spese) e chi lo usava lo usa ancora: il riepilogo della pagina «Numeri»
si corregge insieme ai totali, senza toccarlo.

### Come si segna quella scelta

**(a) Una colonna nuova `scelta` su tappe e soste.** Escluso per le soste:
avrebbero due spunte che dicono la stessa cosa al contrario (`alternativa`
e `scelta`), e il giorno in cui si contraddicono nessuno sa quale vince.

**(b) Sulle soste la spunta di oggi, rovesciata; sulle tappe una colonna
nuova.** ← scelto. Chi guarda vede la stessa casella con le stesse parole
in tutt'e due i posti. Sotto, una sosta scelta è una sosta che non è
riserva — e il comportamento che c'è già (le riserve chiuse dietro alla
fisarmonica, saltate dal filmato) resta identico, senza migrazione. Costo:
il deposito è asimmetrico, e va scritto nel codice perché non sembri una
svista.

## Il disegno

### 1. La maturità, riga per riga

**Il frammento SQL** (`src/lib/viaggi-maturi.js`). Al posto di
`SOLO_VIAGGI_MATURI` nascono due costanti esportate, da mettere in AND
nelle query:

- `SOLO_TAPPE_MATURE`: la tappa ha una data e la data è passata (oggi
  compreso), **oppure** il viaggio è concluso.
- `SOLO_SPESE_MATURE`: la spesa ha una data passata (oggi compreso),
  **oppure** il viaggio è concluso.

L'uscita di sicurezza «viaggio concluso» è quella che protegge i 1.595,93 €
di gasolio dei dodici viaggi fatti: un viaggio finito è finito, e non lo si
rimette in discussione riga per riga. Oggi tutte e 64 le tappe dei viaggi
conclusi hanno la data, quindi non cambia niente — ma non deve dipendere da
questo.

Una tappa senza data non matura mai. Le 28 tappe della Scozia (4.329 km in
camper) non ne hanno nessuna: maturano quando «✅ Fissa la partenza»
trasforma i numeri dei giorni in date.

**La data di una spesa è il giorno in cui il denaro è uscito, non il giorno
a cui si riferisce.** `expenses.date` è una data sola (`NOT NULL DEFAULT
CURRENT_DATE`): non esiste un «pagata il» distinto dal «vale per il». La
convenzione è già quella nei dati — l'unica spesa del viaggio di Scozia,
l'acconto DFDS di 101,62 €, è datata 22/12/2026, il giorno in cui è stata
registrata, non il 12/05/2027 della traversata — e questa regola la rende
esplicita. Chi un domani datasse un prepagato al giorno dell'evento lo
vedrebbe aspettare quel giorno: non sparisce in silenzio, perché finisce
nella riga «cosa è rimasto fuori» coi suoi euro, da dove si capisce che
basta correggere la data. Oggi in produzione le spese scritte a mano con
data futura sono **zero**.

Non si aggiunge nessun campo «già pagata» e non si privilegia `auto=false`:
sarebbe una seconda regola che contraddice la prima, e per un difetto che
nei dati non c'è.

**La gemella in JavaScript** (`public/app.js`), per i riquadri:
`pianificatoMaturo` resta dov'è — serve ancora al conteggio dei viaggi e ai
giorni — e le si affianca `rigaMatura(data, statoViaggio, oggi)`, con la
stessa regola. `test/pianificati-maturano.test.js` tiene insieme le due
forme, come fa oggi.

**La query dell'elenco** (`elencoViaggi`, `src/routes/trips.js:522`)
guadagna due sottoquery accanto a quelle che ci sono:

- `km_maturi`: come `km` (solo `mezzo='camper'`), più `SOLO_TAPPE_MATURE`.
- `strada_matura`: come `strada` (gasolio e pedaggi), più `SOLO_SPESE_MATURE`.
- `total_maturo`: come `total`, più `SOLO_SPESE_MATURE`.

**I riquadri** (`public/app.js`, dentro la pagina «I tuoi viaggi»):

- **Viaggi** e **Giorni in viaggio** restano sulla regola del viaggio: sono
  domande sul viaggio, non sulle sue righe.
- **Km in camper** somma `km_maturi`; il suo sottotitolo in litri segue.
- **Spesa totale** somma `total_maturo`.
- L'euro al chilometro sotto la spesa usa `strada_matura / km_maturi`:
  numeratore e denominatore della stessa misura, o non vuol dire niente.
- Sotto i riquadri, **una riga che dice cosa è rimasto fuori**, e solo
  quando è rimasto fuori qualcosa: quanti chilometri e quanti euro, e
  perché — «sono di giorni che devono ancora arrivare». Una tappa senza
  data si conta a parte e si dice con parole sue: non è un giorno futuro, è
  un giorno che non si sa. Il testo esatto lo scrive chi costruisce; deve
  contenere i due numeri e il motivo.

### 2. La tendina dei giorni

Niente.

### 3. La ferrovia

Fuori da questo lavoro: frase da approvare e da scrivere nel database di
produzione.

### 4. «✅ Questa è quella scelta»

**Sulle soste** (`sostaForm`, `public/app.js:5087`): la casella
«🔄 Riserva: un'alternativa vicina, non il posto scelto» diventa
«✅ Questa è quella scelta», spuntata quando `alternativa` è falso, e una
sosta nuova nasce spuntata. Quando si salva, `alternativa` è il contrario
della casella. Le parole sotto spiegano il rovescio: togliendo la spunta la
sosta diventa una riserva, va a stare dietro alla fisarmonica e il filmato
del viaggio non ci si ferma. Il comportamento di oggi non cambia di una
virgola: cambia come lo si dice.

**Sulle tappe**: colonna nuova `legs.scelta BOOLEAN NOT NULL DEFAULT true`.
Il valore preimpostato è «sì» — una tappa che sta nell'itinerario è quella
scelta finché non dici il contrario — e così la stessa casella nasce
spuntata sulle tappe come sulle soste, senza nessuna riscrittura dei dati:
`ADD COLUMN NOT NULL DEFAULT true` mette «sì» su tutte e 92 le tappe di
oggi, che è il vero.

**Togliendo la spunta la tappa esce dai conti.** Resta dov'è, con i suoi
numeri e le sue note, ma: i suoi chilometri non fanno più nessun totale,
sulla mappa si disegna tratteggiata come le strade che si stanno ancora
confrontando, il filmato del viaggio non la percorre, e il gasolio e i
pedaggi automatici che le stavano attaccati se ne vanno dalle spese —
com'è giusto, visto che quei chilometri hanno smesso di contare. È lo
stesso comportamento che hanno già le soste messe da parte: la stessa
casella, le stesse parole, la stessa conseguenza nei due posti.

Perché le soste non prendono anche loro una colonna `scelta`, e perché le
tappe non riusano `da_confermare` (che dice «questa ancora non la so», e
che oggi è acceso su tutte e 28 le tappe della Scozia, cioè non dice più
niente): sta negli approcci qui sopra, e va riassunto in due righe nel
codice di tutt'e due i punti.

**I posti dove si somma.** Una tappa messa da parte deve sparire da *ogni*
totale che dice «i chilometri del viaggio», dentro e fuori dal viaggio,
altrimenti due pagine danno due numeri. Perché non se ne dimentichi uno,
nasce un secondo frammento SQL condiviso accanto a quelli della maturità:
`SOLO_TAPPE_SCELTE`. Dove va messo, dal censimento fatto: `elencoViaggi`
(`src/routes/trips.js:522`, le sottoquery `km`, `km_altri` e le due nuove),
i numeri del viaggio (`src/routes/trips.js:268-303` e la lettura delle
tappe a `:317`), i numeri della pianificazione (`src/routes/pianifica.js:77`,
`:129-130`, `:155`), e la somma della mappa nel browser. Chi costruisce
controlli che l'elenco sia completo: la prova che lo tiene in piedi cerca
ogni somma di `distance_km` e verifica che passi dal frammento.

Attenzione alla differenza fra i due frammenti: **dentro al viaggio una
tappa non ancora matura si conta lo stesso** — è l'itinerario, e dire
quanto sarà lungo è il mestiere della pagina — mentre una tappa messa da
parte no, né dentro né fuori. La maturità è una domanda sul tempo, la
scelta è una domanda su cosa fa parte del viaggio.

Una rotta `PUT /legs/:id/scelta` nello stesso stile di quella del giorno e
di quella del «da confermare» (`src/routes/pianifica.js:259`), che dopo
aver scritto rifà il gasolio e i pedaggi di quella tappa.

### 5. Costo e tipo di spesa su soste e visite

**Colonna nuova** `stops.categoria_spesa TEXT` (vuota = decide il
programma, come oggi).

**Nella scheda della sosta** (`sostaForm`), dentro il riquadro del costo,
accanto a importo e valuta: **Tipo di spesa**, la stessa tendina della
scheda delle spese — `settings.categories`, con le stesse etichette e le
stesse icone. Senza la voce «➕ Nuova tipologia…»: quella sta dove si
scrivono le spese, ed è lì che uno si accorge di averne bisogno.

Quando è vuota, la tendina mostra «da sé: *Campeggi*» (cioè il tipo che
sceglierebbe il programma per questo tipo di sosta), così si vede dove
andrebbe a finire senza doverlo indovinare.

**Le visite prendono il costo e la loro data.** `campiSosta`
(`public/app.js:4878`) per `da_vedere` passa da `costo: false` a
`costo: true`, e guadagna **il giorno dell'arrivo**: restano fuori gli
orari, la data di partenza e le notti, che per un castello non vogliono
dire niente, ma il giorno serve e serve per forza.

Senza, c'è un buco che apre un altro buco. `syncSostaSpesa` data la spesa a
`s.from_date || oggi`, e la scheda, salvando, azzera i campi che non mostra
(`if (!campi.orari) { fd.from_date = ''; ... }`): un castello da 12 £ di
maggio 2027 nascerebbe con una spesa **datata oggi**, matura subito — il
contrario esatto di quello che promette la regola 1. E «✅ Fissa la
partenza» scrive `from_date` anche sulle soste «da vedere» che hanno un
numero di giorno (`src/routes/pianifica.js:296`): oggi la prima apertura
della scheda gliela cancella, che è un difetto già presente e che questo
punto chiude. Quindi la riga delle date di una visita mostra solo l'arrivo,
e l'azzeramento salvando riguarda orari, data di partenza e notti, non la
data di arrivo.

Il tipo di spesa
preimpostato per una visita è **Visite**; per gli altri tipi resta quello
di oggi (camping → Campeggi, appartamento → Altro, resto → Aree sosta). Va
tolta dalla riga di spiegazione del tipo «da vedere» la parte che dice
«niente costo»: diventerebbe una bugia.

**Dalla parte del server** (`syncSostaSpesa`, `src/routes/trips.js:819`):
la categoria della spesa è `s.categoria_spesa` quando c'è, altrimenti
quella di oggi. La whitelist dei tipi di sosta (`TIPI_SOSTA`,
`src/routes/trips.js:745`) non cambia; la categoria di spesa si valida
contro le categorie conosciute, e una sconosciuta si rifiuta invece di
scriverla — una categoria inventata sparirebbe dai riepiloghi senza dirlo.

Una visita con un costo genera una spesa come tutte le altre, datata al
giorno della visita quando c'è: e quindi, per la regola 1, entra nei totali
quel giorno e non prima.

### 6. Il contrasto

**Tre colori nuovi per il testo**, accanto a quelli che ci sono — che
restano vivi perché servono ai riempimenti, alle barre e ai bordi:

| Variabile | Chiaro | Scuro | Peggior contrasto dopo |
|---|---|---|---|
| `--warn-testo` | `#92400e` | `#fbbf24` | 6,04 / 7,18 |
| `--ok-testo` | `#15723a` | `#4ade80` | 5,11 / 6,88 |
| `--danger-testo` | `#b01818` | `#fca5a5` | 5,99 / 6,31 |

**Due colori ritoccati**, perché sono testo e basta:

| Variabile | Da | A | Peggior contrasto dopo |
|---|---|---|---|
| `--muted` chiaro | `#667085` | `#556070` | 5,43 |
| `--muted` scuro | `#8b96a5` | `#a0abba` | 5,15 |

«Peggior contrasto» vuol dire: misurato su tutti e quattro i fondi su cui
quel colore può capitare — pagina, scheda, grigio, tinta — e tenuto il
risultato peggiore.

**I due punti che non si aggiustano con un colore:**

- `.badge.bozza` (2,63) prende il fondo ambra che ha già, ma il testo
  diventa `--warn-testo`.
- `.chip.spenta` non si spegne più con l'opacità: l'opacità sbiadisce
  insieme il testo e il suo fondo, e nessuna delle due resta leggibile
  (2,83 nel chiaro, 3,73 nello scuro). Diventa una coppia di colori vera —
  fondo `--surface-2`, testo `--muted` — più un segno che dica che è
  spenta senza affidarsi al colore: il nome barrato, o un ◦ davanti. Lo
  sceglie chi costruisce, purché resti riconoscibile anche da chi non
  distingue i colori.

**Dove vanno usati.** Ogni punto del foglio di stile dove `--warn`, `--ok`
o `--danger` finiscono in `color:` passa alla variante testo. Dove
finiscono in `background`, `border-color`, `fill` o `stroke`, restano. La
prova che tiene la cosa in piedi legge `public/style.css` e cerca le
dichiarazioni `color:` che usano le tre variabili vive: devono essere zero.

**Il controllo numerico è una prova.** Una prova nuova con dentro il calcolo
del contrasto (la formula sta nelle WCAG: luminanza relativa, poi
`(L1+0,05)/(L2+0,05)`) e la tabella delle coppie testo/fondo dell'app, nei
due temi. Ogni coppia nella tabella deve dare almeno 4,5, e la prova
**fallisce** quando una non ci arriva. È l'unico modo perché questa cosa non
torni indietro alla prossima tinta che si aggiunge: a occhio nessuno se ne
accorge, e il numero non discute.

**La tabella elenca le coppie, non le inventa.** Si compila leggendo
`public/style.css` e prendendo le coppie testo/fondo che esistono davvero.
Una coppia che oggi passa ci entra lo stesso, col suo valore: serve proprio
a non perderla. Due casi già visti che entrano senza essere toccati — il
bianco sul rosso del pericolo (4,83) e `.chip.active` (4,67): passano, ma
di poco, e la prova è quello che se ne accorge se un domani calano.
`.badge.ok` e `.badge.warn` hanno le loro coppie scritte a mano (6,37 e
6,49 nel chiaro, 7,28 e 7,52 nello scuro): **restano come sono** — sono
già buone, e l'ultimo anti-obiettivo vieta di cambiare un colore per
sicurezza — ma entrano nella tabella, perché la prova che cerca le
dichiarazioni `color:` con le variabili vive non le vedrebbe mai.

## Cosa resta a chi costruisce

- Le parole esatte della riga «cosa è rimasto fuori» sotto i riquadri, e
  quelle sotto la spunta «questa è quella scelta»: lo stile della casa è
  quello che c'è intorno.
- Il segno che distingue un filtro spento oltre al colore.
- Dove mettere la casella nella riga della tappa in Pianificati perché non
  pesti i piedi al 📅 e al 📌 su uno schermo da telefono.
- L'elenco completo delle coppie testo/fondo da mettere nella prova del
  contrasto: quelle della tabella qui sopra sono il minimo, non il totale.
