# Un giro cieco deve **dirlo**, non tacere.
#
# Dal 29/12/2026 alle 17:41 al 30/12 la scatoletta ha girato ventiquattro ore
# con la radio spenta. Ogni due minuti scriveva nel suo registro «nessun
# adattatore Bluetooth acceso», e ogni due minuti non mandava niente: un giro
# senza apparecchi non spedisce. La pagina ha potuto dire solo che i numeri
# erano vecchi, mai perche' -- e un numero vecchio, da solo, sembra sempre un
# po' colpa del caso.
#
# Due pretese: che si provi a riaccenderla da soli prima di arrendersi, e che
# un giro cieco mandi lo stesso un pacco che lo dichiara.
import asyncio
import sys
import unittest
from pathlib import Path

QUI = Path(__file__).resolve().parent
sys.path.insert(0, str(QUI.parent))

import agente  # noqa: E402
import collegamenti  # noqa: E402

RADIO_SPENTA = Exception(
    ("No powered Bluetooth adapters found. Turn on Bluetooth and try again.",
     "<BleakBluetoothNotAvailableReason.POWERED_OFF: 3>"))
ALTRO_GUAIO = TimeoutError("br-connection-canceled")
UN_TERMOMETRO = [{"id": "a", "nome": "bait tetto", "tipo": "termometro", "dati": {}}]

CONF = {"nome": "scatoletta", "server": "http://esempio", "chiave": "x"}


class Impalcatura(unittest.TestCase):
    """Il giro vero, con tutto quel che tocca la rete sostituito."""

    def setUp(self):
        self.spediti, self.incodati = [], []
        self.riaccensioni = 0
        self.giri_bluetooth = 0
        self._vero = {n: getattr(agente, n) for n in
                      ("giro_bluetooth", "giro_allarme", "leggi_blink", "spedisci",
                       "in_coda", "svuota_coda")}
        self._riaccendi = collegamenti.riaccendi_radio

        async def niente_blink(conf):
            return []
        agente.giro_allarme = lambda conf: []
        agente.leggi_blink = niente_blink
        agente.spedisci = lambda conf, pacco: (self.spediti.append(pacco), {"ok": True})[1]
        agente.in_coda = lambda pacco: self.incodati.append(pacco)
        agente.svuota_coda = lambda conf: 0
        agente.dimentica_radio()

    def tearDown(self):
        for n, f in self._vero.items():
            setattr(agente, n, f)
        collegamenti.riaccendi_radio = self._riaccendi
        agente.dimentica_radio()

    def radio(self, riesce):
        def riaccendi(esegui=None):
            self.riaccensioni += 1
            return riesce
        collegamenti.riaccendi_radio = riaccendi

    def bluetooth(self, *esiti):
        """Un esito per chiamata: una lista di apparecchi, o un'eccezione."""
        coda = list(esiti)

        async def giro(conf):
            self.giri_bluetooth += 1
            e = coda.pop(0) if coda else []
            if isinstance(e, BaseException):
                raise e
            return e
        agente.giro_bluetooth = giro


class ProveRiaccensione(Impalcatura):
    def test_con_la_radio_spenta_si_prova_a_riaccenderla_e_si_rifa_il_giro(self):
        self.radio(riesce=True)
        self.bluetooth(RADIO_SPENTA, UN_TERMOMETRO)
        asyncio.run(agente.un_giro(CONF))
        self.assertEqual(self.riaccensioni, 1)
        self.assertEqual(self.giri_bluetooth, 2, 'riaccesa, il giro si rifa subito')
        self.assertEqual(len(self.spediti), 1)
        self.assertEqual([a["nome"] for a in self.spediti[0]["apparecchi"]], ["bait tetto"])

    def test_riaccesa_non_si_dichiara_nessun_guaio(self):
        # Il guasto e' durato due minuti e si e' chiuso da se': non c'e' niente
        # da scrivere in pagina.
        self.radio(riesce=True)
        self.bluetooth(RADIO_SPENTA, UN_TERMOMETRO)
        asyncio.run(agente.un_giro(CONF))
        self.assertIsNone(self.spediti[0].get("radio"))

    def test_un_altro_guaio_non_chiama_la_riaccensione(self):
        # Un apparecchio che non risponde non si cura spegnendo e riaccendendo
        # la radio: si ritenta il giro dopo, come sempre.
        self.radio(riesce=True)
        self.bluetooth(ALTRO_GUAIO)
        asyncio.run(agente.un_giro(CONF))
        self.assertEqual(self.riaccensioni, 0)
        self.assertEqual(self.spediti, [], 'niente da mandare, e nessun guaio da dichiarare')


