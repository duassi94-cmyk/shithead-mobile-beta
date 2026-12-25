// Testes do motor no modo Escalada: tamanho da mão (T), estados e cópia para simulação
// (etapa A1) e as 12 melhorias do andar 1 em cada nível (etapa A2).
// Spec: docs/modo-escalada-mvp.md, seções 3.1, 3.2, 5 e 10.3.
// Numa aba do jogo (http://localhost:8765/, não a que você usa para jogar):
//
//   const s = document.createElement('script'); s.src = 'tests/escalada-motor.js'; document.head.appendChild(s);
//   EscaladaMotor.run()                    -> { ok, passou, falhas: [...] }   (mesas montadas)
//   EscaladaMotor.fuzz({ partidas: 300 })  -> partidas só de bots com T e estados sorteados
//
// Não toca na tela, no som, na rede nem no armazenamento: usa só Core, RulesEngine,
// AIEngine e Mods (publicados em window por js/ponte.js).
window.EscaladaMotor = (() => {
  if (typeof Core === 'undefined' || typeof Mods === 'undefined') throw new Error('motor ou modificadores não carregados');

  const CASA = {
    decks: 1, jokers: 1, p2: true, draw2: 1, p7: true, p10: true, after10: 'next', pjoker: true,
    multijoker: 'once', p48: true, mode48: 'sequence', burn48: false, count48: 8, bigPile: null
  };
  const SEED = '0123456789abcdef0123456789abcdef';
  const LABEL = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A', 15: '2', 16: 'JOKER' };
  let nextId = 0;
  const carta = (val, suit = '♠') => ({
    label: LABEL[val] || String(val), val, suit: val === 16 ? '★' : suit,
    isRed: suit === '♥' || suit === '♦', isJoker: val === 16, id: 't' + (nextId++)
  });
  const cartas = (...vals) => vals.map(v => carta(v));

  // Mesa montada: eu + bots, na ordem dada, já na fase de jogo, sem lance de abertura.
  // jogadores: { id: { T, estados, mods } }; ids: eu, b1, b2...
  function mesa({ n = 3, jogadores = {}, rules = CASA, personas = {} } = {}) {
    const slots = [{ id: 'eu', name: 'Eu', type: 'human' }];
    for (let i = 1; i < n; i++) slots.push({ id: 'b' + i, name: 'Bot ' + i, type: 'bot', persona: personas['b' + i] || 'medium' });
    const { state } = Core.deal({ rules, slots, seed: SEED, mode: 'escalada', escalada: { jogadores } });
    state.players.sort((a, b) => slots.findIndex(s => s.id === a.id) - slots.findIndex(s => s.id === b.id));
    state.players.forEach((p, i) => { p.seatNumber = i + 1; p.readySwap = true; });
    state.phase = 'PLAY';
    state.turnIdx = 0;
    state.openingVal = null;
    state.openingLabel = null;
    return state;
  }
  const P = (S, id) => S.players.find(p => p.id === id);
  const vez = (S, id) => { S.turnIdx = S.players.findIndex(p => p.id === id); };

  // ---- Coleta de resultados ----------------------------------------------------
  let falhas = [];
  let passou = 0;
  function ok(cond, nome, detalhe) {
    if (cond) passou++;
    else falhas.push(detalhe === undefined ? nome : `${nome} (${JSON.stringify(detalhe)})`);
  }

  function casos() {
    // A. Mesa comum: nenhum campo novo e T = 3
    {
      const slots = [{ id: 'eu', name: 'Eu', type: 'human' }, { id: 'b1', name: 'B1', type: 'bot', persona: 'easy' }, { id: 'b2', name: 'B2', type: 'bot', persona: 'easy' }];
      const { state } = Core.deal({ rules: CASA, slots, seed: SEED, mode: 'bots' });
      ok(!('escalada' in state), 'A. mesa comum não ganha a marca escalada');
      const novos = ['T', 'mods', 'estados', 'escudos', 'usedOnce'];
      ok(state.players.every(p => novos.every(k => !(k in p))), 'A. jogadores da mesa comum não ganham campos novos');
      ok(state.players.every(p => p.hand.length === 3 && Mods.tamanhoMao(p) === 3), 'A. mesa comum: mão de 3');
      const sim = Core.cloneForSim(state);
      ok(!('escalada' in sim) && sim.players.every(p => !('T' in p) && !('estados' in p)), 'A. cópia da mesa comum sem campos novos');
    }

    // B. T por jogador: distribuição, compra depois de jogar e compra no início da vez
    for (const T of [1, 2, 4, 6]) {
      const S = mesa({ jogadores: { eu: { T }, b1: { T } } });
      ok(P(S, 'eu').hand.length === T, `B. T=${T}: distribui ${T} cartas`, P(S, 'eu').hand.length);
      ok(P(S, 'b2').hand.length === 3, `B. T=${T}: quem não tem T definido fica com 3`);
      const eu = P(S, 'eu');
      eu.hand = cartas(...[5, 6, 8, 9, 11, 12].slice(0, T));
      P(S, 'b1').hand = cartas(13);
      S.discard = [];
      const r = Core.apply(S, 'eu', { type: 'PLAY_CARDS', handIds: [eu.hand[0].id], openIds: [] });
      ok(r.ok, `B. T=${T}: jogada aceita`);
      ok(eu.hand.length === T, `B. T=${T}: depois de jogar, completa até ${T}`, eu.hand.length);
      ok(P(S, 'b1').hand.length === T, `B. T=${T}: no início da vez, o próximo completa até ${T}`, P(S, 'b1').hand.length);
    }
    {
      const S = mesa({ jogadores: { eu: { T: 9 } } });
      ok(P(S, 'eu').T === 6 && P(S, 'eu').hand.length === 6, 'B. T acima de 6 vira 6');
      const S2 = mesa({ jogadores: { eu: { T: 0 } } });
      ok(P(S2, 'eu').T === 1, 'B. T abaixo de 1 vira 1');
    }

    // C. Gelado: 1 carta, sem 2 nem 10 (com monte), acaba depois de 1 vez
    {
      const S = mesa({ jogadores: { eu: { estados: { gelado: { vezes: 1 } } } } });
      const eu = P(S, 'eu');
      eu.hand = [carta(6), carta(6, '♥'), carta(10), carta(15)];
      S.discard = cartas(4);
      ok(!Core.apply(S, 'eu', { type: 'PLAY_CARDS', handIds: [eu.hand[0].id, eu.hand[1].id], openIds: [] }).ok, 'C. Gelado: par recusado');
      ok(!RulesEngine.isCardPlayable(S, eu.hand[2]), 'C. Gelado: 10 recusado com monte');
      ok(!RulesEngine.isCardPlayable(S, eu.hand[3]), 'C. Gelado: 2 recusado com monte');
      ok(/Gelado/.test(RulesEngine.getInvalidMoveReason(S, eu.hand[2])), 'C. Gelado: aviso diz o motivo');
      ok(RulesEngine.isCardPlayable(S, eu.hand[0]), 'C. Gelado: 6 sobre 4 aceito');
      S.discard = [];
      ok(RulesEngine.isCardPlayable(S, eu.hand[2]), 'C. Gelado: com o monte vazio, o 10 vale (senão a mão só de 2 e 10 travaria)');
      S.discard = cartas(4);
      const r = Core.apply(S, 'eu', { type: 'PLAY_CARDS', handIds: [eu.hand[0].id], openIds: [] });
      ok(r.ok, 'C. Gelado: 1 carta aceita');
      ok(!Mods.temEstado(eu, 'gelado'), 'C. Gelado acaba quando a vez termina');
      ok(r.events.some(e => e.type === 'estado' && e.estado === 'gelado' && e.acao === 'acabou'), 'C. evento de fim do Gelado');
      ok(RulesEngine.isCardPlayable(S, carta(15), eu), 'C. sem Gelado, o 2 volta a valer');
    }
    {
      // Só 2 e 10 com monte: pode recolher (mesmo com Coringa no monte)
      const S = mesa({ jogadores: { eu: { estados: { gelado: { vezes: 1 } } } } });
      const eu = P(S, 'eu');
      eu.hand = cartas(10, 15);
      S.discard = cartas(16, 5);
      ok(RulesEngine.canPlayerPickupPile(S, eu).allowed, 'C. Gelado sem jogada: pode recolher mesmo com Coringa no monte');
      // Gelado aplicado a outro jogador não muda nada para quem está na vez
      const S2 = mesa({ jogadores: { b1: { estados: { gelado: { vezes: 1 } } } } });
      S2.discard = cartas(4);
      ok(RulesEngine.isCardPlayable(S2, carta(10)), 'C. Gelado só vale para quem o tem');
    }

    // D. Desfalcado: T −1 por 2 vezes da pessoa
    {
      const S = mesa({ jogadores: { b1: { estados: { desfalcado: { vezes: 2 } } } } });
      const b1 = P(S, 'b1');
      ok(Mods.tamanhoMao(b1) === 2, 'D. Desfalcado: T 3 → 2');
      ok(b1.hand.length === 2, 'D. Desfalcado na distribuição: 2 cartas', b1.hand.length);
      b1.hand = [];
      P(S, 'eu').hand = cartas(5, 6, 7);
      S.discard = [];
      Core.apply(S, 'eu', { type: 'PLAY_CARDS', handIds: [P(S, 'eu').hand[0].id], openIds: [] });
      ok(b1.hand.length === 2, 'D. Desfalcado: compra até 2 no início da vez', b1.hand.length);
      Mods.tickEstados(b1);
      ok(Mods.temEstado(b1, 'desfalcado'), 'D. continua depois de 1 vez');
      Mods.tickEstados(b1);
      ok(!Mods.temEstado(b1, 'desfalcado') && Mods.tamanhoMao(b1) === 3, 'D. acaba depois de 2 vezes');
      const S2 = mesa({ jogadores: { eu: { T: 1, estados: { desfalcado: { vezes: 2 } } } } });
      ok(Mods.tamanhoMao(P(S2, 'eu')) === 1, 'D. T nunca fica abaixo de 1');
    }

    // E. Sobrecarregado: T +1; acaba ao queimar o monte ou quando o baralho acaba
    {
      const S = mesa({ jogadores: { eu: { estados: { sobrecarregado: { mais: 1 } } } } });
      const eu = P(S, 'eu');
      ok(Mods.tamanhoMao(eu) === 4 && eu.hand.length === 4, 'E. Sobrecarregado: T 3 → 4');
      eu.hand = cartas(10, 5, 6, 8);
      S.discard = cartas(9);
      Core.apply(S, 'eu', { type: 'PLAY_CARDS', handIds: [eu.hand[0].id], openIds: [] });
      ok(!Mods.temEstado(eu, 'sobrecarregado'), 'E. acaba quando a pessoa queima o monte');
      ok(eu.hand.length === 3, 'E. depois disso compra até 3', eu.hand.length);

      const S2 = mesa({ jogadores: { b1: { estados: { sobrecarregado: { mais: 2 } } } } });
      ok(Mods.tamanhoMao(P(S2, 'b1')) === 5, 'E. Sobrecarregado +2: T 3 → 5');
      S2.deck = S2.deck.slice(0, 1);
      P(S2, 'eu').hand = cartas(5, 6);
      S2.discard = [];
      Core.apply(S2, 'eu', { type: 'PLAY_CARDS', handIds: [P(S2, 'eu').hand[0].id], openIds: [] });
      ok(S2.deck.length === 0 && !Mods.temEstado(P(S2, 'b1'), 'sobrecarregado'), 'E. acaba para todos quando o baralho acaba');
    }

    // F. Marcado
    {
      const S = mesa({ jogadores: { b1: { estados: { marcado: { por: 'eu', queimas: 2 } } } } });
      const eu = P(S, 'eu');
      const b1 = P(S, 'b1');
      eu.hand = cartas(9, 4, 13);
      b1.hand = cartas(5);
      S.discard = cartas(13);
      vez(S, 'b1');
      const queimadasAntes = S.burnedCount || 0;
      const r = Core.apply(S, 'b1', { type: 'PICKUP_PILE' });
      ok(r.ok, 'F. recolher aceito');
      ok(eu.hand.length === 2 && !eu.hand.some(c => c.val === 4), 'F. quem marcou queima a menor carta da mão', eu.hand.map(c => c.val));
      ok((S.burnedCount || 0) === queimadasAntes + 1, 'F. a carta conta como queimada');
      ok(!Mods.temEstado(b1, 'marcado'), 'F. o Marcado sai depois de disparar');
      ok(r.events.some(e => e.type === 'estado' && e.acao === 'queimou' && e.playerId === 'eu' && e.alvoId === 'b1'), 'F. evento da queima');
    }
    {
      const S = mesa({ jogadores: { b1: { estados: { marcado: { por: 'eu', queimas: 2 } } } } });
      const eu = P(S, 'eu');
      for (let i = 0; i < 2; i++) {
        vez(S, 'eu');
        eu.hand = cartas(10, 5, 6);
        S.discard = cartas(4);
        Core.apply(S, 'eu', { type: 'PLAY_CARDS', handIds: [eu.hand[0].id], openIds: [] });
        ok(Mods.temEstado(P(S, 'b1'), 'marcado') === (i === 0), `F. Marcado depois de ${i + 1} queima(s)`);
      }
    }
    {
      // Quem marcou nunca escapa pela queima (A1)
      const S = mesa({ jogadores: { b1: { estados: { marcado: { por: 'eu', queimas: 2 } } } } });
      const eu = P(S, 'eu');
      S.deck = [];
      eu.hand = cartas(4); eu.open = []; eu.closed = [];
      P(S, 'b1').hand = cartas(5);
      S.discard = cartas(13);
      vez(S, 'b1');
      Core.apply(S, 'b1', { type: 'PICKUP_PILE' });
      ok(eu.hand.length === 1 && !eu.escaped, 'F. a última carta de quem marcou não é queimada');
      ok(!Mods.temEstado(P(S, 'b1'), 'marcado'), 'F. mesmo assim o Marcado sai');
    }
    {
      // Só com as cartas da mesa: queima a menor aberta; sem abertas, a menor fechada (teste jogado)
      const montar = (open, closed) => {
        const S = mesa({ jogadores: { b1: { estados: { marcado: { por: 'eu', queimas: 2 } } } } });
        const eu = P(S, 'eu');
        S.deck = []; eu.hand = []; eu.open = cartas(...open); eu.closed = cartas(...closed);
        P(S, 'b1').hand = cartas(5); S.discard = cartas(13);
        vez(S, 'b1');
        const r = Core.apply(S, 'b1', { type: 'PICKUP_PILE' });
        return { S, eu, r };
      };
      const a = montar([9, 4, 10], [6, 7, 8]);
      ok(a.eu.open.length === 2 && !a.eu.open.some(c => c.val === 4) && a.eu.closed.length === 3, 'F. sem mão: queima a menor aberta da mesa (o 4)', a.eu.open.map(c => c.val));
      ok(a.r.events.some(e => e.type === 'estado' && e.acao === 'queimou' && e.card && e.card.val === 4), 'F. sem mão: evento da queima com a carta');
      const b = montar([15, 10], [3]);
      ok(b.eu.open.length === 1 && b.eu.open[0].val === 15, 'F. sem mão: guarda o 2 e queima o 10 antes', b.eu.open.map(c => c.val));
      const c = montar([], [12, 3, 8]);
      ok(c.eu.closed.length === 2 && !c.eu.closed.some(x => x.val === 3), 'F. só fechadas: queima a menor fechada', c.eu.closed.map(x => x.val));
      const d = montar([], [12]);
      ok(d.eu.closed.length === 1 && !d.eu.escaped, 'F. só uma fechada: não queima (escapar fica para uma jogada)');
    }

    // G. Vulnerável (2 estados ou mais)
    {
      const S = mesa({ jogadores: { b1: { estados: { gelado: { vezes: 1 }, desfalcado: { vezes: 2 } } } } });
      ok(Mods.contarEstados(P(S, 'b1')) === 2 && Mods.vulneravel(P(S, 'b1')), 'G. 2 estados = Vulnerável');
      ok(!Mods.vulneravel(P(S, 'eu')), 'G. sem estados não é Vulnerável');
      ok(Mods.aplicarEstado(S, P(S, 'eu'), 'marcado', { por: 'b1' }) && Mods.temEstado(P(S, 'eu'), 'marcado'), 'G. aplicarEstado');
      ok(!Mods.aplicarEstado(S, P(S, 'eu'), 'inexistente'), 'G. estado desconhecido é recusado');
    }

    // H. Cópia para simulação
    {
      const S = mesa({ jogadores: { eu: { T: 5, mods: { nove_ardente: 2 }, estados: { gelado: { vezes: 1 } }, escudos: 2 } } });
      const sim = Core.cloneForSim(S);
      const e = sim.players.find(p => p.id === 'eu');
      ok(sim.escalada === true, 'H. a cópia mantém a marca escalada');
      ok(e.T === 5 && e.mods.nove_ardente === 2 && e.escudos === 2 && Mods.temEstado(e, 'gelado') && e.usedOnce, 'H. copia T, mods, estados, escudos e usos');
      e.estados.gelado.vezes = 9; e.mods.nove_ardente = 3; e.usedOnce.x = 1;
      const o = P(S, 'eu');
      ok(o.estados.gelado.vezes === 1 && o.mods.nove_ardente === 2 && !o.usedOnce.x, 'H. mexer na cópia não mexe na mesa');
    }

    // I. IA
    {
      for (const persona of ['easy', 'medium', 'hard']) {
        const S = mesa({ personas: { b1: persona }, jogadores: { b1: { estados: { gelado: { vezes: 1 } } } } });
        const b1 = P(S, 'b1');
        b1.hand = [carta(6), carta(6, '♥'), carta(9), carta(10)];
        S.discard = cartas(4);
        vez(S, 'b1');
        const a = AIEngine.decideTurnAction(S, S.turnIdx);
        ok(a && a.handIds.length === 1 && a.openIds.length === 0, `I. bot ${persona} Gelado joga 1 carta`, a);
        ok(a && !a.handIds.includes(b1.hand[3].id), `I. bot ${persona} Gelado não usa o 10`);
        ok(Core.apply(S, 'b1', a).ok, `I. jogada do bot ${persona} Gelado aceita pelo motor`);
      }
      const S = mesa({ personas: { b1: 'medium' }, jogadores: { b1: { T: 5 } } });
      const b1 = P(S, 'b1');
      const antes = [...b1.hand, ...b1.open].map(c => c.id).sort().join();
      AIEngine.performInitialSwap(S, S.players.indexOf(b1));
      ok(b1.open.length === 3 && b1.hand.length === 5, 'I. troca inicial com T=5: 3 abertas e 5 na mão', [b1.open.length, b1.hand.length]);
      ok([...b1.hand, ...b1.open].map(c => c.id).sort().join() === antes, 'I. troca inicial não perde nem cria cartas');
    }

    // J. Mesma semente e mesma configuração = mesma mesa
    {
      const slots = [{ id: 'eu', name: 'Eu', type: 'human' }, { id: 'b1', name: 'B1', type: 'bot', persona: 'hard' }, { id: 'b2', name: 'B2', type: 'bot', persona: 'hard' }];
      const cfg = { jogadores: { eu: { T: 5 }, b1: { T: 2, estados: { desfalcado: { vezes: 2 } } } } };
      const a = Core.deal({ rules: CASA, slots, seed: SEED, mode: 'escalada', escalada: cfg }).state;
      const b = Core.deal({ rules: CASA, slots, seed: SEED, mode: 'escalada', escalada: cfg }).state;
      ok(stateDigest(a) === stateDigest(b), 'J. mesma semente = mesma distribuição');
    }
  }

  /* ==========================================================================
     A2: as 12 melhorias do andar 1, cada uma em cada nível (spec seção 5)
     ========================================================================== */
  const SEM48 = { ...CASA, p48: false }; // sem inverter com 4 iguais: isola a Trinca Fatal
  const jogar = (S, id, cards) => Core.apply(S, id, { type: 'PLAY_CARDS', handIds: cards.map(c => c.id), openIds: [] });
  const queimou = (S, antes) => S.discard.length === 0 && (S.burnedCount || 0) > antes;
  const comMods = (mods, extra = {}) => ({ jogadores: { eu: { mods, ...extra } } });

  function casosA2() {
    // ♠ Nove Ardente
    {
      const S = mesa(comMods({ nove_ardente: 1 }));
      const eu = P(S, 'eu');
      eu.hand = cartas(9, 9, 5); S.discard = cartas(5);
      let b = S.burnedCount || 0;
      jogar(S, 'eu', [eu.hand[0]]);
      ok(queimou(S, b) && S.turnIdx === 0, 'Nove Ardente I: o 1º 9 queima e você joga de novo');
      vez(S, 'eu'); S.discard = cartas(5); b = S.burnedCount;
      jogar(S, 'eu', [eu.hand.find(c => c.val === 9)]);
      ok(S.discard.length === 2 && S.burnedCount === b, 'Nove Ardente I: o 2º 9 da partida não queima');
    }
    {
      const S = mesa(comMods({ nove_ardente: 2 }));
      const eu = P(S, 'eu');
      for (let i = 0; i < 3; i++) {
        vez(S, 'eu'); eu.hand = cartas(9, 5, 6); S.discard = cartas(4);
        const b = S.burnedCount || 0;
        jogar(S, 'eu', [eu.hand[0]]);
        if (i < 2) ok(queimou(S, b) && S.turnIdx === 0, `Nove Ardente II: o ${i + 1}º 9 queima e você joga de novo`);
        else ok(S.discard.length === 2 && S.turnIdx !== 0, 'Nove Ardente II: o 3º 9 da partida não queima');
      }
    }
    {
      const S = mesa(comMods({ nove_ardente: 3 }));
      const eu = P(S, 'eu');
      eu.hand = cartas(9, 5, 6); S.discard = cartas(4);
      const b = S.burnedCount || 0;
      jogar(S, 'eu', [eu.hand[0]]);
      ok(queimou(S, b) && S.turnIdx === 0, 'Nove Ardente III: queima e você joga de novo');
      for (let i = 0; i < 3; i++) { vez(S, 'eu'); eu.hand = cartas(9, 5); S.discard = cartas(4); const b2 = S.burnedCount; jogar(S, 'eu', [eu.hand[0]]); ok(queimou(S, b2), `Nove Ardente III: o ${i + 2}º 9 também queima`); }
      const S2 = mesa();
      P(S2, 'eu').hand = cartas(9, 5, 6); S2.discard = cartas(4);
      jogar(S2, 'eu', [P(S2, 'eu').hand[0]]);
      ok(S2.discard.length === 2, 'sem Nove Ardente o 9 não queima');
    }

    // ♠ Trinca Fatal
    for (const n of [1, 2, 3]) {
      const S = mesa({ rules: SEM48, ...comMods({ trinca_fatal: n }) });
      const eu = P(S, 'eu');
      eu.hand = [carta(8), carta(8, '♥'), carta(8, '♦'), carta(5)]; S.discard = cartas(4);
      let b = S.burnedCount || 0;
      jogar(S, 'eu', eu.hand.filter(c => c.val === 8));
      ok(queimou(S, b) === (n >= 2), `Trinca Fatal ${'I'.repeat(n)}: 3 iguais ${n >= 2 ? '' : 'não '}queimam`);
      if (n >= 2) ok(S.turnIdx === 0, `Trinca Fatal ${'I'.repeat(n)}: e você joga de novo`);
      ok(Mods.temEstado(P(S, 'b1'), 'marcado') === (n === 3), `Trinca Fatal ${'I'.repeat(n)}: o próximo ${n === 3 ? '' : 'não '}fica Marcado`);
      if (n === 1) {
        vez(S, 'eu'); eu.hand = [carta(8), carta(8, '♥'), carta(8, '♦'), carta(8, '♣'), carta(5)]; S.discard = cartas(4); b = S.burnedCount || 0;
        jogar(S, 'eu', eu.hand.filter(c => c.val === 8));
        ok(queimou(S, b) && S.turnIdx === 0, 'Trinca Fatal I: 4 iguais queimam e você joga de novo');
      }
    }

    // ♠ Ponta de Faca
    for (const n of [1, 2, 3]) {
      const S = mesa({ n: 4, ...comMods({ ponta_de_faca: n }) });
      const eu = P(S, 'eu');
      eu.hand = cartas(10, 5, 6); S.discard = cartas(4);
      jogar(S, 'eu', [eu.hand[0]]);
      const m = ['b1', 'b2', 'b3'].filter(id => Mods.temEstado(P(S, id), 'marcado'));
      const esperado = n === 1 ? ['b1'] : n === 2 ? ['b1', 'b3'] : ['b1', 'b2', 'b3'];
      ok(JSON.stringify(m) === JSON.stringify(esperado), `Ponta de Faca ${'I'.repeat(n)}: marca ${esperado.join(', ')}`, m);
      ok(m.every(id => P(S, id).estados.marcado.por === 'eu' && P(S, id).estados.marcado.queimas === 2), `Ponta de Faca ${'I'.repeat(n)}: a queima que marca não gasta a marca`);
    }

    // ♥ Coração Quente e Escudo
    {
      for (const [n, esc] of [[1, 1], [2, 2], [3, 3]]) {
        const S = mesa(comMods({ coracao_quente: n }));
        ok(P(S, 'eu').escudos === esc, `Coração Quente ${'I'.repeat(n)}: começa com ${esc} escudo(s)`, P(S, 'eu').escudos);
      }
      const Scap = mesa(comMods({ coracao_quente: 2 }, { escudos: 2 }));
      ok(P(Scap, 'eu').escudos === 3, 'Escudos: no máximo 3');

      const S = mesa(comMods({ coracao_quente: 1 }));
      const eu = P(S, 'eu');
      eu.escudos = 1;
      eu.hand = cartas(9);
      // O exemplo do teste jogado: três 3, dois 4, dois 5 e um K → queima todos os 3 e todos os 4
      S.discard = [carta(3), carta(3, '♥'), carta(3, '♦'), carta(4), carta(4, '♥'), carta(5), carta(5, '♥'), carta(13)];
      const b = S.burnedCount || 0;
      const r = Core.apply(S, 'eu', { type: 'PICKUP_PILE', escudo: true });
      ok(r.ok && eu.hand.map(c => c.val).sort((x, y) => x - y).join() === '5,5,9,13', 'Escudo: queima TODAS as cartas dos 2 menores valores (os 3 e os 4)', eu.hand.map(c => c.val));
      ok(S.burnedCount === b + 5 && eu.escudos === 0, 'Escudo: conta 5 queimadas e gasta 1 escudo');
      vez(S, 'eu'); S.discard = cartas(4, 5, 13);
      ok(!Core.apply(S, 'eu', { type: 'PICKUP_PILE', escudo: true }).ok && S.discard.length === 3, 'Escudo: sem escudo, recusa sem mexer na mesa');
      ok(Mods.cartasDoEscudo([carta(16), carta(7), carta(6), carta(6, '♥'), carta(15)]).map(c => c.val).join() === '7,6,6', 'Escudo: o Coringa não conta; o 2 vale 15 (alto)');

      const S3 = mesa(comMods({ coracao_quente: 3 }, { estados: { gelado: { vezes: 1 }, desfalcado: { vezes: 2 } } }));
      S3.discard = cartas(4, 5, 13);
      Core.apply(S3, 'eu', { type: 'PICKUP_PILE', escudo: true });
      ok(Mods.contarEstados(P(S3, 'eu')) === 0, 'Coração Quente III: gastar escudo tira os seus estados');
    }

    // Escudo queima tudo o que foi recolhido: quem fica sem cartas escapa na hora (o bug da simulação)
    {
      const S = mesa({ n: 4, ...comMods({}, { escudos: 1 }) });
      const eu = P(S, 'eu');
      S.deck = []; eu.hand = []; eu.open = []; eu.closed = [carta(3)];
      S.discard = [carta(4), carta(4, '♥'), carta(9), carta(13)];
      ok(Core.apply(S, 'eu', { type: 'PLAY_BLIND', cardId: eu.closed[0].id, escudo: true }).ok, 'Escudo que queima tudo: a ação é aceita');
      // monte 4, 4, 9, K e a virada 3 → o Escudo queima os 4 e os 9 (os 2 menores do monte) e o 3 virado; sobra o K
      ok(eu.hand.length === 1 && !eu.escaped, 'Escudo: sobrou carta, segue na partida', eu.hand.map(c => c.val));
      const S2 = mesa({ n: 4, ...comMods({}, { escudos: 1 }) });
      const e2 = P(S2, 'eu');
      S2.deck = []; e2.hand = []; e2.open = []; e2.closed = [carta(3)];
      S2.discard = [carta(4), carta(4, '♥')];
      Core.apply(S2, 'eu', { type: 'PLAY_BLIND', cardId: e2.closed[0].id, escudo: true });
      ok(e2.hand.length === 0 && e2.escaped && S2.escapeOrder.includes('eu') && S2.players[S2.turnIdx].id !== 'eu', 'Escudo queimou tudo o que recolheu: você escapa e a vez passa');
      const S3 = mesa({ n: 3, ...comMods({}, { escudos: 1 }) });
      const e3 = P(S3, 'eu');
      S3.deck = []; e3.hand = []; e3.open = []; e3.closed = [carta(3)];
      P(S3, 'b2').escaped = true; S3.escapeOrder = ['b2']; P(S3, 'b2').hand = []; P(S3, 'b2').open = []; P(S3, 'b2').closed = [];
      S3.discard = [carta(4)];
      Core.apply(S3, 'eu', { type: 'PLAY_BLIND', cardId: e3.closed[0].id, escudo: true });
      ok(S3.phase === 'GAMEOVER' && S3.loserId === 'b1', 'Escudo queimou tudo e sobrou 1 jogador: a partida acaba', [S3.phase, S3.loserId]);
    }

    // Vitória limpa: o motor marca quem escapa sem que ninguém mais tenha tirado carta da própria mesa
    for (const tirou of [false, true]) {
      const S = mesa(comMods({}));
      const eu = P(S, 'eu');
      S.deck = []; eu.hand = cartas(9); eu.open = []; eu.closed = []; S.discard = cartas(4);
      if (tirou) P(S, 'b1').open.pop();
      jogar(S, 'eu', [eu.hand[0]]);
      ok(eu.escaped && S.vitoriaLimpa && S.vitoriaLimpa.eu === !tirou, `Vitória limpa: ${tirou ? 'não vale se alguém tirou carta da mesa' : 'marcada quando ninguém tirou carta da mesa'}`, S.vitoriaLimpa);
    }

    // ♥ Seguro de Monte
    for (const n of [1, 2, 3]) {
      const S = mesa(comMods({ seguro_de_monte: n }));
      const eu = P(S, 'eu');
      eu.hand = cartas(3);
      S.discard = cartas(3, 4, 5, 6, 8);
      S.discardPlayGroups = S.discard.map(c => ({ playerName: 'x', cards: [{ ...c }] }));
      const b = S.burnedCount || 0;
      const r = Core.apply(S, 'eu', { type: 'PICKUP_PILE', seguro: true });
      ok(r.ok && eu.hand.length === 4 && [5, 6, 8].every(v => eu.hand.some(c => c.val === v)), `Seguro ${'I'.repeat(n)}: leva só a metade de cima (3 de 5)`, eu.hand.map(c => c.val));
      ok(S.discard.map(c => c.val).join() === '3,4' && S.discardPlayGroups.length === 2 && S.burnedCount === b, `Seguro ${'I'.repeat(n)}: a metade de baixo fica no monte`);
      const usosMax = n; // 1x, 2x, 3x (redesenho B4)
      let usados = 1;
      for (let k = 0; k < 4; k++) {
        vez(S, 'eu'); S.discard = cartas(4, 5, 6, 8);
        if (Core.apply(S, 'eu', { type: 'PICKUP_PILE', seguro: true }).ok) usados++;
      }
      ok(usados === usosMax, `Seguro ${'I'.repeat(n)}: ${usosMax}x por partida`, usados);
    }
    {
      // A metade de baixo vai para a mão de quem jogou a carta de cima (redesenho B4, 2ª rodada)
      const S = mesa(comMods({ seguro_de_monte: 1 }));
      const eu = P(S, 'eu'), b1 = P(S, 'b1');
      eu.hand = cartas(3);
      S.discard = cartas(3, 4, 5, 6, 8);
      S.discardPlayGroups = S.discard.map(c => ({ playerName: 'B1', playerId: 'b1', cards: [{ ...c }] }));
      const antes = b1.hand.length;
      ok(Core.apply(S, 'eu', { type: 'PICKUP_PILE', seguro: true }).ok && b1.hand.length === antes + 2 && S.discard.length === 0, 'Seguro: a metade de baixo vai para quem jogou a carta de cima', b1.hand.length - antes);
    }
    {
      const S = mesa(comMods({ seguro_de_monte: 1 }));
      S.discard = cartas(9);
      ok(!Core.apply(S, 'eu', { type: 'PICKUP_PILE', seguro: true }).ok, 'Seguro: monte de 1 carta não divide');
      const S2 = mesa(comMods({ seguro_de_monte: 1, coracao_quente: 1 }));
      S2.discard = cartas(3, 4, 5, 6);
      const maoAntes = P(S2, 'eu').hand.length;
      const b2 = S2.burnedCount || 0;
      ok(Core.apply(S2, 'eu', { type: 'PICKUP_PILE', seguro: true, escudo: true }).ok
        && P(S2, 'eu').hand.length === maoAntes && S2.burnedCount === b2 + 2 && S2.discard.map(c => c.val).join() === '3,4',
        'Seguro + Escudo: o escudo só vale entre as que vai levar (5 e 6); as 2 de baixo ficam');
      const S3 = mesa();
      S3.discard = cartas(4, 5, 6, 8);
      ok(Core.apply(S3, 'eu', { type: 'PICKUP_PILE', seguro: true }).ok === false, 'sem a melhoria, pedir Seguro recusa');
      // Fechada que não serve (o bug do teste jogado): Seguro e Escudo valem no recolher forçado
      const S4 = mesa(comMods({ seguro_de_monte: 1 }, { escudos: 1 }));
      const e4 = P(S4, 'eu');
      e4.hand = []; e4.open = []; e4.closed = [carta(3)];
      S4.deck = [];
      S4.discard = [carta(4), carta(4, '♥'), carta(6), carta(9), carta(12), carta(13)];
      const b4 = S4.burnedCount || 0;
      ok(Core.apply(S4, 'eu', { type: 'PLAY_BLIND', cardId: e4.closed[0].id, seguro: true, escudo: true }).ok, 'Fechada que não serve: a ação com Seguro e Escudo é aceita');
      // monte com a virada: 4,4,6,9,Q,K,3 → Seguro leva as 4 de cima (9,Q,K,3); o Escudo queima os 9 e as Q
      // (os 2 menores do monte que leva) e o 3 virado (relato de 2026-12-08); sobra o K
      ok(e4.hand.map(c => c.val).join() === '13' && S4.burnedCount === b4 + 3 && S4.discard.length === 3,
        'Fechada que não serve: leva só a metade e o Escudo queima os 2 menores valores e a virada', [e4.hand.map(c => c.val), S4.discard.map(c => c.val)]);
    }

    // ♥ Rede de Segurança
    const fechadas = (S, vals) => { const eu = P(S, 'eu'); S.deck = []; eu.hand = []; eu.open = []; eu.closed = cartas(...vals); return eu; };
    for (const n of [1, 2]) {
      const S = mesa(comMods({ rede_de_seguranca: n }));
      const eu = fechadas(S, [4, 5, 6, 13]);
      let salvas = 0;
      for (let k = 0; k < 3; k++) {
        vez(S, 'eu'); S.discard = cartas(12);
        const alvo = eu.closed.find(c => !c.espiada && c.val < 12);
        if (!alvo) break;
        const antes = eu.closed.length;
        const r = Core.apply(S, 'eu', { type: 'PLAY_BLIND', cardId: alvo.id });
        if (r.ok && eu.closed.length === antes && alvo.espiada && S.turnIdx === 0 && S.discard.length === 1) salvas++;
        else break;
      }
      ok(salvas === n, `Rede ${'I'.repeat(n)}: devolve ${n} carta(s) por partida`, salvas);
    }
    {
      const S = mesa(comMods({ rede_de_seguranca: 2 }));
      const eu = fechadas(S, [4, 13]);
      S.discard = cartas(12);
      Core.apply(S, 'eu', { type: 'PLAY_BLIND', cardId: eu.closed[0].id });
      ok(eu.closed[0].espiada && S.turnIdx === 0, 'Rede: a carta volta conhecida e a vez continua');
      const r = Core.apply(S, 'eu', { type: 'PLAY_BLIND', cardId: eu.closed[0].id });
      ok(r.ok && eu.hand.length === 2 && S.turnIdx !== 0, 'Rede: virar de novo a carta já conhecida recolhe normalmente');
      const S2 = mesa(comMods({ rede_de_seguranca: 2 }));
      const eu2 = fechadas(S2, [4]);
      S2.discard = cartas(12);
      Core.apply(S2, 'eu', { type: 'PLAY_BLIND', cardId: eu2.closed[0].id });
      ok(eu2.hand.length === 2, 'Rede: a última fechada não tem outra para escolher, então recolhe');
      const S3 = mesa(comMods({ rede_de_seguranca: 3 }));
      ok(P(S3, 'eu').closed.filter(c => c.espiada).length === 1, 'Rede III: espia 1 fechada no começo');
    }

    // ♦ Bolso Fundo
    {
      const S1 = mesa(comMods({ bolso_fundo: 1 }));
      const eu = P(S1, 'eu');
      ok(eu.hand.length === 4 && Mods.tamanhoMao(eu) === 3, 'Bolso Fundo I: começa com T+1 (4) e completa até 3');
      const S2 = mesa(comMods({ bolso_fundo: 2 }));
      ok(P(S2, 'eu').hand.length === 4 && Mods.tamanhoMao(P(S2, 'eu')) === 4, 'Bolso Fundo II: T 4');
      const S3 = mesa(comMods({ bolso_fundo: 3 }));
      ok(P(S3, 'eu').hand.length === 5 && Mods.tamanhoMao(P(S3, 'eu')) === 5, 'Bolso Fundo III: T 5');
      const S4 = mesa(comMods({ bolso_fundo: 3 }, { T: 5 }));
      ok(Mods.tamanhoMao(P(S4, 'eu')) === 6, 'Bolso Fundo: T nunca passa de 6');
      // O baralho acaba: o bolso queima as n menores da mão, uma vez só, e só de quem tem o poder
      for (const n of [1, 2, 3]) {
        const S5 = mesa(comMods({ bolso_fundo: n })), eu5 = P(S5, 'eu');
        S5.deck = []; eu5.hand = cartas(4, 5, 6, 13); P(S5, 'b1').hand = cartas(4, 5, 6);
        const E5 = []; Mods.aoBaralhoAcabar(S5, E5);
        ok(E5.some(e => e.type === 'efeito' && e.id === 'bolso_fundo' && e.cards.length === n), `Bolso Fundo ${n}: avisa a tela`);
        ok([4, 5, 6].filter(v => !eu5.hand.some(c => c.val === v)).length === n && eu5.hand.some(c => c.val === 13), `Bolso Fundo ${n}: queima ${n} ao acabar o baralho`, eu5.hand.map(c => c.val));
        ok(P(S5, 'b1').hand.length === 3, `Bolso Fundo ${n}: não mexe na mão dos outros`);
        const resta = eu5.hand.length; Mods.aoBaralhoAcabar(S5, []);
        ok(eu5.hand.length === resta, `Bolso Fundo ${n}: uma vez por partida`);
        ok(Core.cloneForSim(S5).semBaralho === true, `Bolso Fundo ${n}: a simulação da IA sabe que já aconteceu`);
      }
      // Nunca a última carta: escapar fica para uma jogada
      const S6 = mesa(comMods({ bolso_fundo: 3 })), eu6 = P(S6, 'eu');
      S6.deck = []; eu6.hand = cartas(5, 6); eu6.open = []; eu6.closed = [];
      Mods.aoBaralhoAcabar(S6, []);
      ok(eu6.hand.length === 1, 'Bolso Fundo: nunca queima a sua última carta', eu6.hand.length);
    }

    // ♦ Dois na Manga
    for (const [n, extras] of [[1, [15]], [2, [15, 10]], [3, [15, 15, 10]]]) {
      const S = mesa(comMods({ dois_na_manga: n }));
      const eu = P(S, 'eu');
      const total = S.deck.length + S.players.reduce((a, p) => a + p.hand.length + p.open.length + p.closed.length, 0);
      ok(eu.hand.length === 3 + extras.length, `Dois na Manga ${'I'.repeat(n)}: ${extras.length} carta(s) extra(s)`, eu.hand.length);
      const tem = (v, q) => eu.hand.filter(c => c.val === v).length >= q;
      ok(tem(15, extras.filter(v => v === 15).length) && tem(10, extras.filter(v => v === 10).length), `Dois na Manga ${'I'.repeat(n)}: são 2 e 10`);
      ok(total === 52 + CASA.jokers, `Dois na Manga ${'I'.repeat(n)}: as cartas vêm do baralho (nenhuma criada)`, total);
    }

    // ♦ Olho Mágico
    for (const n of [1, 2, 3]) {
      const S = mesa(comMods({ olho_magico: n }));
      ok(P(S, 'eu').closed.filter(c => c.espiada).length === n && P(S, 'b1').closed.every(c => !c.espiada), `Olho Mágico ${'I'.repeat(n)}: espia ${n}`);
    }

    // ♣ Sete Afiado
    for (const n of [0, 1, 2, 3]) {
      const S = mesa(comMods(n ? { sete_afiado: n } : {}));
      const eu = P(S, 'eu');
      eu.hand = cartas(7, 5, 6); S.discard = cartas(4);
      jogar(S, 'eu', [eu.hand[0]]);
      const lim = [7, 4, 3, 3][n]; // balanço B4 (2026-12-08): antes 5, 4, 3
      const pode = [4, 5, 6, 7].filter(v => RulesEngine.isCardPlayable(S, carta(v)));
      ok(JSON.stringify(pode) === JSON.stringify([4, 5, 6, 7].filter(v => v <= lim)), `Sete Afiado ${n ? 'I'.repeat(n) : '(sem)'}: depois do 7 vale até ${lim}`, pode);
      if (n) ok(new RegExp(`igual a ${lim}`).test(RulesEngine.getInvalidMoveReason(S, carta(7))), `Sete Afiado ${'I'.repeat(n)}: o aviso diz o limite`, RulesEngine.getInvalidMoveReason(S, carta(7)));
      ok(RulesEngine.isCardPlayable(S, carta(15)) === (n !== 3), `Sete Afiado ${n ? 'I'.repeat(n) : '(sem)'}: o 2 ${n === 3 ? 'não ' : ''}vale sobre o 7`);
    }
    {
      const S = mesa(comMods({ sete_afiado: 3 }));
      S.discard = cartas(4); vez(S, 'b1');
      P(S, 'b1').hand = cartas(7, 9, 9);
      jogar(S, 'b1', [P(S, 'b1').hand[0]]);
      ok(RulesEngine.isCardPlayable(S, carta(7)), 'Sete Afiado: o 7 de outro jogador continua exigindo 7 ou menos');
    }

    // ♣ Gelo Fino
    const geloCom = (n, val) => {
      const S = mesa(comMods({ gelo_fino: n }));
      const eu = P(S, 'eu');
      eu.hand = [carta(val), carta(5), carta(6)]; S.discard = cartas(4);
      jogar(S, 'eu', [eu.hand[0]]);
      return Mods.temEstado(P(S, 'b1'), 'gelado');
    };
    ok(geloCom(1, 7) && !geloCom(1, 8), 'Gelo Fino I: o 7 gela o próximo, o 8 não');
    ok(geloCom(2, 7) && geloCom(2, 8) && !geloCom(2, 10), 'Gelo Fino II: 7 e 8 gelam');
    ok(geloCom(3, 10) && geloCom(3, 15) && geloCom(3, 7) && !geloCom(3, 9), 'Gelo Fino III: qualquer especial gela');
    {
      const S = mesa(comMods({ gelo_fino: 1 }));
      P(S, 'eu').hand = cartas(7, 5, 6); S.discard = cartas(4);
      jogar(S, 'eu', [P(S, 'eu').hand[0]]);
      const b1 = P(S, 'b1');
      b1.hand = [carta(5), carta(5, '♥'), carta(6)];
      ok(!jogar(S, 'b1', [b1.hand[0], b1.hand[1]]).ok, 'Gelo Fino: o próximo, Gelado, não joga par');
      jogar(S, 'b1', [b1.hand[0]]);
      ok(!Mods.temEstado(b1, 'gelado'), 'Gelo Fino: o Gelado acaba depois da vez dele');
    }

    // ♣ Rasteira
    for (const n of [1, 2, 3]) {
      const S = mesa(comMods({ rasteira: n }));
      const eu = P(S, 'eu');
      eu.hand = cartas(13, 5, 6); S.discard = cartas(4);
      jogar(S, 'eu', [eu.hand[0]]);
      const b1 = P(S, 'b1');
      b1.hand = cartas(5);
      Core.apply(S, 'b1', { type: 'PICKUP_PILE' });
      // Redesenho B4, 3ª rodada: perde a próxima vez; II: Marcado com monte de 6+; III: Marcado sempre
      ok(S.pularVez === 'b1', `Rasteira ${'I'.repeat(n)}: perde a próxima vez`);
      ok(Mods.temEstado(b1, 'marcado') === (n === 3), `Rasteira ${'I'.repeat(n)}: ${n === 3 ? '' : 'não '}fica Marcado (monte de 2)`);
    }
    {
      const S = mesa(comMods({ rasteira: 2 }));
      P(S, 'eu').hand = cartas(13, 5, 6); S.discard = cartas(4, 4, 5, 6, 8);
      jogar(S, 'eu', [P(S, 'eu').hand[0]]);
      P(S, 'b1').hand = cartas(5);
      Core.apply(S, 'b1', { type: 'PICKUP_PILE' });
      ok(Mods.temEstado(P(S, 'b1'), 'marcado'), 'Rasteira II: monte de 6 cartas deixa Marcado');
      // a vez do b1 é pulada: depois da sua jogada, vai para o b2
      vez(S, 'eu'); P(S, 'eu').hand = cartas(14, 5); S.discard = [];
      jogar(S, 'eu', [P(S, 'eu').hand[0]]);
      ok(S.players[S.turnIdx].id === 'b2' && !S.pularVez, 'Rasteira: quem recolheu perde a vez seguinte', S.players[S.turnIdx].id);
    }
    {
      const S = mesa(comMods({ rasteira: 1 }));
      P(S, 'eu').hand = cartas(13, 5, 6); S.discard = cartas(4);
      jogar(S, 'eu', [P(S, 'eu').hand[0]]);
      P(S, 'b1').hand = cartas(14, 5);
      jogar(S, 'b1', [P(S, 'b1').hand[0]]);
      P(S, 'b2').hand = cartas(5);
      Core.apply(S, 'b2', { type: 'PICKUP_PILE' });
      ok(S.pularVez !== 'b2', 'Rasteira: só vale para quem recolhe logo depois da sua jogada');
      const S2 = mesa(comMods({ rasteira: 1 }));
      P(S2, 'eu').hand = cartas(15, 5, 6); S2.discard = cartas(4);
      jogar(S2, 'eu', [P(S2, 'eu').hand[0]]);
      ok(S2.rasteira === null, 'Rasteira: jogar um 2 (de novo) não arma a Rasteira');
    }

    // Ciclo sem fim (2026-12-08): baralho vazio, ninguém vence o K nem o Q, e cada um é obrigado a
    // recolher o monte de 1 carta e jogá-lo de volta. Depois de 3 recolhidas por jogador do mesmo monte, ele queima
    {
      const S = mesa();
      S.deck = [];
      S.players.forEach(p => { p.hand = []; p.open = [carta(3)]; p.closed = [carta(4)]; });
      P(S, 'eu').hand = [carta(13)]; P(S, 'b2').hand = [carta(12)]; // o K e o Q se revezam entre os 3
      S.discard = []; S.discardPlayGroups = [];
      vez(S, 'eu');
      let queimou = -1, avisou = -1, avisoAntes = false;
      for (let k = 0; k < 60 && queimou < 0; k++) {
        const p = S.players[S.turnIdx];
        const r = p.hand.length ? jogar(S, p.id, [p.hand[0]]) : Core.apply(S, p.id, { type: 'PICKUP_PILE' });
        if (!r.ok) break;
        if (r.events.some(e => e.type === 'turnLog' && e.entry.action === 'PILE_BURNED_STALL')) { queimou = k; avisoAntes = avisou === k - 1; }
        if (r.events.some(e => e.type === 'avisoMesaTravada')) avisou = k;
      }
      ok(avisoAntes && avisou >= 0, 'Ciclo sem fim: a jogada logo antes da queima avisa (evento e faixa)', { avisou, queimou });
      ok(queimou > 0 && S.discard.length === 0, 'Ciclo sem fim: o mesmo monte recolhido à força queima', queimou);
      const quem = S.players[S.turnIdx];
      const r2 = quem.hand.length ? jogar(S, quem.id, [quem.hand[0]]) : Core.apply(S, quem.id, { type: 'PLAY_CARDS', handIds: [], openIds: [quem.open[0].id] });
      ok(r2.ok && S.phase !== 'PLAY' || r2.ok && S.discard.length === 1, 'Ciclo sem fim: depois da queima, a partida segue (monte livre)');
      /* Mesa parada (2026-12-08, 2º ciclo do fuzz): todos com mão, e as cartas só rodam (um joga,
         o próximo recolhe com mão: o recolher não é forçado). Antes, nada parava esse rodízio. Com a
         mesa sem queima nem escape por 600 vezes, qualquer recolher queima o monte. */
      {
        const T = mesa();
        T.deck = [];
        T.players.forEach(p => { p.hand = [carta(5), carta(5, '♥'), carta(5, '♦')]; p.open = [carta(3)]; p.closed = [carta(4)]; });
        T.discard = []; T.discardPlayGroups = [];
        vez(T, 'eu');
        let parou = -1, avisouParada = false, fim = 'limite';
        for (let k = 0; k < 3000 && parou < 0; k++) {
          const p = T.players[T.turnIdx];
          if (!p.hand.length) { fim = `mão vazia (${p.id}, vez ${k})`; break; } // a mesa andaria (não é o ciclo que este teste quer)
          // rodízio: com monte, recolhe (com mão: não é forçado); sem monte, joga a menor
          const menor = [...p.hand].sort((a, b) => a.val - b.val);
          const r = T.discard.length ? Core.apply(T, p.id, { type: 'PICKUP_PILE' }) : jogar(T, p.id, [menor[0]]);
          if (!r.ok) { fim = `recusada (${p.id}, vez ${k}, mão ${p.hand.map(c => c.val)}, monte ${T.discard.map(c => c.val)})`; break; }
          if (r.events.some(e => e.type === 'avisoMesaTravada')) avisouParada = true;
          if (r.events.some(e => e.type === 'turnLog' && e.entry.action === 'PILE_BURNED_STALL')) parou = k;
        }
        ok(parou >= 600 && avisouParada, 'Mesa parada: depois de 600 vezes sem queima nem escape, recolher (com mão) queima o monte, com aviso antes', { parou, avisouParada, fim });
      }
      const S2 = mesa();
      S2.deck = []; S2.discard = [carta(13)];
      P(S2, 'eu').hand = [carta(5)]; P(S2, 'eu').open = [carta(3)];
      vez(S2, 'eu');
      let q2 = 0;
      for (let k = 0; k < 12; k++) {
        S2.discard = [S2.discard[0] || carta(13)]; vez(S2, 'eu'); P(S2, 'eu').hand = [carta(5)];
        const r = Core.apply(S2, 'eu', { type: 'PICKUP_PILE' });
        if (r.events.some(e => e.type === 'turnLog' && e.entry.action === 'PILE_BURNED_STALL')) q2++;
      }
      ok(q2 === 0, 'Ciclo sem fim: com carta na mão (recolher por escolha), nunca queima');
    }

    // ---- C1: Eco, Xeque e Revide (andar 1 desde 2026-12-01) ------------------------------
    // ♦ Eco: mesmo valor da carta do topo → joga de novo (II/III: livre; III: Marca o próximo)
    for (const n of [1, 2, 3]) {
      const S = mesa(comMods({ eco: n }));
      const eu = P(S, 'eu');
      eu.hand = cartas(8, 5, 6); S.discard = cartas(8);
      const r = jogar(S, 'eu', [eu.hand[0]]);
      ok(r.ok && S.players[S.turnIdx].id === 'eu', `Eco ${'I'.repeat(n)}: cobrir o 8 com 8 joga de novo`);
      ok(RulesEngine.isCardPlayable(S, eu.hand.find(c => c.val === 5)) === (n >= 2), `Eco ${'I'.repeat(n)}: a jogada extra ${n >= 2 ? 'é' : 'não é'} livre`);
      ok(Mods.temEstado(P(S, 'b1'), 'marcado') === (n === 3), `Eco ${'I'.repeat(n)}: ${n === 3 ? '' : 'não '}Marca o próximo`);
      ok(r.events.some(e => e.type === 'efeito' && e.id === 'eco'), `Eco ${'I'.repeat(n)}: evento do efeito`);
      ok(/Eco: Eu joga de novo/.test(S.bannerText) && /livre/.test(S.bannerText) === (n >= 2), `Eco ${'I'.repeat(n)}: aviso na mesa`, S.bannerText);
    }
    {
      const S = mesa(comMods({ eco: 3 }));
      const eu = P(S, 'eu');
      eu.hand = cartas(9, 5, 6); S.discard = cartas(8);
      jogar(S, 'eu', [eu.hand[0]]);
      ok(S.players[S.turnIdx].id === 'b1', 'Eco: valor diferente do topo passa a vez');
      const S2 = mesa(comMods({ eco: 3 }));
      P(S2, 'eu').hand = cartas(10, 5, 6); S2.discard = cartas(10);
      const antes = S2.burnedCount || 0;
      jogar(S2, 'eu', [P(S2, 'eu').hand[0]]);
      ok(queimou(S2, antes) && S2.players[S2.turnIdx].id === 'b1' && !S2.freePlayAfter2, 'Eco: o 10 sobre 10 só queima (after10 next), sem jogada extra');
      const S3 = mesa(comMods({ eco: 3 }));
      P(S3, 'eu').hand = cartas(15, 5, 6); S3.discard = cartas(15);
      jogar(S3, 'eu', [P(S3, 'eu').hand[0]]);
      ok(!Mods.temEstado(P(S3, 'b1'), 'marcado'), 'Eco: o 2 sobre 2 não dispara (o 2 já joga de novo)');
      const S4 = mesa({ jogadores: { b1: { mods: { eco: 3 } } } });
      P(S4, 'eu').hand = cartas(8, 5, 6); S4.discard = cartas(4);
      jogar(S4, 'eu', [P(S4, 'eu').hand[0]]);
      ok(S4.players[S4.turnIdx].id === 'b1', 'Eco: só vale para quem tem');
    }

    // Fechada espiada (Olho Mágico) nunca entra em jogada de grupo, mesmo igual a uma aberta
    {
      const S = mesa(comMods({ olho_magico: 3 }));
      const eu = P(S, 'eu');
      S.deck = []; eu.hand = []; eu.open = cartas(5, 9); eu.closed = cartas(5, 12);
      eu.closed.forEach(c => { c.espiada = true; });
      S.discard = cartas(4);
      const antes = JSON.stringify([eu.open.map(c => c.id), eu.closed.map(c => c.id), S.discard.length]);
      const r = Core.apply(S, 'eu', { type: 'PLAY_CARDS', handIds: [], openIds: [eu.open[0].id, eu.closed[0].id] });
      ok(!r.ok && JSON.stringify([eu.open.map(c => c.id), eu.closed.map(c => c.id), S.discard.length]) === antes, 'Espiada: aberta + fechada igual em dupla é recusada e a mesa fica intacta');
      ok(!Core.apply(S, 'eu', { type: 'PLAY_CARDS', handIds: [eu.closed[0].id], openIds: [] }).ok, 'Espiada: fechada pela mão também é recusada');
      ok(Core.apply(S, 'eu', { type: 'PLAY_CARDS', handIds: [], openIds: [eu.open[0].id] }).ok && eu.closed.length === 2, 'Espiada: a aberta sozinha vale e a fechada fica no lugar');
    }

    // Eco com cartas fechadas: na vez extra, a fechada desconhecida que não serve vai para a
    // mão e a vez passa (sem recolher); a espiada e a fora da vez extra seguem a regra normal
    {
      const montar = (espiar) => {
        const S = mesa(comMods({ eco: 1 }));
        const eu = P(S, 'eu');
        S.deck = []; eu.hand = []; eu.open = []; eu.closed = cartas(8, 4, 12); S.discard = cartas(5, 8);
        if (espiar) eu.closed[1].espiada = true;
        Core.apply(S, 'eu', { type: 'PLAY_BLIND', cardId: eu.closed[0].id }); // 8 sobre 8: Eco
        return { S, eu };
      };
      const a = montar(false);
      ok(a.S.ecoPendente === 'eu', 'Eco fechada: 8 virado sobre 8 abre a vez extra');
      const quatro = a.eu.closed.find(c => c.val === 4);
      const r = Core.apply(a.S, 'eu', { type: 'PLAY_BLIND', cardId: quatro.id });
      ok(r.ok && a.eu.hand.length === 1 && a.eu.hand[0].val === 4 && a.S.discard.length === 3 && a.S.players[a.S.turnIdx].id === 'b1' && a.eu.closed.length === 1,
        'Eco fechada: o 4 que não serve vai para a mão, o monte fica e a vez passa', { mao: a.eu.hand.map(c => c.val), monte: a.S.discard.length });
      ok(/foi para a mão/.test(a.S.bannerText) && r.events.some(e => e.type === 'turnLog' && e.entry.action === 'ECO_BLIND_MISS'), 'Eco fechada: aviso e log');
      const b = montar(true);
      const q2 = b.eu.closed.find(c => c.val === 4);
      Core.apply(b.S, 'eu', { type: 'PLAY_BLIND', cardId: q2.id });
      ok(b.eu.hand.length === 4 && b.S.discard.length === 0, 'Eco fechada: a espiada que não serve segue a regra normal (recolhe o monte)', b.eu.hand.map(c => c.val));
      const S3 = mesa(comMods({ eco: 1 }));
      const e3 = P(S3, 'eu');
      S3.deck = []; e3.hand = []; e3.open = []; e3.closed = cartas(4, 12); S3.discard = cartas(8);
      Core.apply(S3, 'eu', { type: 'PLAY_BLIND', cardId: e3.closed[0].id });
      ok(e3.hand.length === 2 && S3.discard.length === 0, 'Eco fechada: fora da vez extra, a fechada que não serve recolhe o monte normalmente');
    }

    // Eco: a jogada extra é opcional (PASS_TURN)
    {
      const S = mesa(comMods({ eco: 1 }));
      const eu = P(S, 'eu');
      eu.hand = cartas(14, 5, 6); S.discard = cartas(14); // Ás sobre Ás: nada serve depois
      jogar(S, 'eu', [eu.hand[0]]);
      ok(S.ecoPendente === 'eu' && S.players[S.turnIdx].id === 'eu', 'Eco: depois do Ás sobre Ás, a vez extra fica pendente');
      const naoPode = Core.apply(S, 'b1', { type: 'PASS_TURN' });
      ok(!naoPode.ok, 'Eco: só quem tem a vez extra pode passar');
      const r = Core.apply(S, 'eu', { type: 'PASS_TURN' });
      ok(r.ok && S.players[S.turnIdx].id === 'b1' && !S.ecoPendente && S.discard.length === 2, 'Eco: passar entrega a vez sem recolher o monte');
      ok(r.events.some(e => e.type === 'turnLog' && e.entry.action === 'PASS_TURN') && /passou a vez/.test(S.bannerText), 'Eco: passar fica no log e no aviso');
      ok(!Core.apply(S, 'b1', { type: 'PASS_TURN' }).ok, 'Eco: fora da vez extra, passar é recusado');
      const S2 = mesa(comMods({ eco: 2 }));
      P(S2, 'eu').hand = cartas(9, 5, 6); S2.discard = cartas(9);
      jogar(S2, 'eu', [P(S2, 'eu').hand[0]]);
      Core.apply(S2, 'eu', { type: 'PASS_TURN' });
      ok(!S2.freePlayAfter2 && !RulesEngine.isCardPlayable(S2, carta(5)), 'Eco II: ao passar, a jogada livre não passa para o próximo');
      const S3 = mesa(comMods({ eco: 1 }));
      P(S3, 'eu').hand = cartas(8, 5, 6); S3.discard = cartas(8);
      jogar(S3, 'eu', [P(S3, 'eu').hand[0]]);
      jogar(S3, 'eu', [P(S3, 'eu').hand.find(c => c.val >= 8) || P(S3, 'eu').hand[0]]);
      ok(!S3.ecoPendente || S3.players[S3.turnIdx].id === 'eu', 'Eco: jogar na vez extra encerra a pendência (ou abre outra, se for outro Eco)');
      const S4 = mesa({ personas: { b1: 'medium' }, jogadores: { b1: { mods: { eco: 1 } } } });
      vez(S4, 'b1'); P(S4, 'b1').hand = cartas(14, 4, 5); S4.discard = cartas(14);
      Core.apply(S4, 'b1', AIEngine.decideTurnAction(S4, S4.turnIdx));
      const a = S4.ecoPendente === 'b1' ? AIEngine.decideTurnAction(S4, S4.turnIdx) : null;
      ok(a && a.type === 'PASS_TURN', 'Eco: o bot sem carta que sirva passa em vez de recolher', a);
      const sim = Core.cloneForSim(S4);
      ok(sim.ecoPendente === 'b1', 'Eco: a cópia para simulação guarda a vez extra');
      const N = mesa({ jogadores: {} });
      delete N.escalada;
      ok(!Core.apply(N, 'eu', { type: 'PASS_TURN' }).ok, 'Mesa comum: passar a vez não existe');
    }

    // ♣ Xeque: o próximo recolhe logo depois da sua jogada → você queima a menor carta
    const xeque = (n, monte, mao = [13, 5, 6]) => {
      const S = mesa(comMods({ xeque: n }));
      const eu = P(S, 'eu');
      eu.hand = cartas(...mao); S.discard = cartas(...monte);
      jogar(S, 'eu', [eu.hand[0]]);
      P(S, 'b1').hand = cartas(4);
      const antes = S.burnedCount || 0;
      const r = Core.apply(S, 'b1', { type: 'PICKUP_PILE' });
      return { S, eu, r, queimadas: (S.burnedCount || 0) - antes };
    };
    {
      const a = xeque(1, [4, 4, 5, 6, 6]); // monte de 6 com o K
      ok(a.queimadas === 1 && !a.eu.hand.some(c => c.val === 5), 'Xeque I: monte de 6 → queima a menor carta (o 5)', a.eu.hand.map(c => c.val));
      ok(a.r.events.some(e => e.type === 'efeito' && e.id === 'xeque'), 'Xeque: evento do efeito');
      ok(/Xeque: Eu queimou a menor carta/.test(a.S.bannerText), 'Xeque: aviso na mesa', a.S.bannerText);
      ok(xeque(1, [4, 4, 5, 6]).queimadas === 0, 'Xeque I: monte de 5 não dispara');
      ok(xeque(2, [4]).queimadas === 0, 'Xeque II: monte de 2 não dispara');
      ok(xeque(2, [4, 4]).queimadas === 1, 'Xeque II: monte de 3 → queima 1');
      ok(xeque(3, [4]).queimadas === 1, 'Xeque III: monte pequeno → queima 1');
      ok(xeque(3, [3, 3, 4, 4, 5, 5, 6]).queimadas === 2, 'Xeque III: monte de 8 → queima 2');
      const b = xeque(2, [4, 4], [13, 15, 15]); // depois do K compra 1; o Xeque queima essa, não um 2
      ok(b.eu.hand.length === 2 && b.eu.hand.every(c => c.val === 15), 'Xeque: guarda o 2 e queima a menor', b.eu.hand.map(c => c.val));
    }
    {
      const S = mesa(comMods({ xeque: 2 }));
      P(S, 'eu').hand = cartas(13, 5, 6); S.discard = cartas(4);
      jogar(S, 'eu', [P(S, 'eu').hand[0]]);
      P(S, 'b1').hand = cartas(14, 5);
      jogar(S, 'b1', [P(S, 'b1').hand[0]]);
      P(S, 'b2').hand = cartas(5);
      const antes = S.burnedCount || 0;
      Core.apply(S, 'b2', { type: 'PICKUP_PILE' });
      ok((S.burnedCount || 0) === antes, 'Xeque: só vale para quem recolhe logo depois da sua jogada');
      const S2 = mesa(comMods({ xeque: 3 }));
      const eu = P(S2, 'eu');
      S2.deck = []; eu.hand = cartas(13); eu.open = []; eu.closed = cartas(5); S2.discard = cartas(3, 3, 4, 4, 5, 5, 6);
      jogar(S2, 'eu', [eu.hand[0]]);
      P(S2, 'b1').hand = cartas(4);
      Core.apply(S2, 'b1', { type: 'PICKUP_PILE' });
      ok(eu.closed.length === 1 && !eu.escaped, 'Xeque: não queima a última carta (escapar fica para uma jogada)');
      const S3 = mesa(comMods({ xeque: 2 }));
      const e3 = P(S3, 'eu');
      S3.deck = []; e3.hand = cartas(13); e3.open = []; e3.closed = cartas(12, 3, 8); S3.discard = cartas(4, 4); // monte de 3 com o K (Xeque II)
      jogar(S3, 'eu', [e3.hand[0]]);
      P(S3, 'b1').hand = cartas(4);
      Core.apply(S3, 'b1', { type: 'PICKUP_PILE' });
      ok(e3.closed.length === 2 && !e3.closed.some(x => x.val === 3), 'Xeque: só com fechadas, queima a menor fechada', e3.closed.map(x => x.val));
    }

    // ♥ Revide: depois de recolher, você joga em seguida (1x, 2x, 3x por partida)
    for (const n of [1, 2, 3]) {
      const S = mesa(comMods({ revide: n }));
      const eu = P(S, 'eu');
      let seguidas = 0;
      for (let i = 0; i < 4; i++) {
        vez(S, 'eu'); eu.hand = cartas(4, 5); S.discard = cartas(14);
        Core.apply(S, 'eu', { type: 'PICKUP_PILE' });
        if (S.players[S.turnIdx].id === 'eu') seguidas++;
      }
      ok(seguidas === n, `Revide ${'I'.repeat(n)}: joga em seguida ${n}x por partida`, seguidas);
      if (n === 1) { vez(S, 'eu'); const R2 = mesa(comMods({ revide: 1 })); const e2 = P(R2, 'eu'); e2.hand = cartas(4); R2.discard = cartas(14); Core.apply(R2, 'eu', { type: 'PICKUP_PILE' }); ok(/Eu revida e joga em seguida/.test(R2.bannerText), 'Revide: aviso na mesa', R2.bannerText); }
    }
    {
      const S = mesa(comMods({ revide: 1 }));
      const eu = P(S, 'eu');
      S.deck = []; eu.hand = []; eu.open = []; eu.closed = cartas(4, 9); S.discard = cartas(14);
      Core.apply(S, 'eu', { type: 'PLAY_BLIND', cardId: eu.closed[0].id });
      ok(S.players[S.turnIdx].id === 'eu' && eu.hand.length === 2, 'Revide: vale também quando a carta fechada não serve');
      ok(RulesEngine.isCardPlayable(S, eu.hand[0]), 'Revide: com o monte vazio, qualquer carta serve');
    }
    {
      // "sempre há escolha" (relato de 2026-12-09): guardar o Revide ao recolher passa a vez e não gasta
      const S = mesa(comMods({ revide: 1 }));
      const eu = P(S, 'eu');
      vez(S, 'eu'); eu.hand = cartas(4, 5); S.discard = cartas(14);
      ok(Mods.perguntasNoRecolher(S, eu).some(q => q.id === 'revide'), 'Revide: pegar o monte pergunta usar ou guardar');
      Core.apply(S, 'eu', { type: 'PICKUP_PILE', guardar: ['revide'] });
      ok(S.players[S.turnIdx].id !== 'eu' && !Mods.usos(eu, 'revide') && !S.revideGuardado, 'Revide guardado: a vez passa e o uso fica');
      vez(S, 'eu'); S.discard = cartas(14);
      Core.apply(S, 'eu', { type: 'PICKUP_PILE' });
      ok(S.players[S.turnIdx].id === 'eu', 'Revide guardado: vale no próximo recolher');
    }

    // Compatibilidade com as regras (spec 8.5)
    ok(!Mods.compativel(Mods.porId('sete_afiado'), { ...CASA, p7: false }) && Mods.compativel(Mods.porId('sete_afiado'), CASA), 'Regras: Sete Afiado precisa do 7 ligado');
    ok(!Mods.compativel(Mods.porId('dois_na_manga'), { ...CASA, p2: false }), 'Regras: Dois na Manga precisa do 2 ligado');
    ok(Mods.compativel(Mods.porId('nove_ardente'), { ...CASA, p2: false, p7: false, p10: false }), 'Regras: Nove Ardente serve para qualquer regra');

    // IA com as melhorias
    {
      const S = mesa({ personas: { b1: 'medium' }, jogadores: { b1: { mods: { seguro_de_monte: 1, coracao_quente: 1 } } } });
      const b1 = P(S, 'b1');
      b1.hand = cartas(3); S.discard = cartas(4, 5, 6, 8, 12, 13);
      vez(S, 'b1');
      const a = AIEngine.decideTurnAction(S, S.turnIdx);
      ok(a.type === 'PICKUP_PILE' && a.seguro && a.escudo === true, 'IA: recolhe com Seguro e Escudo', a);
      const b = S.burnedCount || 0;
      ok(Core.apply(S, 'b1', a).ok && S.burnedCount > b, 'IA: o motor aceita o Seguro e o Escudo do bot');
      const S2 = mesa({ personas: { b1: 'easy' }, jogadores: { b1: {} } });
      const b2 = P(S2, 'b1');
      S2.deck = []; b2.hand = []; b2.open = [];
      b2.closed = [carta(4), carta(13), carta(5)];
      b2.closed[1].espiada = true; b2.closed[0].espiada = true;
      S2.discard = cartas(12); vez(S2, 'b1');
      const c = AIEngine.decideTurnAction(S2, S2.turnIdx);
      ok(c.type === 'PLAY_BLIND' && c.cardId === b2.closed[1].id, 'IA: vira a fechada espiada que serve');
      b2.closed[1].espiada = false;
      b2.closed = [b2.closed[0], b2.closed[2]];
      const d = AIEngine.decideTurnAction(S2, S2.turnIdx);
      ok(d.cardId === b2.closed[1].id, 'IA: evita a fechada espiada que não serve');
    }
  }

  /* ==========================================================================
     A3: níveis efetivos, traços, regras fixas dos bosses e relíquias de boss
     ========================================================================== */
  const CLASSICO = { ...CASA, jokers: 0, pjoker: false, after10: 'again', burn48: true };
  const comBoss = (id, extra = {}) => ({ jogadores: { eu: {}, ...(extra.jogadores || {}) }, boss: { id, bossId: 'b1', alvo: 'eu' }, rules: extra.rules });
  const mesaBoss = (id, extra = {}) => {
    const S = mesa({ rules: extra.rules || CASA, jogadores: { eu: {}, ...(extra.jogadores || {}) } });
    S.boss = { id, bossId: 'b1', alvo: 'eu' };
    return S;
  };

  function casosA3() {
    // Níveis efetivos
    {
      const m = Mods.nivelEfetivo({ nove_ardente: 1, sete_afiado: 1, olho_magico: 1 }, ['catalisador']);
      ok(m.nove_ardente === 2 && m.sete_afiado === 2 && m.catalisador === 1, 'Catalisador: melhorias no nível I contam como II', m);
      const t = Mods.nivelEfetivo({ nove_ardente: 2, trinca_fatal: 3, sete_afiado: 1 }, ['talisma_espadas']);
      ok(t.nove_ardente === 3 && t.trinca_fatal === 3 && t.sete_afiado === 1, 'Talismã de Espadas: +1 só no naipe, até III', t);
      const ct = Mods.nivelEfetivo({ sete_afiado: 1 }, ['cetro_de_gelo']);
      ok(ct.sete_afiado === 3 && !ct.gelo_fino, 'Cetro de Gelo: eleva Sete Afiado para III e não dá Gelo Fino a quem não tem', ct);
      const cc = Mods.nivelEfetivo({ olho_magico: 1 }, ['caco_de_espelho']);
      ok(cc.olho_magico === 3 && cc.caco_de_espelho === 1, 'Caco de Espelho: eleva Olho Mágico para III', cc);
      const tc = Mods.nivelEfetivo({ gelo_fino: 1 }, ['catalisador', 'talisma_paus']);
      ok(tc.gelo_fino === 3, 'Catalisador + Talismã: I → II → III', tc);
    }
    // Traços
    {
      const a = Mods.modsDeTracos(['acumulador', 'teimoso', 'inexistente'], 10);
      ok(a.bolso_fundo === 1 && a.seguro_de_monte === 1 && Object.keys(a).length === 2, 'Traços: viram as melhorias equivalentes', a);
      ok(Mods.modsDeTracos(['incendiario'], 15).nove_ardente === 1 && Mods.modsDeTracos(['incendiario'], 16).nove_ardente === 2 && Mods.modsDeTracos(['incendiario'], 26).nove_ardente === 3, 'Traços: nível I até a 15, II até a 25, III depois');
      ok(['acumulador', 'incendiario', 'trapaceiro', 'teimoso', 'sortudo'].every(id => Mods.porId(id).etapa === 'A3'), 'Traços: os 5 básicos são do Modo I');
    }
    // Catalisador: +1 uso
    {
      const S = mesa(comMods({ nove_ardente: 1, catalisador: 1 }));
      const eu = P(S, 'eu');
      let q = 0;
      for (let i = 0; i < 3; i++) {
        vez(S, 'eu'); eu.hand = cartas(9, 5, 6); S.discard = cartas(4);
        const b = S.burnedCount || 0;
        jogar(S, 'eu', [eu.hand[0]]);
        if (queimou(S, b)) q++;
      }
      ok(q === 2, 'Catalisador: Nove Ardente I queima 2x por partida', q);
    }
    // Coringa Particular
    {
      const S = mesa(comMods({ coringa_particular: 1 }));
      ok(P(S, 'eu').hand.length === 4 && P(S, 'eu').hand.some(c => c.isJoker), 'Coringa Particular: começa com um Coringa na mão');
      const S2 = mesa({ rules: CLASSICO, ...comMods({ coringa_particular: 1 }) });
      ok(P(S2, 'eu').hand.length === 3, 'Coringa Particular: sem Coringa nas regras, nada muda');
    }
    // Escudo de Monte
    {
      const S = mesa(comMods({ escudo_de_monte: 1 }));
      const eu = P(S, 'eu');
      eu.hand = cartas(3); S.discard = cartas(4, 5, 13);
      const b = S.burnedCount || 0;
      const r = Core.apply(S, 'eu', { type: 'PICKUP_PILE', queimarMonte: true });
      ok(r.ok && S.discard.length === 0 && S.burnedCount === b + 3 && eu.hand.length === 1 && S.turnIdx === 1, 'Escudo de Monte: o monte é queimado no lugar de recolher e a vez passa');
      ok(r.events.some(e => e.type === 'flight' && e.fx && e.fx.burned && e.fx.sfxTag === 'BURN10'), 'Escudo de Monte: manda a animação de queima para a tela');
      vez(S, 'eu'); S.discard = cartas(4, 5);
      ok(!Core.apply(S, 'eu', { type: 'PICKUP_PILE', queimarMonte: true }).ok, 'Escudo de Monte: 1x por partida');
      const S2 = mesa();
      S2.discard = cartas(4, 5);
      ok(!Core.apply(S2, 'eu', { type: 'PICKUP_PILE', queimarMonte: true }).ok || !S2.escalada, 'Escudo de Monte: sem a relíquia, recusa');
      const S3 = mesa(comMods({ escudo_de_monte: 1, catalisador: 1 }));
      let n = 0;
      for (let i = 0; i < 3; i++) { vez(S3, 'eu'); S3.discard = cartas(4, 5); if (Core.apply(S3, 'eu', { type: 'PICKUP_PILE', queimarMonte: true }).ok) n++; }
      ok(n === 2, 'Escudo de Monte + Catalisador: 2x', n);
    }
    // Pá do Coveiro e Lápide
    {
      const S = mesa(comMods({ pa_do_coveiro: 1 }));
      const eu = P(S, 'eu');
      eu.hand = cartas(10, 5, 6); S.discard = cartas(4);
      const b = S.burnedCount || 0;
      jogar(S, 'eu', [eu.hand[0]]);
      ok(queimou(S, b) && S.turnIdx === 0, 'Pá do Coveiro: o 10 queima e você joga de novo');
      const S2 = mesa({ rules: CLASSICO, ...comMods({ pa_do_coveiro: 1 }) });
      const eu2 = P(S2, 'eu');
      S2.deck = [];
      eu2.hand = cartas(10, 5, 6); S2.discard = cartas(4);
      const b2 = S2.burnedCount || 0;
      jogar(S2, 'eu', [eu2.hand[0]]);
      ok(eu2.hand.map(c => c.val).join() === '6' && S2.burnedCount === b2 + 3, 'Pá do Coveiro: se a regra já dá jogar de novo, queima também a sua menor carta', eu2.hand.map(c => c.val));
      const S2b = mesa({ rules: CLASSICO, ...comMods({ pa_do_coveiro: 1 }) });
      const eu2b = Object.assign(P(S2b, 'eu'), { hand: cartas(10, 4), open: [], closed: [] });
      S2b.deck = []; S2b.discard = cartas(4);
      jogar(S2b, 'eu', [eu2b.hand[0]]);
      ok(eu2b.hand.length === 1 && !eu2b.escaped, 'Pá do Coveiro: nunca queima a última carta', eu2b.hand.length);
      const S3 = mesa(comMods({ lapide: 1 }));
      P(S3, 'eu').hand = cartas(10, 5, 6); S3.discard = cartas(4);
      const antes = P(S3, 'b1').hand.length;
      jogar(S3, 'eu', [P(S3, 'eu').hand[0]]);
      ok(P(S3, 'b1').hand.length === antes + 1, 'Lápide: quando você queima, o próximo compra 1');
    }
    // Cetro de Gelo e Coroa Gelada
    {
      const S = mesa(comMods({ cetro_de_gelo: 1 }));
      P(S, 'eu').hand = cartas(7, 5, 6); S.discard = cartas(4);
      jogar(S, 'eu', [P(S, 'eu').hand[0]]);
      ok(!RulesEngine.isCardPlayable(S, carta(15)) && RulesEngine.isCardPlayable(S, carta(5)), 'Cetro de Gelo: sobre o seu 7, o 2 não serve');
      ok(/Cetro/.test(RulesEngine.getInvalidMoveReason(S, carta(15))), 'Cetro de Gelo: o aviso diz o motivo');
      ok(RulesEngine.isCardPlayable(S, carta(10)), 'Cetro de Gelo: o 10 continua servindo');
      const S2 = mesa();
      P(S2, 'eu').hand = cartas(7, 5, 6); S2.discard = cartas(4);
      jogar(S2, 'eu', [P(S2, 'eu').hand[0]]);
      ok(RulesEngine.isCardPlayable(S2, carta(15)), 'sem o Cetro, o 2 foge do 7');

      const C = mesa(comMods({ coroa_gelada: 1 }));
      P(C, 'eu').hand = cartas(8, 5, 6); C.discard = cartas(4);
      const r = Core.apply(C, 'eu', { type: 'PLAY_CARDS', handIds: [P(C, 'eu').hand[0].id], openIds: [], coroa: true });
      ok(r.ok && C.players[C.turnIdx].id === 'b2', 'Coroa Gelada: o próximo perde a vez');
      vez(C, 'eu'); P(C, 'eu').hand = cartas(9, 5); C.discard = cartas(4);
      ok(!Core.apply(C, 'eu', { type: 'PLAY_CARDS', handIds: [P(C, 'eu').hand[0].id], openIds: [], coroa: true }).ok, 'Coroa Gelada: 1x por partida');
      const C2 = mesa();
      P(C2, 'eu').hand = cartas(8, 5); C2.discard = cartas(4);
      ok(!Core.apply(C2, 'eu', { type: 'PLAY_CARDS', handIds: [P(C2, 'eu').hand[0].id], openIds: [], coroa: true }).ok, 'Coroa Gelada: sem a relíquia, recusa');
    }
    // Bolsa do Barão, Herança, Caco de Espelho, Reflexo
    {
      const S = mesa(comMods({ bolsa_do_barao: 1 }));
      S.discard = cartas(4, 5);
      Core.apply(S, 'eu', { type: 'PICKUP_PILE' });
      ok(Mods.temEstado(P(S, 'b1'), 'sobrecarregado') && Mods.tamanhoMao(P(S, 'b1')) === 5, 'Bolsa do Barão: ao recolher, o próximo fica Sobrecarregado +2');

      const H = mesa(comMods({ heranca: 1 }));
      P(H, 'eu').hand = cartas(3);
      H.discard = cartas(4, 5, 6, 13);
      const ids = H.discard.slice(0, 3).map(c => c.id);
      ok(!Core.apply(H, 'eu', { type: 'PICKUP_PILE', herancaIds: [...ids, H.discard[3].id] }).ok, 'Herança: no máximo 3');
      const b = H.burnedCount || 0;
      ok(Core.apply(H, 'eu', { type: 'PICKUP_PILE', herancaIds: ids }).ok && P(H, 'eu').hand.length === 2 && H.burnedCount === b + 3, 'Herança: queima até 3 das recolhidas');
      const H2 = mesa();
      H2.discard = cartas(4, 5);
      ok(!Core.apply(H2, 'eu', { type: 'PICKUP_PILE', herancaIds: [H2.discard[0].id] }).ok || !H2.escalada, 'Herança: sem a relíquia, recusa');

      const Cc = mesa(comMods({ caco_de_espelho: 1 }));
      ok(P(Cc, 'eu').closed.every(c => c.espiada), 'Caco de Espelho: você vê todas as suas fechadas');

      const R = mesa(comMods({ reflexo: 1 }));
      const eu = P(R, 'eu');
      eu.hand = cartas(3); R.discard = cartas(4, 5, 13);
      const b2 = P(R, 'b2').hand.length;
      const r = Core.apply(R, 'eu', { type: 'PICKUP_PILE', reflexo: true });
      ok(r.ok && eu.hand.length === 1 && P(R, 'b2').hand.length === b2 + 3 && R.players[R.turnIdx].id === 'b1', 'Reflexo: quem recolhe é o jogador anterior e a vez passa');
      vez(R, 'eu'); R.discard = cartas(4, 5);
      ok(!Core.apply(R, 'eu', { type: 'PICKUP_PILE', reflexo: true }).ok, 'Reflexo: 1x por partida');
    }

    // Bosses: regra fixa
    {
      const S = mesaBoss('coveiro');
      const eu = P(S, 'eu');
      eu.hand = cartas(10, 5, 6); S.discard = cartas(13);
      ok(!RulesEngine.isCardPlayable(S, eu.hand[0]), 'O Coveiro: o seu 10 não vai sobre o K');
      S.discard = cartas(5);
      jogar(S, 'eu', [eu.hand[0]]);
      ok(S.discard.length === 2 && S.discard[1].val === 10, 'O Coveiro: o seu 10 não queima');
      vez(S, 'b2'); P(S, 'b2').hand = cartas(10, 5); S.discard = cartas(13);
      const b = S.burnedCount || 0;
      jogar(S, 'b2', [P(S, 'b2').hand[0]]);
      ok(queimou(S, b), 'O Coveiro: o 10 dos outros queima');
      const G = mesaBoss('coveiro', { jogadores: { eu: { estados: { gelado: { vezes: 1 } } } } });
      G.discard = cartas(5);
      ok(RulesEngine.isCardPlayable(G, carta(10)), 'O Coveiro + Gelado: o 10 comum não é bloqueado');
    }
    {
      const S = mesaBoss('rainha');
      vez(S, 'b1'); P(S, 'b1').hand = cartas(7, 9); S.discard = cartas(4);
      jogar(S, 'b1', [P(S, 'b1').hand[0]]);
      ok(!RulesEngine.isCardPlayable(S, carta(6)) && RulesEngine.isCardPlayable(S, carta(5)), 'Rainha do Gelo: o 7 de qualquer um exige 5 ou menos');
      const S2 = mesaBoss('rainha', { jogadores: { eu: { mods: { sete_afiado: 3 } } } });
      P(S2, 'eu').hand = cartas(7, 9); S2.discard = cartas(4);
      jogar(S2, 'eu', [P(S2, 'eu').hand[0]]);
      ok(!RulesEngine.isCardPlayable(S2, carta(4)) && RulesEngine.isCardPlayable(S2, carta(3)), 'Rainha do Gelo + Sete Afiado III: vale o menor (3)');
    }
    {
      const S = mesaBoss('barao');
      const eu = P(S, 'eu');
      eu.hand = cartas(3); S.discard = cartas(4, 5);
      const deck = S.deck.length;
      Core.apply(S, 'eu', { type: 'PICKUP_PILE' });
      ok(eu.hand.length === 5 && S.deck.length <= deck - 2, 'Barão do Monte: ao recolher, você compra mais 2', eu.hand.length);
      vez(S, 'b2'); P(S, 'b2').hand = cartas(3); S.discard = cartas(4, 5);
      Core.apply(S, 'b2', { type: 'PICKUP_PILE' });
      ok(P(S, 'b2').hand.length === 3, 'Barão do Monte: só vale para você');
    }
    {
      const slots = [{ id: 'eu', name: 'Eu', type: 'human' }, { id: 'b1', name: 'B1', type: 'bot', persona: 'hard' }, { id: 'b2', name: 'B2', type: 'bot', persona: 'easy' }];
      const { state } = Core.deal({ rules: CASA, slots, seed: SEED, mode: 'escalada', escalada: { jogadores: {}, boss: { id: 'espelho', bossId: 'b1', alvo: 'eu' } } });
      const eu = state.players.find(p => p.id === 'eu');
      ok(eu.closed.length === 6 && eu.open.length === 0, 'O Espelho: 6 fechadas e nenhuma aberta');
      ok(state.players.filter(p => p.id !== 'eu').every(p => p.closed.length === 3 && p.open.length === 3), 'O Espelho: só você');
      ok(Core.cloneForSim(state).boss.id === 'espelho', 'Cópia para simulação leva o boss');
    }

    // IA com as relíquias
    {
      const S = mesa({ personas: { b1: 'medium' }, jogadores: { b1: { mods: { escudo_de_monte: 1 } } } });
      P(S, 'b1').hand = cartas(3); S.discard = cartas(4, 5, 6, 8, 13); vez(S, 'b1');
      const a = AIEngine.decideTurnAction(S, S.turnIdx);
      ok(a.type === 'PICKUP_PILE' && a.queimarMonte && Core.apply(S, 'b1', a).ok, 'IA: usa o Escudo de Monte com monte grande', a);
      const H = mesa({ personas: { b1: 'medium' }, jogadores: { b1: { mods: { heranca: 1 } } } });
      P(H, 'b1').hand = cartas(3); H.discard = cartas(4, 5, 6, 8, 13); vez(H, 'b1');
      const h = AIEngine.decideTurnAction(H, H.turnIdx);
      ok(h.herancaIds && h.herancaIds.length === 3 && Core.apply(H, 'b1', h).ok, 'IA: usa a Herança', h);
      const C = mesa({ personas: { b1: 'medium' }, jogadores: { b1: { mods: { coroa_gelada: 1 } } } });
      P(C, 'b1').hand = cartas(8, 5); C.discard = cartas(4); vez(C, 'b1');
      const b2 = P(C, 'b2'); C.deck = []; b2.hand = cartas(9); b2.open = []; b2.closed = cartas(5);
      const c = AIEngine.decideTurnAction(C, C.turnIdx);
      ok(c.coroa === true && Core.apply(C, 'b1', c).ok, 'IA: usa a Coroa Gelada quando o próximo está perto de escapar', c);
    }
  }

  /* ---- Sempre há escolha (2026-12-06): toda vez extra deixa passar, e poder de uso limitado
     só é gasto quando a pessoa escolhe usar ---------------------------------------------------- */
  function casosEscolha() {
    const jogar = (S, id, cs, extra = {}) => Core.apply(S, id, { type: 'PLAY_CARDS', handIds: cs.map(c => c.id), openIds: [], ...extra });
    const comMods = (mods) => ({ jogadores: { eu: { mods } } });
    const prox = (S) => S.players[S.turnIdx].id;
    // Mesa comum (sem Escalada): o 2 dá outra jogada, que pode ser passada
    {
      const S = mesa({ jogadores: {} });
      delete S.escalada;
      const eu = P(S, 'eu');
      ok(!Core.apply(S, 'eu', { type: 'PASS_TURN' }).ok, 'Mesa comum: fora de uma vez extra, passar é recusado');
      const dois = carta(15); eu.hand = [dois, carta(6), carta(8)]; S.discard = cartas(9);
      jogar(S, 'eu', [dois]);
      ok(S.vezExtra === 'eu' && prox(S) === 'eu', 'Mesa comum: depois do 2, a vez extra é sua (e opcional)');
      const r = Core.apply(S, 'eu', { type: 'PASS_TURN' });
      ok(r.ok && prox(S) === 'b1' && !S.vezExtra && !S.freePlayAfter2, 'Mesa comum: depois do 2, dá para passar a vez');
      ok(RulesEngine.isCardPlayable(S, carta(3)), 'Mesa comum: depois de passar sobre o 2, o próximo joga qualquer carta');
    }
    // Mesa comum: o 10 com "joga de novo" também pode ser passado; com "próximo", não há vez extra
    {
      const S = mesa({ jogadores: {}, rules: { ...CASA, after10: 'again' } });
      delete S.escalada;
      const eu = P(S, 'eu');
      const dez = carta(10); eu.hand = [dez, carta(6)]; S.discard = cartas(9);
      jogar(S, 'eu', [dez]);
      ok(S.vezExtra === 'eu' && Core.apply(S, 'eu', { type: 'PASS_TURN' }).ok && prox(S) === 'b1', 'Mesa comum: o 10 com "joga de novo" pode ser passado');
      const N = mesa({ jogadores: {}, rules: { ...CASA, after10: 'next' } });
      delete N.escalada;
      const d2 = carta(10); P(N, 'eu').hand = [d2, carta(6)]; N.discard = cartas(9);
      jogar(N, 'eu', [d2]);
      ok(!N.vezExtra && prox(N) === 'b1', 'Mesa comum: o 10 com "próximo" não dá vez extra');
    }
    // Uma jogada normal (sem jogar de novo) não abre a vez extra
    {
      const S = mesa({ jogadores: {} });
      const c = carta(6); P(S, 'eu').hand = [c, carta(8)]; S.discard = cartas(4);
      jogar(S, 'eu', [c]);
      ok(!S.vezExtra && !Core.apply(S, 'b1', { type: 'PASS_TURN' }).ok, 'Jogada normal: o próximo não pode passar');
    }
    // Queima com "joga de novo" (Nove Ardente III, sem limite): a vez extra pode ser passada
    {
      const S = mesa(comMods({ nove_ardente: 3 }));
      const nove = carta(9); P(S, 'eu').hand = [nove, carta(6)]; S.discard = cartas(4);
      jogar(S, 'eu', [nove]);
      ok(S.discard.length === 0 && S.vezExtra === 'eu' && Core.apply(S, 'eu', { type: 'PASS_TURN' }).ok, 'Queima com "joga de novo": dá para passar');
    }
    // Nove Ardente I: usar é escolha (guardar não queima e não gasta)
    {
      const S = mesa(comMods({ nove_ardente: 1 }));
      const eu = P(S, 'eu');
      ok(Mods.perguntasNaJogada(S, eu, [carta(9)], true).length === 1, 'Nove Ardente I: jogar um 9 pergunta se usa');
      ok(!Mods.perguntasNaJogada(S, eu, [carta(8)], true).length, 'Nove Ardente: outra carta não pergunta');
      const n1 = carta(9); eu.hand = [n1, carta(6), carta(12)]; S.discard = cartas(4);
      jogar(S, 'eu', [n1], { guardar: ['nove_ardente'] });
      ok(S.discard.length === 2 && Mods.podeUsar(eu, 'nove_ardente') && prox(S) === 'b1', 'Nove Ardente I: guardar joga o 9 sem queimar e sem gastar o uso');
      vez(S, 'eu');
      const n2 = carta(9); eu.hand.push(n2); S.discard = cartas(4);
      jogar(S, 'eu', [n2]);
      ok(S.discard.length === 0 && !Mods.podeUsar(eu, 'nove_ardente'), 'Nove Ardente I: usar queima e gasta o uso');
      ok(!Mods.perguntasNaJogada(S, eu, [carta(9)], true).length, 'Nove Ardente: sem uso sobrando, não pergunta');
      const S3 = mesa(comMods({ nove_ardente: 3 }));
      ok(!Mods.perguntasNaJogada(S3, P(S3, 'eu'), [carta(9)], true).length, 'Nove Ardente III (sem limite): não pergunta');
    }
    // Mão Enxuta I: a jogada de iguais com a mão cheia pergunta (só cartas da mão); guardar não passa o monte
    {
      const S = mesa(comMods({ mao_enxuta: 1 }));
      const eu = P(S, 'eu');
      eu.hand = [carta(6), carta(6, '♥'), carta(3), carta(9), carta(11), carta(12)]; S.discard = cartas(4);
      const par = eu.hand.slice(0, 2);
      ok(Mods.perguntasNaJogada(S, eu, par, true).length === 1 && !Mods.perguntasNaJogada(S, eu, par, false).length, 'Mão Enxuta I: a jogada de iguais com a mão cheia pergunta se usa (só cartas da mão)');
      jogar(S, 'eu', par, { guardar: ['mao_enxuta'] });
      ok(S.discard.length === 3 && Mods.podeUsar(eu, 'mao_enxuta'), 'Mão Enxuta I: guardar não passa o monte e não gasta o uso');
    }
    // Rede de Segurança: escolhida antes de virar; "não usar" recolhe e guarda o uso
    {
      const S = mesa(comMods({ rede_de_seguranca: 1 }));
      const eu = P(S, 'eu');
      S.deck = []; eu.hand = []; eu.open = []; eu.closed = cartas(4, 5, 13);
      S.discard = cartas(12);
      const alvo = eu.closed[0];
      const ops = Mods.opcoesFechada(S, eu, alvo);
      ok(ops.length && /Rede de Segurança/.test(ops[0].txt) && !ops[0].acao.semRede, 'Rede: a 1ª opção da fechada é usar a Rede', ops.map(o => o.txt));
      ok(Mods.naoUsarNaFechada(S, eu, alvo).acao.semRede === true, 'Rede: "Não usar" pede para recolher sem a Rede');
      Core.apply(S, 'eu', { type: 'PLAY_BLIND', cardId: alvo.id, semRede: true });
      ok(eu.hand.length === 2 && Mods.podeUsar(eu, 'rede_de_seguranca'), 'Rede: sem a Rede, a pessoa recolhe e o uso fica guardado');
      ok(!Mods.opcoesFechada(S, eu, { espiada: true }).some(o => /Rede/.test(o.txt)), 'Rede: fechada já conhecida não oferece a Rede');
    }
    // Revide: a vez extra pode ser passada, e passar não gasta o uso
    {
      const S = mesa(comMods({ revide: 1 }));
      const eu = P(S, 'eu');
      eu.hand = cartas(4, 5); S.discard = cartas(14);
      Core.apply(S, 'eu', { type: 'PICKUP_PILE' });
      ok(S.vezExtra === 'eu' && prox(S) === 'eu', 'Revide: depois de recolher, a vez extra é sua (e opcional)');
      Core.apply(S, 'eu', { type: 'PASS_TURN' });
      ok(prox(S) === 'b1' && Mods.podeUsar(eu, 'revide'), 'Revide: passar a vez não gasta o uso');
      vez(S, 'eu'); S.discard = cartas(14);
      Core.apply(S, 'eu', { type: 'PICKUP_PILE' });
      const c = eu.hand.find(x => x.val === 4);
      jogar(S, 'eu', [c]);
      ok(!Mods.podeUsar(eu, 'revide'), 'Revide: jogar na vez extra gasta o uso');
    }
    // A IA continua jogando na vez extra (não passa à toa)
    {
      const S = mesa({ jogadores: {} });
      vez(S, 'b1');
      const b = P(S, 'b1');
      const dois = carta(15); b.hand = [dois, carta(6), carta(8)]; S.discard = cartas(9);
      jogar(S, 'b1', [dois]);
      const a = AIEngine.decideTurnAction(S, S.turnIdx);
      ok(a && a.type === 'PLAY_CARDS', 'IA: depois do 2, o bot joga de novo', a);
    }
  }

  function run() {
    falhas = [];
    passou = 0;
    try { casos(); } catch (e) { falhas.push('erro: ' + (e && e.stack || e)); }
    try { casosA2(); } catch (e) { falhas.push('erro A2: ' + (e && e.stack || e)); }
    try { casosA3(); } catch (e) { falhas.push('erro A3: ' + (e && e.stack || e)); }
    try { casosEscolha(); } catch (e) { falhas.push('erro escolha: ' + (e && e.stack || e)); }
    return { ok: falhas.length === 0, passou, falhas };
  }

  /* ---- Partidas só de bots com T e estados sorteados --------------------------
     A cada ação: a jogada escolhida pela IA é aceita pelo motor, nenhuma carta some
     ou duplica (baralho + monte + mãos + mesas + queimadas = total) e a partida
     termina. Estados são aplicados ao acaso durante a partida, e cada bot recebe
     melhorias do andar 1 sorteadas, em níveis sorteados (comMelhorias), relíquias e
     traços sorteados, e 40% das partidas têm um boss com a regra fixa (comReliquias). */
  const ANDAR1 = ['nove_ardente', 'trinca_fatal', 'ponta_de_faca', 'coracao_quente', 'seguro_de_monte', 'rede_de_seguranca',
    'bolso_fundo', 'dois_na_manga', 'olho_magico', 'sete_afiado', 'gelo_fino', 'rasteira',
    'eco', 'xeque', 'revide']; // C1: entraram no andar 1 em 2026-12-01
  const RELIQ = ['talisma_espadas', 'talisma_copas', 'talisma_ouros', 'talisma_paus', 'coringa_particular', 'catalisador', 'escudo_de_monte',
    'pa_do_coveiro', 'lapide', 'cetro_de_gelo', 'coroa_gelada', 'bolsa_do_barao', 'heranca', 'caco_de_espelho', 'reflexo'];
  const TRACOS = ['acumulador', 'incendiario', 'trapaceiro', 'teimoso', 'sortudo'];
  function fuzz({ partidas = 300, maxAcoes = 4000, semente = 12345, comMelhorias = true, comReliquias = true, comExperimentais = false, comArvores = false, comElites = false, so = null } = {}) {
    /* Repetível: cada partida recomeça os dois sorteios (o do cenário, rnd, e o dos bots,
       Math.random) com a semente dela. Uma partida que falhou se repete sozinha, igual:
       fuzz({ ...as mesmas opções, semente, so: k }), com o k de problemas[].partida. */
    const daPartida = (k, sal) => { let h = (semente ^ Math.imul(k + 1, 2654435761) ^ sal) >>> 0; h = Math.imul(h ^ (h >>> 16), 73244475) >>> 0; return (h ^ (h >>> 16)) >>> 0; };
    const randomDoAmbiente = Math.random;
    let x = 0, y = 0;
    const rnd = () => { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; return x / 4294967296; };
    const hex = () => Array.from({ length: 32 }, () => '0123456789abcdef'[Math.floor(rnd() * 16)]).join('');
    const EST = ['marcado', 'gelado', 'desfalcado', 'sobrecarregado'];
    const PERS = ['easy', 'medium', 'hard'];
    const res = { partidas: 0, acoes: 0, recusadas: 0, perdidas: 0, duplicadas: 0, semFim: 0, semCartas: 0, estadosAplicados: 0, problemas: [] };
    const lista = so == null ? Array.from({ length: partidas }, (_, k) => k) : [so];
    try { for (const k of lista) {
      x = daPartida(k, 0); y = daPartida(k, 0x5eed);
      Math.random = () => { y = (Math.imul(y, 1664525) + 1013904223) >>> 0; return y / 4294967296; };
      const n = 3 + Math.floor(rnd() * 3);
      const decks = n >= 5 ? 2 : 1;
      const rules = { ...CASA, decks, jokers: decks };
      const slots = [];
      const jogadores = {};
      for (let i = 0; i < n; i++) {
        slots.push({ id: 'b' + i, name: 'B' + i, type: 'bot', persona: PERS[Math.floor(rnd() * 3)] });
        const build = {};
        if (comMelhorias) ANDAR1.forEach(id => { if (rnd() < 0.35) build[id] = 1 + Math.floor(rnd() * 3); });
        if (comExperimentais) Mods.EXPERIMENTAIS.forEach(x => { if (rnd() < 0.5) build[x.id] = 1 + Math.floor(rnd() * 3); });
        // Modo II em diante: andar 2, Lendários e Duos (B1), e a afinidade que a build dá
        if (comArvores) Mods.REGISTRO.filter(x => (x.familia === 'melhoria' && x.andar === 2) || x.familia === 'lendario' || x.familia === 'duo')
          .forEach(x => { if (rnd() < 0.3) build[x.id] = x.familia === 'melhoria' ? 1 + Math.floor(rnd() * 3) : 1; });
        const reliquias = comReliquias ? RELIQ.filter(() => rnd() < 0.2) : [];
        const tracos = comReliquias ? Mods.modsDeTracos(TRACOS.filter(() => rnd() < 0.2), 1 + Math.floor(rnd() * 45)) : {};
        jogadores['b' + i] = { T: 1 + Math.floor(rnd() * 6), mods: { ...tracos, ...Mods.nivelEfetivo(build, reliquias), ...(comArvores ? Mods.modsDeAfinidade(build, reliquias) : {}) } };
      }
      let bossCfg = null;
      if (comReliquias && rnd() < 0.4) {
        const ids = ['coveiro', 'rainha', 'barao', 'espelho'];
        const bi = Math.floor(rnd() * n);
        bossCfg = { id: ids[Math.floor(rnd() * 4)], bossId: 'b' + bi, alvo: 'b' + ((bi + 1) % n) };
      }
      // Modo II (B2): uma elite em metade das partidas, e Gélido e Sabotador nos outros bots
      let eliteCfg = null;
      if (comElites) {
        const ei = Math.floor(rnd() * n);
        if (rnd() < 0.5) {
          const id = ['agiota', 'sentinela', 'piromante', 'ilusionista'][Math.floor(rnd() * 4)];
          jogadores['b' + ei].mods[id] = 1;
          eliteCfg = { id, eliteId: 'b' + ei, alvo: 'b' + ((ei + 1) % n) };
        }
        for (let i = 0; i < n; i++) if (i !== ei && rnd() < 0.3) Object.assign(jogadores['b' + i].mods, Mods.modsDeTracos([rnd() < 0.5 ? 'gelido' : 'sabotador'], 1 + Math.floor(rnd() * 45)));
      }
      const S = Core.deal({ rules, slots, seed: hex(), mode: 'escalada', escalada: { jogadores, boss: bossCfg, ...(eliteCfg ? { elite: eliteCfg } : {}), ...(comElites ? { intencao: true } : {}) } }).state;
      S.players.forEach((p, i) => AIEngine.performInitialSwap(S, i));
      const total = S.deck.length + S.players.reduce((a, p) => a + p.hand.length + p.open.length + p.closed.length, 0);
      Core.startIfReady(S);
      let guard = 0;
      while (S.phase === 'SPEED_TIE' && guard++ < 10) Core.speedWin(S, S.tieContext.candidates[0]);
      let acoes = 0;
      const ultimas = []; // as últimas ações (para o retrato de uma partida sem fim)
      while (S.phase === 'PLAY' && acoes < maxAcoes) {
        if (rnd() < 0.08) {
          const vivos = S.players.filter(p => !p.escaped);
          const alvo = vivos[Math.floor(rnd() * vivos.length)];
          const por = vivos[Math.floor(rnd() * vivos.length)];
          if (Mods.aplicarEstado(S, alvo, EST[Math.floor(rnd() * 4)], { por: por.id, mais: 1 + Math.floor(rnd() * 2) })) res.estadosAplicados++;
        }
        const p = S.players[S.turnIdx];
        const a = AIEngine.decideTurnAction(S, S.turnIdx);
        const topo = S.discard.length ? S.discard[S.discard.length - 1].val : null;
        const r = a ? Core.apply(S, p.id, a) : { ok: false };
        acoes++;
        ultimas.push({ quem: p.id, acao: a && a.type, cartas: a && a.cardIds ? a.cardIds.length : undefined, topo, monte: S.discard.length });
        if (ultimas.length > 40) ultimas.shift();
        if (!r.ok) {
          res.recusadas++;
          if (res.problemas.length < 10) res.problemas.push({ partida: k, semente, acao: a, estados: p.estados, hand: p.hand.map(c => c.val) });
          break;
        }
        const ids = [S.deck, S.discard, ...S.players.flatMap(q => [q.hand, q.open, q.closed])].flat().map(c => c.id);
        const unicos = new Set(ids).size;
        if (unicos !== ids.length) { res.duplicadas++; break; }
        // quem recebe a vez tem alguma carta (ou não teria jogada): acusa na ação que causou
        const vazio = S.players[S.turnIdx];
        if (S.phase === 'PLAY' && !vazio.hand.length && !vazio.open.length && !vazio.closed.length) {
          res.semCartas++;
          if (res.problemas.length < 10) res.problemas.push({ partida: k, semente, semCartas: vazio.id, baralho: S.deck.length, monte: S.discard.map(c => c.val), vez: S.players[S.turnIdx].id, boss: bossCfg, elite: eliteCfg,
            acao: a, mods: Object.fromEntries(S.players.map(q => [q.id, q.mods || {}])), ultimas: ultimas.slice(-6) });
          break;
        }
        if (ids.length + (S.burnedCount || 0) !== total) { res.perdidas++; if (res.problemas.length < 10) res.problemas.push({ partida: k, ids: ids.length, queimadas: S.burnedCount, total }); break; }
      }
      // sem fim: chegou ao limite de ações jogando (a partida parada por uma recusa conta em recusadas)
      if (S.phase !== 'GAMEOVER' && acoes >= maxAcoes) {
        res.semFim++;
        // retrato para achar o ciclo: as cartas de cada um e as últimas ações
        if (res.problemas.length < 10) res.problemas.push({ partida: k, semente, semFim: true, baralho: S.deck.length, monte: S.discard.map(c => c.val), queimadas: S.burnedCount,
          jogadores: S.players.map(q => ({ id: q.id, fora: !!q.escaped, mao: q.hand.map(c => c.val), abertas: q.open.map(c => c.val), fechadas: q.closed.length, escudos: q.escudos || 0, estados: q.estados, mods: Object.keys((S.escalada && S.escalada.jogadores && S.escalada.jogadores[q.id] && S.escalada.jogadores[q.id].mods) || {}) })),
          ultimas: ultimas.slice(-24) });
      }
      res.partidas++;
      res.acoes += acoes;
    } } finally { Math.random = randomDoAmbiente; }
    res.ok = res.recusadas === 0 && res.perdidas === 0 && res.duplicadas === 0 && res.semFim === 0 && res.semCartas === 0;
    return res;
  }

  // mesa, carta, cartas, P e vez também servem aos testes das árvores (tests/escalada-arvores.js)
  return { run, fuzz, mesa, carta, cartas, P, vez, CASA, ANDAR1 };
})();
