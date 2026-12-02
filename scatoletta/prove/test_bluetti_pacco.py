# La lettura della Bluetti via radio, e il pacco che ne esce.
#
# Piano: docs/superpowers/plans/2026-11-28-bluetti-via-bluetooth.md
#
# La radio non si tocca: il cliente BLE si passa da fuori (`apri`), e qui
# dentro e' finto. Si provano le due cose che si possono sbagliare senza
# accorgersene -- la forma del pacco e il comportamento quando il
# collegamento va storto -- piu' la trama MODBUS, che finora viveva solo
# dentro la sonda.
import asyncio
import unittest

import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import agente
import bluetti_registri


IND = "90:70:69:35:76:F2"
NOME = "EL3002605110301917"
# Quel che `leggi_registri` restituisce in erogazione, il 02/12/2026.
LETTO = {"carica": 69, "entra_w": 0, "esce_w": 1207, "stato": 1,
         "dati": {"minuti": 102, "volt_pacco": 96.2, "watt_batteria": 1281,
                  "flusso_w": 1127, "rete_v": 240}}


class ProveLaTrama(unittest.TestCase):
    """La trama MODBUS, che prima stava solo dentro la sonda."""

    def test_la_domanda_ha_la_forma_che_la_bluetti_capisce(self):
        # Letta dal vivo: unita' 1, funzione 3, indirizzo e quantita' a due
        # byte ciascuno con il byte alto per primo, poi il CRC al contrario.
        d = bluetti_registri.comando_leggi(140, 20)
        self.assertEqual(d[:6], bytes([1, 3, 0, 140, 0, 20]))
        self.assertEqual(len(d), 8)

    def test_il_crc_sta_in_coda_col_byte_basso_per_primo(self):
        d = bluetti_registri.comando_leggi(100, 20)
        self.assertEqual(bluetti_registri.crc16(d[:6]) & 0xFF, d[6])
        self.assertEqual((bluetti_registri.crc16(d[:6]) >> 8) & 0xFF, d[7])

    def test_dalla_risposta_ai_valori(self):
        # Due registri: 0x0102 e 0x0304.
        risposta = bytes([1, 3, 4, 0x01, 0x02, 0x03, 0x04, 0, 0])
        self.assertEqual(bluetti_registri.valori_dalla_risposta(risposta),
                         [0x0102, 0x0304])

    def test_una_risposta_che_non_e_una_lettura_si_rifiuta(self):
        # La Bluetti risponde anche con gli errori, e un errore letto come
        # valori darebbe numeri plausibili e falsi.
        for roba in (b"", b"\x01", bytes([1, 0x83, 2, 0xC0, 0xF1])):
            self.assertIsNone(bluetti_registri.valori_dalla_risposta(roba))

    def test_i_valori_si_mettono_al_loro_posto(self):
        d = bluetti_registri.in_dizionario(140, [1733, 0, 0, 0])
        self.assertEqual(d[140], 1733)
        self.assertEqual(d[143], 0)
        self.assertEqual(len(d), 4)


class ProveIlPacco(unittest.TestCase):

    def test_il_pacco_ha_tipo_e_nome_anche_dentro_dati(self):
        # Lezione del 19/11: nell'istantanea il server conserva soltanto
        # `dati`, e l'istantanea e' quel che la pagina mostra nel riquadro
        # «adesso». Un `tipo` scritto solo accanto non arriva mai in pagina.
        p = agente.pacco_bluetti(LETTO, IND, NOME)
        self.assertEqual(p["tipo"], "bluetti_bt")
        self.assertEqual(p["dati"]["tipo"], "bluetti_bt")
        self.assertEqual(p["dati"]["nome"], NOME)

    def test_i_tre_numeri_stanno_anche_dentro_dati(self):
        # **Il server, nell'istantanea, conserva soltanto `dati`** -- le
        # `misure` finiscono nello storico, in un'altra tabella. Un numero
        # scritto solo fra le misure non arriva mai nel riquadro «adesso»,
        # ed e' la stessa lezione del 19/11 che vale per `tipo` e `nome`,
        # qui applicata ai valori.
        #
        # Senza questa riga la pagina avrebbe continuato a non mostrare
        # niente, cioe' il difetto che questo lavoro ripara.
        d = agente.pacco_bluetti(LETTO, IND, NOME)["dati"]
        self.assertEqual(d["bt_carica"], 69)
        self.assertEqual(d["bt_esce_w"], 1207)
        self.assertEqual(d["bt_entra_w"], 0)

    def test_nelle_misure_vanno_solo_le_tre_verificate(self):
        misure = agente.pacco_bluetti(LETTO, IND, NOME)["misure"]
        self.assertEqual(set(misure), {"bt_carica", "bt_entra_w", "bt_esce_w"})
        self.assertEqual(misure["bt_esce_w"], 1207)

    def test_lo_stato_e_i_probabili_restano_fuori_dalle_misure(self):
        # `stato` e' un codice 0/1/2: di «eroga» non si fa la media. E i
        # registri probabili non devono entrare in nessun conto.
        p = agente.pacco_bluetti(LETTO, IND, NOME)
        for k in ("stato", "minuti", "volt_pacco", "watt_batteria", "flusso_w"):
            self.assertNotIn(k, p["misure"])
            self.assertIn(k, p["dati"])

    def test_l_identificativo_non_cambia_fra_un_giro_e_l_altro(self):
        # E' la chiave primaria di `istantanee`: se cambiasse, ogni giro
        # creerebbe una riga nuova invece di aggiornare la sua, e lo storico
        # diventerebbe un elenco di apparecchi inesistenti.
        a = agente.pacco_bluetti(LETTO, IND, NOME)["id"]
        b = agente.pacco_bluetti({**LETTO, "carica": 50}, IND, NOME)["id"]
        self.assertEqual(a, b)

    def test_l_identificativo_non_si_confonde_con_quello_del_cloud(self):
        # Il cloud scrive la Bluetti in `istantanee` con il suo numero di
        # serie. Se usassimo la stessa chiave, le due letture si
        # sovrascriverebbero a vicenda -- due fonti sopra lo stesso numero,
        # cioe' il guasto peggiore che la pagina possa avere.
        self.assertIn("bt", agente.pacco_bluetti(LETTO, IND, NOME)["id"])


