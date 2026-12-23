# La pagina del viaggio — piano di lavoro

> **Per chi esegue:** SOTTO-SKILL RICHIESTA: usare superpowers:subagent-driven-development
> o superpowers:executing-plans per eseguire questo piano un compito alla volta. I passi
> usano le caselle (`- [ ]`) per tenere il conto.

**Obiettivo:** sostituire le cinque schede della pagina di un viaggio con una strada sola —
conti, mappa col filmato, calendario colorato per fatica, e il resto in tendine — e dare a
ogni giorno un popup con tutto quel che lo riguarda, meteo compreso.

**Architettura:** tutto il disegno sta in `public/app.js` (uno script semplice, niente
moduli) e `public/style.css` (un foglio solo). Il server cambia in due punti: il carico del
viaggio deve portare anche il budget, e il meteo deve saper guardare avanti oltre che
indietro. Le funzioni pure nuove nascono come `const` di primo livello in `app.js`, così le
prove possono estrarle ed eseguirle con `esegui()`.

**Di che cosa è fatto:** JavaScript semplice, Leaflet 1.1.1 già in casa, Postgres,
Open-Meteo (senza chiave), prove con `node --test`.

**Disegno:** `docs/superpowers/specs/2026-12-23-la-pagina-del-viaggio-design.md`

## Vincoli di tutto il piano

- `public/app.js` è uno script semplice: **nessun `import`**, nessuna dipendenza nuova.
  Quel che serve sia al server sia alla pagina si duplica con un commento che lo dice, come
  già fa `MEZZI` (`public/app.js:109`).
- Prove: `TZ=UTC node --test "test/*.test.js"`. Non esiste `npm test`.
- Dopo ogni modifica a `public/app.js`: `node --check public/app.js`.
- Bersagli da 44 px col dito (38 per i piccoli), campi da 16 px, soglia fra dito e mouse
  `@media (max-width: 700px), (pointer: coarse) and (max-height: 560px)`.
- Contrasto testo/sfondo **4,5:1** su tutti e due i temi, misurato da `test/contrasto.test.js`.
- **Una prova che legge il sorgente vede una cancellazione, non una condizione storta.**
  Ogni compito che cambia quel che si vede finisce con una misura sulla pagina vera
  (`camper-local`, porta 3999, database `camper_prova`), non solo con prove sul sorgente.
- Alzare `?v=` in `public/index.html` e `public/ospite.html` non serve a niente: il server
  riscrive quel numero con l'impronta di `public/`. Non si tocca.
- `public/ospite.html` / `public/ospite.js` sono un'altra pagina e **non si toccano**.

## Dove guardare nella revisione

1. **Un viaggio senza data di partenza** (`trips.start_date` nullo, `quando_circa` testo):
   niente calendario, una fascia che lo dice e il tasto per fissare la partenza — mai giorni
   della settimana inventati.
2. **Un indirizzo vecchio** (`#/trip/38/conti`, `#/trip/38/diario`, `#/trip/38/utile`,
   `#/trip/38/mappa`): apre la pagina con quella tendina già aperta, non una pagina che
   sembra sbagliata.
3. **Il meteo che non risponde** (servizio irraggiungibile, risposta vuota): il popup dice
   che non si sa. Mai uno zero, mai un'icona a caso.
4. **L'ultimo giorno e la notte in nave**: l'avviso «manca un posto per stanotte» tace. Sul
   viaggio 38 sono il giorno 29 (rientro) e il giorno 5 (IJmuiden→Newcastle, 17:30→9:15).
5. **Un viaggio senza tappe** e **una sosta senza coordinate**: il calendario si disegna
   lo stesso, la cella è vuota e lo dice.

---

## Compito 1: La fascia dei chilometri e i suoi dieci colori

**File:**
- Modifica: `public/app.js`, `public/style.css`
- Prova: `test/calendario-colori.test.js` (nuovo), `test/contrasto.test.js` (esteso)

**Interfacce:**
- Produce: `fasciaKm(km) -> 0|1|2|3|4` (0 = meno di 20 km, 4 = oltre 500), `const` di primo
  livello in `public/app.js`. Le celle useranno la classe `fascia-<n>`.

- [ ] **Passo 1: scrivere la prova che fallisce** in `test/calendario-colori.test.js`

