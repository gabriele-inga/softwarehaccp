#!/usr/bin/env bash
# F-354: lancia un comando di gestione del CRM (docs/12-crm.md §6.10) con l'utente e il file
# d'ambiente giusti. installa.sh --crm lo installa in /usr/local/sbin/haccp-crm-comando.
# Uso: sudo haccp-crm-comando <nome> [argomenti]
# Restituisce il codice d'uscita del comando.
set -euo pipefail
UTENTE=haccp-crm-ops
AMBIENTE=/etc/haccp/crm-ops.env
COLLEGAMENTO=no
case "${1:-}" in
  # Stampano un collegamento personale: solo sullo schermo di chi li lancia.
  operatore-crea | password-azzera | secondo-fattore-azzera) COLLEGAMENTO=si ;;
  operatore-disattiva | sessioni-chiudi | sblocca | accessi | registro-verifica) ;;
  # Legge i dati di utilizzo: usa il ruolo del servizio.
  riepiloghi-ricalcola)
    UTENTE=haccp-crm
    AMBIENTE=/etc/haccp/crm.env
    ;;
  *)
    echo 'Uso: haccp-crm-comando <nome> [argomenti]. Nomi:' >&2
    echo '  operatore-crea operatore-disattiva password-azzera secondo-fattore-azzera' >&2
    echo '  sessioni-chiudi sblocca accessi registro-verifica riepiloghi-ricalcola' >&2
    exit 2
    ;;
esac
NOME=$1
shift
[ "$(id -u)" = 0 ] || { echo 'Lancia il comando come root (sudo).' >&2; exit 1; }
if [ -t 0 ] && [ -t 1 ]; then
  USCITA=--pty
elif [ "$COLLEGAMENTO" = si ]; then
  echo "$NOME stampa un collegamento personale: lancialo da un terminale." >&2
  exit 1
else
  USCITA=--pipe
fi
# Descrizione fissa: quella predefinita è l'intera riga di comando, con gli argomenti.
exec systemd-run --quiet --wait --collect "$USCITA" --expand-environment=no \
  --description="HACCP - comando del CRM: $NOME" \
  --setenv=SUDO_USER="${SUDO_USER:-root}" \
  -p User="$UTENTE" -p Group="$UTENTE" -p EnvironmentFile="$AMBIENTE" \
  -p WorkingDirectory=/opt/haccp/corrente/crm \
  -p NoNewPrivileges=yes -p ProtectSystem=strict -p ProtectHome=yes -p PrivateTmp=yes \
  /usr/bin/node --import tsx "scripts/$NOME.ts" "$@"
