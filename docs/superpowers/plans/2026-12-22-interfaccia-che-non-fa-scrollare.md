# L'interfaccia che non fa scrollare — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dividere la pagina di un viaggio in cinque schede, dare alla mappa
tutta l'altezza, e rendere selezionabile una tappa o una sosta per volta — piu'
le quattro cose che il proprietario ha chiesto insieme (soste a fisarmonica,
giorni a tendina, punti di interesse, cambio tuo) e la regola nuova sul gasolio.

**Architecture:** Una pagina sola senza framework. La scheda aperta sta
nell'hash e si cambia con `history.replaceState` + mostra/nascondi locale, non
con un ridisegno: ridisegnare rifarebbe la mappa a ogni tocco. Le regole che si
possono sbagliare al contrario (quale sosta e' principale, quali giorni
esistono, quando il gasolio e' vero) stanno in funzioni pure dichiarate in cima
al loro file, cosi' le prove le **eseguono** invece di cercarle con una regex.

**Tech Stack:** Node 20 ESM, Express, PostgreSQL, Leaflet, `public/app.js`
servito come script normale (niente `import`), prove con `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-22-interfaccia-che-non-fa-scrollare-design.md`

## Global Constraints

- Le prove girano con `TZ=UTC node --test "test/*.test.js"`; **non** esiste `npm test`. Oggi sono 574 verdi.
- Prima la prova che fallisce, sempre: `superpowers:test-driven-development`.
- `public/app.js` non e' un modulo: niente `import`, ogni aiutante e' una dichiarazione in quel file.
- Le prove sull'interfaccia usano `test/sorgente.js`: `esegui(src, [nomi], attorno)` estrae dichiarazioni **top-level** e le fa girare. Una funzione da provare va dichiarata al livello del file, non dentro `viewTrip`.
- Non si tocca `public/ospite.js`.
- La grammatica dell'onestà: `null` e' «non lo so», `0` e' «uno zero che conosco». Un pannello che nasconde qualcosa lo dice a parole.
- Niente `npm install`: nessuna dipendenza nuova.
- Alla fine di ogni attività `node --check public/app.js` e `node --check src/lib/db.js` devono passare.

## Review Focus

1. **La mappa in una scheda nascosta misura zero.** Leaflet calcola le dimensioni quando il contenitore e' visibile: aprendo il viaggio su «Il giro» e passando poi a «Mappa», la mappa resta un quadratino grigio finche' non la si ridimensiona. Prova nell'attività 2.
2. **Un viaggio tutto pianificato deve perdere il gasolio che gia' ha.** Non basta smettere di crearlo: le 26 spese da 974 € di Scozia esistono gia'. Prova nell'attività 8.
3. **«Solo questa» su una tappa senza tracciato.** Una tappa pianificata puo' non avere geometria: isolare una riga che non c'e' lascia la mappa vuota senza dire perche'. Prova nell'attività 4.
4. **Un viaggio senza data di partenza.** La tendina dei giorni non ha date da scrivere accanto ai numeri: deve dire «giorno 3» e basta, non «giorno 3 · Invalid Date». Prova nell'attività 5.
5. **Il cambio scritto con la virgola.** «1,16» passa da `Number()` come `NaN` e verrebbe buttato in silenzio, lasciando i conti alla BCE senza dirlo. Prova nell'attività 7.

---

### Task 1: La colonna che dice qual e' la sosta principale

Oggi si distinguono solo dalla frase del campo `motivo`. In produzione sono 66
righe su 110 con esattamente «Alternativa vicina, se il posto principale e’
pieno.»: basta che qualcuno la riscriva e il filtro smette di funzionare.

**Files:**
- Modify: `src/lib/db.js` (colonna + riempimento una volta sola)
- Modify: `src/routes/trips.js` (POST `/trips/:id/soste`, PUT `/soste/:id`)
- Modify: `public/app.js` (`sostaForm`)
- Test: `test/soste-alternative.test.js`

**Interfaces:**
- Produces: la colonna `stops.alternativa BOOLEAN NOT NULL DEFAULT false`, letta dalle attività 3 e 6.

- [ ] **Step 1: Scrivi la prova che fallisce**

```js
// test/soste-alternative.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const db = readFileSync('src/lib/db.js', 'utf8');
const trips = readFileSync('src/routes/trips.js', 'utf8');
const app = readFileSync('public/app.js', 'utf8');

test('la colonna esiste e nasce falsa', () => {
  assert.match(db, /ALTER TABLE stops ADD COLUMN IF NOT EXISTS alternativa BOOLEAN NOT NULL DEFAULT false/);
});

// Il riempimento legge le frasi che ci sono adesso, e gira una volta sola:
// se poi qualcuno toglie la spunta a una riserva, al riavvio non deve tornare.
test('le riserve gia\u2019 scritte si segnano una volta sola', () => {
  assert.match(db, /riserve_dal_motivo/);
  assert.match(db, /motivo LIKE 'Alternativa vicina%'/);
  const i = db.indexOf('riserve_dal_motivo');
  assert.match(db.slice(i - 400, i + 600), /ON CONFLICT \(key\) DO NOTHING/,
    'il riempimento non e\u2019 protetto da un segno in settings: al riavvio rimette la spunta');
});

test('le due rotte della sosta scrivono alternativa', () => {
  for (const m of [/INSERT INTO stops\([^)]*alternativa/, /UPDATE stops SET[^`]*alternativa=/]) assert.match(trips, m);
});

