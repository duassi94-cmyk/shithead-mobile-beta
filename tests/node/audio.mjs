// node tests/node/audio.mjs → o áudio do jogo tem um dono só: js/servicos/som.js.
// Confere, lendo o código:
//   1. nenhum outro arquivo do jogo (js/, index.html) cria áudio, liga sons ao alto-falante,
//      mexe em volume ou na sessão de áudio (tocar som: só pela API SoundEngine);
//   2. em som.js, os efeitos saem só por saida(nome) (que passa pelo mestre e pelo limitador):
//      a ligação direta ao alto-falante (ctx.destination) só existe na criação do caminho fixo
//      e na medição (que a desvia para um medidor).
// Volume medido de verdade: SoundEngine.medirSessao (cena som-volume, no navegador ou celular).
import { readdirSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { RAIZ, lerArquivo } from './comum.mjs';

const DONO = 'js/servicos/som.js';
const PROIBIDO = /\b(?:webkit)?AudioContext\b|OfflineAudioContext|\.create(?:Gain|Oscillator|BufferSource|DynamicsCompressor|BiquadFilter|Analyser|MediaElementSource)\b|\.destination\b|audioSession|new Audio\(|<audio\b|\.volume\s*=/;
const problemas = [];
function arquivos(dir) {
  return readdirSync(resolve(RAIZ, dir)).flatMap(n => {
    const p = `${dir}/${n}`;
    return statSync(resolve(RAIZ, p)).isDirectory() ? arquivos(p) : (/\.(js|html)$/.test(n) ? [p] : []);
  });
}
const semComentarios = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1').replace(/<!--[\s\S]*?-->/g, '');
for (const arq of [...arquivos('js'), 'index.html']) {
  if (arq === DONO) continue;
  semComentarios(lerArquivo(arq)).split('\n').forEach((l, i) => {
    const m = l.match(PROIBIDO);
    if (m) problemas.push(`${arq}:${i + 1}: "${m[0]}" fora de ${DONO} (o áudio é só dele; toque sons pela API SoundEngine)`);
  });
}
const som = semComentarios(lerArquivo(DONO));
const diretas = (som.match(/\.connect\(ctx\.destination\)/g) || []).length;
if (diretas > 3) problemas.push(`${DONO}: ${diretas} ligações diretas ao alto-falante (o esperado: o caminho fixo e a medição, 3); efeito novo sai por saida(nome)`);
const efeitos = (som.match(/\.connect\(saida\(/g) || []).length;
if (efeitos < 14) problemas.push(`${DONO}: só ${efeitos} saídas por saida(nome); todo efeito sai por ela`);
if (!/function garantir\(\)/.test(som) || !/function tocar\(nome[,)]/.test(som)) problemas.push(`${DONO}: faltam garantir() ou tocar() (a porta única dos sons)`);

const ok = !problemas.length;
console.log(JSON.stringify({ teste: 'audio', ok, saidas: efeitos, diretas, problemas }));
process.exitCode = ok ? 0 : 1;
