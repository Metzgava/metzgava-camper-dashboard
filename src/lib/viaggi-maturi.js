// Un viaggio pianificato entra nei totali solo dal giorno in cui parte.
//
// Prima della partenza le sue tappe sono **teoriche**: sommarle direbbe di
// aver guidato dove non si e' ancora andati, ed e' l'errore che rassicura.
// Senza data di partenza non matura mai -- non si sa quando quei chilometri
// diventano veri, e sceglierla noi sarebbe inventarsi la data.
//
// Un pianificato non diventa «aperto» da solo: resta tale finche' non lo si
// apre a mano. Senza questa regola un viaggio partito stamattina spariva dai
// totali proprio nei giorni in cui lo si stava facendo.
//
// Sta qui, e non dentro la rotta, perche' importare una rotta tira dentro il
// database: una regola che per provarla serve un database non la prova
// nessuno. **La stessa regola vive anche in `public/app.js`**
// (`pianificatoMaturo`), in JavaScript, per i riquadri delle pagine:
// `test/pianificati-maturano.test.js` tiene insieme le due forme.

// Il frammento da mettere in AND dentro una query che legge `legs`.
export const SOLO_VIAGGI_MATURI = `NOT EXISTS (SELECT 1 FROM trips bt
    WHERE bt.id = legs.trip_id AND bt.status = 'bozza'
      AND (bt.start_date IS NULL OR bt.start_date > CURRENT_DATE))`;
