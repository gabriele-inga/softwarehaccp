#!/usr/bin/env bash
# F-090: prova di avvio da zero dello stack di produzione con segreti casuali, poi smontaggio.
# Uso: infra/smoke-test.sh  (richiede Docker con compose v2). Esce con 0 se /ready è verde.
set -euo pipefail
cd "$(dirname "$0")"
PROGETTO=haccp-smoke
PORTA=${PORTA_SMOKE:-8088}
ENV_FILE=$(mktemp)
casuale() { head -c 32 /dev/urandom | base64 | tr -d '/+=' | head -c 40; }
cat > "$ENV_FILE" <<FINE
URL_PUBBLICO=http://localhost:$PORTA
PORTA_HTTP=$PORTA
PORTA_HTTPS=$((PORTA + 1))
POSTGRES_PASSWORD=$(casuale)
APP_DB_PASSWORD=$(casuale)
AUTH_SECRET=$(casuale)$(casuale)
DUE_FATTORI_CHIAVE=$(head -c 32 /dev/urandom | base64)
STORAGE_ACCESS_KEY=smoke-storage
STORAGE_SECRET_KEY=$(casuale)
SMTP_URL=smtp://localhost:25
EMAIL_MITTENTE=Registri HACCP <noreply@localhost>
OPERATORE_EMAIL=operatore@esempio.it
CA_AGGIUNTIVA=${CA_AGGIUNTIVA:-./docker/ca-vuota.crt}
RESTIC_REPOSITORY=/repository
RESTIC_PASSWORD=$(casuale)
FINE
dc() { docker compose -p "$PROGETTO" -f docker-compose.prod.yml --env-file "$ENV_FILE" "$@"; }
pulisci() {
  if [ "${MANTIENI:-0}" != 1 ]; then dc down -v --remove-orphans >/dev/null 2>&1 || true; fi
  rm -f "$ENV_FILE"
}
trap pulisci EXIT

dc up -d --build --wait --wait-timeout 300
echo "--- /ready"
curl -fsS "http://localhost:$PORTA/ready"
echo
echo "--- /api/v1/ping"
curl -fsS "http://localhost:$PORTA/api/v1/ping"
echo
echo "--- PWA e header di sicurezza"
curl -fsSI "http://localhost:$PORTA/" | grep -i '^content-security-policy:'
curl -fsS "http://localhost:$PORTA/qualsiasi/rotta" | grep -q '<div id="root">'
echo "--- rete interna: solo Caddy pubblica porte; PostgreSQL e storage senza uscita"
pubblicate=$(docker ps --filter "label=com.docker.compose.project=$PROGETTO" \
  --format '{{.Names}} {{.Ports}}' | grep -- '->' | grep -v -- '-web-' || true)
