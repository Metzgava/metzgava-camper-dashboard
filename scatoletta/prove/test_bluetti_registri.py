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

    def test_la_controprova_regge_anche_la_fotografia_del_due_dicembre(self):
        # **La prova che ha corretto la soglia.** Il 02/12/2026 la Bluetti
        # erogava 1207 W -- confermati dalla sua app -- con [148]=1127: 80 W
        # di scarto, cioe' il 6,6%. Con i 30 W assoluti del piano, presi dai
        # soli dati del 28/11 (scarti di 19 e 25 W), la contro-prova avrebbe
        # detto «non concorda» su una lettura perfetta, a ogni giro.
        due_dicembre = {100: 962, 101: 1281, 102: 69, 103: 2, 104: 102,
                        142: 1207, 148: 1127, 150: 1, 152: 240, 161: 1}
        letto = bluetti_registri.leggi_registri(due_dicembre)
        self.assertEqual(letto["esce_w"], 1207)
        self.assertTrue(letto["concorda"], "80 W su 1207 non sono un disaccordo")

    def test_un_verso_rovesciato_la_controprova_lo_prende_ancora(self):
        # La soglia piu' larga non deve diventare una soglia che passa tutto:
        # un segno al contrario resta un disaccordo.
        rovescio = {102: 69, 142: 1207, 148: 64409, 149: 65535, 152: 240}
        self.assertFalse(bluetti_registri.leggi_registri(rovescio)["concorda"])

    def test_la_controprova_concorda_entro_la_tolleranza(self):
        for fotografia in (CARICA, EROGA):
            self.assertTrue(bluetti_registri.leggi_registri(fotografia)["concorda"])

    def test_un_disaccordo_si_scrive_e_non_blocca(self):
        # **Il vincolo globale del piano.** Anche quando non concorda, i watt
        # verificati escono lo stesso: di `[148]` non conosciamo con certezza
        # ne' l'ordine delle parole ne' il verso del segno, e un «nessun
        # dato» silenzioso causato da una nostra ipotesi sbagliata sarebbe
        # peggio di un numero con un'avvertenza.
        storto = {**EROGA, 148: 1}
        letto = bluetti_registri.leggi_registri(storto)
        self.assertFalse(letto["concorda"])
        self.assertEqual(letto["esce_w"], 1733)

    def test_senza_controprova_concorda_e_none_non_false(self):
        # `False` vorrebbe dire «ho controllato e non torna». Qui non si e'
        # potuto controllare, ed e' un'altra cosa.
        self.assertIsNone(
            bluetti_registri.leggi_registri({102: 90, 142: 100})["concorda"])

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
