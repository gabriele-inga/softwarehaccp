#!/bin/sh
# F-091: prova di ripristino (mensile): l'ultimo backup si ripristina in un database temporaneo
# e in una cartella temporanea, si controlla che sia leggibile e coerente, poi si elimina tutto.
. /opt/backup/comune.sh
DB_PROVA="${DB_NOME}_prova_ripristino"

# Passi concatenati con && (dentro la condizione di `if` `set -e` non vale).
esegui() {
  rm -rf /tmp/ripristino && mkdir -p /tmp/ripristino &&
    restic restore latest --tag haccp --target /tmp/ripristino &&
    dump=/tmp/ripristino/tmp/backup/database.dump &&
    test -s "$dump" &&
    psql -v ON_ERROR_STOP=1 -d postgres -c "DROP DATABASE IF EXISTS $DB_PROVA WITH (FORCE)" \
      -c "CREATE DATABASE $DB_PROVA" &&
    pg_restore --no-owner --no-privileges --exit-on-error -d "$DB_PROVA" "$dump" &&
    # Controlli: migrazioni applicate, tabelle principali leggibili, ancore e file presenti.
    migrazioni=$(psql -At -v ON_ERROR_STOP=1 -d "$DB_PROVA" \
      -c 'select count(*) from drizzle.__drizzle_migrations') &&
    aziende=$(psql -At -v ON_ERROR_STOP=1 -d "$DB_PROVA" -c 'select count(*) from tenant') &&
    test "$migrazioni" -gt 0 &&
    test -d /tmp/ripristino/sorgenti/storage &&
    test -d /tmp/ripristino/sorgenti/ancore &&
    echo "migrazioni=$migrazioni aziende=$aziende file=$(find /tmp/ripristino/sorgenti/storage -type f | wc -l)"
}

pulisci() {
  psql -d postgres -c "DROP DATABASE IF EXISTS $DB_PROVA WITH (FORCE)" >/dev/null 2>&1 || true
  rm -rf /tmp/ripristino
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
