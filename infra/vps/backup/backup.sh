#!/usr/bin/env bash
# F-091: backup completo: dump del database (formato custom), file caricati, ancore dell'audit e
# configurazione in un repository restic cifrato (off-site), poi retention.
. "$(dirname "$0")/comune.sh"
# Retention: ESEMPIO – fonte: default di Q-206 (DOMANDE_CONSULENTE.md, «DEFAULT IN USO»): ogni
# giorno per 7 giorni, copie settimanali per 90 giorni (13 settimane). Configurabile in
# /etc/haccp/backup.env.
: "${BACKUP_GIORNALIERI:=7}"
: "${BACKUP_SETTIMANALI:=13}"
: "${BACKUP_MENSILI:=0}"

# Passi concatenati con && (dentro la condizione di `if` `set -e` non vale).
esegui() {
  assicura_repository &&
    install -d -m 0700 "$CARTELLA_DUMP" && rm -f "$CARTELLA_DUMP/database.dump" &&
    pg pg_dump --format=custom "$DB_NOME" > "$CARTELLA_DUMP/database.dump" &&
    test -s "$CARTELLA_DUMP/database.dump" &&
    restic backup --tag haccp --host haccp "$CARTELLA_DUMP/database.dump" "${SORGENTI[@]}" &&
    restic forget --tag haccp --host haccp --prune \
      --keep-daily "$BACKUP_GIORNALIERI" --keep-weekly "$BACKUP_SETTIMANALI" \
      --keep-monthly "$BACKUP_MENSILI" &&
    rm -f "$CARTELLA_DUMP/database.dump"
}

if uscita=$(esegui 2>&1); then
  printf '%s\n' "$uscita"
  scrivi_stato backup ok "$(restic snapshots --latest 1 --compact 2>/dev/null | tail -2 | head -1)"
else
  printf '%s\n' "$uscita" >&2
  scrivi_stato backup errore "$(printf '%s' "$uscita" | tail -3)"
  exit 1
fi
