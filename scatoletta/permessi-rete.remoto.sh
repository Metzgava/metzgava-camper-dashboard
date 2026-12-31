#!/bin/bash
# Gira **come root sulla scatoletta**, lanciato da `dai-i-permessi.sh`.
# Sta in un file suo apposta: cio' che si esegue con i diritti di root si
# deve poter leggere per intero, prima, senza ricostruirlo da un heredoc.
#
# Due cose, tutte e due reversibili:
#  1. installa i permessi di `permessi-rete.sudoers` (due comandi soli);
#  2. rende permanente il registro di sistema, con un tetto.
# Poi riavvia l'agente.
set -e
umask 022

REGOLE="${1:?manca il file delle regole}"

# **Il sudoers si valida prima di metterlo al suo posto.** Un file malformato
# rende inutilizzabile sudo su tutta la macchina, e da remoto non si torna
# indietro.
if ! visudo -c -f "$REGOLE" >/dev/null; then
  echo "!! Il file dei permessi non e' valido: non tocco niente." >&2
  exit 1
fi
install -m 0440 -o root -g root "$REGOLE" /etc/sudoers.d/scatoletta-rete
echo "   permessi installati"

# Il registro che sopravvive al riavvio. Oggi e' Storage=volatile: il riavvio
# che cura un guasto ne cancella anche la prova.
if grep -qE '^Storage=persistent' /etc/systemd/journald.conf; then
  echo "   registro gia' permanente"
else
  cp -p /etc/systemd/journald.conf "/etc/systemd/journald.conf.prima-del-$(date +%F)"
  sed -i 's/^#\?Storage=.*/Storage=persistent/' /etc/systemd/journald.conf
  grep -qE '^SystemMaxUse=' /etc/systemd/journald.conf \
    || sed -i '/^Storage=persistent/a SystemMaxUse=100M' /etc/systemd/journald.conf
  mkdir -p /var/log/journal
  systemctl restart systemd-journald
  echo "   registro reso permanente (tetto 100M)"
fi

systemctl restart scatoletta
echo "   agente riavviato"
