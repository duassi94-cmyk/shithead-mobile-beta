// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

/* Modo Escalada · NÍVEIS EFETIVOS, TRAÇOS E BOSSES (spec 8.1–8.3): Catalisador, Talismãs,
   traços dos bots por partida e a regra fixa de cada boss (Coveiro, Rainha, Barão).
   Onde mexer: relíquias que mudam níveis, nível dos traços, regra de um boss. */
import { NAIPE_DO_TALISMA, POR_ID } from './catalogo.js';

/* ==========================================================================
   Etapa A3: níveis efetivos, traços, regras fixas dos bosses e relíquias de boss
   ========================================================================== */
/* Níveis efetivos de uma partida (spec 10.2: calculados no início da partida), a
   partir da build ({ id: nível }) e das relíquias ([ids]):
   Catalisador (I conta como II) → Talismãs (+1 no naipe) → Cetro de Gelo e Caco de
   Espelho (elevam para III), sempre até III. As relíquias entram com nível 1. */
function nivelEfetivo(build = {}, reliquias = []) {
  const tem = new Set(reliquias);
  const mods = {};
  for (const [id, n] of Object.entries(build)) mods[id] = n;
  const melhoria = (id) => { const d = POR_ID.get(id); return d && d.familia === 'melhoria'; };
  const naipeDe = (id) => POR_ID.get(id).naipe;
  for (const id of Object.keys(mods)) {
    if (!melhoria(id)) continue;
    if (tem.has('catalisador') && mods[id] === 1) mods[id] = 2;
    for (const [t, naipe] of Object.entries(NAIPE_DO_TALISMA)) {
      if (tem.has(t) && naipeDe(id) === naipe) mods[id] = Math.min(3, mods[id] + 1);
    }
  }
  if (tem.has('pacto_do_coringa')) for (const id of Object.keys(mods)) if (melhoria(id)) mods[id] = Math.min(3, mods[id] + 1); // Pacto do Coringa (B3)
  if (tem.has('cetro_de_gelo')) ['sete_afiado', 'gelo_fino'].forEach(id => { if (mods[id]) mods[id] = 3; });
  if (tem.has('caco_de_espelho') && mods.olho_magico) mods.olho_magico = 3;
  for (const id of tem) mods[id] = 1;
  return mods;
}

// Traços de um bot → mods. Nível I até a partida 20, II até a 35, III depois (spec 8.2 ⚖️)
function nivelDoTraco(partida) {
  return partida <= 15 ? 1 : partida <= 25 ? 2 : 3;
}
function modsDeTracos(tracos = [], partida = 1) {
  const mods = {};
  tracos.forEach(id => { const t = POR_ID.get(id); if (t && t.familia === 'traco') mods[t.melhoria] = nivelDoTraco(partida); });
  return mods;
}

/* ---- Bosses: a regra fixa vale contra "você" (state.boss.alvo) ----
   state.boss = { id, bossId (o jogador boss), alvo (o jogador da run) } */
const bossAtivo = (state, id) => !!(state.boss && state.boss.id === id);
const ehAlvo = (state, player) => !!(state.boss && player && state.boss.alvo === player.id);

// O Coveiro: o 10 de quem está na run não queima e vale como um 10 comum
function dezSemPoder(state, player) {
  return bossAtivo(state, 'coveiro') && ehAlvo(state, player);
}

export { nivelEfetivo, nivelDoTraco, modsDeTracos, bossAtivo, ehAlvo, dezSemPoder };
