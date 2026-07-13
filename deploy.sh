#!/usr/bin/env bash
#
# deploy.sh — Publica o Painel de Produção por Vistoriador no Netlify.
#
# O painel é o MESMO código pra todas as marcas; o que muda é a variável
# VITE_DEFAULT_BRAND (trava o painel numa marca e esconde o seletor). Cada
# marca tem um site próprio no Netlify. Este script builda com a marca certa
# e publica no site correspondente — evita errar a marca no deploy manual.
#
# Uso:
#   ./deploy.sh                # publica TODAS as marcas + o geral
#   ./deploy.sh starcheck      # publica só a Starcheck
#   ./deploy.sh starcheck log  # publica Starcheck e Log
#   ./deploy.sh geral          # publica só o painel geral (seletor de marca)
#
# Alvos válidos: starcheck  velox  tokyo  log  geral  (ou all/todos = tudo)
#
# Compatível com o bash 3.2 do macOS (sem arrays associativos).
#
set -euo pipefail

cd "$(dirname "$0")"

NETLIFY_BIN="$(command -v netlify || echo /opt/homebrew/bin/netlify)"

ORDEM="starcheck velox tokyo log geral"

# Mapa marca -> "VITE_DEFAULT_BRAND|siteId|url". Fonte única de verdade.
alvo_info() {
  case "$1" in
    starcheck) echo "STARCHECK|8d5dd052-a2f9-4f15-99dd-eedb1a749f4e|https://producao-starcheck.netlify.app" ;;
    velox)     echo "VELOX|f008ecfc-71ef-485a-a773-be0a1add6ea0|https://producao-velox.netlify.app" ;;
    tokyo)     echo "TOKYO|4387ac93-ab6d-48cb-820b-910dc483f52f|https://producao-tokyo.netlify.app" ;;
    log)       echo "LOG|972e159b-9f40-447e-8edd-544e8e69df4f|https://producao-log.netlify.app" ;;
    geral)     echo "ALL|c04b4eba-3836-41c4-8be7-e96f022143df|https://producao-brave-geral.netlify.app" ;;
    *) return 1 ;;
  esac
}

# Normaliza um argumento (aceita apelidos) para a chave canônica.
normaliza() {
  case "$(echo "$1" | tr '[:upper:]' '[:lower:]')" in
    all|todos|tudo)            echo "__ALL__" ;;
    starcheck|stc)             echo "starcheck" ;;
    velox|vlx)                 echo "velox" ;;
    tokyo|tky)                 echo "tokyo" ;;
    log)                       echo "log" ;;
    geral|all-brands|selector) echo "geral" ;;
    *) return 1 ;;
  esac
}

# Resolve os alvos a partir dos argumentos.
targets=""
if [ $# -eq 0 ]; then
  targets="$ORDEM"
else
  for arg in "$@"; do
    key="$(normaliza "$arg")" || { echo "Alvo desconhecido: '$arg' (use: starcheck velox tokyo log geral)" >&2; exit 1; }
    if [ "$key" = "__ALL__" ]; then targets="$ORDEM"; break; fi
    targets="$targets $key"
  done
fi

echo "==> Alvos:$targets"
echo

ok=""; fail=""
for t in $targets; do
  info="$(alvo_info "$t")"
  brand="${info%%|*}"; rest="${info#*|}"
  site="${rest%%|*}"; url="${rest#*|}"

  echo "──────────────────────────────────────────────"
  echo "[$t] build (VITE_DEFAULT_BRAND=$brand)"
  if ! VITE_DEFAULT_BRAND="$brand" npm run build >"/tmp/deploy_${t}.log" 2>&1; then
    echo "[$t] FALHOU no build — veja /tmp/deploy_${t}.log"
    fail="$fail $t"; continue
  fi
  echo "[$t] deploy -> $url"
  if out="$("$NETLIFY_BIN" deploy --prod --dir=dist --site="$site" 2>&1)" \
     && echo "$out" | grep -q "Production deploy is live"; then
    echo "[$t] OK"
    ok="$ok $t"
  else
    echo "[$t] FALHOU no deploy"
    echo "$out" | tail -8
    fail="$fail $t"
  fi
  echo
done

echo "══════════════════════════════════════════════"
echo "Resumo:"
[ -n "$ok" ]   && echo "  OK:   $ok"
[ -n "$fail" ] && echo "  FALHA:$fail"
[ -n "$fail" ] && exit 1 || exit 0
