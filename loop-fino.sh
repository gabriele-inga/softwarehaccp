#!/usr/bin/env bash
# Loop fino a un obiettivo: una sessione Claude Code nuova ogni (fino a) 5 feature,
# finché la feature OBIETTIVO non risulta [x] in FEATURES.md.
# - Se Claude segnala il limite di sessione/uso, aspetta e riprova (non esce).
# - Esce se un giro finisce senza commit per altri motivi, se risponde
#   BACKLOG_COMPLETATO o dopo MAX_ITER giri.
#
# Uso: ./loop-fino.sh F-033 [MAX_ITER] [ATTESA_LIMITE_SEC]
set -euo pipefail

OBIETTIVO="${1:?Uso: ./loop-fino.sh F-XXX [MAX_ITER] [ATTESA_LIMITE_SEC]}"
MAX_ITER="${2:-60}"
ATTESA_LIMITE="${3:-1800}"

PROMPT="$(sed -n '/^---$/,/^---$/p' PROMPT_FASE2_LOOP.md | sed '1d;$d')"
PROMPT="$PROMPT
Nota: se in FEATURES.md c'è una feature [~] rimasta da un giro interrotto (nessun commit), riprendila da dove è rimasta invece di sceglierne un'altra."

obiettivo_fatto() { grep -qE "^### \[x\] ${OBIETTIVO} " FEATURES.md; }

for i in $(seq 1 "$MAX_ITER"); do
  if obiettivo_fatto; then
    echo "Obiettivo ${OBIETTIVO} completato."
    exit 0
  fi
  echo "=== Iterazione $i / $MAX_ITER (obiettivo ${OBIETTIVO}) — $(date '+%F %T') ==="
  before="$(git rev-parse HEAD)"

  output="$(claude -p "$PROMPT" \
    --permission-mode acceptEdits \
    --allowedTools "Read,Write,Edit,Glob,Grep,Bash(npm *),Bash(npx *),Bash(pnpm *),Bash(git add *),Bash(git commit *),Bash(git status),Bash(git diff *),Bash(docker *)" \
    2>&1 | tee -a loop.log)" || true

  if grep -q "BACKLOG_COMPLETATO" <<<"$output"; then
    echo "Backlog completato (o restano solo feature bloccate)."
    exit 0
  fi

  if [ "$(git rev-parse HEAD)" = "$before" ]; then
    if grep -qiE "session limit|usage limit|limit reached|resets [0-9]" <<<"$output"; then
      echo "Limite di sessione raggiunto: attendo ${ATTESA_LIMITE}s e riprovo."
      sleep "$ATTESA_LIMITE"
      continue
    fi
    echo "Nessun commit in questa iterazione: mi fermo. Controlla PROGRESS.md e loop.log."
    exit 1
  fi
done

if obiettivo_fatto; then
  echo "Obiettivo ${OBIETTIVO} completato."
  exit 0
fi
echo "Raggiunto il limite di $MAX_ITER iterazioni senza completare ${OBIETTIVO}."
exit 2
