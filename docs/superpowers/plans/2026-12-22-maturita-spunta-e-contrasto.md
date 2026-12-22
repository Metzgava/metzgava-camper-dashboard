# Quello che è maturo, quello che è scelto, e quello che si legge — piano

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** I totali dei viaggi contano solo le righe la cui data è passata, una spunta dice in positivo quale tappa o sosta è quella scelta e toglierla toglie i chilometri dai conti, soste e visite portano un costo col suo tipo di spesa, e ogni testo dell'app arriva a 4,5:1 sul fondo su cui sta.

**Architecture:** La maturità e la scelta diventano **frammenti SQL condivisi** in `src/lib/viaggi-maturi.js`, usati da ogni query che somma chilometri o spese: i riquadri ricevono dal database i numeri già maturi accanto a quelli interi, e il browser somma quello che gli arriva. La spunta è una colonna nuova sulle tappe e la colonna `alternativa` rovesciata nelle parole sulle soste. Il tipo di spesa è una colonna nuova sulle soste, letta da `syncSostaSpesa`. Il contrasto sono tre variabili nuove per il testo più una prova che misura le coppie.

**Tech Stack:** Node 22, Express, Postgres (`pg`), JavaScript senza moduli in `public/app.js`, prove con `node --test` e il lettore di sorgente `test/sorgente.js`.

**Spec:** `docs/superpowers/specs/2026-12-22-maturita-spunta-e-contrasto-design.md`

**Due delle sei richieste non hanno un compito, e non è una dimenticanza.** La tendina dei giorni fa già quello che è stato chiesto («nessun giorno» in cima, poi «giorno 1 · 8 maggio»): il disegno dice «Niente». La frase sulla ferrovia è contenuto del viaggio di Scozia ed è già stata scritta nel database di produzione il 22/12/2026, approvata dal proprietario.

## Global Constraints

- Le prove si lanciano con `TZ=UTC node --test "test/*.test.js"`. Non esiste `npm test`. Partenza: 648 prove verdi.
- `public/app.js` è uno script, non un modulo: niente `import`, tutto dentro la IIFE. Quello che va provato va dichiarato **al primo livello**, perché `test/sorgente.js` estrae solo quelle.
- Su sorgenti grandi si usa `assert.ok(re.test(src), 'messaggio')`, mai `assert.match(src, re)`: `assert.match` riversa mezzo megabyte nel fallimento.
- Niente apici inversi dentro i commenti SQL di `src/lib/db.js`: chiudono il template literal di JavaScript.
- Ogni modifica sotto `src/` vuole il riavvio del server. `public/index.html` è a `?v=128` e va alzata; `public/ospite.html` porta le stesse tre versioni e si alza insieme.
- `null` vuol dire «non lo so», `0` vuol dire «uno zero che conosco». Nessun valore inventato.
- Le colonne nuove si aggiungono in `src/lib/db.js` con `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`; una riscrittura una tantum si protegge con una chiave in `settings`, come `riserveDalMotivo()` (`src/lib/db.js:106`). **Qui non serve nessuna riscrittura**: le due colonne nuove hanno un valore preimpostato che è già quello giusto per i dati di oggi.
- Il database di produzione contiene 12 viaggi conclusi, 1 bozza, 29 tappe nella bozza (tutte senza data), 76 tappe fuori dalle bozze (tutte con data), 64 spese di gasolio per 1.595,93 € nei conclusi, e **una sola** spesa nella bozza: 101,62 €, datata 22/12/2026.

## Review Focus

- **Una tappa messa da parte dentro un viaggio concluso.** Le due regole si incrociano: «un viaggio concluso conta tutto» (maturità) e «una tappa non scelta non conta mai» (scelta). Chi usa l'app si aspetta che la seconda vinca: una tappa che hai tolto resta fuori anche a viaggio finito. Provato nel Task 4.
- **Il fuso orario fra database e browser.** `CURRENT_DATE` lo decide Postgres su Railway, `iso(new Date())` il telefono in Italia: a cavallo della mezzanotte sono due giorni diversi. I riquadri «Viaggi» e «Giorni» contano con la data del browser, «Km» e «Spesa» con quella del database, e la riga «cosa è rimasto fuori» deve nascere dalla differenza fra due numeri che arrivano tutt'e due dal database — mai da un confronto fatto nel browser, o direbbe un numero che il riquadro smentisce. Provato nel Task 1.
- **Il gasolio corretto a mano su una tappa che poi togli.** `edited=true` vuol dire che lì dentro c'è un importo speso davvero: toglierlo sarebbe cancellare soldi veri. Provato nel Task 4.
- **Una sosta con un tipo di spesa che poi sparisce dalle impostazioni.** Le categorie si possono aggiungere; la sosta resta con la sua. Chi usa l'app si aspetta che la spesa non cambi categoria da sola e che la tendina non si svuoti. Provato nel Task 5.
- **Una visita trasformata in camping e viceversa.** Cambiando tipo, il costo, la categoria e la data devono seguire senza sparire e senza portarsi dietro notti che non esistono. Provato nel Task 6.

---

## Struttura dei file

| File | Responsabilità | Task |
|---|---|---|
| `src/lib/viaggi-maturi.js` | I frammenti SQL condivisi: maturità delle tappe, maturità delle spese, tappe scelte | 1, 4 |
| `public/app.js` | I riquadri, le caselle, la scheda della sosta, lo stile della riga, il filmato | 1, 2, 3, 4, 5, 6 |
| `src/routes/trips.js` | `elencoViaggi`, il riepilogo, i numeri del viaggio, `syncSostaSpesa`, la categoria della spesa | 1, 4, 5 |
| `src/routes/pianifica.js` | Le somme della pianificazione, la rotta della spunta | 3, 4 |
| `src/lib/db.js` | Le colonne nuove | 3, 5 |
| `public/style.css` | La tavolozza del testo e i due casi speciali | 7 |
| `public/index.html`, `public/ospite.html` | La versione dei file statici | 7 |