test('la scheda della sosta ha la spunta', () => {
  assert.match(app, /name="alternativa"/);
});
```

- [ ] **Step 2: Falla fallire**

Run: `TZ=UTC node --test test/soste-alternative.test.js`
Expected: FAIL, quattro prove rosse, la prima dice che manca `ALTER TABLE stops ADD COLUMN ... alternativa`.

- [ ] **Step 3: Aggiungi la colonna in `src/lib/db.js`**

`ALTER TABLE stops ADD COLUMN IF NOT EXISTS alternativa BOOLEAN NOT NULL DEFAULT false;`
va nel blocco SQL accanto alle altre `ALTER TABLE stops`, **dopo** il `CREATE TABLE stops`
(la prova `migrazione-da-zero.test.js` lo pretende).

- [ ] **Step 4: Scrivi `riserveDalMotivo()` in `src/lib/db.js` e chiamala in fondo alla migrazione**

`async function riserveDalMotivo(): Promise<number>` — accanto a
`spesePerSosteGiaScritte()`, chiamata dalla stessa coda. Dentro:
`INSERT INTO settings(key, value) VALUES('riserve_dal_motivo','true') ON CONFLICT (key) DO NOTHING`;
solo se quell'INSERT ha scritto una riga, `UPDATE stops SET alternativa=true WHERE motivo LIKE 'Alternativa vicina%'`.
Ritorna il numero di righe segnate e lo scrive in console come fanno gli altri riempimenti.

- [ ] **Step 5: Fai accettare `alternativa` alle due rotte in `src/routes/trips.js`**

In POST `/trips/:id/soste` e PUT `/soste/:id`: `!!b.alternativa`, accanto a
`da_confermare`, che si comporta allo stesso modo.

- [ ] **Step 6: Metti la spunta in `sostaForm` (`public/app.js`)**

Una `<label class="riga-scelta">` con `<input type="checkbox" name="alternativa">`,
sotto il campo «Perché ci si è fermati», con l'etichetta
`Riserva: un\u2019alternativa vicina, non il posto scelto` e sotto, in `small muted`:
`Le riserve stanno chiuse dietro alla sosta scelta, e il filmato del viaggio non ci si ferma.`
Il valore va nel corpo della richiesta come gli altri campi della scheda.

- [ ] **Step 7: Falla passare**

Run: `TZ=UTC node --test test/soste-alternative.test.js`
Expected: PASS, 4 prove.

- [ ] **Step 9: Tutte le prove**

Run: `TZ=UTC node --test "test/*.test.js"`
Expected: PASS, 578 prove, 0 fail.

- [ ] **Step 10: Commit**

```bash
git add test/soste-alternative.test.js src/lib/db.js src/routes/trips.js public/app.js
git commit -m "Una sosta dice da se' se e' una riserva"
```

---

### Task 2: Le cinque schede

Viene prima di tutto il resto che tocca la pagina: le attività 3 e 4 costruiscono
dentro le sezioni che questa crea.

**Files:**
- Modify: `public/app.js` (`viewTrip`, `render` alla riga ~4535)
- Modify: `public/style.css`
- Test: `test/schede-viaggio.test.js`

**Interfaces:**
- Produces:
  - `const SCHEDE = { mappa: ['🗺️','Mappa'], giro: ['🧭','Il giro'], conti: ['💶','Conti'], diario: ['📓','Diario'], utile: ['📎','Utile'] }`
  - `const schedaDallHash = (hash) => string` — il nome della scheda, `'giro'` se non c'e' o non si riconosce
  - `const apriScheda = (tripId, nome) => void` — mostra la sezione, riscrive l'hash senza ridisegnare, e ridimensiona la mappa
  - ogni sezione e' un `<section data-scheda="<nome>">` dentro `#app`

- [ ] **Step 1: Scrivi le prove che falliscono**

```js
// test/schede-viaggio.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { sorgente, esegui } from './sorgente.js';
const app = sorgente('public/app.js');
const { schedaDallHash } = esegui(app, ['SCHEDE', 'schedaDallHash']);

test('la scheda si legge dall\u2019indirizzo', () => {
  assert.equal(schedaDallHash('#/trip/38/mappa'), 'mappa');
  assert.equal(schedaDallHash('#/trip/38/conti'), 'conti');
});

// Un indirizzo vecchio - mandato a qualcuno, messo nei preferiti - non deve
// aprire una pagina vuota: apre Il giro, che e' quello che si guarda di piu'.
test('senza nome di scheda si apre Il giro', () => {
  assert.equal(schedaDallHash('#/trip/38'), 'giro');
  assert.equal(schedaDallHash('#/trip/38/'), 'giro');
  assert.equal(schedaDallHash('#/trip/38/sbagliata'), 'giro');
  assert.equal(schedaDallHash(''), 'giro');
});

test('le cinque sezioni esistono, e sono cinque', () => {
  for (const k of ['mappa', 'giro', 'conti', 'diario', 'utile'])
    assert.ok(app.includes(`data-scheda="${k}"`), `manca la sezione ${k}`);
});

// I riquadri coi numeri sono il colpo d'occhio: non appartengono a una scheda
// sola, e devono restare sopra la riga delle schede.
test('i riquadri dei numeri stanno fuori dalle schede', () => {
  const i = app.indexOf('<div class="tiles" style="margin-bottom:14px">');
  const j = app.indexOf('data-scheda=');
  assert.ok(i > 0 && j > i, 'i riquadri sono finiti dentro una scheda');
});

// Leaflet misura il contenitore quando lo disegna. In una scheda nascosta
// quella misura e' zero, e passando alla mappa resta un quadratino grigio.
test('passando alla mappa la si rimisura', () => {
  const i = app.indexOf('function apriScheda');
  assert.notEqual(i, -1, 'manca apriScheda');
  assert.match(app.slice(i, i + 900), /invalidateSize\(\)/,
    'cambiando scheda la mappa non viene rimisurata: resta grande zero');
});

// Cambiare scheda non deve ridisegnare la pagina: ridisegnare rifa' la mappa,
// e un tocco su una linguetta costerebbe una chiamata al server e una mappa nuova.
test('cambiare scheda non ridisegna la pagina', () => {
  const i = app.indexOf('function apriScheda');
  const corpo = app.slice(i, i + 900);
  assert.match(corpo, /replaceState/, 'la scheda non finisce nell\u2019indirizzo');
  assert.ok(!/\brender\(/.test(corpo), 'cambiare scheda ridisegna tutta la pagina');
});

// Il ridisegno in sottofondo dei punti d'interesse si fermava su un confronto
// esatto con «#/trip/<id>»: con la scheda nell'indirizzo non sarebbe mai piu' arrivato.
test('il ridisegno in sottofondo riconosce l\u2019indirizzo con la scheda', () => {
  assert.ok(!app.includes("location.hash !== '#/trip/' + id"),
    'il confronto esatto con #/trip/<id> e\u2019 ancora li\u2019: con la scheda non combacia mai');
});
```

- [ ] **Step 2: Falle fallire**

Run: `TZ=UTC node --test test/schede-viaggio.test.js`
Expected: FAIL, la prima dice «manca la dichiarazione di SCHEDE».

- [ ] **Step 3: Dichiara `SCHEDE` e `schedaDallHash` in cima a `public/app.js`**

