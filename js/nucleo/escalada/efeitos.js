// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

/* Modo Escalada · MOMENTOS DA PARTIDA: o que acontece em cada um, juntando os poderes
   Base comum a todos os modos. Cada função é um momento que os ganchos (ganchos.js) chamam:
   faz a parte fixa (ex.: marcar a mesa inicial, guardar quem jogou antes) e percorre os
   poderes e as regras de boss registrados naquele momento (poderes/). O que um poder faz
   mora no arquivo do naipe dele; aqui não há nome de poder.
   Onde mexer: a parte fixa de um momento, ou um momento novo (com poderes/registro.js). */
import { PODERES } from './poderes/index.js';
import { tamanhoMao, vulneravel } from './estados.js';
import { vizinho, nivel } from './jogador.js';
import { cartasDoEscudo, planoRecolher, executarRecolher as executarPlano, iaOpcoesRecolher, opcoesRecolher as opcoesDoPlano, opcoesFechada, naoUsarNaFechada, completarFechada } from './recolher.js';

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

// A troca acabou e a mesa sentou na ordem da partida: o que depende dos vizinhos (Interrogatório)
const aoComecar = (state) => state.players.forEach(p => PODERES.todos('aoComecar', state, p));

// O bot usa os poderes da preparação (Troca Ousada), depois da troca dele
const iaPreparacao = (state, bot) => PODERES.todos('iaPreparacao', state, bot);

/* ---- Jogar ----------------------------------------------------------------------- */
// ctx da jogada: { count: cartas jogadas, maoAntes: cartas na mão antes dela } (o motor monta)
// Queimas extras (Nove Ardente, Trinca Fatal, Pá do Coveiro, Mão Enxuta): { queima, deNovo } ou null
const queimaExtra = (state, player, sample, count, E = null, ctx = null) => PODERES.queimas(state, player, sample, count, E, ctx);
// O maior valor que vale sobre o 7 desta pessoa (Sete Afiado; padrão 7)
const limiteDo7 = (player) => PODERES.menor('limite7', 7, player);
// Limite do 7 jogado agora na mesa: o da pessoa e as regras de boss (Rainha do Gelo)
const limiteDo7Mesa = (state, player) => PODERES.menor('limite7Mesa', limiteDo7(player), state, player);
// Sobre o 7 desta pessoa não dá para fugir com o 2? (Cetro de Gelo)
const seteSemFuga = (state, player) => !!PODERES.algum('seteSemFuga', state, player);
/* Vez extra opcional depois da jogada (Eco: cobrir o topo com o mesmo valor; Fortuna: a 2ª
   jogada): o nome do poder (para a faixa da mesa) ou false. A marca da Fortuna vale só para a
   vez extra que ela mesma deu: toda jogada que chega aqui a limpa antes. */
function ecoAplica(state, player, sample, topoAntes, E = null, ctx = null) {
  delete state.fortuna;
  return PODERES.algum('cobrirTopo', state, player, sample, topoAntes, E, ctx) || false;
}
// Carta que um poder proíbe agora para esta pessoa (Fortuna): o texto do motivo, ou false
const cartaBloqueada = (state, card, player) => PODERES.algum('cartaBloqueada', state, card, player) || false;
// Pode jogar as abertas da mesa ainda com baralho? (Atalho)
const mesaCedo = (state, player) => !!PODERES.algum('mesaCedo', state, player);
// Não completa a mão agora? (Atalho: a pessoa escolhe entre jogar a mesa e comprar)
const adiarCompra = (state, player) => !!PODERES.algum('adiarCompra', state, player);
// Ação própria de um poder (Troca Ousada, Mão do Ladrão, Atalho: comprar): { ok, events } ou null
const acaoDoPoder = (state, player, action, E, M) => PODERES.algum('acao', state, player, action, E, M);
// Quem recebe a vez a perde por um poder (Pagar em Dobro)?
const perdeAVez = (state, atual) => !!PODERES.algum('perdeAVez', state, atual);
// A vez desta pessoa acabou, jogada ou perdida (a intenção das elites conta uma vez)
const aoFimDaVez = (state, player, E = null) => PODERES.todos('aoFimDaVez', state, player, E);
// A pessoa passou a vez extra (o Revide não gasta o uso)
const aoPassar = (state, player) => PODERES.todos('aoPassar', state, player);
// Tela: poderes de uso limitado que esta jogada dispararia (a pessoa escolhe usar ou guardar)
const perguntasNaJogada = (state, player, cartas, daMao) => PODERES.lista('perguntasNaJogada', state, player, cartas, daMao);
const perguntasNoRecolher = (state, player) => PODERES.lista('perguntasNoRecolher', state, player);
// O 10 desta pessoa perdeu o poder? (O Coveiro)
const dezSemPoder = (state, player) => !!PODERES.algum('dezSemPoder', state, player);
// Pedido de Coroa Gelada na jogada: aceito?
const usarCoroa = (state, player) => !!PODERES.algum('usarCoroa', state, player);
/* Depois de uma jogada que não terminou a partida: zera as marcas da jogada anterior
   (quem recolher em seguida) e percorre os poderes (Ponta de Faca, Gelo Fino, Rasteira,
   Xeque, Lápide, Coroa Gelada). prox = o próximo jogador. */
