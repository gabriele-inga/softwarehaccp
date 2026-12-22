#!/usr/bin/env bash
# F-091: ripristino reale (procedura in infra/README.md), come root sul VPS installato con
# installa.sh. Ferma i servizi, ricrea il database dal dump dello snapshot, sostituisce file
# caricati e ancore, poi riavvia api e worker. I dati attuali vanno persi.
# Con il CRM (F-354): mette da parte registro e ancore attuali e lascia il CRM fermo, anche dopo un
# riavvio o un aggiornamento, finché non si fanno i controlli e si toglie /etc/haccp/crm-fermo.
# Uso: CONFERMA=si ripristina.sh [snapshot=latest] [--con-configurazione]
#   --con-configurazione: rimette anche /etc/haccp/haccp.env del backup (nuovo VPS).
# Se il registro attuale del CRM non si legge chiede una seconda conferma, solo da un terminale.
. "$(dirname "$0")/comune.sh"
SNAPSHOT=latest
CONFIGURAZIONE=no
for argomento in "$@"; do
  case "$argomento" in
    --con-configurazione) CONFIGURAZIONE=si ;;
    *) SNAPSHOT=$argomento ;;
  esac
done
DEST=/var/lib/haccp-backup/ripristino
DA_PARTE=/var/lib/haccp-backup/crm-prima-del-ripristino-$(date +%Y%m%d-%H%M%S)
printf 'Ripristino dello snapshot %s nel database "%s": i dati attuali saranno sostituiti.\n' \
  "$SNAPSHOT" "$DB_NOME"
if [ "${CONFERMA:-}" != si ]; then
  echo 'Per procedere: CONFERMA=si ripristina.sh …'
  exit 2
fi

# In uscita i timer tornano com'erano, ma non se i dati sono stati sostituiti solo in parte; se ci si
# ferma a metà si dice a che punto.
DEST_NUOVA=no
FASE='preparazione'
FERMI=''
TIMER=()
alla_fine() {
  local esito=$?
  [ "$DEST_NUOVA" = no ] || rm -rf "$DEST" || true
  if [ -e "$RIPRISTINO_IN_CORSO" ]; then
    avviso_ripristino
  elif [ "${#TIMER[@]}" != 0 ]; then
    systemctl start "${TIMER[@]}" || true
  fi
  if [ "$esito" != 0 ] && [ -n "$FERMI" ]; then
    echo "RIPRISTINO INTERROTTO durante: $FASE. Servizi fermi: $FERMI." >&2
    if [ -e "$BLOCCO_CRM" ]; then echo "Il CRM non riparte finché esiste $BLOCCO_CRM." >&2; fi
    if [ -d "$DA_PARTE" ]; then echo "Copie messe da parte: $DA_PARTE" >&2; fi
  fi
}
trap 'exit 143' INT TERM
trap alla_fine EXIT
# Backup e prova mensile non devono girare insieme al ripristino.
for unita in haccp-backup haccp-prova-ripristino; do
  # Dopo un ripristino interrotto sono già fermi: si riaccendono quelli abilitati.
  if systemctl is-active --quiet "$unita.timer" ||
    { [ -e "$RIPRISTINO_IN_CORSO" ] && systemctl is-enabled --quiet "$unita.timer"; }; then
    TIMER+=("$unita.timer")
    systemctl stop "$unita.timer"
  fi
  case "$(systemctl show "$unita.service" -p ActiveState --value)" in
    inactive | failed) ;;
    *)
      echo "$unita.service sta girando: riprova quando ha finito. Non è cambiato niente." >&2
      exit 1
      ;;
  esac
done

DEST_NUOVA=si
rm -rf "$DEST" && install -d -m 0700 "$DEST"
restic restore "$SNAPSHOT" --tag haccp --target "$DEST"

# Controlli prima di toccare qualcosa: il dump si legge tutto e i ruoli ci sono.
DUMP="$DEST$CARTELLA_DUMP/database.dump"
pg pg_restore -f /dev/null < "$DUMP" ||
  { echo 'Il dump non si legge: non è cambiato niente.' >&2; exit 1; }