Accanto a `MEZZI` e `TIPI_SOSTA`. `schedaDallHash` legge con
`/^#\/trip\/\d+\/([a-z]+)/` e ritorna il nome solo se e' una chiave di `SCHEDE`.

- [ ] **Step 4: Scrivi `apriScheda(tripId, nome)` al livello del file**

Toglie `hidden` alla sezione scelta e lo mette alle altre, segna `active` sulla
linguetta, `history.replaceState(null, '', '#/trip/' + tripId + '/' + nome)`, e
se `nome === 'mappa'` chiama `invalidateSize()` sulla mappa del viaggio. La
mappa si raggiunge con una variabile al livello del file accanto a
`portamiSullaMappa`: `let mappaViaggioViva = null`, assegnata da `viewTrip`
dopo `mappaDelViaggio(...)`.

- [ ] **Step 5: Avvolgi le sezioni di `viewTrip` in cinque `<section data-scheda>`**

La ripartizione e' quella della tabella del disegno. I riquadri `.tiles` e la
riga del titolo restano **sopra**. Subito sotto i riquadri va la riga delle
linguette: `<nav class="schede-viaggio">` con un `<button data-scheda-vai="<k>">`
per ogni voce di `SCHEDE`, icona e parola, come i filtri che ci sono gia' in
pianificazione. Tutte le sezioni tranne quella aperta nascono con `hidden`.

- [ ] **Step 6: Collega le linguette e apri la scheda dell'indirizzo**

In fondo a `viewTrip`: un ascoltatore per `[data-scheda-vai]` che chiama
`apriScheda(id, ...)`, e una chiamata a `apriScheda(id, schedaDallHash(location.hash))`
dopo che la mappa e' stata creata.

- [ ] **Step 7: Sistema il confronto dell'indirizzo (riga ~4535)**

`location.hash !== '#/trip/' + id` diventa un controllo che accetta anche la
scheda in coda: la pagina e' ancora questa finche' l'hash comincia con
`'#/trip/' + id` e il carattere dopo non e' una cifra.

- [ ] **Step 8: Lo stile in `public/style.css`**

`.schede-viaggio` come riga di linguette che non va a capo, scorrevole di lato
su schermo stretto, con lo stato `active` evidente; `.map.tall` nella scheda
mappa prende l'altezza della finestra meno quello che sta sopra.
Alza `?v=126` a `?v=127` in `public/index.html` per `style.css` **e** `app.js`.

- [ ] **Step 9: Falle passare**

Run: `TZ=UTC node --test test/schede-viaggio.test.js`
Expected: PASS, 7 prove.

- [ ] **Step 10: Tutte le prove, e il controllo di sintassi**

Run: `TZ=UTC node --test "test/*.test.js" && node --check public/app.js`
Expected: PASS, 585 prove, 0 fail; `node --check` senza output.

- [ ] **Step 11: Commit**

```bash
git add test/schede-viaggio.test.js public/app.js public/style.css public/index.html
git commit -m "Il viaggio si divide in cinque schede, e la mappa ne prende una tutta sua"
```

---

### Task 3: Le soste a fisarmonica, e il filmato che salta le riserve

**Files:**
- Modify: `public/app.js` (`viewTrip`, il blocco delle soste; `riproduci` chiamato da `[data-rivedi]`)
- Modify: `public/style.css`
- Test: `test/soste-a-fisarmonica.test.js`

**Interfaces:**
- Consumes: `stops.alternativa` (attività 1), le sezioni `data-scheda` (attività 2)
- Produces:
  - `const raggruppaSoste = (soste) => [{ principale, alternative }]`
  - `const CHIAVE_APERTE = (tripId) => string`, `const eraAperto = (tripId, chiave) => boolean`, `const ricordaAperto = (tripId, chiave, aperto) => void`

- [ ] **Step 1: Scrivi le prove che falliscono**

```js
// test/soste-a-fisarmonica.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { sorgente, esegui } from './sorgente.js';
const app = sorgente('public/app.js');
const { raggruppaSoste } = esegui(app, ['raggruppaSoste']);
const s = (id, giorno, alternativa) => ({ id, giorno, alternativa });

test('le riserve stanno dietro alla sosta del loro giorno', () => {
  const g = raggruppaSoste([s(1, 3, false), s(2, 3, true), s(3, 3, true)]);
  assert.equal(g.length, 1);
  assert.equal(g[0].principale.id, 1);
  assert.deepEqual(g[0].alternative.map(x => x.id), [2, 3]);
});

// Scozia giorno 13 ha due varianti: la terraferma e Skye, ciascuna con le sue
// quattro riserve. Mescolarle direbbe «altre 8 qui vicino» di posti che
// stanno a centoventi chilometri l'uno dall'altro.
test('due varianti nello stesso giorno restano due gruppi', () => {
  const g = raggruppaSoste([s(56, 13, false), s(57, 13, true), s(105, 13, false), s(106, 13, true)]);
  assert.deepEqual(g.map(x => x.principale.id), [56, 105]);
  assert.deepEqual(g.map(x => x.alternative.map(a => a.id)), [[57], [106]]);
});

// Una riserva il cui posto principale sta in un'altra variante non ha nessuno
// dietro cui nascondersi: resta in chiaro, perche' nasconderla la farebbe sparire.
test('una riserva senza il suo principale resta in chiaro', () => {
  const g = raggruppaSoste([s(1, 13, false), s(65, 14, true), s(110, 14, false)]);
  assert.deepEqual(g.map(x => x.principale && x.principale.id), [1, null, 110]);
  assert.deepEqual(g[1].alternative.map(x => x.id), [65]);
});

test('una sosta senza giorno non si attacca a quella di prima', () => {
  const g = raggruppaSoste([s(1, 3, false), s(2, null, true)]);
  assert.equal(g.length, 2);
  assert.equal(g[1].principale, null);
});

test('niente soste, niente gruppi', () => {
  assert.deepEqual(raggruppaSoste([]), []);
  assert.deepEqual(raggruppaSoste(null), []);
});

// Chiusa di suo, e si deve capire che cosa c'e' dentro prima di aprirla.
test('le riserve nascono chiuse e dicono quante sono', () => {
  assert.match(app, /altre \$\{/, 'la fisarmonica non dice quante riserve nasconde');
  const i = app.indexOf('raggruppaSoste(');
  assert.ok(i > 0);
});

// Una sezione che chiudo e ritrovo aperta al ricarico non e' un comando: e'
// una decorazione. Chiusa di suo la prima volta, poi come l'ho lasciata.
test('la fisarmonica si ricorda come l\u2019ho lasciata', () => {
  const { eraAperto } = esegui(app, ['CHIAVE_APERTE', 'eraAperto'], {
    localStorage: { getItem: () => '{"g13":true}' },
  });
  assert.equal(eraAperto(38, 'g13'), true);
  assert.equal(eraAperto(38, 'g14'), false, 'una sezione mai toccata nasce chiusa');
});

// «Rivedi il tracciato» si fermava su tutte e cinque: cinque fermate nello
// stesso posto, e quattro in posti dove non si e' dormito.
test('il filmato si ferma solo sulla sosta scelta', () => {
  const i = app.indexOf('soste: soloCamper');
  assert.notEqual(i, -1, 'non trovo le soste passate al filmato');
  assert.match(app.slice(i, i + 200), /!s\.alternativa|!x\.alternativa/,
    'il filmato si ferma ancora sulle riserve');
});
```

