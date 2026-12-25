// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

/* Modo Escalada · ESTADOS (spec 3.2): Marcado, Gelado, Desfalcado, Sobrecarregado, tamanho
   da mão (T), aplicar/remover/descontar, e a preparação de cada jogador na distribuição.
   Onde mexer: duração ou efeito de um estado, T, o que a cópia para simulação leva. */
import { dezSemPoder } from './bosses.js';
import { POR_ID, T_MAX, T_MIN, T_PADRAO } from './catalogo.js';
import { nivel, tirarMenorCarta } from './jogador.js';
import { PODERES } from './poderes/index.js';

/* ==========================================================================
   Ajudantes puros (o motor chama; nenhum toca em tela, som ou rede)
   ========================================================================== */
const clampT = (t) => Math.max(T_MIN, Math.min(T_MAX, t));

function temEstado(player, id) {
  return !!(player && player.estados && player.estados[id]);
}

// Quantos estados o jogador tem (2 ou mais = Vulnerável, a partir do Modo II)
function contarEstados(player) {
  return player && player.estados ? Object.keys(player.estados).length : 0;
}
function vulneravel(player) {
  return contarEstados(player) >= 2;
}

// Tamanho da mão: o T do jogador (padrão 3), com os poderes que mudam o T (Bolso Fundo II/III: +1/+2),
// Desfalcado (−1) e Sobrecarregado (+1 ou mais), sempre entre 1 e 6
function tamanhoMao(player) {
  if (!player || (player.T == null && !player.estados && !player.mods)) return T_PADRAO;
  let t = player.T == null ? T_PADRAO : player.T;
  t += PODERES.soma('tamanhoExtra', player);
  if (temEstado(player, 'desfalcado')) t -= 1;
  if (temEstado(player, 'sobrecarregado')) t += (player.estados.sobrecarregado.mais || 1);
  return clampT(t);
}

// Gelado: só 1 carta por jogada
function so1Carta(player) {
  return temEstado(player, 'gelado');
}

// Gelado: o 2 e o 10 (quando a regra do poder está ligada) não podem ser usados.
// Com o monte vazio não vale: sem isso, uma mão só de 2 e 10 ficaria sem jogada
// e sem monte para recolher (a partida travaria).
function cartaBloqueadaPorEstado(state, card, player) {
  if (!so1Carta(player) || !state.discard || state.discard.length === 0) return false;
  const r = state.rules;
  return (card.val === 10 && r.p10 && !dezSemPoder(state, player)) || (card.val === 15 && r.p2);
}

/* Aplica um estado (substitui o que houver do mesmo tipo).
   opcoes: { por } = quem aplicou (o Marcado guarda; a afinidade de ♣ com 2 faz durar +1 vez,
   ou +1 queima no Marcado); { mais } para Sobrecarregado com +2. */
/* A mesa esfria: com o baralho vazio e muitas vezes sem ninguém se livrar de cartas
   (o mesmo critério da IA para "travada", 12 vezes por jogador), nenhum estado novo é
   aplicado. Sem isso, Gelo Fino e Rasteira podem congelar dois jogadores num ciclo sem fim. */
function mesaEsfriou(state) {
  if (!state || !state.stall || (state.deck && state.deck.length > 0)) return false;
  const ativos = state.players.filter(p => !p.escaped).length;
  return state.stall.sinceProgress >= 12 * ativos;
}
function aplicarEstado(state, player, id, opcoes = {}, E = null) {
  const def = POR_ID.get(id);
  if (!def || def.familia !== 'estado' || !player || player.escaped) return false;
  if (mesaEsfriou(state)) return false;
  if (!player.estados) player.estados = {};
  const por = opcoes.por ? state.players.find(p => p.id === opcoes.por) : null;
  // +1 vez (ou +1 queima no Marcado): afinidade de ♣ (spec 3.4) e A Rasteira (Apostador, spec 7); somam
  const amais = por && por !== player ? (nivel(por, 'afinidade_paus') ? 1 : 0) + (nivel(por, 'a_rasteira') ? 1 : 0) : 0;
  let valor;
  if (def.duracao === 'vezes') {
    valor = { vezes: (opcoes.vezes || def.vezes) + amais };
    if (opcoes.ateBaralho) valor.ateBaralho = true; // Rasteira III: até o baralho acabar
  }
  // Interrogatório III: as suas marcas duram 1 queima a mais (2026-12-25)
  else if (def.duracao === 'marcado') valor = { por: opcoes.por || null, queimas: def.queimas + amais + (por && por !== player && nivel(por, 'interrogatorio') === 3 ? 1 : 0) };
  else valor = { mais: opcoes.mais || 1 };
  player.estados[id] = valor;
  if (E) E.push({ type: 'estado', playerId: player.id, estado: id, acao: 'aplicado' });
  return true;
}