test -z "$pubblicate" || { echo "porte pubblicate inattese: $pubblicate"; exit 1; }
test "$(docker network inspect "${PROGETTO}_dati" --format '{{.Internal}}')" = true
echo "--- file: caricamento e scaricamento con URL firmati attraverso Caddy"
BASE="http://localhost:$PORTA"
COOKIE=$(mktemp)
json() { node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>{const v=JSON.parse(d);console.log(eval('v'+process.argv[1]))})" "$1"; }
chiama() { # metodo percorso [corpo]
  curl -sS --fail-with-body -b "$COOKIE" -c "$COOKIE" -X "$1" "$BASE/api/v1$2" -H 'X-Requested-With: haccp' \
    -H "Origin: $BASE" ${3:+-H 'content-type: application/json' --data "$3"}
}
chiama POST /auth/registrazione '{"email":"smoke@esempio.it","password":"una-password-di-prova-lunga","nome":"Smoke"}' >/dev/null
T=$(chiama POST /tenant '{"ragioneSociale":"Prova smoke"}' | json .id)
# L'amministratore deve attivare la verifica in due passaggi (F-011): codice TOTP calcolato qui.
SEGRETO=$(chiama POST /auth/2fa/attiva | json .segreto)
CODICE=$(node -e "
const b32='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';let bit='';
for(const c of process.argv[1].replace(/[\s=]/g,'').toUpperCase())bit+=b32.indexOf(c).toString(2).padStart(5,'0');
const k=Buffer.from(bit.match(/.{8}/g).map(x=>parseInt(x,2)));
const t=Buffer.alloc(8);t.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)));
const h=require('crypto').createHmac('sha1',k).update(t).digest();const o=h[19]&15;
console.log(String((h.readUInt32BE(o)&0x7fffffff)%1e6).padStart(6,'0'));" "$SEGRETO")
chiama POST /auth/2fa/conferma "{\"codice\":\"$CODICE\"}" >/dev/null
CONTENUTO='%PDF-1.7 prova smoke'
SHA=$(printf '%s' "$CONTENUTO" | sha256sum | cut -d' ' -f1)
RISPOSTA=$(chiama POST "/t/$T/file/upload-url" "{\"nome\":\"prova.pdf\",\"mime\":\"application/pdf\",\"dimensione\":${#CONTENUTO},\"sha256\":\"$SHA\",\"funzionalita\":\"documenti\",\"sedeId\":null}")
URL=$(printf '%s' "$RISPOSTA" | json .url)
ID=$(printf '%s' "$RISPOSTA" | json .fileId)
case "$URL" in "$BASE"/haccp/*) ;; *) echo "URL di caricamento inatteso: $URL"; exit 1 ;; esac
printf "%s" "$CONTENUTO" | curl -sS --fail-with-body -X PUT "$URL" -H 'content-type: application/pdf' --data-binary @- >/dev/null
chiama POST "/t/$T/file/$ID/conferma" >/dev/null
SCARICA=$(chiama GET "/t/$T/file/$ID/download" | json .url)
test "$(curl -fsS "$SCARICA")" = "$CONTENUTO"
echo "--- PDF di prova generato dal worker (Chromium nell'immagine) e scaricato"
EXP=$(chiama POST "/t/$T/export" '{"tipo":"prova"}' | json .id)
for _ in $(seq 1 60); do
  STATO=$(chiama GET "/t/$T/export/$EXP" | json .stato)
  [ "$STATO" = completato ] || [ "$STATO" = errore ] && break
  sleep 2
done
test "$STATO" = completato || { echo "export in stato: $STATO"; dc logs worker | tail -30; exit 1; }
PDF=$(chiama GET "/t/$T/export/$EXP" | json .url)
FILE_PDF=$(mktemp)
curl -fsS -o "$FILE_PDF" "$PDF"
test "$(head -c 5 "$FILE_PDF")" = '%PDF-'
rm -f "$FILE_PDF"
echo "--- backup, prova di ripristino e ripristino reale (F-091)"
dc exec -T backup /opt/backup/backup.sh >/dev/null
dc exec -T backup cat /stato/backup.json | grep -q '"esito":"ok"'
dc exec -T backup /opt/backup/prova-ripristino.sh
dc exec -T backup cat /stato/prova-ripristino.json | grep -q '"esito":"ok"'
# Un'azienda creata dopo il backup sparisce col ripristino; il file caricato prima resta.
chiama POST /tenant '{"ragioneSociale":"Dopo il backup"}' >/dev/null
test "$(chiama GET /me | json .membership.length)" = 2
dc stop api worker >/dev/null
dc exec -T -e CONFERMA=si backup /opt/backup/ripristina.sh >/dev/null
dc start api worker >/dev/null
for _ in $(seq 1 60); do curl -fsS "$BASE/ready" >/dev/null 2>&1 && break; sleep 2; done
curl -fsS "$BASE/ready" >/dev/null
test "$(chiama GET /me | json .membership.length)" = 1
test "$(chiama GET "/t/$T/file/$ID" | json .nome)" = prova.pdf
rm -f "$COOKIE"
echo "Smoke test superato."