- [ ] **Step 2: Falle fallire**

Run: `TZ=UTC node --test test/soste-a-fisarmonica.test.js`
Expected: FAIL, «manca la dichiarazione di raggruppaSoste».

- [ ] **Step 3: Dichiara `raggruppaSoste(soste)` al livello del file**

Cammina l'elenco nell'ordine in cui arriva. Una sosta con `alternativa` falsa
apre un gruppo nuovo. Una con `alternativa` vera entra nel gruppo aperto se ha
lo stesso `giorno` (e il giorno non e' nullo); altrimenti apre un gruppo suo con
`principale: null`.

- [ ] **Step 4: Disegna i gruppi nella sezione delle soste**

Il principale con `sostaRiga` come adesso. Le alternative dentro un
`<details class="riserve">` con
`<summary>▸ altre ${n} qui vicino</summary>`, chiuso di suo. Un gruppo senza
principale disegna le sue righe in chiaro, senza `<details>`.

- [ ] **Step 5: La fisarmonica si ricorda come l'hai lasciata**

Dichiara al livello del file `CHIAVE_APERTE = tripId => 'camper:aperte:' + tripId`,
`eraAperto(tripId, chiave)` e `ricordaAperto(tripId, chiave, aperto)`, che leggono e
scrivono un oggetto JSON in `localStorage` sotto quella chiave. Una sezione mai
toccata torna `false`: chiusa di suo, come dice il disegno. `localStorage`
irraggiungibile (finestra privata) non deve rompere la pagina: `try/catch`
intorno, e si ripiega su «chiusa».
Il `<details>` nasce con `open` secondo `eraAperto`, e sul suo evento `toggle`
chiama `ricordaAperto`.

- [ ] **Step 6: Il filmato salta le riserve**

Nella chiamata a `riproduci`, `soste: soloCamper ? soste.filter(x => !x.alternativa).map(sostaConOrari) : []`.

- [ ] **Step 7: Lo stile di `.riserve` in `public/style.css`**

- [ ] **Step 8: Falle passare**

Run: `TZ=UTC node --test test/soste-a-fisarmonica.test.js`
Expected: PASS, 8 prove.

- [ ] **Step 8: Tutte le prove**

Run: `TZ=UTC node --test "test/*.test.js" && node --check public/app.js`
Expected: PASS, 593 prove, 0 fail.

- [ ] **Step 9: Commit**

```bash
git add test/soste-a-fisarmonica.test.js public/app.js public/style.css
git commit -m "La sosta scelta in chiaro, le riserve dietro una fisarmonica"
```

---

### Task 4: «Solo questa»

**Files:**
- Modify: `public/app.js` (`mappaDelViaggio`, `legRow`, `sostaRiga`)
- Modify: `public/style.css`
- Test: `test/solo-questa.test.js`

**Interfaces:**
- Consumes: `chiaveMappa(tipo, id)`, `apriScheda(tripId, nome)` (attività 2)
- Produces:
  - `const tastoSoloQuesta = (tipo, id, cosa) => string`
  - `const targaTappa = (l) => [[valore, etichetta], ...]` — i numeri di **qualunque** tappa, camper compreso
  - `let soloQuestoSullaMappa = null` — `(chiave) => boolean`, gemella di `portamiSullaMappa`

- [ ] **Step 1: Scrivi le prove che falliscono**

```js
// test/solo-questa.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { sorgente, esegui } from './sorgente.js';
const app = sorgente('public/app.js');

// `numeriTappa` ritorna null in camper, per scelta: nel filmato il camper ha
// il suo cartellino finale. Qui serve il contrario: una tappa in camper
// guardata da sola deve dire i suoi chilometri.
test('la targa dice i numeri anche di una tappa in camper', () => {
  const { targaTappa } = esegui(app, ['targaTappa'], {
    num: (n, d = 1) => String(n), dur: s => `${Math.round(s / 60)} min`, esc: s => String(s ?? ''),
    inCamper: l => (l.mezzo || 'camper') === 'camper', aMuscoli: () => false,
    mezzoDi: l => l.mezzo || 'camper', DURATA_MEZZO: { camper: 'di guida', treno: 'di treno' },
    biglietto: () => null, compagniaDi: l => l.compagnia || null,
  });
  const t = targaTappa({ mezzo: 'camper', distance_km: 67.6, duration_min: 85 });
  assert.ok(t.length >= 2, 'una tappa in camper non ha nessun numero da mostrare');
  assert.ok(JSON.stringify(t).includes('67.6'));
});

// Il dislivello mai misurato non diventa zero: uno zero misurato esiste davvero.
test('un dislivello mai misurato si dice, non si inventa', () => {
  const { targaTappa } = esegui(app, ['targaTappa'], {
    num: (n, d = 1) => String(n), dur: s => `${Math.round(s / 60)} min`, esc: s => String(s ?? ''),
    inCamper: () => false, aMuscoli: () => true, mezzoDi: l => l.mezzo,
    DURATA_MEZZO: { bici: 'in bici' }, biglietto: () => null, compagniaDi: () => null,
  });
  const t = targaTappa({ mezzo: 'bici', distance_km: 40, salita_m: null });
  assert.ok(JSON.stringify(t).includes('non misurato'));
});

test('tappe e soste hanno il tasto, accanto a Dov\u2019e\u2019', () => {
  assert.match(app, /data-solo="\$\{/, 'il tasto non porta nessuna chiave');
  assert.match(app, /\[data-solo\]/, 'nessuno ascolta il tasto');
  assert.ok(app.includes("tastoSoloQuesta('tappa'"), 'le tappe non hanno il tasto');
  assert.ok(app.includes("tastoSoloQuesta('sosta'"), 'le soste non hanno il tasto');
  assert.ok(app.includes("tastoVaiA('sosta'"), '\u00abDov\u2019e\u2019\u00bb e\u2019 sparito: erano due tasti diversi');
});

// Senza questa riga i numeri della targa si leggono come i numeri del viaggio:
// e' esattamente la bugia tranquilla che questo progetto rifiuta.
test('la targa dice in chiaro che sta nascondendo il resto', () => {
  assert.match(app, /stai guardando una tappa sola|una tappa sola/i,
    'la targa non dice che il resto del viaggio e\u2019 spento');
  assert.match(app, /data-rivedi-tutto/, 'manca il tasto per riaccendere tutto');
});

// Una tappa pianificata puo' non avere geometria: isolarla lascerebbe la mappa
// vuota senza spiegare perche'.
test('senza tracciato il tasto lo dice invece di svuotare la mappa', () => {
  const i = app.indexOf('soloQuestoSullaMappa = chiave');
  assert.notEqual(i, -1, 'manca soloQuestoSullaMappa');
  assert.match(app.slice(i, i + 1200), /return false/,
    'una chiave senza punti non viene rifiutata');
  assert.match(app, /non c\u2019e\u2019 ancora un tracciato|nessun tracciato/i,
    'niente avvisa che quella tappa non ha un percorso da mostrare');
});
```

- [ ] **Step 2: Falle fallire**

Run: `TZ=UTC node --test test/solo-questa.test.js`
Expected: FAIL, «manca la dichiarazione di targaTappa».

- [ ] **Step 3: Dichiara `targaTappa(l)` al livello del file**

Come `numeriTappa`, ma senza il `inCamper(l) ? null :` davanti, e con in piu'
chilometri e durata per il camper (`DURATA_MEZZO.camper`) e la compagnia quando
c'e'. Il dislivello segue la regola che c'e' gia': `null` diventa `['—', 'dislivello non misurato']`.

- [ ] **Step 4: Dichiara `tastoSoloQuesta(tipo, id, cosa)`**

Gemello di `tastoVaiA`, con `data-solo="<chiave>"`, faccia `🔍 Solo questa`,
titolo «Spegni il resto e mostrami solo <cosa>».

- [ ] **Step 5: `segnala` impara a tenersi gli oggetti di Leaflet**

In `mappaDelViaggio`, `segnala(chiave, punti, apri, oggetti = [])` tiene anche
gli oggetti disegnati di quella cosa (la riga, i segnaposto). Le tre chiamate
che ci sono — tappa, allenamento, sosta — li passano.

- [ ] **Step 6: Scrivi `soloQuestoSullaMappa` accanto a `portamiSullaMappa`**

`soloQuestoSullaMappa = chiave => boolean`. Senza segnalibro o senza oggetti
ritorna `false` (chi chiama avvisa). Altrimenti toglie dalla mappa tutti gli
`strati`, mette gli oggetti di quella cosa in un gruppo di servizio, stringe
l'inquadratura sui suoi punti (`maxZoom: 15`), e mostra la targa. `tutto()`
svuota il gruppo di servizio e nasconde la targa prima di riaccendere gli strati.

- [ ] **Step 7: La targa, sotto la mappa**

Un `<div id="targa-tappa" hidden>` dentro la card della mappa, sotto la legenda.
Dentro: la riga in chiaro
`\ud83d\udd0d Stai guardando una tappa sola: il resto del viaggio e\u2019 spento.`
con un `<button data-rivedi-tutto>↺ Rivedi tutto</button>`, poi i numeri di
`targaTappa`. Per una sosta, nome, tipo, giorno e motivo.
Se la cosa non ha punti: `toast('Questa tappa non ha ancora un tracciato da mostrare', true)` e basta.

- [ ] **Step 8: Collega `[data-solo]`**

Delegato sul documento, come `[data-vaia]`: prima `apriScheda(tripId, 'mappa')`,
poi `soloQuestoSullaMappa(chiave)`.

- [ ] **Step 9: Lo stile della targa in `public/style.css`**

- [ ] **Step 10: Falle passare**

Run: `TZ=UTC node --test test/solo-questa.test.js`
Expected: PASS, 5 prove.

- [ ] **Step 11: Tutte le prove**

Run: `TZ=UTC node --test "test/*.test.js" && node --check public/app.js`
Expected: PASS, 598 prove, 0 fail.

- [ ] **Step 12: Commit**

```bash
git add test/solo-questa.test.js public/app.js public/style.css
git commit -m "«Solo questa»: una tappa sola sulla mappa, coi suoi numeri e detto che e' sola"
```

---

### Task 5: I giorni a tendina

Il numero del giorno si mette nella pagina di pianificazione, non in quella del
viaggio: li' vive il tasto `[data-giorno]`, che oggi apre una finestrella dove
si batte un numero.

**Files:**
- Modify: `public/app.js` (`viewPianifica`, il gestore `[data-giorno]`)
- Test: `test/giorni-a-tendina.test.js`

**Interfaces:**
- Produces: `const giorniPerTendina = (trip, quanti) => [{ giorno, etichetta }]`

- [ ] **Step 1: Scrivi le prove che falliscono**

```js
// test/giorni-a-tendina.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { sorgente, esegui } from './sorgente.js';
const app = sorgente('public/app.js');
const { giorniPerTendina } = esegui(app, ['giorniPerTendina'], {
  iso: d => (typeof d === 'string' ? d.slice(0, 10) : new Date(d).toISOString().slice(0, 10)),
  fdate: d => new Date(d).toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' }),
});

// Il numero da solo non dice niente, la data da sola non si lega alle soste,
// che vanno a numero: vanno insieme.
test('il giorno porta con se\u2019 la sua data', () => {
  const v = giorniPerTendina({ start_date: '2027-05-08' }, 3);
  assert.deepEqual(v.map(x => x.giorno), [1, 2, 3]);
  assert.match(v[0].etichetta, /^giorno 1 \u00b7 /);
  assert.ok(v[0].etichetta.includes('8'));
  assert.ok(v[1].etichetta.includes('9'), 'il giorno 2 non e\u2019 il giorno dopo');
});

// Un viaggio in costruzione spesso non ha ancora una data di partenza: li' il
// numero va da solo, non accompagnato da «Invalid Date».
test('senza partenza restano i numeri nudi', () => {
  const v = giorniPerTendina({ start_date: null }, 2);
  assert.deepEqual(v.map(x => x.etichetta), ['giorno 1', 'giorno 2']);
});

test('almeno un giorno c\u2019e\u2019 sempre, anche se nessuno l\u2019ha ancora numerato', () => {
  assert.equal(giorniPerTendina({ start_date: null }, 0).length >= 1, true);
});

test('la tendina ha preso il posto della finestrella', () => {
  const i = app.indexOf("data-giorno]");
  const corpo = app.slice(i, i + 1200);
  assert.ok(!/promptDlg\('\u{1F4C5} Che giorno/u.test(corpo), 'si batte ancora un numero a mano');
  assert.match(corpo, /giorniPerTendina/, 'la tendina non usa l\u2019elenco dei giorni');
  assert.match(app, /nessun giorno/, 'non si pu\u00f2 pi\u00f9 togliere il numero');
});
```

- [ ] **Step 2: Falle fallire**

Run: `TZ=UTC node --test test/giorni-a-tendina.test.js`
Expected: FAIL, «manca la dichiarazione di giorniPerTendina».

- [ ] **Step 3: Dichiara `giorniPerTendina(trip, quanti)` al livello del file**

Da 1 a `Math.max(quanti, 1)`. Con `trip.start_date`, l'etichetta e'
`giorno ${n} · ${fdate(data)}`, dove la data si ottiene sommando `(n-1)` giorni
a mezzogiorno UTC della partenza — come fa `src/lib/giorni.js`, per non perdere
un giorno la notte in cui cambia l'ora. Senza partenza, l'etichetta e' `giorno ${n}`.

- [ ] **Step 4: Sostituisci la finestrella con una tendina**

Il gestore `[data-giorno]` apre un `modal` con un `<select>`: prima voce
`nessun giorno` (valore vuoto), poi le voci di
`giorniPerTendina(d.trip, Math.max(numeri.giorni_teorici || 0, giorniViaggio(d.trip), 30))`,
con selezionato quello che c'e' gia' (`b.dataset.ora`). Salvando chiama la rotta
che c'e' gia': `PUT /${dove}/${quale}/giorno` con `{ giorno: v === '' ? null : +v }`.

- [ ] **Step 5: Falle passare**

Run: `TZ=UTC node --test test/giorni-a-tendina.test.js`
Expected: PASS, 4 prove.

- [ ] **Step 6: Tutte le prove**

Run: `TZ=UTC node --test "test/*.test.js" && node --check public/app.js`
Expected: PASS, 602 prove, 0 fail.

- [ ] **Step 7: Commit**

```bash
git add test/giorni-a-tendina.test.js public/app.js
git commit -m "Il giorno di una tappa si sceglie da una tendina, col numero e la data insieme"
```

---

### Task 6: 👀 Da vedere

Il tasto Maps sulla sosta **c'e' gia'** (`tastiPortami` dentro `sostaRiga`):
restano il tipo nuovo e la scheda che si accorcia.

**Files:**
- Modify: `public/app.js` (`TIPI_SOSTA`, `sostaForm`)
- Test: `test/sosta-da-vedere.test.js`

**Interfaces:**
- Produces: `const campiSosta = (kind) => ({ notti: boolean, orari: boolean, costo: boolean })`

- [ ] **Step 1: Scrivi le prove che falliscono**

```js
// test/sosta-da-vedere.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { sorgente, esegui } from './sorgente.js';
const app = sorgente('public/app.js');
const { TIPI_SOSTA, campiSosta } = esegui(app, ['TIPI_SOSTA', 'campiSosta']);

// Il filtro «\u{1F440} da vedere» esiste gia' in pianificazione, il tipo no: un
// punto d'interesse finiva per forza sotto «Altro».
test('«da vedere» e\u2019 un tipo di sosta', () => {
  assert.ok(TIPI_SOSTA.da_vedere, 'manca il tipo da_vedere');
  assert.equal(TIPI_SOSTA.da_vedere[1], 'Da vedere');
});

// Un castello non si prenota per due notti.
test('un posto da vedere non chiede notti, orari n\u00e9 costo', () => {
  assert.deepEqual(campiSosta('da_vedere'), { notti: false, orari: false, costo: false });
});

test('una sosta normale li chiede tutti', () => {
  for (const k of ['sosta', 'area_sosta', 'camping', 'appartamento', 'altro'])
    assert.deepEqual(campiSosta(k), { notti: true, orari: true, costo: true }, `tipo ${k}`);
});

test('la scheda si accorcia davvero quando si sceglie «da vedere»', () => {
  const i = app.indexOf('function sostaForm');
  const corpo = app.slice(i, i + 9000);
  assert.match(corpo, /campiSosta\(/, 'la scheda non consulta campiSosta');
});
```

- [ ] **Step 2: Falle fallire**

Run: `TZ=UTC node --test test/sosta-da-vedere.test.js`
Expected: FAIL, «manca il tipo da_vedere».

- [ ] **Step 3: Aggiungi `da_vedere: ['👀', 'Da vedere']` a `TIPI_SOSTA`**

In coda, prima di `altro`, cosi' le chiavi di prima tengono il loro posto.

- [ ] **Step 4: Dichiara `campiSosta(kind)` accanto a `TIPI_SOSTA`**

Per `da_vedere` tutti e tre falsi; per ogni altro tipo tutti e tre veri.

- [ ] **Step 5: `sostaForm` accorcia la scheda**

I tre blocchi — date e orari, notti, costo e valuta — prendono un `id`
(`#riga-orari`, `#riga-notti`, `#riga-costo`) e vengono nascosti dalla stessa
funzione che oggi mostra `#riga-altro`, leggendo `campiSosta(tipo.value)`.
Per `da_vedere` compare invece, sotto il collegamento, la riga in `small muted`:
`Un posto da vedere, non dove si dorme: niente notti, niente costo. Il collegamento qui sopra apre il sito, il tasto \ud83d\uddfa\ufe0f le indicazioni.`

- [ ] **Step 6: Falle passare**

Run: `TZ=UTC node --test test/sosta-da-vedere.test.js`
Expected: PASS, 4 prove.

- [ ] **Step 7: Tutte le prove**

Run: `TZ=UTC node --test "test/*.test.js" && node --check public/app.js`
Expected: PASS, 606 prove, 0 fail.

- [ ] **Step 8: Commit**

```bash
git add test/sosta-da-vedere.test.js public/app.js
git commit -m "Un punto d'interesse e' una sosta «da vedere», con la scheda piu' corta"
```

---

### Task 7: Il cambio tuo

**Files:**
- Modify: `src/lib/db.js` (tre colonne su `trips`)
- Modify: `src/lib/cambi.js` (`cambioPerSpesa` impara il cambio del viaggio)
- Modify: `src/routes/trips.js` (PUT `/trips/:id`, e le chiamate a `cambioPerSpesa`)
- Modify: `public/app.js` (`tripForm`, `importoConValuta`)
- Test: `test/cambio-tuo.test.js`

**Interfaces:**
- Produces:
  - colonne `trips.cambio_mio NUMERIC(12,6)`, `trips.cambio_mio_valuta TEXT`, `trips.cambio_mio_data DATE`
  - `cambioPerSpesa({ currency, rate, date, cambioViaggio })` → `{ currency, rate, fonte }` con `fonte` fra `'mano' | 'tuo' | 'bce' | null`

- [ ] **Step 1: Scrivi le prove che falliscono**

```js
// test/cambio-tuo.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cambioPerSpesa } from '../src/lib/cambi.js';
const db = readFileSync('src/lib/db.js', 'utf8');
const app = readFileSync('public/app.js', 'utf8');

const tuo = { valuta: 'GBP', cambio: 1.16, data: '2027-04-14' };

test('le colonne esistono', () => {
  for (const c of ['cambio_mio NUMERIC', 'cambio_mio_valuta TEXT', 'cambio_mio_data DATE'])
    assert.ok(db.includes(`ALTER TABLE trips ADD COLUMN IF NOT EXISTS ${c}`), `manca ${c}`);
});

// Comprate le sterline in contanti, quello e' il cambio del viaggio: la banca
// centrale non c'entra piu'.
test('il cambio del viaggio batte la BCE', async () => {
  const c = await cambioPerSpesa({ currency: 'GBP', date: '2027-05-12', cambioViaggio: tuo });
  assert.equal(c.rate, 1.16);
  assert.equal(c.fonte, 'tuo');
});

// Quello scritto sulla singola spesa e' ancora piu' specifico: un biglietto
// pagato con la carta ha il cambio della carta, non quello del contante.
test('il cambio scritto sulla spesa batte quello del viaggio', async () => {
  const c = await cambioPerSpesa({ currency: 'GBP', rate: 1.21, date: null, cambioViaggio: tuo });
  assert.equal(c.rate, 1.21);
  assert.equal(c.fonte, 'mano');
});

// «1,16» da' NaN a Number(): senza `num` il cambio verrebbe buttato in
// silenzio e i conti tornerebbero alla BCE senza dirlo.
test('il cambio scritto con la virgola vale', async () => {
  const c = await cambioPerSpesa({ currency: 'GBP', date: null, cambioViaggio: { ...tuo, cambio: '1,16' } });
  assert.equal(c.rate, 1.16);
  assert.equal(c.fonte, 'tuo');
});

test('un cambio tuo di un\u2019altra valuta non si applica', async () => {
  const c = await cambioPerSpesa({ currency: 'CHF', date: null, cambioViaggio: tuo });
  assert.notEqual(c.fonte, 'tuo');
});

test('in euro non si converte niente', async () => {
  const c = await cambioPerSpesa({ currency: 'EUR', cambioViaggio: tuo });
  assert.deepEqual({ currency: c.currency, rate: c.rate }, { currency: 'EUR', rate: 1 });
});

test('la scheda del viaggio ha il campo, e il numero dice da dove viene', () => {
  assert.match(app, /name="cambio_mio"/);
  assert.match(app, /name="cambio_mio_valuta"/);
  assert.match(app, /name="cambio_mio_data"/);
  assert.match(app, /cambio tuo del/, 'accanto ai numeri non si dice di chi e\u2019 il cambio');
});
```

- [ ] **Step 2: Falle fallire**

Run: `TZ=UTC node --test test/cambio-tuo.test.js`
Expected: FAIL, «manca cambio_mio NUMERIC».

- [ ] **Step 3: Aggiungi le tre colonne in `src/lib/db.js`**

Accanto alle altre `ALTER TABLE trips`.

- [ ] **Step 4: `cambioPerSpesa` impara il cambio del viaggio**

Nuovo campo `cambioViaggio` (`{ valuta, cambio, data }`, oppure niente).
L'ordine e': il cambio scritto sulla spesa (`fonte: 'mano'`), poi quello del
viaggio se la valuta combacia (`fonte: 'tuo'`), poi la BCE (`fonte: 'bce'`),
poi il ripiego che c'e' gia' (`rate: null`, `fonte: null`, con l'avviso).
Il cambio del viaggio passa da `num(...)` come quello a mano: la virgola conta.