---

### Task 1: I totali contano le righe mature, e dicono cosa hanno lasciato fuori

**Files:**
- Modify: `src/lib/viaggi-maturi.js`
- Modify: `src/routes/trips.js` (`elencoViaggi` alla riga 522; la query dei km del riepilogo alla riga 2085)
- Modify: `public/app.js` (i riquadri di «I tuoi viaggi», intorno alla riga 2960)
- Test: `test/totali-maturi.test.js` (nuovo), `test/pianificati-maturano.test.js`

**Interfaces:**
- Consumes: niente.
- Produces: `SOLO_TAPPE_MATURE` e `SOLO_SPESE_MATURE`, stringhe SQL esportate da `src/lib/viaggi-maturi.js`, da mettere in AND in una query che legge rispettivamente `legs` e `expenses`. Ogni viaggio di `elencoViaggi` porta `km_maturi`, `total_maturo`, `strada_matura`, accanto a `km`, `total`, `strada`, che restano e non cambiano significato.

**Nota sul perché non c'è una gemella in JavaScript.** La regola di oggi vive in due forme perché il browser filtra **viaggi**, e i viaggi ce li ha. Qui si filtrano **righe**, e il browser non le ha: l'elenco porta quattro numeri per viaggio, non le tappe. Quindi la regola sta solo in SQL, e `pianificatoMaturo` resta dov'è, intatto, perché serve ancora al conteggio dei viaggi e ai giorni.

- [ ] **Step 1: Scrivi le prove che falliscono** in `test/totali-maturi.test.js`, con in testa il commento che dice chi l'ha chiesto («il proprietario, 22/12/2026: i chilometri di un viaggio in pianificazione non si sommano al totale finché la data non è matura»):

```js
const app = sorgente('public/app.js');
const { totaliDeiRiquadri } = esegui(app, ['totaliDeiRiquadri'], {
  pianificatoMaturo: (stato, da, oggi) => stato !== 'bozza' ? true : !!da && da <= oggi,
  giorniViaggio: () => 1,
  iso: d => String(d).slice(0, 10),
});

test('i chilometri di un pianificato senza date non entrano nel totale', () => {
  const r = totaliDeiRiquadri([
    { status: 'bozza', start_date: null, km: 4329, km_maturi: 0, total: 101.62, total_maturo: 101.62, strada: 0, strada_matura: 0 },
    { status: 'closed', start_date: '2026-10-01', km: 1200, km_maturi: 1200, total: 800, total_maturo: 800, strada: 300, strada_matura: 300 },
  ], '2026-12-22');
  assert.equal(r.km, 1200);
  assert.equal(r.km_fuori, 4329);
  assert.equal(r.km_senza_data, 4329, 'senza data di partenza non è «un giorno futuro», è «un giorno che non si sa»');
});

test('una spesa già uscita conta anche se il viaggio deve partire', () => {
  // L'acconto DFDS di 101,62 EUR: nasconderlo sbaglierebbe dalla parte che rassicura.
  const r = totaliDeiRiquadri([
    { status: 'bozza', start_date: '2027-05-08', km: 4329, km_maturi: 0, total: 101.62, total_maturo: 101.62, strada: 0, strada_matura: 0 },
  ], '2026-12-22');
  assert.equal(r.spesa, 101.62);
  assert.equal(r.spesa_fuori, 0);
  assert.equal(r.km_senza_data, 0, 'questo viaggio una data di partenza ce l’ha');
});

test('l’euro al chilometro usa due numeri della stessa misura', () => {
  const r = totaliDeiRiquadri([
    { status: 'open', start_date: '2026-12-01', km: 1000, km_maturi: 400, total: 500, total_maturo: 200, strada: 250, strada_matura: 100 },
  ], '2026-12-22');
  assert.equal(r.km, 400);
  assert.equal(r.al_km, 0.25, 'strada_matura / km_maturi, non strada / km');
});

test('senza chilometri maturi l’euro al chilometro non si inventa', () => {
  const r = totaliDeiRiquadri([
    { status: 'bozza', start_date: null, km: 4329, km_maturi: 0, total: 101.62, total_maturo: 101.62, strada: 0, strada_matura: 0 },
  ], '2026-12-22');
  assert.equal(r.al_km, null);
});

test('quello che è rimasto fuori nasce da due numeri del database, non da un confronto nel browser', () => {
  // Il database sta su Railway e il telefono in Italia: a cavallo della
  // mezzanotte «oggi» non è lo stesso giorno. Se la riga confrontasse le date
  // da sé, direbbe un numero che il riquadro smentisce.
  const i = app.indexOf('const totaliDeiRiquadri');
  const j = app.indexOf('\n};', i);
  const corpo = app.slice(i, j);
  assert.ok(/km_maturi/.test(corpo) && /total_maturo/.test(corpo));
  assert.ok(!/rigaMatura|CURRENT_DATE|new Date\(\)/.test(corpo),
    'i numeri maturi arrivano dal database, qui si sommano e basta');
});

test('elencoViaggi chiede al database anche i numeri maturi', () => {
  const src = sorgente('src/routes/trips.js');
  const i = src.indexOf('export async function elencoViaggi');
  const j = src.indexOf('FROM trips t JOIN users u', i);
  const q = src.slice(i, j);
  for (const campo of ['km_maturi', 'total_maturo', 'strada_matura']) {
    assert.ok(q.includes(campo), 'manca ' + campo);
  }
  assert.ok(q.includes('SOLO_TAPPE_MATURE') && q.includes('SOLO_SPESE_MATURE'),
    'i numeri maturi non passano dai frammenti condivisi');
});

test('il riepilogo passa dal frammento nuovo', () => {
  const src = sorgente('src/routes/trips.js');
  const i = src.indexOf("router.get('/summary'");
  const j = src.indexOf('res.json({ from, to, group, totals', i);
  assert.ok(src.slice(i, j).includes('SOLO_TAPPE_MATURE'), 'i km del riepilogo non maturano più per riga');
});

test('i frammenti SQL parlano dei campi giusti e del confronto giusto', () => {
  for (const [nome, sql, tabella] of [['tappe', SOLO_TAPPE_MATURE, 'legs'], ['spese', SOLO_SPESE_MATURE, 'expenses']]) {
    assert.ok(/CURRENT_DATE/.test(sql), nome + ': manca il confronto con oggi');
    assert.ok(new RegExp(tabella + '\\.date').test(sql), nome + ': non guarda la data della riga');
    assert.ok(/'closed'/.test(sql), nome + ': manca l’uscita di sicurezza dei viaggi conclusi');
  }
  assert.ok(/date IS NULL/.test(SOLO_TAPPE_MATURE), 'una tappa senza data deve restare fuori');
});
```

