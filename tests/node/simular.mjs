// node tests/node/simular.mjs [runs=64] [limite=30] [processos=núcleos da máquina]
// Outro modo: SIM_MODO=encosta node tests/node/simular.mjs (vale também para um modo ainda em construção)
// O construtor: SIM_CONSTRUTOR=regra (padrão), simples (1ª mesa, sem truques), portas ou truques (só uma das duas regras)
// Runs inteiras do modo Escalada jogadas só por bots, repartidas em processos. O simulador é um
// só (tests/simulador.js, o mesmo do navegador): aqui só se reparte e se junta.
// "Você" é um bot médio que escolhe as melhorias pela tabela de valor medido (V).
// Resultado: % de runs que chegam ao limite, vitórias por faixa de partidas e por boss, mortes.
// Coleta de dados (docs/simulacao/README.md): cada simulação grava um registro por partida em
// docs/simulacao/dados/ e acrescenta uma linha em docs/simulacao/registro.md.
//   SIM_ETIQUETA="construtor=portas"  o que esta simulação testa (sem etiqueta: "base")
//   SIM_COLETAR=0                     não grava nada (só o resumo)
//   SIM_DADOS=<pasta>                 outra pasta no lugar de docs/simulacao
//   SIM_BUILD=folego_longo:2,eco:1    a run já começa com essas melhorias (medir pela run)
//   SIM_APOSTADOR=seu_amparo           todas as runs com esse Apostador (padrão: sorteado entre os liberados)
//   SIM_EXP=folego_longo=F1           experimento: a chave EXPERIMENTO_T (variantes atrás dela no código)
import { fork } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { RAIZ, carregarNucleo } from './comum.mjs';
import { prepararColeta, gravarRegistros, linhaNoRegistro } from './coleta.mjs';

const [NR = 64, CAP = 30, NPpedido] = process.argv.slice(2).map(Number);
const NP = Math.max(1, Math.min(NR, NPpedido || availableParallelism())); // sem processos ociosos
await carregarNucleo();
const Sim = await import(resolve(RAIZ, 'tests/simulador.js'));

const MODO = process.env.SIM_MODO || 'trilha', CONSTRUTOR = process.env.SIM_CONSTRUTOR || 'regra';
const COLETAR = process.env.SIM_COLETAR !== '0';
const BUILD = process.env.SIM_BUILD ? Object.fromEntries(process.env.SIM_BUILD.split(',').map(x => { const [id, n] = x.split(':'); return [id, Number(n || 1)]; })) : null;
if (process.env.SIM_TRABALHO) { // processo filho: joga as runs k ≡ w (mod NP)
  const w = Number(process.env.SIM_TRABALHO);
  if (process.env.SIM_EXP) globalThis.EXPERIMENTO_T = Object.fromEntries(process.env.SIM_EXP.split(',').map(x => x.split('=')));
  process.send(Sim.simularRuns({ runs: NR, limite: CAP, quais: (k) => k % NP === w, modo: MODO, construtor: CONSTRUTOR, coletar: COLETAR, buildInicial: BUILD, apostador: process.env.SIM_APOSTADOR || null }));
} else { // processo principal: reparte e junta
  const eu = fileURLToPath(import.meta.url);
  const partes = await Promise.all(Array.from({ length: NP }, (_, w) => new Promise((ok, erro) => {
    const f = fork(eu, [String(NR), String(CAP), String(NP)], { env: { ...process.env, SIM_TRABALHO: String(w) } });
    f.on('message', ok); f.on('error', erro);
  })));
  const tudo = Sim.juntar(partes);
  const resumo = Sim.resumir(tudo, CAP);
  console.log(JSON.stringify(resumo, null, 1));
  if (COLETAR) guardar(tudo, resumo);
}

// Grava os registros (arquivo novo a cada simulação) e a linha do registro.md
function guardar(tudo, resumo) {
  const etiqueta = process.env.SIM_ETIQUETA || 'base';
  const c = prepararColeta(Sim, { etiqueta, modo: MODO, campos: { runs: NR, limite: CAP } });
  if (!c) return;
  const arquivo = gravarRegistros(c, tudo.registros);
  // a margem é de ±1,96 desvios para a % que chega ao limite
  const p = parseFloat(resumo.noLimite) / 100;
  const margem = Math.round(196 * Math.sqrt(p * (1 - p) / Math.max(1, tudo.runs)));
  const lista = (o) => Object.entries(o).map(([k, v]) => `${k} ${v}`).join(' · ');
  linhaNoRegistro(c, [c.data, etiqueta, MODO, CONSTRUTOR, tudo.runs, CAP, resumo.noLimite, '±' + margem, lista(resumo.comuns), lista(resumo.bosses), tudo.erros], arquivo);
}