- [ ] **Step 5: Le rotte passano il cambio del viaggio e registrano la fonte**

Le sette chiamate a `cambioPerSpesa` in `src/routes/trips.js` leggono il
viaggio che gia' hanno sottomano e gli passano
`{ valuta: trip.cambio_mio_valuta, cambio: trip.cambio_mio, data: trip.cambio_mio_data }`.
Dove si scrive una spesa, la fonte va in `meta.cambio_da`.
PUT `/trips/:id` accetta i tre campi; quando cambiano, ricalcola le spese
automatiche non modificate come fa gia' col prezzo del gasolio.

- [ ] **Step 6: Il campo in `tripForm`**

Una riga: `Il mio cambio: 1 <select name="cambio_mio_valuta"> = <input name="cambio_mio"> €, del <input type="date" name="cambio_mio_data">`,
con sotto, in `small muted`:
`Vuoto, i conti usano il cambio della Banca Centrale Europea. Pieno, usano il tuo: quello a cui hai comprato i contanti.`

- [ ] **Step 7: `importoConValuta` dice da dove viene il cambio**

Quarto argomento `fonte`. Con `'tuo'` scrive, accanto all'importo in euro,
`<span class="small muted">cambio tuo del ${fdate(data)}</span>`; con `'bce'`
o niente, resta come adesso. Il richiamo nelle righe delle spese passa
`e.meta?.cambio_da`; le righe vecchie non hanno quel campo e restano com'erano.