```js
const { fasciaKm } = esegui(app, ['fasciaKm']);
test('le soglie sono quelle del proprietario', () => {
  assert.equal(fasciaKm(0), 0);    assert.equal(fasciaKm(19.9), 0);
  assert.equal(fasciaKm(20), 1);   assert.equal(fasciaKm(99.9), 1);
  assert.equal(fasciaKm(100), 2);  assert.equal(fasciaKm(299.9), 2);
  assert.equal(fasciaKm(300), 3);  assert.equal(fasciaKm(500), 3);
  assert.equal(fasciaKm(500.1), 4);
});
test('un giorno di cui non si sa nulla non e\u2019 un giorno da zero km', () => {
  assert.equal(fasciaKm(null), null);
  assert.equal(fasciaKm(undefined), null);
});
```

Il secondo è il punto che conta: `null` vuol dire «non lo so» e non deve diventare bianco
come un giorno fermo.

- [ ] **Passo 2: eseguirla e vederla fallire.** Attesa: `fasciaKm is not defined`.
- [ ] **Passo 3: scrivere `fasciaKm`** come `const` di primo livello in `public/app.js`,
      accanto a `MEZZI`. Soglie: 500 / 300 / 100 / 20. Non numerico → `null`.
- [ ] **Passo 4: eseguirla e vederla passare.**
- [ ] **Passo 5: scrivere le due prove del contrasto** in `test/calendario-colori.test.js`:
      ogni fascia, nei due temi, ha contrasto ≥ 4,5 col suo colore di testo; e la
      **luminosità è monotona** (in discesa nel tema chiaro, in salita nello scuro).
      Riusare la funzione di contrasto già in `test/contrasto.test.js`.
- [ ] **Passo 6: eseguirle e vederle fallire.** Attesa: le proprietà CSS non esistono.
- [ ] **Passo 7: scrivere i dieci colori** in `public/style.css` come proprietà su `:root`
      e sul blocco del tema scuro, con una classe `.fascia-0` … `.fascia-4` che prende
      sfondo e colore del testo. I valori sono nella tabella del disegno (capitolo 2).
      `.fascia-0` nel tema chiaro porta anche un bordo interno da 1 px, se no sul bianco
      della pagina la cella non si vede.
- [ ] **Passo 8: eseguire tutta la suite.** Attesa: exit 0, nessun fallimento.
- [ ] **Passo 9: commit.**

---

## Compito 2: Le tendine al posto delle cinque schede

**File:**
- Modifica: `public/app.js` (`SCHEDE`, `schedaDallHash`, `apriScheda`, `viewTrip` da 4152),
  `public/style.css`, `src/routes/trips.js` (`datiViaggio`)
- Prova: `test/schede-viaggio.test.js` (riscritto), `test/tendine-viaggio.test.js` (nuovo)

**Interfacce:**
- Consuma: niente dei compiti precedenti.
- Produce: `TENDINE` (oggetto `{chiave: [icona, nome]}`) e `apriTendina(tripId, chiave)` in
  `public/app.js`; `datiViaggio` restituisce in più `budget`.

`test/schede-viaggio.test.js` prova le cinque sezioni che questo compito toglie: va
**riscritto**, non cancellato. Le sue prove che restano vere (l'indirizzo si legge, i
riquadri dei numeri stanno fuori, la mappa si rimisura quando compare) si spostano nel file
nuovo adattate alle tendine; quelle che non lo sono più spariscono con una riga di commento
che dice perché.

- [ ] **Passo 1: scrivere le prove che falliscono** in `test/tendine-viaggio.test.js`:
  - le sei tendine esistono e sono sei (`🧭 Tappe e soste`, `💶 Spese e budget`, `📷 Foto`,
    `📓 Diario`, `📎 Info e link`, `👟 Allenamenti`);
  - `#/trip/38/conti` apre la pagina con **la tendina delle spese aperta** (indirizzo
    vecchio, tendina giusta): la tabella di conversione `mappa→(nessuna, è in cima)`,
    `giro→tappe`, `conti→spese`, `diario→diario`, `utile→info` è nel sorgente e la prova la
    legge;
  - ogni tendina porta **il numero di cose che contiene**, e una vuota dice che è vuota
    invece di sparire;
  - i riquadri dei numeri restano **fuori** da ogni tendina;
  - `datiViaggio` restituisce `budget`.
