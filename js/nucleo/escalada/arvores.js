// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

/* Modo Escalada · AS ÁRVORES DA BUILD (spec 3.3, 3.4, 5 e 6): contagem por naipe, afinidade
   e pré-requisitos dos andares 2, dos Lendários e dos Duos. Puro: lê a build ({ id: nível })
   e as relíquias, e serve à run (partida e ofertas) e à tela (árvores).
   Onde mexer: como se conta a afinidade e o que um pré-requisito aceita. Os dados (quem
   precisa de quê, os textos) ficam no catálogo (catalogo.js). */
import { POR_ID, NAIPE_DO_TALISMA, AFINIDADE_DO_NAIPE, compativel } from './catalogo.js';

const NAIPES = ['♠', '♥', '♦', '♣'];
const ehMelhoria = (x) => !!x && (x.familia === 'melhoria' || x.familia === 'lendario');

/* Quantas melhorias de cada naipe a build tem (spec 3.4): melhorias e Lendários contam para o
   naipe deles, um Duo conta para os 2 naipes dele, e o Talismã do naipe soma +1 (spec 8.1). */
function contarNaipes(build = {}, reliquias = []) {
  const n = { '♠': 0, '♥': 0, '♦': 0, '♣': 0 };
  for (const [id, nv] of Object.entries(build)) {
    if (!nv) continue;
    const x = POR_ID.get(id);
    if (ehMelhoria(x)) n[x.naipe] += 1;
    else if (x && x.familia === 'duo') x.naipesLista.forEach(s => { n[s] += 1; });
  }
  for (const r of reliquias) if (NAIPE_DO_TALISMA[r]) n[NAIPE_DO_TALISMA[r]] += 1;
  return n;
}
// Nível da afinidade de um naipe: 0 (menos de 2), 1 (com 2 ou 3) ou 2 (com 4 ou mais)
const nivelAfinidade = (qtd) => (qtd >= 4 ? 2 : qtd >= 2 ? 1 : 0);
/* A afinidade como poderes da partida: { afinidade_espadas: 1, ... } (só os naipes com 2 ou
   mais). A run junta isto às melhorias quando o modo tem afinidade (run/modos.js). */
function modsDeAfinidade(build = {}, reliquias = []) {
  const n = contarNaipes(build, reliquias);
  const mods = {};
  for (const s of NAIPES) { const nv = nivelAfinidade(n[s]); if (nv) mods[AFINIDADE_DO_NAIPE[s]] = nv; }
  return mods;
}

/* ---- Pré-requisitos (formato em catalogo.js: REQUISITOS) ---------------------------------
   Uma opção que as regras da run tiram do jogo (spec 8.5: ex. Sete Afiado sem o 7) troca por
   "qualquer melhoria do mesmo naipe": assim o Lendário nunca fica impossível. */
function opcaoCumprida(op, build, regras) {
  if (NAIPES.includes(op)) {
    return Object.entries(build).some(([id, nv]) => { const x = POR_ID.get(id); return nv && x && x.familia === 'melhoria' && x.naipe === op; });
  }
  const [id, min] = op.split(':');
  const x = POR_ID.get(id);
  if (x && regras && !compativel(x, regras)) return opcaoCumprida(x.naipe, build, regras);
  return (build[id] || 0) >= (Number(min) || 1);
}
function requisitosCumpridos(item, build = {}, regras = null) {
  const x = typeof item === 'string' ? POR_ID.get(item) : item;
  if (!x) return false;
  if (x.familia === 'melhoria' && x.andar === 2) return opcaoCumprida(x.naipe, Object.fromEntries(Object.entries(build).filter(([id]) => (POR_ID.get(id) || {}).andar === 1)), regras);
  if (!x.requisitos) return true;
  return x.requisitos.every(grupo => grupo.some(op => opcaoCumprida(op, build, regras)));
}

export { NAIPES, contarNaipes, nivelAfinidade, modsDeAfinidade, requisitosCumpridos };
