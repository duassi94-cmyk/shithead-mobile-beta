#!/bin/sh
# As cenas no WebKit (o motor do Safari) com perfis de iPhone, dentro do container oficial do
# Playwright: o WebKit e as bibliotecas dele ficam isolados, sem instalar nada no sistema.
# Uso (com o servidor local rodando: python3 tests/ferramentas/servidor.py):
#   sh tests/ferramentas/webkit/webkit-cenas.sh                  → todas as cenas, 4 perfis de iPhone
#   sh tests/ferramentas/webkit/webkit-cenas.sh troca-mao,resumo  → só essas
#   PERFIS="iPhone 13" sh tests/ferramentas/webkit/webkit-cenas.sh
# Primeira vez: (cd tests/ferramentas/webkit && npm install) e docker pull da imagem abaixo.
# Capturas de tela em tests/ferramentas/webkit/resultados/ (fora do git).
cd "$(dirname "$0")" || exit 1
IMAGEM=mcr.microsoft.com/playwright:v1.65.2-noble   # mesma versão do package.json
[ -d node_modules/playwright ] || { echo "Falta instalar: (cd $(pwd) && npm install)"; exit 1; }
exec docker run --rm --network host --ipc=host --init \
  --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -e BASE="${BASE:-http://localhost:8765/}" ${PERFIS:+-e PERFIS="$PERFIS"} \
  -v "$(pwd)":/w -w /w "$IMAGEM" node webkit-cenas.mjs "$@"
