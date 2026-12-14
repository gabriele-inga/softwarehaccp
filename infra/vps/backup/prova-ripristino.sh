#!/usr/bin/env bash
# F-091: prova di ripristino (mensile): l'ultimo backup si ripristina in un database temporaneo
# e in una cartella temporanea, si controlla che sia leggibile e coerente, poi si elimina tutto.
. "$(dirname "$0")/comune.sh"
DB_PROVA="${DB_NOME}_prova_ripristino"
DEST=/var/lib/haccp-backup/prova-ripristino

# Il dump passa a pg_restore sullo standard input: la cartella resta solo di root.
# Passi concatenati con && (dentro la condizione di `if` `set -e` non vale).
esegui() {
  rm -rf "$DEST" && install -d -m 0700 "$DEST" &&
    restic restore latest --tag haccp --target "$DEST" &&
    dump="$DEST$CARTELLA_DUMP/database.dump" &&
    test -s "$dump" &&
    pg psql -q -v ON_ERROR_STOP=1 -d postgres -c "DROP DATABASE IF EXISTS $DB_PROVA WITH (FORCE)" \
      -c "CREATE DATABASE $DB_PROVA" &&
    pg pg_restore --no-owner --no-privileges --exit-on-error -d "$DB_PROVA" < "$dump" &&
    # Controlli: migrazioni applicate, tabelle principali leggibili, ancore e file presenti.
    migrazioni=$(pg psql -At -v ON_ERROR_STOP=1 -d "$DB_PROVA" \
      -c 'select count(*) from drizzle.__drizzle_migrations') &&
    aziende=$(pg psql -At -v ON_ERROR_STOP=1 -d "$DB_PROVA" -c 'select count(*) from tenant') &&
    test "$migrazioni" -gt 0 &&
    test -d "$DEST/var/lib/haccp/file" &&
    test -d "$DEST/var/lib/haccp/ancore-audit" &&
    test -s "$DEST/etc/haccp/haccp.env" &&
    echo "migrazioni=$migrazioni aziende=$aziende file=$(find "$DEST/var/lib/haccp/file" -type f | wc -l)"
}

pulisci() {
  pg psql -q -d postgres -c "DROP DATABASE IF EXISTS $DB_PROVA WITH (FORCE)" >/dev/null 2>&1 || true
  rm -rf "$DEST"
}

if uscita=$(esegui 2>&1); then
  pulisci
  printf '%s\n' "$uscita"
  scrivi_stato prova-ripristino ok "$(printf '%s' "$uscita" | tail -1)"
else
  pulisci
  printf '%s\n' "$uscita" >&2
  scrivi_stato prova-ripristino errore "$(printf '%s' "$uscita" | tail -3)"
  exit 1
fi