- [ ] **Step 2: Lanciale e guardale fallire**

Run: `TZ=UTC node --test test/totali-maturi.test.js`
Expected: FAIL — `manca la dichiarazione di totaliDeiRiquadri`, e `SOLO_TAPPE_MATURE` non è esportato.

- [ ] **Step 3: Scrivi i due frammenti in `src/lib/viaggi-maturi.js`**

`SOLO_TAPPE_MATURE` è vera quando `legs.date` non è nulla e non è nel futuro, **oppure** il viaggio della tappa è `closed` (sottoquery `EXISTS` su `trips`, nello stile del frammento di oggi). `SOLO_SPESE_MATURE` è la stessa cosa su `expenses.date`, senza il caso «data nulla» perché quella colonna è `NOT NULL`.

`SOLO_VIAGGI_MATURI` si toglie: dopo gli Step 5 e 6 non lo usa più nessuno. Il commento in testa al file va riscritto, perché quello di oggi spiega la regola vecchia: tiene le due ragioni che restano vere (una tappa senza data non si sa quando diventa vera; un pianificato non diventa aperto da solo) e aggiunge perché un viaggio concluso conta tutto — è finito, e protegge i 1.595,93 € di gasolio dei dodici viaggi fatti da qualunque data mancante.

- [ ] **Step 4: Scrivi `totaliDeiRiquadri(viaggi, oggi)`** in `public/app.js`, dichiarazione di primo livello accanto a `giorniViaggio`, che torna
`{ viaggi, giorni, km, km_fuori, km_senza_data, spesa, spesa_fuori, al_km }`.
`viaggi` e `giorni` restano sulla regola del viaggio (`pianificatoMaturo` e `giorniViaggio`, come oggi); `km` somma `km_maturi`, `spesa` somma `total_maturo`, `al_km` è `strada_matura / km_maturi` quando il denominatore non è zero e altrimenti `null`; `km_fuori` e `spesa_fuori` sono la differenza fra intero e maturo; `km_senza_data` sono i chilometri interi dei viaggi senza `start_date`.

- [ ] **Step 5: Usala nei riquadri** al posto dei `reduce` di oggi, e aggiungi sotto la fila dei riquadri la riga che dice cosa è rimasto fuori — **solo quando qualcosa è rimasto fuori**. Contiene i numeri e il motivo, e tiene distinti i chilometri senza data da quelli di giorni che devono ancora arrivare. Lo stile è quello delle altre spiegazioni della pagina (`div.small.muted`).

- [ ] **Step 6: Allunga `elencoViaggi`** con le tre sottoquery nuove, ognuna gemella di quella intera che le sta accanto più il frammento condiviso in AND.

- [ ] **Step 7: Sostituisci `SOLO_VIAGGI_MATURI` con `SOLO_TAPPE_MATURE`** nella query dei km del riepilogo, e togli il `coalesce(date, created_at::date)` dal raggruppamento e dal `BETWEEN`: una tappa senza data adesso non conta, e raggrupparla per il giorno in cui è stata creata direbbe una cosa che non è più vera.

- [ ] **Step 8: Rimetti in piedi `test/pianificati-maturano.test.js`.** Le prove che nominano `SOLO_VIAGGI_MATURI` si tolgono: il frammento non esiste più, e il suo posto lo prende la prova dei frammenti nuovi. L'ultima prova del file, quella che oggi pretende che la spesa **non** maturi («La spesa no: una caparra pagata è uscita davvero»), va girata: i riquadri devono passare da `totaliDeiRiquadri`, e il commento deve dire perché la caparra continua a contare lo stesso — è datata al giorno in cui è uscita, non a quello della traversata.

- [ ] **Step 9: Lancia tutte le prove**

Run: `TZ=UTC node --test "test/*.test.js"`
Expected: PASS, nessun fallimento.

- [ ] **Step 10: Guarda la pagina vera.** Riavvia il server locale (`camper-local`, porta 3999, database `camper_prova`), apri `#/viaggi` e leggi i quattro riquadri e la riga sotto. Il database di prova ha due bozze con tappe senza data: la riga deve comparire e dire i loro chilometri.

- [ ] **Step 11: Commit**

