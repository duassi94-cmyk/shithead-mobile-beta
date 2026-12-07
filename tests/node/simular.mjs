// node tests/node/simular.mjs [runs=64] [limite=30] [processos=núcleos da máquina]
// Outro modo: SIM_MODO=encosta node tests/node/simular.mjs (vale também para um modo ainda em construção)
// O construtor antigo (1ª mesa, sem truques): SIM_CONSTRUTOR=simples
// Runs inteiras do modo Escalada jogadas só por bots, repartidas em processos. O simulador é um
// só (tests/simulador.js, o mesmo do navegador): aqui só se reparte e se junta.
// "Você" é um bot médio que escolhe as melhorias pela tabela de valor medido (V).
// Resultado: % de runs que chegam ao limite, vitórias por faixa de partidas e por boss, mortes.
import { fork } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { RAIZ, carregarNucleo } from './comum.mjs';

const [NR = 64, CAP = 30, NPpedido] = process.argv.slice(2).map(Number);
const NP = Math.max(1, Math.min(NR, NPpedido || availableParallelism())); // sem processos ociosos
await carregarNucleo();
const Sim = await import(resolve(RAIZ, 'tests/simulador.js'));

if (process.env.SIM_TRABALHO) { // processo filho: joga as runs k ≡ w (mod NP)
  const w = Number(process.env.SIM_TRABALHO);
  process.send(Sim.simularRuns({ runs: NR, limite: CAP, quais: (k) => k % NP === w, modo: process.env.SIM_MODO || 'trilha', construtor: process.env.SIM_CONSTRUTOR || 'regra' }));
} else { // processo principal: reparte e junta
  const eu = fileURLToPath(import.meta.url);
  const partes = await Promise.all(Array.from({ length: NP }, (_, w) => new Promise((ok, erro) => {
    const f = fork(eu, [String(NR), String(CAP), String(NP)], { env: { ...process.env, SIM_TRABALHO: String(w) } });
    f.on('message', ok); f.on('error', erro);
  })));
  console.log(JSON.stringify(Sim.resumir(Sim.juntar(partes), CAP), null, 1));
}
