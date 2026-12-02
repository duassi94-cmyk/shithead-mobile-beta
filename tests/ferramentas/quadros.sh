#!/bin/sh
# Quadros de um vídeo de relato (gravação de tela do celular), para ver o glitch quadro a quadro.
# Uso: sh tests/ferramentas/quadros.sh VIDEO [SAIDA] [INICIO] [DURACAO]
#   sem INICIO: uma folha com o vídeo inteiro (4 quadros por segundo, 6 colunas) -> SAIDA/folha.png
#   com INICIO e DURACAO (segundos): o trecho em 15 quadros por segundo -> SAIDA/trecho.png
#     e cada quadro em tamanho real -> SAIDA/q-001.png, q-002.png...
# Precisa do ffmpeg. Depois, compare com uma cena (tests/cenas.js) que reproduza o momento.
set -e
VIDEO=$1
SAIDA=${2:-quadros}
[ -n "$VIDEO" ] && [ -f "$VIDEO" ] || { echo "Uso: sh tests/ferramentas/quadros.sh VIDEO [SAIDA] [INICIO] [DURACAO]"; exit 1; }
command -v ffmpeg >/dev/null || { echo "Precisa do ffmpeg instalado"; exit 1; }
mkdir -p "$SAIDA"
ffprobe -v error -show_entries format=duration:stream=width,height -of compact "$VIDEO" | head -2
if [ -z "$3" ]; then
  ffmpeg -v error -y -i "$VIDEO" -vf "fps=4,scale=192:-1,tile=6x6" -frames:v 1 "$SAIDA/folha.png"
  echo "folha: $SAIDA/folha.png (cada quadro = 0,25 s, da esquerda para a direita)"
else
  DUR=${4:-1}
  ffmpeg -v error -y -ss "$3" -t "$DUR" -i "$VIDEO" -vf "fps=15,scale=384:-1,tile=4x4" -frames:v 1 "$SAIDA/trecho.png"
  ffmpeg -v error -y -ss "$3" -t "$DUR" -i "$VIDEO" -vf "fps=15" "$SAIDA/q-%03d.png"
  echo "trecho: $SAIDA/trecho.png e $(ls "$SAIDA"/q-*.png | wc -l) quadros em $SAIDA/q-*.png"
fi
