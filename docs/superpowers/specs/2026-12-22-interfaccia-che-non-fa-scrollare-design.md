# L'interfaccia che non fa scrollare

**Disegno — 22/12/2026**

## Perché

La pagina di un viaggio è diventata un rotolo. Trenta giorni di Scozia fanno
28 tappe, 90 soste, 8 voci di preventivo, 19 note, un diario di 30 giornate e
una mappa schiacciata in mezzo. Per guardare una tappa sulla mappa e poi
leggerne i chilometri bisogna scorrere avanti e indietro, e la mappa — che è
la cosa che si vuole guardare — è la più piccola di tutte.

Detto dal proprietario: *«ottimizza l'interfaccia in generale per scrollare il
meno possibile e far vedere quello che seleziono»*.

Il difetto non è la quantità di roba: è che tutta la roba è sempre aperta e
sempre nella stessa colonna. Niente va tolto. Va solo smesso di mostrarlo
tutto insieme.

## Obiettivi

- **Scorrere il meno possibile.** Aprire un viaggio e avere sotto gli occhi
  quello che serve adesso, non tutto.
- **La mappa si vede bene.** È il pezzo che si guarda di più ed è quello che
  oggi ha meno spazio.
- **Selezionare mostra.** Toccare una tappa deve farla vedere, da sola, coi
  suoi numeri, senza spostare la pagina.
- **Niente si perde.** Ogni cosa che c'è oggi resta raggiungibile.

## Non obiettivi

- Non si cambia il modello dei dati del viaggio: tappe, soste, spese e
  materiali restano quello che sono.
- Non si tocca la pagina dell'ospite (`ospite.js`) in questo giro.
- Non si fa un'app nuova: si riorganizza `public/app.js`.

## Anti-obiettivi — cosa renderebbe questo lavoro un fallimento

- **Roba che sparisce.** Una sezione chiusa che non si capisce come riaprire è
  peggio di una sezione lunga.
- **Un clic in più per le cose di tutti i giorni.** Se per vedere le tappe
  servono due passaggi invece di uno scroll, non abbiamo guadagnato niente.
- **Stato che non sopravvive.** Se chiudo una sezione, ricarico e la ritrovo
  aperta, il comando non è un comando: è una decorazione.

## Vincoli

- Una pagina sola, `public/app.js`, senza framework: il routing è l'hash.
- Deve funzionare su iPhone e su iPad: lì lo scorrimento costa di più, ed è
  dove il problema si sente.
- 576 prove verdi, e la regola del progetto: prima la prova che fallisce.
- La grammatica dell'onestà vale anche qui. Un pannello che mostra «solo
  questa tappa» deve dire che sta nascondendo il resto, altrimenti i totali
  che si leggono accanto sembrano i totali del viaggio.

## Le strade considerate

**1. Accordion e basta.** Rendere richiudibile ogni sezione e ricordarsi
aperte/chiuse. Costa poco, si fa in un giorno. Ma il rotolo resta: dieci
sezioni chiuse sono dieci righe da scorrere per arrivare alla mappa, e la
mappa continua a stare in mezzo alla colonna. Risolve il sintomo peggiore,
non il problema.

**2. Pagine separate dentro il viaggio (schede), più accordion dentro
ciascuna.** La pagina del viaggio si divide in cinque schede; dentro ogni
scheda le sotto-sezioni si aprono e si chiudono. La mappa prende una scheda
tutta sua e quindi tutta l'altezza. È quello che ha chiesto («separa le
sezioni su pagine diverse sempre con la modalità espandi e richiudi»), e
risolve anche la mappa.

**3. Un pannello laterale fisso con la mappa, sempre visibile mentre si
scorre.** Elegante su un portatile, inutile su iPhone, dove non c'è un fianco.
Visto che il problema si sente proprio sul telefono, questa va scartata.

**Si fa la 2.** La 1 è compresa dentro la 2, e la 3 non serve chi ha il
problema.

## Il disegno

### Le cinque schede

Sotto il titolo del viaggio, una riga di schede. Si tocca, non si scorre.

| scheda | cosa ci sta |
|---|---|
| 🗺️ **Mappa** | la mappa a tutta altezza, la legenda, «Rivedi il tracciato», e l'elenco magro di tappe e soste che la comandano |
| 🧭 **Il giro** | le tappe e le soste, per esteso, coi tasti di sempre |
| 💶 **Conti** | il preventivo e le spese |
| 📓 **Diario** | le giornate e le foto |
| 📎 **Utile** | materiali, «Da sapere», le liste, gli allenamenti |

I riquadri coi numeri in cima (km, notti, speso) **restano sopra le schede**,
sempre visibili: sono il colpo d'occhio, e non appartengono a una scheda sola.

La scheda aperta sta nell'indirizzo: `#/trip/38/mappa`. Così ricaricando si
torna dov'eri, e un collegamento mandato a qualcuno apre la cosa giusta. Senza
nome di scheda si apre **Il giro**, che è quello che si guarda più spesso.

