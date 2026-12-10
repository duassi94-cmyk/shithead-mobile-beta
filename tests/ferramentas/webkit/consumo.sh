#!/bin/sh
# Consumo de uma partida de bots (consumo.mjs), no container do Playwright, com Chromium.
# Uso: sh tests/ferramentas/webkit/consumo.sh   (SEGUNDOS=30 LENTIDAO=4)
cd "$(dirname "$0")" || exit 1
IMAGEM=mcr.microsoft.com/playwright:v1.65.2-noble   # mesma versão do package.json
SERV=
if ! curl -s -o /dev/null http://localhost:8765/; then
  python3 ../servidor.py 8765 >/dev/null 2>&1 & SERV=$!
  for i in 1 2 3 4 5 6 7 8 9 10; do curl -s -o /dev/null http://localhost:8765/ && break; sleep 0.3; done
fi
docker run --rm --network host --ipc=host --init --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -e BASE="${BASE:-http://localhost:8765/}" ${SEGUNDOS:+-e SEGUNDOS="$SEGUNDOS"} ${LENTIDAO:+-e LENTIDAO="$LENTIDAO"} \
  -v "$(pwd)":/w -w /w "$IMAGEM" node consumo.mjs
R=$?
[ -n "$SERV" ] && kill "$SERV"
exit $R
