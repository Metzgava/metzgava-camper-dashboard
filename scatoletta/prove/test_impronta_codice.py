"""L'impronta del codice che gira in camper.

**Nasce dal 02/12/2026.** Per cinque ore ho cercato un guasto in produzione,
nel cloud di Bluetti e nelle regole di scelta della fonte. Non era li': la
copia di `agente.py` sulla scatoletta era stata fotografata **cinque minuti
prima** della correzione che serviva. Leggeva la Bluetti benissimo e mandava i
tre numeri solo nello storico, mai nell'istantanea -- e la pagina «adesso»
legge solo l'istantanea.

Nessuna parte del sistema sapeva dirlo. Le prove erano verdi, il commit era in
produzione, la pagina rispondeva, la scatoletta consegnava «dati di adesso».
Tutto vero, e il camper girava codice di sette ore prima.

Questa e' la riparazione: la scatoletta dichiara **l'impronta del codice che
sta eseguendo**, e il server la confronta con quella che si aspetta.

**Solo i file che l'agente esegue davvero.** `installa.sh` e
`aggiungi-rete.sh` stanno sulla scheda ma non producono nessun numero:
metterli dentro vorrebbe dire far suonare l'allarme per una modifica che non
cambia niente di quel che si vede -- e un allarme che suona a vuoto si impara
a ignorare, che e' peggio di non averlo.
"""
import hashlib
import unittest

from impronta_codice import PEZZI, impronta_dei_file


def finto(contenuti):
    """Un lettore di file finto: nome -> byte, o `None` se non c'e'."""
    return lambda nome: contenuti.get(nome)


TUTTI = {nome: f"contenuto di {nome}".encode() for nome in PEZZI}


class ProveImpronta(unittest.TestCase):

    def test_una_impronta_e_una_per_file(self):
        r = impronta_dei_file(finto(TUTTI))
        self.assertIsInstance(r["impronta"], str)
        self.assertEqual(sorted(r["file"]), sorted(PEZZI))

    def test_lo_stesso_codice_da_la_stessa_impronta(self):
        self.assertEqual(impronta_dei_file(finto(TUTTI)),
                         impronta_dei_file(finto(TUTTI)))

    def test_un_byte_diverso_cambia_l_impronta(self):
        # Il caso vero: `dati.update(misure, ...)` invece di
        # `dati.update(...)`. Pochi byte, cinque ore.
        altro = dict(TUTTI, **{"agente.py": b"contenuto di agente.py "})
        self.assertNotEqual(impronta_dei_file(finto(TUTTI))["impronta"],
                            impronta_dei_file(finto(altro))["impronta"])

    def test_dice_QUALE_file_e_diverso(self):
        altro = dict(TUTTI, **{"agente.py": b"altro"})
        a = impronta_dei_file(finto(TUTTI))["file"]
        b = impronta_dei_file(finto(altro))["file"]
        diversi = [n for n in a if a[n] != b[n]]
        self.assertEqual(diversi, ["agente.py"],
                         "non si capisce quale file e' indietro")

    def test_un_file_che_manca_non_diventa_un_file_vuoto(self):
        # Un file assente e un file vuoto sono due guasti diversi, e la prima
        # regola del progetto vale anche qui: quel che non c'e' resta `None`.
        senza = {n: v for n, v in TUTTI.items() if n != "blink.py"}
        r = impronta_dei_file(finto(senza))
        self.assertIsNone(r["file"]["blink.py"])
        vuoto = dict(TUTTI, **{"blink.py": b""})
        self.assertNotEqual(r["impronta"], impronta_dei_file(finto(vuoto))["impronta"])

    def test_l_ordine_dei_file_non_conta(self):
        # L'impronta si compone in ordine alfabetico, o cambierebbe a seconda
        # di come il sistema elenca la cartella. E' la stessa ragione gia'
        # scritta in `server.js` per l'impronta della pagina.
        giusto = impronta_dei_file(finto(TUTTI), PEZZI)
        rovescio = impronta_dei_file(finto(TUTTI), tuple(reversed(PEZZI)))
        self.assertEqual(giusto["impronta"], rovescio["impronta"])

    def test_dentro_ci_sono_i_sei_che_contano_e_non_gli_script(self):
        self.assertIn("agente.py", PEZZI)
        self.assertIn("bluetti_registri.py", PEZZI)
        self.assertIn("terze-parti/encryption.py", PEZZI)
        for script in ("installa.sh", "aggiungi-rete.sh", "blink-accedi.py"):
            self.assertNotIn(script, PEZZI,
                             f"{script} non produce numeri: suonerebbe a vuoto")

    def test_il_nome_entra_nell_impronta(self):
        # Due file che si scambiano il contenuto devono dare un'impronta
        # diversa: altrimenti bastano gli stessi byte in posti diversi.
        a = dict(TUTTI, **{"blink.py": b"X", "collegamenti.py": b"Y"})
        b = dict(TUTTI, **{"blink.py": b"Y", "collegamenti.py": b"X"})
        self.assertNotEqual(impronta_dei_file(finto(a))["impronta"],
                            impronta_dei_file(finto(b))["impronta"])

    def test_l_impronta_del_singolo_file_e_il_suo_sha256(self):
        # Il modo piu' semplice possibile, di proposito: dall'altra parte il
        # confronto lo fa Node, e due algoritmi inventati in due linguaggi
        # diversi divergono. Uno sha256 dei byte no.
        r = impronta_dei_file(finto(TUTTI))
        atteso = hashlib.sha256(TUTTI["agente.py"]).hexdigest()[:12]
        self.assertEqual(r["file"]["agente.py"], atteso)


if __name__ == "__main__":
    unittest.main()
