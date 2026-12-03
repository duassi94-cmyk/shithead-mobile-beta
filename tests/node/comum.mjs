// Base dos testes em Node: o jogo é feito para o navegador, então aqui criamos um
// window/location falso, carregamos os módulos ES de js/ e os testes clássicos de tests/
// (os mesmos que rodam no navegador). Node 18+, sem npm e sem dependências.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

export const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
globalThis.window = globalThis;
globalThis.location = { hostname: 'localhost', pathname: '/' };

const mod = (p) => import(resolve(RAIZ, p));
export async function carregarNucleo() {
  const [{ Core }, { RulesEngine }, { AIEngine }, { Mods }, { Escalada }, { stateDigest }, { ganchosDe, ganchosDoJogador }] = await Promise.all([
    mod('js/nucleo/motor.js'), mod('js/nucleo/regras.js'), mod('js/bots/ia.js'),
    mod('js/nucleo/modificadores.js'), mod('js/nucleo/escalada/run.js'), mod('js/nucleo/sorteio.js'), mod('js/nucleo/escalada/ganchos.js')]);
  const Ganchos = { de: ganchosDe, doJogador: ganchosDoJogador }; // o mesmo que js/ponte.js publica para a tela
  Object.assign(globalThis, { Core, RulesEngine, AIEngine, Mods, Escalada, stateDigest, Ganchos });
  return { Core, RulesEngine, AIEngine, Mods, Escalada, stateDigest, Ganchos };
}

// Regras "Da casa" (as mesmas dos testes clássicos de tests/ e do estilo pronto do jogo)
export const CASA = Object.freeze({ decks: 1, jokers: 1, p2: true, draw2: 1, p7: true, p10: true, after10: 'next', pjoker: true,
  multijoker: 'once', p48: true, mode48: 'sequence', burn48: false, count48: 8, bigPile: null });
// Sorteio determinístico (mesma semente = mesma sequência) e semente de mesa em hexadecimal
export function lcg(semente) {
  let x = semente >>> 0;
  return () => { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; return x / 4294967296; };
}
export const hex = (rnd) => Array.from({ length: 32 }, () => '0123456789abcdef'[Math.floor(rnd() * 16)]).join('');

// Uma partida só de bots, do jeito que o jogo faz: distribuir, trocas da IA, começar,
// empate de velocidade e jogadas até o fim (ou o limite). Use depois de carregarNucleo().
export function jogarSoBots(config, limite = 4000) {
  const { Core, AIEngine } = globalThis;
  const S = Core.deal(config).state;
  S.players.forEach((p, i) => AIEngine.performInitialSwap(S, i));
  Core.startIfReady(S);
  let g = 0; while (S.phase === 'SPEED_TIE' && g++ < 10) Core.speedWin(S, S.tieContext.candidates[0]);
  let acoes = 0, recusas = 0;
  while (S.phase === 'PLAY' && acoes < limite) {
    const ac = AIEngine.decideTurnAction(S, S.turnIdx);
    if (!ac) break;
    if (!Core.apply(S, S.players[S.turnIdx].id, ac).ok) recusas++;
    acoes++;
  }
  return { S, acoes, recusas, fim: S.phase === 'GAMEOVER' };
}
// Avalia um teste clássico de tests/ (ele se publica em window, ex.: EscaladaMotor)
export function carregarTeste(nome) {
  (0, eval)(readFileSync(resolve(RAIZ, 'tests', nome), 'utf8'));
}
export const lerArquivo = (p) => readFileSync(resolve(RAIZ, p), 'utf8');
