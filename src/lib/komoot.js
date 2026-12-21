// Client Komoot NON ufficiale (Komoot non pubblica un'API).
// Usa le stesse chiamate del sito web: login una volta -> si conserva solo il token (cifrato), mai la password.
// Può smettere di funzionare se Komoot cambia qualcosa: in tal caso resta il caricamento GPX manuale.
import { fetchJson } from './util.js';
import { parseGpx } from './gpx.js';

const API = 'https://api.komoot.de';
const basic = (u, p) => 'Basic ' + Buffer.from(`${u}:${p}`).toString('base64');

// Ritorna { userId, token, displayName }
export async function login(email, password) {
  const data = await fetchJson(`${API}/v006/account/email/${encodeURIComponent(email)}/`, {
    headers: { Authorization: basic(email, password), Accept: 'application/json' },
  });
  const userId = data.username || data.user?.username;
  const token = data.password || data.token;
  if (!userId || !token) throw new Error('Risposta Komoot inattesa');
  return { userId: String(userId), token, displayName: data.user?.displayname || data.displayname || null };
}

export async function listTours(userId, token, { limit = 50, since } = {}) {
  const url = `${API}/v007/users/${userId}/tours/?type=tour_recorded&sort_field=date&sort_direction=desc&limit=${limit}`;
  const data = await fetchJson(url, { headers: { Authorization: basic(userId, token), Accept: 'application/hal+json,application/json' } });
  let tours = data._embedded?.tours || data.items || [];
  if (since) tours = tours.filter(t => new Date(t.date) > since);
  return tours;
}

export async function tourGpx(userId, token, tourId) {
  const res = await fetch(`${API}/v007/tours/${tourId}.gpx`, { headers: { Authorization: basic(userId, token), 'User-Agent': 'camper-dashboard/1.0' } });
  if (!res.ok) throw new Error(`GPX Komoot HTTP ${res.status}`);
  return res.text();
}

// Converte un tour Komoot (con GPX opzionale) nel formato workout della dashboard
export async function tourToWorkout(userId, token, tour) {
  let parsed = null;
  try { parsed = parseGpx(await tourGpx(userId, token, tour.id)); } catch { /* traccia non disponibile */ }
  return {
    source: 'komoot',
    external_id: String(tour.id),
    sport: tour.sport || parsed?.sport || null,
    name: tour.name || parsed?.name,
    started_at: new Date(tour.date),
    duration_s: tour.time_in_motion || tour.duration || parsed?.duration_s || null,
    distance_m: Math.round(tour.distance || parsed?.distance_m || 0),
    elevation_up_m: Math.round(tour.elevation_up ?? parsed?.elevation_up_m ?? 0),
    calories: parsed?.calories || null,
    hr_avg: parsed?.hr_avg || null,
    hr_max: parsed?.hr_max || null,
    speed_avg_kmh: tour.time_in_motion ? +((tour.distance / 1000) / (tour.time_in_motion / 3600)).toFixed(2) : parsed?.speed_avg_kmh || null,
    track: parsed?.track || null,
    meta: { map_image: tour.map_image?.src || null, komoot_url: `https://www.komoot.com/tour/${tour.id}` },
  };
}

// ---- Leggere un tour pubblico, senza entrare ----
//
// Komoot serve un tour pubblico **senza nessuna credenziale**: provato contro
// l'API vera il 21/12/2026, `/v007/tours/<id>` e `/v007/tours/<id>/coordinates`
// rispondono 200 in anonimo, anche per i tour soltanto pianificati, e le
// coordinate portano la quota di ogni punto. Il `.gpx` invece risponde 403:
// quello vuole l'accesso, e qui non si usa.
//
// E' un'altra cosa dalla sincronizzazione degli allenamenti qui sopra, che
// chiede i tour **registrati** di chi e' connesso. Questa serve a importare un
// giro proposto dentro un viaggio: si incolla un link, e diventa una tratta.

const API_PUBBLICA = 'https://api.komoot.de/v007/tours';

