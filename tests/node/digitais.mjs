// node tests/node/digitais.mjs [partidas=100] → impressão digital de partidas do Escalada.
// Joga partidas só de bots com tudo fixo (semente da mesa, builds, e até o Math.random da IA)
// e imprime um resumo (hash) das mesas finais. Duas versões do código que se comportam igual
// dão o MESMO resumo: serve para provar que uma reorganização não mudou nada.
//   antes:  git stash / git worktree do commit anterior → node tests/node/digitais.mjs
//   depois: node tests/node/digitais.mjs   (os dois resumos têm de bater)
import { carregarNucleo, carregarTeste } from './comum.mjs';
let x = 20261201;
Math.random = () => { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; return x / 4294967296; };
const { Core, AIEngine, Mods, stateDigest } = await carregarNucleo();
carregarTeste('escalada-motor.js');
const N = Number(process.argv[2] || 100);
const ids = Mods.REGISTRO.filter(m => m.familia === 'melhoria' && m.andar === 1).map(m => m.id);
const rels = Mods.REGISTRO.filter(m => m.familia === 'reliquia').map(m => m.id);
const CASA = { decks: 1, jokers: 1, p2: true, draw2: 1, p7: true, p10: true, after10: 'next', pjoker: true, multijoker: 'once', p48: true, mode48: 'sequence', burn48: false, count48: 8, bigPile: null };
const hex = () => Array.from({ length: 32 }, () => '0123456789abcdef'[Math.floor(Math.random() * 16)]).join('');
let h = 2166136261, acoes = 0;
const mistura = (s) => { for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0; };
for (let k = 0; k < N; k++) {
  const n = 3 + (k % 3), slots = [], jogadores = {};
  for (let i = 0; i < n; i++) {
    slots.push({ id: 'b' + i, name: 'B' + i, type: 'bot', persona: ['easy', 'medium', 'hard'][i % 3] });
    const build = {}; ids.forEach(id => { if (Math.random() < 0.3) build[id] = 1 + Math.floor(Math.random() * 3); });
    const r = rels.filter(() => Math.random() < 0.1);
    jogadores['b' + i] = { T: 2 + Math.floor(Math.random() * 3), mods: Mods.nivelEfetivo(build, r) };
  }
  const boss = k % 4 === 0 ? { id: ['coveiro', 'rainha', 'barao', 'espelho'][(k / 4) % 4], bossId: 'b0', alvo: 'b1' } : null;
  const S = Core.deal({ rules: { ...CASA, decks: n >= 5 ? 2 : 1 }, slots, seed: hex(), mode: 'escalada', escalada: { jogadores, boss } }).state;
  S.players.forEach((p, i) => AIEngine.performInitialSwap(S, i));
  Core.startIfReady(S);
  let g = 0; while (S.phase === 'SPEED_TIE' && g++ < 10) Core.speedWin(S, S.tieContext.candidates[0]);
  let a = 0;
  while (S.phase === 'PLAY' && a++ < 3000) { const ac = AIEngine.decideTurnAction(S, S.turnIdx); if (!ac) break; Core.apply(S, S.players[S.turnIdx].id, ac); }
  acoes += a;
  mistura(stateDigest(S) + '|' + (S.escapeOrder || []).join(',') + '|' + S.loserId + '|' + (S.burnedCount || 0));
}
console.log(JSON.stringify({ teste: 'digitais', partidas: N, acoes, resumo: h.toString(16) }));
