"""L'agente conta i giri a vuoto e, dopo un po', prova a rimediare.

Le soglie e le regole stanno in `rete.py` e hanno le loro prove. Qui si prova
l'innesto: che il contatore salga quando il pacco finisce in tasca, che si
azzeri quando parte, che l'azione venga davvero chiesta, e che la
dichiarazione per il server viaggi **solo** sul pacco vivo -- se finisse anche
in tasca, al ritorno ne arriverebbero duecento uguali.
"""
import unittest
import asyncio

import agente
import rete


def un_giro(conf):
    return asyncio.get_event_loop().run_until_complete(agente.un_giro(conf))


class Innesto(unittest.TestCase):
    def setUp(self):
        self.conf = {"server": "http://finto", "chiave": "x", "apparecchi": []}
        self.spediti, self.in_tasca, self.chiesto = [], [], []
        self._veri = (agente.giro_bluetooth, agente.giro_allarme, agente.leggi_blink,
                      agente.spedisci, agente.in_coda, agente.svuota_coda,
                      rete.cosa_fare, rete.riaggancia, rete.riavvia,
                      rete.quando_ultimo_riavvio)
        agente.giro_bluetooth = self._finto_bluetooth
        agente.giro_allarme = lambda *a, **k: []
        agente.leggi_blink = self._niente
        agente.in_coda = self.in_tasca.append
        agente.svuota_coda = lambda conf: 0
        rete.quando_ultimo_riavvio = lambda *a, **k: None
        rete.riaggancia = lambda *a, **k: self.chiesto.append("riaggancia") or True
        rete.riavvia = lambda motivo, *a, **k: self.chiesto.append("riavvia") or True
        agente.dimentica_radio()
        agente.dimentica_rete()

    def tearDown(self):
        (agente.giro_bluetooth, agente.giro_allarme, agente.leggi_blink,
         agente.spedisci, agente.in_coda, agente.svuota_coda,
         rete.cosa_fare, rete.riaggancia, rete.riavvia,
         rete.quando_ultimo_riavvio) = self._veri
        agente.dimentica_radio()
        agente.dimentica_rete()

    async def _finto_bluetooth(self, conf):
        return [{"id": "t", "nome": "bait esterno", "tipo": "termometro",
                 "dati": {"temperatura": 4.5}, "misure": {"temperatura": 4.5}}]

    async def _niente(self, conf):
        return []

    def _muto(self, conf, pacco):
        self.spediti.append(pacco)
        return None

    def _passa(self, conf, pacco):
        self.spediti.append(pacco)
        return {"ok": True}

    def test_il_contatore_sale_a_ogni_giro_perso(self):
        agente.spedisci = self._muto
        for atteso in (1, 2, 3):
            un_giro(self.conf)
            self.assertEqual(agente.giri_a_vuoto(), atteso)

    def test_e_si_azzera_appena_parte(self):
        agente.spedisci = self._muto
        un_giro(self.conf); un_giro(self.conf)
        agente.spedisci = self._passa
        un_giro(self.conf)
        self.assertEqual(agente.giri_a_vuoto(), 0)

    def test_dopo_la_soglia_chiede_il_riaggancio(self):
        agente.spedisci = self._muto
        for _ in range(rete.SOGLIA_RIAGGANCIO):
            un_giro(self.conf)
        self.assertIn("riaggancia", self.chiesto)

    def test_molto_dopo_riavvia(self):
        agente.spedisci = self._muto
        for _ in range(rete.SOGLIA_RIAVVIO):
            un_giro(self.conf)
        self.assertIn("riavvia", self.chiesto)

    def test_un_giro_solo_non_tocca_niente(self):
        agente.spedisci = self._muto
        un_giro(self.conf)
        self.assertEqual(self.chiesto, [])

    def test_la_dichiarazione_viaggia_sul_pacco_vivo(self):
        agente.spedisci = self._muto
        for _ in range(rete.SOGLIA_RIAGGANCIO + 1):
            un_giro(self.conf)
        agente.spedisci = self._passa
        un_giro(self.conf)
        vivo = self.spediti[-1]
        self.assertIn("rete", vivo, "al ritorno non dice niente del silenzio")
        self.assertGreaterEqual(vivo["rete"]["giri"], rete.SOGLIA_RIAGGANCIO)

    def test_ma_non_finisce_in_tasca(self):
        # Se ci finisse, al ritorno il server riceverebbe duecento
        # dichiarazioni identiche e il registro sarebbe illeggibile.
        agente.spedisci = self._muto
        for _ in range(rete.SOGLIA_RIAGGANCIO + 2):
            un_giro(self.conf)
        for pacco in self.in_tasca:
            self.assertNotIn("rete", pacco)

    def test_quando_tutto_va_non_dichiara_niente(self):
        agente.spedisci = self._passa
        un_giro(self.conf)
        self.assertNotIn("rete", self.spediti[-1])


if __name__ == "__main__":
    unittest.main()
