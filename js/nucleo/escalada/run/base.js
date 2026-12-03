// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

/* Modo Escalada · A BASE DA RUN QUE TODO SISTEMA USA
   Sub-sementes (cada sorteio da run tem a sua: a mesma semente e as mesmas escolhas dão a
   mesma run), o calendário (partida de boss, ciclo), o poder da build e a pressão.
   Onde mexer: VIDAS e as constantes do poder e da pressão (balanceamento). */
import { Rng } from '../../sorteio.js';

const VERSAO = 1;
const VIDAS = 3;

/* ---- Sub-sementes -------------------------------------------------------------
   semente da run (32 hex) + etiqueta → semente nova de 32 hex (FNV-1a com 4 sais). */
function subSemente(semente, etiqueta) {
  const txt = semente + '|' + etiqueta;
  let out = '';
  for (let k = 0; k < 4; k++) {
    let h = (0x811c9dc5 ^ Math.imul(k + 1, 0x9e3779b1)) >>> 0;
    for (let i = 0; i < txt.length; i++) {
      h ^= txt.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    out += h.toString(16).padStart(8, '0');
  }
  return out;
}
const rngDe = (run, etiqueta) => Rng.create(subSemente(run.semente, etiqueta));

/* ---- Calendário ---------------------------------------------------------------- */
const ehBoss = (partida) => partida % 5 === 0;
const ciclo = (partida) => Math.ceil(partida / 5);

/* ---- Poder e pressão --------------------------------------------------------------
   Poder da build: soma dos níveis das melhorias + 2 por relíquia.
   Pressão: só depois do boss 10, o que passar de 10 pontos de poder. Ela deixa o boss
   mais forte (inimigos.js) e as ofertas mais raras, aos poucos (ofertas.js; balanceamento da A5). */
const PODER_LIVRE = 10;
function poder(run) {
  return Object.values(run.build || {}).reduce((a, n) => a + n, 0) + 2 * (run.reliquias || []).length;
}
function pressao(run, partida = run.partida) {
  return partida > 10 ? Math.max(0, poder(run) - PODER_LIVRE) : 0;
}

const clonar = (x) => JSON.parse(JSON.stringify(x));

export { VERSAO, VIDAS, subSemente, rngDe, ehBoss, ciclo, PODER_LIVRE, poder, pressao, clonar };