### «Solo questa» — far vedere quello che si seleziona

Ogni tappa e ogni sosta prende un tasto **«🔍 Solo questa»**, accanto al
«📍 Dov'è» che c'è già. Sono due cose diverse e devono restare due tasti:

- **📍 Dov'è** inquadra quella tappa *lasciando acceso tutto il resto*: serve
  a capire dove sta rispetto al viaggio.
- **🔍 Solo questa** *spegne tutto il resto*: in mappa resta quella riga sola,
  e sotto la mappa compare una targa coi suoi numeri — chilometri, durata,
  orari, dislivello, biglietto, compagnia. Quelli che oggi sono sparsi fra la
  scheda e il fumetto.

La targa dice in chiaro **«stai guardando una tappa sola»**, con un tasto
«rivedi tutto». Senza quella riga i numeri lì accanto si leggerebbero come i
numeri del viaggio, ed è esattamente il tipo di bugia tranquilla che questo
progetto rifiuta.

### Le soste: la prima in chiaro, le altre a fisarmonica

Oggi un giorno con un posto scelto e quattro riserve occupa cinque righe
uguali. Diventa:

```
🅿️  g13 · Portree Campsite, centrale per girare l'isola
    ▸ altre 4 qui vicino
```

Aperta, mostra le quattro riserve. Chiusa di suo.

Per sapere **quale** è la principale serve un dato vero. Oggi si distinguono
solo dalla frase del campo *motivo* («Alternativa vicina, se il posto
principale e' pieno»): è prosa, e basta riscriverla perché il filtro smetta di
funzionare. Si aggiunge una colonna `stops.alternativa` (booleano), riempita
una volta sola dalla migrazione leggendo le frasi che ci sono adesso, e da lì
in poi comandata da una spunta nel modulo della sosta.

Lo stesso dato serve a **«Rivedi il tracciato»**, che oggi si ferma su tutte e
cinque: con la colonna, si ferma solo sulla principale.

### I giorni: un menù a tendina

Oggi il giorno di una tappa si mette battendo un numero in una finestrella.
Diventa un menù con «nessun giorno», poi «giorno 1 · sab 8 mag», «giorno 2 ·
dom 9 mag» e così via fino all'ultimo giorno del viaggio. Il giorno e la data
insieme: il numero da solo non dice niente, e la data da sola non si lega alle
soste, che vanno a numero.

### I punti di interesse

Quasi tutto c'è già: una sosta ha nome, coordinate, tipo, **collegamento** e
motivo. Mancano tre cose.

1. Un tipo **👀 Da vedere** fra i tipi di sosta. Il filtro esiste già nella
   pagina di pianificazione, il tipo no: oggi un punto di interesse va messo
   come «Altro».
2. Il modulo si accorcia quando il tipo è «Da vedere»: niente notti, niente
   arrivo e partenza, niente costo. Un castello non si prenota per due notti.
3. Il tasto **🗺️ Maps** sulla sosta, come ce l'hanno le tappe, che apre le
   indicazioni verso quel punto. Più il collegamento al sito, che il campo
   già regge.

### Il cambio della sterlina a mano

Un campo nelle impostazioni del viaggio: **«Il mio cambio: 1 GBP = ___ €, del
___»**. Vuoto, l'app usa la BCE come adesso. Pieno, ogni conversione di quel
viaggio usa il suo, e dice accanto ai numeri «cambio tuo del 14/4» invece di
«cambio BCE del 21/12». Il motore esiste già: `cambioPerSpesa` accetta un
cambio scritto a mano, oggi solo per singola spesa.

Serve a questo: comprate le sterline in contanti a un cambio vero, quello è il
cambio del viaggio, non quello della banca centrale.

### Il gasolio si contabilizza dopo CarLock

Oggi ogni tappa, appena nasce, genera la spesa del gasolio: un viaggio di
maggio 2027 risultava con 974 € già spesi. Nuova regola: **la spesa del
gasolio nasce solo quando la tappa ha chilometri veri** — `source = 'carlock'`
oppure il tracciato caricato. Finché è pianificata, il gasolio resta
preventivo, dove il conto si rifà da sé sui chilometri.

## Quello che resta a chi costruisce

- Come si disegnano le schede (sopra o sotto i riquadri, icone o parole): si
  guardi come sono fatti i filtri che ci sono già nella pianificazione.
- Dove si ricorda quali sezioni sono aperte: `localStorage` per viaggio va
  bene, non serve il server.
- Se la targa di «Solo questa» sta sotto la mappa o sovrapposta in un angolo:
  si provi su iPhone e si tenga quella che non copre la riga.

## Cosa non è compreso, e si farà a parte

Il difetto trovato il 22/12: `conIlCamper` esclude solo bici e piedi, quindi
treno, aereo e bus propongono un parcheggio camper alla loro destinazione —
«🅿️ Mallaig» su un viaggio dove il camper resta a Fort William. È un bug suo,
di una riga, e non dipende da questo disegno.
