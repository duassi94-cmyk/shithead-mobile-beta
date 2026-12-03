// node tests/node/ganchos.mjs → a porta única da Escalada (js/nucleo/escalada/ganchos.js).
// Confere, lendo o código:
//   1. ESCALADA e NEUTRO têm exatamente os mesmos ganchos;
//   2. todo gancho de ESCALADA tem o comentário de uma linha logo acima;
//   3. todo gancho chamado no motor, nas regras e na IA (H.x, ganchosDe(..).x) existe;
//   4. não sobrou S.escalada / state.escalada nem Mods. no motor, nas regras e na IA;
//   5. a tabela de ganchos de ARQUITETURA.md lista todos (quando o arquivo existe);
//   6. a tela da partida (js/jogo/) pergunta as regras da pessoa pelos ganchos (Ganchos.de, Ganchos.doJogador),
//      sem Mods.: todo gancho que ela chama existe.
import { existsSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { RAIZ, lerArquivo } from './comum.mjs';

const { ESCALADA, NEUTRO, NOMES } = await import(resolve(RAIZ, 'js/nucleo/escalada/ganchos.js'));
const problemas = [];

// 1. Mesmos nomes
const n1 = Object.keys(ESCALADA).sort(), n2 = Object.keys(NEUTRO).sort();
for (const n of n1) if (!n2.includes(n)) problemas.push(`${n}: falta a versão neutra (NEUTRO)`);
for (const n of n2) if (!n1.includes(n)) problemas.push(`${n}: só existe em NEUTRO`);

// 2. Comentário acima de cada gancho em ESCALADA
const fonte = lerArquivo('js/nucleo/escalada/ganchos.js');
const bloco = fonte.slice(fonte.indexOf('const ESCALADA = {'), fonte.indexOf('const NEUTRO = {'));
const linhas = bloco.split('\n');
for (const nome of NOMES) {
  const i = linhas.findIndex(l => new RegExp(`^ {2}${nome}(\\s*:|\\(|,)`).test(l));
  if (i < 0) { problemas.push(`${nome}: não achei a definição em ESCALADA`); continue; }
  if (!/^\s*\/\//.test(linhas[i - 1] || '')) problemas.push(`${nome}: sem o comentário de uma linha acima`);
}

// 3 e 4. Quem chama
const QUEM = ['js/nucleo/motor.js', 'js/nucleo/regras.js', 'js/bots/ia.js'];
const chamados = new Set();
for (const arq of QUEM) {
  const src = lerArquivo(arq).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  for (const m of src.matchAll(/\bH\.(\w+)\s*\(|ganchosD(?:e|aConfig|oJogador)\([^()]*(?:\([^()]*\))?[^()]*\)\.(\w+)/g)) chamados.add(m[1] || m[2]);
  if (/\b(S|state|sim)\.escalada\b/.test(src)) problemas.push(`${arq}: ainda testa .escalada (use um gancho)`);
  if (/\bMods\./.test(src)) problemas.push(`${arq}: ainda usa Mods. (use um gancho)`);
}
for (const n of chamados) if (!NOMES.includes(n)) problemas.push(`${n}: chamado, mas não existe em ganchos.js`);
const naoChamados = NOMES.filter(n => !chamados.has(n));
for (const n of naoChamados) problemas.push(`${n}: existe em ganchos.js, mas ninguém chama`);

// 6. A tela da partida: só pelos ganchos
for (const f of readdirSync(resolve(RAIZ, 'js/jogo')).filter(f => f.endsWith('.js'))) {
  const arq = 'js/jogo/' + f;
  const src = lerArquivo(arq).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  if (/\bMods\./.test(src)) problemas.push(`${arq}: usa Mods. (a tela pergunta pelos ganchos: Ganchos.de(G) ou Ganchos.doJogador(p))`);
  for (const m of src.matchAll(/Ganchos\.(?:de|doJogador)\([^()]*\)\.(\w+)/g)) if (!NOMES.includes(m[1])) problemas.push(`${arq}: chama o gancho ${m[1]}, que não existe`);
}

// 5. Tabela em ARQUITETURA.md
if (existsSync(resolve(RAIZ, 'ARQUITETURA.md'))) {
  const arq = lerArquivo('ARQUITETURA.md');
  for (const n of NOMES) if (!arq.includes('`' + n + '`')) problemas.push(`${n}: falta na tabela de ganchos de ARQUITETURA.md`);
}

const ok = !problemas.length;
console.log(JSON.stringify({ teste: 'ganchos', ok, ganchos: NOMES.length, chamados: chamados.size, problemas }));
process.exitCode = ok ? 0 : 1;
