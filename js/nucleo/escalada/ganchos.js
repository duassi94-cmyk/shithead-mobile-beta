// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

/* ==========================================================================
   MODO ESCALADA · GANCHOS (pontos de encaixe no motor, nas regras e na IA)
   A ÚNICA porta entre a partida comum e o modo Escalada. O motor (js/nucleo/motor.js),
   as regras (js/nucleo/regras.js) e a IA (js/bots/ia.js) não conhecem poderes, estados
   nem bosses: chamam um gancho pelo nome, e ele faz o que a Escalada manda.
   Dois objetos com os MESMOS nomes:
     ESCALADA  o que cada gancho faz numa partida da Escalada (usa js/nucleo/escalada/*);
     NEUTRO    o padrão da partida comum (devolve exatamente o que o jogo fazia sem Escalada).
   Quem escolhe:
     ganchosDe(S)          pela mesa: S.escalada (a maioria dos ganchos);
     ganchosDaConfig(cfg)  na distribuição, antes de a mesa existir;
     ganchosDoJogador(p)   pelos dados do jogador (T, mods, estados), para perguntas sobre
                           uma pessoa sem a mesa à mão (ex.: a mesa de mentira da IA).
   Para um poder novo usar um gancho que já existe: só o efeito em efeitos.js. Para um ponto
   de encaixe novo: o gancho nos dois objetos (com o comentário de uma linha: quando é
   chamado, o que recebe, o que devolve) e a chamada no motor/regras/IA.
   tests/node/ganchos.mjs confere: os dois objetos têm os mesmos nomes, todo gancho tem
   comentário, todo gancho chamado existe, e não sobrou Mods./.escalada no motor, nas regras
   e na IA. A tabela dos ganchos fica em ARQUITETURA.md.
   M (nos ganchos que mexem no andamento): ajudantes do motor { label, topLabel, advance,
   collectPile, fugasAposRecolher }, para o efeito andar a partida do mesmo jeito que o motor.
   ========================================================================== */
import * as efeitos from './efeitos.js';
import * as estados from './estados.js';
import { nivel, podeUsar, usar, vizinho } from './jogador.js';
import { dezSemPoder } from './bosses.js';
import { textoAposRecolher } from './textos.js';

const nada = () => {};

