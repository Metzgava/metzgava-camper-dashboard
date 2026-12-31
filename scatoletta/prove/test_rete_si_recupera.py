"""La scatoletta si accorge di essere senza rete, e prova a tornarci.

Il 31/12/2026 ha perso il Wi-Fi alle 03:04 e l'ha ripreso **nove ore dopo**,
quando il proprietario e' andato in camper a staccarle la corrente. Per tutte
e nove ha letto benissimo: 268 pacchi messi da parte, uno ogni due minuti.
Non era rotta -- era sola. Nessuno riprovava ad attaccarla, e lei non sapeva
di doverlo fare.

**La coda e' il sintomo gia' pronto.** Un giro che finisce in tasca invece che
sul server dice esattamente «non ho rete». Contarli di fila e' tutto cio' che
serve per accorgersene.

**Due paletti.** Riagganciare troppo presto rompe un giro buono per una buca
di rete di trenta secondi, quindi si aspetta qualche giro. E riavviare in
ciclo e' peggio del guasto -- una scatoletta che riparte ogni venti minuti non
legge mai niente -- quindi dopo un riavvio si sta buoni per ore, e il
riavvio e' l'ultima spiaggia, non la prima.
"""
import time
import unittest

import rete


class QuandoAgire(unittest.TestCase):
    def test_un_giro_a_vuoto_non_e_un_guasto(self):
        # Una buca di rete capita: il pacco e' in tasca, lo manda dopo.
        self.assertIsNone(rete.cosa_fare(1))
        self.assertIsNone(rete.cosa_fare(2))

    def test_dopo_qualche_giro_riattacca_il_wifi(self):
        self.assertEqual(rete.cosa_fare(rete.SOGLIA_RIAGGANCIO), "riaggancia")
        self.assertEqual(rete.cosa_fare(rete.SOGLIA_RIAGGANCIO + 1), "riaggancia")

    def test_se_non_basta_riavvia(self):
        self.assertEqual(rete.cosa_fare(rete.SOGLIA_RIAVVIO), "riavvia")

    def test_la_soglia_del_riavvio_sta_molto_dopo_laltra(self):
        # Il riavvio costa: butta via la lettura in corso e il registro.
        self.assertGreater(rete.SOGLIA_RIAVVIO, rete.SOGLIA_RIAGGANCIO * 2)

    def test_dopo_un_riavvio_recente_non_ne_fa_un_altro(self):
        # Il guasto del 31/12 non si curava col riavvio del sistema: se la
        # rete non c'e' (router spento, camper fuori portata), riavviare in
        # ciclo la rende cieca per sempre.
        poco_fa = time.time() - 600
        self.assertEqual(rete.cosa_fare(rete.SOGLIA_RIAVVIO, ultimo_riavvio=poco_fa),
                         "riaggancia")

    def test_passate_le_ore_di_riposo_puo_riavviare_ancora(self):
        vecchio = time.time() - (rete.RIPOSO_ORE + 1) * 3600
        self.assertEqual(rete.cosa_fare(rete.SOGLIA_RIAVVIO, ultimo_riavvio=vecchio),
                         "riavvia")

    def test_quando_spedisce_non_si_fa_niente(self):
        self.assertIsNone(rete.cosa_fare(0))


class Riaggancio(unittest.TestCase):
    def test_stacca_e_riattacca_la_scheda(self):
        dati = []

        def finto(comando):
            dati.append(comando)
            return True

        self.assertTrue(rete.riaggancia(esegui=finto))
        tutto = " | ".join(" ".join(c) for c in dati)
        self.assertIn("wlan0", tutto)
        self.assertIn("connect", tutto)

    def test_se_il_comando_non_passa_lo_dice(self):
        # Senza il permesso (`nmcli` chiede l'autorizzazione) non si finge
        # riuscito: il server deve poterlo sapere.
        self.assertFalse(rete.riaggancia(esegui=lambda c: False))

    def test_nessuna_credenziale_nel_codice(self):
        # I comandi passano da `sudo -n`: o il permesso c'e' gia', o si
        # rinuncia. Niente che possa battere una credenziale al posto suo.
        sorgente = open("rete.py", encoding="utf-8").read()
        for brutto in ("sudo -S", '"-S"', "askpass", "sshpass", "passwd ="):
            self.assertNotIn(brutto, sorgente,
                             f"in rete.py compare {brutto!r}: le credenziali non stanno nel codice")


