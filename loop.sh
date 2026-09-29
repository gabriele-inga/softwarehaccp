#!/usr/bin/env bash
# Loop automatico: una sessione Claude Code nuova ogni (fino a) 5 feature.
# Si ferma quando Claude risponde BACKLOG_COMPLETATO, quando un giro
# non produce commit, o dopo MAX_ITER iterazioni.
#
# Uso: ./loop.sh [MAX_ITER]
set -euo pipefail

MAX_ITER="${1:-20}"
PROMPT="$(sed -n '/^---$/,/^---$/p' PROMPT_FASE2_LOOP.md | sed '1d;$d')"

for i in $(seq 1 "$MAX_ITER"); do
  echo "=== Iterazione $i / $MAX_ITER ==="
  before="$(git rev-parse HEAD)"

  # acceptEdits: modifica file senza chiedere; i comandi shell restano
  # limitati a quelli elencati in --allowedTools. Adatta la lista al tuo stack.
  output="$(claude -p "$PROMPT" \
    --permission-mode acceptEdits \
    --allowedTools "Read,Write,Edit,Glob,Grep,Bash(npm *),Bash(npx *),Bash(pnpm *),Bash(git add *),Bash(git commit *),Bash(git status),Bash(git diff *),Bash(docker *)" \
    2>&1 | tee -a loop.log)"

  if grep -q "BACKLOG_COMPLETATO" <<<"$output"; then
    echo "Backlog completato (o restano solo feature bloccate)."
    exit 0
  fi

  if [ "$(git rev-parse HEAD)" = "$before" ]; then
    echo "Nessun commit in questa iterazione: mi fermo. Controlla PROGRESS.md e loop.log."
    exit 1
  fi
done

echo "Raggiunto il limite di $MAX_ITER iterazioni."
