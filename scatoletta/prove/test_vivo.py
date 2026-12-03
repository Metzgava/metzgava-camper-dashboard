"""Le prove del giro svelto: dal vivo mentre qualcuno guarda.

Disegno: docs/superpowers/specs/2026-11-19-dal-vivo-design.md

Il fatto che decide tutto non e' software, e' aritmetica: un giro completo
dura piu' di un minuto, e quasi tutto quel tempo se ne va nei due
collegamenti alle Ective. Un giro da dieci secondi che legge tutto **non
esiste**.

Quindi due ritmi. Il giro svelto ascolta solo chi **grida** -- le Victron e i
termometri mandano annunci a chiunque passi -- e non si collega a niente. Il
giro lento resta quello di oggi.

La regola che governa i casi strani e' una sola, e vale per ogni prova qui
sotto: **si sbaglia verso il lento**. Il passo svelto costa corrente alla
batteria servizi del camper, e nessuno se ne accorgerebbe finche' non resta al
buio.
"""
import asyncio
import sys
import time
import unittest
from pathlib import Path

QUI = Path(__file__).resolve().parent
sys.path.insert(0, str(QUI.parent))

import agente
import quando_bluetti  # noqa: E402


class ProvePasso(unittest.TestCase):
    """Che passo tenere, leggendo quel che risponde il server."""

    def test_il_server_dice_svelto(self):
        self.assertEqual(agente.passo_dal_server({"secondi": 10}), 10)

    def test_null_vuol_dire_tieni_il_tuo_passo(self):
        # Non «fermati»: il ritmo lento lo decide la scatoletta, e il server
        # non possiede un numero che non gli appartiene.
        self.assertIsNone(agente.passo_dal_server({"secondi": None}))

    def test_una_risposta_senza_la_voce_non_accelera(self):
        self.assertIsNone(agente.passo_dal_server({}))

    def test_una_risposta_illeggibile_non_accelera(self):
        for brutta in (None, "svelto", [], {"secondi": "dieci"}, {"secondi": float("nan")}):
            self.assertIsNone(agente.passo_dal_server(brutta), brutta)

    def test_un_passo_assurdo_non_si_prende(self):
        # Uno zero o un negativo vorrebbe dire radio senza respiro. E un
        # numero enorme non e' «svelto»: e' un errore, e si ignora.
        for assurdo in (0, -5, 100000):
            self.assertIsNone(agente.passo_dal_server({"secondi": assurdo}), assurdo)

    def test_sotto_il_minimo_si_alza_al_minimo(self):
        # Il server chiede due secondi: un giro svelto non ci sta, perche'
        # deve comunque ascoltare la radio. Si obbedisce fin dove si puo'.
        self.assertEqual(agente.passo_dal_server({"secondi": 1}), agente.SVELTO_MINIMO)


class ProveGiroSvelto(unittest.TestCase):
    """Cosa fa e cosa NON fa il giro svelto.

    Si legge il testo della funzione invece di lanciarla, come per
    `installa.sh` e per la stessa ragione: il difetto da evitare e' che il
    giro svelto **faccia qualcosa in piu'** -- e un giro svelto che si collega
    alle Ective non si rompe, rallenta. Dieci secondi di passo con un minuto
    di collegamenti dentro vuol dire giri che si accavallano, radio sempre
    accesa e batteria che si svuota, in silenzio.
    """

    def setUp(self):
        testo = (QUI.parent / "agente.py").read_text()
        inizio = testo.index("async def giro_svelto")
        fine = testo.index("\nasync def ", inizio + 10)
        self.corpo = testo[inizio:fine]

    def test_non_si_collega_alle_ective(self):
        for vietato in ("BleakClient", "ective", "Ective"):
            self.assertNotIn(vietato, self.corpo,
                             f"il giro svelto non deve nominare {vietato}")

    def test_non_tocca_blink_ne_l_allarme(self):
        for vietato in ("blink", "Blink", "allarme"):
            self.assertNotIn(vietato, self.corpo)

    def test_ascolta_gli_annunci(self):
        self.assertIn("ascolta_annunci", self.corpo)


class ProveDueRitmi(unittest.IsolatedAsyncioTestCase):
    """I due ritmi condividono una radio sola.

    Se il giro svelto si mettesse **in coda** dietro a quello lento, al
    termine di un giro lento da un minuto partirebbe una raffica di giri
    arretrati: radio sempre accesa, batteria servizi che si svuota, e nessun
    dato in piu' -- perche' un giro svelto in ritardo di un minuto non e' piu'
    svelto. Quindi salta il proprio turno.
    """

    async def asyncSetUp(self):
        self.fatti = []
        self.vero_giro = agente.giro_svelto
        self.vero_chiede = agente.chiede_il_vivo

        async def finto_giro(conf, secondi_ascolto=5):
            self.fatti.append(1)

        agente.giro_svelto = finto_giro
        agente.chiede_il_vivo = lambda conf: agente.SVELTO_MINIMO
        agente.RADIO = asyncio.Lock()

    async def asyncTearDown(self):
        agente.giro_svelto = self.vero_giro
        agente.chiede_il_vivo = self.vero_chiede

    async def lancia_un_attimo(self, secondi=0.4):
        compito = asyncio.create_task(agente.ciclo_svelto(lambda: {"server": "x", "chiave": "y"}))
        await asyncio.sleep(secondi)
        compito.cancel()
        try:
            await compito
        except asyncio.CancelledError:
            pass

    async def test_con_la_radio_libera_il_giro_svelto_parte(self):
        await self.lancia_un_attimo()
        self.assertGreaterEqual(len(self.fatti), 1)

    async def test_con_la_radio_occupata_salta_invece_di_accodarsi(self):
        await agente.RADIO.acquire()
        try:
            await self.lancia_un_attimo()
        finally:
            agente.RADIO.release()
        self.assertEqual(self.fatti, [],
                         "si e' accodato: alla fine del giro lento partirebbe una raffica")


