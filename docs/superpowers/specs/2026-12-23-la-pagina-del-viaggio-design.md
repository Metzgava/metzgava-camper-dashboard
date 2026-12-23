# La pagina del viaggio: una strada sola, e il mese davanti agli occhi

**Data:** 23 dicembre 2026 · **Stato:** disegno approvato nei bozzetti, da approvare per iscritto

## Perché

Oggi un viaggio sta dietro cinque schede — Mappa, Il giro, Conti, Diario, Utile — e per
sapere com'è fatto un giorno bisogna girarne almeno tre. La mappa, che è la cosa che
racconta di più, è nascosta dentro una di quelle: il tasto «Rivedi il tracciato» si può
premere solo da lì dentro, e chi arriva dalla scheda del giro non sa nemmeno che esista.

E manca del tutto il colpo d'occhio sul tempo. Un viaggio di ventinove giorni ha giorni da
554 km e giorni da 5, ma oggi quella differenza si scopre solo aprendo le tappe una per
una. Quando si decide dove dormire o quando riposare, la domanda vera è «questo giorno
quanto è pesante, e cosa c'è intorno» — e a quella domanda la pagina non risponde.

Il cambiamento: **una strada sola da scorrere**, con i conti in cima, la mappa sempre lì
col suo filmato, e sotto il mese colorato per fatica. Si tocca un giorno e si apre tutto
quel che lo riguarda.

## Che cosa deve fare

### 1. L'ossatura della pagina

Nell'ordine, una colonna sola:

1. **I riquadri dei conti** — quelli di oggi, invariati (giorni, km in camper, ore di
   guida, gasolio, altri mezzi, autostrada, allenamenti).
2. **La mappa del viaggio**, intera, col tasto del filmato **sempre in vista**.
3. **Il calendario** dei giorni, colorato.
4. **Tutto il resto in tendine**, chiuse, ognuna col numero di cose che contiene:
   🧭 Tappe e soste · 💶 Spese e budget · 📷 Foto · 📓 Diario · 📎 Info e link ·
   👟 Allenamenti.

Le cinque schede di oggi spariscono. Il loro contenuto non si perde: Mappa e Il giro
diventano la mappa in cima e la prima tendina; Conti, Diario e Utile diventano tre tendine.

**Sull'iPad di traverso e sul computer** (da 1150 px in su) la mappa va a sinistra e
**resta ferma** mentre calendario e tendine scorrono a destra: toccando un giorno il posto
si accende sulla mappa che si ha già davanti. È lo stesso banco a due colonne costruito il
22/12/2026 per la pianificazione, con la stessa soglia e le stesse regole.
Sotto i 1150 px — telefono, iPad in piedi — torna una colonna sola.

### 2. Il calendario

Una griglia di sette colonne coi giorni della settimana in testa, **una riga per ogni
settimana del viaggio**, e nessun giorno fuori dal viaggio: il mese non si disegna intero,
si disegnano solo le settimane che il viaggio tocca.

Ogni cella è alta abbastanza da contenere, oltre al numero del giorno e ai chilometri,
**il nome del posto dove si dorme**. Dove non ci sta (telefono), il nome cade e restano
numero e chilometri.

**I colori**, sui chilometri **del solo camper**. Le soglie sono quelle date dal
proprietario; la scala l'ha lasciata decidere a me.

Una quantità ordinata vuole **una tinta sola dal chiaro allo scuro**: così l'ordine sta nel
colore e non c'è niente da ricordare. La tinta è il verde acqua che l'app già usa, e non il
rosso o l'ambra, che qui dentro vogliono dire «attenzione» e «da confermare»: un giorno di
guida lunga non è un guasto.

