#!/usr/bin/env bash
# F-333: prova da zero dell'installazione su una macchina Ubuntu 24.04 pulita e usa e getta (il
# runner della CI): installa.sh, controlli sull'app attraverso Caddy, poi un secondo giro di
# installa.sh come aggiornamento. Modifica il sistema: non lanciarla su un server vero.
# Uso: sudo infra/vps/prova.sh
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo 'Lancia la prova come root (sudo).' >&2; exit 1; }
QUI=$(cd "$(dirname "$0")" && pwd)
export URL_PUBBLICO=http://localhost
# Nessun server SMTP: le email restano in coda (la prova non ne ha bisogno).
export SMTP_URL=smtp://127.0.0.1:2525
export EMAIL_MITTENTE='veloCCP <noreply@localhost>'
export OPERATORE_EMAIL=operatore@esempio.it
# Repository dei backup in una cartella locale (in produzione: off-site, F-091).
export RESTIC_REPOSITORY=/var/backups/haccp-prova
BASE=http://localhost

echo '=== installazione'
"$QUI/installa.sh"

echo '--- /ready e /api/v1/ping attraverso Caddy'
curl -fsS "$BASE/ready" && echo
# F-092: `/ready` controlla anche il battito del worker.
curl -fsS "$BASE/ready" | grep -q '"worker":"ok"'
curl -fsS "$BASE/api/v1/ping" && echo
echo '--- PWA e header di sicurezza'
curl -fsSI "$BASE/" | grep -i '^content-security-policy:'
curl -fsS "$BASE/qualsiasi/rotta" | grep -q '<div id="root">'
echo '--- PostgreSQL e api ascoltano solo su 127.0.0.1 / ::1'
esposte=$(ss -ltnH | awk '{print $4}' | grep -E ':(5432|3000)$' | grep -vE '^(127\.0\.0\.1|\[::1\]):' || true)
test -z "$esposte" || { echo "porte esposte all'esterno: $esposte"; exit 1; }
if [ "${HACCP_FIREWALL:-si}" != no ]; then
  echo '--- firewall: in ingresso solo SSH, 80 e 443 (F-093)'
  ufw status | grep -q '^Status: active'
  aperte=$(ufw status verbose | awk '/ALLOW/ {print $1}' | sort -u | tr '\n' ' ')
  test "$aperte" = '22/tcp 443/tcp 443/udp 80/tcp ' || { echo "regole inattese: $aperte"; exit 1; }
  ufw status verbose | grep -q 'deny (incoming)'
fi
echo '--- configurazione e file solo per i servizi'
test "$(stat -c %a /etc/haccp/haccp.env)" = 600
test "$(stat -c %a /etc/haccp/migra.env)" = 600
test "$(stat -c %a /etc/haccp/backup.env)" = 600
test "$(stat -c %U:%a /var/lib/haccp/file)" = haccp:750

COOKIE=$(mktemp)
trap 'rm -f "$COOKIE"' EXIT
json() { node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>{const v=JSON.parse(d);console.log(eval('v'+process.argv[1]))})" "$1"; }
chiama() { # metodo percorso [corpo]
  curl -sS --fail-with-body -b "$COOKIE" -c "$COOKIE" -X "$1" "$BASE/api/v1$2" -H 'X-Requested-With: haccp' \
    -H "Origin: $BASE" ${3:+-H 'content-type: application/json' --data "$3"}
}
echo '--- file: caricamento e scaricamento con URL firmati, salvati su disco'
chiama POST /auth/registrazione '{"email":"prova@esempio.it","password":"una-password-di-prova-lunga","nome":"Prova"}' >/dev/null
# F-406: si entra solo con l'email confermata; nessun SMTP qui, la conferma si segna nel DB.
runuser -u postgres -- psql -q -v ON_ERROR_STOP=1 -d haccp \
  -c "update utente set email_verificata = true where email = 'prova@esempio.it'"