const ESCALADA = {
  /* ---- Distribuição (Core.deal) ---- */
  // Configuração do lugar ({ T, mods, estados, escudos }) a partir da config da partida; neutro: null
  cfgDoLugar: (escalada, slot) => (escalada.jogadores || {})[slot.id] || {},
  // Separa cartas extras antes de distribuir (Dois na Manga, Coringa Particular): { [id]: cartas }
  reservarExtras: (deck, seats, cfgDe, rules) => efeitos.reservarExtras(deck, seats, cfgDe, rules),
  // Quantas cartas a mão recebe na distribuição (o T do lugar); neutro: 3
  maoInicial: (cfg) => efeitos.maoInicial(cfg),
  // Grava no jogador o T, as melhorias, os estados e os escudos do lugar
  prepararJogador: (player, cfg) => estados.prepararJogador(player, cfg),
  // Mesa pronta: marca a partida (S.escalada, boss) e aplica o que vale desde o início
  aposDistribuir(state, escalada) {
    state.escalada = true;
    if (escalada.boss) state.boss = { ...escalada.boss };
    efeitos.aposDistribuir(state); // Dois na Manga, Coração Quente, fechadas espiadas
  },

  /* ---- Ações (Core.apply) ---- */
  // PASS_TURN vale? (a vez extra do Eco é opcional); neutro: false (não existe passar)
  podePassar: (S, player) => S.ecoPendente === player.id,
  // Recolher pedido com opção especial (Escudo de Monte, Reflexo): resultado da ação, ou null
  recolherEspecial: (S, E, player, action, M) => ((action.queimarMonte || action.reflexo) ? recolherEspecial(S, E, player, action, M) : null),
  // Plano do recolher (Seguro de Monte, Escudo, Herança): { ok, ... } ou null (recolher tudo)
  planoRecolher: (S, player, action, cego) => efeitos.planoRecolher(S, player, action, !!cego),
  // Recolhe seguindo o plano; devolve quantas cartas foram para a mão, ou null (recolher tudo)
  recolher: (S, player, plano, E) => (plano ? efeitos.executarRecolher(S, player, plano, E) : null),
  // Depois de recolher (Marcado, Rasteira, Xeque, Barão do Monte)
  aoRecolher(S, player, count, E) {
    estados.aoRecolher(S, player, E);             // Marcado: quem marcou queima a menor carta
    efeitos.aoRecolherRasteira(S, player, E);     // Rasteira: recolheu logo depois → Desfalcado
    efeitos.aoRecolherXeque(S, player, count, E); // Xeque: quem jogou antes queima a menor carta
    efeitos.aoRecolherBoss(S, player, E);         // Barão do Monte e Bolsa do Barão
  },
  // Texto que se soma à faixa depois de recolher (o que os poderes fizeram); neutro: ''
  textoAposRecolher: (S, player, E) => textoAposRecolher(S, player, E),
  // Quem recolheu joga em seguida? (Revide); neutro: false
  revide: (S, player, E) => efeitos.revideAplica(S, player, E),
  // Recolher pode deixar alguém sem cartas (Escudo, Herança, Marcado queimam)? neutro: false
  recolherPodeEsvaziar: () => true,
  // Fechada virada que não serve: a Escalada resolve (Eco, Rede de Segurança)? true = resolveu
  fechadaInvalida: (S, E, player, chosen, cIdx, M) => fechadaInvalida(S, E, player, chosen, cIdx, M),
  // A jogada escolhida é aceita? (fechada espiada não entra; Gelado: só 1 carta); neutro: true
  validarJogada: (S, player, j) => !(j.handChosen.length !== j.handIds.length || j.openChosen.length !== j.openIds.length)
    && !(j.allChosen.length > 1 && estados.so1Carta(player)),
  // Coroa Gelada pedida na jogada: true = usada (o próximo perde a vez); neutro: false (recusa)
  usarCoroa(S, player) {
    if (!podeUsar(player, 'coroa_gelada')) return false;
    usar(player, 'coroa_gelada');
    S.coroaPendente = player.id;
    return true;
  },

  /* ---- Jogar cartas (playCards) ---- */
  // O 10 desta pessoa perdeu o poder (O Coveiro)? neutro: false
  dezSemPoder: (S, player) => dezSemPoder(S, player),
  // Queimas extras (Nove Ardente, Pá do Coveiro, Trinca Fatal): { queima, deNovo } ou null
  queimaExtra: (S, player, sample, count, E) => efeitos.queimaExtra(S, player, sample, count, E),
  // Eco: cobrir o topo com o mesmo valor dá jogada extra? neutro: false
  ecoAplica: (S, player, sample, topoAntes, E) => efeitos.ecoAplica(S, player, sample, topoAntes, E),
  // Um 7 valeu: limite do 7 (Sete Afiado, Rainha do Gelo) e se o 2 escapa (Cetro de Gelo)
  aoJogarSete(S, player) {
    S.limite7 = efeitos.limiteDo7Mesa(S, player);
    S.seteSem2 = !!nivel(player, 'cetro_de_gelo');
  },
  // O monte foi queimado (player: quem queimou, ou null): estados que acabam com a queima
  aoQueimar: (S, player, E) => estados.aoQueimar(S, player, E),
  // Depois de cada jogada (Ponta de Faca, Gelo Fino, Rasteira)
  aposJogada: (S, player, sample, burned, playAgain, E) => efeitos.aposJogada(S, player, sample, burned, playAgain, E),
  // Alguém escapou (ficou sem cartas): marca a vitória limpa
  aoEscapar(S, p) {
    (S.vitoriaLimpa || (S.vitoriaLimpa = {}))[p.id] = S.players.every(o => o === p || o.open.length + o.closed.length >= (o.mesaInicial || 0));
  },

  /* ---- Passar a vez (advance) ---- */
  // A vez desta pessoa acabou: os estados contam uma vez
  aoFimDaVez: (S, player, E) => estados.tickEstados(player, E),
  // Quem recebe a vez a perde (Coroa Gelada)? true = pula para o seguinte
  perdeAVez(S, E) {
    const atual = S.players[S.turnIdx];
    if (!S.pularVez || atual.id !== S.pularVez) return false;
    S.pularVez = null;
    estados.tickEstados(atual, E);
    E.push({ type: 'efeito', playerId: atual.id, id: 'perdeu_a_vez', nivel: 0 });
    return true;
  },
  // Depois de cada vez: o baralho acabou? (estados que valem até o baralho acabar)
  aoBaralhoAcabar: (S, E) => estados.aoBaralhoAcabar(S, E),
  // Cópia da mesa para a IA simular: leva junto o que a Escalada guarda na mesa
  copiarParaSimulacao(S, sim) {
    sim.escalada = true;
    if (S.limite7 != null) sim.limite7 = S.limite7;
    sim.rasteira = S.rasteira ? { ...S.rasteira } : null;
    sim.xeque = S.xeque ? { ...S.xeque } : null;
    if (S.ecoPendente) sim.ecoPendente = S.ecoPendente;
    if (S.boss) sim.boss = { ...S.boss };
    if (S.seteSem2) sim.seteSem2 = true;
    if (S.pularVez) sim.pularVez = S.pularVez;
  },

  /* ---- Do jogador (ganchosDoJogador) ---- */
  // Tamanho da mão (T, Bolso Fundo, Desfalcado, Sobrecarregado); neutro: 3
  tamanhoMao: (p) => estados.tamanhoMao(p),
  // Só 1 carta por jogada (Gelado)? neutro: false
  so1Carta: (p) => estados.so1Carta(p),
  // Carta proibida para esta pessoa agora (Gelado: sem 2 nem 10)? neutro: false
  cartaBloqueada: (state, card, p) => estados.cartaBloqueadaPorEstado(state, card, p),
  // Campos da Escalada do jogador para a cópia da simulação; neutro: {}
  copiarCampos: (p) => estados.copiarCampos(p),
  // IA: esta carta queima como um 10 nas mãos desta pessoa (Nove Ardente)? neutro: false
  iaQueimaComoDez: (p, card) => card.val === 9 && podeUsar(p, 'nove_ardente'),

  /* ---- IA (js/bots/ia.js) ---- */
  // Qual fechada virar: uma espiada que serve; senão, uma ainda desconhecida. neutro: qualquer uma
  iaEscolherFechada(state, bot, serve) {
    const boa = bot.closed.find(c => c.espiada && serve(c));
    if (boa) return boa;
    const novas = bot.closed.filter(c => !c.espiada);
    const pool = novas.length ? novas : bot.closed;
    return pool[Math.floor(Math.random() * pool.length)];
  },
  // Opções do recolher (Escudo de Monte, Reflexo, Seguro, Escudo, Herança); neutro: {}
  iaOpcoesRecolher: (state, bot, cego, peso) => iaOpcoesRecolher(state, bot, cego, peso),
  // Opções da jogada (Coroa Gelada quando o próximo está perto de escapar); neutro: {}
  iaOpcoesJogada(state, bot, proximo, totalCards) {
    if (!podeUsar(bot, 'coroa_gelada')) return {};
    const next = proximo();
    return next && next !== bot && totalCards(next) <= 3 ? { coroa: true } : {};
  },
  // A jogada cobre o topo com o mesmo valor e dá a vez extra do Eco? (a IA prefere); neutro: false
  iaEco: (bot, topo, sample) => !!(nivel(bot, 'eco') && topo && !topo.isJoker && !sample.isJoker && sample.val === topo.val && sample.val !== 15),
  // Limite do 7 que este bot imporia (Sete Afiado), ou null; neutro: null
  iaLimite7: (bot, card) => (bot && card.val === 7 ? efeitos.limiteDo7(bot) : null)
};