class ProveGiroCieco(Impalcatura):
    def test_se_non_si_riaccende_il_pacco_parte_lo_stesso_e_lo_dice(self):
        self.radio(riesce=False)
        self.bluetooth(RADIO_SPENTA)
        asyncio.run(agente.un_giro(CONF))
        self.assertEqual(len(self.spediti), 1, 'ventiquattro ore di silenzio: mai piu')
        pacco = self.spediti[0]
        self.assertEqual(pacco["apparecchi"], [])
        self.assertIs(pacco["radio"]["accesa"], False)
        self.assertTrue(pacco["radio"]["dal"], 'senza l\u2019ora, la pagina non puo dire da quando')
        self.assertIs(pacco["radio"]["riaccesa"], False)

    def test_il_da_quando_resta_quello_della_prima_volta(self):
        # Se a ogni giro si riscrivesse «spenta da adesso», la pagina direbbe
        # per sempre «da due minuti» e il guasto sembrerebbe appena nato.
        self.radio(riesce=False)
        self.bluetooth(RADIO_SPENTA, RADIO_SPENTA, RADIO_SPENTA)
        asyncio.run(agente.un_giro(CONF))
        asyncio.run(agente.un_giro(CONF))
        asyncio.run(agente.un_giro(CONF))
        dal = [p["radio"]["dal"] for p in self.spediti]
        self.assertEqual(len(set(dal)), 1, f'il «dal» si e spostato: {dal}')

    def test_si_riprova_a_riaccendere_a_ogni_giro(self):
        # Costa un comando. E se nel frattempo qualcuno ha riavviato la
        # scatoletta o riacceso il Bluetooth, il giro dopo riparte da solo.
        self.radio(riesce=False)
        self.bluetooth(RADIO_SPENTA, RADIO_SPENTA)
        asyncio.run(agente.un_giro(CONF))
        asyncio.run(agente.un_giro(CONF))
        self.assertEqual(self.riaccensioni, 2)

    def test_quando_torna_su_non_si_dichiara_piu_niente(self):
        self.radio(riesce=False)
        self.bluetooth(RADIO_SPENTA)
        asyncio.run(agente.un_giro(CONF))
        self.radio(riesce=True)
        self.bluetooth(UN_TERMOMETRO)
        asyncio.run(agente.un_giro(CONF))
        self.assertIsNone(self.spediti[1].get("radio"))

    def test_un_giro_cieco_che_non_parte_finisce_in_tasca(self):
        # Senza rete il pacco va in coda come gli altri: il guaio si racconta
        # quando la rete torna, non si butta.
        self.radio(riesce=False)
        self.bluetooth(RADIO_SPENTA)
        agente.spedisci = lambda conf, pacco: None
        asyncio.run(agente.un_giro(CONF))
        self.assertEqual(len(self.incodati), 1)
        self.assertIs(self.incodati[0]["radio"]["accesa"], False)


class ProveGiroNormale(Impalcatura):
    def test_un_giro_che_legge_non_parla_di_radio(self):
        self.radio(riesce=True)
        self.bluetooth(UN_TERMOMETRO)
        asyncio.run(agente.un_giro(CONF))
        self.assertEqual(self.riaccensioni, 0)
        self.assertIsNone(self.spediti[0].get("radio"))


if __name__ == "__main__":
    unittest.main()
