// node tests/node/docs.mjs → a documentação acompanha o código.
// Confere, sem rodar o jogo:
//   1. todo arquivo de js/ e css/ abre com um cabeçalho que diz o que faz; os scripts de
//      js/jogo/ e js/escalada-ui/ (escopo global dividido) dizem também "Onde mexer";
//   2. todo caminho citado (js/, css/, tests/, guias/...) em ARQUITETURA.md, guias/ e nos
//      README existe;
//   3. toda função citada como "nome · arquivo" nos fluxogramas existe naquele arquivo;
//   4. todo arquivo de js/arquivos.js aparece no fluxograma de carregamento (ARQUITETURA, seção 1),
//      e toda cena de tests/cenas.js aparece na tabela de cenas de tests/README.md;
//   5. o que é gerado está em dia: sumários e catálogo atual (ferramentas de docs/, quando a
//      pasta privada existe). O mapa do estado é conferido por estado.mjs.
// A tabela dos ganchos é conferida por ganchos.mjs.
import { readdirSync, existsSync, statSync } from 'node:fs';
import { resolve, basename } from 'node:path';
import { execFileSync } from 'node:child_process';
import vm from 'node:vm';
import { RAIZ, lerArquivo } from './comum.mjs';

const problemas = [];
const existe = (p) => existsSync(resolve(RAIZ, p));
function arquivos(dir, ext) {
  const out = [];
  for (const n of readdirSync(resolve(RAIZ, dir))) {
    const p = `${dir}/${n}`;
    if (statSync(resolve(RAIZ, p)).isDirectory()) out.push(...arquivos(p, ext));
    else if (ext.some(e => n.endsWith(e))) out.push(p);
  }
  return out.sort();
}

