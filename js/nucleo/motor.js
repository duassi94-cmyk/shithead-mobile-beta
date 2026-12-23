// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

import { AppConfig } from '../config.js';
import { Rng } from './sorteio.js';
import { RulesEngine } from './regras.js';
import { ganchosDe, ganchosDaConfig, ganchosDoJogador } from './escalada/ganchos.js';

/* ==========================================================================
   MOTOR DE REGRAS PURO (Core)
   Toda a regra da partida mora aqui: distribuir, trocar cartas, decidir quem
   começa, jogar, recolher, virar carta fechada, girar mãos com o Coringa,
   queimar o monte, inverter o sentido, comprar, escapar e terminar.

   Nada aqui toca em tela, som, rede, relógio ou log. Cada ação altera o estado
   da mesa e devolve uma lista de EVENTOS na ordem em que aconteceram; a camada
   do jogo (js/jogo/40-partida.js) decide o que fazer com eles (animar, tocar som, gravar no
   log, enviar aos convidados, agendar o bot).

   Eventos:
     turnLog {entry}            linha do log legível (formato 1)
     swapped {playerId, ok}     troca de carta na preparação
     ready {playerId}           jogador confirmou a preparação
     changed                    mesa mudou sem jogada (redesenhar/enviar)
     speedTie {role, candidates} empate na menor carta: duelo de velocidade
     seated {order}             ordem definida, a partida começou
     pickup {playerId, count}   alguém recolheu o monte
     blindFail {playerId, card} carta fechada virada não servia
     flight {fx, fromRect}      animação (jogou, comprou, recolheu)
     botReact {playerId, kind, count}
     gameOver {loserId, fx}     fim da partida
     turnAdvanced {fx}          a vez passou (ou o mesmo jogador joga de novo)
     estado {playerId, estado, acao}  modo Escalada: estado aplicado, acabou ou disparou
                                (acao 'queimou': quem marcou queimou a menor carta; alvoId, card)
   ========================================================================== */
