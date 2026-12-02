# Dai registri della Bluetti ai tre numeri verificati.
#
# Piano: docs/superpowers/plans/2026-11-28-bluetti-via-bluetooth.md
# Disegno: docs/superpowers/specs/2026-11-28-bluetti-via-bluetooth-design.md
#
# Le prove sono **fotografie vere**, prese il 28/11/2026 confrontando ogni
# registro con quel che l'app della Bluetti diceva nello stesso minuto. Un
# registro che vale zero a riposo e il numero giusto sotto carico e'
# identificato; uno che coincide una volta sola e' un caso.
#
# Perche' serve: il 02/12/2026 la Bluetti erogava **1207 W** -- lo dicevano la
# sua app e i suoi registri -- e la pagina non mostrava niente, perche' quel
# numero lo legge dal cloud di Bluetti e il cloud non manda
# `ACLoadAllTotalPower` per questo apparecchio. Letti dalla scatoletta, quei
# watt ci sono.
import unittest

import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import bluetti_registri


# Le tre fotografie, con la loro ora. Gli zeri non ci sono perche' lo
# strumento non li stampa: e' il fatto da cui dipende meta' di questo file.
RIPOSO = {1: 769, 100: 1024, 101: 4, 102: 100, 104: 39250, 152: 226,
          167: 32000, 169: 230, 170: 5000, 171: 32, 188: 2}
CARICA = {100: 1023, 101: 566, 102: 90, 104: 32, 142: 0, 146: 646,
          148: 64909, 149: 65535, 152: 230, 161: 2, 167: 32500}
EROGA = {100: 948, 101: 1986, 102: 88, 104: 83, 142: 1733, 146: 0,
         148: 1708, 152: 231, 161: 1, 167: 32670}


class ProveLeggiRegistri(unittest.TestCase):

    def test_a_riposo_entra_ed_esce_sono_zero(self):
        # Il registro che non compare vale zero: lo strumento gli zeri non li
        # stampa. Un `None` qui direbbe «non so», che e' un'altra affermazione.
        letto = bluetti_registri.leggi_registri(RIPOSO)
        self.assertEqual(letto["entra_w"], 0)
        self.assertEqual(letto["esce_w"], 0)
        self.assertEqual(letto["carica"], 100)

    def test_in_carica_i_watt_sono_quelli_dell_app(self):
        letto = bluetti_registri.leggi_registri(CARICA)
        self.assertEqual(letto["entra_w"], 646)   # app: 647
        self.assertEqual(letto["esce_w"], 0)
        self.assertEqual(letto["carica"], 90)
        self.assertEqual(letto["stato"], 2)

    def test_in_erogazione_il_flusso_alto_manca_e_non_fa_un_numero_gigante(self):
        # In erogazione `[149]` non compare: vale zero. Comporlo male darebbe
        # 0xFFFF06AC watt, cioe' quattro miliardi.
        letto = bluetti_registri.leggi_registri(EROGA)
        self.assertEqual(letto["esce_w"], 1733)
        self.assertLess(abs(letto["dati"]["flusso_w"]), 3000)
        self.assertGreater(letto["dati"]["flusso_w"], 0)   # positivo: esce

    def test_in_carica_il_flusso_ha_il_segno_negativo(self):
        # [148]=64909 con [149]=65535 e' -627 a 32 bit.
        self.assertEqual(
            bluetti_registri.leggi_registri(CARICA)["dati"]["flusso_w"], -627)

    def test_il_registro_148_non_fa_da_controprova(self):
        # Il disegno lo dava per «lo stesso flusso visto dall'altro lato» e
        # ne faceva un controllo su `[142]`. Tre campioni veri dicono di no:
        # 1708 su 1733 (98,6%), 1127 su 1207 (93,4%), 259 su 454 (57,0%).
        # Non e' una perdita fissa ne' una percentuale fissa.
        #
        # Una contro-prova che non concorda sul 43% di una lettura che l'app
        # conferma non e' un controllo: e' un generatore di falsi allarmi, e
        # farebbe diffidare di un numero giusto. Resta un registro non
        # identificato, e si dice cosi'.
        letto = bluetti_registri.leggi_registri(EROGA)
        self.assertNotIn("concorda", letto)
        self.assertIn("flusso_w", letto["dati"])

    def test_un_blocco_che_non_risponde_non_diventa_uno_zero(self):
        # Se del blocco 140 non torna **niente**, «esce 0» sarebbe
        # un'invenzione: non si sa. E' l'errore nella direzione che
        # tranquillizza, quello che questo progetto considera il peggiore.
        self.assertIsNone(bluetti_registri.leggi_registri({102: 90, 161: 1}))

    def test_ma_un_blocco_che_risponde_con_gli_zeri_si_legge(self):
        # La distinzione che regge le due prove qui sopra: a riposo il blocco
        # 140 risponde -- c'e' `[152]` -- e i registri assenti sono zeri. Il
        # piano diceva «None quando mancano [142] e [146]», e avrebbe reso
        # illeggibile proprio la fotografia a riposo.
        letto = bluetti_registri.leggi_registri({102: 55, 152: 230})
        self.assertIsNotNone(letto)
        self.assertEqual(letto["entra_w"], 0)
        self.assertEqual(letto["esce_w"], 0)

    def test_senza_la_carica_non_si_legge_niente(self):
        self.assertIsNone(bluetti_registri.leggi_registri({142: 100, 146: 0}))

    def test_una_carica_fuori_scala_rifiuta_la_lettura(self):
        # Un blocco letto storto da' numeri plausibili in posti sbagliati:
        # 0-100 e' l'unico controllo gratuito che abbiamo.
        self.assertIsNone(bluetti_registri.leggi_registri({**CARICA, 102: 227}))

    def test_i_registri_probabili_viaggiano_ma_non_fra_le_misure(self):
        letto = bluetti_registri.leggi_registri(EROGA)
        for chiave in ("minuti", "volt_pacco", "watt_batteria", "flusso_w"):
            self.assertIn(chiave, letto["dati"])
        self.assertNotIn("minuti", letto)

    def test_niente_o_spazzatura_non_fanno_esplodere_niente(self):
        for roba in (None, {}, {"non": "un registro"}):
            self.assertIsNone(bluetti_registri.leggi_registri(roba))


if __name__ == "__main__":
    unittest.main()
