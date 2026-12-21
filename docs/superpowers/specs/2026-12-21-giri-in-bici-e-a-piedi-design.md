# Giri in bici e a piedi dentro il viaggio — disegno

21/12/2026 · seconda stesura, dopo il controllo di chi dovrà costruirlo

## Perché

Il viaggio di Scozia ha **26 misure** di giri — 15 andata-e-ritorno e 11
anelli — con chilometri, dislivello e pendenza massima. Stanno nel diario
**come testo**. Si leggono, non si vedono: nessuna riga sulla mappa,
nessun «Rivedi il tracciato», niente da caricare sul navigatore.

Komoot, che le tracce ce l'ha, oggi le consegna agli **allenamenti**: il
giro entra in «Allenamenti Metz» e il viaggio non lo sa.

## Cosa si vuole

Un giro in bici o a piedi deve stare sulla mappa del viaggio accanto alle
strade del camper, **disegnato in modo diverso**, con **la sua icona**, e
con il suo «Rivedi il tracciato» e i suoi riquadri.

### Obiettivi

1. Due mezzi nuovi, `bici` e `piedi`, che la mappa disegna, la legenda
   nomina e lo strato accende da soli — **separati dal secchio «altri
   mezzi»**, che è quello dei biglietti.
2. Un giro è una **tratta del viaggio** (`legs`) col suo mezzo, la sua
   traccia, il suo dislivello e la sua pendenza massima.
3. «Rivedi il tracciato» guadagna un riquadro per bici e uno per piedi.
4. Un **link komoot** o un **file GPX** diventa una di queste tratte.
5. I 26 giri già misurati entrano in mappa **man mano che esiste una
   traccia vera per ciascuno** (vedi «Il prezzo della scelta»).

### Non obiettivi

- Toccare la sincronizzazione komoot degli allenamenti: resta com'è, ed è
  il posto giusto per **quello che hai pedalato davvero**.
- Aggiungere un profilo bici/piedi al calcolatore di strade.
- Calcolare dislivelli dentro l'app: arrivano dalla traccia o dalla misura.

### Anti-obiettivi — come si capisce che è andata male

- **Una riga calcolata in automobile presentata come un giro in bici.**
  È il motivo per cui la prima stesura di questo disegno è stata buttata.
- **Un giro in bici che sporca i km del camper, il gasolio o i pedaggi.**
  Il totale resta plausibile e non è più vero.
- **Un giro proposto che finisce nei totali sportivi** come se fosse stato
  pedalato.
- Una tratta in bici che il server **riscrive in «camper»** senza dirlo.

## La scoperta che ha cambiato il disegno

**Il calcolatore di strade sa fare solo l'automobile.** `geo.js:91` chiede
a OSRM il profilo `driving`; `geo.js:149` chiede a OpenRouteService
`driving-car`. Non esiste nessun profilo bici o piedi, e il servizio
pubblico di OSRM espone solo `driving`.

La prima stesura diceva di creare i giri passando da `nuovoPercorso` →
`contaVarianti` → `percorsiConTappe` → `variantiTratto`. Quella catena
finisce su `driving`: avrebbe scritto **righe d'automobile con chilometri
d'automobile** sotto l'etichetta «bici».

## Le strade considerate, e quella scelta

**A — solo tracce vere, importate. SCELTA.** Una riga nasce solo da una
traccia misurata: un link komoot o un file GPX. Nessun calcolo, quindi
nessun modo di spacciare l'automobile per la bici. È la stessa regola che
il viaggio applica già alle camminate del Quiraing: senza una misura,
resta testo.

**B — aggiungere un profilo bici/piedi** con una chiave OpenRouteService.
Scartata dal proprietario. Avrebbe sbloccato anche i chilometri a
pedaggio, ma introduce una dipendenza esterna e la tentazione di
disegnare righe che nessuno ha percorso.

**C — tutt'e due, con la riga calcolata dichiarata «ricostruita».**
Scartata: più lunga, e richiede comunque la chiave.

**Per il «pedalato» resta komoot sugli allenamenti.** Sulla stessa mappa
si vedono il giro proposto e il giro fatto, e si confrontano: è la ragione
principale per cui proposto e fatto restano due cose separate.

## Il prezzo della scelta, detto chiaro

Le 26 misure **non hanno una geometria salvata**, e sono state prese col
router per automobili. Con la scelta A **non posso disegnarle io**: ogni
giro ha bisogno di una traccia vera.