if __name__ == "__main__":
    unittest.main()


class ProveGuardano(unittest.IsolatedAsyncioTestCase):
    """Il giro svelto dice al giro lento che qualcuno sta guardando.

    **Nasce dal 03/12/2026.** Il proprietario ha acceso l'uscita 220 della
    Bluetti e l'app non ha segnalato niente per dodici minuti: a riposo la
    Bluetti si rilegge ogni dieci, e quel passo non si abbassa -- la radio
    accesa costa corrente alla batteria servizi tutta la notte.

    L'informazione c'era gia' e non la usava nessuno: `chiede_il_vivo` torna
    un passo quando qualcuno guarda e `None` quando no, quattro volte al
    minuto. `tocca_alla_bluetti` accetta `chiesta` da sempre, e nessuno gliela
    passava. Qui si uniscono i due capi.
    """

    async def asyncSetUp(self):
        self.vero_giro = agente.giro_svelto
        self.vero_chiede = agente.chiede_il_vivo

        async def finto_giro(conf, secondi_ascolto=5):
            pass

        agente.giro_svelto = finto_giro
        agente.RADIO = asyncio.Lock()
        agente._GUARDANO["quando"] = None

    async def asyncTearDown(self):
        agente.giro_svelto = self.vero_giro
        agente.chiede_il_vivo = self.vero_chiede
        agente._GUARDANO["quando"] = None

    async def lancia_un_attimo(self, secondi=0.3):
        compito = asyncio.create_task(
            agente.ciclo_svelto(lambda: {"server": "x", "chiave": "y"}))
        await asyncio.sleep(secondi)
        compito.cancel()
        try:
            await compito
        except asyncio.CancelledError:
            pass

    async def test_mentre_qualcuno_guarda_il_giro_lento_lo_sa(self):
        agente.chiede_il_vivo = lambda conf: agente.SVELTO_MINIMO
        await self.lancia_un_attimo()
        self.assertTrue(
            quando_bluetti.qualcuno_guarda(agente._GUARDANO["quando"],
                                           time.monotonic()),
            "il giro lento non sa che la pagina e' aperta")

    async def test_quando_nessuno_guarda_il_ricordo_si_cancella_subito(self):
        # `None` dal server vuol dire «nessuno guarda» -- il server aspetta
        # gia' novanta secondi prima di dirlo -- **oppure** che la rete e'
        # caduta. Non si distinguono, e si sbaglia verso il lento: in
        # entrambi i casi la Bluetti torna al suo passo.
        agente._GUARDANO["quando"] = time.monotonic()
        agente.chiede_il_vivo = lambda conf: None
        await self.lancia_un_attimo()
        self.assertIsNone(agente._GUARDANO["quando"],
                          "la radio resta sveglia con nessuno che guarda")


class ProveLaBluettiQuandoSiGuarda(unittest.IsolatedAsyncioTestCase):
    """Chi legge quel ricordo: il cancello della Bluetti."""

    def setUp(self):
        self.vero_tocca = agente.tocca_alla_bluetti
        self.chiesto = []

        def finto_tocca(**kw):
            self.chiesto.append(kw)
            return False          # non si legge: qui si guarda solo la domanda

        agente.tocca_alla_bluetti = finto_tocca
        agente._GUARDANO["quando"] = None

    def tearDown(self):
        agente.tocca_alla_bluetti = self.vero_tocca
        agente._GUARDANO["quando"] = None

    async def test_con_la_pagina_aperta_la_bluetti_e_chiesta(self):
        agente._GUARDANO["quando"] = time.monotonic()
        await agente.forse_la_bluetti({"minuti": 2}, None, 0)
        self.assertTrue(self.chiesto[0]["chiesta"],
                        "la pagina e' aperta e la Bluetti non viene chiesta")

    async def test_con_la_pagina_chiusa_non_e_chiesta(self):
        await agente.forse_la_bluetti({"minuti": 2}, None, 0)
        self.assertFalse(self.chiesto[0]["chiesta"],
                         "si legge la Bluetti anche se non guarda nessuno")

    async def test_un_ricordo_scaduto_non_la_chiede(self):
        agente._GUARDANO["quando"] = time.monotonic() - 600
        await agente.forse_la_bluetti({"minuti": 2}, None, 0)
        self.assertFalse(self.chiesto[0]["chiesta"],
                         "un ricordo di dieci minuti fa tiene la radio accesa")