```bash
git add src/lib/viaggi-maturi.js src/routes/trips.js public/app.js test/totali-maturi.test.js test/pianificati-maturano.test.js
git commit -m "I totali contano le righe mature, e dicono cosa hanno lasciato fuori"
```

---

### Task 2: Sulle soste la spunta si gira in positivo

**Files:**
- Modify: `public/app.js` (`sostaForm`, la casella alla riga 5087 e il `corpo` alla riga 5147)
- Test: `test/questa-e-scelta.test.js` (nuovo)

**Interfaces:**
- Consumes: niente.
- Produces: `alternativaDallaScelta(spunta)` in `public/app.js`. La colonna `stops.alternativa` e tutto quello che ci sta sopra — la fisarmonica, il filmato, le soste del filmato — **non cambiano**.

- [ ] **Step 1: Scrivi le prove che falliscono** in `test/questa-e-scelta.test.js`:

```js
test('la scheda della sosta chiede chi è quella scelta, non chi è la riserva', () => {
  const i = app.indexOf('function sostaForm');
  const j = app.indexOf('\nfunction ', i + 10);
  const scheda = app.slice(i, j);
  assert.ok(/Questa è quella scelta/.test(scheda), 'manca la casella in positivo');
  assert.ok(!/Riserva: un/.test(scheda), 'la casella rovesciata è ancora lì');
});

test('una sosta nuova nasce scelta, e togliendo la spunta diventa una riserva', () => {
  const { alternativaDallaScelta } = esegui(app, ['alternativaDallaScelta']);
  assert.equal(alternativaDallaScelta(true), false);
  assert.equal(alternativaDallaScelta('on'), false, 'FormData manda «on», non true');
  assert.equal(alternativaDallaScelta(undefined), true, 'una spunta tolta non compare affatto in FormData');
});
```

- [ ] **Step 2: Lanciale e guardale fallire**

Run: `TZ=UTC node --test test/questa-e-scelta.test.js`
Expected: FAIL — la scheda contiene ancora «Riserva: un'alternativa vicina».

- [ ] **Step 3: Gira la casella.** `name="scelta"`, spuntata quando `!s?.alternativa` — e quindi spuntata su una sosta nuova, dove `s` è `null` — con il testo «✅ Questa è quella scelta». La spiegazione sotto dice cosa succede togliendola: la sosta diventa una riserva, va dietro alla fisarmonica e il filmato non ci si ferma.

- [ ] **Step 4: Scrivi `alternativaDallaScelta(spunta)`** al primo livello e usala nel `corpo` al posto di `alternativa: !!fd.alternativa`. Il commento che c'è già — una spunta tolta non compare in FormData, e il PUT fonde `{...cur, ...body}` — resta: è esattamente il motivo per cui questa funzione esiste.

- [ ] **Step 5: Lancia tutte le prove**

Run: `TZ=UTC node --test "test/*.test.js"`
Expected: PASS. In particolare `test/soste-a-fisarmonica.test.js` resta verde: il comportamento non cambia, cambia come lo si dice.

- [ ] **Step 6: Commit**

```bash
git add public/app.js test/questa-e-scelta.test.js
git commit -m "Sulle soste la spunta dice chi e' quella scelta"
```

---

### Task 3: `legs.scelta` — la colonna, la rotta, la casella

**Files:**
- Modify: `src/lib/db.js` (accanto alle altre `ALTER TABLE ... legs`)
- Modify: `src/routes/pianifica.js` (accanto alla rotta `/conferma`, riga 247)
- Modify: `public/app.js` (la riga della tappa in Pianificati, riga 1927; i ganci, riga 2445)
- Test: `test/questa-e-scelta.test.js`

**Interfaces:**
- Consumes: niente.
- Produces: la colonna `legs.scelta BOOLEAN NOT NULL DEFAULT true`; la rotta `PUT /legs/:id/scelta` con corpo `{ scelta: boolean }`, che risponde `{ id, scelta }` e 404 se la tappa non c'è.

- [ ] **Step 1: Scrivi le prove che falliscono**, in coda a `test/questa-e-scelta.test.js`:

```js
test('la colonna nasce già a sì, così le tappe di oggi sono quelle scelte', () => {
  const db = sorgente('src/lib/db.js');
  assert.ok(/ALTER TABLE legs ADD COLUMN IF NOT EXISTS scelta BOOLEAN NOT NULL DEFAULT true/.test(db),
    'senza DEFAULT true tutte e 92 le tappe di oggi direbbero «non è questa»');
});

test('la rotta della spunta c’è, e rifà il gasolio di quella tappa', () => {
  const src = sorgente('src/routes/pianifica.js');
  const i = src.indexOf("/legs/:id/scelta");
  assert.ok(i > 0, 'manca la rotta');
  const pezzo = src.slice(i, i + 700);
  assert.ok(/404/.test(pezzo), 'una tappa che non c’è deve dare 404');
  assert.ok(/syncFuelExpense|rifaiSpeseTappa/.test(pezzo),
    'togliendo la spunta il gasolio automatico deve rifarsi');
});

test('in Pianificati ogni tappa ha la sua casella', () => {
  const i = app.indexOf('const sezioneGiro =');
  const j = app.indexOf('const percorsi =', i);
  assert.ok(/data-scelta="legs:/.test(app.slice(i, j)), 'la casella non c’è nella riga della tappa');
});
```

- [ ] **Step 2: Lanciale e guardale fallire**

Run: `TZ=UTC node --test test/questa-e-scelta.test.js`
Expected: FAIL sulle tre nuove.