const Core = (() => {

  // Tutorial: baralho combinado para as cartas especiais aparecerem logo
  function rigTutorialDeck(deck) {
    const take = (pred) => {
      const i = deck.findIndex(pred);
      return i === -1 ? null : deck.splice(i, 1)[0];
    };
    const pick = (val) => take(c => !c.isJoker && c.val === val);
    // Jogador humano (assento 1): fechadas, abertas, mão
    const humanClosed = [pick(9), pick(5), pick(13)];
    const humanOpen = [pick(10), pick(14), pick(12)];
    const humanHand = [pick(3), pick(7), pick(15)];
    const human = [...humanClosed, ...humanOpen, ...humanHand];
    // Bots com cartas medianas (sem 3 para o humano começar)
    const botCards = [];
    for (let b = 0; b < 2; b++) {
      botCards.push([pick(4), pick(6), pick(8), pick(11), pick(9), pick(13), pick(5), pick(8), pick(6)]);
    }
    const joker = take(c => c.isJoker);
    const rest = deck.splice(0);
    // Coringa e um 10 perto do topo do monte de compra
    const top = [pick.call(null, 4), joker, rest.find(c => c.val === 10) ? rest.splice(rest.findIndex(c => c.val === 10), 1)[0] : null]
      .filter(Boolean);
    const ordered = [...human, ...botCards[0], ...botCards[1], ...top, ...rest].filter(Boolean);
    deck.push(...ordered);
    return deck;
  }

  /* ---- Distribuição ------------------------------------------------------
     Mesma semente + mesmas regras + mesmos lugares = mesma partida.
     A troca inicial dos bots (estratégia) fica fora: é decisão da IA.
     escalada (opcional, modo Escalada): { jogadores: { [id do lugar]: { T, mods, estados, escudos } },
       boss: { id: 'coveiro' | 'rainha' | 'barao' | 'espelho', bossId, alvo } } (boss: só na partida de boss).
     Sem ela, a mesa nasce exatamente como antes (nenhum campo novo). */
  function deal({ rules, slots, seed, mode, escalada = null }) {
    const rng = Rng.create(seed);
    let deck = RulesEngine.buildDeck(rules, rng);
    const seats = slots.map(s => ({ ...s }));
    const lobby = seats.map(s => ({ id: s.id, name: s.name, type: s.type, persona: s.persona }));
    if (mode === 'tutorial') {
      deck = rigTutorialDeck(deck); // o tutorial conta com você no 1º lugar
    } else {
      // Toda partida nova sorteia os lugares na mesa (com o gerador da partida)
      for (let i = seats.length - 1; i > 0; i--) {
        const k = rng.int(i + 1);
        [seats[i], seats[k]] = [seats[k], seats[i]];
      }
    }
    const H = ganchosDaConfig(escalada); // modo Escalada (js/nucleo/escalada/ganchos.js) ou neutro
    const cfgDe = (slot) => H.cfgDoLugar(escalada, slot);
    const reservas = H.reservarExtras(deck, seats, cfgDe, rules); // cartas extras de alguns poderes
    const players = seats.map((slot, idx) => {
      const cfg = cfgDe(slot);
      const closed = deck.splice(0, 3);
      const open = deck.splice(0, 3);
      const hand = deck.splice(0, H.maoInicial(cfg));
      const player = {
        id: slot.id,
        seatNumber: idx + 1,
        name: slot.name,
        type: slot.type,
        persona: slot.persona,
        avatar: slot.avatar || null,
        closed,
        open,
        hand,
        readySwap: slot.type === 'bot',
        escaped: false
      };
      H.prepararJogador(player, cfg);
      if (reservas[slot.id]) player.hand.push(...reservas[slot.id]);
      return player;
    });
    const state = {
      rules,
      deck,
      discard: [],
      discardPlayGroups: [], // grupos das jogadas feitas no monte atual
      burnedCount: 0,        // cartas eliminadas (queimadas)
      players,
      phase: 'SWAP',
      turnIdx: 0,
      direction: 1,
      constraint7: false,
      freePlayAfterJoker: false,
      freePlayAfter2: false,
      bannerText: mode === 'sim'
        ? 'Simulação: os bots estão se preparando...'
        : 'Preparação: toque numa carta da mão e depois numa aberta da mesa para trocar',
      tieContext: null,
      loserName: null,
      mode,
      escapeOrder: [],
      sessionLosses: {}
    };
    H.aposDistribuir(state, escalada);
    return { state, seed: rng.seed, lobby };
  }

  /* ---- Quem começa ---------------------------------------------------------
     Começa quem tem a menor carta na mão; o 2º é quem tem a próxima menor e
     senta logo depois (a mesa é reorganizada). Empate = duelo de velocidade. */
  function startIfReady(S, E = []) {
    if (S.phase !== 'SWAP' || !S.players.every(p => p.readySwap)) return E;
    const lowestPerPlayer = S.players.map((p, idx) => ({ idx, minVal: Math.min(...p.hand.map(c => c.val)) }));
    const globalMin = Math.min(...lowestPerPlayer.map(x => x.minVal));
    const tiedFirst = lowestPerPlayer.filter(x => x.minVal === globalMin).map(x => x.idx);
    if (tiedFirst.length > 1) speedTie(S, E, 'FIRST', tiedFirst, globalMin, null);
    else resolveSecond(S, E, tiedFirst[0]);
    return E;
  }

  function resolveSecond(S, E, firstIdx) {
    const others = S.players
      .map((p, idx) => ({ idx, minVal: Math.min(...p.hand.map(c => c.val)) }))
      .filter(x => x.idx !== firstIdx);
    const secondMin = Math.min(...others.map(x => x.minVal));
    const tiedSecond = others.filter(x => x.minVal === secondMin).map(x => x.idx);
    if (tiedSecond.length > 1) speedTie(S, E, 'SECOND', tiedSecond, secondMin, firstIdx);
    else finalizeStart(S, E, firstIdx, tiedSecond[0]);
  }

  // Reorganiza a mesa: quem começa e o 2º sentam lado a lado; os demais mantêm a
  // ordem em que estavam depois do 1º.
  function finalizeStart(S, E, firstIdx, secondIdx) {
    const n = S.players.length;
    const first = S.players[firstIdx];
    const second = S.players[secondIdx];
    const rest = [];
    for (let k = 1; k < n; k++) {
      const p = S.players[(firstIdx + k) % n];
      if (p !== second) rest.push(p);
    }
    S.players = [first, second, ...rest];
    S.players.forEach((p, i) => { p.seatNumber = i + 1; });
    S.direction = 1;
    S.turnIdx = 0;
    S.phase = 'PLAY';
    S.tieContext = null;
    // 1º lance obrigatório com a menor carta (a que deu a saída)
    const openCard = first.hand.reduce((a, c) => (c.val < a.val ? c : a), first.hand[0]);
    S.openingVal = openCard ? openCard.val : null;
    S.openingLabel = openCard ? (openCard.isJoker ? 'Coringa' : openCard.label) : null;
    S.bannerText = `${first.name} abre com ${S.openingLabel}; ${second.name} joga em seguida!`;
    ganchosDe(S).aoComecar(S);
    E.push({ type: 'seated', order: S.players.map(p => p.id) });
  }

  function speedTie(S, E, role, candidates, cardVal, fixedFirstIdx) {
    S.phase = 'SPEED_TIE';
    const rankObj = AppConfig.RANKS.find(r => r.val === cardVal);
    const label = rankObj ? rankObj.label : 'Coringa';
    S.tieContext = { role, candidates, cardVal, label, fixedFirstIdx };
    E.push({ type: 'speedTie', role, candidates: candidates.slice() });
  }

  // Vencedor do duelo de velocidade (quem tocou primeiro — decidido fora do motor)
  function speedWin(S, winnerIdx, E = []) {
    if (S.phase !== 'SPEED_TIE' || !S.tieContext || !S.tieContext.candidates.includes(winnerIdx)) return { ok: false, events: E };
    if (S.tieContext.role === 'FIRST') resolveSecond(S, E, winnerIdx);
    else finalizeStart(S, E, S.tieContext.fixedFirstIdx, winnerIdx);
    return { ok: true, events: E };
  }

  const label = (c) => c.label + c.suit;
  const topLabel = (S) => (S.discard.length > 0 ? label(S.discard[S.discard.length - 1]) : 'Vazio');
  // Ajudantes do motor que os ganchos da Escalada usam para andar a partida (js/nucleo/escalada/ganchos.js)
  const M = { label, topLabel, advance, collectPile, fugasAposRecolher };

  /* ---- Ações do jogador ------------------------------------------------------
     action: SWAP_CARDS {handId, openId} · READY_SWAP · READY_AUTO (bot assumiu)
             · UNREADY_RETURN (a pessoa voltou ainda na preparação: pode trocar de novo)
             PICKUP_PILE · PLAY_BLIND {cardId} · PLAY_CARDS {handIds, openIds}
             PASS_TURN (em toda vez extra: depois do 2, da queima que dá outra jogada, do Eco, do Revide…;
                        regra "sempre há escolha", 2026-12-06: jogar de novo nunca é obrigatório)
     Devolve { ok, events }. Ação inválida para o momento: ok=false, mesa intacta. */
  function apply(S, playerId, action) {
    const E = [];
    const pIdx = S.players.findIndex(p => p.id === playerId);
    if (pIdx === -1 || !action) return { ok: false, events: E };
    const player = S.players[pIdx];
    const t = action.type;
    const H = ganchosDe(S); // modo Escalada (js/nucleo/escalada/ganchos.js) ou neutro

    // Ação própria de um poder (Troca Ousada, Mão do Ladrão, Atalho): o gancho resolve inteira
    const propria = H.acaoDoPoder(S, player, action, E, M);
    if (propria) return propria;

    if (t === 'SWAP_CARDS' && S.phase === 'SWAP') {
      const hIdx = player.hand.findIndex(c => c.id === action.handId);
      const oIdx = player.open.findIndex(c => c.id === action.openId);
      const ok = hIdx !== -1 && oIdx !== -1;
      if (ok) {
        const temp = player.hand[hIdx];
        player.hand[hIdx] = player.open[oIdx];
        player.open[oIdx] = temp;
      }
      E.push({ type: 'swapped', playerId, ok });
      return { ok, events: E };
    }

    if (t === 'READY_SWAP' && S.phase === 'SWAP') {
      player.readySwap = true;
      E.push({ type: 'ready', playerId });
      if (S.players.every(p => p.readySwap)) startIfReady(S, E);
      else E.push({ type: 'changed' });
      return { ok: true, events: E };
    }

    if (t === 'READY_AUTO') {
      // Um bot assumiu o lugar (queda ou remoção): conta como pronto na preparação.
      // Quem chama decide quando conferir o início (startIfReady), depois de ajustar a mesa.
      player.readySwap = true;
      return { ok: true, events: E };
    }

    if (t === 'UNREADY_RETURN') {
      if (S.phase !== 'SWAP' || !player.readySwap) return { ok: false, events: E };
      player.readySwap = false;
      E.push({ type: 'changed' });
      return { ok: true, events: E };
    }

    if (S.phase !== 'PLAY' || pIdx !== S.turnIdx) return { ok: false, events: E };

    // Passar a vez: em toda vez extra (S.vezExtra: o 2, a queima com "joga de novo", o Eco, o
    // Revide) ou quando um gancho deixa. Encerra a vez sem recolher; o monte fica como está para o
    // próximo (a jogada livre não passa adiante). Regra "sempre há escolha" (2026-12-06).
    if (t === 'PASS_TURN') {
      if (S.vezExtra !== player.id && !H.podePassar(S, player)) return { ok: false, events: E };
      H.aoPassar(S, player); // quem dava a vez extra não gasta o uso (Revide)
      E.push({ type: 'turnLog', entry: { player: player.name, persona: player.persona || 'human', action: 'PASS_TURN', discardTopBefore: topLabel(S), discardCountBefore: S.discard.length } });
      S.freePlayAfter2 = false;
      S.bannerText = `${player.name} passou a vez.`;
      advance(S, E, false, { kind: 'PASS', actorId: player.id });
      return { ok: true, events: E };
    }

    if (t === 'PICKUP_PILE') {
      const check = RulesEngine.canPlayerPickupPile(S, player);
      if (!check.allowed) return { ok: false, events: E };
      if (mesaTravada(S, player)) return queimarMonteTravado(S, E, player);
      const especial = H.recolherEspecial(S, E, player, action, M); // no lugar de recolher (Escudo de Monte, Reflexo)
      if (especial) return especial;
      // Plano do recolher (Seguro de Monte, Escudo, Herança); opção inválida recusa a ação
      const plano = H.planoRecolher(S, player, action, false);
      if (plano && !plano.ok) return { ok: false, events: E };
      const count = S.discard.length;
      E.push({ type: 'turnLog', entry: {
        player: player.name,
        persona: player.persona || 'human',
        action: check.forcedByNoMove ? 'PICKUP_NO_MOVE_WITH_JOKER' : 'PICKUP_PILE',
        handBefore: player.hand.map(label),
        openBefore: player.open.map(label),
        discardTopBefore: topLabel(S),
        discardCountBefore: count
      } });
      const got = collectPile(S, player, count, E, plano);
      S.bannerText = `${player.name} recolheu o monte (${got} cartas)!`;
      S.bannerText += H.textoAposRecolher(S, player, E);
      E.push({ type: 'pickup', playerId, count: got });
      const fx = { kind: 'PICKUP', actorId: player.id, count: got, sfxTag: 'PICKUP' };
      E.push({ type: 'flight', fx });
      E.push({ type: 'botReact', playerId, kind: 'PICKUP', count: got });
      if (fugasAposRecolher(S, E, player, fx)) return { ok: true, events: E };
      const revide = H.revide(S, player, E); // quem recolheu joga em seguida (Revide)
      if (revide) S.bannerText += ` ${player.name} revida e joga em seguida!`;
      advance(S, E, revide, fx);
      if (revide && S.phase === 'PLAY' && S.players[S.turnIdx] === player) S.vezExtra = player.id; // pode passar
      return { ok: true, events: E };
    }

    if (t === 'PLAY_BLIND') {
      if (player.hand.length > 0 || player.open.length > 0) return { ok: false, events: E };
      const cIdx = player.closed.findIndex(c => c.id === action.cardId);
      if (cIdx === -1) return { ok: false, events: E };
      const chosen = player.closed.splice(cIdx, 1)[0];
      if (RulesEngine.isCardPlayable(S, chosen)) {
        playCards(S, E, player, [chosen], 'BLIND_SUCCESS', [], []);
      } else if (H.fechadaInvalida(S, E, player, chosen, cIdx, M, action)) {
        // resolvida por um gancho (Eco: vai para a mão; Rede de Segurança: volta para a mesa)
      } else {
        const topBefore = topLabel(S);
        S.discard.push(chosen);
        const count = S.discard.length;
        const plano = H.planoRecolher(S, player, action, true);
        E.push({ type: 'turnLog', entry: {
          player: player.name,
          persona: player.persona || 'human',
          action: 'BLIND_FAIL_PICKUP',
          cardFlipped: label(chosen),
          discardTopBefore: topBefore,
          discardCountCollected: count
        } });
        const got = collectPile(S, player, count, E, plano);
        S.bannerText = `${player.name} revelou ${chosen.label}${chosen.suit} inválido e ` + (got === count ? 'recolheu tudo!' : `recolheu ${got} ${got === 1 ? 'carta' : 'cartas'}.`);
        S.bannerText += H.textoAposRecolher(S, player, E);
        E.push({ type: 'blindFail', playerId, card: chosen });
        E.push({ type: 'pickup', playerId, count: got });
        const fx = { kind: 'PICKUP', actorId: player.id, count: got, sfxTag: 'PICKUP' };
        E.push({ type: 'flight', fx });
        E.push({ type: 'botReact', playerId, kind: 'PICKUP', count: got });
        if (fugasAposRecolher(S, E, player, fx)) return { ok: true, events: E };
        const revide = H.revide(S, player, E); // quem recolheu joga em seguida (Revide)
        if (revide) S.bannerText += ` ${player.name} revida e joga em seguida!`;
        advance(S, E, revide, fx);
        if (revide && S.phase === 'PLAY' && S.players[S.turnIdx] === player) S.vezExtra = player.id; // pode passar
      }
      return { ok: true, events: E };
    }

    if (t === 'PLAY_CARDS') {
      const handIds = Array.isArray(action.handIds) ? action.handIds : [];
      const openIds = Array.isArray(action.openIds) ? action.openIds : [];
      const handChosen = player.hand.filter(c => handIds.includes(c.id));
      const openChosen = player.open.filter(c => openIds.includes(c.id));
      const allChosen = [...handChosen, ...openChosen];
      if (allChosen.length === 0) return { ok: false, events: E };
      // Ganchos: carta que não está na mão nem nas abertas (fechada espiada) não entra; Gelado: 1 carta
      if (!H.validarJogada(S, player, { handIds, openIds, handChosen, openChosen, allChosen })) return { ok: false, events: E };
      const firstVal = allChosen[0].val;
      if (!allChosen.every(c => c.val === firstVal)) return { ok: false, events: E };
      if (!RulesEngine.isCardPlayable(S, allChosen[0])) return { ok: false, events: E };
      if (handChosen.length > 0 && openChosen.length > 0) {
        if (S.deck.length > 0 || handChosen.length !== player.hand.length) return { ok: false, events: E };
      }
      if (handChosen.length === 0 && player.hand.length > 0) return { ok: false, events: E };
      if (openChosen.length > 0 && S.deck.length > 0 && !H.mesaCedo(S, player)) return { ok: false, events: E }; // mesa só depois do baralho acabar (Atalho: antes)
      if (action.coroa && !H.usarCoroa(S, player)) return { ok: false, events: E }; // Coroa Gelada: o próximo perde a vez
      const handBefore = player.hand.map(label);
      const openBefore = player.open.map(label);
      player.hand = player.hand.filter(c => !handIds.includes(c.id));
      player.open = player.open.filter(c => !openIds.includes(c.id));
      playCards(S, E, player, allChosen, 'PLAY_CARDS', handBefore, openBefore, Array.isArray(action.guardar) ? action.guardar : null);
      return { ok: true, events: E };
    }

    return { ok: false, events: E };
  }

  // Recolher o monte inteiro para a mão (todos viram as cartas recolhidas).
  // plano (modo Escalada): Seguro de Monte e Escudo podem deixar ou queimar parte.
  // Devolve quantas cartas foram para a mão.
  // Quem está sem nenhuma carta (mão, mesa e baralho vazios) escapa, na ordem de saída
  function marcarFugas(S) {
    S.players.forEach(p => {
      if (!p.escaped && p.hand.length === 0 && p.open.length === 0 && p.closed.length === 0 && S.deck.length === 0) {
        p.escaped = true;
        (S.escapeOrder || (S.escapeOrder = [])).push(p.id); // ordem de saída (1º, 2º, ...)
        ganchosDe(S).aoEscapar(S, p); // vitória limpa (Escalada)
      }
    });
  }

  /* Ao recolher, alguém pode ficar sem cartas (ganchos: o Escudo e a Herança queimam o
     que foi levado; o Marcado faz quem marcou queimar a menor carta). Essa pessoa escapa,
     e se sobrar 1 jogador a partida acaba. Devolve true quando acabou. */
  function fugasAposRecolher(S, E, player, fx) {
    if (!ganchosDe(S).recolherPodeEsvaziar() || S.deck.length > 0) return false;
    marcarFugas(S);
    const ativos = S.players.filter(p => !p.escaped);
    if (ativos.length > 1) return false;
    const loser = ativos[0] || player;
    S.phase = 'GAMEOVER';
    S.loserName = loser.name;
    S.loserId = loser.id;
    E.push({ type: 'gameOver', loserId: loser.id, fx: { ...fx, sfxTag: 'GAMEOVER' } });
    return true;
  }

  /* Ciclo sem fim: com o baralho vazio e nada mudando na mesa (abertas, fechadas, queimadas e
     quem escapou), os MESMOS montes são recolhidos de novo e de novo. Acontece quando ninguém tem
     carta que vença o topo: as cartas rodam para sempre (recolher o monte de 1 carta e ser obrigado
     a jogá-la de volta, porque a mão vem antes da mesa; às vezes 2 cartas se revezam). Conta só o
     recolher forçado (sem mão e sem jogada); quando um mesmo monte é recolhido mais de MESA_TRAVADA vezes por jogador, recolher queima o monte, a
     carta sai do jogo e a partida segue pela mesa. Numa partida normal isso não acontece (as
     digitais não mudam). Achado no fuzz das árvores (~1 em 50 rodadas), 2026-12-08.
     Mesa parada (2026-12-08, 2º ciclo do fuzz): todos com mão, e as cartas rodam para sempre
     (jogar e recolher; os poderes que passam ou trocam cartas sem queimar, como Mão Enxuta, Presente
     e a troca do Ladrão, mexem nas abertas e fechadas, então o retrato acima nunca fica parado).
     Só a queima e o escape sempre andam numa partida que progride: com o baralho vazio e sem
     nenhum dos dois por MESA_PARADA vezes seguidas, qualquer recolher (não só o forçado) queima o
     monte. Em 16 mil partidas do fuzz, o máximo foi 195 ações seguidas (99,9% até 96). */
  const MESA_TRAVADA = 3;
  const MESA_PARADA = 600;
  // O retrato da mesa que tem de ficar igual para o ciclo contar (queimadas, quem escapou, abertas e fechadas)
  function retratoDaMesa(S) {
    const vivos = S.players.filter(p => !p.escaped);
    return [S.burnedCount || 0, vivos.length, ...vivos.map(p => p.open.length + '/' + p.closed.length)].join();
  }
  const chaveDoMonte = (S) => S.discard.map(c => c.id).sort().join();
  const limiteTravada = (S) => MESA_TRAVADA * S.players.filter(p => !p.escaped).length;
  // Recolher agora é forçado (sem mão e sem jogada)? Só assim o recolher conta para o ciclo
  const recolherForcado = (S, player) => player.hand.length === 0 && !RulesEngine.hasAnyPlayableMove(S, player);
  // A mesa parou de vez (baralho vazio, mesa igual por MESA_PARADA vezes seguidas)?
  const progresso = (S) => (S.burnedCount || 0) + '/' + S.players.filter(p => !p.escaped).length; // queimadas e vivos
  const mesaParada = (S) => !!S.mesaParada && S.deck.length === 0 && S.mesaParada.vezes >= MESA_PARADA && S.mesaParada.mesa === progresso(S);
  // Conta as vezes seguidas com o baralho vazio e a mesa igual (chamada a cada vez, em advance)
  function contarMesaParada(S) {
    if (S.deck.length > 0) { if (S.mesaParada) S.mesaParada = null; return; }
    const mesa = progresso(S);
    if (S.mesaParada && S.mesaParada.mesa === mesa) S.mesaParada.vezes += 1;
    else S.mesaParada = { mesa, vezes: 0 };
  }
  function mesaTravada(S, player) {
    if (S.deck.length > 0 || !S.discard.length) { S.montesRepetidos = null; return false; }
    if (mesaParada(S)) return true;
    if (!recolherForcado(S, player)) return false;
    const mesa = retratoDaMesa(S);
    if (!S.montesRepetidos || S.montesRepetidos.mesa !== mesa) S.montesRepetidos = { mesa, vezes: {} };
    const chave = chaveDoMonte(S);
    const v = S.montesRepetidos.vezes;
    v[chave] = (v[chave] || 0) + 1;
    return v[chave] > limiteTravada(S);
  }
  /* Aviso (pedido do Eduardo, 2026-12-08): a vez que começa agora é a da queima? Quem joga não tem
     mão nem jogada, e o monte em cima já foi recolhido à força o limite de vezes: se recolher, queima. */
  function mesaVaiQueimar(S) {
    if (S.phase !== 'PLAY' || S.deck.length > 0 || !S.discard.length) return false;
    const p0 = S.players[S.turnIdx];
    if (mesaParada(S) && p0 && !p0.escaped) return true;
    if (!S.montesRepetidos) return false;
    if (S.montesRepetidos.mesa !== retratoDaMesa(S)) return false;
    const p = S.players[S.turnIdx];
    if (!p || p.escaped || !recolherForcado(S, p)) return false;
    return (S.montesRepetidos.vezes[chaveDoMonte(S)] || 0) + 1 > limiteTravada(S);
  }
  function queimarMonteTravado(S, E, player) {
    const count = S.discard.length;
    E.push({ type: 'turnLog', entry: {
      player: player.name, persona: player.persona || 'human', action: 'PILE_BURNED_STALL',
      handBefore: player.hand.map(label), openBefore: player.open.map(label),
      discardTopBefore: topLabel(S), discardCountBefore: count
    } });
    S.burnedCount = (S.burnedCount || 0) + count;
    S.discard = [];
    S.discardPlayGroups = [];
    S.constraint7 = false;
    S.freePlayAfterJoker = false;
    S.freePlayAfter2 = false;
    S.montesRepetidos = null;
    S.mesaParada = null;
    ganchosDe(S).aoQueimar(S, null, E);
    S.bannerText = `A mesa travou: o monte foi queimado e a partida segue.`;
    const fx = { kind: 'PLAY', actorId: player.id, cards: [], sfxTag: 'BURN10', burned: true };
    E.push({ type: 'flight', fx });
    advance(S, E, false, fx);
    return { ok: true, events: E };
  }

  function collectPile(S, player, count, E = null, plano = null) {
    const H = ganchosDe(S);
    let got = H.recolher(S, player, plano, E); // com plano (Seguro, Escudo, Herança): parte fica ou queima
    if (got == null) {
      got = count;
      S.discard.forEach(c => { c.public = true; });
      player.hand.push(...S.discard);
      S.discard = [];
      S.discardPlayGroups = [];
    }
    S.lastPickupBy = player.id;
    S.lastPickupCount = got; // monte grande → "organismo vivo" no GOMBRA!
    S.constraint7 = false;
    S.freePlayAfterJoker = false;
    S.freePlayAfter2 = false;
    H.aoRecolher(S, player, count, E); // Marcado, Rasteira, Xeque, Barão do Monte
    return got;
  }

  // guardar: ids dos poderes de uso limitado que a pessoa escolheu NÃO usar nesta jogada (Nove Ardente…)
  function playCards(S, E, player, cardsPlayed, sourceAction, handBefore, openBefore, guardar = null) {
    const r = S.rules;
    const H = ganchosDe(S);
    S.openingVal = null; // o lance de abertura já foi feito
    S.openingLabel = null;
    const sample = cardsPlayed[0];
    const countPlayed = cardsPlayed.length;
    const ctx = { count: countPlayed, maoAntes: handBefore.length, guardar }; // para os ganchos da jogada

    E.push({ type: 'turnLog', entry: {
      player: player.name,
      persona: player.persona || 'human',
      action: sourceAction,
      cardsPlayed: cardsPlayed.map(label),
      handBefore,
      openBefore,
      discardTopBefore: topLabel(S),
      discardCountBefore: S.discard.length,
      constraint7Before: S.constraint7,
      freeAfter2Before: S.freePlayAfter2,
      deckCount: S.deck.length,
      turnsWithoutProgress: S.stall ? S.stall.sinceProgress : 0
    } });

    const topoAntes = S.discard.length ? S.discard[S.discard.length - 1] : null; // Eco (C1)
    S.discard.push(...cardsPlayed);
    S.discardPlayGroups.push({ playerName: player.name, playerId: player.id, cards: cardsPlayed.map(c => ({ ...c })) });
    S.constraint7 = false;
    S.freePlayAfterJoker = false;
    S.freePlayAfter2 = false;

    let playAgain = false;
    let burned = false;
    let reversed = false;
    let sfxTag = 'PLAY';

    // 4 iguais (1 baralho) / 8 iguais (2 baralhos, ou 4 se a mesa escolheu): invertem o sentido
    const targetSame = r.decks === 1 ? 4 : (r.count48 === 4 ? 4 : 8);
    if (r.p48 && !sample.isJoker) {
      if (r.mode48 === 'together') {
        if (countPlayed >= targetSame) reversed = true;
      } else {
        let seqCount = 0;
        for (let i = S.discard.length - 1; i >= 0; i--) {
          if (S.discard[i].val === sample.val && !S.discard[i].isJoker) seqCount++;
          else break;
        }
        if (seqCount >= targetSame) reversed = true;
      }
    }
    if (reversed) {
      S.direction *= -1;
      sfxTag = 'REVERSE';
      if (r.burn48) burned = true;
    }

    if (sample.val === 10 && r.p10 && !H.dezSemPoder(S, player)) { // O Coveiro: o seu 10 não queima
      burned = true;
      sfxTag = 'BURN10';
      if (r.after10 === 'again') playAgain = true;
    }

    // Queimas extras dos ganchos (Nove Ardente, Pá do Coveiro, Trinca Fatal)
    const extra = H.queimaExtra(S, player, sample, countPlayed, E, ctx);
    if (extra) {
      burned = true;
      sfxTag = 'BURN10';
      if (extra.deNovo) playAgain = true;
    }

    // Vez extra opcional (Eco, Fortuna): o nome do poder, para a faixa
    const ecoDisparou = !burned && !playAgain && H.ecoAplica(S, player, sample, topoAntes, E, ctx);
    if (ecoDisparou) playAgain = true;
    const ecoLivre = !!S.ecoLivre; // Eco II/III: a jogada extra é livre
    if (ecoLivre) delete S.ecoLivre;

    if (sample.val === 7 && r.p7 && !burned) {
      S.constraint7 = true;
      H.aoJogarSete(S, player); // Sete Afiado, Rainha do Gelo, Cetro de Gelo
      sfxTag = 'POWER7';
    }

    if (sample.val === 15 && r.p2) {
      playAgain = true;
      S.freePlayAfter2 = true;
      sfxTag = 'POWER2';
      if (player.hand.length === 0 && S.deck.length > 0 && !H.adiarCompra(S, player)) {
        const drawCount = Math.min(r.draw2, S.deck.length);
        player.hand.push(...S.deck.splice(0, drawCount));
        E.push({ type: 'flight', fx: { kind: 'DRAW', actorId: player.id, count: drawCount } });
      }
    }

    if (sample.isJoker && r.pjoker) {
      S.freePlayAfterJoker = true;
      sfxTag = 'JOKER';
      const steps = r.multijoker === 'per_joker' ? countPlayed : 1;
      rotateHands(S, steps);
    }

    if (ecoLivre && !burned) S.freePlayAfter2 = true;

    if (burned) {
      S.burnedCount = (S.burnedCount || 0) + S.discard.length;
      S.discard = [];
      S.discardPlayGroups = [];
      S.constraint7 = false;
      S.freePlayAfterJoker = false;
      S.freePlayAfter2 = false;
      sfxTag = 'BURN10';
      H.aoQueimar(S, player, E);
    }

    const tamanho = ganchosDoJogador(player).tamanhoMao(player); // 3, salvo no modo Escalada
    if (!playAgain && S.deck.length > 0 && player.hand.length < tamanho && !H.adiarCompra(S, player)) {
      const needed = Math.min(tamanho - player.hand.length, S.deck.length);
      player.hand.push(...S.deck.splice(0, needed));
      E.push({ type: 'flight', fx: { kind: 'DRAW', actorId: player.id, count: needed } });
    }

    marcarFugas(S);

    const desc = `${player.name} jogou ${countPlayed}x ${sample.label}${sample.isJoker ? '' : sample.suit}`;
    if (sample.val === 15 && r.p2 && !player.escaped) S.bannerText = `${desc} — ${player.name} continua jogando (qualquer carta)!`;
    else if (burned) S.bannerText = `${desc} (Monte Queimado!)`;
    else if (reversed) S.bannerText = `${desc} (Ordem Invertida!)`;
    else S.bannerText = desc;
    if (ecoDisparou && !player.escaped) S.bannerText += ` · ${ecoDisparou}: ${player.name} joga de novo${ecoLivre ? ' (livre)' : ''}!`;

    const activeRemaining = S.players.filter(p => !p.escaped);
    if (activeRemaining.length <= 1) {
      const loser = activeRemaining[0] || player;
      S.phase = 'GAMEOVER';
      S.loserName = loser.name;
      S.loserId = loser.id;
      E.push({ type: 'gameOver', loserId: loser.id, fx: { kind: 'PLAY', actorId: player.id, cards: cardsPlayed, sfxTag: 'GAMEOVER' } });
      return;
    }

    const fx = { kind: 'PLAY', actorId: player.id, cards: cardsPlayed, sfxTag, burned };
    E.push({ type: 'flight', fx, useFromRect: true });
    E.push({ type: 'botReact', playerId: player.id, kind: burned ? 'BURN' : (reversed ? 'REVERSE' : (sample.isJoker ? 'JOKER' : null)) });
    if (player.escaped) playAgain = false;
    H.aposJogada(S, player, sample, burned, playAgain, E, ctx); // Ponta de Faca, Gelo Fino, Rasteira
    advance(S, E, playAgain, fx);
    // Toda vez extra é opcional (PASS_TURN); vale até a próxima ação. O Eco guarda a sua marca
    // também (a fechada desconhecida que não serve vai para a mão, sem recolher)
    if (playAgain && S.phase === 'PLAY' && S.players[S.turnIdx] === player) {
      S.vezExtra = player.id;
      if (ecoDisparou) S.ecoPendente = player.id;
    }
  }

  function rotateHands(S, steps) {
    const activePlayers = S.players.filter(p => !p.escaped);
    if (activePlayers.length < 2) return;
    const totalSteps = steps % activePlayers.length;
    if (totalSteps === 0) return;
    for (let s = 0; s < totalSteps; s++) {
      const snapshot = activePlayers.map(p => [...p.hand]);
      const n = activePlayers.length;
      for (let i = 0; i < n; i++) {
        const targetIdx = (i + S.direction + n) % n;
        activePlayers[targetIdx].hand = snapshot[i];
      }
    }
  }

  /* Enquanto houver baralho, a mesa (abertas/fechadas) não pode ser jogada. Se a vez
     começar com a mão abaixo de 3 cartas (T, no modo Escalada), o jogador compra antes de jogar:
     - vez normal: completa até 3 cartas (T);
     - jogada extra com a mão vazia: compra a quantidade da regra "se zerar a mão". */
  function refillAtTurnStart(S, E, samePlayerAgain) {
    if (S.phase !== 'PLAY' || S.deck.length === 0) return;
    const p = S.players[S.turnIdx];
    if (!p || p.escaped || ganchosDe(S).adiarCompra(S, p)) return; // Atalho: a pessoa escolhe
    const tamanho = ganchosDoJogador(p).tamanhoMao(p);
    const target = samePlayerAgain ? (p.hand.length === 0 ? Math.min(tamanho, S.rules.draw2 || 1) : 0) : tamanho;
    const need = Math.min(target - p.hand.length, S.deck.length);
    if (need <= 0) return;
    p.hand.push(...S.deck.splice(0, need));
    E.push({ type: 'turnLog', entry: { player: p.name, persona: p.persona || 'human', action: 'DRAW_AT_TURN_START', count: need, deckCount: S.deck.length, samePlayerAgain } });
    E.push({ type: 'flight', fx: { kind: 'DRAW', actorId: p.id, count: need } });
  }

  // Detector de estagnação: turnos sem ninguém atingir seu menor nº de cartas e sem o
  // baralho diminuir. A IA usa isso para mudar de estratégia.
  function updateStall(S) {
    if (!S.stall) S.stall = { best: {}, lastDeck: S.deck.length, sinceProgress: 0, maxStreak: 0 };
    let progressed = S.deck.length < S.stall.lastDeck;
    S.stall.lastDeck = S.deck.length;
    S.players.forEach(p => {
      if (p.escaped) return;
      const total = p.hand.length + p.open.length + p.closed.length;
      const best = S.stall.best[p.id];
      if (best === undefined || total < best) {
        S.stall.best[p.id] = total;
        progressed = true;
      }
    });
    S.stall.sinceProgress = progressed ? 0 : S.stall.sinceProgress + 1;
    S.turnCounter = (S.turnCounter || 0) + 1;
    S.stall.maxStreak = Math.max(S.stall.maxStreak, S.stall.sinceProgress);
  }

  function advance(S, E, samePlayerAgain, fx) {
    const H = ganchosDe(S);
    if (S.ecoPendente) delete S.ecoPendente; // a vez opcional (Eco) acaba com qualquer ação
    if (S.vezExtra) delete S.vezExtra;       // e toda vez extra também
    if (!samePlayerAgain) {
      H.aoFimDaVez(S, S.players[S.turnIdx], E); // a vez dessa pessoa acabou (estados)
      S.turnIdx = RulesEngine.getNextActivePlayerIndex(S, S.turnIdx);
      // Quem recebe a vez pode perdê-la (Coroa Gelada; conta como uma vez dele para os estados)
      if (H.perdeAVez(S, E)) S.turnIdx = RulesEngine.getNextActivePlayerIndex(S, S.turnIdx);
    }
    refillAtTurnStart(S, E, samePlayerAgain);
    H.aoBaralhoAcabar(S, E);
    updateStall(S);
    contarMesaParada(S);
    // Monte vazio não pede 7 ou menos (rede de segurança: um poder que tira cartas do monte sem
    // limpar a marca deixava quem só tinha cartas altas sem jogada e sem monte para recolher)
    if (!S.discard.length) S.constraint7 = false;
    if (mesaVaiQueimar(S)) {
      S.avisoMesaTravada = true;
      S.bannerText = `${S.bannerText ? S.bannerText + ' · ' : ''}A mesa travou: as mesmas cartas estão rodando. Se ${S.players[S.turnIdx].name} recolher o monte agora, ele será queimado.`;
      E.push({ type: 'avisoMesaTravada', playerId: S.players[S.turnIdx].id });
    } else if (S.avisoMesaTravada) delete S.avisoMesaTravada;
    E.push({ type: 'turnAdvanced', fx });
  }

  /* ---- Cópia para simulação ---------------------------------------------------
     A IA "imagina" continuações da partida aplicando jogadas numa cópia da mesa.
     A cópia não compartilha nada mutável com a mesa real (nem as cartas: recolher
     o monte marca cartas como públicas). Sem histórico de estagnação: a simulação
     começa a contar do zero. No modo Escalada copia também T, mods, estados,
     escudos e usos (senão a busca do Dr. Chaos joga outra partida). */
  function cloneForSim(S) {
    const cards = (arr) => arr.map(c => ({ ...c }));
    const sim = {
      rules: S.rules,
      deck: cards(S.deck),
      discard: cards(S.discard),
      discardPlayGroups: [],
      burnedCount: S.burnedCount || 0,
      players: S.players.map(p => ({
        id: p.id, name: p.name, type: p.type, persona: p.persona, seatNumber: p.seatNumber,
        readySwap: true, escaped: p.escaped,
        hand: cards(p.hand), open: cards(p.open), closed: cards(p.closed),
        ...ganchosDoJogador(p).copiarCampos(p)
      })),
      phase: S.phase,
      turnIdx: S.turnIdx,
      direction: S.direction,
      constraint7: S.constraint7,
      freePlayAfterJoker: S.freePlayAfterJoker,
      freePlayAfter2: S.freePlayAfter2,
      ...(S.vezExtra ? { vezExtra: S.vezExtra } : {}),
      openingVal: S.openingVal == null ? null : S.openingVal,
      openingLabel: S.openingLabel || null,
      escapeOrder: (S.escapeOrder || []).slice(),
      turnCounter: 0,
      stall: null,
      mode: 'sim'
    };
    ganchosDe(S).copiarParaSimulacao(S, sim); // o que a Escalada guarda na mesa
    return sim;
  }

  return { deal, rigTutorialDeck, startIfReady, speedWin, apply, cloneForSim };
})();

export { Core };