class Riavvio(unittest.TestCase):
    def test_scrive_la_traccia_prima_di_riavviare(self):
        # Il registro e' volatile (`Storage=volatile`): il riavvio che cura il
        # guasto ne cancella la prova. L'unica memoria e' un file su disco, e
        # va scritto **prima**, non dopo.
        ordine = []
        rete.riavvia("senza rete da 30 minuti",
                     esegui=lambda c: ordine.append("riavvio") or True,
                     scrivi=lambda t: ordine.append("traccia"))
        self.assertEqual(ordine, ["traccia", "riavvio"])

    def test_la_traccia_dice_quando_e_perche(self):
        scritte = []
        rete.riavvia("senza rete da 30 minuti", esegui=lambda c: True,
                     scrivi=scritte.append)
        testo = scritte[0]
        self.assertIn("senza rete da 30 minuti", testo)
        self.assertRegex(testo, r"20\d\d-\d\d-\d\d")

    def test_se_il_riavvio_non_passa_lo_dice(self):
        self.assertFalse(rete.riavvia("x", esegui=lambda c: False, scrivi=lambda t: None))


class CosaDireAlServer(unittest.TestCase):
    def test_tornata_dopo_il_silenzio_lo_dichiara(self):
        blocco = rete.da_dichiarare(giri_a_vuoto=200, fatto="riaggancio",
                                    da="2026-12-31T03:04:00+0100")
        self.assertEqual(blocco["giri"], 200)
        self.assertEqual(blocco["fatto"], "riaggancio")
        self.assertEqual(blocco["da"], "2026-12-31T03:04:00+0100")

    def test_senza_il_momento_dichiara_lo_stesso(self):
        # Meglio «duecento giri persi» che niente: il numero e' un fatto.
        blocco = rete.da_dichiarare(giri_a_vuoto=200, fatto=None, da=None)
        self.assertEqual(blocco["giri"], 200)
        self.assertIsNone(blocco["da"])

    def test_se_non_e_mancato_niente_non_dichiara(self):
        self.assertIsNone(rete.da_dichiarare(giri_a_vuoto=0, fatto=None))
        self.assertIsNone(rete.da_dichiarare(giri_a_vuoto=1, fatto=None))


if __name__ == "__main__":
    unittest.main()


class IlPermessoEIlComandoNonDivergono(unittest.TestCase):
    """Ogni comando che `rete.py` da' deve stare nel file dei permessi.

    E' la divergenza che rompe tutto in silenzio: si cambia un comando qui,
    il permesso resta quello di prima, `sudo -n` lo rifiuta e la scatoletta
    torna a non potersi curare -- esattamente come prima di tutto questo
    lavoro, ma con l'aria di funzionare.
    """

    def comandi_dati(self):
        dati = []
        rete.riaggancia(esegui=lambda c: dati.append(c) or True)
        rete.riavvia("prova", esegui=lambda c: dati.append(c) or True,
                     scrivi=lambda t: None)
        return dati

    def test_ogni_comando_e_autorizzato(self):
        permessi = open("permessi-rete.sudoers", encoding="utf-8").read()
        for comando in self.comandi_dati():
            # `sudo -n` non fa parte della riga del permesso: si confronta
            # quello che viene eseguito come root.
            riga = " ".join(comando[2:])
            self.assertIn(riga, permessi,
                          f"«{riga}» non e' fra i permessi: sudo lo rifiutera'")

    def test_i_percorsi_sono_assoluti(self):
        # sudoers confronta il percorso: `reboot` qui e' un link a systemctl,
        # e lasciarlo risolvere a sudo e' un modo di non combaciare mai.
        for comando in self.comandi_dati():
            self.assertTrue(comando[2].startswith("/"),
                            f"{comando[2]} non e' un percorso assoluto")

    def test_niente_comandi_in_bianco(self):
        # Un permesso su `nmcli` intero lascerebbe leggere le chiavi delle
        # reti salvate; su `systemctl` intero, fare qualunque cosa.
        permessi = open("permessi-rete.sudoers", encoding="utf-8").read()
        for riga in permessi.splitlines():
            if riga.startswith("#") or not riga.strip():
                continue
            comando = riga.split("NOPASSWD:")[1].strip()
            self.assertGreater(len(comando.split()), 1,
                               f"«{comando}» e' un permesso troppo largo")
