# Il telefono e la tavoletta — disegno

**Data:** 22 dicembre 2026
**App:** Camper Viaggi (`public/`). Camper Servizi si controlla, non si cambia.

## Perché

Il proprietario usa tre apparecchi, e non per le stesse cose:

- **iPhone** — guarda i totali, carica le tracce CarLock.
- **iPad** — sceglie percorsi e soste, carica le tracce CarLock, rivede i
  tracciati (camper e allenamenti).
- **Computer** — tutto il resto.

L'iPad è il banco di lavoro, il telefono è la finestra. Oggi il foglio di
stile non lo sa: decide chi sei da **quanto sei largo**, e basta.

## Quel che si rompe adesso

Letto in `public/style.css`, non supposto:

1. **Il telefono girato di lato diventa un computer.** La barra in basso e la
   sparizione della colonna laterale stanno dietro `@media (max-width: 800px)`
   (riga 75). Un iPhone 15/16 di traverso è largo 852 o 932 px: supera la
   soglia, si riprende la colonna da 230 px e perde la barra, su 393 px di
   altezza. Si gira il telefono per guardare una mappa e cambia l'interfaccia.
2. **I due iPad non sono lo stesso apparecchio.** L'11 pollici in verticale
   (834) prende la colonna laterale; il mini (744) prende la barra del
   telefono. Servizi la stessa decisione la prende a 740 — e la prende meglio.
3. **Ogni campo fa saltare la pagina.** Il corpo è `15px` e i campi lo
   ereditano (`input, select, textarea { font: inherit }`, riga 118). Sotto i
   16 px Safari su iOS ingrandisce la pagina quando tocchi un campo, e non
   torna indietro da solo.
4. **I bersagli sono piccoli per un pollice.** `.btn` viene alto ~42 px,
   `.btn.sm` ~31, la casella di riga `.item > .scelta` è 18×18 e la spunta
   «questa è quella scelta» (`.spunta-scelta`) non ha **nessuna** regola: usa
   quella di sistema. La misura di Apple è 44.
5. **La mappa non sta ferma mentre scegli.** Nella pianificazione mappa ed
   elenco delle tappe stanno uno sopra l'altro dentro la stessa scheda
   (`sezioneGiro`): sull'iPad in orizzontale ci sarebbe posto per averli
   affiancati, e invece la mappa scorre via appena guardi la terza tappa.

## Obiettivi

- Il telefono resta un telefono anche girato di lato.
- L'iPad in verticale tiene la colonna laterale, come fa Servizi a 740.
- Nessun campo fa più saltare la pagina su iOS.
- Dove si preme col pollice, il bersaglio è di 44 px; dove la riga è fitta,
  mai meno di 38, e la spunta della tappa ne ha una sua.
- Sull'iPad in orizzontale la mappa del giro resta ferma mentre l'elenco
  delle tappe scorre.
- Il file CarLock si riesce a scegliere dal selettore dei File di iOS.

## Non obiettivi

- Non si tocca Camper Servizi: il carattere è già 16, la colonna laterale
  parte da 740, le aree sicure ci sono. Si **verifica** e si riferisce.
- Non si rifanno i colori: i contrasti sono stati misurati il 21 dicembre e
  restano quelli.
- Niente seconda interfaccia «per il dito»: un foglio di stile solo.
- Niente app nativa, niente installazione: resta la pagina web.

## Anti obiettivi

Sarebbe un fallimento anche se funzionasse:

- Un `maximum-scale=1` o `user-scalable=no` per non far ingrandire la pagina:
  toglie a chi non ci vede bene l'unico modo di leggerla.
- Una soglia che indovina il modello dell'apparecchio dal nome del browser.
- Un riquadro che su iPad mostra meno di quello che mostra sul computer.

## Vincoli

- Un solo `public/style.css`, una sola `public/app.js` (è uno script, non un
  modulo: niente `import`).
- Le prove girano con `TZ=UTC node --test "test/*.test.js"`; non c'è
  `npm test`.
- Node non ricarica da solo: dopo una modifica in `src/` il server di prova va
  fermato e riacceso. Una modifica in `public/` vuole `location.reload()`.
- La prova si fa sulla pagina vera contro `camper_prova` (porta 3999), non sui
  soli file.
- Produzione non ha ancora le colonne `scelta` e `categoria_spesa`: il ramo
  `servizi` non è pubblicato.

## Le strade considerate

**A · Riparare i punti di rottura.** Soglia che tiene conto della forma dello
schermo, campi a 16, bersagli a 44. Mezza giornata. Ripara, ma lascia l'iPad
com'è: la mappa continua a scorrere via mentre scegli.

**B · A, più l'iPad come banco di lavoro.** Sopra ad A, mappa ed elenco
affiancati dove c'è posto, con la mappa che resta ferma. **Scelta.** È quello
che fa davvero sull'iPad — scegliere percorsi e soste guardando la mappa — ed
è lì che oggi perde tempo.

