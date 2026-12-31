#!/bin/bash
# Da' alla scatoletta il permesso di rimettersi in rete da se', e le fa un
# registro che sopravvive al riavvio. Si lancia DAL MAC, qui dentro:
#
#     bash dai-i-permessi.sh
#
# Chiede **una volta** la password di metz, in un terminale vero: sudo non
# legge da altrove, ed e' giusto cosi'.
#
# Perche' esiste. Il 31/12/2026 la scatoletta e' rimasta nove ore senza Wi-Fi
# mentre leggeva benissimo -- 268 pacchi in tasca, uno ogni due minuti --
# perche' nessuno riprovava ad attaccarla. Adesso se ne accorge e prova a
# rimediare, ma `nmcli` e il riavvio vogliono i diritti di root e l'agente
# gira come utente normale: senza questo permesso vede il guasto e non puo'
# farci niente (lo dichiara al server, che lo scrive nel registro).
#
# Fa due cose, tutte e due reversibili e scritte qui accanto:
#
#  1. installa `permessi-rete.sudoers` in /etc/sudoers.d/scatoletta-rete --
#     **due comandi soli**, scritti per esteso, nessun argomento libero;
#  2. rende permanente il registro di sistema (oggi `Storage=volatile`: ogni
#     riavvio cancella la prova del guasto che lo ha causato), con un tetto
#     di 100 MB perche' non si mangi la scheda di memoria.
#
# Per togliere tutto: rimuovere /etc/sudoers.d/scatoletta-rete e la riga
# Storage= in /etc/systemd/journald.conf.
set -uo pipefail

RETE="${RETE:-192.168.1}"
UTENTE="${UTENTE:-metz}"
NOME="${NOME:-bergava-scatoletta}"
SSH_ZITTO=(-o BatchMode=yes -o ConnectTimeout=6 -o StrictHostKeyChecking=accept-new)

echo "== Permessi di rete per la scatoletta =="
echo "Cerco chi risponde su $RETE.x ..."

CANDIDATI=$(
  for gruppo in 0 1 2 3 4; do
    INIZIO=$((gruppo * 51 + 2))
    for n in $(seq "$INIZIO" $((INIZIO + 50))); do
      [ "$n" -gt 254 ] && continue
      ( nc -z -G 2 "$RETE.$n" 22 >/dev/null 2>&1 && echo "$RETE.$n" ) &
    done
    wait
  done | sort -u
)

TROVATA=""
for IND in ${CANDIDATI:-}; do
  COME=$(ssh "${SSH_ZITTO[@]}" "$UTENTE@$IND" hostname 2>/dev/null | tr -d '\r' | head -1)
  if [ "$COME" = "$NOME" ]; then TROVATA="$IND"; break; fi
done

if [ -z "$TROVATA" ]; then
  echo "!! Non trovo $NOME su $RETE.x. Se la rete e' un'altra:" >&2
  echo "   RETE=10.10.3 bash $0" >&2
  exit 1
fi
echo "Trovata: $TROVATA  ($NOME)"

# **Prima si copia, poi si lancia.** Dando i comandi a ssh sullo standard
# input non viene allocato un terminale, e sudo non ha dove chiedere la
# password: e' il motivo per cui il primo tentativo del 31/12 e' finito con
# «a terminal is required». Cosi' invece stdin resta la tastiera.
echo
echo "Copio le regole e lo script che le installa ..."
scp -q -o StrictHostKeyChecking=accept-new \
  permessi-rete.sudoers permessi-rete.remoto.sh "$UTENTE@$TROVATA:/tmp/" || {
    echo "!! Non sono riuscito a copiarli: non tocco niente." >&2; exit 1; }

echo
echo "Ora chiede la password di metz, una volta sola."
echo "Non si vedra' mentre la batti."
echo
ssh -t "$UTENTE@$TROVATA" \
  "sudo bash /tmp/permessi-rete.remoto.sh /tmp/permessi-rete.sudoers; \
   rm -f /tmp/permessi-rete.remoto.sh /tmp/permessi-rete.sudoers"

echo
echo "== Verifica, senza password =="
ssh "${SSH_ZITTO[@]}" "$UTENTE@$TROVATA" '
  sudo -n -l /usr/bin/nmcli device connect wlan0 >/dev/null 2>&1 \
    && echo "   il riaggancio della scheda: PERMESSO" \
    || echo "   il riaggancio della scheda: ancora negato"
  grep -qE "^Storage=persistent" /etc/systemd/journald.conf \
    && echo "   registro permanente: si" || echo "   registro permanente: no"
  journalctl --list-boots 2>/dev/null | wc -l | xargs -I{} echo "   avvii in archivio: {}"
'