| fascia | chiaro | testo | contrasto | scuro | testo | contrasto | sul viaggio 38 |
|---|---|---|---|---|---|---|---|
| oltre 500 km | `#0d3f3b` | bianco | 11,72 | `#99f6e4` | `#0b1114` | 15,08 | 2 giorni |
| da 300 a 500 | `#0f766e` | bianco | **5,47** | `#2dd4bf` | `#0b1114` | 10,21 | 5 giorni |
| da 100 a 300 | `#6fd8ca` | `#14181d` | 10,48 | `#0f8e81` | `#0b1114` | **4,71** | 4 giorni |
| da 20 a 100 | `#c3f3ec` | `#14181d` | 14,73 | `#17514b` | `#eaeef2` | 7,78 | 9 giorni |
| meno di 20 | `#effcfa` | `#14181d` | 16,95 | `#1c2a2c` | `#eaeef2` | 12,71 | 9 giorni |

Tutte e cinque le fasce sono in uso sul viaggio vero, quindi il calendario dice davvero
qualcosa. I due contrasti in grassetto sono i peggiori: 5,47 e 4,71 contro i 4,5 richiesti.

**Il tema scuro è una scala scelta, non un capovolgimento automatico**: su fondo scuro è il
chiaro che pesa, quindi la scala si inverte e più chiaro vuol dire più fatica.

La prova che tiene onesta la scala non misura solo il contrasto: misura anche che la
**luminosità sia sempre in discesa** (o sempre in salita, nel tema scuro). È il controllo
giusto per una scala ordinata, e la scala di partenza non lo passava — rosso, blu e
arancione stavano tutti e tre alla stessa scurezza (0,153 · 0,107 · 0,112), col blu
perfino più scuro del rosso, quindi in bianco e nero, stampati o per chi confonde i colori
le tre fasce pesanti diventavano una sola. La scala scelta fa 0,949 → 0,818 → 0,568 →
0,142 → 0,040.

**Il colore non è mai l'unica cosa che parla**: i chilometri restano scritti dentro la
cella.

Gli altri mezzi **non entrano nel colore** ma si vedono nella cella come segno: ⛴ per il
traghetto, 🚆 per il treno. Scelta mia, con la sua ragione: il colore misura la fatica di
guida, e un giorno con 98 km di camper e 43 di traghetto è un giorno riposante alla guida.
Senza il segno però sparirebbe un pezzo di giornata, e il segno lo rimette.

**I chilometri a muscoli hanno un secondo segno** nella cella (🚲 o 🥾) coi loro
chilometri. Scelta mia: senza, un giorno col camper fermo e sessanta chilometri in bici
sarebbe bianco, cioè leggerebbe «non succede niente» nel giorno più faticoso del viaggio.
L'app i mezzi 🚲 e 🥾 li gestisce già (`MEZZI` in `public/app.js`), ma **il viaggio 38 non
ne ha nessuno**: la cella avrà il posto pronto e niente da metterci finché non vengono
creati. Crearli non fa parte di questo lavoro.

**Una sosta vale una notte.** Misurato sul viaggio 38: undici giorni su ventinove non
hanno un posto scelto, e **nessuna delle 98 soste ha una data**, quindi l'app non saprebbe
dire se una sosta copre una notte o tre. Il proprietario ha deciso che quei buchi sono
buchi veri, da riempire uno per uno (lavoro a parte, non di questo disegno). Quindi **non
serve una colonna «notti»**: una sosta, una notte, e l'avviso del popup e' legittimo ogni
volta che una notte non ha un posto.

Con due eccezioni, che sono mie e vanno controllate, perche' altrimenti l'avviso grida dove
non c'e' niente che non va:

- **l'ultimo giorno del viaggio** non chiede un posto per la notte: si torna a casa;
- **un giorno la cui traversata in traghetto scavalca la notte** non lo chiede: si dorme in
  nave. (Il giorno 5 del viaggio 38 e' esattamente questo: IJmuiden - Newcastle, partenza
  alle 17:30, arrivo alle 9:15.)

**Le date.** Un viaggio in pianificazione tiene i numeri dei giorni, non le date: le tratte
del viaggio 38 hanno `giorno`, non `date`. Finche' la partenza non e' fissata il calendario
ricava la data da `trips.start_date` piu' il numero del giorno; **una volta fissata valgono
le date vere** (`legs.date`, `stops.from_date`), che sono quelle a cui e' attaccato tutto il
resto.

