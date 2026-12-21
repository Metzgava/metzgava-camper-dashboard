# Camper Servizi: il colpo d'occhio

**Disegno approvato dal proprietario il** 21/12/2026

## Perché

«Rivedere l'interfaccia privilegiando manometri, numeri e animazioni anche su
iPhone. Le note in fondo alle pagine, favorendo l'immediata visione della
situazione energetica in corso.»

Si apre l'app **in camper, in piazzola, spesso al buio**, per sapere come si sta
messi. Oggi il primo schermo di un iPhone è occupato da un manometro solo — la
Bluetti — e dalla barra della carica; le **Ective, che fanno camminare il
camper, stanno sotto la piega**, e per vedere il loro 65 % bisogna scorrere.

Le note ambrate le avevamo già chiuse a una riga il 28/11/2026, su sua
richiesta. Restano ventiquattro riquadri che spiegano come funziona la pagina,
in mezzo ai numeri invece che in fondo.

## Obiettivi

1. Aprendo l'app, **senza scorrere, su iPhone**: quanta riserva c'è nelle due
   batterie, quante ore durano ciascuna, e se il camper si sta riempiendo o
   svuotando.
2. Subito sotto, **le animazioni** di cosa entra da dove e cosa esce da dove, e
   **sotto di esse** la fascia «In carica», che dice da dove arriva quel che
   entra in ciascuna riserva.
3. Le **note** in fondo a ogni pagina, raccolte in un blocco solo, chiuso.

## Non obiettivi

- Non si tocca cosa la scatoletta legge né come: nessun campo nuovo dal campo,
  nessuna modifica al protocollo.
- Non si **riorganizzano** le pagine Energia, Storia, Comandi e Impianto. Due
  cose le toccano lo stesso, e sono dichiarate: la raccolta delle note in
  fondo, che vale per tutte, e la correzione di un'etichetta oggi falsa (sotto).
- Niente pagina nuova: si rifà il primo schermo di «Adesso».
- I **«perché»** — le righe piccole sotto i numeri — **non si spostano**. Vedi
  «Le note scendono, i perché no».

## Anti-obiettivi — cosa renderebbe fallito questo lavoro anche se funzionasse

- **Un numero bello che non si sa.** Se un valore manca, il posto resta e dice
  che non si sa; non si riempie con l'ultimo noto, non si stima di nascosto.
- **Un'animazione che si muove su numeri fermi.** I puntini corrono solo sui
  rami vivi; se le letture sono vecchie la figura si ferma e lo dice — regola
  già in vigore, non si indebolisce.
- **Una spiegazione che sparisce.** Una nota si sposta e resta leggibile; una
  riga che spiega *come è stato ricavato questo numero* staccata dal suo numero
  è sparita, anche se è ancora scritta da qualche parte.
- **Dire «dal Charger» dove la macchina non lo sa.**
- **Un netto che nasconde un travaso.** Vedi il terzo quadrante.

## Come è fatto l'impianto — e cosa ne segue

Confermato dal proprietario il 21/12/2026:

| Chi carica | Bluetti | Ective |
|---|---|---|
| Colonnina / 220 | sì, in **alternata** — la Bluetti la misura | sì, ma **nessuno la misura**: si ricava per differenza |
| Charger del motore (Orion) | sì, in **continua** | sì — l'Orion XS misura i suoi ampere |
| Pannelli | **no, non arrivano** | sì, via SmartSolar, misurati |

Da qui la regola centrale della fascia «In carica»:

- **Sulla Bluetti**, quel che entra in continua è il **Charger**, e si scrive
  così, senza bolli: i watt li misura la Bluetti, il nome viene dal cablaggio.
- **Sulle Ective**, sole e Orion sono **misurati**; la 220 è un **residuo** —
  `fonti_ective.rete_w` nasce per differenza in `conti.js` — e va scritta col
  bollo che lo dice. Un caricatore da 50 W mentre i consumi ne prendono 100 da
  lì non si vede, e la pagina non deve far credere il contrario.

**Il cablaggio non si scrive nel codice.** Il fatto «i pannelli arrivano anche
alla Bluetti?» va fra i **dati fissi dell'Impianto** (`servizi/src/lib/db.js`,
la tabella dei fissi, accanto a `charger_w`, `ective_ah`, `truma_*`). Valore di
partenza: **no**.

> **Mia scelta.** Il dato dev'essere cambiabile **dal proprietario**, non da chi
> scrive il codice: altrimenti «il giorno che colleghi un pannello la fascia
> cambia da sola» è falso. Si tiene come **0/1 sulla colonna numerica che già
> c'è** (nessuna migrazione), e la tabella dei fissi impara a disegnare una riga
> a due stati quando l'unità è di quel tipo. È un'aggiunta generica di poche
> righe, non una riorganizzazione della pagina Impianto.