- [ ] **Step 3: Aggiungi la colonna** in `src/lib/db.js`, con due righe di commento che dicono perché `DEFAULT true` (una tappa in itinerario è quella scelta finché non dici il contrario, e così la casella nasce spuntata come sulle soste, senza riscrivere niente) e perché le tappe non riusano `da_confermare` (quello dice «questa ancora non la so», ed è acceso su tutte e 28 le tappe della Scozia: quando è su tutto, non dice più niente).

- [ ] **Step 4: Scrivi la rotta** `PUT /legs/:id/scelta` in `src/routes/pianifica.js`, nello stile di `/conferma`: aggiorna, risponde `{ id, scelta }`, 404 se non trova. Dopo l'aggiornamento rifà il gasolio e i pedaggi di quella tappa, perché i suoi chilometri hanno appena smesso — o ricominciato — a contare.

- [ ] **Step 5: Metti la casella nella riga della tappa** in Pianificati, accanto al 📅 e al 📌, con `data-scelta="legs:<id>"`, e il gancio in `ganciPianifica` nello stesso stile di `[data-conferma]`. Il titolo dice cosa fa: spuntata «È la tappa scelta», vuota «Messa da parte: i suoi chilometri non contano».

- [ ] **Step 6: Lancia le prove e riavvia il server**

Run: `TZ=UTC node --test "test/*.test.js"`
Expected: PASS. Poi riavvia il server locale: la migrazione deve girare senza errori e il registro non deve lamentarsi.

- [ ] **Step 7: Commit**

```bash
git add src/lib/db.js src/routes/pianifica.js public/app.js test/questa-e-scelta.test.js
git commit -m "Anche una tappa dice se e' quella scelta"
```

---

### Task 4: I chilometri non scelti escono da tutti i conti

**Files:**
- Modify: `src/lib/viaggi-maturi.js`
- Modify: `src/routes/trips.js` (`elencoViaggi`; `tripTotals`, riga 317; `syncFuelExpense`; `syncTollExpense`)
- Modify: `src/routes/pianifica.js` (righe 77, 129-130, 155)
- Modify: `public/app.js` (`stileTratta`, riga 5928; `tratteDelFilmato`)
- Test: `test/km-non-scelti.test.js` (nuovo)

**Interfaces:**
- Consumes: `legs.scelta` dal Task 3; `SOLO_TAPPE_MATURE` dal Task 1.
- Produces: `SOLO_TAPPE_SCELTE`, stringa SQL esportata da `src/lib/viaggi-maturi.js`.

- [ ] **Step 1: Scrivi le prove che falliscono** in `test/km-non-scelti.test.js`:

```js
test('ogni somma di chilometri passa dal frammento delle tappe scelte', () => {
  // Due pagine che sommano in due modi danno due numeri, e uno dei due è falso.
  for (const f of ['src/routes/trips.js', 'src/routes/pianifica.js']) {
    const src = sorgente(f);
    assert.ok(/sum\(distance_km\)|distance_km, mezzo FROM legs/.test(src), f + ': non trovo più le somme');
    assert.ok(src.includes('SOLO_TAPPE_SCELTE'), f + ': le somme non passano dal frammento');
  }
});

test('una tappa messa da parte resta fuori anche a viaggio concluso', () => {
  // Le due regole si incrociano: la scelta vince sulla maturità.
  assert.ok(!/closed/.test(SOLO_TAPPE_SCELTE),
    'il frammento della scelta non ha uscite di sicurezza: una tappa tolta è tolta');
  assert.ok(/legs\.scelta/.test(SOLO_TAPPE_SCELTE));
});

test('il gasolio corretto a mano non si butta quando togli la spunta', () => {
  const src = sorgente('src/routes/trips.js');
  const i = src.indexOf('async function syncFuelExpense');
  const j = src.indexOf('\n}', src.indexOf('DELETE FROM expenses', i));
  const pezzo = src.slice(i, j);
  assert.ok(/scelta/.test(pezzo), 'una tappa non scelta deve perdere il gasolio automatico');
  assert.ok(/NOT\s+e?\.?edited|edited\s*=\s*false/.test(pezzo),
    'dentro una spesa corretta a mano c’è un importo speso davvero');
});

test('una tappa non scelta si disegna come una strada ancora da scegliere', () => {
  const { stileTratta } = esegui(app, ['stileTratta'],
    { inCamper: () => true, aMuscoli: () => false, stradaDedotta: () => false,
      COLORE_CAMPER: '#0f766e', COLORE_MEZZO: {}, COLORE_ALTRI_MEZZI: '#64748b',
      TRATTO_A_MUSCOLI: '2 6', TRATTO_RICOSTRUITO: '1 6', mezzoDi: () => 'camper' });
  const messa = stileTratta({ mezzo: 'camper', scelta: false });
  assert.equal(messa.dashArray, '8 7', 'lo stesso tratto delle strade fuori mappa: vuol dire la stessa cosa');
  assert.equal(messa.color, '#64748b');
  assert.notEqual(stileTratta({ mezzo: 'camper', scelta: true }).color, '#64748b');
});
```

- [ ] **Step 2: Lanciale e guardale fallire**

Run: `TZ=UTC node --test test/km-non-scelti.test.js`
Expected: FAIL — `SOLO_TAPPE_SCELTE` non esiste.

- [ ] **Step 3: Scrivi `SOLO_TAPPE_SCELTE`** in `src/lib/viaggi-maturi.js`, con il commento che spiega la differenza fra i due tipi di frammento: la maturità è una domanda sul tempo, e dentro al viaggio non si applica — l'itinerario è l'itinerario, e dire quanto sarà lungo è il mestiere di quella pagina; la scelta è una domanda su cosa fa parte del viaggio, e si applica dappertutto.