chiama POST /auth/login '{"email":"prova@esempio.it","password":"una-password-di-prova-lunga"}' >/dev/null
T=$(chiama POST /tenant '{"ragioneSociale":"Prova VPS"}' | json .id)
CONTENUTO='%PDF-1.7 prova vps'
SHA=$(printf '%s' "$CONTENUTO" | sha256sum | cut -d' ' -f1)
RISPOSTA=$(chiama POST "/t/$T/file/upload-url" "{\"nome\":\"prova.pdf\",\"mime\":\"application/pdf\",\"dimensione\":${#CONTENUTO},\"sha256\":\"$SHA\",\"funzionalita\":\"documenti\",\"sedeId\":null}")
URL=$(printf '%s' "$RISPOSTA" | json .url)
ID=$(printf '%s' "$RISPOSTA" | json .fileId)
case "$URL" in "$BASE"/api/v1/file-locali/*) ;; *) echo "URL di caricamento inatteso: $URL"; exit 1 ;; esac
printf '%s' "$CONTENUTO" | curl -sS --fail-with-body -X PUT "$URL" -H 'content-type: application/pdf' \
  --data-binary @- >/dev/null
chiama POST "/t/$T/file/$ID/conferma" >/dev/null
SCARICA=$(chiama GET "/t/$T/file/$ID/download" | json .url)
test "$(curl -fsS "$SCARICA")" = "$CONTENUTO"
test -n "$(find /var/lib/haccp/file -type f -path "*$ID*" | head -1)"
echo '--- PDF di prova generato dal worker con Chromium e scaricato'
genera_pdf() {
  local exp stato pdf
  exp=$(chiama POST "/t/$T/export" '{"tipo":"prova"}' | json .id)
  for _ in $(seq 1 60); do
    stato=$(chiama GET "/t/$T/export/$exp" | json .stato)
    [ "$stato" = completato ] || [ "$stato" = errore ] && break
    sleep 2
  done
  [ "$stato" = completato ] ||
    { echo "export in stato: $stato"; journalctl -u haccp-worker -n 40 --no-pager; exit 1; }
  pdf=$(mktemp)
  curl -fsS -o "$pdf" "$(chiama GET "/t/$T/export/$exp" | json .url)"
  test "$(head -c 5 "$pdf")" = '%PDF-'
  rm -f "$pdf"
}
genera_pdf

echo '--- backup, prova di ripristino e ripristino reale (F-091)'
BACKUP=/opt/haccp/corrente/backup
"$BACKUP/backup.sh" >/dev/null
grep -q '"esito":"ok"' /var/lib/haccp/stato-backup/backup.json
"$BACKUP/prova-ripristino.sh"
grep -q '"esito":"ok"' /var/lib/haccp/stato-backup/prova-ripristino.json
# Il worker (utente haccp) legge gli esiti per l'allarme `backup.fallito`.
runuser -u haccp -- cat /var/lib/haccp/stato-backup/backup.json >/dev/null
# Un'azienda creata dopo il backup sparisce col ripristino; il file caricato prima resta.
chiama POST /tenant '{"ragioneSociale":"Dopo il backup"}' >/dev/null
test "$(chiama GET /me | json .membership.length)" = 2
CONFERMA=si "$BACKUP/ripristina.sh" >/dev/null
for _ in $(seq 1 60); do curl -fsS "$BASE/ready" >/dev/null 2>&1 && break; sleep 2; done
test "$(chiama GET /me | json .membership.length)" = 1
test "$(curl -fsS "$(chiama GET "/t/$T/file/$ID/download" | json .url)")" = "$CONTENUTO"

echo '=== aggiornamento (secondo giro di installa.sh): dati e file restano'
PRIMO=$(readlink -f /opt/haccp/corrente)
"$QUI/installa.sh"
test "$(readlink -f /opt/haccp/corrente)" != "$PRIMO"
test "$(chiama GET /me | json .membership.length)" = 1
test "$(chiama GET "/t/$T/file/$ID" | json .nome)" = prova.pdf
test "$(curl -fsS "$(chiama GET "/t/$T/file/$ID/download" | json .url)")" = "$CONTENUTO"
genera_pdf
echo 'Prova di installazione superata.'
