"""Le chiavi del collegamento Bluetti non si scrivono nel registro.

La libreria di terze parti che parla alla Bluetti annuncia a ogni
collegamento, con `logging.info`, le chiavi che ha appena concordato:

    INFO Unsecure iv  ec0029d58eca5e3471563a1c229dfb3d
    INFO Unsecure key a99fece00e431fc501c7da851c7e1200
    INFO Secure key   8c9d8796f84a69d40707fab7ddeadc79...

Sono chiavi di **sessione**: durano quanto il collegamento e non aprono
niente domani. Ma il giornale di sistema resta per giorni, finisce dentro un
`journalctl` copiato in chat quando si cerca un guasto, e tre righe di chiavi
a ogni lettura della Bluetti sono rumore che non serve a nessuno. Non si
scrive quel che non si legge.

**Non si tocca il file di terze parti.** Sta nell'impronta che la pagina
sorveglia, e una modifica nostra la' dentro si perde al primo aggiornamento
della libreria. Si zittisce da qui, dove il registro lo configuriamo noi.

**E si zittisce quel modulo, non tutto.** La stessa libreria, se mai girasse
con le chiavi di prova, lo urla con un `logging.warning("TESTING MODE, USING
WELL-KNOWN KEYS")`: quello deve restare: e' il genere di riga per cui il
registro esiste.
"""
import logging
import sys
import unittest
from pathlib import Path

QUI = Path(__file__).resolve().parent
sys.path.insert(0, str(QUI.parent))

import agente  # noqa: E402

DA_TERZI = str(QUI.parent / "terze-parti" / "encryption.py")


def riga(livello, testo, da=DA_TERZI):
    return logging.LogRecord("root", livello, da, 435, testo, None, None)


class ProveFiltro(unittest.TestCase):
    def setUp(self):
        self.filtro = agente.SenzaChiaviDiTerzi()

    def test_le_chiavi_non_passano(self):
        for t in ("Unsecure iv  ec0029d58eca5e34",
                  "Unsecure key a99fece00e431fc5",
                  "Secure key   8c9d8796f84a69d4"):
            self.assertFalse(self.filtro.filter(riga(logging.INFO, t)), t)

    def test_un_avviso_della_stessa_libreria_passa(self):
        # «Sto usando chiavi note» e' esattamente cio' che si vuole leggere.
        self.assertTrue(self.filtro.filter(
            riga(logging.WARNING, "TESTING MODE, USING WELL-KNOWN KEYS")))
        self.assertTrue(self.filtro.filter(riga(logging.ERROR, "qualcosa e' rotto")))

    def test_il_nostro_registro_non_si_tocca(self):
        nostra = riga(logging.INFO, "letti 8 apparecchi", da=str(QUI.parent / "agente.py"))
        self.assertTrue(self.filtro.filter(nostra))
        blink = riga(logging.DEBUG, "una foto", da=str(QUI.parent / "blink.py"))
        self.assertTrue(self.filtro.filter(blink))


class ProveCablaggio(unittest.TestCase):
    """Un filtro scritto e non attaccato e' il difetto piu' facile da fare."""

    def setUp(self):
        self.radice = logging.getLogger()
        self.prima = (list(self.radice.handlers), self.radice.level)

    def tearDown(self):
        self.radice.handlers, self.radice.level = list(self.prima[0]), self.prima[1]

    def test_prepara_registro_attacca_il_filtro_a_tutti_i_manici(self):
        self.radice.handlers = []
        agente.prepara_registro()
        self.assertTrue(self.radice.handlers, "nessun manico: non si scrive niente")
        for h in self.radice.handlers:
            self.assertTrue(any(isinstance(f, agente.SenzaChiaviDiTerzi) for f in h.filters),
                            "le chiavi finiscono ancora nel giornale di sistema")
        self.assertEqual(self.radice.level, logging.INFO)

    def test_chiamarla_due_volte_non_mette_due_filtri(self):
        # Il servizio riparte, le prove girano: due filtri uguali non fanno
        # danno, ma dicono che nessuno controlla.
        self.radice.handlers = []
        agente.prepara_registro()
        agente.prepara_registro()
        for h in self.radice.handlers:
            quanti = sum(isinstance(f, agente.SenzaChiaviDiTerzi) for f in h.filters)
            self.assertEqual(quanti, 1)

    def test_il_giro_vero_la_chiama(self):
        src = (QUI.parent / "agente.py").read_text(encoding="utf-8")
        corpo = src[src.index("async def main("):]
        self.assertIn("prepara_registro()", corpo[:2000],
                      "l\u2019agente configura ancora il registro per conto suo")
        self.assertNotIn("logging.basicConfig", corpo,
                         "due posti che configurano il registro: uno dei due restera\u2019 indietro")


if __name__ == "__main__":
    unittest.main()