- [ ] **Step 4: Mettilo in tutte le somme.** In `src/routes/trips.js`: le sottoquery `km`, `km_altri` e `km_maturi` di `elencoViaggi`, e la lettura delle tappe di `tripTotals`. In `src/routes/pianifica.js`: `budgetDi` (riga 77), l'elenco dei pianificati (righe 129-130) e `numeri` (riga 155). Nel browser: la somma della mappa del viaggio.

- [ ] **Step 5: Il gasolio e i pedaggi.** In `syncFuelExpense` e `syncTollExpense`, una tappa con `scelta = false` perde la sua spesa automatica, con la stessa clausola di salvaguardia che c'è già: `AND auto=true AND NOT edited`.

- [ ] **Step 6: La mappa e il filmato.** `stileTratta` torna lo stile delle strade fuori mappa — grigio `#64748b`, spessore 3, opacità .75, `dashArray: '8 7'` — per una tappa con `scelta === false`. Non è un settimo significato del tratteggio: è lo stesso significato, una strada che si sta ancora confrontando. `tratteDelFilmato` la salta, come `soste.filter(x => !x.alternativa)` fa per le soste.

- [ ] **Step 7: Lancia tutte le prove**

Run: `TZ=UTC node --test "test/*.test.js"`
Expected: PASS.

- [ ] **Step 8: Provalo sulla pagina vera.** Sul database di prova, togli la spunta a una tappa con dei chilometri: nella pagina del viaggio i km devono calare esattamente dei suoi, sulla mappa la riga diventa grigia tratteggiata, e la sua spesa di gasolio automatica deve sparire. Rimettila e controlla che torni tutto. Scrivi i due numeri (prima e dopo) nel resoconto.

- [ ] **Step 9: Commit**

```bash
git add src/lib/viaggi-maturi.js src/routes/trips.js src/routes/pianifica.js public/app.js test/km-non-scelti.test.js
git commit -m "Una tappa messa da parte esce dai conti, dalla mappa e dal filmato"
```

---

### Task 5: Il tipo di spesa su una sosta

**Files:**
- Modify: `src/lib/db.js`
- Modify: `src/routes/trips.js` (`CATEGORIA_SOSTA` e `syncSostaSpesa`, riga 819; i campi salvati, riga 784; le due query di `stops`, righe 793 e 809)
- Modify: `public/app.js` (`sostaForm`, il riquadro del costo; `secondoIlTipo`)
- Test: `test/tipo-di-spesa-sulle-soste.test.js` (nuovo)

**Interfaces:**
- Consumes: niente.
- Produces: la colonna `stops.categoria_spesa TEXT` (nulla = decide il programma); `categoriaDellaSosta(sosta, categorieConosciute)` in `src/routes/trips.js`, che torna la categoria da scrivere nella spesa.

- [ ] **Step 1: Scrivi le prove che falliscono** in `test/tipo-di-spesa-sulle-soste.test.js`:

```js
const { categoriaDellaSosta } = esegui(sorgente('src/routes/trips.js'),
  ['CATEGORIA_SOSTA', 'categoriaDellaSosta'], {});
const note = ['gasolio', 'traghetto', 'area_sosta', 'campeggio', 'visite', 'altro'];

test('senza scelta decide il programma, come prima', () => {
  assert.equal(categoriaDellaSosta({ kind: 'camping' }, note), 'campeggio');
  assert.equal(categoriaDellaSosta({ kind: 'appartamento' }, note), 'altro');
  assert.equal(categoriaDellaSosta({ kind: 'area_sosta' }, note), 'area_sosta');
  assert.equal(categoriaDellaSosta({ kind: 'da_vedere' }, note), 'visite');
});

test('la scelta vince, gasolio compreso', () => {
  assert.equal(categoriaDellaSosta({ kind: 'area_sosta', categoria_spesa: 'gasolio' }, note), 'gasolio');
});

test('una categoria sconosciuta non si scrive: si torna a quella del programma', () => {
  // Scriverla la farebbe sparire dai riepiloghi senza dirlo.
  assert.equal(categoriaDellaSosta({ kind: 'camping', categoria_spesa: 'inventata' }, note), 'campeggio');
  assert.equal(categoriaDellaSosta({ kind: 'camping', categoria_spesa: '' }, note), 'campeggio');
  assert.equal(categoriaDellaSosta({ kind: 'camping', categoria_spesa: null }, note), 'campeggio');
});

test('una categoria tolta dalle impostazioni non cambia la spesa da sola', () => {
  // La sosta resta con la sua: cambiarla sarebbe riscrivere la storia. Qui
  // «visite» non è fra quelle conosciute, e la spesa resta dov’era.
  assert.equal(categoriaDellaSosta({ kind: 'camping', categoria_spesa: 'visite' },
    ['gasolio', 'area_sosta', 'campeggio', 'altro']), 'visite');
});

test('la scheda della sosta chiede il tipo di spesa', () => {
  const i = app.indexOf('id="riga-costo"');
  const j = app.indexOf('Numero park4night', i);
  assert.ok(/name="categoria_spesa"/.test(app.slice(i, j)), 'manca la tendina del tipo di spesa');
});
```

Attenzione: la quarta prova e la terza dicono due cose diverse e tutt'e due vere. Una categoria **mai esistita** non si scrive; una categoria **già scritta su quella sosta** resta, anche se dalle impostazioni è sparita. La differenza la fa il momento: si valida quello che arriva dal modulo, non quello che è già nel database.

- [ ] **Step 2: Lanciale e guardale fallire**

Run: `TZ=UTC node --test test/tipo-di-spesa-sulle-soste.test.js`
Expected: FAIL — `manca la dichiarazione di categoriaDellaSosta`.