function removerEstado(player, id, E = null, motivo = 'acabou') {
  if (!temEstado(player, id)) return;
  delete player.estados[id];
  if (E) E.push({ type: 'estado', playerId: player.id, estado: id, acao: motivo });
}

// Fim de uma vez da pessoa: desconta os estados que duram "vezes"
function tickEstados(player, E = null) {
  if (!player || !player.estados) return;
  for (const id of Object.keys(player.estados)) {
    const def = POR_ID.get(id);
    if (!def || def.duracao !== 'vezes') continue;
    const st = player.estados[id];
    st.vezes -= 1;
    if (st.vezes <= 0) removerEstado(player, id, E);
  }
}

// O monte foi queimado: Marcado conta a queima; quem queimou sai de Sobrecarregado; e os poderes
// que agem em toda queima, de quem for (Cinzas)
function aoQueimar(state, quemQueimou, E = null) {
  if (!state.escalada) return;
  PODERES.todos('aoQueimarMonte', state, quemQueimou, E);
  state.players.forEach(p => {
    if (!temEstado(p, 'marcado')) return;
    p.estados.marcado.queimas -= 1;
    if (p.estados.marcado.queimas <= 0) removerEstado(p, 'marcado', E);
  });
  if (quemQueimou) removerEstado(quemQueimou, 'sobrecarregado', E);
}

// O baralho acabou: Sobrecarregado (e o Desfalcado da Rasteira III) acabam para todos
function aoBaralhoAcabar(state, E = null) {
  if (!state.escalada || state.deck.length > 0) return;
  if (!state.semBaralho) { // uma vez por partida: os poderes que agem quando o baralho acaba
    state.semBaralho = true;
    state.players.forEach(p => { if (!p.escaped) PODERES.todos('aoAcabarBaralho', state, p, E); });
  }
  state.players.forEach(p => {
    removerEstado(p, 'sobrecarregado', E);
    if (temEstado(p, 'desfalcado') && p.estados.desfalcado.ateBaralho) removerEstado(p, 'desfalcado', E);
  });
}


/* Alguém recolheu o monte estando Marcado: quem marcou queima a sua menor carta
   (da mão, ou da mesa quando a mão está vazia; teste jogado, 2026-12-01). */
function aoRecolher(state, player, E = null) {
  if (!state.escalada || !temEstado(player, 'marcado')) return;
  const porId = player.estados.marcado.por;
  removerEstado(player, 'marcado', E, 'disparou');
  const quem = state.players.find(p => p.id === porId);
  if (!quem || quem.escaped || quem === player) return;
  // Interrogatório: quem você Marcou e recolheu fica Marcado de novo (era só no III; em todos os níveis desde 2026-12-25)
  if (nivel(quem, 'interrogatorio')) aplicarEstado(state, player, 'marcado', { por: quem.id }, E);
  const vezes = nivel(quem, 'ponta_de_faca') === 3 ? 2 : 1; // Ponta de Faca III: queima 2 (proposta 2, 2026-12-08)
  for (let i = 0; i < vezes; i++) {
    const carta = tirarMenorCarta(state, quem);
    if (!carta) return;
    state.burnedCount = (state.burnedCount || 0) + 1;
    if (E) E.push({ type: 'estado', playerId: quem.id, estado: 'marcado', acao: 'queimou', alvoId: player.id, card: carta });
  }
}

// Cópia dos campos da Escalada de um jogador (para cloneForSim): só os que existem
function copiarCampos(p) {
  const o = {};
  if (p.T != null) o.T = p.T;
  if (p.mods) o.mods = { ...p.mods };
  if (p.estados) o.estados = JSON.parse(JSON.stringify(p.estados));
  if (p.escudos != null) o.escudos = p.escudos;
  if (p.usedOnce) o.usedOnce = { ...p.usedOnce };
  if (p.mesaInicial != null) o.mesaInicial = p.mesaInicial;
  if (p.truques) o.truques = p.truques.slice();
  if (p.truquesUsados) o.truquesUsados = p.truquesUsados.slice();
  return o;
}

// Configuração da Escalada para um lugar na distribuição: { T, mods, estados, escudos }
function prepararJogador(player, cfg) {
  player.T = clampT(cfg.T == null ? T_PADRAO : cfg.T);
  player.mods = { ...(cfg.mods || {}) };
  player.estados = cfg.estados ? JSON.parse(JSON.stringify(cfg.estados)) : {};
  player.escudos = cfg.escudos || 0;
  player.usedOnce = {};
  if (cfg.truques && cfg.truques.length) player.truques = cfg.truques.slice(); // os truques da run (B3)
}

export { temEstado, contarEstados, vulneravel, tamanhoMao, so1Carta, cartaBloqueadaPorEstado, mesaEsfriou, aplicarEstado, removerEstado, tickEstados, aoQueimar, aoBaralhoAcabar, aoRecolher, copiarCampos, prepararJogador };
