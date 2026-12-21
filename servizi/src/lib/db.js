// L'archivio di Camper Servizi.
//
// Sta a parte da quello dei viaggi: qui dentro non c'e' niente di un viaggio, e
// un guasto di qua non puo' toccare di la'.
import pg from 'pg';
import { IMPIANTO, NOTA_CHARGER, NOTA_FERMO, NOTA_RENDIMENTO_INVERTER,
         NOTA_TRUMA_EL1, NOTA_TRUMA_EL2 } from './impianto-fissi.js';

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL mancante. Su Railway collega la variabile al servizio PostgreSQL.');
  process.exit(1);
}

export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: /railway|render|amazonaws|supabase/.test(process.env.DATABASE_URL) ? { rejectUnauthorized: false } : false,
  max: 5,
});

export const q = (testo, parametri) => pool.query(testo, parametri);


export async function migrate() {
  await q(`
  -- Chi puo' entrare. Elenco suo: l'app dei viaggi ha il proprio.
  CREATE TABLE IF NOT EXISTS utenti (
    id SERIAL PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    nome TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    ruolo TEXT NOT NULL DEFAULT 'admin',
    creato TIMESTAMPTZ NOT NULL DEFAULT now()
  );

  -- Lo stato di adesso, un record per apparecchio, riscritto a ogni lettura.
  -- Serve a disegnare la pagina senza ricalcolare niente.
  CREATE TABLE IF NOT EXISTS istantanee (
    apparecchio TEXT PRIMARY KEY,
    fonte TEXT NOT NULL,
    dati JSONB NOT NULL,
    quando TIMESTAMPTZ NOT NULL DEFAULT now()
  );

  -- La fila delle misure, in formato lungo: una riga per grandezza. Aggiungere
  -- un apparecchio non vuol dire cambiare la tabella, e un grafico e' una
  -- query sola.
  CREATE TABLE IF NOT EXISTS misure (
    id BIGSERIAL PRIMARY KEY,
    quando TIMESTAMPTZ NOT NULL DEFAULT now(),
    apparecchio TEXT NOT NULL,
    grandezza TEXT NOT NULL,
    valore DOUBLE PRECISION,
    testo TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_misure ON misure(apparecchio, grandezza, quando DESC);
  CREATE INDEX IF NOT EXISTS idx_misure_quando ON misure(quando DESC);

  -- I dati fissi dell'impianto, correggibili dalla pagina.
  CREATE TABLE IF NOT EXISTS impianto (
    chiave TEXT PRIMARY KEY,
    valore DOUBLE PRECISION,
    unita TEXT,
    nota TEXT,
    misurato BOOLEAN NOT NULL DEFAULT false,
    aggiornato TIMESTAMPTZ NOT NULL DEFAULT now()
  );

  -- I gettoni dei servizi esterni. Non possono stare in una variabile
  -- d'ambiente: un gettone rinnovato dal programma non sa tornarci dentro.
  -- La variabile ne semina il primo, poi la verita' sta qui.
  CREATE TABLE IF NOT EXISTS gettoni_cloud (
    nome TEXT PRIMARY KEY,
    valore TEXT NOT NULL,
    scade TIMESTAMPTZ,
    aggiornato TIMESTAMPTZ NOT NULL DEFAULT now()
  );

  -- Quel che e' successo: un comando mandato, un allarme scattato, un gettone
  -- rinnovato. Serve a rispondere a «perche' ieri sera era spento?».
  -- La taratura: la serata in cui si accende un carico per volta e si guarda
  -- lo scalino nella corrente. Serve per avere i consumi di QUESTO camper
  -- invece di numeri da catalogo.
  --
  -- La sessione ha una scadenza e non un interruttore: mentre e' aperta la
  -- scatoletta legge ogni dieci secondi invece di ogni cinque minuti, e una
  -- modalita' veloce dimenticata accesa consuma corrente e logora la scheda.
  -- Con la scadenza, il caso peggiore e' mezz'ora.
  CREATE TABLE IF NOT EXISTS taratura_sessione (
    id SERIAL PRIMARY KEY,
    aperta TIMESTAMPTZ NOT NULL DEFAULT now(),
    scade TIMESTAMPTZ NOT NULL,
    chiusa TIMESTAMPTZ
  );

  -- Un segno per ogni carico acceso: il nome e l'istante. Lo scalino **non**
  -- si scrive qui: si ricalcola dalle misure quando serve. Cosi' se domani il
  -- modo di calcolarlo migliora, i segni di ieri valgono ancora; un numero
  -- congelato invece resterebbe sbagliato per sempre.
  CREATE TABLE IF NOT EXISTS taratura_segni (
    id SERIAL PRIMARY KEY,
    sessione INT REFERENCES taratura_sessione(id) ON DELETE CASCADE,
    nome TEXT NOT NULL,
    quando TIMESTAMPTZ NOT NULL DEFAULT now()
  );

  CREATE TABLE IF NOT EXISTS eventi (
    id BIGSERIAL PRIMARY KEY,
    quando TIMESTAMPTZ NOT NULL DEFAULT now(),
    tipo TEXT NOT NULL,
    testo TEXT NOT NULL,
    chi TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_eventi ON eventi(quando DESC);
  `);

  for (const [chiave, valore, unita, nota, misurato] of IMPIANTO) {
    await q(`INSERT INTO impianto (chiave, valore, unita, nota, misurato)
             VALUES ($1,$2,$3,$4,$5) ON CONFLICT (chiave) DO NOTHING`,
      [chiave, valore, unita, nota, misurato]);
  }

  // Il Charger 2 era nato vuoto: se e' ancora cosi', ci si mette il valore
  // riferito. **Solo se e' vuoto**: un numero scritto a mano dall'utente vale
  // piu' di uno scritto dal codice, e non si sovrascrive mai dall'alto.
  await q(`UPDATE impianto SET valore=$1, misurato=true, nota=$2, aggiornato=now()
           WHERE chiave='charger_w' AND valore IS NULL`, [700, NOTA_CHARGER]);

  // La riga di `consumo_fermo_w` esiste in produzione dal 16/11, e il seme
  // qui sopra e' `ON CONFLICT DO NOTHING`: la nota nuova non arriverebbe mai
  // da sola. Si aggiornano **la nota e il bollino**, non il valore -- quello
  // serve ancora da ripiego, e un numero scritto a mano non si sovrascrive
  // mai dall'alto.
  await q(`UPDATE impianto SET nota=$1, misurato=false, aggiornato=now()
           WHERE chiave='consumo_fermo_w' AND nota <> $1`, [NOTA_FERMO]);

  // I valori della Truma e il rendimento dell'inverter, misurati il
  // 28/11/2026. Le righe esistono in produzione dal 16/11 e il seme e' `ON
  // CONFLICT DO NOTHING`: senza questi aggiornamenti la misura non
  // arriverebbe mai dove serve.
  //
  // **Condizionati al valore di catalogo che stanno sostituendo.** E' la
  // regola di questo archivio, la stessa del Charger: un numero scritto a
  // mano dall'utente vale piu' di uno scritto dal codice, e non si
  // sovrascrive mai dall'alto. Se lui ha messo 1500 perche' ha misurato a
  // modo suo, resta 1500 -- e la nota nuova non gliela si attacca sopra un
  // valore che non le corrisponde.
  for (const [chiave, catalogo, misura, nota] of [
    ['truma_el1_w', 900, 889, NOTA_TRUMA_EL1],
    ['truma_el2_w', 1800, 1733, NOTA_TRUMA_EL2],
    ['rendimento_inverter_bluetti', 0.90, 0.87, NOTA_RENDIMENTO_INVERTER],
  ]) {
    await q(`UPDATE impianto SET valore=$1, nota=$2, misurato=true, aggiornato=now()
             WHERE chiave=$3 AND valore=$4`, [misura, nota, chiave, catalogo]);
  }
}

export async function segna(tipo, testo, chi = null) {
  await q('INSERT INTO eventi (tipo, testo, chi) VALUES ($1,$2,$3)', [tipo, testo, chi]);
}
