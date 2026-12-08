// A gravação da coleta de dados das simulações (docs/simulacao/README.md), usada por
// simular.mjs (runs inteiras) e balanco.mjs (valor de cada melhoria).
// Cada simulação grava um arquivo novo em docs/simulacao/dados/ (nunca regrava) e acrescenta
// uma linha em docs/simulacao/registro.md. SIM_DADOS=<pasta> troca a pasta docs/simulacao.
import { execFileSync } from 'node:child_process';
import { resolve, join, relative } from 'node:path';
import { existsSync, mkdirSync, writeFileSync, appendFileSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { RAIZ } from './comum.mjs';

const CABECALHO = '# Registro das simulações\n\nUma linha por simulação (escrita por `tests/node/simular.mjs` e `tests/node/balanco.mjs`). Compare só linhas com o mesmo código (commit, ia, motor), ou que diferem só na etiqueta. Os dados de cada partida estão no arquivo da última coluna (`dados/`). Margem: ±1,96 desvios da % que chega ao limite.\n\n| Data | Etiqueta | Modo | Construtor | Runs | Limite | No limite | Margem | Comuns | Bosses | Erros | Commit | IA | Motor | Arquivo |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|\n';

// A assinatura do código de uma pasta (todos os .js, em ordem): muda quando o código muda
function assinaturaDaPasta(pasta, assinatura) {
  const arqs = [];
  const andar = (d) => readdirSync(d).sort().forEach(n => { const c = join(d, n); if (statSync(c).isDirectory()) andar(c); else if (n.endsWith('.js')) arqs.push(c); });
  andar(resolve(RAIZ, pasta));
  return assinatura(arqs.map(a => relative(RAIZ, a) + '\n' + readFileSync(a, 'utf8')).join('\n'));
}
function git(...args) { try { return execFileSync('git', ['-C', RAIZ, ...args], { encoding: 'utf8' }).trim(); } catch { return null; } }
const doisDig = (n) => String(n).padStart(2, '0');

/* Onde gravar, a data e a origem comum a todos os registros (commit, assinaturas da IA e do
   motor). Devolve null se a pasta não existe (aí nada é gravado). */
export function prepararColeta(Sim, { etiqueta, modo, campos = {} }) {
  const base = process.env.SIM_DADOS ? resolve(process.env.SIM_DADOS) : resolve(RAIZ, 'docs/simulacao');
  if (!existsSync(base)) { console.log(`coleta: a pasta ${base} não existe; nada gravado`); return null; }
  const agora = new Date(); // data e hora locais
  const data = `${agora.getFullYear()}-${doisDig(agora.getMonth() + 1)}-${doisDig(agora.getDate())}`, hora = agora.toTimeString().slice(0, 8).replace(/:/g, '');
  const origem = {
    data, etiqueta, ...campos,
    commit: git('rev-parse', '--short', 'HEAD'), sujo: !!git('status', '--porcelain', '--', 'js', 'tests'),
    ia: assinaturaDaPasta('js/bots', Sim.assinatura), motor: assinaturaDaPasta('js/nucleo', Sim.assinatura)
  };
  const nome = `${data}-${hora}-${modo}-${etiqueta.replace(/[^\w=.-]+/g, '_')}`;
  return { base, data, nome, origem };
}

// Grava os registros (com a origem comum) e devolve o nome do arquivo, ou null
export function gravarRegistros(c, registros) {
  registros.forEach(r => { r.origem = { ...c.origem, ...r.origem }; });
  mkdirSync(join(c.base, 'dados'), { recursive: true });
  const arq = join(c.base, 'dados', c.nome + '.jsonl.gz');
  if (existsSync(arq)) { console.log(`coleta: ${arq} já existe; nada gravado (nunca regravar)`); return null; }
  const gz = gzipSync(registros.map(r => JSON.stringify(r)).join('\n') + '\n');
  writeFileSync(arq, gz);
  const mb = gz.length / 1048576;
  if (mb > 20) console.log(`coleta: AVISO, ${c.nome} tem ${mb.toFixed(1)} MB (o GitHub recusa acima de 100 MB)`);
  console.log(`coleta: ${registros.length} partidas em ${relative(RAIZ, arq) || arq} (${(gz.length / 1024).toFixed(0)} KB)`);
  return c.nome + '.jsonl.gz';
}

// Acrescenta a linha do registro.md (colunas na ordem do cabeçalho, sem as 4 últimas)
export function linhaNoRegistro(c, colunas, arquivo) {
  const reg = join(c.base, 'registro.md');
  if (!existsSync(reg)) writeFileSync(reg, CABECALHO);
  const o = c.origem;
  appendFileSync(reg, `| ${colunas.join(' | ')} | \`${o.commit}${o.sujo ? '*' : ''}\` | \`${o.ia}\` | \`${o.motor}\` | \`${arquivo || '—'}\` |\n`);
  console.log(`coleta: linha em ${relative(RAIZ, reg) || reg}`);
}