Spostando la partenza si rimescola **il programma** - tappe e soste, che sono intenzioni.
**Non si sposta quel che e' gia' un fatto**: le spese, le pagine del diario, le foto e gli
allenamenti restano sulla loro data vera. Una nota scritta la sera del 12 maggio parla di
quella sera, non del «settimo giorno», e seguire lo spostamento vorrebbe dire riscrivere la
storia. L'interfaccia lo dice quando la partenza si sposta.

Se un viaggio **non ha ancora una data di partenza** - e' uno stato normale e voluto,
`trips.quando_circa` e' testo apposta - il calendario **non si disegna**: al suo posto una
fascia che dice perche' e il tasto per fissare la partenza. Non si inventano giorni della
settimana, e non si costruisce una seconda forma di calendario.

La prova del contrasto del 21/12/2026 va estesa a questi dieci sfondi (cinque chiari e
cinque scuri), e le va aggiunto il controllo della luminosità in discesa.

### 3. Il popup del giorno

Si apre toccando una cella. Sul telefono è un foglio che sale a tutto schermo, sull'iPad e
sul computer un riquadro centrato. **Una ✕ in alto a destra** lo chiude, e si chiude anche
col tasto Esc e toccando fuori.

In cima, **sempre in chiaro e senza aprire niente**:

- l'intestazione, col colore della cella di quel giorno come sfondo: «Giorno 1 · sab 8
  maggio», e sotto i chilometri e le ore di guida;
- **il tempo**: icona grande, minima e massima, e in piccolo **da dove viene e di quando è**
  (vedi sotto);
- **la strada**: una riga per tratta, con mezzo, da dove a dove, chilometri e tempo, nello
  stesso ordine in cui stanno nella giornata;
- **dove si dorme**: il posto scelto, col tipo e il motivo;
- se per quella notte **non c'è un posto scelto**, al suo posto un avviso in chiaro — non il
  silenzio — che dice quante riserve ci sono.

Sotto, **le tendine**, chiuse, ognuna col numero di cose dentro: le altre soste vicine, Da
vedere, Spese del giorno, Link e documenti, Note. Una tendina vuota si vede ed è scritto che
è vuota: non sparisce.

In fondo due collegamenti: **il percorso del giorno su Google Maps**, e «vedi solo questo
giorno sulla mappa».

**I documenti restano tutti insieme** nella tendina «Info e link» della pagina, e non si
attaccano al giorno: e' una decisione del proprietario, presa sapendo che cosi' il pdf del
traghetto non comparira' nel popup del 12 maggio. Nel popup di un giorno arrivano solo i
link che il giorno possiede davvero, cioe' quelli delle sue soste (`stops.link`, il
`p4n_id`). Niente colonna nuova su `materiali`.

**Le tappe messe da parte** (`legs.scelta = false`) si vedono nel popup, marcate «messa da
parte», e non entrano nei conti ne' nel colore della cella. Nasconderle farebbe sparire il
fatto che per quel giorno si sta ancora decidendo; mostrarle come la strada vera sarebbe
falso. Decisione mia, da controllare.

**Sull'iPad le tendine nascono già aperte**, perché c'è spazio: stessa struttura, nessuna
seconda interfaccia.

### 4. Che cosa trasloca dalla pianificazione

`#/pianifica/:id` resta una pagina sua, ma **una parte si sposta** qui. La linea che
divide: la pianificazione e' il banco da lavoro di prima della partenza, dove si confrontano
strade che non si faranno; questa pagina e' il viaggio come sara'.

**Traslocano:**

- **le tappe e le soste** (il «giro») - diventano la prima tendina;
- **il budget** - diventa la tendina «Spese e budget» insieme alle spese vere. Oggi
  `GET /trips/:id` **non lo restituisce** (sta solo nel carico della pianificazione), quindi
  va allargato: senza, la tendina direbbe «0» su un viaggio che ha otto voci di preventivo;
- **le varianti di percorso** di un giorno (rapido, panoramico) - vanno dentro il popup di
  quel giorno, che e' dove si guardano.

