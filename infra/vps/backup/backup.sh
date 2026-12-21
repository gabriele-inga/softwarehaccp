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

# Una riga all'ora: 20 MB bastano per molti anni.
ANCORE_MASSIMO=$((20 * 1024 * 1024))
# Le ancore del CRM si copiano prima del dump: così ognuna ha la sua riga nel database salvato.
# Si leggono con l'utente del servizio, che può scrivere in quella cartella.
copia_ancore_crm() {
  rm -rf "$COPIA_ANCORE_CRM" || return 1
  crm_installato || return 0
  [ -d "$ANCORE_CRM" ] || { echo "Manca la cartella delle ancore del CRM: $ANCORE_CRM" >&2; return 1; }
  install -d -m 0700 "$COPIA_ANCORE_CRM" || return 1
  SORGENTI+=("$COPIA_ANCORE_CRM")
  local ancore="$ANCORE_CRM/registro.jsonl" copia="$COPIA_ANCORE_CRM/registro.jsonl"
  # Nessuna ancora: installazione nuova.
  [ -e "$ancore" ] || [ -L "$ancore" ] || return 0
  if [ -L "$ancore" ] || [ ! -f "$ancore" ]; then
    echo "Non è un file normale: $ancore" >&2
    return 1
  fi
  come haccp-crm timeout 60 head -c $((ANCORE_MASSIMO + 1)) "$ancore" > "$copia" || return 1
  [ "$(stat -c %s "$copia")" -le "$ANCORE_MASSIMO" ] || { echo "Troppo grande: $ancore" >&2; return 1; }
}

niente_ripristino() {
  [ ! -e "$RIPRISTINO_IN_CORSO" ] || { avviso_ripristino; return 1; }
}

# Passi concatenati con && (dentro la condizione di `if` `set -e` non vale).
esegui() {
  passo 'nessun ripristino in corso' && niente_ripristino &&
    passo 'apertura del repository' && assicura_repository &&
    passo 'copia delle ancore del CRM' && copia_ancore_crm &&
    passo 'dump del database' &&
    install -d -m 0700 "$CARTELLA_DUMP" && rm -f "$CARTELLA_DUMP/database.dump" &&
    pg pg_dump --format=custom "$DB_NOME" > "$CARTELLA_DUMP/database.dump" &&
    test -s "$CARTELLA_DUMP/database.dump" &&
    passo 'copia nel repository' &&
    restic backup --tag haccp --host haccp "$CARTELLA_DUMP/database.dump" "${SORGENTI[@]}" &&
    passo 'conservazione' &&
    # Un solo gruppo per macchina: la conservazione vale anche se cambiano le cartelle salvate. Il
    # tag `haccp` è solo per il backup completo: uno parziale fatto a mano ne prenderebbe il posto.
    restic forget --tag haccp --host haccp --group-by host --prune \
      --keep-daily "$BACKUP_GIORNALIERI" --keep-weekly "$BACKUP_SETTIMANALI" \
      --keep-monthly "$BACKUP_MENSILI" &&
    rm -rf "$CARTELLA_DUMP/database.dump" "$COPIA_ANCORE_CRM"
}

if uscita=$(esegui 2>&1); then
  printf '%s\n' "$uscita"
  scrivi_stato backup ok 'backup completato'
else
  printf '%s\n' "$uscita" >&2
  scrivi_stato backup errore "$(passo_fallito)"
  exit 1
fi