Due modi, e vanno bene insieme:
- **un tour komoot registrato** che copra quel giro (sono tracce reali di
  persone reali; le raccolte per zona stanno in fondo al diario del
  viaggio);
- **la traccia che registri tu** pedalando, che arriva già oggi negli
  allenamenti.

Finché per un giro non c'è nessuna delle due, quel giro **resta testo**, e
va bene così: è quello che la scelta A significa.

## Quello che c'è già, verificato riga per riga

| pezzo | dove | stato |
|---|---|---|
| `legs.mezzo` | `db.js:638` | **c'è**, default `'camper'` |
| `MEZZI` / `MEZZO_ICONA` nel browser | `app.js:99`, `app.js:255` | **cinque mezzi**, senza bici e piedi; `mezzoDi` fa cadere l'ignoto su camper |
| `MEZZI` + `mezzoValido` **sul server** | `trips.js:33`, `trips.js:44` | **seconda lista**: riscrive in `'camper'` ogni mezzo sconosciuto, in silenzio |
| totali dell'elenco viaggi | `trips.js:405-406` | **filtrano** il mezzo (`km`, `km_altri`) |
| `riepilogo()` | `trips.js:213-215` | **NON filtra**: `km_totali` somma tutto, `pedaggio_km` somma tutte le tappe, `altri_mezzi` mette bici e traghetto insieme |
| disegno tratteggiato non-camper | `app.js:3189`, `5186` | c'è, ma **un colore solo** per tutto il non-camper |
| strati della mappa | `app.js:3186`, `3199`, `3143` | **uno solo**, `'altri'`, con una voce di legenda che concatena i nomi |
| «Rivedi il tracciato» | markup `app.js:3125-3137`, gestore `3367` | c'è per camper, foto, atleta; **il filmato «camper» non filtra per mezzo** (`app.js:3372` prende tutte le tappe) |
| icona per mezzo nel filmato | `app.js:3374` | c'è |
| `DURATA_MEZZO` | `app.js:365` | cinque mezzi; senza la voce nuova stampa `undefined` |
| dislivello/pendenza su `legs` | — | **non esistono**: nessuna colonna altimetrica |
| komoot | `komoot.js` | login, elenco, GPX, traccia — ma `listTours` chiede solo `type=tour_recorded` **dell'utente connesso**, e non c'è «tour per id» |
| la cassetta | `src/lib/cassetta.js` (non `pianifica.js`) | capisce link, park4night, Maps; **komoot non lo conosce**: cade in `{tipo:'link'}` |

## Le decisioni

1. **`bici` 🚲 e `piedi` 🥾 vanno aggiunti in quattro posti**, non uno:
   `MEZZI` e `MEZZO_ICONA` del browser, `MEZZI` del server, e
   `DURATA_MEZZO`.
2. **Senza `categoria`**, così non generano nessuna spesa automatica: un
   giro in bici non ha un biglietto. *Mia scelta.*
3. **Colore proprio**, distinto dal camper e dagli altri mezzi, e **strato
   proprio**: lo strato `'altri'` va spezzato. Un traghetto e un giro in
   bici non sono la stessa cosa e non si accendono insieme.
   `test/mappa-tratti.test.js` fa da guardia sul linguaggio dei tratteggi:
   va esteso, non aggirato.
4. **`legs` prende `salita_m INT` e `pendenza_max NUMERIC`, ammesse
   vuote.** `null` vuol dire «non lo so», `0` vuol dire «misurato piatto»:
   Howmore ha davvero 10 m, e non è la stessa cosa di un giro non
   misurato. Senza queste colonne il riquadro riepilogativo non esiste.
5. **`riepilogo()` guadagna un terzo secchio.** Bici e piedi fuori da
   `km_totali`, fuori da `altri_mezzi`, fuori da `pedaggio_km`.
6. **Il conto di un giro è km, dislivello, pendenza massima e durata** —
   non litri, gasolio e pedaggi. Nota: `contaVarianti` calcola litri e
   gasolio per ogni variante senza guardare il mezzo
   (`pianifica.js:317-319`): una scheda in bici li mostrerebbe. Non sporca
   i totali — `syncFuelExpense` si protegge con `inCamper` — ma li
   racconta, e va chiuso.
7. **«Rivedi il tracciato» filtra per mezzo.** Oggi il filmato «camper»
   include già le tappe non-camper: il filtro **va costruito**, non
   esteso. Il riquadro di un mezzo compare solo se ci sono sue tratte.