**Restano nella pianificazione:** le ipotesi (viaggi interi alternativi), le strade
possibili non ancora assegnate a un giorno, la lavagna, le liste e la cassetta degli
attrezzi.

Questa divisione e' mia, su indicazione del proprietario che «una parte trasloca»: va
controllata.

### 5. Il tempo

Questa è la parte dove è più facile mentire senza accorgersene, quindi le regole sono
strette. **Nessuna previsione esiste oltre i 7-16 giorni**, e il viaggio parte fra cinque
mesi: scrivere «previsione» su maggio 2027 vorrebbe dire inventare un numero, e inventarlo
nella direzione che rassicura.

Tre casi, e ognuno **dice di che cosa si tratta**, con parole diverse:

| quando | che cosa si mostra | come è scritto |
|---|---|---|
| giorno già passato | quel che ha fatto davvero | «il tempo di quel giorno» |
| dentro l'orizzonte della previsione | la previsione, aggiornata | «previsione · letta oggi alle 9:40» |
| oltre l'orizzonte | la media dei maggi passati in quel punto | «di solito a maggio qui · non è una previsione» |

La previsione si rilegge quando è vecchia e **si segna sempre quando è stata letta**: è la
richiesta del proprietario, «metti sempre l'ultimo aggiornamento».

**Il giorno vissuto si salva e non si tocca più.** Passata la giornata, quel che ha fatto
resta scritto per sempre: è la seconda richiesta, «quando saremo in viaggio vediamo il meteo
del giorno e quello verrà salvato per ricordarsi in seguito».

**Da dove arriva.** `src/lib/meteo.js` esiste già: parla con Open-Meteo senza chiave,
traduce i codici del tempo in icone con minima e massima, e si tiene da parte ogni risposta
nella tabella `meteo`. Oggi guarda solo all'indietro, per i filmati dei viaggi finiti:
va girato in avanti. Per il Regno Unito si usa l'endpoint **UKMO** di Open-Meteo, che è il
modello del Met Office (10 km sul globo, 2 km su Gran Bretagna e Irlanda); per il resto
d'Europa il modello generale, perché il Met Office fuori dal Regno Unito non copre.

Il proprietario aveva indicato le pagine del Met Office: la loro API è stata **ritirata**
(DataPoint è chiuso e la loro FAQ dice che per le previsioni di montagna non c'è un
sostituto equivalente, restano solo da guardare sul sito), e i due indirizzi dati erano lo
stesso. L'endpoint UKMO è il modo di avere lo stesso modello, gratis e senza chiave, dal
servizio che l'app già interroga. La licenza dei dati chiede l'attribuzione: va scritta.

**La tabella `meteo` va allargata.** Oggi tiene `lat, lon, giorno, codice, tmin, tmax,
preso_at` e non sa dire **che cosa** sta tenendo. Dal momento in cui conterrà previsioni,
medie e osservazioni insieme, una previsione salvata oggi potrebbe essere riletta domani
come «il tempo che ha fatto», che è esattamente l'errore che rassicura. Serve una colonna
che dica di che tipo e' la riga - osservazione, previsione, media - e la **chiave primaria
va allargata** a `(lat, lon, giorno, tipo)`: con quella di oggi la previsione letta l'8
maggio e l'osservazione che arriva dopo sarebbero la stessa riga, e la seconda cancellerebbe
la prima senza che nessuno se ne accorga.

Le regole: **un'osservazione non viene mai soprascritta** da una previsione o da una media;
una previsione si riscrive solo con una previsione piu' recente; e quando si apre un giorno
gia' passato che ha solo una previsione, si va a prendere l'osservazione nell'archivio e si
aggiunge. Serve perche' oggi il meteo si legge solo quando qualcuno apre la pagina: di un
giorno in cui nessuno l'ha aperta, l'osservazione non nasce da sola.

### 6. Quel che non ha ancora un giorno