### Un'etichetta che oggi è falsa, e dove sta

La stessa frase — «sulla Bluetti il Charger entra dalla **stessa porta** dei
pannelli, e il numero non li distingue» — è scritta in **tre** posti, e sul
camper del proprietario è falsa in tutti e tre:

- `servizi/public/app.js:677` — la nota sotto la barra della carica;
- `servizi/src/lib/conti.js:388-390` — lo stesso commento, e `out.ingresso`
  che chiama quel ramo «in continua» in `perche` e in `detto`;
- `servizi/src/lib/flusso.js:161` — il ramo in ingresso della Bluetti si
  chiama `{ id: 'fotovoltaico', nome: 'Fotovoltaico' }`.

> **Mia scelta.** Si correggono **tutti e tre**, in funzione del nuovo dato
> dell'Impianto, non si cancellano: restano veri il giorno che un pannello
> venisse collegato. `conti.js` e `flusso.js` nutrono anche la pagina Energia,
> quindi l'etichetta cambia anche lì — ed è giusto così: il non obiettivo
> vieta di riorganizzare Energia, non di correggere una frase falsa dovunque
> compaia. Se la correzione si fermasse alla pagina, la fascia direbbe
> «Charger» e due centimetri sotto la figura scriverebbe «Fotovoltaico» dello
> stesso identico watt.

## Il primo schermo

```
┌──────────────────────────────────┐
│ Camper Servizi  fra 42s · 2 min  │
├──────────────────────────────────┤
│ ┌───────┐ ┌───────┐ ┌─────────┐  │
│ │  ◠    │ │  ◠    │ │ carica↖ │  │
│ │  89%  │ │  65%  │ │  +110   │  │
│ │Bluetti│ │Ective │ │ W netti │  │
│ │ 5h 10 │ │ 8h 40 │ │ riempie │  │
│ └───────┘ └───────┘ └─────────┘  │
│ ┌──────────────────────────────┐ │
│ │ Dentro e fuori dalle batterie│ │
│ │ ☀️─·─▶[Ective 65%]─·─▶🏠      │ │
│ └──────────────────────────────┘ │
│ ┌──────────────────────────────┐ │
│ │ Dentro e fuori dalla Bluetti │ │
│ │ 🔌─·─▶[Bluetti 89%]─·─▶🔋     │ │
│ └──────────────────────────────┘ │
│ ┌──────────────────────────────┐ │
│ │ In carica                    │ │
│ │ 🔌 Bluetti · colonnina  600 W│ │
│ │    presa da 8 A · piena fra 3h│ │
│ │ 🔋 Ective · dalla 220   199 W│ │
│ │    niente sole, Orion fermo: │ │
│ │    il resto è 220 ⟨PER DIFF.⟩│ │
│ └──────────────────────────────┘ │
│ … il resto della pagina com'è …  │
│ ▸ Come si legge questa pagina ·9 │
├──────────────────────────────────┤
│ Adesso Energia Storia Comandi …  │
└──────────────────────────────────┘
```

**L'ordine è quello voluto dal proprietario:** quadranti, poi le animazioni,
poi la fascia «In carica». L'obiettivo «senza scorrere» copre i **tre
quadranti**; le animazioni e la fascia cominciano subito sotto, e quanto ne
entra nello schermo si verifica sul telefono vero.

### I tre quadranti

- **Bluetti** e **Ective**: arco della carica, lancetta, percentuale grande,
  nome, e sotto **le ore di quella riserva**.
- **Il flusso**: stesso quadrante con lo **zero al centro** — lancetta a
  sinistra sta caricando, a destra sta spendendo — e sotto i watt netti col
  segno e una parola («riempie» / «spende»).

Il quadrante esistente (`manometro()`, `servizi/public/app.js:137`) già sa
disegnare arco, lancetta, tendenza e conto: quello del flusso è una sua
variante con lo zero spostato.

> **Mia scelta — il fondo scala del flusso è fisso, non adattivo.** Una scala
> che si adatta farebbe muovere la lancetta perché è cambiata la scala, non
> perché è cambiato il camper, e la transizione di 0,8 s interpolerebbe una
> spazzata senza significato. Fisso a **±2000 W**, che copre la Truma a 1800 W;
> oltre, la lancetta si appoggia al fondo e il numero resta vero.

### Il terzo quadrante: il netto è quello del camper intero