const NEUTRO = {
  cfgDoLugar: () => null,
  reservarExtras: () => ({}),
  maoInicial: () => 3,
  prepararJogador: nada,
  aposDistribuir: nada,
  podePassar: () => false,
  recolherEspecial: () => null,
  planoRecolher: () => null,
  recolher: () => null,
  aoRecolher: nada,
  textoAposRecolher: () => '',
  revide: () => false,
  recolherPodeEsvaziar: () => false,
  fechadaInvalida: () => false,
  validarJogada: () => true,
  usarCoroa: () => false,
  dezSemPoder: () => false,
  queimaExtra: () => null,
  ecoAplica: () => false,
  aoJogarSete: nada,
  aoQueimar: nada,
  aposJogada: nada,
  aoEscapar: nada,
  aoFimDaVez: nada,
  perdeAVez: () => false,
  aoBaralhoAcabar: nada,
  copiarParaSimulacao: nada,
  tamanhoMao: () => 3,
  so1Carta: () => false,
  cartaBloqueada: () => false,
  copiarCampos: () => ({}),
  iaQueimaComoDez: () => false,
  iaEscolherFechada: (state, bot) => bot.closed[Math.floor(Math.random() * bot.closed.length)],
  iaOpcoesRecolher: () => ({}),
  iaOpcoesJogada: () => ({}),
  iaEco: () => false,
  iaLimite7: () => null
};