8. **Un giro importato non passa da `varianti`.** `tappeDaPercorso` legge
   `varianti[].tratte` e senza quelle torna `[]`, e il tasto 🔄 che
   rimedierebbe rifà i conti **in automobile**. Serve una strada
   d'ingresso che scriva la tappa dalla traccia, saltando `contaVarianti`.
9. **Le credenziali komoot restano nelle integrazioni dell'utente.** Non
   passano dalla cassetta né da qui.
10. **`da_confermare` è già deciso dal codice**: `inMappa` lo scrive
    `true` in chiaro (`pianifica.js:354`). Un giro importato segue.

## Il rischio komoot: provato il 21/12/2026, chiuso

Provato contro l'API vera, senza credenziali.

| chiamata | esito |
|---|---|
| `GET /v007/tours/<id>` **senza autenticazione** | **200.** Nome, tipo, `distance`, `duration`, `elevation_up`, `start_point` |
| `GET /v007/tours/<id>/coordinates` senza autenticazione | **200.** La linea intera: `lat`, `lng`, **`alt`**, `t`. Provata su un tour: 1551 punti, **tutti con quota** |
| tour **pianificati** (`tour_planned`) | **si leggono**, non solo i registrati |
| `GET /v007/tours/<id>.gpx` senza autenticazione | **403.** Il GPX vuole le credenziali: non si usa |
| tour privato | **403**, distinguibile da **404** di uno che non c'è |
| link `smarttour/...` e `guide/...` | **404 / 403: non importabili.** Né la forma `e1061582968` né quella numerica rispondono su `/v007/tours/` |

**Conseguenze sul disegno:**

1. **Importare un link komoot non ha bisogno di nessuna credenziale.** La
   decisione 9 resta vera ma diventa marginale: le integrazioni servono
   agli allenamenti, non all'importazione.
2. **La strada è `/coordinates`, non il GPX.** Due chiamate: una per i
   numeri, una per la linea.
3. **Le quote arrivano con la traccia**, quindi il dislivello si può
   ricalcolare col metodo del viaggio (ricampiona, liscia, somma solo gli
   scalini veri) invece di fidarsi di `elevation_up`. Da fare: komoot
   dichiara dislivelli più alti dei misurati.

   > **Corretto il 21/12/2026, provando sulla pagina vera.** Questa
   > decisione era sbagliata e è stata ribaltata. Su Berneray→Harris il
   > ricalcolo dava 195 m contro i 553 dichiarati da komoot — e la somma
   > grezza delle quote che komoot serve fa **esattamente 553**. Komoot
   > non gonfia: era la nostra soglia di tre metri a mangiare salita vera
   > (195 m su 73 km fanno 2,7 m/km, che su Harris non sta in piedi).
   >
   > Adesso: **quando la fonte dichiara una salita si riporta la sua**,
   > perché komoot la calcola sui suoi dati interi e rimisurarla sulle
   > quote servite è una stima peggiore della stessa cosa. Il nostro
   > calcolo resta per i GPX, che non dichiarano niente, con la soglia
   > portata a un metro. E la colonna `salita_fonte` dice da dove viene
   > quel numero, perché «dichiarati» e «misurati» sono due cose diverse
   > e chi legge deve poterle distinguere.
4. **Importabile è solo un indirizzo `komoot.com/tour/<numero>`.** I link
   `smarttour` e `guide` che stanno nel diario del viaggio restano da
   leggere: vanno presentati come tali, e la cassetta deve **dirlo**
   quando ne riceve uno, invece di fallire in silenzio.
5. Il file **GPX resta la seconda strada**, per tutto ciò che komoot non dà.

## Quello che resta al costruttore

- I colori esatti di bici e piedi, distinguibili anche da daltonici.
- Un riquadro «Rivedi» per mezzo o uno solo con la scelta dentro.
- Come presentare un anello nel filmato: partenza e arrivo sono lo stesso
  posto, e il segnaposto 🏁 cade sopra quello di partenza.
- Se la data di una tratta in bici sia quella del suo giorno. Oggi
  `inMappa` scrive `giorno` e non `date`, e il filmato ordina per data
  mettendo in testa chi non ce l'ha (`app.js:3389`).
- Dove sta il tasto per aggiungere un giro: nella pianificazione o nel
  viaggio.
- Cifre e unità di dislivello e pendenza nei riquadri.
