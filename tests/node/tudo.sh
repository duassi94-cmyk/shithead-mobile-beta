#!/bin/sh
# Todos os testes em Node, em paralelo: motor, run, catálogo, módulos, carga, estado, ganchos, poderes, modos, docs, audio, fuzz (5 x 200),
# árvores (andar 2, Lendários, Duos, afinidade: casos e fuzz com esses poderes, 2 x 400)
# e os cenários da tela (cenarios/*.mjs, na bancada: jogo inteiro sem navegador).
# Uso: sh tests/node/tudo.sh   → resumo de cada um; termina com erro se algum falhar
# (pelo código de saída de cada teste: um que quebre com exceção também conta como falha).
# "digitais" imprime o resumo das partidas: numa reorganização, ele tem de ficar igual.
cd "$(dirname "$0")" || exit 1
T=$(mktemp -d)
PIDS=""
rodar() { saida=$1; shift; node "$@" > "$T/$saida" 2>&1 & PIDS="$PIDS $!"; }
rodar 1 motor.mjs
rodar 2 run.mjs
rodar 3 catalogo.mjs
rodar 4 modulos.mjs
rodar 5 carga.mjs
rodar 6 estado.mjs
rodar 7 ganchos.mjs
rodar 9 poderes.mjs
rodar b modos.mjs
rodar t textos.mjs
rodar s frases-soltas.mjs
rodar 8 docs.mjs
rodar a audio.mjs
rodar ar1 arvores.mjs 400 4242
rodar ar2 arvores.mjs 400 1729
rodar ar3 portas.mjs 400 2468
rodar ar4 encosta.mjs 400 3691
for w in 1 2 3 4 5; do rodar "f$w" fuzz.mjs 200 $((w * 7919)); done
rodar z digitais.mjs 100
for c in cenarios/*.mjs; do case $c in */comum.mjs) ;; *) rodar "c$(basename "$c" .mjs)" "$c";; esac; done
falhou=0
for p in $PIDS; do wait "$p" || falhou=1; done
cat "$T"/1 "$T"/2 "$T"/3 "$T"/4 "$T"/5 "$T"/6 "$T"/7 "$T"/8 "$T"/9 "$T"/b "$T"/t "$T"/s "$T"/a "$T"/ar* "$T"/f* "$T"/c* "$T"/z
rm -rf "$T"
if [ "$falhou" -ne 0 ]; then echo "FALHOU"; exit 1; fi
echo "TUDO OK"
