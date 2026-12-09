#!/bin/sh
# Os testes de design (cenas, layout e regressão visual) locais, no container do Playwright,
# com saída curta: só as falhas e uma linha de resumo (design.mjs explica as opções).
# Uso: sh tests/ferramentas/webkit/design.sh [cenas|layout|regressao|tudo]
#   CENAS=a,b  PERFIS="iPhone 13"  MOTOR=chromium  FOTOS=a,b  VERBOSO=1
# Sobe o servidor local sem cache (tests/ferramentas/servidor.py) se a porta 8765 estiver livre,
# e o desliga no fim. Primeira vez: (cd tests/ferramentas/webkit && npm install) e docker pull.
cd "$(dirname "$0")" || exit 1
IMAGEM=mcr.microsoft.com/playwright:v1.65.2-noble   # mesma versão do package.json
[ -d node_modules/playwright ] || { echo "Falta instalar: (cd $(pwd) && npm install)"; exit 1; }
SERV=
if ! curl -s -o /dev/null http://localhost:8765/; then
  python3 ../servidor.py 8765 >/dev/null 2>&1 & SERV=$!
  for i in 1 2 3 4 5 6 7 8 9 10; do curl -s -o /dev/null http://localhost:8765/ && break; sleep 0.3; done
fi
docker run --rm --network host --ipc=host --init \
  --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -e BASE="${BASE:-http://localhost:8765/}" \
  ${PERFIS:+-e PERFIS="$PERFIS"} ${CENAS:+-e CENAS="$CENAS"} ${MOTOR:+-e MOTOR="$MOTOR"} \
  ${FOTOS:+-e FOTOS="$FOTOS"} ${VERBOSO:+-e VERBOSO="$VERBOSO"} \
  -v "$(pwd)":/w -w /w "$IMAGEM" node design.mjs "$@"
R=$?
[ -n "$SERV" ] && kill "$SERV"
exit $R