**Deciso dal proprietario.** Il quadrante risponde alla domanda per cui si apre
l'app — *mi sto riempiendo o svuotando?* — e quindi conta **tutte e due le
riserve insieme**, non la sola Bluetti.

Si calcola come **quel che entra da fuori meno quel che il camper consuma**, e
**non** come somma dei due netti. La differenza non è formale: quando la
Bluetti carica le Ective, quel travaso uscirebbe da una e entrerebbe
nell'altra, il netto sembrerebbe zero, e **il quinto che si perde nel passaggio
sparirebbe dentro il titolo della pagina**. Contato come sopra, il travaso non
è né un'entrata né un consumo, e non inquina niente.

> **Correzione al disegno.** Questo è l'**unico conto nuovo** del lavoro: va in
> `servizi/src/lib/`, con le sue prove, come tutto il resto della logica. Le
> ore per riserva invece esistono già (sotto). Una versione precedente di
> questo documento diceva «nessun conto nuovo»: era sbagliata.

Il prezzo, dichiarato e accettato: il netto **non si sa** quando le Ective non
rispondono o la scatoletta tace. In quel caso il quadrante dice che non si sa —
non ripiega di nascosto sulla sola Bluetti.

### Le ore

- Ective: `conti.tempo_residuo_ective`.
- Bluetti: `conti.tempo_residuo_bluetti_misurato`.

> **Mia scelta.** Delle due ore della Bluetti si prende la **misurata**, quella
> ricavata dalla media degli svuotamenti recenti, perché è l'unico tipo che
> esiste anche per le Ective: due numeri letti insieme a colpo d'occhio devono
> essere ricavati allo stesso modo. Quando la misurata manca, il quadrante lo
> dice con una parola corta — **non** ripiega in silenzio su
> `tempo_residuo_bluetti`, che si calcola in un altro modo e darebbe un numero
> diverso senza avvertire.

### Le ore non fanno da titolo

La percentuale resta il numero grande; le ore stanno sotto. **Le ore a volte
non si sanno**: costruire la schermata attorno a un numero che certi giorni è
un trattino vuol dire costruirla attorno al buco. *(Scelta mia, motivata.)*

### Il quadrante delle Ective quando mezzo pacco tace

Si usa `conti.consumo_ective.carica_pacco`, che è una **media semplice** delle
batterie che hanno risposto: con una sola viva, è la percentuale di quella.

> **Mia scelta.** Il numero si mostra lo stesso, com'è oggi, **ma l'avviso
> ambra che oggi accompagna quel conto sale accanto al quadrante** («Ha
> risposto 1 batteria su 2»). Sopprimere il numero toglierebbe l'unica
> informazione disponibile; mostrarlo nudo, adesso che è la seconda cosa più
> grande dello schermo, sarebbe stimare di nascosto. I due quadranti per
> singola batteria restano dove sono oggi, più in basso.

### Le animazioni restano due

**Deciso dal proprietario** («le animazioni», al plurale): `vistaFlusso()`
(«Dentro e fuori dalle batterie», `app.js:905`) e `vistaFlussoBluetti()`
(«Dentro e fuori dalla Bluetti», `app.js:1082`) salgono **tutte e due**, nello
stesso ordine, subito sotto i quadranti. Non si fondono: una figura nuova non
è uno spostamento, e le due raccontano due impianti diversi.

Fanno quel che già fanno: puntini sui rami vivi, figura ferma con le letture
vecchie, rami ignoti tratteggiati diversi dai rami a zero. `rifondi` esiste
apposta perché lancette e numeri abbiano un «prima» da cui animarsi; chi ha
chiesto meno movimento a sistema (`prefers-reduced-motion`) vede i valori
cambiare senza transizione.

Quando una delle due non ha dati, oggi restituisce stringa vuota: al posto
della figura va una riga che dice **perché** manca, non un buco.

### La fascia «In carica»

Una riga per riserva, con watt e provenienza, e sotto una riga piccola che dice
**come si sa**. Quando una riserva non sta caricando, la sua riga lo dice —
«Bluetti · non sta caricando» — invece di sparire: una riga che va e viene
costringe a ricordarsi cosa c'era.

Le fonti e la loro certezza stanno già in `conti.fonti_ective` (`sole_w`,
`motore_w`, `rete_w`, `avviso`) e in `bluetti_fonte`.

> **Mia scelta — il bollo «per differenza».** È un'etichetta **di quella riga**,
> scritta nella pagina, non una quarta parola accanto a `misurato`, `stima` e
> `incompleto`. Quelle tre sono il vocabolario con cui ogni conto dichiara la
> propria base, e sono asserite in mezza raccolta di prove: allargarlo per un
> solo ramo costerebbe molto e direbbe poco.