- [ ] **Step 8: Falle passare**

Run: `TZ=UTC node --test test/cambio-tuo.test.js`
Expected: PASS, 7 prove.

- [ ] **Step 9: Tutte le prove**

Run: `TZ=UTC node --test "test/*.test.js" && node --check public/app.js && node --check src/lib/cambi.js`
Expected: PASS, 613 prove, 0 fail.

- [ ] **Step 10: Commit**

```bash
git add test/cambio-tuo.test.js src/lib/db.js src/lib/cambi.js src/routes/trips.js public/app.js
git commit -m "Il cambio delle sterline lo puoi mettere tu, e i numeri dicono di chi e'"
```

---

### Task 8: Il gasolio nasce dopo CarLock

Il 22/12/2026 un viaggio di maggio 2027 risultava con 974 € di gasolio gia'
speso: 26 spese automatiche nate insieme alle tappe. Non basta smettere di
crearle — quelle esistono gia'.

**Files:**
- Modify: `src/lib/tappe.js` (`kmVeri`)
- Modify: `src/routes/trips.js` (`syncFuelExpense`)
- Test: `test/gasolio-dopo-carlock.test.js`

**Interfaces:**
- Produces: `export function kmVeri(tappa): boolean` — `source === 'carlock'` oppure `tracciato_vero === true`

