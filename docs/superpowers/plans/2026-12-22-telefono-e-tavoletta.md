# Il telefono e la tavoletta — piano

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Camper Viaggi decide fra interfaccia da dito e interfaccia da mouse
guardando la forma dello schermo e non la sola larghezza, non fa più saltare
la pagina quando si tocca un campo, si fa premere col pollice, e sull'iPad in
orizzontale tiene la mappa del giro ferma mentre l'elenco delle tappe scorre.

**Architecture:** Tutto in `public/style.css` più due involucri nel markup di
`sezioneGiro` in `public/app.js`. Le regole del passaggio telefono/computer
diventano una lista di due condizioni in or, ripetuta identica nei punti che
quel passaggio lo governano. Le prove leggono il foglio di stile ed eseguono
la funzione vera dove ce n'è una; la prova finale è una sonda sulla pagina
vera a quattro formati.

**Tech Stack:** CSS media queries (`pointer`, `max-height`, liste in or),
`position: sticky`, `node --test`, sonda nel browser del pannello.

**Spec:** `docs/superpowers/specs/2026-12-22-telefono-e-tavoletta-design.md`

## Global Constraints

- Un solo `public/style.css`; `public/app.js` è uno script, non un modulo.
- Prove: `TZ=UTC node --test "test/*.test.js"`. Non esiste `npm test`.
- Il `<meta name="viewport">` non si tocca: ingrandire resta permesso. Mai
  `maximum-scale`, mai `user-scalable=no`.
- I colori non si toccano: i contrasti misurati il 21 dicembre restano.
- Camper Servizi non si modifica: si verifica.
- La soglia, scritta identica ovunque governi il passaggio:
  `@media (max-width: 700px), (pointer: coarse) and (max-height: 560px)`
- `public/index.html` e `public/ospite.html` portano `?v=129`: ogni modifica a
  `style.css` o `app.js` alza quel numero.
- Dopo una modifica in `public/`: `location.reload()`, non basta cambiare hash.

## Review Focus

1. **Leaflet dopo un cambio di forma.** Girando l'apparecchio, o passando a
   due colonne, la mappa cambia riquadro: senza `invalidateSize()` resta coi
   riquadri grigi e metà traccia fuori. Nessuna prova del piano gira una mappa
   vera: va chiesto al codice che la mappa venga avvisata.
2. **iPad in affiancata stretta** (~507 px, dito, schermo alto): deve prendere
   la barra in basso per larghezza, non la colonna laterale.
3. **Portatile che si tocca** (dito, 1366×768): non deve mai prendere
   l'interfaccia del telefono. Il ramo dell'altezza scatta solo sotto i 560.
4. **Finestra del computer stretta** (mouse, 600 px): prende la barra in basso
   per larghezza, ma i campi restano a 15 px, perché il puntatore è fine. Va
   bene, e va scritto: è una scelta, non una dimenticanza.
5. **Tastiera aperta sul telefono in piedi**: l'altezza visibile crolla sotto i
   560 mentre la larghezza resta 393. Entrambi i rami dicono «telefono»:
   nessun salto di interfaccia mentre si scrive.

---

### Task 1: La soglia guarda la forma dello schermo

**Files:**
- Modify: `public/style.css`
- Test: `test/telefono-e-tavoletta.test.js` (creare)

**Interfaces:**
- Consumes: niente.
- Produces: la stringa esatta della soglia, che i compiti 3 e 4 riusano:
  `@media (max-width: 700px), (pointer: coarse) and (max-height: 560px)`

- [ ] **Step 1: Scrivere la prova che fallisce**

In `test/telefono-e-tavoletta.test.js`, con `sorgente('public/style.css')`:

```js
test('il passaggio a interfaccia da telefono guarda anche la forma dello schermo', () => {
  const blocchi = mediaDi(css, '.tabbar { display: flex');
  assert.match(blocchi, /max-width:\s*700px/);
  assert.match(blocchi, /pointer:\s*coarse/);
  assert.match(blocchi, /max-height:\s*560px/);
  assert.ok(!/max-width:\s*800px/.test(blocchi), 'la vecchia soglia da 800 non governa piu il passaggio');
});
test('la colonna laterale sparisce nella stessa condizione della barra in basso', () => {
  assert.equal(mediaDi(css, '.sidebar { display: none'), mediaDi(css, '.tabbar { display: flex'));
});
```