// Che cos'e' un indirizzo komoot.
//
// Importabile e' solo `komoot.com/tour/<numero>`. Gli «smarttour» e le guide -
// che sono quasi tutti i link messi nei diari dei viaggi - non rispondono su
// `/v007/tours/`, ne' nella forma `e1061582968` ne' in quella numerica: restano
// buoni da leggere, e chi ne incolla uno deve sentirselo dire invece di vedere
// un errore generico.
export function idDaLinkKomoot(url) {
  const u = String(url || '');
  if (!/(^|[./])komoot\.(com|de)\//.test(u)) return null;
  const tour = u.match(/\/tour\/(\d+)/);
  if (tour) return { tipo: 'tour', id: tour[1] };
  if (/\/(smarttour|guide|collection|highlight)\//.test(u)) return { tipo: 'da-leggere', url: u };
  return null;
}

// Tre esiti, tre messaggi. Un tour privato e un tour che non esiste non sono la
// stessa cosa per chi ha incollato il link: nel primo caso c'e' qualcosa e non
// gliela fanno vedere, nel secondo ha sbagliato indirizzo. E nessuno dei due e'
// «komoot non risponde».
async function chiedi(url, fetch) {
  // `application/json` da solo non basta: komoot risponde **406 Not
  // Acceptable**. Vuole il suo `application/hal+json`, lo stesso che
  // l'elenco degli allenamenti chiede da sempre.
  const res = await fetch(url, { headers: {
    Accept: 'application/hal+json,application/json',
    'User-Agent': 'camper-dashboard/1.0',
  } });
  if (res.status === 403) throw new Error('Quel tour komoot e\u2019 privato: chi l\u2019ha fatto non lo mostra');
  if (res.status === 404) throw new Error('Quel tour komoot non esiste piu\u2019, o l\u2019indirizzo e\u2019 sbagliato');
  if (!res.ok) throw new Error(`Komoot non risponde (HTTP ${res.status})`);
  return res.json();
}

// I numeri di un tour. `salita_dichiarata_m` si chiama cosi' perche' e' il
// numero di komoot, non una misura nostra: komoot dichiara dislivelli piu' alti
// di quelli che risultano misurando la traccia, e chiamarlo «salita» lo
// spaccerebbe per una cosa che non e'.
export async function tourPubblico(id, { fetch: f = fetch } = {}) {
  const d = await chiedi(`${API_PUBBLICA}/${encodeURIComponent(id)}`, f);
  return {
    id: String(d.id ?? id),
    nome: d.name || null,
    tipo: d.type || null,
    sport: d.sport || null,
    km: d.distance == null ? null : +(d.distance / 1000).toFixed(1),
    durata_s: d.duration ?? null,
    salita_dichiarata_m: d.elevation_up == null ? null : Math.round(d.elevation_up),
    url: `https://www.komoot.com/tour/${d.id ?? id}`,
  };
}

// La linea del tour: ogni punto con la sua quota.
//
// Una quota che manca resta `null` e non diventa zero: zero metri sul livello
// del mare e' un posto preciso, e metterlo al posto di «non lo so» farebbe
// sprofondare un pezzo di strada dentro il conto del dislivello.
export async function tracciaPubblica(id, { fetch: f = fetch } = {}) {
  const d = await chiedi(`${API_PUBBLICA}/${encodeURIComponent(id)}/coordinates`, f);
  return (d.items || []).map(p => ({
    lat: +p.lat,
    lon: +p.lng,
    alt: p.alt == null ? null : +p.alt,
  }));
}

// Lo sport che komoot dichiara dice con cosa si va: le sue parole sono tante e
// cambiano, percio' si guarda la radice invece di tenere un elenco che resta
// indietro. Quello che non si riconosce non si indovina: senza sapere se e' una
// pedalata o una camminata non si importa, perche' il mezzo sbagliato porta con
// se' il colore sbagliato, lo strato sbagliato e la durata sbagliata.
export function mezzoDelloSport(sport) {
  const s = String(sport || '').toLowerCase();
  // Un motore non e' muscoli, per quanto la parola finisca in «cycle».
  if (/motor/.test(s)) return null;
  if (/bike|bicycle|cycl|mtb/.test(s)) return 'bici';
  if (/hike|walk|run|jog|foot|nordic|mountaineer/.test(s)) return 'piedi';
  return null;
}