**C · Due interfacce separate, una per il dito e una per il mouse.** Scartata:
raddoppia quello che va tenuto allineato, e i contrasti misurati andrebbero
misurati due volte.

## Come

### La soglia: forma, non sola larghezza

Il passaggio fra «telefono» e «computer» diventa una lista di due condizioni
in **or**, scritta identica in ogni punto che governa il passaggio:

```
@media (max-width: 700px), (pointer: coarse) and (max-height: 560px)
```

- `max-width: 700px` — telefono in verticale, iPad in affiancata stretta.
  Sotto la vecchia soglia di 800 perché a 744 (iPad mini in verticale) la
  colonna laterale ci sta: è la stessa decisione che Servizi prende a 740.
- `(pointer: coarse) and (max-height: 560px)` — si tocca col dito e lo schermo
  è basso: telefono girato di lato. Un computer non entra mai in questo ramo,
  perché il suo puntatore è fine.

Dove finisce ciascuno:

| apparecchio | px | prima | dopo |
|---|---|---|---|
| iPhone in piedi | 393×852 | telefono | telefono |
| iPhone di traverso | 852×393 | **computer** | telefono |
| iPad mini in piedi | 744×1133 | **telefono** | computer |
| iPad 11 in piedi | 834×1194 | computer | computer |
| iPad 11 di traverso | 1194×834 | computer | computer |
| iPad in affiancata a metà | ~586 | telefono | telefono |

I blocchi `@media (max-width: 800px)` che **non** governano il passaggio — la
tabella delle spese che diventa righe, le due colonne che diventano una, i
margini delle foto — restano a larghezza, perché di larghezza parlano.

### I campi non fanno saltare la pagina

```
@media (pointer: coarse) { input, select, textarea { font-size: 16px; } }
```

Solo dove si tocca: sul computer il corpo resta a 15 e niente si muove. Non si
tocca il `<meta name="viewport">`: ingrandire resta permesso.

### I bersagli

Dove si preme col pollice (`pointer: coarse`): `.btn` almeno 44 px di altezza,
`.btn.sm` almeno 38 con più respiro ai lati, la casella di riga e la spunta
della tappa portate a 44 di area toccabile **senza** diventare più grandi da
vedere — il quadratino resta quello, cresce lo spazio intorno.

`.spunta-scelta` nasce adesso: non esisteva, era rimasta indietro dalla
revisione del 21 dicembre come inezia. Qui smette di essere un'inezia, perché
è una cosa che si preme col pollice.

### Il banco: mappa ferma, elenco che scorre

Nella pianificazione, la scheda «🧭 Il giro» passa da *mappa sopra, elenco
sotto* a due colonne quando lo spazio c'è: **dai 1000 px in su**, che è
l'iPad in orizzontale e il computer. Sotto — iPad in verticale compreso —
resta una colonna sola, perché 834 px meno la colonna laterale non bastano a
tenere una mappa e un elenco affiancati senza che nessuno dei due si legga.

La mappa sta nella colonna di sinistra e **resta ferma** (`position: sticky`)
mentre l'elenco a destra scorre. L'altezza della mappa, in quel caso, è quella
della finestra meno quel che le sta sopra.

Il markup di `sezioneGiro` guadagna due involucri — uno per la mappa, uno per
l'elenco — che senza la regola a due colonne non cambiano niente di quel che
si vede oggi.

### Il file CarLock

`accept=".csv,text/csv"` diventa una lista che iOS non possa sbagliare a
interpretare: `.csv,text/csv,text/plain,application/csv`. È l'unico punto che
**non** si può verificare da qui: il selettore dei File di iOS non c'è su
questo computer. Si allarga perché allargarlo non costa niente, e si dice che
va provato sull'apparecchio.

## Quel che resta a chi costruisce

- I numeri esatti di `min-height` per `.btn.sm` nelle righe fitte: si misurano
  sulla pagina vera e si scelgono per non far andare a capo le righe di
  comandi dentro `.item-actions`.
- Se la barra dei comandi di «rivedi il tracciato» sull'iPad vada spostata:
  **prima si guarda**, poi si decide. Oggi va da bordo a bordo e i comandi
  stanno al suo estremo destro, che su una tavoletta tenuta a due mani è dove
  arriva il pollice. Se è già a posto, non si tocca e si dice che è a posto.

## Come si prova che è fatto

Una sonda sulla pagina vera, come quella dei contrasti: per ciascuno dei
quattro formati (iPhone in piedi e di traverso, iPad in piedi e di traverso),
su ogni pagina dell'app, si misura e si pretende che:

1. la modalità sia quella della tabella qui sopra (colonna laterale o barra in
   basso, non le due cose e non nessuna);
2. nessun campo abbia un corpo minore di 16 px;
3. nessun comando premibile sia più basso di 38 px, e quelli principali 44;
4. non ci sia scorrimento orizzontale della pagina.

Più le prove automatiche che leggono il foglio di stile, per fissare le
regole, come si è fatto per i contrasti.