class ProveLaLetturaViaRadio(unittest.TestCase):

    def setUp(self):
        self.staccati = []
        agente.collegamenti.stacca = lambda i, esegui=None: self.staccati.append(i)

    def test_un_collegamento_rifiutato_non_fa_morire_il_giro(self):
        # L'app del telefono l'ha presa, oppure e' uscita di portata. Il giro
        # deve continuare con gli altri apparecchi.
        async def apri_che_rifiuta(_indirizzo):
            raise OSError("le risorse non sono disponibili")
        letto = asyncio.run(agente.leggi_bluetti({}, IND, apri_che_rifiuta))
        self.assertIsNone(letto)

    def test_un_collegamento_rifiutato_non_lascia_niente_appeso(self):
        # **La prova che vale piu' di tutte.** Un collegamento lasciato
        # aperto zittisce la Bluetti per tutti, e dal 21 al 28 novembre e'
        # costato sette giorni di silenzio. Qui si legge ogni due minuti,
        # cioe' quindici volte piu' occasioni di sbagliare.
        async def apri_che_rifiuta(_indirizzo):
            raise OSError("niente da fare")
        asyncio.run(agente.leggi_bluetti({}, IND, apri_che_rifiuta))
        self.assertIn(IND, self.staccati)

    def test_una_lettura_riuscita_torna_il_record(self):
        async def apri_finto(_indirizzo):
            return ClienteFinto()
        letto = asyncio.run(agente.leggi_bluetti({}, IND, apri_finto))
        self.assertEqual(letto["esce_w"], 1207)
        self.assertEqual(letto["carica"], 69)

    def test_anche_una_lettura_riuscita_si_stacca(self):
        async def apri_finto(_indirizzo):
            return ClienteFinto()
        asyncio.run(agente.leggi_bluetti({}, IND, apri_finto))
        self.assertIn(IND, self.staccati)

    def test_se_i_blocchi_non_rispondono_non_si_inventa_un_record(self):
        async def apri_muto(_indirizzo):
            return ClienteFinto(muto=True)
        self.assertIsNone(asyncio.run(agente.leggi_bluetti({}, IND, apri_muto)))


class ClienteFinto:
    """Un apparecchio che risponde come la Bluetti del 02/12/2026."""

    RISPOSTE = {
        100: [962, 1281, 69, 2, 102, 102, 0, 1, 1, 0,
              19525, 12339, 48, 0, 0, 0, 38109, 36012, 606, 0],
        140: [0, 0, 1207, 0, 0, 0, 0, 0, 1127, 0,
              1, 0, 240, 0, 166, 0, 242, 0, 0, 0],
        160: [0, 1, 0, 0, 0, 0, 0, 34250, 0, 230,
              5000, 32, 0, 0, 0, 0, 0, 0, 0, 0],
    }

    def __init__(self, muto=False):
        self.muto = muto
        self.chiuso = False

    async def chiedi(self, inizio, quanti):
        if self.muto:
            return None
        return self.RISPOSTE.get(inizio)

    async def chiudi(self):
        self.chiuso = True


if __name__ == "__main__":
    unittest.main()