const ganchosDe = (S) => (S && S.escalada ? ESCALADA : NEUTRO);
const ganchosDaConfig = (escalada) => (escalada ? ESCALADA : NEUTRO);
// Jogador com dados da Escalada (toda pessoa numa partida da Escalada tem T)
const ganchosDoJogador = (p) => (p && (p.T != null || p.mods || p.estados) ? ESCALADA : NEUTRO);

/* ---- Os ganchos maiores, por extenso ---------------------------------------------- */

/* Escudo de Monte (queimarMonte): o monte é queimado. Reflexo: quem recolhe é o jogador
   anterior. 1x por partida cada, no lugar de recolher; em seguida a vez passa. */
function recolherEspecial(S, E, player, action, M) {
  const count = S.discard.length;
  const id = action.queimarMonte ? 'escudo_de_monte' : 'reflexo';
  if (!podeUsar(player, id)) return { ok: false, events: E };
  const prev = S.players[vizinho(S, S.players.indexOf(player), -1)];
  if (id === 'reflexo' && (!prev || prev === player)) return { ok: false, events: E };
  usar(player, id);
  E.push({ type: 'turnLog', entry: {
    player: player.name, persona: player.persona || 'human',
    action: id === 'reflexo' ? 'PICKUP_REFLECTED' : 'PILE_BURNED_RELIC',
    handBefore: player.hand.map(M.label), openBefore: player.open.map(M.label),
    discardTopBefore: M.topLabel(S), discardCountBefore: count
  } });
  E.push({ type: 'efeito', playerId: player.id, id, nivel: 1, alvos: id === 'reflexo' ? [prev.id] : [] });
  let fx;
  if (id === 'escudo_de_monte') {
    S.burnedCount = (S.burnedCount || 0) + count;
    S.discard = [];
    S.discardPlayGroups = [];
    S.constraint7 = false;
    S.freePlayAfterJoker = false;
    S.freePlayAfter2 = false;
    S.rasteira = null;
    estados.aoQueimar(S, null, E);
    S.bannerText = `${player.name} usou o Escudo de Monte: o monte foi queimado!`;
    fx = { kind: 'PLAY', actorId: player.id, cards: [], sfxTag: 'BURN10', burned: true };
    E.push({ type: 'flight', fx }); // som, chamas e brasa no "Fora"
  } else {
    const plano = efeitos.planoRecolher(S, prev, {});
    const got = M.collectPile(S, prev, count, E, plano);
    S.bannerText = `${player.name} usou o Reflexo: ${prev.name} recolheu o monte (${got} cartas)!`;
    E.push({ type: 'pickup', playerId: prev.id, count: got });
    fx = { kind: 'PICKUP', actorId: prev.id, count: got, sfxTag: 'PICKUP' };
    E.push({ type: 'flight', fx });
    if (M.fugasAposRecolher(S, E, prev, fx)) return { ok: true, events: E };
  }
  M.advance(S, E, false, fx);
  return { ok: true, events: E };
}