Due aiutanti, da scrivere nel file di prova perche' `dichiarazione` estrae
solo le dichiarazioni di primo livello e `sezioneGiro` sta dentro una
funzione:

- `mediaDi(css, ancora)` risale dall'ancora alla riga `@media` che apre il
  blocco che la contiene, e restituisce quella riga.
- `fettaDi(src, ancora)` restituisce il pezzo di sorgente che comincia
  all'ancora, lungo quanto basta a coprire la dichiarazione.

- [ ] **Step 2: Guardarla fallire**

Run: `TZ=UTC node --test test/telefono-e-tavoletta.test.js`
Expected: FAIL, perché la condizione oggi è la sola `max-width: 800px`.

- [ ] **Step 3: Cambiare la soglia**

In `public/style.css`, il blocco di riga 75 passa da
`@media (max-width: 800px)` alla soglia delle Global Constraints. Dentro non
cambia niente. Gli altri blocchi `@media (max-width: 800px)` — tabella delle
spese a righe, `.grid.due` a una colonna, margini delle foto, altezza di
`.map` — **restano** a 800: di larghezza parlano.

Una regola sola va aggiunta, perché di altezza parla: `.map` dentro la nuova
soglia non può essere alta 300 px fissi su uno schermo alto 393 — diventa
`min(300px, 52dvh)`.

- [ ] **Step 4: Guardarla passare, e tutta la suite con lei**

Run: `TZ=UTC node --test "test/*.test.js"`
Expected: PASS, nessuna prova rotta.

- [ ] **Step 5: Commit**

```bash
git add public/style.css test/telefono-e-tavoletta.test.js
git commit -m "Il telefono girato di lato resta un telefono"
```

---

### Task 2: Nessun campo fa saltare la pagina

**Files:**
- Modify: `public/style.css`
- Test: `test/telefono-e-tavoletta.test.js`

**Interfaces:**
- Consumes: niente.
- Produces: il blocco `@media (pointer: coarse)` dei campi, che il compito 3
  **non** riusa (i bersagli hanno il loro).

- [ ] **Step 1: Scrivere la prova che fallisce**

```js
test('dove si tocca, i campi sono di 16 px: sotto, iOS ingrandisce la pagina', () => {
  const b = mediaDi(css, 'input, select, textarea { font-size: 16px');
  assert.match(b, /pointer:\s*coarse/);
  assert.ok(!/max-width/.test(b), 'non e una questione di larghezza ma di dito');
});
test('ingrandire la pagina resta permesso', () => {
  for (const f of ['public/index.html', 'public/ospite.html']) {
    const h = sorgente(f);
    assert.ok(!/maximum-scale/.test(h) && !/user-scalable/.test(h), f);
  }
});
```

- [ ] **Step 2: Guardarla fallire**

