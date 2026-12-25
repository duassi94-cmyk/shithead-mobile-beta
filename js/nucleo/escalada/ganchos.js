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
import { textoAposRecolher } from './textos.js';

const nada = () => {};

const ESCALADA = {
  /* ---- Distribuição (Core.deal) ---- */
  // Configuração do lugar ({ T, mods, estados, escudos }) a partir da config da partida; neutro: null
  cfgDoLugar: (escalada, slot) => (escalada.jogadores || {})[slot.id] || {},
  // Separa cartas extras antes de distribuir (Dois na Manga, Coringa Particular): { [id]: cartas }
  reservarExtras: efeitos.reservarExtras,
  // Quantas cartas a mão recebe na distribuição (o T do lugar); neutro: 3
  maoInicial: efeitos.maoInicial,
  // Grava no jogador o T, as melhorias, os estados e os escudos do lugar
  prepararJogador: estados.prepararJogador,
  // Mesa pronta: marca a partida (S.escalada, boss) e aplica o que vale desde o início
  aposDistribuir(state, escalada) {
    state.escalada = true;
    if (escalada.boss) state.boss = { ...escalada.boss };
    if (escalada.elite) state.elite = { ...escalada.elite }; // a elite da partida (B2): quem é e contra quem
    if (escalada.intencao) state.intencaoBoss = true; // o modo tem a intenção dos bosses (B3)
    if (escalada.vulneravel) state.vulneravel = true; // o modo mostra o Vulnerável (2 estados ou mais)
    efeitos.aposDistribuir(state); // Dois na Manga, Coração Quente, fechadas espiadas
  },

  // A partida vai começar, com os lugares já na ordem do jogo (o Interrogatório marca os vizinhos); neutro: nada
  aoComecar: efeitos.aoComecar,

  /* ---- Ações (Core.apply) ---- */
  // Ação própria de um poder (SWAP_CLOSED, THIEF_SWAP, ATALHO_COMPRAR): { ok, events }, ou null (o motor segue); neutro: null
  acaoDoPoder: efeitos.acaoDoPoder,
  // Abertas da mesa jogadas ainda com baralho valem? (Atalho, com a mão vazia); neutro: false
  mesaCedo: efeitos.mesaCedo,
  // Pular a compra automática agora (Atalho: a pessoa escolhe jogar a mesa ou comprar)? neutro: false
  adiarCompra: efeitos.adiarCompra,
  // PASS_TURN vale fora de uma vez extra? (toda vez extra já deixa passar: S.vezExtra, no motor); neutro: false
  podePassar: (S, player) => S.ecoPendente === player.id,
  // A pessoa passou a vez extra: quem a deu não gasta o uso (Revide); neutro: nada
  aoPassar: efeitos.aoPassar,
  // Recolher pedido com opção especial (Escudo de Monte, Reflexo): resultado da ação, ou null
  recolherEspecial: efeitos.recolherNoLugar,
  // Plano do recolher (Seguro de Monte, Escudo, Herança): { ok, ... } ou null (recolher tudo)
  planoRecolher: (S, player, action, cego) => efeitos.planoRecolher(S, player, action, !!cego),
  // Recolhe seguindo o plano (antes, guarda quem jogou o topo e se quem recolhe está Vulnerável);
  // devolve quantas cartas foram para a mão, ou null (recolher tudo)
  recolher(S, player, plano, E) {
    efeitos.antesDeRecolher(S, player, plano);
    return plano ? efeitos.executarRecolher(S, player, plano, E) : null;
  },
  // Depois de recolher (Marcado, Rasteira, Xeque, Barão do Monte)
  aoRecolher(S, player, count, E) {
    estados.aoRecolher(S, player, E);        // Marcado: quem marcou queima a menor carta
    efeitos.aoRecolher(S, player, count, E); // poderes e bosses (Rasteira, Xeque, Barão do Monte...)
  },
  // Texto que se soma à faixa depois de recolher (o que os poderes fizeram); neutro: ''
  textoAposRecolher,
  // Quem recolheu joga em seguida? (Revide); neutro: false
  revide: efeitos.revideAplica,
  // Recolher pode deixar alguém sem cartas (Escudo, Herança, Marcado queimam)? neutro: false
  recolherPodeEsvaziar: () => true,
  // Fechada virada que não serve: a Escalada resolve (Eco, Rede de Segurança)? true = resolveu
  fechadaInvalida: efeitos.fechadaInvalida,
  // A jogada escolhida é aceita? (fechada espiada não entra; Gelado: só 1 carta); neutro: true
  validarJogada: (S, player, j) => !(j.handChosen.length !== j.handIds.length || j.openChosen.length !== j.openIds.length)
    && !(j.allChosen.length > 1 && estados.so1Carta(player)),
  // Coroa Gelada pedida na jogada: true = usada (o próximo perde a vez); neutro: false (recusa)
  usarCoroa: efeitos.usarCoroa,

  /* ---- Jogar cartas (playCards) ---- */
  // O 10 desta pessoa perdeu o poder (O Coveiro)? neutro: false
  dezSemPoder: efeitos.dezSemPoder,
  // Queimas extras (Nove Ardente, Pá do Coveiro, Trinca Fatal): { queima, deNovo } ou null
  queimaExtra: efeitos.queimaExtra,
  // Vez extra opcional (Eco: cobrir o topo com o mesmo valor; Fortuna): o nome do poder ou false; neutro: false
  ecoAplica: efeitos.ecoAplica,
  // Um 7 valeu: limite do 7 (Sete Afiado, Rainha do Gelo) e se o 2 escapa (Cetro de Gelo)
  aoJogarSete(S, player) {
    S.limite7 = efeitos.limiteDo7Mesa(S, player);
    S.seteSem2 = efeitos.seteSemFuga(S, player);
  },
  // O monte foi queimado (player: quem queimou, ou null): estados que acabam com a queima
  aoQueimar: estados.aoQueimar,
  // Depois de cada jogada (Ponta de Faca, Gelo Fino, Rasteira)
  aposJogada: efeitos.aposJogada,
  // Alguém escapou (ficou sem cartas): marca a vitória limpa
  aoEscapar(S, p) {
    (S.vitoriaLimpa || (S.vitoriaLimpa = {}))[p.id] = S.players.every(o => o === p || o.open.length + o.closed.length >= (o.mesaInicial || 0));
  },

  /* ---- Passar a vez (advance) ---- */
  // A vez desta pessoa acabou: os estados contam uma vez, e a intenção das elites também
  aoFimDaVez(S, player, E) {
    estados.tickEstados(player, E);
    efeitos.aoFimDaVez(S, player, E);
  },
  // Quem recebe a vez a perde (Coroa Gelada, Pagar em Dobro)? true = pula para o seguinte
  perdeAVez(S, E) {
    const atual = S.players[S.turnIdx];
    if (S.pularVez && atual.id === S.pularVez) S.pularVez = null;
    else if (!efeitos.perdeAVez(S, atual)) return false;
    estados.tickEstados(atual, E);
    efeitos.aoFimDaVez(S, atual, E);
    E.push({ type: 'efeito', playerId: atual.id, id: 'perdeu_a_vez', nivel: 0 });
    return true;
  },
  // Depois de cada vez: o baralho acabou? (estados que valem até o baralho acabar)
  aoBaralhoAcabar: estados.aoBaralhoAcabar,
  // Cópia da mesa para a IA simular: leva junto o que a Escalada guarda na mesa
  copiarParaSimulacao(S, sim) {
    sim.escalada = true;
    if (S.limite7 != null) sim.limite7 = S.limite7;
    sim.rasteira = S.rasteira ? { ...S.rasteira } : null;
    sim.xeque = S.xeque ? { ...S.xeque } : null;
    if (S.ecoPendente) sim.ecoPendente = S.ecoPendente;
    if (S.boss) sim.boss = { ...S.boss };
    if (S.seteSem2) sim.seteSem2 = true;
    if (S.semBaralho) sim.semBaralho = true;
    if (S.pularVez) sim.pularVez = S.pularVez;
    if (S.fortuna) sim.fortuna = { ...S.fortuna };
    if (S.vulneravel) sim.vulneravel = true;
    if (S.elite) sim.elite = { ...S.elite };
    if (S.intencaoBoss) sim.intencaoBoss = true;
    if (S.espelhinho) sim.espelhinho = { ...S.espelhinho };
    if (S.revidePendente) sim.revidePendente = S.revidePendente;
    if (S.intencoes) sim.intencoes = JSON.parse(JSON.stringify(S.intencoes));
  },

  /* ---- Do jogador (ganchosDoJogador) ---- */
  // Tamanho da mão (T, Bolso Fundo, Desfalcado, Sobrecarregado); neutro: 3
  tamanhoMao: estados.tamanhoMao,
  // Só 1 carta por jogada (Gelado)? neutro: false
  so1Carta: estados.so1Carta,
  // Carta proibida para esta pessoa agora (Gelado: sem 2 nem 10; Fortuna: outro valor)? true, o texto do motivo ou false; neutro: false
  cartaBloqueada: (state, card, player) => estados.cartaBloqueadaPorEstado(state, card, player) || efeitos.cartaBloqueada(state, card, player),
  // Campos da Escalada do jogador para a cópia da simulação; neutro: {}
  copiarCampos: estados.copiarCampos,
  // Esta carta queima como um 10 nas mãos desta pessoa (Nove Ardente)? IA e ícone da carta; neutro: false
  queimaComoDez: efeitos.queimaComoDez,

  /* ---- IA (js/bots/ia.js) ---- */
  // Depois da troca inicial do bot: os poderes da preparação (Troca Ousada)
  iaPreparacao: efeitos.iaPreparacao,
  // Ação de um poder antes de jogar (Mão do Ladrão), ou null; neutro: null
  iaAntesDeJogar: efeitos.iaAntesDeJogar,
  // Sem jogada: ação de um poder no lugar de recolher (Atalho: comprar), ou null; neutro: null
  iaSemJogada: efeitos.iaSemJogada,
  // Qual fechada virar: uma espiada que serve; senão, uma ainda desconhecida. neutro: qualquer uma
  iaEscolherFechada(state, bot, serve) {
    const boa = bot.closed.find(c => c.espiada && serve(c));
    if (boa) return boa;
    const novas = bot.closed.filter(c => !c.espiada);
    const pool = novas.length ? novas : bot.closed;
    return pool[Math.floor(Math.random() * pool.length)];
  },
  // Opções do recolher (Escudo de Monte, Reflexo, Seguro, Escudo, Herança); neutro: {}
  iaOpcoesRecolher: efeitos.iaOpcoesRecolher,
  // Opções da jogada (Coroa Gelada quando o próximo, next, está perto de escapar); neutro: {}
  iaOpcoesJogada: efeitos.iaOpcoesJogada,
  // A jogada cobre o topo com o mesmo valor e dá a vez extra do Eco? (a IA prefere); neutro: false
  iaEco: efeitos.iaEco,
  // Quantas cartas da mão de alvo o bot enxerga por um poder (Interrogatório; as primeiras da mão); neutro: 0
  iaCartasVistas: efeitos.cartasMostradas,
  // Limite do 7 que este bot imporia (Sete Afiado), ou null; neutro: null
  iaLimite7: efeitos.iaLimite7
};

