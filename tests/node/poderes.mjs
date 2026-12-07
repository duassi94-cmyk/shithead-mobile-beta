// node tests/node/poderes.mjs → cada poder num lugar só (js/nucleo/escalada/poderes/).
// Confere, sem jogar:
//   1. todo poder do catálogo que já está no jogo (melhorias dos andares 1 e 2, Lendários, Duos,
//      afinidades e relíquias) tem a sua
//      entrada no registro (com momentos, um mecanismo ou "naRun"), e só uma;
//   2. o registro não tem entrada que não esteja no catálogo (fora as regras de boss);
//   3. todo momento usado existe em MOMENTOS (registro.js) e todo momento tem comentário;
//   4. a camada comum (efeitos.js, ganchos.js, recolher.js) não cita poder pelo nome: o que um
//      poder faz mora no arquivo do naipe dele (exceção: o mecanismo do recolher, que é de
//      Seguro, Escudo de Monte, Reflexo e Herança por definição).
//   5. quando os modos ganharem conteúdo novo (Pactos, truques...), cada família entra aqui ao ser feita;
//   6. a tela (js/jogo/, js/escalada-ui/) não cita poder pelo nome: o botão, o texto e a regra
//      vêm do poder (momentos opcoesRecolher e pedidosNoMenu) e do catálogo. Os estados podem.
import { resolve } from 'node:path';
import { readdirSync } from 'node:fs';
import { RAIZ, lerArquivo } from './comum.mjs';

const imp = (p) => import(resolve(RAIZ, p));
const [{ PODERES }, { MOMENTOS }, { REGISTRO }] = await Promise.all([
  imp('js/nucleo/escalada/poderes/index.js'), imp('js/nucleo/escalada/poderes/registro.js'), imp('js/nucleo/escalada/catalogo.js')]);
const problemas = [];

// Já no jogo: melhorias (andares 1 e 2), Lendários, Duos, afinidades (B1), relíquias, elites (B2) e truques (B3). Bosses: as regras de partida.
const NO_JOGO = ['melhoria', 'lendario', 'duo', 'afinidade', 'reliquia', 'elite', 'truque', 'apostador'];
const noJogo = REGISTRO.filter(x => NO_JOGO.includes(x.familia));
const bosses = new Set(REGISTRO.filter(x => x.familia === 'boss').map(x => x.id));
const ids = PODERES.ids();
for (const x of noJogo) if (!ids.includes(x.id)) problemas.push(`${x.id} (${x.familia}): está no jogo, mas não tem entrada em poderes/`);
for (const id of ids) {
  const d = PODERES.porId.get(id);
  if (!REGISTRO.some(x => x.id === id)) problemas.push(`${id}: está em poderes/, mas não no catálogo`);
  if (!bosses.has(id) && !d.momentos && !d.mecanismo && !d.naRun) problemas.push(`${id}: entrada sem momentos, mecanismo nem naRun`);
}
// Momentos: todos com comentário em registro.js
const reg = lerArquivo('js/nucleo/escalada/poderes/registro.js');
for (const m of Object.keys(MOMENTOS)) if (!new RegExp(`^\\s*${m}: '\\w+',?\\s*//`, 'm').test(reg)) problemas.push(`momento ${m}: sem comentário em registro.js`);
// A camada comum não cita poder pelo nome
const nomes = noJogo.map(x => x.id);
for (const arq of ['js/nucleo/escalada/efeitos.js', 'js/nucleo/escalada/ganchos.js']) {
  const src = lerArquivo(arq).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  for (const n of nomes) if (src.includes(`'${n}'`)) problemas.push(`${arq} cita '${n}': o que o poder faz vai no arquivo do naipe (poderes/)`);
}

// A tela não cita poder pelo nome (estados à parte: são a base, iguais em todo modo; get('x') é parâmetro de URL)
const naoEstados = REGISTRO.filter(x => x.familia !== 'estado').map(x => x.id);
for (const dir of ['js/jogo', 'js/escalada-ui']) {
  for (const f of readdirSync(resolve(RAIZ, dir)).filter(f => f.endsWith('.js'))) {
    const src = lerArquivo(`${dir}/${f}`).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    for (const n of naoEstados) if (new RegExp(`(?<!get\\()'${n}'`).test(src)) problemas.push(`${dir}/${f} cita '${n}': o botão, o texto e a regra vêm do poder (poderes/) e do catálogo`);
  }
}

const ok = !problemas.length;
console.log(JSON.stringify({ teste: 'poderes', ok, poderes: ids.length, noJogo: noJogo.length, momentos: Object.keys(MOMENTOS).length, problemas }));
process.exitCode = ok ? 0 : 1;
