// node tests/node/modos.mjs → os modos da Escalada são perfis de sistemas sobre a mesma base
// (js/nucleo/escalada/run/modos.js). Confere, sem jogar:
//   1. todo perfil diz o valor de todo sistema, e nada além deles;
//   2. todo valor é um dos valores possíveis do sistema, e os "feitos" são possíveis;
//   3. todo sistema diz em "onde" um arquivo que existe (em js/nucleo/escalada/);
//   4. o 1º modo da ORDEM_MODOS está pronto, e um modo é jogável só se nada falta;
//   5. nenhum arquivo de js/ fora de run/modos.js decide pelo nome do modo ('trilha',
//      'encosta', 'cume'): o que muda entre os modos vem do perfil.
import { resolve } from 'node:path';
import { readdirSync, existsSync } from 'node:fs';
import { RAIZ, lerArquivo } from './comum.mjs';

const { SISTEMAS, MODOS, ORDEM_MODOS, faltando, perfilJogavel } = await import(resolve(RAIZ, 'js/nucleo/escalada/run/modos.js'));
const problemas = [];
const META = new Set(['id', 'nome', 'implementado']);
const sistemas = Object.keys(SISTEMAS);

for (const id of ORDEM_MODOS) {
  const p = MODOS[id];
  if (!p) { problemas.push(`${id}: está na ORDEM_MODOS, mas não tem perfil`); continue; }
  for (const s of sistemas) if (!(s in p)) problemas.push(`${id}: o perfil não diz o sistema ${s}`);
  for (const k of Object.keys(p)) if (!META.has(k) && !SISTEMAS[k]) problemas.push(`${id}: ${k} não é um sistema (falta em SISTEMAS?)`);
  for (const s of sistemas) for (const v of [].concat(p[s])) if (!SISTEMAS[s].valores.includes(v)) problemas.push(`${id}: ${s} = ${JSON.stringify(v)} não é um valor de ${s}`);
  if (p.implementado !== (faltando(p).length === 0)) problemas.push(`${id}: implementado não bate com o que falta`);
  let jogavel = true;
  try { perfilJogavel(id); } catch { jogavel = false; }
  if (jogavel !== p.implementado) problemas.push(`${id}: perfilJogavel não bate com implementado`);
}
for (const id of Object.keys(MODOS)) if (!ORDEM_MODOS.includes(id)) problemas.push(`${id}: tem perfil, mas não está na ORDEM_MODOS`);
for (const s of sistemas) {
  const x = SISTEMAS[s];
  for (const v of x.feitos) if (!x.valores.includes(v)) problemas.push(`sistema ${s}: feito ${JSON.stringify(v)} não está nos valores`);
  const arq = (x.onde || '').split(' ')[0];
  if (!arq || !existsSync(resolve(RAIZ, 'js/nucleo/escalada', arq))) problemas.push(`sistema ${s}: "onde" (${x.onde}) não aponta um arquivo de js/nucleo/escalada/`);
}
if (!MODOS[ORDEM_MODOS[0]] || !MODOS[ORDEM_MODOS[0]].implementado) problemas.push(`${ORDEM_MODOS[0]}: o 1º modo precisa estar pronto`);

// Ninguém fora de run/modos.js decide pelo nome do modo
const todos = (dir) => readdirSync(resolve(RAIZ, dir), { withFileTypes: true })
  .flatMap(e => e.isDirectory() ? todos(`${dir}/${e.name}`) : e.name.endsWith('.js') ? [`${dir}/${e.name}`] : []);
const nomes = new RegExp(`['"\`](${ORDEM_MODOS.join('|')})['"\`]`);
for (const arq of todos('js')) {
  if (arq === 'js/nucleo/escalada/run/modos.js') continue;
  const src = lerArquivo(arq).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  const m = src.match(nomes);
  if (m) problemas.push(`${arq} cita ${m[0]}: o que muda entre os modos vem do perfil (run/modos.js)`);
}

const ok = !problemas.length;
console.log(JSON.stringify({ teste: 'modos', ok, modos: ORDEM_MODOS.map(id => `${id}${MODOS[id].implementado ? '' : ' (falta ' + faltando(MODOS[id]).length + ')'}`), sistemas: sistemas.length, problemas }));
process.exit(ok ? 0 : 1);
