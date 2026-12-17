#!/usr/bin/env bash
# Fluxo de hotfix de código (docs/operations/HOTFIX.md).
#
#   scripts/hotfix.sh novo <slug>       cria hotfix/<slug> a partir de origin/main
#   scripts/hotfix.sh espelhar <sha>    cria espelho/<sha> a partir de origin/staging com o mesmo commit
#
# O release é um commit com a árvore de staging: hotfix que fica só no main some no próximo
# release. Por isso todo hotfix precisa de PAR em staging (comando `espelhar`).
set -euo pipefail

cmd="${1:-}"
arg="${2:-}"

case "$cmd" in
  novo)
    [ -n "$arg" ] || { echo "uso: scripts/hotfix.sh novo <slug>" >&2; exit 2; }
    git fetch origin main staging --quiet
    git switch -c "hotfix/$arg" origin/main
    echo "Branch hotfix/$arg criada de origin/main. Corrija, commite com 'Feedback: <id>' e abra a PR para main."
    ;;
  espelhar)
    [ -n "$arg" ] || { echo "uso: scripts/hotfix.sh espelhar <sha>" >&2; exit 2; }
    git fetch origin main staging --quiet
    curto=$(git rev-parse --short "$arg")
    git switch -c "espelho/$curto" origin/staging
    if ! git cherry-pick -x "$arg"; then
      echo "Conflito: resolva (a tela do staging pode ter mudado), git cherry-pick --continue e abra a PR para staging." >&2
      exit 1
    fi
    echo "Branch espelho/$curto criada de origin/staging com o commit $curto. Abra a PR para staging."
    ;;
  *)
    echo "uso: scripts/hotfix.sh novo <slug> | espelhar <sha>" >&2
    exit 2
    ;;
esac
