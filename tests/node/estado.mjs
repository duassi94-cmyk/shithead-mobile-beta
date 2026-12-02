// node tests/node/estado.mjs [--gerar] → estado compartilhado dos scripts clássicos.
// Os arquivos de js/jogo/ dividem o escopo global: uma variável declarada num arquivo pode
// ser lida e escrita em qualquer outro. Este teste lê o código (sem rodar) e:
//   1. falha se uma variável da sessão (js/jogo/05-sessao.js) for escrita fora de lá;
//   2. confere que guias/mapa-do-estado.md (dono, quem escreve, quem lê) está em dia.
// --gerar reescreve o mapa. Comentários e textos entre aspas não contam.
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { RAIZ, lerArquivo } from './comum.mjs';

const SESSAO = ['isHost', 'myPlayerId', 'roomCode', 'myPeer', 'hostConn', 'joinRoomCode', 'hostLostAt', 'guestJoinedRoom', 'pendingSend'];
const DONO_SESSAO = 'js/jogo/05-sessao.js';
const MAPA = 'guias/mapa-do-estado.md';

const pasta = (d) => readdirSync(resolve(RAIZ, d)).filter(f => f.endsWith('.js')).sort().map(f => `${d}/${f}`);
const arquivos = [...pasta('js/jogo'), ...pasta('js/escalada-ui')];
// Tira comentários e textos entre aspas simples/duplas (os de crase ficam: têm código dentro)
const limpar = (src) => src
  .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
  .replace(/'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"/g, "''")
  .replace(/(^|[^:\\])\/\/.*$/gm, '$1');
const codigo = Object.fromEntries(arquivos.map(a => [a, limpar(lerArquivo(a))]));

// Variáveis do escopo compartilhado: let/const no nível de cima dos arquivos de js/jogo/ (4 espaços)
const globais = [];
for (const a of arquivos.filter(x => x.startsWith('js/jogo/'))) {
  for (const m of codigo[a].matchAll(/^ {4}(let|const) +([A-Za-z_$][\w$]*)/gm)) globais.push({ nome: m[2], tipo: m[1], dono: a });
}
// Escrita: nome = ..., nome++, nome += ... Não conta o valor padrão de um parâmetro
// desestruturado, como "function f({ G = null })": dentro de "({" ainda aberto na linha.
const escreve = (src, nome) => {
  const re = new RegExp(`(^|[^.\\w$])${nome}\\s*(=(?!=)|\\+\\+|--|[-+*/|&]=)|(\\+\\+|--)${nome}\\b`, 'g');
  if (!src.includes(nome)) return false;
  return src.split('\n').some(l => l.includes(nome) && [...l.matchAll(re)].some(m => {
    const antes = l.slice(0, m.index), abre = antes.lastIndexOf('(');
    const dentroDeParenteses = (antes.match(/\(/g) || []).length > (antes.match(/\)/g) || []).length;
    return !(dentroDeParenteses && /\{[^}]*$/.test(antes.slice(abre)));
  }));
};
const usa = (src, nome) => new RegExp(`(^|[^.\\w$])${nome}\\b`, 'm').test(src);
const curto = (a) => a.replace(/^js\//, '').replace(/\.js$/, '');

const mapa = globais.map(v => {
  const outros = arquivos.filter(a => a !== v.dono);
  const escritores = outros.filter(a => escreve(codigo[a], v.nome));
  const leitores = outros.filter(a => !escritores.includes(a) && usa(codigo[a], v.nome));
  return { ...v, escritores, leitores };
});

// 1. Sessão: só 05-sessao.js escreve
const problemas = [];
for (const nome of SESSAO) {
  const v = mapa.find(x => x.nome === nome);
  if (!v) { problemas.push(`${nome}: não está declarada no nível de cima de js/jogo/`); continue; }
  if (v.dono !== DONO_SESSAO) problemas.push(`${nome}: declarada em ${v.dono}, deveria estar em ${DONO_SESSAO}`);
  for (const a of v.escritores) problemas.push(`${nome}: escrita em ${a} (use uma transição de Sessao, ${DONO_SESSAO})`);
}

// 2. O mapa gerado
const linhas = [
  '# Mapa do estado compartilhado',
  '',
  '<!-- Gerado por: node tests/node/estado.mjs --gerar (não edite à mão) -->',
  '',
  'As variáveis do nível de cima de `js/jogo/` são compartilhadas por todos os scripts clássicos',
  '(veja `js/arquivos.js`). Aqui está, para cada uma, o arquivo que a declara (dono), quem mais',
  'a escreve e quem só a lê. Para mexer numa variável, comece pelo dono; quem escreve é onde o',
  'valor pode mudar. **Sessão** (papel do aparelho): só as transições de `Sessao`',
  '(`js/jogo/05-sessao.js`) escrevem, e o teste `tests/node/estado.mjs` garante isso.',
  '',
  '| Variável | Dono | Também escrevem | Só leem |',
  '|---|---|---|---|',
  ...mapa.map(v => `| \`${v.nome}\`${v.tipo === 'const' ? ' (const)' : ''}${SESSAO.includes(v.nome) ? ' · sessão' : ''} | ${curto(v.dono)} | ${v.escritores.map(curto).join(', ') || '—'} | ${v.leitores.map(curto).join(', ') || '—'} |`),
  ''
];
const texto = linhas.join('\n');
const gerar = process.argv.includes('--gerar');
if (gerar) writeFileSync(resolve(RAIZ, MAPA), texto);
const emDia = gerar || (existsSync(resolve(RAIZ, MAPA)) && readFileSync(resolve(RAIZ, MAPA), 'utf8') === texto);
if (!emDia) problemas.push(`${MAPA} desatualizado: rode node tests/node/estado.mjs --gerar`);

const ok = !problemas.length;
console.log(JSON.stringify({ teste: 'estado', ok, variaveis: mapa.length, sessao: SESSAO.length, problemas }));
process.exitCode = ok ? 0 : 1;