- [ ] **Step 3: Aggiungi la colonna** `stops.categoria_spesa TEXT` in `src/lib/db.js`, con la riga di commento che dice che vuota vuol dire «decide il programma».

- [ ] **Step 4: Scrivi `categoriaDellaSosta(sosta, categorieConosciute)`** al primo livello in `src/routes/trips.js`, accanto a `CATEGORIA_SOSTA`, che guadagna la voce `da_vedere: 'visite'`. Usala in `syncSostaSpesa` al posto della riga che decide la categoria oggi; passa `categoria_spesa` fra i campi salvati e nelle due query di `stops`, validandolo contro le categorie conosciute **quando arriva dal modulo**.

- [ ] **Step 5: Metti la tendina nella scheda**, dentro `#riga-costo`, accanto a importo e valuta: `name="categoria_spesa"`, le voci di `settings.categories` con `catLabel`, **senza** «➕ Nuova tipologia…» — quella sta dove si scrivono le spese, ed è lì che uno si accorge di averne bisogno. La prima voce è quella vuota e dice dove finirebbe da sé, col nome vero («da sé: ⛺ Campeggi»), e si aggiorna dentro `secondoIlTipo` quando si cambia il tipo di sosta.

- [ ] **Step 6: Lancia tutte le prove**

Run: `TZ=UTC node --test "test/*.test.js"`
Expected: PASS.

- [ ] **Step 7: Provalo sulla pagina vera.** Metti 12 € a una sosta scegliendo «🏛️ Visite» e controlla che fra le spese del viaggio compaia sotto Visite; poi riporta la tendina a vuoto e controlla che torni sotto il tipo di prima.

- [ ] **Step 8: Commit**

```bash
git add src/lib/db.js src/routes/trips.js public/app.js test/tipo-di-spesa-sulle-soste.test.js
git commit -m "Il costo di una sosta sa in che tipo di spesa va"
```

---

### Task 6: Le visite prendono il costo e il loro giorno