- [ ] **Passo 2: eseguirle e vederle fallire.**
- [ ] **Passo 3: allargare `datiViaggio`** in `src/routes/trips.js:653` con
      `budget: await budgetDi(trip, proposte)` — la stessa funzione che usa
      `src/routes/pianifica.js:181`.
- [ ] **Passo 4: sostituire `SCHEDE` con `TENDINE`** e riscrivere la parte di `viewTrip`
      che disegna `nav.schede-viaggio` e le cinque `<section data-scheda>`.
      **La sezione `mappa` non diventa una tendina: esce e sale in cima**, subito sotto i
      riquadri dei numeri, col tasto del filmato sempre in vista — oggi quel tasto si puo'
      premere solo da dentro la scheda, e chi arriva da un'altra non sa che esista.
      Le altre quattro diventano `<details>` chiusi, col contenuto invariato. `apriScheda` diventa
      `apriTendina`, che apre quella giusta e riscrive l'indirizzo con `replaceState`.
      `schedaDallHash` conserva la tabella di conversione dagli indirizzi vecchi.
- [ ] **Passo 5: lo stile delle tendine** in `public/style.css`: riusare `.tendina`, che
      esiste già e che il compito del 22/12 ha già portato a 38 px col dito.
- [ ] **Passo 6: eseguire le prove nuove e la suite intera.**
- [ ] **Passo 7: misurare sulla pagina vera.** Aprire `#/trip/1/conti` su `camper-local` e
      verificare che la pagina si apra con la tendina delle spese aperta; aprire
      `#/trip/1` e contare sei tendine chiuse.
- [ ] **Passo 8: commit.**

---

## Compito 3: Il calendario

**File:**
- Modifica: `public/app.js`, `public/style.css`
- Prova: `test/calendario.test.js` (nuovo)

