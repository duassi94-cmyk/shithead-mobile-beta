// node tests/node/digitais.mjs [partidas=100] → impressão digital de partidas do Escalada e da run.
// Joga partidas só de bots com tudo fixo (semente da mesa, builds, e até o Math.random da IA)
// e imprime um resumo (hash) das mesas finais. Duas versões do código que se comportam igual
// dão o MESMO resumo: serve para provar que uma reorganização não mudou nada.
//   antes:  git stash / git worktree do commit anterior → node tests/node/digitais.mjs
//   depois: node tests/node/digitais.mjs   (os dois resumos têm de bater)
import { carregarNucleo, CASA, lcg, hex, jogarSoBots } from './comum.mjs';
Math.random = lcg(20261201); // a IA também sorteia: fixa tudo
const { Mods, Escalada, stateDigest } = await carregarNucleo();
const N = Number(process.argv[2] || 100);
const ids = Mods.REGISTRO.filter(m => m.familia === 'melhoria' && m.andar === 1).map(m => m.id);
const rels = Mods.REGISTRO.filter(m => m.familia === 'reliquia').map(m => m.id);
let h = 2166136261, acoes = 0; // h é reaproveitado pela impressão da run, abaixo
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
  const { S, acoes: a } = jogarSoBots({ rules: { ...CASA, decks: n >= 5 ? 2 : 1 }, slots, seed: hex(Math.random), mode: 'escalada', escalada: { jogadores, boss } }, 3000);
  acoes += a;
  mistura(stateDigest(S) + '|' + (S.escapeOrder || []).join(',') + '|' + S.loserId + '|' + (S.burnedCount || 0));
}
const resumo = h.toString(16);

/* A run (sem jogar as partidas): runs inteiras com resultados e escolhas sorteados de forma fixa.
   Mistura cada partida montada (mesa, bots, traços, boss) e cada run depois do resultado
   (ofertas, relíquias, vidas, pontos), e no fim o recorde e os modos liberados. */
h = 2166136261;
const rnd = lcg(20261203);
const ESTILOS = [CASA, { ...CASA, p7: false, jokers: 0, pjoker: false }, { ...CASA, decks: 2, jokers: 2, bigPile: 12 }];
let partidasRun = 0, meta = Escalada.metaVazia();
for (let k = 0; k < Math.ceil(N / 2); k++) {
  let run = Escalada.novaRun({ estilo: 'casa', regras: ESTILOS[k % 3], semente: hex(rnd) });
  while (!run.fim && run.partida <= 40) {
    const m = Escalada.montarPartida(run, { euId: 'eu' });
    const ordem = m.slots.map(s => s.id).sort(() => rnd() - 0.5);
    run = Escalada.resultado(run, { escapeOrder: ordem.slice(0, -1), loserId: ordem[ordem.length - 1], limpa: rnd() < 0.15 }, 'eu');
    if (run.oferta) { const i = Math.floor(rnd() * 4); run = Escalada.escolherMelhoria(run, i < run.oferta.opcoes.length ? i : null); }
    if (run.ofertaReliquias) { const i = Math.floor(rnd() * 4); run = Escalada.escolherReliquia(run, i < run.ofertaReliquias.opcoes.length ? i : null); }
    mistura(JSON.stringify(m) + JSON.stringify(run));
    partidasRun++;
  }
  meta = Escalada.registrarFim(meta, run);
}
mistura(JSON.stringify(meta) + Escalada.modosLiberados(meta, 'prod').join());
console.log(JSON.stringify({ teste: 'digitais', partidas: N, acoes, resumo, partidasRun, resumoRun: h.toString(16) }));
