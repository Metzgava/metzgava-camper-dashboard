// Una riga entra nei totali dal giorno suo, non da quello del viaggio.
//
// Prima la regola era tutta del viaggio: un pianificato entrava nei totali il
// giorno della partenza, e da quel momento **per intero**, comprese le tappe di
// tre settimane dopo. Sommarle diceva di aver guidato dove non si e' ancora
// andati, ed e' l'errore che rassicura. **Chiesto dal proprietario il
// 22/12/2026**: i chilometri di un viaggio in pianificazione non si sommano al
// totale finche' la data non e' matura.
//
// Una tappa senza data non matura mai: non si sa quando quei chilometri
// diventano veri, e sceglierla noi sarebbe inventarsi la data.
//
// Un pianificato non diventa «aperto» da solo: resta tale finche' non lo si
// apre a mano. Per questo la regola non chiede allo stato se una riga e'
// passata -- lo chiede alla data della riga.
//
// L'uscita di sicurezza: in un viaggio **concluso** conta tutto. E' finito, i
// soldi sono usciti e i chilometri sono stati guidati; una data mancante li'
// dentro e' una lacuna del registro, non un dubbio sul futuro. Senza questa
// clausola i 1.595,93 EUR di gasolio dei dodici viaggi fatti sparirebbero al
// primo campo vuoto.
//
// Stanno qui, e non dentro le rotte, perche' importare una rotta tira dentro il
// database: una regola che per provarla serve un database non la prova
// nessuno. `test/totali-maturi.test.js` controlla che questi frammenti nominino
// ancora i campi su cui si reggono. In `public/app.js` non c'e' nessuna copia
// di questa regola: la pagina riceve dal database i numeri gia' maturi, perche'
// le righe non le ha mai. `pianificatoMaturo`, li', e' la regola dei
// **viaggi** -- un'altra cosa, e serve ai riquadri «Viaggi» e «Giorni in
// viaggio».

// `EXISTS` e non `JOIN`: i frammenti finiscono dentro sottoquery che non
// possono aggiungersi tabelle.
const inUnViaggioConcluso = tabella => `EXISTS (SELECT 1 FROM trips ct
      WHERE ct.id = ${tabella}.trip_id AND ct.status = 'closed')`;

// Il frammento da mettere in AND dentro una query che legge `legs`.
export const SOLO_TAPPE_MATURE = `(
    (legs.date IS NOT NULL AND legs.date <= CURRENT_DATE)
    OR ${inUnViaggioConcluso('legs')}
  )`;

// Il frammento da mettere in AND dentro una query che legge `expenses`.
// `expenses.date` e' NOT NULL: una spesa senza data non esiste.
export const SOLO_SPESE_MATURE = `(
    expenses.date <= CURRENT_DATE
    OR ${inUnViaggioConcluso('expenses')}
  )`;

// La tappa scelta: quella che si e' deciso di fare, fra le strade che si stanno
// ancora confrontando per quel giorno.
//
// E' una domanda diversa dalla maturita', e per questo non ha nessuna uscita di
// sicurezza. La maturita' chiede «questo e' gia' successo?», ed e' una domanda
// sul tempo: dentro al viaggio non si applica, perche' l'itinerario e'
// l'itinerario e dire quanto sara' lungo e' il mestiere di quella pagina. La
// scelta chiede «questo fa parte del viaggio?», e vale dappertutto -- anche
// dentro un viaggio concluso, dove una tappa messa da parte resta messa da
// parte.
//
// Preimpostata a vero nel database, quindi la tappa che non ne sa niente e'
// scelta. **La stessa regola vive in `src/lib/tappe.js`** (`tappaScelta`), per
// le somme che il programma fa sulle righe che ha gia' in mano, e in
// `public/app.js` per la mappa e il filmato.
export const SOLO_TAPPE_SCELTE = 'legs.scelta';
