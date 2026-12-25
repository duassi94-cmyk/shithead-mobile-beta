// node tests/node/balanco.mjs [n=1500] [partida=7] [processos=núcleos da máquina]
// O valor de cada melhoria e nível (Sim.balanco, tests/simulador.js): "não ser o último" na
// partida N, com e sem a melhoria, nas mesmas n partidas (mesmas cartas e mesmo sorteio dos
// bots). As condições são repartidas entre processos.
//   SIM_MODO=encosta     as melhorias da Encosta (inclui o andar 2); padrão: trilha
//   SIM_IDS=eco,xeque    só essas melhorias
//   SIM_VARIANTES=avalanche@A4,...  SIM_NIVEIS=1,3: experimento do redesenho do T (chave EXPERIMENTO_T)
//   SIM_SEMENTE0=50001   outras partidas (padrão 9001), para confirmar sem repetir as mesmas
//   SIM_ETIQUETA, SIM_COLETAR=0, SIM_DADOS: como em simular.mjs (coleta de dados)
// Saída: a tabela (delta em pontos percentuais, com a margem pareada) e, com a coleta, os
// registros em docs/simulacao/dados/, a tabela em docs/simulacao/balanco/ e a linha no registro.md.
import { fork } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { resolve, join } from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';
import { RAIZ, carregarNucleo } from './comum.mjs';
import { prepararColeta, gravarRegistros, linhaNoRegistro } from './coleta.mjs';

const [N = 1500, PARTIDA = 7, NPpedido] = process.argv.slice(2).map(Number);
await carregarNucleo();
const Sim = await import(resolve(RAIZ, 'tests/simulador.js'));
const MODO = process.env.SIM_MODO || 'trilha';
const IDS = process.env.SIM_IDS ? process.env.SIM_IDS.split(',') : null;
const VARIANTES = process.env.SIM_VARIANTES ? process.env.SIM_VARIANTES.split(',') : null; // experimento: avalanche@A4,...
const NIVEIS = process.env.SIM_NIVEIS ? process.env.SIM_NIVEIS.split(',').map(Number) : [1, 2, 3];
const SEMENTE0 = Number(process.env.SIM_SEMENTE0 || 9001);
const COLETAR = process.env.SIM_COLETAR !== '0';
const conds = Sim.condicoesDoBalanco({ modo: MODO, ids: IDS, variantes: VARIANTES, niveis: NIVEIS });
const NP = Math.max(1, Math.min(conds.length, NPpedido || availableParallelism()));
const opcoes = { n: N, partida: PARTIDA, modo: MODO, ids: IDS, coletar: COLETAR, variantes: VARIANTES, niveis: NIVEIS, semente0: SEMENTE0 };

if (process.env.SIM_TRABALHO) { // processo filho: as condições i ≡ w (mod NP)
  const w = Number(process.env.SIM_TRABALHO);
  const r = Sim.balanco({ ...opcoes, quais: (i) => i % NP === w });
  process.send(COLETAR ? r : { linhas: r, registros: [] });
} else {
  const eu = fileURLToPath(import.meta.url);
  const partes = await Promise.all(Array.from({ length: NP }, (_, w) => new Promise((ok, erro) => {
    const f = fork(eu, process.argv.slice(2), { env: { ...process.env, SIM_TRABALHO: String(w) } });
    f.on('message', ok); f.on('error', erro);
  })));
  const ordem = new Map(conds.map((c, i) => [c.id, i]));
  const linhas = partes.flatMap(p => p.linhas).sort((a, b) => ordem.get(a.id) - ordem.get(b.id));
  const base = linhas.find(l => l.id === 'base');
  // delta e margem pareada (±1,96 desvios da diferença partida a partida contra a base)
  linhas.forEach(l => {
    const d = [];
    for (let k = 0; k < N; k++) if (l.cada[k] !== '-' && base.cada[k] !== '-') d.push(+l.cada[k] - +base.cada[k]);
    const m = d.reduce((s, x) => s + x, 0) / (d.length || 1);
    const dp = Math.sqrt(d.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, d.length - 1));
    l.delta = +(100 * m).toFixed(1);
    l.margem = +(196 * dp / Math.sqrt(Math.max(1, d.length))).toFixed(1);
  });
  const comDisparos = linhas.some(l => l.disparos != null); // experimento: disparos do poder por partida
  const tabela = '| Condição | Partidas | Não é o último | 1º a escapar | Delta | Margem |' + (comDisparos ? ' Disparos/partida |' : '') + '\n|---|---|---|---|---|---|' + (comDisparos ? '---|' : '') + '\n'
    + linhas.map(l => `| ${l.id} | ${l.n} | ${l.venceu}% | ${l.primeiro}% | ${l.delta >= 0 ? '+' : ''}${l.delta} | ±${l.margem} |` + (comDisparos ? ` ${l.disparos != null ? l.disparos : '—'} |` : '')).join('\n') + '\n';
  console.log(tabela);
  if (COLETAR) {
    const etiqueta = process.env.SIM_ETIQUETA || `balanco=partida${PARTIDA}`;
    const c = prepararColeta(Sim, { etiqueta, modo: MODO, campos: { n: N, partidaDoBalanco: PARTIDA } });
    if (c) {
      const arquivo = gravarRegistros(c, partes.flatMap(p => p.registros));
      mkdirSync(join(c.base, 'balanco'), { recursive: true });
      writeFileSync(join(c.base, 'balanco', c.nome + '.md'), `# Balanço: ${MODO}, partida ${PARTIDA}, ${N} partidas por condição (${c.data})\n\nDelta: pontos percentuais de "não ser o último" a mais que a base, nas mesmas partidas. Margem: ±1,96 desvios da diferença pareada. Alvos (spec, seção 12): I de +2 a +5, II de +4 a +8, III de +6 a +12.\n\n` + tabela);
      linhaNoRegistro(c, [c.data, etiqueta, MODO, '—', `${N} por condição`, `partida ${PARTIDA}`, `base ${base.venceu}%`, '—', `${linhas.length} condições: \`balanco/${c.nome}.md\``, '—', linhas.reduce((s, l) => s + (N - l.n), 0)], arquivo);
    }
  }
}
