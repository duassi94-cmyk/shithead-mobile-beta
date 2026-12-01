#!/bin/sh
# Todos os testes em Node, em paralelo: motor, run, catálogo, módulos e fuzz (5 x 200 partidas).
# Uso: sh tests/node/tudo.sh   → resumo de cada um; termina com erro se algum falhar.
# "digitais" imprime o resumo das partidas: numa reorganização, ele tem de ficar igual.
cd "$(dirname "$0")" || exit 1
T=$(mktemp -d)
node motor.mjs > "$T/1" 2>&1 &
node run.mjs > "$T/2" 2>&1 &
node catalogo.mjs > "$T/3" 2>&1 &
node modulos.mjs > "$T/4" 2>&1 &
node digitais.mjs 100 > "$T/5" 2>&1 &
for w in 1 2 3 4 5; do node fuzz.mjs 200 $((w * 7919)) > "$T/f$w" 2>&1 & done
wait
cat "$T"/1 "$T"/2 "$T"/3 "$T"/4 "$T"/f* "$T"/5
if grep -q '"ok":false' "$T"/* || ! grep -q '"ok":true' "$T"/1; then rm -rf "$T"; echo "FALHOU"; exit 1; fi
rm -rf "$T"; echo "TUDO OK"