/* Fechada virada que não serve (o motor já a tirou de player.closed, na posição cIdx):
   - Eco: na vez extra (opcional), a fechada desconhecida vai para a mão e a vez passa,
     sem recolher o monte. A espiada (já conhecida) segue a regra normal.
   - Rede de Segurança: a carta volta (agora conhecida) e a pessoa escolhe outra.
   Devolve true quando resolveu; false = o motor recolhe o monte, como sempre. */
function fechadaInvalida(S, E, player, chosen, cIdx, M) {
  if (S.ecoPendente === player.id && !chosen.espiada) {
    chosen.public = true;
    player.hand.push(chosen);
    S.freePlayAfter2 = false;
    E.push({ type: 'turnLog', entry: { player: player.name, persona: player.persona || 'human', action: 'ECO_BLIND_MISS', cardFlipped: M.label(chosen), discardTopBefore: M.topLabel(S) } });
    E.push({ type: 'efeito', playerId: player.id, id: 'eco_fechada', nivel: nivel(player, 'eco') });
    S.bannerText = `${player.name} virou ${chosen.label}${chosen.isJoker ? '' : chosen.suit}, que não servia: com o Eco, a carta foi para a mão e a vez passou.`;
    M.advance(S, E, false, { kind: 'PASS', actorId: player.id });
    return true;
  }
  if (efeitos.redeSalva(S, player, chosen)) {
    player.closed.splice(cIdx, 0, chosen);
    chosen.espiada = true;
    usar(player, 'rede_de_seguranca');
    E.push({ type: 'turnLog', entry: { player: player.name, persona: player.persona || 'human', action: 'BLIND_RETRY', cardFlipped: M.label(chosen) } });
    E.push({ type: 'efeito', playerId: player.id, id: 'rede_de_seguranca', nivel: nivel(player, 'rede_de_seguranca'), card: chosen });
    S.bannerText = `${player.name} virou ${chosen.label}${chosen.suit}, que não servia: a Rede de Segurança devolveu a carta!`;
    M.advance(S, E, true, { kind: 'RETRY', actorId: player.id });
    return true;
  }
  return false;
}

/* IA, ao recolher: Escudo de Monte ou Reflexo com 5 cartas ou mais (só no recolher de
   propósito); Seguro de Monte com 4 ou mais; Escudo quando queima 2 cartas ou mais (todas
   as dos 2 menores valores entre as que vai levar); Herança: queima até 3 das piores.
   cego = carta fechada (a virada ainda vai para o monte: escolhe entre as de agora).
   peso(carta, regras, bot): o peso estratégico da IA (as piores têm peso menor). */
function iaOpcoesRecolher(state, bot, cego, peso) {
  const o = {};
  const n = state.discard.length + (cego ? 1 : 0);
  if (!cego && n >= 5) {
    if (podeUsar(bot, 'escudo_de_monte')) return { queimarMonte: true };
    if (podeUsar(bot, 'reflexo')) return { reflexo: true };
  }
  if (podeUsar(bot, 'seguro_de_monte') && n >= 4) o.seguro = true;
  const k = o.seguro ? Math.ceil(n / 2) : n;
  const visiveisTodas = state.discard.slice(Math.max(0, state.discard.length - (cego ? k - 1 : k)));
  let usadas = new Set();
  if ((bot.escudos || 0) > 0 && (cego || efeitos.cartasDoEscudo(visiveisTodas).length >= 2)) {
    o.escudo = true;
    usadas = new Set(efeitos.cartasDoEscudo(visiveisTodas).map(c => c.id));
  }
  if (nivel(bot, 'heranca') && k >= 4) {
    const visiveis = state.discard.slice(Math.max(0, state.discard.length - (cego ? k - 1 : k))).filter(c => !usadas.has(c.id));
    const piores = visiveis.sort((a, b) => peso(a, state.rules, bot) - peso(b, state.rules, bot)).slice(0, 3);
    if (piores.length) o.herancaIds = piores.map(c => c.id);
  }
  return o;
}

const NOMES = Object.keys(ESCALADA);
export { ganchosDe, ganchosDaConfig, ganchosDoJogador, ESCALADA, NEUTRO, NOMES };