function aposJogada(state, player, sample, burned, playAgain, E = null, ctx = null) {
  if (!state.escalada) return;
  const prox = state.players[vizinho(state, state.players.indexOf(player), 1)];
  state.rasteira = null;
  state.xeque = null;
  PODERES.todos('aposJogada', state, player, sample, burned, playAgain, E, prox, ctx);
}

/* ---- Recolher e carta fechada -------------------------------------------------------- */
/* Antes de o monte sair da mesa: quem jogou a carta de cima (o último grupo jogado; Troco,
   Vingança), se quem recolhe está Vulnerável (Choque Térmico; o Marcado sai ao recolher) e as
   cartas que ele já tinha na mão (Troco: só entrega dessas, senão a carta recolhida volta e
   vira um vaivém sem fim). */
function antesDeRecolher(state, player, plano = null) {
  const grupos = state.discardPlayGroups || [];
  const ultimo = grupos[grupos.length - 1];
  state.recolhendo = {
    topoDe: ultimo ? ultimo.playerId || null : null, vulneravel: vulneravel(player), maoAntes: player.hand.map(c => c.id),
    guardar: plano && plano.guardar ? plano.guardar : []
  };
}
/* Depois de recolher: as marcas da jogada anterior (Rasteira, Xeque) valem uma vez só, e os
   poderes e regras de boss agem (Rasteira, Xeque, Barão do Monte, Troco, Vingança...). */
function aoRecolher(state, player, count, E = null) {
  const antes = state.recolhendo || {};
  delete state.recolhendo;
  const marcas = {
    rasteira: state.rasteira, xeque: state.xeque, vulneravel: !!antes.vulneravel, maoAntes: new Set(antes.maoAntes || []), guardar: new Set(antes.guardar || []),
    topoDe: antes.topoDe ? state.players.find(p => p.id === antes.topoDe) || null : null
  };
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
// action: a jogada às cegas (semRede: a pessoa escolheu não usar a Rede de Segurança)
const fechadaInvalida = (state, E, player, chosen, cIdx, M, action = {}) => !!PODERES.algum('fechadaInvalida', state, E, player, chosen, cIdx, M, action || {});

/* ---- IA ---------------------------------------------------------------------------- */
const queimaComoDez = (p, card) => !!PODERES.algum('queimaComoDez', p, card);
const iaEco = (bot, topo, sample) => !!PODERES.algum('iaEco', bot, topo, sample);
const iaOpcoesJogada = (state, bot, next, totalCards) => PODERES.junta('iaOpcoesJogada', state, bot, next, totalCards);
const iaAntesDeJogar = (state, bot, peso) => PODERES.algum('iaAntesDeJogar', state, bot, peso);
const iaSemJogada = (state, bot) => PODERES.algum('iaSemJogada', state, bot);
// Quantas cartas da mão de alvo quemVe enxerga (Interrogatório; Infinity = todas)
const cartasMostradas = (state, quemVe, alvo) => PODERES.soma('cartasMostradas', state, quemVe, alvo);
const botoesNaVez = (state, player) => PODERES.lista('botoesNaVez', state, player);
// Tela: os poderes com botão próprio que a pessoa tem (o id do botão é o do poder), valendo agora ou não.
// Com eles a tela mostra o botão sempre: normal quando botoesNaVez o traz, esmaecido e sem toque quando não.
const poderesComBotao = (player) => [...PODERES.porId.values()].filter(d => d.momentos && d.momentos.botoesNaVez && nivel(player, d.id) > 0).map(d => d.id);
// Tela: os botões ao pegar o monte (poderes no lugar de recolher, depois o recolher com plano) e os botões acima da mão
const opcoesRecolher = (state, player) => [...PODERES.lista('opcoesRecolher', state, player), ...opcoesDoPlano(state, player)];
const pedidosNoMenu = (player) => PODERES.lista('pedidosNoMenu', player);
const iaLimite7 = (bot, card) => (bot && card.val === 7 ? limiteDo7(bot) : null);

export {
  maoInicial, reservarExtras, aposDistribuir, iaPreparacao,
  aoComecar, queimaExtra, limiteDo7, limiteDo7Mesa, seteSemFuga, ecoAplica, cartaBloqueada, mesaCedo, adiarCompra, acaoDoPoder, perdeAVez, aoFimDaVez, aoPassar, perguntasNaJogada, perguntasNoRecolher,
  dezSemPoder, usarCoroa, aposJogada,
  antesDeRecolher, aoRecolher, executarRecolher, planoRecolher, cartasDoEscudo, revideAplica, recolherNoLugar, fechadaInvalida,
  queimaComoDez, iaEco, iaOpcoesJogada, iaAntesDeJogar, iaSemJogada, iaLimite7, iaOpcoesRecolher, cartasMostradas,
  opcoesRecolher, opcoesFechada, naoUsarNaFechada, completarFechada, pedidosNoMenu, botoesNaVez, poderesComBotao
};