Una tappa o una sosta puo' non avere un numero di giorno: un GPX appena caricato nasce
cosi', e un giro komoot pure. Un calendario che disegna solo le settimane del viaggio non ha
una cella dove metterle, e la pagina nuova e' l'unica che c'e': se sparissero, sparirebbero
in silenzio.

Sotto il calendario c'e' quindi una **fascia «da collocare»** con quel che non ha un giorno,
e da li' si puo' dargliene uno. Se non c'e' niente, la fascia non compare.

## Che cosa questo lavoro non fa

- **Non tocca Camper Servizi.** È un'altra app, e ha i suoi problemi (la stessa soglia di
  larghezza che i Viaggi avevano fino a ieri): sono un lavoro a parte.
- **Non crea i percorsi a piedi e in bici** del viaggio 38, che oggi non esistono. Prepara
  il posto dove si vedranno.
- **Non ripara i dati del viaggio 38** — le cinque riserve del giorno 25 marcate come
  scelte, i giorni 15 e 21 col nome di un altro giorno, i due posti scelti del giorno 13, il
  traghetto del giorno 16 che non torna con la tratta, e i **nove giorni senza un posto per
  la notte** (5, 6, 8, 10, 11, 16, 18, 20, 23, 26, 29, meno la notte in nave e il rientro).
  Il calendario e il popup li **fanno vedere**, che è già molto. Riempire i nove buchi è un
  lavoro a parte, già concordato col proprietario: sceglie chi costruisce, lui cambia dopo
  se non gli va.
- **Non attacca i documenti ai giorni.** Decisione del proprietario: restano tutti insieme.
- **Non fa una seconda interfaccia per il telefono.** Una sola, che si comporta diversamente
  dove serve.
- **Non cambia i riquadri dei conti** in cima, né i conti che ci stanno dentro.

## Che cosa sarebbe un fallimento anche funzionando

- **Un numero mostrato come se lo sapessimo.** Una previsione per maggio 2027, un «0 km»
  dove la verità è «non lo so», un giorno che sembra a posto mentre non ha un posto dove
  dormire. Vale la regola di tutto il progetto: la direzione pericolosa dell'errore è quella
  che rassicura.
- **Un calendario tutto di un colore**, che non dice niente.
- **Più tocchi di prima** per sapere dov'è la tappa di domani.
- **Un link vecchio che porta su una pagina che sembra sbagliata.**
- **Un pollice che sbaglia bersaglio** su una cella del calendario: sono bersagli piccoli e
  affiancati, e sbagliare apre il giorno sbagliato.

## Vincoli

- `public/app.js` è uno script semplice (niente moduli, niente framework), `public/style.css`
  un foglio solo. Si costruisce con quelli.
- Nessuna dipendenza nuova. Open-Meteo è già in casa e non chiede chiavi.
- Bersagli da 44 px col dito (38 per quelli piccoli), campi da 16 px, soglia fra
  interfaccia da dito e da mouse: tutto come stabilito il 22/12/2026.
- Contrasto testo/sfondo 4,5:1, con la prova che lo misura (21/12/2026).
- Le prove si lanciano con `TZ=UTC node --test "test/*.test.js"`. Le prove che leggono il
  sorgente non bastano per quello che si vede: va misurato sulla pagina vera.
- Gli indirizzi vecchi delle cinque schede devono continuare a funzionare, aprendo la
  pagina con la tendina giusta già aperta.
- Un viaggio in pianificazione non ha date sulle tratte: solo numeri di giorno.

## Le strade che ho considerato

**Il calendario.** Tre forme, disegnate coi giorni veri del viaggio 38 e guardate dal
proprietario:

- *a muro*, due mesi interi coi giorni fuori viaggio in grigio — si vede in che giorno della
  settimana cadono i giorni pesanti, ma costa ventitré caselle spente;
- *a striscia*, i soli 29 giorni di fila — il più compatto e l'unico che sul telefono non si
  stringe, ma i fine settimana non saltano all'occhio;
- **una riga per settimana, celle alte** — *scelta*: tiene le colonne dei giorni della
  settimana, non disegna giorni fuori viaggio, e ci sta dentro il nome del posto senza
  aprire niente.