Run: `TZ=UTC node --test test/telefono-e-tavoletta.test.js`
Expected: FAIL sulla prima (la regola non c'è); la seconda passa già.

- [ ] **Step 3: Aggiungere la regola**

In `public/style.css`, dopo il blocco dei campi (riga 118 e seguenti):
`@media (pointer: coarse) { input, select, textarea { font-size: 16px; } }`.
Con un commento che dice perché 16 e non 15.

- [ ] **Step 4: Guardarla passare**

Run: `TZ=UTC node --test "test/*.test.js"` — Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add public/style.css test/telefono-e-tavoletta.test.js
git commit -m "I campi non fanno piu saltare la pagina"
```

---

### Task 3: I bersagli si prendono col pollice

**Files:**
- Modify: `public/style.css`
- Test: `test/telefono-e-tavoletta.test.js`

**Interfaces:**
- Consumes: niente.
- Produces: la classe `.spunta-scelta`, che nel markup esiste già
  (`public/app.js`, `spuntaScelta`) e nel foglio di stile no.

- [ ] **Step 1: Scrivere la prova che fallisce**

```js
test('col dito i comandi principali sono alti 44 px, i minuti almeno 38', () => {
  const b = mediaDi(css, '.btn { min-height: 44px');
  assert.match(b, /pointer:\s*coarse/);
  const sm = /\.btn\.sm\s*\{[^}]*min-height:\s*(\d+)px/.exec(b);
  assert.ok(sm && +sm[1] >= 38, 'i tasti piccoli restano sotto i 38 px');
});
test('la spunta della tappa ha una regola sua e un area toccabile di 44', () => {
  assert.match(css, /\.spunta-scelta\s*\{/);
  const b = mediaDi(css, '.spunta-scelta');
  assert.ok(/44px|2\.75rem/.test(mediaDi(css, '.spunta-scelta { ') + b));
});
test('il quadratino resta quello che si vede: cresce lo spazio, non il segno', () => {
  const b = mediaDi(css, '.spunta-scelta input');
  assert.ok(!/width:\s*(3[0-9]|4[0-9])px/.test(b), 'il quadratino non deve diventare enorme');
});
```

- [ ] **Step 2: Guardarla fallire**

Run: `TZ=UTC node --test test/telefono-e-tavoletta.test.js`
Expected: FAIL — `.spunta-scelta` non compare in tutto il foglio.

- [ ] **Step 3: Scrivere le regole**

In `public/style.css`:
- `.spunta-scelta` — etichetta che fa da area toccabile: `display: inline-grid;
  place-items: center;` e, dentro `@media (pointer: coarse)`, 44×44 di area
  con il quadratino (`.spunta-scelta input`) lasciato a 20×20.
- Dentro `@media (pointer: coarse)`: `.btn { min-height: 44px }`,
  `.btn.sm { min-height: 38px; padding-inline: 12px }`,
  `.item > .scelta` portata a 44 di area toccabile senza crescere di segno.

Il numero preciso di `padding-inline` per `.btn.sm` si sceglie misurando sulla
pagina vera che le righe di `.item-actions` non vadano a capo (compito 6).

- [ ] **Step 4: Guardarla passare**

Run: `TZ=UTC node --test "test/*.test.js"` — Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add public/style.css test/telefono-e-tavoletta.test.js
git commit -m "Dove si preme col pollice il bersaglio e di 44"
```

---

### Task 4: Il banco — la mappa resta ferma, l'elenco scorre

**Files:**
- Modify: `public/app.js` (il markup di `sezioneGiro` in `viewPianifica`)
- Modify: `public/style.css`
- Test: `test/banco-due-colonne.test.js` (creare)

**Interfaces:**
- Consumes: la soglia del compito 1 (per sapere che qui **non** si usa: il
  banco parte dai 1000 px in su, è una questione di larghezza).
- Produces: le classi `.banco-corpo`, `.banco-mappa`, `.banco-lista`.

- [ ] **Step 1: Scrivere la prova che fallisce**

In `test/banco-due-colonne.test.js`:

```js
test('mappa ed elenco del giro stanno in due involucri, non uno sopra l altro', () => {
  const s = fettaDi(app, 'const sezioneGiro');
  assert.match(s, /class="banco-mappa"/);
  assert.match(s, /class="banco-lista"/);
  const iM = s.indexOf('banco-mappa'), iL = s.indexOf('banco-lista');
  assert.ok(iM > -1 && iL > iM, 'la mappa viene prima dell elenco');
  assert.ok(s.indexOf('id="mappa-giro"') > iM && s.indexOf('id="mappa-giro"') < iL,
    'la mappa sta dentro il suo involucro');
});
test('due colonne solo dove c e posto, e la mappa resta ferma', () => {
  const b = mediaDi(css, '.banco-corpo { grid-template-columns');
  assert.match(b, /min-width:\s*1000px/);
  assert.match(css, /\.banco-mappa[^}]*position:\s*sticky/);
});
test('sotto i mille resta una colonna sola: niente mappa da 300 px a fianco di un elenco', () => {
  assert.match(css, /\.banco-corpo\s*\{[^}]*grid-template-columns:\s*(1fr|minmax\(0,\s*1fr\))\s*;?[^}]*\}/);
});
test('quando il riquadro della mappa cambia, Leaflet viene avvisato', () => {
  assert.match(app, /invalidateSize/);
});
```

- [ ] **Step 2: Guardarla fallire**

Run: `TZ=UTC node --test test/banco-due-colonne.test.js`
Expected: FAIL — gli involucri non esistono.

- [ ] **Step 3: Avvolgere mappa ed elenco**

In `public/app.js`, dentro `sezioneGiro`: `#mappa-giro` e la riga che spiega i
tratteggi finiscono in `<div class="banco-mappa">`; la `.list` delle tappe in
`<div class="banco-lista">`; i due dentro `<div class="banco-corpo">`.
L'intestazione della scheda resta fuori, sopra.

- [ ] **Step 4: Scrivere le due colonne**

In `public/style.css`: `.banco-corpo { display: grid; grid-template-columns:
minmax(0, 1fr); }` e, da `@media (min-width: 1000px)`, due colonne con
`.banco-mappa { position: sticky; top: 52px; align-self: start; }` e la mappa
alta quanto la finestra meno quel che le sta sopra.

- [ ] **Step 5: Avvisare Leaflet**

La mappa del giro va avvisata quando il suo riquadro cambia: un
`ResizeObserver` su `.banco-mappa` che chiama `invalidateSize()`, oppure
l'aggancio già esistente se c'è. Verificare quale esiste prima di scriverne
uno nuovo.

- [ ] **Step 6: Guardarla passare**

Run: `TZ=UTC node --test "test/*.test.js"` — Expected: PASS

- [ ] **Step 7: Commit**

```bash
git add public/app.js public/style.css test/banco-due-colonne.test.js
git commit -m "Sull iPad la mappa del giro resta ferma mentre scegli"
```

---

### Task 5: Il file CarLock si lascia scegliere

**Files:**
- Modify: `public/app.js`
- Test: `test/telefono-e-tavoletta.test.js`

- [ ] **Step 1: Scrivere la prova che fallisce**

```js
test('il selettore del file CarLock non si fida di una sola scrittura del csv', () => {
  for (const m of app.matchAll(/accept="([^"]*csv[^"]*)"/g)) {
    assert.match(m[1], /text\/plain/, 'un csv arrivato per mail o da uno zip puo non essere text/csv');
  }
});
```

- [ ] **Step 2: Guardarla fallire**

Run: `TZ=UTC node --test test/telefono-e-tavoletta.test.js`
Expected: FAIL su `accept=".csv,text/csv"` (riga 4660) e sulle due di
`.csv,.xls,.xlsx,text/csv` (righe 5635 e 5685).

- [ ] **Step 3: Allargare la lista**

Nei tre punti, aggiungere `text/plain,application/csv` alla lista.

- [ ] **Step 4: Guardarla passare**

Run: `TZ=UTC node --test "test/*.test.js"` — Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add public/app.js test/telefono-e-tavoletta.test.js
git commit -m "Il csv di CarLock si lascia scegliere anche da iOS"
```

---

### Task 6: La sonda — quattro formati, la pagina vera

**Files:**
- Modify: `public/index.html`, `public/ospite.html` (alzare `?v=`)
- Modify: quel che la sonda trova rotto

**Interfaces:**
- Consumes: tutto quanto sopra.

- [ ] **Step 1: Accendere la pagina vera**

`preview_start` con `camper-local` (porta 3999, database `camper_prova`),
accesso di prova da `.claude/accesso-di-prova.txt`.

- [ ] **Step 2: Misurare, formato per formato**

Per ciascuno di 393×852, 852×393, 834×1194, 1194×834, su ogni pagina dell'app,
una sonda nel browser che riferisca:

- quale interfaccia è attiva (colonna laterale visibile / barra in basso
  visibile): deve essere una sola delle due, e quella giusta per il formato;
- il corpo minore fra tutti i campi: mai sotto 16 px dove il puntatore è grosso;
- l'altezza minima fra tutti i comandi premibili, e quali stanno sotto 38;
- `document.documentElement.scrollWidth > clientWidth` (scorrimento
  orizzontale): sempre falso.

Expected: nessuna violazione. Quelle che saltano fuori si riparano qui, ognuna
con la sua prova che prima fallisce.

- [ ] **Step 3: Guardare «rivedi il tracciato» sull'iPad**

A 1194×834, aprire un tracciato e guardare dove cadono i comandi. Se stanno
dove arriva il pollice, **non si tocca niente** e lo si scrive. Se no, si
sposta la barra e si aggiunge la prova.

- [ ] **Step 4: Guardare Camper Servizi ai quattro formati**

Non si modifica: si riferisce. Se qualcosa è rotto, è un compito nuovo, non
una riparazione di nascosto.

- [ ] **Step 5: Alzare `?v=` e commit**

```bash
git add public/
git commit -m "Le misure sui quattro formati, e quel che hanno trovato"
```

## Verifica finale

- [ ] `TZ=UTC node --test "test/*.test.js"` — tutte verdi, nessuna saltata.
- [ ] `node --check public/app.js`
- [ ] Le prove dei contrasti del 21 dicembre ancora verdi: i colori non sono
      stati toccati.
- [ ] La sonda del compito 6 rieseguita dopo l'ultima riparazione.
