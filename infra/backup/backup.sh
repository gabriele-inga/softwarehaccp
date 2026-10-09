#!/bin/sh
# F-091: backup completo: dump del database (formato custom), file dello storage e ancore
# dell'audit in un repository restic cifrato (off-site), poi retention.
. /opt/backup/comune.sh
# Retention: ESEMPIO – da definire con il titolare del servizio (Q-206), configurabile.
: "${BACKUP_GIORNALIERI:=7}"
: "${BACKUP_SETTIMANALI:=4}"
: "${BACKUP_MENSILI:=12}"

# Passi concatenati con && (dentro la condizione di `if` `set -e` non vale).
esegui() {
  assicura_repository &&
    rm -rf /tmp/backup && mkdir -p /tmp/backup &&
    pg_dump --format=custom --file=/tmp/backup/database.dump "$DB_NOME" &&
    restic backup --tag haccp --host haccp /tmp/backup/database.dump $SORGENTI &&
    restic forget --tag haccp --host haccp --prune \
      --keep-daily "$BACKUP_GIORNALIERI" --keep-weekly "$BACKUP_SETTIMANALI" \
      --keep-monthly "$BACKUP_MENSILI" &&
    rm -rf /tmp/backup
}

if uscita=$(esegui 2>&1); then
  printf '%s\n' "$uscita"
  scrivi_stato backup ok "$(restic snapshots --latest 1 --compact 2>/dev/null | tail -2 | head -1)"
else
  printf '%s\n' "$uscita" >&2
  scrivi_stato backup errore "$(printf '%s' "$uscita" | tail -3)"
  exit 1
fi