const NEUTRO = {
  cfgDoLugar: () => null,
  reservarExtras: () => ({}),
  maoInicial: () => 3,
  prepararJogador: nada,
  aposDistribuir: nada,
  aoComecar: nada,
  acaoDoPoder: () => null,
  mesaCedo: () => false,
  adiarCompra: () => false,
  podePassar: () => false,
  aoPassar: nada,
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
  queimaComoDez: () => false,
  iaPreparacao: nada,
  iaAntesDeJogar: () => null,
  iaSemJogada: () => null,
  iaEscolherFechada: (state, bot) => bot.closed[Math.floor(Math.random() * bot.closed.length)],
  iaOpcoesRecolher: () => ({}),
  iaOpcoesJogada: () => ({}),
  iaEco: () => false,
  iaCartasVistas: () => 0,
  iaLimite7: () => null
};

const ganchosDe = (S) => (S && S.escalada ? ESCALADA : NEUTRO);
const ganchosDaConfig = (escalada) => (escalada ? ESCALADA : NEUTRO);
// Jogador com dados da Escalada (toda pessoa numa partida da Escalada tem T)
const ganchosDoJogador = (p) => (p && (p.T != null || p.mods || p.estados) ? ESCALADA : NEUTRO);

const NOMES = Object.keys(ESCALADA);
export { ganchosDe, ganchosDaConfig, ganchosDoJogador, ESCALADA, NEUTRO, NOMES };