- [ ] **Step 1: Scrivi le prove che falliscono**

```js
// test/gasolio-dopo-carlock.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { kmVeri } from '../src/lib/tappe.js';
const trips = readFileSync('src/routes/trips.js', 'utf8');

test('i chilometri veri vengono dal tracker o dal tracciato caricato', () => {
  assert.equal(kmVeri({ source: 'carlock' }), true);
  assert.equal(kmVeri({ source: 'manual', tracciato_vero: true }), true);
});

// Una tappa pianificata ha i chilometri che il navigatore ha previsto: sono
// una stima, e una stima non e' una spesa.
test('una tappa pianificata non ha chilometri veri', () => {
  assert.equal(kmVeri({ source: 'manual', distance_km: 420 }), false);
  assert.equal(kmVeri({}), false);
  assert.equal(kmVeri(null), false);
});

// Il guasto vero: le 26 spese di Scozia esistevano gia'. Smettere di crearle
// non le toglie, e il riquadro continuerebbe a dire 974 € di gia' speso.
test('su una tappa pianificata la spesa che c\u2019era se ne va', () => {
  const i = trips.indexOf('async function syncFuelExpense');
  const corpo = trips.slice(i, trips.indexOf('\nasync function', i + 10));
  assert.match(corpo, /kmVeri\(/, 'il gasolio non guarda se i chilometri sono veri');
  const dopo = corpo.slice(corpo.indexOf('kmVeri('));
  assert.match(dopo.slice(0, 400), /DELETE FROM expenses/,
    'la spesa gia\u2019 scritta resta fra le spese: il riquadro continua a dire 974 \u20ac');
  assert.match(dopo.slice(0, 400), /NOT edited/,
    'cancellerebbe anche una spesa corretta a mano');
});
```

