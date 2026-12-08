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
import { fork, execFileSync } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { resolve, join, relative } from 'node:path';
import { existsSync, mkdirSync, writeFileSync, appendFileSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { RAIZ, carregarNucleo } from './comum.mjs';

const [NR = 64, CAP = 30, NPpedido] = process.argv.slice(2).map(Number);
const NP = Math.max(1, Math.min(NR, NPpedido || availableParallelism())); // sem processos ociosos
await carregarNucleo();
const Sim = await import(resolve(RAIZ, 'tests/simulador.js'));

const MODO = process.env.SIM_MODO || 'trilha', CONSTRUTOR = process.env.SIM_CONSTRUTOR || 'regra';
const COLETAR = process.env.SIM_COLETAR !== '0';
if (process.env.SIM_TRABALHO) { // processo filho: joga as runs k ≡ w (mod NP)
  const w = Number(process.env.SIM_TRABALHO);
  process.send(Sim.simularRuns({ runs: NR, limite: CAP, quais: (k) => k % NP === w, modo: MODO, construtor: CONSTRUTOR, coletar: COLETAR }));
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

// A assinatura do código de uma pasta (todos os .js, em ordem): muda quando o código muda
function assinaturaDaPasta(pasta) {
  const arqs = [];
  const andar = (d) => readdirSync(d).sort().forEach(n => { const c = join(d, n); if (statSync(c).isDirectory()) andar(c); else if (n.endsWith('.js')) arqs.push(c); });
  andar(resolve(RAIZ, pasta));
  return Sim.assinatura(arqs.map(a => relative(RAIZ, a) + '\n' + readFileSync(a, 'utf8')).join('\n'));
}
function git(...args) { try { return execFileSync('git', ['-C', RAIZ, ...args], { encoding: 'utf8' }).trim(); } catch { return null; } }

// Grava os registros (arquivo novo a cada simulação) e a linha do registro.md
function guardar(tudo, resumo) {
  const base = process.env.SIM_DADOS ? resolve(process.env.SIM_DADOS) : resolve(RAIZ, 'docs/simulacao');
  if (!existsSync(base)) { console.log(`coleta: a pasta ${base} não existe; nada gravado`); return; }
  const agora = new Date();
  const doisDig = (n) => String(n).padStart(2, '0'); // data e hora locais
  const data = `${agora.getFullYear()}-${doisDig(agora.getMonth() + 1)}-${doisDig(agora.getDate())}`, hora = agora.toTimeString().slice(0, 8).replace(/:/g, '');
  const etiqueta = process.env.SIM_ETIQUETA || 'base';
  const extra = {
    data, etiqueta, runs: NR, limite: CAP,
    commit: git('rev-parse', '--short', 'HEAD'), sujo: !!git('status', '--porcelain', '--', 'js', 'tests'),
    ia: assinaturaDaPasta('js/bots'), motor: assinaturaDaPasta('js/nucleo')
  };
  tudo.registros.forEach(r => { r.origem = { ...extra, ...r.origem }; });
  const nome = `${data}-${hora}-${MODO}-${etiqueta.replace(/[^\w=.-]+/g, '_')}.jsonl.gz`;
  mkdirSync(join(base, 'dados'), { recursive: true });
  const arq = join(base, 'dados', nome);
  if (existsSync(arq)) { console.log(`coleta: ${arq} já existe; nada gravado (nunca regravar)`); return; }
  const gz = gzipSync(tudo.registros.map(r => JSON.stringify(r)).join('\n') + '\n');
  writeFileSync(arq, gz);
  const mb = gz.length / 1048576;
  if (mb > 20) console.log(`coleta: AVISO, ${nome} tem ${mb.toFixed(1)} MB (o GitHub recusa acima de 100 MB)`);
  // A linha do registro: a margem é de ±1,96 desvios para a % que chega ao limite
  const reg = join(base, 'registro.md');
  if (!existsSync(reg)) writeFileSync(reg, '# Registro das simulações\n\nUma linha por simulação (escrita por `tests/node/simular.mjs`). Compare só linhas com o mesmo código (commit, ia, motor), ou que diferem só na etiqueta. Os dados de cada partida estão no arquivo da última coluna (`dados/`). Margem: ±1,96 desvios da % que chega ao limite.\n\n| Data | Etiqueta | Modo | Construtor | Runs | Limite | No limite | Margem | Comuns | Bosses | Erros | Commit | IA | Motor | Arquivo |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|\n');
  const p = parseFloat(resumo.noLimite) / 100;
  const margem = Math.round(196 * Math.sqrt(p * (1 - p) / Math.max(1, tudo.runs)));
  const lista = (o) => Object.entries(o).map(([k, v]) => `${k} ${v}`).join(' · ');
  appendFileSync(reg, `| ${data} | ${etiqueta} | ${MODO} | ${CONSTRUTOR} | ${tudo.runs} | ${CAP} | ${resumo.noLimite} | ±${margem} | ${lista(resumo.comuns)} | ${lista(resumo.bosses)} | ${tudo.erros} | \`${extra.commit}${extra.sujo ? '*' : ''}\` | \`${extra.ia}\` | \`${extra.motor}\` | \`${nome}\` |\n`);
  console.log(`coleta: ${tudo.registros.length} partidas em ${relative(RAIZ, arq) || arq} (${(gz.length / 1024).toFixed(0)} KB); linha em ${relative(RAIZ, reg) || reg}`);
}
