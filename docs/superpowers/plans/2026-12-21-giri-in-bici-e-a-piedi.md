# Giri in bici e a piedi — piano di costruzione

> **Per chi esegue:** usare superpowers:executing-plans o
> superpowers:subagent-driven-development, attività per attività.

**Obiettivo:** un giro in bici o a piedi, importato da una traccia vera,
vive sulla mappa del viaggio col suo disegno, la sua icona, il suo
«Rivedi il tracciato» e i suoi riquadri — senza toccare i conti del
camper.

**Architettura:** due mezzi nuovi riconosciuti in tutt'e quattro i posti
dove i mezzi vivono; due colonne altimetriche su `legs`; un terzo secchio
nei totali; uno strato di mappa proprio; una strada d'ingresso che scrive
la tappa **dalla traccia**, saltando il calcolatore di strade (che sa fare
solo l'automobile).

**Disegno:** `docs/superpowers/specs/2026-12-21-giri-in-bici-e-a-piedi-design.md`

## Vincoli generali

- **Mai calcolare la riga di un giro in bici o a piedi.** Il router è
  `driving` (`geo.js:91`, `geo.js:149`). Una riga nasce solo da una
  traccia importata.
- `null` = «non lo so», `0` = «uno zero che conosco». Vale per salita e
  pendenza: Howmore ha davvero 10 m.
- TDD: prova rossa vista fallire, poi il codice.
- Le prove non chiamano la rete: le risposte komoot stanno in
  `test/fixtures/`.
- Niente credenziali nelle prove, nei file e nei commenti.

## Review Focus

Cinque cose che il disegno implica e che nessuna prova delle attività
esercita da sola:

1. Una tappa in bici **modificata** (PUT) che torna «camper» per via di
   `mezzoValido`: il guasto è silenzioso e si vede solo dopo.
2. Un viaggio con **solo** tratte a muscoli e nessuna in camper:
   `cost_per_km` divide per `legs.km` = 0.
3. Un anello: `from` e `to` coincidono. Ordinamento, segnaposto, e il
   titolo «A → A».
4. Una traccia komoot con **un punto solo** o con `alt` mancante su parte
   dei punti.
5. Un link komoot a un tour **privato** (403) o inesistente (404): sono
   due messaggi diversi, e nessuno dei due è «non ho capito».

---

### Attività 1: i due mezzi, in tutt'e quattro i posti

**File:**
- Modifica: `public/app.js` (`MEZZI` ~99, `MEZZO_ICONA` ~255, `DURATA_MEZZO` ~365)
- Modifica: `src/routes/trips.js` (`MEZZI` ~33)
- Prova: `test/mezzi-a-muscoli.test.js`

**Interfacce:**
- Produce: `'bici'` e `'piedi'` validi in `mezzoValido`; `MEZZI.bici` e
  `MEZZI.piedi` **senza `categoria`**.

- [ ] **Passo 1: la prova rossa**

```js
test('bici e piedi sono mezzi veri, anche per il server', () => {
  assert.ok(MEZZI.bici && MEZZI.piedi);
  assert.equal(mezzoValido('bici'), 'bici');
  assert.equal(mezzoValido('piedi'), 'piedi');
});
test('non generano una spesa: non hanno un biglietto', () => {
  assert.equal(MEZZI.bici.categoria, undefined);
  assert.equal(MEZZI.piedi.categoria, undefined);
});
test('un mezzo che non esiste resta camper', () => {
  assert.equal(mezzoValido('monopattino'), 'camper');
});
// Review Focus 1: il guasto silenzioso. Prima di questa attivita' una
// tappa in bici salvata tornava «camper» senza dirlo.
test('una tappa in bici salvata resta in bici', () => {
  assert.equal(datiMezzo({ mezzo: 'bici' }).mezzo, 'bici');
});
```
Più, leggendo `public/app.js`: `MEZZI`, `MEZZO_ICONA` e `DURATA_MEZZO`
contengono tutti e tre `bici` e `piedi`.

- [ ] **Passo 2:** `node --test test/mezzi-a-muscoli.test.js` → FALLISCE
- [ ] **Passo 3:** aggiungere le voci. `bici` 🚲 «In bici», `piedi` 🥾 «A
      piedi». In `DURATA_MEZZO` la parola che segue la durata: «di
      pedalata» e «di cammino», non «di guida».
- [ ] **Passo 4:** la prova passa, e `node --test "test/*.test.js"` resta verde
- [ ] **Passo 5:** commit

---

### Attività 2: `legs` impara dislivello e pendenza

**File:**
- Modifica: `src/lib/db.js` (dopo gli altri `ALTER TABLE legs`)
- Modifica: `src/routes/trips.js` (la rotta che salva una tappa, ~886)
- Prova: `test/salita-e-pendenza.test.js`

**Interfacce:**
- Produce: `legs.salita_m INT`, `legs.pendenza_max NUMERIC(4,1)`, ammesse
  vuote.

- [ ] **Passo 1: la prova rossa** — una funzione pura
      `numeriAltimetrici(body, corrente)` estratta nella rotta, provata
      per quello che fa:

```js
test('una casella vuota vuol dire «non lo so», non zero', () => {
  assert.equal(numeriAltimetrici({ salita_m: '' }, {}).salita_m, null);
});
test('uno zero scritto e uno zero misurato', () => {
  assert.equal(numeriAltimetrici({ salita_m: '0' }, {}).salita_m, 0);
});
test('quello che non arriva non si tocca', () => {
  assert.equal(numeriAltimetrici({}, { salita_m: 390 }).salita_m, 390);
});
```

- [ ] **Passo 2:** FALLISCE
- [ ] **Passo 3:** le due colonne e `numeriAltimetrici`. Attenzione:
      `Number('')` fa `0` ed è finito — il vuoto va riconosciuto **prima**
      di `num`, come per l'altezza del camper.
- [ ] **Passo 4:** passa; suite verde
- [ ] **Passo 5:** commit

---

### Attività 3: i totali, e il terzo secchio

**File:**
- Modifica: `src/routes/trips.js` (`riepilogo()` ~195-220, `contaVarianti` dupl. ~333)
- Modifica: `src/routes/pianifica.js` (`contaVarianti` ~311-319)
- Prova: `test/i-muscoli-non-sporcano-i-conti.test.js`

**Interfacce:**
- Consuma: `MEZZI` dell'attività 1.
- Produce: `riepilogo()` torna `a_muscoli: { n, km, salita_m, per_mezzo }`
  oppure `null`.

- [ ] **Passo 1: la prova rossa.** È la prova che difende
      l'anti-obiettivo: un viaggio con 4182 km in camper e 40 km in bici.

```js
test('i km in bici non entrano nei km totali', () => {
  const r = riepilogoDa([leg(4182, 'camper'), leg(40, 'bici')]);
  assert.equal(r.km_totali, 4182);
});
test('e nemmeno nel secchio dei biglietti', () => {
  const r = riepilogoDa([leg(4182, 'camper'), leg(40, 'bici'), leg(90, 'traghetto')]);
  assert.equal(r.altri_mezzi.km, 90);
  assert.equal(r.a_muscoli.km, 40);
});
test('una tratta a muscoli non porta pedaggi', () => { /* pedaggio_km */ });
test('un viaggio di soli giri a piedi non divide per zero', () => {
  assert.equal(riepilogoDa([leg(12, 'piedi')]).cost_per_km, null);
});
```

- [ ] **Passo 2:** FALLISCE
- [ ] **Passo 3:** il terzo secchio. E in `contaVarianti` (tutte e due le
      copie): **niente `litri` e `gasolio` per un mezzo a muscoli** — non
      sporcano i totali, ma li raccontano.
- [ ] **Passo 4:** passa; suite verde
- [ ] **Passo 5:** commit

---

### Attività 4: la mappa — strato, colore, legenda

**File:**
- Modifica: `public/app.js` (`strato()` ~3186/3199, legenda ~3143, colori ~5183)
- Modifica: `test/mappa-tratti.test.js` (è la guardia del linguaggio dei tratteggi)
- Prova: `test/strato-a-muscoli.test.js`

**Interfacce:**
- Consuma: `MEZZI` dell'attività 1.
- Produce: `stratoDi(leg)` → `'camper' | 'altri' | 'muscoli'`.

- [ ] **Passo 1: la prova rossa** — `stratoDi` estratta e provata:

```js
test('la bici ha il suo strato, non quello dei biglietti', () => {
  assert.equal(stratoDi({ mezzo: 'bici' }), 'muscoli');
  assert.equal(stratoDi({ mezzo: 'traghetto' }), 'altri');
  assert.equal(stratoDi({ mezzo: 'camper' }), 'camper');
});
```
Più: la legenda ha una voce propria per bici e piedi, non concatenata con
gli altri mezzi.

- [ ] **Passo 2:** FALLISCE
- [ ] **Passo 3:** spezzare lo strato `'altri'`, dare un colore proprio ai
      due mezzi, e una voce di legenda per ciascuno. Il tratteggio deve
      restare distinguibile dai sei già in uso: estendere
      `test/mappa-tratti.test.js`, non aggirarlo.
- [ ] **Passo 4:** passa; suite verde
- [ ] **Passo 5:** commit

---

### Attività 5: «Rivedi il tracciato» per mezzo

**File:**
- Modifica: `public/app.js` (markup ~3125-3137, gestore ~3367-3400)
- Prova: `test/rivedi-per-mezzo.test.js`

**Interfacce:**
- Consuma: `stratoDi` dell'attività 4.
- Produce: `pezziDelFilmato(quale, legs, workouts)` → l'elenco ordinato.

**Attenzione:** oggi `data-rivedi="camper"` prende **tutte** le tappe
(`app.js:3372`), traghetti compresi. Il filtro per mezzo va **costruito**.

- [ ] **Passo 1: la prova rossa**

```js
test('«camper» non si tira dentro la bici', () => {
  const p = pezziDelFilmato('camper', [leg('camper'), leg('bici')], []);
  assert.equal(p.length, 1);
});
test('«bici» prende solo la bici', () => { /* ... */ });
test('il riquadro di un mezzo compare solo se ha tratte', () => { /* ... */ });
test('un anello non si intitola «A → A»', () => { /* titolo del giro */ });
```

- [ ] **Passo 2:** FALLISCE
- [ ] **Passo 3:** il filtro, i due riquadri nuovi, e la scheda finale di
      un giro a muscoli: **km, dislivello, pendenza massima e durata**,
      non litri e pedaggi. Un dislivello `null` si scrive «non misurato»,
      non «0 m».
- [ ] **Passo 4:** passa; suite verde
- [ ] **Passo 5:** commit

---

### Attività 6: komoot sa leggere un tour pubblico

**File:**
- Modifica: `src/lib/komoot.js`
- Crea: `test/fixtures/komoot-tour.json`, `test/fixtures/komoot-coordinate.json`
- Prova: `test/komoot-tour-pubblico.test.js`

**Interfacce:**
- Produce:
  - `idDaLinkKomoot(url)` → `{ tipo: 'tour', id }` | `{ tipo: 'da-leggere' }` | `null`
  - `tourPubblico(id, { fetch })` → `{ nome, tipo, sport, km, durata_s, salita_dichiarata_m }`
  - `tracciaPubblica(id, { fetch })` → `[{ lat, lon, alt }]`

**Quello che si sa, provato il 21/12/2026:** `/v007/tours/<id>` e
`/v007/tours/<id>/coordinates` rispondono **200 senza credenziali**, anche
per i `tour_planned`; il `.gpx` risponde **403** e non si usa; un tour
privato dà **403**, uno inesistente **404**; i link `smarttour` e `guide`
**non sono importabili**.

- [ ] **Passo 1: la prova rossa**

```js
test('riconosce un indirizzo di tour', () => {
  assert.deepEqual(idDaLinkKomoot('https://www.komoot.com/tour/417792198'),
    { tipo: 'tour', id: '417792198' });
});
test('uno smarttour si legge ma non si importa', () => {
  assert.equal(idDaLinkKomoot('https://www.komoot.com/smarttour/e1061582968').tipo,
    'da-leggere');
});
test('privato e inesistente sono due errori diversi', async () => {
  await assert.rejects(() => tourPubblico('1', { fetch: finto(403) }), /privato/);
  await assert.rejects(() => tourPubblico('1', { fetch: finto(404) }), /non esiste/);
});
test('la traccia esce come punti con la quota', async () => { /* fixture */ });
test('un punto senza quota non diventa zero', async () => { /* alt: null -> null */ });
```

- [ ] **Passo 2:** FALLISCE
- [ ] **Passo 3:** le tre funzioni. `fetch` si inietta, così le prove non
      vanno in rete. `listTours` **non si tocca**.
- [ ] **Passo 4:** passa; suite verde
- [ ] **Passo 5:** commit

---

### Attività 7: la cassetta riconosce komoot

**File:**
- Modifica: `src/lib/cassetta.js`
- Prova: `test/cassetta.test.js` (esiste già)

**Interfacce:**
- Consuma: `idDaLinkKomoot` dell'attività 6.
- Produce: `capisciIncollato` torna `{ tipo: 'komoot-tour', id }` oppure
  `{ tipo: 'komoot-da-leggere', url }`.

- [ ] **Passo 1: la prova rossa** — oggi un indirizzo komoot cade in
      `{ tipo: 'link' }` (`cassetta.js:38`).

```js
test('un tour komoot si riconosce', () => {
  assert.equal(capisciIncollato('https://www.komoot.com/tour/417792198').tipo,
    'komoot-tour');
});
test('uno smarttour lo dice, invece di fallire zitto', () => {
  assert.equal(capisciIncollato('https://www.komoot.com/smarttour/e1061582968').tipo,
    'komoot-da-leggere');
});
```

- [ ] **Passo 2:** FALLISCE
- [ ] **Passo 3:** i due rami. La cassetta dice sempre cosa ha capito: per
      uno smarttour il messaggio spiega **perché** non si importa e che il
      link resta buono da leggere.
- [ ] **Passo 4:** passa; suite verde
- [ ] **Passo 5:** commit

---

### Attività 8: dalla traccia alla tratta

**File:**
- Modifica: `src/routes/pianifica.js` (la rotta della cassetta, ~599)
- Crea: `src/lib/traccia-in-tappa.js`
- Prova: `test/dalla-traccia-alla-tappa.test.js`

**Interfacce:**
- Consuma: `tracciaPubblica` (att. 6), le colonne dell'att. 2, i mezzi
  dell'att. 1.
- Produce: `tappaDaTraccia(punti, { mezzo, nome, giorno })` →
  la riga da inserire in `legs`, con `geometry`, `distance_km`,
  `salita_m`, `pendenza_max`.

**Attenzione:** non passa da `contaVarianti` né da `tappeDaPercorso`. Un
giro importato **non ha varianti**, e il tasto 🔄 che le rifarebbe
calcola in automobile.

- [ ] **Passo 1: la prova rossa**

```js
test('i chilometri escono dalla traccia, non da un router', () => { /* ... */ });
test('il dislivello si liscia prima di sommarlo', () => {
  // un profilo piatto con rumore di +-2 m non fa salita
  assert.equal(tappaDaTraccia(piattoConRumore(), {}).salita_m, 0);
});
test('la pendenza massima si conta su 300 m', () => { /* ... */ });
test('senza quote il dislivello e null, non zero', () => { /* ... */ });
test('una traccia di un punto solo non diventa una tappa', () => {
  assert.equal(tappaDaTraccia([{ lat: 1, lon: 1 }], {}), null);
});
test('un anello si chiude: from e to coincidono e va bene', () => { /* ... */ });
```

- [ ] **Passo 2:** FALLISCE
- [ ] **Passo 3:** `tappaDaTraccia`, con lo **stesso metodo** delle misure
      del viaggio: ricampiona a passo costante (100 m), liscia con media
      mobile (5 punti), somma solo gli scalini sopra i 3 m, pendenza su
      finestre di 300 m. Poi il ramo della cassetta che la salva, con
      `da_confermare = true` come fa `inMappa` (`pianifica.js:354`).
- [ ] **Passo 4:** passa; suite verde
- [ ] **Passo 5:** commit

- [ ] **Passo 6: la seconda strada, il file GPX.** Prova rossa: un GPX
      caricato diventa la stessa tappa di una traccia komoot.

```js
test('un GPX diventa una tappa come quella di komoot', () => {
  const da = parseGpx(leggiFixture('giro.gpx'));
  assert.deepEqual(tappaDaTraccia(da.track, { mezzo: 'bici' }),
                   tappaDaTraccia(stessiPunti, { mezzo: 'bici' }));
});
test('un file che non e un GPX lo dice', () => { /* messaggio, non 500 */ });
```

- [ ] **Passo 7:** FALLISCE, poi la rotta di caricamento. `parseGpx`
      esiste già in `src/lib/gpx.js`: **non si riscrive**. Il mezzo lo
      sceglie chi carica, perché un GPX non lo dice.
- [ ] **Passo 8:** passa; suite verde; commit

---

---

## Quello che questo piano NON fa

**I 26 giri misurati non entrano in mappa qui.** Il piano costruisce la
macchina; i giri ci entrano uno per uno **quando esiste una traccia vera
per ciascuno** — un tour komoot pubblico che copra quel giro, o la
traccia registrata pedalando. È il prezzo della scelta «solo tracce
vere», ed è scritto nel disegno.

Finito il piano, il lavoro che resta è cercare, giro per giro, se esiste
un tour komoot `/tour/<numero>` che lo copra. Si fa dopo, e si vede
subito quanti sono coperti e quanti restano testo.

## Alla fine

- [ ] `node --test "test/*.test.js"` tutto verde
- [ ] `node --check public/app.js src/routes/trips.js src/routes/pianifica.js src/lib/*.js`
- [ ] Prova sulla pagina vera: database di prova, un tour komoot pubblico
      incollato nella cassetta, la riga compare tratteggiata col suo
      colore, il riquadro «Rivedi» del suo mezzo c'è, e **i km del camper
      non si muovono**.
- [ ] Revisione dell'intero ramo da un lettore fresco.