RUOLI=$(pg psql -At -v ON_ERROR_STOP=1 -d postgres -c "SELECT count(*) FROM pg_roles WHERE rolname
  IN ('app_owner', 'app_user', 'crm_app', 'crm_ops', 'crm_lettore', 'crm_scrittore')")
if [ "$RUOLI" != 6 ]; then
  echo 'Mancano dei ruoli del database: lancia prima `systemctl start haccp-migra`.' >&2
  echo 'Non è cambiato niente.' >&2
  exit 1
fi

FERMI='haccp-api, haccp-worker, haccp-crm (se installato)'
FASE='arresto dei servizi'
BLOCCO_NUOVO=no
COPIA_NUOVA=no
if crm_installato; then
  [ -e "$BLOCCO_CRM" ] || BLOCCO_NUOVO=si
  printf 'Ripristino iniziato il %s, snapshot %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$SNAPSHOT" \
    >> "$BLOCCO_CRM"
  systemctl stop haccp-crm.service
fi
systemctl stop haccp-api.service haccp-worker.service
FASE='copia del registro attuale del CRM'

# Ciò che è successo dopo il backup sta solo nel registro attuale: si copia a servizi fermi.
# Una tabella in un file, una riga per riga (formato text: gli a capo sono scritti `\n`). Il file vale
# solo se ha tante righe quante la tabella: prima ha un nome provvisorio.
copia_tabella() { # file tabella colonne ordine
  local righe
  pg psql -q -v ON_ERROR_STOP=1 -d "$DB_NOME" \
    -c "COPY (SELECT $3 FROM $2 ORDER BY $4) TO STDOUT WITH (FORMAT text, HEADER)" \
    > "$DA_PARTE/$1.parziale" || return 1
  righe=$(pg psql -At -v ON_ERROR_STOP=1 -d "$DB_NOME" -c "SELECT count(*) + 1 FROM $2") || return 1
  [ "$(wc -l < "$DA_PARTE/$1.parziale")" = "$righe" ] || return 1
  mv "$DA_PARTE/$1.parziale" "$DA_PARTE/$1"
}
# «Non c'è» vale solo se il database risponde che non c'è.
salva_registro_crm() {
  local presente
  # Il database è già quello, incompleto, di un ripristino interrotto: la copia è di allora.
  [ ! -e "$RIPRISTINO_IN_CORSO" ] || return 0
  presente=$(pg psql -At -v ON_ERROR_STOP=1 -d postgres \
    -c "SELECT count(*) FROM pg_database WHERE datname = '$DB_NOME'") || return 1
  [ "$presente" = 1 ] || return 0
  presente=$(pg psql -At -v ON_ERROR_STOP=1 -d "$DB_NOME" \
    -c "SELECT to_regnamespace('crm') IS NOT NULL") || return 1
  [ "$presente" = t ] || return 0
  # Tutto vuoto: il CRM non è mai stato usato.
  presente=$(pg psql -At -v ON_ERROR_STOP=1 -d "$DB_NOME" \
    -c 'SELECT (SELECT count(*) FROM crm.registro) + (SELECT count(*) FROM crm.operatore)') || return 1
  [ "$presente" != 0 ] || return 0
  # Mai una cartella che esiste già: le copie di un ripristino precedente non si toccano.
  mkdir -m 0700 "$DA_PARTE" || return 1
  COPIA_NUOVA=si
  (
    umask 077
    copia_tabella registro.tsv crm.registro '*' progressivo &&
      copia_tabella operatori.tsv crm.operatore 'id, nome, email, creato_il, disattivato_il' creato_il
  )
}
if ! salva_registro_crm; then
  echo 'Il registro attuale del CRM non si legge: non si saprà che cosa è successo dopo il backup.' >&2
  RISPOSTA=''
  if [ -t 0 ]; then
    read -r -p 'Per procedere lo stesso scrivi SENZA REGISTRO: ' RISPOSTA || true
  fi
  if [ "$RISPOSTA" != 'SENZA REGISTRO' ]; then
    [ "$BLOCCO_NUOVO" = no ] || rm -f "$BLOCCO_CRM"
    [ "$COPIA_NUOVA" = no ] || rm -rf "$DA_PARTE"
    systemctl start haccp-api.service haccp-worker.service
    # Con un blocco di prima il CRM resta fermo.
    if crm_installato; then systemctl start haccp-crm.service; fi
    FERMI=''
    echo 'Ripristino annullato: non è cambiato niente.' >&2
    exit 2
  fi
fi

FASE='sostituzione del database'
printf 'Ripristino iniziato il %s, snapshot %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$SNAPSHOT" \
  >> "$RIPRISTINO_IN_CORSO"
if [ "$CONFIGURAZIONE" = si ]; then
  install -m 0600 "$DEST/etc/haccp/haccp.env" /etc/haccp/haccp.env
fi
# Come lo crea haccp-migra (docs/05): proprietario app_owner, accesso ad app_user e, senza tabelle
# temporanee, ai due ruoli del CRM (la migrazione che lo dà non si ripete su un dump già migrato).
pg psql -q -v ON_ERROR_STOP=1 -d postgres -c "DROP DATABASE IF EXISTS $DB_NOME WITH (FORCE)" \
  -c "CREATE DATABASE $DB_NOME OWNER app_owner" \
  -c "REVOKE ALL ON DATABASE $DB_NOME FROM PUBLIC" \
  -c "GRANT CONNECT, TEMPORARY ON DATABASE $DB_NOME TO app_user" \
  -c "GRANT CONNECT ON DATABASE $DB_NOME TO crm_app, crm_ops"
# Con i proprietari e i permessi originali (ruoli già creati da haccp-migra).
pg pg_restore --exit-on-error -d "$DB_NOME" < "$DUMP"
FASE='sostituzione dei file e delle ancore'
for cartella in file ancore-audit; do
  rm -rf "/var/lib/haccp/$cartella"
  cp -a "$DEST/var/lib/haccp/$cartella" "/var/lib/haccp/$cartella"
  chown -R haccp:haccp "/var/lib/haccp/$cartella"
done
if crm_installato; then
  # Le ancore attuali si mettono da parte, non si cancellano.
  install -d -m 0700 "$DA_PARTE"
  if [ -d "$ANCORE_CRM" ]; then mv "$ANCORE_CRM" "$DA_PARTE/ancore"; fi
  install -d -m 2750 -o haccp-crm -g haccp-crm-ops "$ANCORE_CRM"
  if [ -f "$DEST$COPIA_ANCORE_CRM/registro.jsonl" ]; then
    install -m 0640 -o haccp-crm -g haccp-crm-ops "$DEST$COPIA_ANCORE_CRM/registro.jsonl" \
      "$ANCORE_CRM/registro.jsonl"
  fi
elif [ -d "$DEST$COPIA_ANCORE_CRM" ]; then
  echo 'Il backup contiene le ancore del CRM, ma qui il CRM non è installato: non sono state rimesse.'
fi
rm -f "$RIPRISTINO_IN_CORSO"
FASE='avvio di api e worker'
# L'avvio passa da haccp-migra: un backup di una versione precedente si porta alla corrente.
systemctl start haccp-api.service haccp-worker.service
FERMI=''
echo "Ripristino completato dallo snapshot $SNAPSHOT."
if crm_installato; then
  cat <<FINE

Il CRM resta fermo. Prima di riavviarlo, in quest'ordine (infra/README.md, «Dopo un ripristino»):
  1. haccp-crm-comando registro-verifica
  2. haccp-crm-comando sessioni-chiudi --tutte
  3. rifai le disattivazioni e le creazioni di operatori fatte dopo il backup
  4. per ogni operatore attivo: password-azzera e poi secondo-fattore-azzera
  5. confronta stato, piano ed eccezioni delle aziende con il registro messo da parte
  6. rifai le cancellazioni di dati personali fatte dopo il backup
  7. rm $BLOCCO_CRM && systemctl start haccp-crm, e annota il ripristino
FINE
fi
if compgen -G '/var/lib/haccp-backup/crm-prima-del-ripristino-*' >/dev/null; then
  echo 'Registro, operatori e ancore messi da parte, in ordine di data:'
  ls -d /var/lib/haccp-backup/crm-prima-del-ripristino-*
  echo 'Da cancellare a mano a controlli finiti, al massimo entro 30 giorni.'
fi

# Il dump non contiene le statistiche con cui PostgreSQL sceglie come cercare: senza, le ricerche sono
# lente finché non le rifà da solo. Per ultimo: se non riesce, il ripristino è già completo.
echo
echo 'Aggiorno le statistiche del database…'
if pg psql -q -v ON_ERROR_STOP=1 -d "$DB_NOME" -c ANALYZE; then
  echo 'Statistiche aggiornate.'
else
  cat >&2 <<FINE
ATTENZIONE: statistiche del database non aggiornate. I dati sono ripristinati, ma per un po' il
programma può essere lento. Restano da fare i passi del CRM scritti sopra, se ci sono. Lancia a mano:
  sudo -u postgres psql -d $DB_NOME -c ANALYZE
FINE
fi