// 1. Cabeçalhos
const PADRAO_MODULO = /Módulo ES \(sem etapa de build\)|para funcionar no Safari do iOS 15\.4\+|Veja js\/ponte\.js/;
// O cabeçalho é o 1º comentário do arquivo: antes dele só 'use strict', o aviso padrão dos
// módulos ES e os import. Precisa de 2 linhas de texto ou mais.
function cabecalho(src) {
  const linhas = src.split('\n');
  let i = 0;
  const pular = (l) => !l.trim() || /^\s*'use strict'/.test(l) || /^\s*import\b/.test(l) || (/^\s*\/\//.test(l) && PADRAO_MODULO.test(l));
  while (i < linhas.length && pular(linhas[i])) i++;
  const bloco = [];
  if (/^\s*\/\*/.test(linhas[i] || '')) {
    for (; i < linhas.length; i++) { bloco.push(linhas[i]); if (linhas[i].includes('*/')) break; }
  } else {
    for (; i < linhas.length && /^\s*\/\//.test(linhas[i]); i++) bloco.push(linhas[i]);
  }
  return bloco.map(l => l.replace(/^\s*(\/\*+|\*\/|\*|\/\/)\s?/, '').replace(/\*\/\s*$/, '').trim())
    .filter(l => /[A-Za-zÀ-ú]{3}/.test(l) && !PADRAO_MODULO.test(l));
}
for (const arq of [...arquivos('js', ['.js']), ...arquivos('css', ['.css'])]) {
  const cab = cabecalho(lerArquivo(arq));
  if (cab.length < 2) problemas.push(`${arq}: sem cabeçalho (o 1º comentário do arquivo diz o que ele faz, em 2 linhas ou mais)`);
  if (/^js\/(jogo|escalada-ui)\//.test(arq) && !cab.join(' ').includes('Onde mexer')) problemas.push(`${arq}: o cabeçalho não diz "Onde mexer"`);
}

// 1b. Telas da Escalada: filhos sempre por anexar()/el() (pulam null); o append do navegador
// escreve "null" na tela (relato de 2026-12-02, "nullnull" na oferta)
for (const arq of arquivos('js/escalada-ui', ['.js']).filter(a => !a.endsWith('/base.js'))) {
  const linhas = lerArquivo(arq).split('\n');
  linhas.forEach((l, i) => { if (/\.append\(/.test(l.replace(/\/\/.*$/, ''))) problemas.push(`${arq}:${i + 1}: use anexar(pai, ...) em vez de .append( (pula null)`); });
}

// 2. Caminhos citados
const DOCS = ['ARQUITETURA.md', 'README.md', 'tests/README.md', ...arquivos('guias', ['.md'])];
const temDocs = existe('docs/README.md');
for (const doc of DOCS) {
  const txt = lerArquivo(doc);
  const pasta = doc.includes('/') ? doc.slice(0, doc.lastIndexOf('/') + 1) : '';
  const citados = new Set();
  for (const m of txt.matchAll(/`((?:js|css|tests|guias|docs|vendor|icons)\/[^`\s*]+?)`/g)) citados.add(m[1]);
  for (const m of txt.matchAll(/\]\((?!https?:|#)([^)#\s]+)/g)) citados.add(pasta + m[1]);
  for (let c of citados) {
    c = c.replace(/^\.\//, '').replace(/[),.;:]+$/, '');
    if (/[<>{}]|\.\.\.$|\*|\[/.test(c)) continue;         // padrão, não caminho (cenarios/*.mjs, <id>)
    while (c.includes('/../')) c = c.replace(/[^/]+\/\.\.\//, '');
    if (c.startsWith('../')) c = c.slice(3);
    if (c.startsWith('docs/') && !temDocs) continue;      // docs/ é privado
    const semLinha = c.replace(/:\d+$/, '');
    if (!existe(semLinha)) problemas.push(`${doc}: cita ${c}, que não existe`);
  }
}

// 3. Funções citadas como "nome · arquivo" (nos fluxogramas)
const arq = lerArquivo('ARQUITETURA.md');
for (const m of arq.matchAll(/([A-Za-z_]\w*) · (js\/[\w/-]+\.js|\d\d-[\w-]+|escalada-ui\/[\w-]+)/g)) {
  const [, nome, onde] = m;
  const caminho = onde.startsWith('js/') ? onde : onde.startsWith('escalada-ui/') ? `js/${onde}.js` : `js/jogo/${onde}.js`;
  if (!existe(caminho)) { problemas.push(`ARQUITETURA.md: ${caminho} (de "${nome} · ${onde}") não existe`); continue; }
  if (!new RegExp(`\\b${nome}\\b`).test(lerArquivo(caminho))) problemas.push(`ARQUITETURA.md: ${nome} não aparece em ${caminho}`);
}

// 4. Fluxograma de carregamento × js/arquivos.js
const ctx = vm.createContext({});
vm.runInContext('var self = this;' + lerArquivo('js/arquivos.js'), ctx);
const sec1 = arq.slice(arq.indexOf('## 1.'), arq.indexOf('## 2.'));
for (const f of ctx.ARQUIVOS.JOGO) if (!sec1.includes(basename(f))) problemas.push(`ARQUITETURA.md, seção 1: falta ${f} no fluxograma de carregamento`);

// 4b. Toda cena de tests/cenas.js aparece na tabela "Cenas" de tests/README.md
const nomesCenas = [...lerArquivo('tests/cenas.js').matchAll(/^\s*cena\('([\w-]+)'/gm)].map(m => m[1]);
const readmeTestes = lerArquivo('tests/README.md');
for (const n of nomesCenas) if (!readmeTestes.includes('`' + n + '`')) problemas.push(`tests/README.md: falta a cena ${n} na tabela "Cenas"`);
if (!nomesCenas.length) problemas.push('tests/cenas.js: nenhuma cena encontrada');

// 5. Gerados em dia
const rodar = (args, nome) => {
  try { execFileSync(process.execPath, args, { cwd: RAIZ, stdio: 'pipe' }); }
  catch (e) { problemas.push(`${nome} desatualizado: ${String(e.stdout || e.message).trim().split('\n').pop()}`); }
};
// (o mapa do estado, guias/mapa-do-estado.md, é conferido pelo próprio estado.mjs no tudo.sh)
// Estado atual (docs/estado-atual.md, privado): cita a build e o cache que estão no código
if (temDocs) {
  if (!existe('docs/estado-atual.md')) problemas.push('docs/estado-atual.md não existe');
  else {
    const est = lerArquivo('docs/estado-atual.md');
    const build = (lerArquivo('js/config.js').match(/BUILD: '([^']+)'/) || [])[1];
    const cache = (lerArquivo('sw.js').match(/CACHE_PREFIX \+ '([^']+)'/) || [])[1];
    if (build && !est.includes(build)) problemas.push(`docs/estado-atual.md não cita a build ${build} (atualize o estado atual)`);
    if (cache && !est.includes('`' + cache + '`')) problemas.push(`docs/estado-atual.md não cita o cache ${cache} (atualize o estado atual)`);
  }
}
if (temDocs && existe('docs/ferramentas/indice.mjs')) rodar(['docs/ferramentas/indice.mjs', '--conferir'], 'sumários');
if (temDocs && existe('docs/ferramentas/catalogo.mjs')) rodar(['docs/ferramentas/catalogo.mjs', '--conferir'], 'catálogo atual (docs/escalada-catalogo-atual.md)');
if (temDocs && existe('docs/ferramentas/textos.mjs')) rodar(['docs/ferramentas/textos.mjs', '--conferir'], 'textos da Escalada (docs/escalada-textos.md)');

const ok = !problemas.length;
console.log(JSON.stringify({ teste: 'docs', ok, documentos: DOCS.length, problemas }));
process.exitCode = ok ? 0 : 1;