- [ ] **Step 2: Falle fallire**

Run: `TZ=UTC node --test test/gasolio-dopo-carlock.test.js`
Expected: FAIL con «does not provide an export named 'kmVeri'».

- [ ] **Step 3: Scrivi `kmVeri(tappa)` in `src/lib/tappe.js`**

- [ ] **Step 4: `syncFuelExpense` la consulta**

Subito dopo il controllo `inCamper(leg)`: se `!kmVeri(leg)`, cancella la spesa
automatica non modificata di quella tappa
(`DELETE FROM expenses WHERE leg_id=$1 AND category='gasolio' AND auto=true AND NOT edited`)
e ritorna, con un commento che spieghi perche': finche' la tappa e' pianificata
il gasolio sta nel preventivo, dove il conto si rifa' da se' sui chilometri.

- [ ] **Step 5: Falle passare**

Run: `TZ=UTC node --test test/gasolio-dopo-carlock.test.js`
Expected: PASS, 3 prove.

- [ ] **Step 6: Tutte le prove**

Run: `TZ=UTC node --test "test/*.test.js"`
Expected: PASS, 616 prove, 0 fail.

- [ ] **Step 7: Commit**

```bash
git add test/gasolio-dopo-carlock.test.js src/lib/tappe.js src/routes/trips.js
git commit -m "Il gasolio entra fra le spese solo quando i chilometri sono veri"
```

---

## Alla fine

- [ ] **Tutte le prove, e i controlli di sintassi**

Run: `TZ=UTC node --test "test/*.test.js" && node --check public/app.js && node --check src/lib/db.js && node --check src/routes/trips.js`
Expected: PASS, 616 prove, 0 fail; nessun output dai `node --check`.

- [ ] **La pagina vera, in locale**

Accendi Postgres e l'applicazione su `camper_prova` come dice
`.claude/accesso-di-prova.txt`, copia dentro il viaggio 38, e guarda con i tuoi
occhi, su una finestra stretta come un iPhone:

1. aprendo `#/trip/<id>` si apre **Il giro**;
2. `#/trip/<id>/mappa` apre la mappa, e la mappa e' alta quanto la finestra — non un quadratino grigio;
3. su un giorno con riserve si vede una sosta sola e «▸ altre N qui vicino»;
4. «🔍 Solo questa» su una tappa porta alla mappa, lascia accesa quella riga sola, e la targa dice che il resto e' spento;
5. i riquadri coi numeri restano visibili in tutte e cinque le schede.

Quello che non torna si corregge qui, prima della revisione.

## Cosa non e' compreso

- Il difetto di `conIlCamper` (treno, aereo e bus propongono un parcheggio camper alla destinazione). E' un bug suo, di una riga, e non dipende da questo disegno.
- `budget.currency` scritto e mai letto: una voce di preventivo in sterline compare come euro. Riguarda il preventivo, non questa interfaccia.
- La pagina dell'ospite (`public/ospite.js`).
