#!/bin/sh
# F-257: rifà la semina dei dati demo e le prove E2E legate a «oggi» con l'orologio fissato alle
# 23:30 UTC di oggi (a Roma 00:30 in inverno, 01:30 con l'ora legale: già il giorno dopo).
# Richiede libfaketime (`apt-get install faketime`). Argomenti extra passano a Playwright.
set -eu
if ! command -v faketime >/dev/null 2>&1; then
  echo "faketime non installato: apt-get install faketime (o brew install libfaketime)" >&2
  exit 1
fi
ORA="$(date -u +%Y-%m-%d) 23:30:00"
echo "Orologio fissato a $ORA UTC"
TZ=UTC exec faketime -f "@$ORA" playwright test \
  test/giacenze.spec.ts test/lotti-produzione.spec.ts test/qr-fotocamera.spec.ts \
  test/oggi.spec.ts test/igiene.spec.ts test/spedizioni.spec.ts \
  test/tardivo.spec.ts test/demo.spec.ts "$@"