**Files:**
- Modify: `public/app.js` (`campiSosta`, riga 4878; `secondoIlTipo` e l'`onsubmit` di `sostaForm`; la riga di spiegazione `#riga-da-vedere`)
- Test: `test/visite-col-costo.test.js` (nuovo)

**Interfaces:**
- Consumes: `categoriaDellaSosta` dal Task 5, che per `da_vedere` dà già `visite`.
- Produces: `campiSosta(kind)` torna `{ notti, orari, costo, data }`; `campiDaAzzerare(kind)` torna i nomi dei campi da svuotare salvando.

- [ ] **Step 1: Scrivi le prove che falliscono** in `test/visite-col-costo.test.js`:

```js
const { campiSosta } = esegui(app, ['campiSosta'], {});

test('una visita ha il costo e il giorno, non le notti né gli orari', () => {
  assert.deepEqual(campiSosta('da_vedere'), { notti: false, orari: false, costo: true, data: true });
});

test('una sosta dove si dorme ha tutto', () => {
  assert.deepEqual(campiSosta('camping'), { notti: true, orari: true, costo: true, data: true });
});

test('salvando, una visita non perde la sua data', () => {
  // Senza, una visita del 2027 nasceva con una spesa datata oggi, matura
  // subito: il rovescio esatto della regola dei totali. E «Fissa la partenza»
  // le scrive la data, che la prima apertura della scheda cancellava.
  const { campiDaAzzerare } = esegui(app, ['campiSosta', 'campiDaAzzerare'], {});
  assert.deepEqual(campiDaAzzerare('da_vedere').sort(),
    ['arrival_time', 'departure_time', 'to_date'].sort());
  assert.deepEqual(campiDaAzzerare('camping'), []);
});

test('la scheda non promette più che una visita non costa', () => {
  const i = app.indexOf('id="riga-da-vedere"');
  const j = app.indexOf('</div>', i);
  assert.ok(!/niente costo/.test(app.slice(i, j)), 'la spiegazione è diventata una bugia');
});
```

- [ ] **Step 2: Lanciale e guardale fallire**

Run: `TZ=UTC node --test test/visite-col-costo.test.js`
Expected: FAIL — `campiSosta('da_vedere')` non ha né `costo` né `data`.

- [ ] **Step 3: Allarga `campiSosta`** con `costo: true` e `data: true` per `da_vedere`, e scrivi `campiDaAzzerare(kind)` al primo livello: i nomi dei campi che, salvando, vanno svuotati perché la scheda non li mostra. Per una visita sono gli orari e la data di partenza — **non** la data di arrivo.

- [ ] **Step 4: Usa le due funzioni** in `secondoIlTipo` (la riga delle date mostra il solo arrivo quando `data` è vero e `orari` è falso) e nell'`onsubmit`, al posto degli `if (!campi.orari)` e `if (!campi.costo)` di oggi.

- [ ] **Step 5: Riscrivi la spiegazione di «da vedere»**: niente notti e niente orari, il costo sì, il collegamento apre il sito e il tasto 🗺️ le indicazioni.

- [ ] **Step 6: Lancia tutte le prove**

Run: `TZ=UTC node --test "test/*.test.js"`
Expected: PASS.

- [ ] **Step 7: Provalo sulla pagina vera.** Crea una visita con una data futura e un costo, e controlla che la spesa nasca con quella data e non con oggi. Poi cambiala in «⛺ Camping» e indietro: costo e data non devono sparire, e non devono comparire notti inventate.

- [ ] **Step 8: Commit**

```bash
git add public/app.js test/visite-col-costo.test.js
git commit -m "Una visita costa, e sa di che giorno e'"
```

---

### Task 7: Lettere e sfondi che si leggono

**Files:**
- Modify: `public/style.css`
- Modify: `public/index.html`, `public/ospite.html`
- Test: `test/contrasto.test.js` (nuovo)

**Interfaces:**
- Consumes: niente.
- Produces: le variabili `--warn-testo`, `--ok-testo`, `--danger-testo` nei due temi.

- [ ] **Step 1: Scrivi la prova che fallisce** in `test/contrasto.test.js`. Dentro ci sta il calcolo del contrasto (luminanza relativa delle WCAG, poi `(L1+0,05)/(L2+0,05)`), la tavolozza letta da `public/style.css` e la tabella delle coppie. Fallisce su ogni coppia sotto 4,5 e dice quale, col suo valore.

Le coppie minime, nei due temi: il testo su pagina, scheda, grigio e tinta; il grigio (`--muted`) sugli stessi quattro; l'accento sugli stessi quattro; i tre colori nuovi del testo sugli stessi quattro; il bianco sul rosso del pericolo; `.badge.bozza` (testo `--warn-testo` sul fondo `color-mix(--warn 18%)` sopra la scheda); `.badge.ok` e `.badge.warn` coi loro valori scritti a mano; il filtro spento nella sua coppia nuova. **Una coppia che oggi passa ci entra lo stesso, col suo valore**: serve proprio a non perderla — il bianco sul rosso sta a 4,83 e `.chip.active` a 4,67, e sono quelle che cadono per prime alla prossima tinta.

I valori attesi dopo la correzione:

| | chiaro | scuro |
|---|---|---|
| `--muted` | `#556070` → 5,43 | `#a0abba` → 5,15 |
| `--warn-testo` | `#a2500a` → 4,85 (su `.badge.bozza` 4,70) | `#fbbf24` → 7,18 |
| `--ok-testo` | `#15723a` → 5,11 | `#4ade80` → 6,88 |
| `--danger-testo` | `#b01818` → 5,99 | `#fca5a5` → 6,31 |
| filtro spento | `#556070` su `#eef1f4` → 5,62 | `#a0abba` su `#1f262e` → 6,57 |

- [ ] **Step 2: Lanciala e guardala fallire**

Run: `TZ=UTC node --test test/contrasto.test.js`
Expected: FAIL su almeno queste: `.badge.bozza` 2,63; il filtro spento 2,83; `--muted` sul grigio 4,39 e sulla tinta 4,24; il rosso del pericolo sulla tinta 4,12 nel chiaro e fra 2,48 e 3,89 nello scuro.

- [ ] **Step 3: Scrivi le tre variabili nuove** in `:root` e nel blocco `prefers-color-scheme: dark`, coi valori della tabella, e porta a `--muted` i due valori nuovi. I colori vivi `--warn`, `--ok` e `--danger` **restano come sono**: servono ai riempimenti, alle barre e ai bordi.

- [ ] **Step 4: Passa alle varianti testo le dichiarazioni `color:`** che oggi usano i colori vivi: `.btn.danger` (riga 90), le stelle (righe 165 e 412) e `.badge.bozza` (riga 418). Dove quei colori stanno in `background`, `border-color` o `fill` non si tocca niente — il bianco su `--danger` pieno sta a 4,83 e va bene.

- [ ] **Step 5: Rifai `.chip.spenta`** senza opacità: fondo `--surface-2`, testo `--muted`, più un segno che dica che è spenta anche a chi non distingue i colori. L'opacità sbiadisce insieme testo e fondo e nessuno dei due resta leggibile: è il motivo per cui stava a 2,83.

- [ ] **Step 6: Aggiungi alla prova il controllo che nessun testo usi più i colori vivi**

```js
test('nessun testo usa più i colori vivi', () => {
  const css = sorgente('public/style.css');
  const colpevoli = [...css.matchAll(/(^|[^-\w])color:\s*var\(--(warn|ok|danger)\)/g)];
  assert.deepEqual(colpevoli.map(m => m[0].trim()), [],
    'i colori vivi servono ai riempimenti, non alle lettere');
});
```

- [ ] **Step 7: Lancia tutte le prove**

Run: `TZ=UTC node --test "test/*.test.js"`
Expected: PASS.

- [ ] **Step 8: Alza la versione dei file statici** in `public/index.html` (128 → 129) e in `public/ospite.html` (tutte e tre), poi guarda la pagina vera nei due temi — `resize_window` con `colorScheme: 'light'` e poi `'dark'` — su `#/viaggi` e `#/pianificati`, controllando l'etichetta «bozza», un filtro spento e le stelle.

- [ ] **Step 9: Commit**

```bash
git add public/style.css public/index.html public/ospite.html test/contrasto.test.js
git commit -m "Lettere e sfondi che si leggono, con il numero che lo dimostra"
```

---

## Alla fine

- [ ] `TZ=UTC node --test "test/*.test.js"` — tutte verdi, nessuna saltata.
- [ ] `node --check` su `public/app.js`, `src/lib/db.js`, `src/lib/viaggi-maturi.js`, `src/routes/trips.js`, `src/routes/pianifica.js`.
- [ ] Riavvia il server locale e guarda il registro: le due colonne nuove devono nascere una volta sola e senza lamentele.
- [ ] Su una finestra da telefono (375×812): la riga «cosa è rimasto fuori» sotto i riquadri si legge e non manda la pagina a capo; in Pianificati la casella nuova non pesta i piedi al 📅 e al 📌.
- [ ] Il controllo che conta davvero, sul database di prova: i chilometri del riquadro «Km in camper» devono essere **la somma dei soli viaggi conclusi**, e la riga sotto deve dire i chilometri delle bozze. Scrivi i due numeri nel resoconto.
