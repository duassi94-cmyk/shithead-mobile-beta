// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

/* Modo Escalada · MOMENTOS DA PARTIDA: o que acontece em cada um, juntando os poderes
   Base comum a todos os modos. Cada função é um momento que os ganchos (ganchos.js) chamam:
   faz a parte fixa (ex.: marcar a mesa inicial, guardar quem jogou antes) e percorre os
   poderes e as regras de boss registrados naquele momento (poderes/). O que um poder faz
   mora no arquivo do naipe dele; aqui não há nome de poder.
   Onde mexer: a parte fixa de um momento, ou um momento novo (com poderes/registro.js). */
import { PODERES } from './poderes/index.js';
import { tamanhoMao } from './estados.js';
import { vizinho } from './jogador.js';
import { cartasDoEscudo, planoRecolher, executarRecolher as executarPlano, iaOpcoesRecolher, opcoesRecolher as opcoesDoPlano, opcoesFechada, completarFechada } from './recolher.js';

/* ---- Distribuição ---------------------------------------------------------------- */
// Cartas na mão ao distribuir: T efetivo, mais as extras dos poderes (Bolso Fundo I)
function maoInicial(cfg) {
  const p = { T: cfg.T, estados: cfg.estados, mods: cfg.mods };
  return tamanhoMao(p) + PODERES.soma('maoInicialExtra', p);
}
/* Antes de distribuir: separa do baralho embaralhado as cartas extras de cada lugar (Dois
   na Manga, Coringa Particular), para elas virem sempre (nenhuma carta é criada). Na ordem
   dos lugares: a mesma semente dá o mesmo resultado. Devolve { [id do lugar]: [cartas] }. */
function reservarExtras(deck, slots, cfgDe, rules) {
  const reservas = {};
  slots.forEach(slot => {
    const p = { mods: (cfgDe(slot) || {}).mods };
    const pegar = (pred) => { const i = deck.findIndex(pred); if (i !== -1) (reservas[slot.id] = reservas[slot.id] || []).push(deck.splice(i, 1)[0]); };
    PODERES.todos('reservar', p, pegar, rules);
  });
  return reservas;
}
/* Depois de distribuir, para cada jogador: a mesa inicial (para a vitória limpa), os poderes
   e regras de boss (escudos iniciais, O Espelho) e as fechadas espiadas (card.espiada). */
function aposDistribuir(state) {
  state.players.forEach(p => {
    p.mesaInicial = p.open.length + p.closed.length;
    PODERES.todos('aoDistribuir', state, p);
    const espiar = Math.min(p.closed.length, PODERES.soma('quantasEspiar', p));
    for (let i = 0; i < espiar; i++) p.closed[i].espiada = true;
  });
}

/* ---- Jogar ----------------------------------------------------------------------- */
// Queimas extras (Nove Ardente, Trinca Fatal, Pá do Coveiro): { queima, deNovo } ou null
const queimaExtra = (state, player, sample, count, E = null) => PODERES.queimas(state, player, sample, count, E);
// O maior valor que vale sobre o 7 desta pessoa (Sete Afiado; padrão 7)
const limiteDo7 = (player) => PODERES.menor('limite7', 7, player);
// Limite do 7 jogado agora na mesa: o da pessoa e as regras de boss (Rainha do Gelo)
const limiteDo7Mesa = (state, player) => PODERES.menor('limite7Mesa', limiteDo7(player), state, player);
// Sobre o 7 desta pessoa não dá para fugir com o 2? (Cetro de Gelo)
const seteSemFuga = (state, player) => !!PODERES.algum('seteSemFuga', state, player);
// Cobrir o topo com o mesmo valor dá a vez extra? (Eco)
const ecoAplica = (state, player, sample, topoAntes, E = null) => !!PODERES.algum('cobrirTopo', state, player, sample, topoAntes, E);
// O 10 desta pessoa perdeu o poder? (O Coveiro)
const dezSemPoder = (state, player) => !!PODERES.algum('dezSemPoder', state, player);
// Pedido de Coroa Gelada na jogada: aceito?
const usarCoroa = (state, player) => !!PODERES.algum('usarCoroa', state, player);
/* Depois de uma jogada que não terminou a partida: zera as marcas da jogada anterior
   (quem recolher em seguida) e percorre os poderes (Ponta de Faca, Gelo Fino, Rasteira,
   Xeque, Lápide, Coroa Gelada). prox = o próximo jogador. */
function aposJogada(state, player, sample, burned, playAgain, E = null) {
  if (!state.escalada) return;
  const prox = state.players[vizinho(state, state.players.indexOf(player), 1)];
  state.rasteira = null;
  state.xeque = null;
  PODERES.todos('aposJogada', state, player, sample, burned, playAgain, E, prox);
}

/* ---- Recolher e carta fechada -------------------------------------------------------- */
/* Depois de recolher: as marcas da jogada anterior (Rasteira, Xeque) valem uma vez só, e os
   poderes e regras de boss agem (Rasteira, Xeque, Barão do Monte, Bolsa do Barão). */
function aoRecolher(state, player, count, E = null) {
  const marcas = { rasteira: state.rasteira, xeque: state.xeque };
  state.rasteira = null;
  state.xeque = null;
  PODERES.todos('aoRecolher', state, player, count, E, marcas);
}
// Executa o plano do recolher (recolher.js), com o que os poderes fazem ao gastar um escudo
const executarRecolher = (state, player, plano, E = null) =>
  executarPlano(state, player, plano, E, (s, p, e) => PODERES.todos('aoUsarEscudo', s, p, e));
// Quem recolheu joga em seguida? (Revide)
const revideAplica = (state, player, E = null) => !!PODERES.algum('jogaAposRecolher', state, player, E);
// No lugar de recolher (Escudo de Monte, Reflexo): o resultado da ação, ou null
const recolherNoLugar = (state, E, player, action, M) => PODERES.algum('recolherNoLugar', state, E, player, action, M);
// Fechada que não serve: um poder resolve? (Eco: vai para a mão; Rede de Segurança: volta)
const fechadaInvalida = (state, E, player, chosen, cIdx, M) => !!PODERES.algum('fechadaInvalida', state, E, player, chosen, cIdx, M);

/* ---- IA ---------------------------------------------------------------------------- */
const queimaComoDez = (p, card) => !!PODERES.algum('queimaComoDez', p, card);
const iaEco = (bot, topo, sample) => !!PODERES.algum('iaEco', bot, topo, sample);
const iaOpcoesJogada = (state, bot, next, totalCards) => PODERES.junta('iaOpcoesJogada', state, bot, next, totalCards);
// Tela: os botões ao pegar o monte (poderes no lugar de recolher, depois o recolher com plano) e o menu ⋯
const opcoesRecolher = (state, player) => [...PODERES.lista('opcoesRecolher', state, player), ...opcoesDoPlano(state, player)];
const pedidosNoMenu = (player) => PODERES.lista('pedidosNoMenu', player);
const iaLimite7 = (bot, card) => (bot && card.val === 7 ? limiteDo7(bot) : null);

export {
  maoInicial, reservarExtras, aposDistribuir,
  queimaExtra, limiteDo7, limiteDo7Mesa, seteSemFuga, ecoAplica, dezSemPoder, usarCoroa, aposJogada,
  aoRecolher, executarRecolher, planoRecolher, cartasDoEscudo, revideAplica, recolherNoLugar, fechadaInvalida,
  queimaComoDez, iaEco, iaOpcoesJogada, iaLimite7, iaOpcoesRecolher,
  opcoesRecolher, opcoesFechada, completarFechada, pedidosNoMenu
};