**Interfacce:**
- Consuma: `fasciaKm` (compito 1), `TENDINE` (compito 2).
- Produce: `giorniDelViaggio(trip, legs, soste) -> [{n, data, km, altri, muscoli, dove,
  sosta, serveLetto}]`, `const` di primo livello in `public/app.js`. `data` è `null` finché
  la partenza non è fissata; `km` conta **solo il camper**; `altri` è l'elenco dei mezzi non
  a muscoli diversi dal camper (per il segno ⛴/🚆); `muscoli` sono i chilometri a 🚲/🥾;
  `serveLetto` è `false` l'ultimo giorno e nei giorni con un traghetto che scavalca la notte.
  Porta anche `tratte` (tutte le tratte di quel giorno, **comprese quelle messe da parte**,
  nell'ordine in cui stanno nella giornata) e `riserve` (quante soste alternative ha): il
  popup del compito 4 legge quelle due, e senza di esse dovrebbe rifare il lavoro.

- [ ] **Passo 1: scrivere le prove che falliscono** in `test/calendario.test.js`, con
      `esegui()` e dati finti:
  - i chilometri del colore sono **solo quelli del camper**: un giorno con 98 km di camper
    e 43 di traghetto dà `km: 98` e `altri: ['traghetto']`;
  - i chilometri a muscoli stanno **a parte** e non entrano in `km`;
  - un giorno senza nessuna tratta dà `km: 0`, non `null` (il camper è fermo: è uno zero che
    si conosce);
  - `serveLetto` è `false` sull'ultimo giorno del viaggio;
  - `serveLetto` è `false` quando il giorno ha un traghetto che parte dopo le 17 e arriva il
    giorno dopo;
  - `serveLetto` è `true` su un giorno qualunque senza sosta scelta;
  - le soste **alternative** non contano come posto scelto;
  - senza `start_date` ogni giorno ha `data: null` e il resto c'è lo stesso;
  - **un viaggio senza nessuna tappa** da' lo stesso un giorno per ogni giorno del viaggio,
    tutti a `km: 0`, invece di una pagina vuota;
  - **una sosta senza coordinate** non fa saltare niente: il giorno c'e', `dove` e' `null`,
    e il popup lo dira'.
- [ ] **Passo 2: eseguirle e vederle fallire.**
- [ ] **Passo 3: scrivere `giorniDelViaggio`** in `public/app.js`. Per la data usare la
      stessa aritmetica di `src/lib/giorni.js:30` (`dataDelGiorno`), duplicata con un
      commento che dice dov'è l'originale — `app.js` non può importare da `src/`.
- [ ] **Passo 4: eseguirle e vederle passare.**
- [ ] **Passo 5: scrivere la prova del disegno** (legge il sorgente): la griglia ha sette
      colonne, le celle portano la classe `fascia-<n>`, i chilometri sono **scritti dentro
      la cella** (il colore non è mai l'unica cosa che parla), e la griglia si disegna solo
      dentro `if (trip.start_date)`.
- [ ] **Passo 6: eseguirla e vederla fallire.**
- [ ] **Passo 7: disegnare il calendario** in `viewTrip`, fra la mappa e le tendine: una
      griglia di sette colonne con le intestazioni dei giorni, le sole settimane che il
      viaggio tocca, celle vuote prima del primo giorno e dopo l'ultimo. Senza
      `start_date`, al suo posto una fascia che lo dice col tasto per fissare la partenza.
- [ ] **Passo 8: la fascia «da collocare»** sotto il calendario, con le tappe e le soste
      che non hanno un numero di giorno; se non ce n'è, non compare.
- [ ] **Passo 9: eseguire la suite intera.**
- [ ] **Passo 10: misurare sulla pagina vera** a 1194×834 e a 393×852: il calendario si
      disegna, i colori sono quelli, nessuno scorrimento orizzontale, e le celle col dito
      sono bersagli da almeno 44 px.
- [ ] **Passo 11: commit.**

---

## Compito 4: Il popup del giorno

**File:**
- Modifica: `public/app.js`, `public/style.css`
- Prova: `test/popup-del-giorno.test.js` (nuovo)

**Interfacce:**
- Consuma: `giorniDelViaggio` (compito 3).
- Produce: `apriGiorno(n)` in `public/app.js`.

- [ ] **Passo 1: scrivere le prove che falliscono:**
  - l'intestazione porta la classe `fascia-<n>` del giorno, così lo sfondo è quello della
    cella e il testo quello misurato;
  - il popup si chiude con la ✕, con **Esc** e toccando fuori;
  - un giorno **senza posto scelto e con `serveLetto` vero** mostra l'avviso con quante
    riserve ci sono;
  - un giorno con `serveLetto` falso **non** mostra l'avviso;
  - le tappe **messe da parte** (`scelta === false`) compaiono marcate e **non** entrano nei
    chilometri del giorno;
  - le tendine del popup portano il numero di cose dentro e una vuota dice che è vuota;
  - le tendine nascono **aperte** da 1150 px in su e chiuse sotto (prova sul foglio di
    stile, con `mediaDi`);
  - **le varianti di percorso di quel giorno** (rapido, panoramico: tabella `percorsi`,
    legate al giorno da `giorno_id`) compaiono nel popup, con segnata quale e' scelta. E'
    il trasloco che il disegno chiede al capitolo 4, ed e' l'unico pezzo della
    pianificazione che entra nel popup.
- [ ] **Passo 2: eseguirle e vederle fallire.**
- [ ] **Passo 3: scrivere `apriGiorno(n)`** e il suo disegno, nell'ordine del disegno
      (capitolo 3): intestazione, meteo, strada, dove si dorme, poi le tendine, poi i due
      collegamenti (Google Maps, «vedi solo questo giorno sulla mappa»). Il meteo in questo
      compito è un posto vuoto: lo riempie il compito 5.
- [ ] **Passo 4: eseguirle e vederle passare.**
- [ ] **Passo 5: eseguire la suite intera.**
- [ ] **Passo 6: misurare sulla pagina vera.** Aprire un giorno a 393×852: il popup sta
      nello schermo senza scorrere, la ✕ è un bersaglio da 44, Esc lo chiude. Aprire il
      giorno 16 del viaggio di prova e vedere l'avviso del letto mancante.
- [ ] **Passo 7: commit.**

---

## Compito 5: Il meteo che guarda avanti, e che non dimentica

**File:**
- Modifica: `src/lib/db.js` (migrazione), `src/lib/meteo.js`, `src/routes/trips.js`,
  `public/app.js`
- Prova: `test/meteo-tre-tipi.test.js` (nuovo)

**Interfacce:**
- Consuma: `apriGiorno` (compito 4).
- Produce: `meteoDelGiorno(lat, lon, giorno) -> {tipo, icona, detto, tmin, tmax, preso_at}`
  dove `tipo` è `'osservazione' | 'previsione' | 'media'`, o `null` se non si sa.

- [ ] **Passo 1: scrivere le prove che falliscono:**
  - la tabella `meteo` ha la colonna `tipo` e la chiave primaria `(lat, lon, giorno, tipo)`
    (prova sul sorgente della migrazione);
  - **un'osservazione non viene soprascritta da una previsione**: la prova esegue la
    funzione con un database finto dove l'osservazione c'è già e verifica che resti;
  - una previsione **viene** soprascritta da una previsione più recente;
  - il servizio che non risponde dà `null`, non uno zero e non un'icona a caso;
  - le tre parole sono diverse e sono quelle del disegno: «il tempo di quel giorno»,
    «previsione · letta <quando>», «di solito a maggio qui · non è una previsione».
- [ ] **Passo 2: eseguirle e vederle fallire.**
- [ ] **Passo 3: la migrazione** in `src/lib/db.js`, accanto alle altre: aggiungere `tipo`
      con valore di partenza `'osservazione'` per le righe che ci sono (sono tutte di
      viaggi passati), togliere la chiave vecchia e metterne una nuova sui quattro campi.
- [ ] **Passo 4: riscrivere `meteoDelGiorno`** in `src/lib/meteo.js` perché scelga la
      sorgente in base a quanto è lontano il giorno: archivio per il passato, previsione
      entro l'orizzonte, media dei maggi passati oltre. Per i punti nel Regno Unito usare
      l'endpoint UKMO di Open-Meteo (il modello del Met Office), altrove quello generale.
      Un giorno già passato che ha solo una previsione fa chiedere l'archivio e aggiunge
      l'osservazione.
- [ ] **Passo 5: eseguirle e vederle passare.**
- [ ] **Passo 6: mettere il meteo nel popup** (`public/app.js`), con l'icona grande, minima
      e massima, e sotto in piccolo **che cosa è e di quando**.
- [ ] **Passo 7: scrivere l'attribuzione** di Open-Meteo nella tendina «Info e link»: la
      licenza dei dati la chiede.
- [ ] **Passo 8: eseguire la suite intera.**
- [ ] **Passo 9: misurare sulla pagina vera**, su un viaggio di prova con date passate e
      uno con date future: il primo dice «il tempo di quel giorno», il secondo no.
- [ ] **Passo 10: commit.**

---

## Compito 6: Il banco sull'iPad

**File:**
- Modifica: `public/app.js`, `public/style.css`
- Prova: `test/banco-viaggio.test.js` (nuovo)

**Interfacce:**
- Consuma: il disegno dei compiti 2 e 3.

- [ ] **Passo 1: scrivere le prove che falliscono:** gli involucri esistono e la mappa sta
      dentro quello di sinistra; due colonne **solo** da `min-width: 1150px` (con `mediaDi`);
      la mappa è `position: sticky`; la scheda che le contiene taglia con `overflow: clip` e
      non `hidden`; dentro il disegno della mappa c'è un `ResizeObserver` che chiama
      `invalidateSize`.
- [ ] **Passo 2: eseguirle e vederle fallire.**
- [ ] **Passo 3: avvolgere mappa e contenuto** come in `sezioneGiro` (`public/app.js:1933`),
      che fa già esattamente questo, e aggiungere le regole in `public/style.css` accanto a
      quelle del banco della pianificazione.
- [ ] **Passo 4: eseguirle e vederle passare.**
- [ ] **Passo 5: eseguire la suite intera.**
- [ ] **Passo 6: misurare sulla pagina vera** a 1194×834: due colonne, la mappa non si muove
      mentre l'elenco scorre, nessun riquadro grigio sulla mappa dopo il cambio di forma.
      A 1024×768 e a 834×1194: una colonna sola.
- [ ] **Passo 7: commit.**

---

## Alla fine

- [ ] **Eseguire la suite intera** e leggerne l'uscita: `TZ=UTC node --test "test/*.test.js"`.
      Attesa: exit 0.
- [ ] **`node --check public/app.js`.** Attesa: nessuna uscita.
- [ ] **Il giro delle quattro misure**: 393×852, 852×393, 834×1194, 1194×834 su cinque
      pagine, come il 22/12. Attesa: modo giusto ovunque, campi ≥ 16 px, nessuno
      scorrimento orizzontale, nessun comando premibile sotto i 38 px.
- [ ] **I cinque punti di «Dove guardare nella revisione»**, uno per uno, sulla pagina vera.
