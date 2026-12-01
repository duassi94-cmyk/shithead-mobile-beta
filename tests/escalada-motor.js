// Testes do motor no modo Escalada, etapa A1: tamanho da mão (T), estados e cópia
// para simulação (spec docs/modo-escalada-mvp.md, seções 3.1, 3.2 e 10.3).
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

  function run() {
    falhas = [];
    passou = 0;
    try { casos(); } catch (e) { falhas.push('erro: ' + (e && e.stack || e)); }
    return { ok: falhas.length === 0, passou, falhas };
  }

  /* ---- Partidas só de bots com T e estados sorteados --------------------------
     A cada ação: a jogada escolhida pela IA é aceita pelo motor, nenhuma carta some
     ou duplica (baralho + monte + mãos + mesas + queimadas = total) e a partida
     termina. Estados são aplicados ao acaso durante a partida. */
  function fuzz({ partidas = 300, maxAcoes = 4000, semente = 12345 } = {}) {
    let x = semente >>> 0;
    const rnd = () => { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; return x / 4294967296; };
    const hex = () => Array.from({ length: 32 }, () => '0123456789abcdef'[Math.floor(rnd() * 16)]).join('');
    const EST = ['marcado', 'gelado', 'desfalcado', 'sobrecarregado'];
    const PERS = ['easy', 'medium', 'hard'];
    const res = { partidas: 0, acoes: 0, recusadas: 0, perdidas: 0, duplicadas: 0, semFim: 0, estadosAplicados: 0, problemas: [] };
    for (let k = 0; k < partidas; k++) {
      const n = 3 + Math.floor(rnd() * 3);
      const decks = n >= 5 ? 2 : 1;
      const rules = { ...CASA, decks, jokers: decks };
      const slots = [];
      const jogadores = {};
      for (let i = 0; i < n; i++) {
        slots.push({ id: 'b' + i, name: 'B' + i, type: 'bot', persona: PERS[Math.floor(rnd() * 3)] });
        jogadores['b' + i] = { T: 1 + Math.floor(rnd() * 6) };
      }
      const S = Core.deal({ rules, slots, seed: hex(), mode: 'escalada', escalada: { jogadores } }).state;
      S.players.forEach((p, i) => AIEngine.performInitialSwap(S, i));
      const total = S.deck.length + S.players.reduce((a, p) => a + p.hand.length + p.open.length + p.closed.length, 0);
      Core.startIfReady(S);
      let guard = 0;
      while (S.phase === 'SPEED_TIE' && guard++ < 10) Core.speedWin(S, S.tieContext.candidates[0]);
      let acoes = 0;
      while (S.phase === 'PLAY' && acoes < maxAcoes) {
        if (rnd() < 0.08) {
          const vivos = S.players.filter(p => !p.escaped);
          const alvo = vivos[Math.floor(rnd() * vivos.length)];
          const por = vivos[Math.floor(rnd() * vivos.length)];
          if (Mods.aplicarEstado(S, alvo, EST[Math.floor(rnd() * 4)], { por: por.id, mais: 1 + Math.floor(rnd() * 2) })) res.estadosAplicados++;
        }
        const p = S.players[S.turnIdx];
        const a = AIEngine.decideTurnAction(S, S.turnIdx);
        const r = a ? Core.apply(S, p.id, a) : { ok: false };
        acoes++;
        if (!r.ok) {
          res.recusadas++;
          if (res.problemas.length < 10) res.problemas.push({ partida: k, acao: a, estados: p.estados, hand: p.hand.map(c => c.val) });
          break;
        }
        const ids = [S.deck, S.discard, ...S.players.flatMap(q => [q.hand, q.open, q.closed])].flat().map(c => c.id);
        const unicos = new Set(ids).size;
        if (unicos !== ids.length) { res.duplicadas++; break; }
        if (ids.length + (S.burnedCount || 0) !== total) { res.perdidas++; if (res.problemas.length < 10) res.problemas.push({ partida: k, ids: ids.length, queimadas: S.burnedCount, total }); break; }
      }
      if (S.phase !== 'GAMEOVER') res.semFim++;
      res.partidas++;
      res.acoes += acoes;
    }
    res.ok = res.recusadas === 0 && res.perdidas === 0 && res.duplicadas === 0 && res.semFim === 0;
    return res;
  }

  return { run, fuzz, mesa, carta };
})();