**Il popup.** Tre modi, disegnati sul giorno 1 vero alla larghezza di un iPhone:

- *tutto in chiaro*, niente da aprire ma si scorre parecchio;
- **l'essenziale in cima e il resto in tendine col numero di cose dentro** — *scelto*: sta
  in uno schermo di telefono senza scorrere, e i numeri dicono se un giorno è pieno o vuoto
  senza aprirlo;
- *a schedine* (Strada, Dormire, Spese, Note), il più ordinato ma tre tocchi per vedere un
  giorno intero.

**L'ossatura.** Due modi:

- *una colonna sola dappertutto*, una cosa sola da costruire — ma sull'iPad, scorrendo al
  giorno 20, la mappa è sparita in alto;
- **sull'iPad la mappa ferma a fianco** — *scelta*: toccando un giorno il posto si accende
  sulla mappa che si ha già davanti, e riusa il banco a due colonne già costruito e provato.

**La scala dei colori.** Due modi, guardati fianco a fianco sui 29 giorni veri e poi di
nuovo senza colore: *cinque tinte diverse* (rosso, blu, arancione, giallo, bianco), dove
ogni colore va ricordato perché nel colore non c'e' un ordine; e **una tinta sola dal
chiaro allo scuro** — *scelta*, perché l'ordine sta nel colore, regge in bianco e nero, e
lascia libero il rosso per quel che significa nel resto dell'app.

**Il tempo.** Due modi: non mostrare niente finché una previsione non è vera, oppure mostrare
la media di maggio etichettata come tale e sostituirla con la previsione quando arriva.
*Scelta la seconda*, perché serve adesso per preparare il camper e perché «di solito a
maggio» non si può scambiare per una previsione.

## Quel che resta al costruttore

- Come salire dal calendario al popup e tornare indietro senza perdere il punto in cui si
  era (e che cosa fa il tasto «indietro» del telefono).
- Dove tenere lo stato delle tendine aperte, e se ricordarlo fra una visita e l'altra.
- Come rendere l'indirizzo di un giorno aperto, se serve.
- Il modo esatto di calcolare la media di maggio dall'archivio, e su quanti anni.
- Quando rileggere una previsione perché è vecchia.
- La forma del collegamento a Google Maps per un percorso di più punti.
- Se e come mostrare il calendario per un viaggio già finito, dove i colori raccontano quel
  che è stato invece di quel che si prevede.

## Decisioni prese da me, da controllare

1. Il colore conta **solo i chilometri del camper**; traghetto e treno diventano un segno
   nella cella. (Il giorno 16 fa 98 km di camper più 43 di traghetto: giallo, non arancione.)
2. I chilometri a muscoli hanno **un secondo segno** nella cella, per non far leggere
   «niente» su un giorno di bicicletta.
3. La scala dei colori è mia: il proprietario l'ha guardata sui bozzetti, accanto alla sua
   e accanto alle stesse due senza colore, e ha scelto questa. Le **soglie** restano le sue.
4. Sull'iPad le tendine del popup **nascono aperte**; sul telefono chiuse.
5. La tabella `meteo` deve dire di che tipo è ogni riga, la chiave si allarga al tipo, e
   un'osservazione non si soprascrive mai con una previsione.
6. **Fissata la partenza comandano le date vere**, e quel che è già un fatto — spese,
   diario, foto, allenamenti — non si sposta quando la partenza si sposta.
7. **L'avviso «manca un posto per stanotte» tace** l'ultimo giorno del viaggio e nei giorni
   in cui il traghetto scavalca la notte.
8. **Senza data di partenza il calendario non si disegna**, e lo dice: niente seconda forma
   da costruire.
9. **Che cosa trasloca dalla pianificazione** e che cosa ci resta (capitolo 4).
10. **Le tappe messe da parte si vedono nel popup**, marcate, e non entrano nei conti.
11. Le tappe e le soste **senza giorno** vanno in una fascia «da collocare» sotto il
    calendario, invece di sparire.