### Cosa c'era sulla barra che sparisce

La barra e il manometro grande portavano anche altro. Destinazioni:

> **Mie scelte.**
> - **«Piena · 3 h»** (`conti.alla_piena`, misurato dalla Bluetti) → nella
>   fascia «In carica», sulla riga della riserva a cui si riferisce, col suo
>   bollo. È una risposta, e non deve sparire dalla pagina.
> - **Il conto alla rovescia della prossima lettura** (`<text id="conto">`,
>   scritto da `battito()` dentro l'SVG del manometro, `app.js:250` e `:2093`)
>   → **nella testata**, accanto a «2 min fa». Con tre quadranti non c'è più un
>   manometro «il» manometro a cui appenderlo, e nella testata sta accanto
>   all'altra informazione sul tempo.
> - **`fasciaVecchia()`, `fasciaTravaso()` e il blocco d'errore con «Riassocia
>   l'apparecchio»** → restano, sopra i quadranti i primi due (qualificano
>   tutto quel che segue), sotto i quadranti il terzo.
> - **«Autonomia, secondo lei» e «Modalità»** → scendono col resto della scheda
>   Bluetti, sotto le animazioni.

## Le note scendono, i perché no

**Deciso dal proprietario.** Scendono in fondo, in un blocco unico e chiuso che
dice quante sono, i **riquadri `.nota`** — ventiquattro, quelli ambrati che
spiegano come funziona la pagina.

**Non** scendono i **`.perche`** — le righe piccole sotto i numeri. Sono
sessantuno, e quasi nessuna è una spiegazione generale: sono la **derivazione
di quel numero lì** («3400 Wh a 250 W di media nelle 2 h di erogazione», «se
continua così, piena fra 3 h · misurato su 6 h», «manca: bluetti_wh»).
Raccolte in fondo diventerebbero una pila di frasi di cui non si capisce di
cosa parlino — che è l'anti-obiettivo «una spiegazione che sparisce», e
lascerebbe per esempio la tabella dei fissi dell'Impianto con quindici campi
numerici e nessuna riga che dica cosa sono.

Restano accanto ai loro numeri anche gli **avvisi ambra** che qualificano una
condizione in corso (dati vecchi, mezzo pacco, travaso).

**Come si fa:** con un **passaggio a fine disegno**, non riscrivendo
ventiquattro punti della pagina. È la stessa strada di
`servizi/public/note.js` (28/11/2026), che le chiude: una volta sola, dopo il
disegno, e vale su tutte e cinque le pagine e anche sulle note che verranno.
Lavorando sui soli `<div class="nota">`, la trasformazione resta della stessa
natura di `comprimiNelTesto()`, che già sa trovarne l'inizio e la fine.

## Vincoli

- Si lavora su `servizi/`, ramo `servizi`, che è quello che va in produzione.
- La pagina è uno script classico (niente moduli): la logica che va provata sta
  in `servizi/src/lib/*.js`, dove girano le prove; `public/app.js` disegna.
  Quel che proprio deve stare nella pagina si scrive come funzione di livello
  superiore, estraibile dalla prova.
- Il numero di versione dei file di pagina **non si scrive a mano**: lo calcola
  il server dalle impronte.
- Partenza verde: `npm test` in `servizi/` → **512 passate, 0 fallite**. Prove
  verdi prima e dopo, e il conto si dice.

## Le strade considerate

1. **Rifare il primo schermo di «Adesso»** — i quadranti, le animazioni e la
   fascia prendono il posto del manometro grande e della barra; il resto scende
   sotto senza cambiare. Si tocca la pagina più usata, ma resta **una pagina
   sola che dice la verità**. ← **scelta dal proprietario**
2. **Una pagina nuova, «Colpo d'occhio», come prima pagina**, lasciando
   «Adesso» intatta dietro. Rischio basso; ma due pagine che raccontano la
   stessa cosa con due codici diversi sono, in questo progetto, il modo noto di
   farle divergere senza accorgersene.
3. **Solo riordino**, senza quadranti nuovi: metà del lavoro, ma non dà i
   manometri né il flusso con lo zero al centro — cioè la parte chiesta.

## Cosa resta al builder

- La geometria esatta dei tre quadranti a 375 px, e quanto della pagina entra
  davvero nel primo schermo: si verifica sul telefono vero, non si calcola.
- Le parole con cui si scrive una riserva che **non** sta caricando, e le ore
  quando mancano. La regola è data, le parole no.
- Il testo della riga che sostituisce un'animazione senza dati.
- Se la fascia «In carica» ha senso mostrarla quando **nessuna** delle due
  riserve sta caricando, o se in quel caso basta una riga sola.
