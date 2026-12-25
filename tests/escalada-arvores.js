// Testes das árvores completas do modo Escalada (etapa B1, Modo II em diante): andar 2 (8),
// Lendários (4), Duos (6), afinidade e Vulnerável, cada efeito numa mesa montada, mais os
// pré-requisitos e as vidas da run. Spec: docs/modo-escalada-mvp.md, seções 3.2 a 3.4, 5 e 6.
// Numa aba do jogo (http://localhost:8765/), depois de tests/escalada-motor.js:
//
//   const s = document.createElement('script'); s.src = 'tests/escalada-arvores.js'; document.head.appendChild(s);
//   EscaladaArvores.run()   -> { ok, passou, falhas: [...] }
//
// Em Node: node tests/node/arvores.mjs (junto com o fuzz com esses poderes).
window.EscaladaArvores = (() => {
  if (typeof EscaladaMotor === 'undefined') throw new Error('carregue antes tests/escalada-motor.js');
  const { mesa, carta, cartas, P, vez, CASA } = EscaladaMotor;
  const comMods = (mods, extra = {}) => ({ jogadores: { eu: { mods, ...extra } } });
  const jogar = (S, id, cs) => Core.apply(S, id, { type: 'PLAY_CARDS', handIds: cs.map(c => c.id), openIds: [] });
  const recolher = (S, id, extra = {}) => Core.apply(S, id, { type: 'PICKUP_PILE', ...extra });
  const efeito = (r, id) => r.events.some(e => e.type === 'efeito' && e.id === id);
  const vals = (arr) => arr.map(c => c.val).sort((a, b) => a - b);
  // O monte com quem jogou cada grupo (para Troco e Vingança: quem jogou a carta de cima)
  const monteDe = (S, id, cs) => { S.discard.push(...cs); S.discardPlayGroups.push({ playerName: id, playerId: id, cards: cs }); };

  let falhas = [];
  let passou = 0;
  function ok(cond, nome, detalhe) {
    if (cond) passou++;
    else falhas.push(detalhe === undefined ? nome : `${nome} (${JSON.stringify(detalhe)})`);
  }

  // ---- Árvores: contagem, afinidade e pré-requisitos (puros) ------------------------------
  function casosArvores() {
    const n = Mods.contarNaipes({ nove_ardente: 1, trinca_fatal: 2, fornalha: 1 }, ['talisma_espadas']);
    ok(n['♠'] === 4 && n['♦'] === 1 && n['♥'] === 0, 'Árvores: o Duo conta para os 2 naipes e o Talismã soma 1', n);
    ok(JSON.stringify(Mods.modsDeAfinidade({ nove_ardente: 1, trinca_fatal: 1 })) === '{"afinidade_espadas":1}', 'Afinidade: 2 de ♠ → nível 1');
    ok(Mods.modsDeAfinidade({ nove_ardente: 1, trinca_fatal: 1, ponta_de_faca: 1, cinzas: 1 }).afinidade_espadas === 2, 'Afinidade: 4 de ♠ → nível 2');
    ok(Object.keys(Mods.modsDeAfinidade({ nove_ardente: 1 })).length === 0, 'Afinidade: com 1 não há');
    const req = (id, build, regras = CASA) => Mods.requisitosCumpridos(id, build, regras);
    ok(!req('mao_enxuta', {}) && req('mao_enxuta', { nove_ardente: 1 }) && !req('mao_enxuta', { coracao_quente: 1 }), 'Andar 2: precisa de uma do andar 1 do mesmo naipe');
    ok(!req('mao_enxuta', { cinzas: 1 }), 'Andar 2: outra do andar 2 não abre o andar 2');
    ok(req('atalho', { mao_enxuta: 1, trinca_fatal: 1 }) && !req('atalho', { mao_enxuta: 1 }), 'Atalho: Mão Enxuta + (Nove Ardente ou Trinca Fatal)');
    ok(!req('fortuna', { bolso_fundo: 1, avalanche: 1 }) && req('fortuna', { bolso_fundo: 2, avalanche: 1 }), 'Fortuna: Bolso Fundo nível II ou mais');
    ok(req('brasa_protetora', { ponta_de_faca: 1, coracao_quente: 1 }) && !req('brasa_protetora', { coracao_quente: 1 }), 'Brasa Protetora: qualquer ♠ + Coração Quente');
    ok(req('cofre', { revide: 1, eco: 1 }), 'Cofre: qualquer ♥ + qualquer ♦');
    ok(!req('inverno', { gelo_fino: 1 }) && req('inverno', { gelo_fino: 1 }, { ...CASA, p7: false }), 'Inverno sem o 7 nas regras: Sete Afiado vira "qualquer ♣" (spec 8.5)');
  }

  // ---- Andar 2 ------------------------------------------------------------------------------
  function casosAndar2() {
    // ♠ Mão Enxuta: com 6+ cartas na mão, 2+ iguais passam o monte para o próximo; 1x, 2x, 3x
    // (redesenho B4, 4ª rodada, 2026-12-08; usar ou guardar na jogada)
    for (const n of [1, 2, 3]) {
      const S = mesa(comMods({ mao_enxuta: n }));
      const eu = P(S, 'eu'), b1 = P(S, 'b1');
      ok(eu.hand.length === 3, `Mão Enxuta ${'I'.repeat(n)}: não mexe no T`, eu.hand.length);
      let passou = 0;
      for (let k = 0; k < 5; k++) {
        vez(S, 'eu');
        eu.hand = [carta(6), carta(6, '♥'), carta(3), carta(9), carta(11), carta(12)]; S.discard = cartas(4, 5); S.discardPlayGroups = [];
        const antes = b1.hand.length;
        const r = jogar(S, 'eu', eu.hand.slice(0, 2));
        if (b1.hand.length === antes + 4 && S.discard.length === 0) {
          passou++;
          if (passou === 1) ok(efeito(r, 'mao_enxuta') && b1.hand.filter(c => c.val === 6).length >= 2, `Mão Enxuta ${'I'.repeat(n)}: o monte (com os seus 6) vai para o próximo`);
        }
      }
      ok(passou === n, `Mão Enxuta ${'I'.repeat(n)}: ${n}x por partida`, passou);
    }
    {
      const S = mesa(comMods({ mao_enxuta: 3 }));
      const eu = P(S, 'eu'), b1 = P(S, 'b1');
      eu.hand = [carta(6), carta(6, '♥'), carta(3), carta(9), carta(11)]; S.discard = cartas(4);
      const antes = b1.hand.length;
      jogar(S, 'eu', eu.hand.slice(0, 2));
      ok(b1.hand.length === antes && S.discard.length === 3, 'Mão Enxuta: com 5 cartas na mão, não passa');
      const S2 = mesa(comMods({ mao_enxuta: 3 }));
      const e2 = P(S2, 'eu'), b12 = P(S2, 'b1');
      e2.hand = [carta(6), carta(3), carta(9), carta(11), carta(12), carta(13)]; S2.discard = cartas(4);
      const antes2 = b12.hand.length;
      jogar(S2, 'eu', [e2.hand[0]]);
      ok(b12.hand.length === antes2, 'Mão Enxuta: 1 carta não passa');
      const S3 = mesa(comMods({ mao_enxuta: 1 }));
      const e3 = P(S3, 'eu'), b13 = P(S3, 'b1');
      e3.hand = [carta(6), carta(6, '♥'), carta(3), carta(9), carta(11), carta(12)]; S3.discard = cartas(4);
      ok(Mods.perguntasNaJogada(S3, e3, e3.hand.slice(0, 2), true).some(q => q.id === 'mao_enxuta'), 'Mão Enxuta: a jogada pergunta usar ou guardar');
      const antes3 = b13.hand.length;
      Core.apply(S3, 'eu', { type: 'PLAY_CARDS', handIds: e3.hand.slice(0, 2).map(c => c.id), openIds: [], guardar: ['mao_enxuta'] });
      ok(b13.hand.length === antes3 && !(e3.usedOnce && e3.usedOnce.mao_enxuta), 'Mão Enxuta: guardar não passa nem gasta');
    }
    /* ♠ Cinzas III sem baralho: a aberta queimada nunca é a última carta. Antes, com a mesa travada
       ou o Fósforo, a pessoa ficava sem carta nenhuma, sem escapar e com a vez (o bot não tinha
       jogada: a recusa rara do fuzz, 2026-12-09); numa queima comum, escapava sem jogar. */
    {
      const so = (S, id, { mao = [], abertas = [] }) => Object.assign(P(S, id), { hand: cartas(...mao), open: cartas(...abertas), closed: [] });
      const total = (p) => p.hand.length + p.open.length + p.closed.length;
      const montar = (mods, truques) => {
        const S = mesa({ jogadores: { eu: { mods, truques }, b1: { mods: { cinzas: 3 } } } });
        S.deck = []; S.discard = cartas(4); S.discardPlayGroups = [];
        return S;
      };
      // queima comum (o 10 de outra pessoa)
      const S = montar({}); so(S, 'eu', { mao: [10, 5, 6] }); so(S, 'b1', { abertas: [9] });
      ok(jogar(S, 'eu', [P(S, 'eu').hand[0]]).ok && total(P(S, 'b1')) === 1 && !P(S, 'b1').escaped, 'Cinzas III: a última aberta não queima (ninguém escapa sem jogar)', total(P(S, 'b1')));
      // com outra carta sobrando, a aberta queima como antes
      const S2 = montar({}); so(S2, 'eu', { mao: [10, 5, 6] }); so(S2, 'b1', { abertas: [9, 5] });
      ok(jogar(S2, 'eu', [P(S2, 'eu').hand[0]]).ok && vals(P(S2, 'b1').open).join() === '9', 'Cinzas III: com 2 abertas, queima a mais baixa', vals(P(S2, 'b1').open));
      // Fósforo na própria vez: continua com carta e com jogada
      const S3 = montar({ cinzas: 3 }, ['fosforo']); so(S3, 'eu', { mao: [5], abertas: [9] });
      const r3 = Core.apply(S3, 'eu', { type: 'USE_TRICK', truque: 'fosforo' });
      ok(r3.ok && total(P(S3, 'eu')) === 1 && S3.phase === 'PLAY', 'Cinzas III + Fósforo: quem usou não fica sem carta', total(P(S3, 'eu')));
      // mesa travada: o monte queima e a vez passa para quem tem Cinzas III e 1 aberta só
      const S4 = montar({}); so(S4, 'eu', { abertas: [3] }); so(S4, 'b1', { abertas: [9] }); so(S4, 'b2', { mao: [5, 6] });
      S4.discard = cartas(13);
      S4.mesaParada = { mesa: `${S4.burnedCount || 0}/3`, vezes: 600 };
      const r4 = recolher(S4, 'eu');
      ok(r4.ok && r4.events.some(e => e.type === 'turnLog' && e.entry.action === 'PILE_BURNED_STALL'), 'Cinzas III: a mesa travada queimou o monte');
      ok(S4.players[S4.turnIdx].id === 'b1' && !!AIEngine.decideTurnAction(S4, S4.turnIdx), 'Cinzas III + mesa travada: o bot da vez tem jogada', total(P(S4, 'b1')));
    }
    // ♠ Cinzas: toda queima, de qualquer um, queima 1 carta baixa de quem tem
    for (const [n, mao, sai] of [[1, [4, 9, 13], 4], [1, [6, 9], null], [2, [7, 9], 7], [3, [15, 13], 13]]) {
      const S = mesa({ jogadores: { b1: { mods: { cinzas: n } } } });
      P(S, 'b1').hand = cartas(...mao);
      P(S, 'eu').hand = cartas(10, 5); S.discard = cartas(4);
      const r = jogar(S, 'eu', [P(S, 'eu').hand[0]]);
      const ficou = vals(P(S, 'b1').hand); // o b1 pode ter comprado no início da vez dele
      const deMao = mao.filter(v => ficou.includes(v));
      ok(sai == null ? deMao.length === mao.length && !efeito(r, 'cinzas') : !ficou.includes(sai) && efeito(r, 'cinzas'), `Cinzas ${'I'.repeat(n)}: mão ${mao} → ${sai == null ? 'nada' : 'queima ' + sai}`, ficou);
    }
    // ♥ Troco: quem jogou a carta de cima recebe as cartas mais baixas da sua mão
    // (balanço B4, 2026-12-08: 1x, 2x, 3x por partida; 1 carta, 2 no III; usar ou guardar ao recolher)
    {
      const S = mesa(comMods({ troco: 3 }));
      const eu = P(S, 'eu');
      eu.hand = cartas(3, 5, 12); S.discard = [];
      monteDe(S, 'b2', cartas(13));
      const b2antes = P(S, 'b2').hand.length;
      ok(Mods.perguntasNoRecolher(S, eu).some(q => q.id === 'troco'), 'Troco: recolher pergunta se usa ou guarda');
      const r = recolher(S, 'eu');
      ok(r.ok && efeito(r, 'troco') && P(S, 'b2').hand.length === b2antes + 2, 'Troco III: quem jogou o topo recebe 2 cartas');
      ok(JSON.stringify(vals(eu.hand)) === '[12,13]', 'Troco: as dadas são as mais baixas', vals(eu.hand));
      const S2 = mesa(comMods({ troco: 3 }));
      P(S2, 'eu').hand = []; S2.discard = [];
      monteDe(S2, 'b1', cartas(9));
      recolher(S2, 'eu');
      ok(P(S2, 'eu').hand.length === 1, 'Troco: você fica sempre com 1 carta');
    }
    {
      // II: 1 carta por uso, 2 usos; guardar não gasta
      const S = mesa(comMods({ troco: 2 }));
      const eu = P(S, 'eu');
      const rodada = (extra) => {
        vez(S, 'eu'); eu.hand = cartas(3, 5, 12); S.discard = []; S.discardPlayGroups = [];
        monteDe(S, 'b2', cartas(13));
        const antes = P(S, 'b2').hand.length;
        const r = recolher(S, 'eu', extra);
        return r.ok ? P(S, 'b2').hand.length - antes : -1;
      };
      ok(rodada() === 1, 'Troco II: 1 carta por uso');
      ok(rodada({ guardar: ['troco'] }) === 0, 'Troco: guardar não entrega nada');
      ok(rodada() === 1, 'Troco II: o 2º uso (guardar não gastou)');
      ok(rodada() === 0 && !Mods.perguntasNoRecolher(S, eu).length, 'Troco II: acabaram os 2 usos (e não pergunta mais)');
    }
    // ♦ Troca Ousada: na preparação, uma aberta de um adversário vai para a sua fechada (conhecida)
    {
      const S = mesa(comMods({ troca_ousada: 1 }));
      S.phase = 'SWAP';
      const eu = P(S, 'eu'); eu.readySwap = false;
      const b1 = P(S, 'b1'), o = b1.open[2], f = eu.closed[1];
      const r = Core.apply(S, 'eu', { type: 'SWAP_CLOSED', alvoId: 'b1', openId: o.id, closedId: f.id });
      ok(r.ok && eu.closed[1] === o && o.espiada && b1.open[2] === f && eu.closed.length === 3 && b1.open.length === 3, 'Troca Ousada: a aberta do bot vai para a sua fechada, espiada, e a fechada vai para a mesa dele');
      const r2 = Core.apply(S, 'eu', { type: 'SWAP_CLOSED', alvoId: 'b1', openId: b1.open[0].id, closedId: eu.closed[0].id });
      ok(!r2.ok, 'Troca Ousada I: só 1 troca');
      const S2 = mesa(comMods({ troca_ousada: 3 }));
      S2.phase = 'SWAP'; P(S2, 'eu').readySwap = true;
      ok(!Core.apply(S2, 'eu', { type: 'SWAP_CLOSED', alvoId: 'b1', openId: P(S2, 'b1').open[0].id, closedId: P(S2, 'eu').closed[0].id }).ok, 'Troca Ousada: depois de "Pronto", não vale');
      const S3 = mesa(comMods({ troca_ousada: 1 }));
      ok(!Core.apply(S3, 'eu', { type: 'SWAP_CLOSED', alvoId: 'b1', openId: P(S3, 'b1').open[0].id, closedId: P(S3, 'eu').closed[0].id }).ok, 'Troca Ousada: na fase de jogo, não vale');
      // IA: pega o 2 aberto de um adversário para uma fechada
      const S4 = mesa({ jogadores: { b1: { mods: { troca_ousada: 1 } } }, personas: { b1: 'easy' } });
      S4.phase = 'SWAP';
      const bot = P(S4, 'b1'); bot.closed.forEach(c => { c.espiada = false; });
      P(S4, 'eu').open = cartas(15, 4, 5); P(S4, 'b2').open = cartas(3, 4, 6);
      AIEngine.performInitialSwap(S4, S4.players.indexOf(bot));
      ok(bot.closed.some(c => c.val === 15 && c.espiada) && !P(S4, 'eu').open.some(c => c.val === 15), 'Troca Ousada (IA): pega o 2 aberto do adversário para uma fechada');
    }
    // ♦ Avalanche (Presente): 2 iguais ou mais entregam a sua menor carta ao próximo; 2x, 3x, 4x por partida
    // (redesenho B4, 3ª rodada, 2026-12-08; usar ou guardar na jogada)
    for (const n of [1, 2, 3]) {
      const S = mesa(comMods({ avalanche: n }));
      const eu = P(S, 'eu'), b1 = P(S, 'b1'), b2 = P(S, 'b2');
      let dados = 0;
      for (let k = 0; k < 6; k++) {
        S.turnIdx = S.players.indexOf(eu);
        eu.hand = [carta(6), carta(6, '♥'), carta(3), carta(9)]; S.discard = cartas(4); S.discardPlayGroups = [];
        const antes1 = b1.hand.length, antes2 = b2.hand.length;
        const r = jogar(S, 'eu', eu.hand.slice(0, 2));
        if (k === 0) {
          ok(efeito(r, 'avalanche') && b1.hand.length === antes1 + 1 && b1.hand.some(c => c.val === 3) && !eu.hand.some(c => c.val === 3), `Avalanche ${'I'.repeat(n)}: o próximo recebe a sua menor carta (o 3)`);
          ok(b2.hand.length === antes2, `Avalanche ${'I'.repeat(n)}: só o próximo`);
        }
        if (b1.hand.length === antes1 + 1) dados++;
      }
      ok(dados === n + 1, `Avalanche ${'I'.repeat(n)}: ${n + 1}x por partida`, dados);
    }
    {
      const S = mesa(comMods({ avalanche: 3 }));
      const b1 = P(S, 'b1'), antes = b1.hand.length;
      P(S, 'eu').hand = cartas(6, 3, 9); S.discard = cartas(4);
      jogar(S, 'eu', [P(S, 'eu').hand[0]]);
      ok(b1.hand.length === antes, 'Avalanche: 1 carta não dispara');
      const S2 = mesa(comMods({ avalanche: 1 }));
      const e2 = P(S2, 'eu'), b12 = P(S2, 'b1'), antes2 = b12.hand.length;
      e2.hand = [carta(6), carta(6, '♥'), carta(3)]; S2.discard = cartas(4);
      Core.apply(S2, 'eu', { type: 'PLAY_CARDS', handIds: e2.hand.slice(0, 2).map(c => c.id), openIds: [], guardar: ['avalanche'] });
      ok(b12.hand.length === antes2 && !(e2.usedOnce && e2.usedOnce.avalanche), 'Avalanche: guardar não entrega nem gasta');
      const S3 = mesa(comMods({ avalanche: 1 }));
      const e3 = P(S3, 'eu');
      e3.hand = [carta(6), carta(6, '♥'), carta(3)];
      ok(Mods.perguntasNaJogada(S3, e3, e3.hand.slice(0, 2), true).some(q => q.id === 'avalanche'), 'Avalanche: a jogada de iguais pergunta usar ou guardar');
      const S4 = mesa(comMods({ avalanche: 1 }));
      const e4 = P(S4, 'eu'), b14 = P(S4, 'b1');
      S4.deck = []; e4.open = []; e4.closed = []; e4.hand = [carta(6), carta(6, '♥'), carta(3)]; S4.discard = cartas(4);
      const antes4 = b14.hand.length;
      jogar(S4, 'eu', e4.hand.slice(0, 2));
      ok(b14.hand.length === antes4 && e4.hand.length === 1, 'Avalanche: nunca entrega a última carta');
    }
    // ♣ Mão do Ladrão: troca uma carta da mão por uma aberta de outro jogador, sem gastar a vez
    {
      const S = mesa(comMods({ mao_do_ladrao: 1 }));
      const eu = P(S, 'eu'), b1 = P(S, 'b1');
      eu.hand = cartas(4, 5, 6); b1.open = cartas(10, 8, 9);
      const minha = eu.hand[0], dele = b1.open[0];
      const r = Core.apply(S, 'eu', { type: 'THIEF_SWAP', handId: minha.id, alvoId: 'b1', openId: dele.id });
      ok(r.ok && eu.hand[0] === dele && b1.open[0] === minha && S.players[S.turnIdx] === eu, 'Mão do Ladrão: troca e a vez continua');
      ok(!Core.apply(S, 'eu', { type: 'THIEF_SWAP', handId: eu.hand[1].id, alvoId: 'b1', openId: b1.open[1].id }).ok, 'Mão do Ladrão I: 1x por partida');
      ok(!Core.apply(mesa(comMods({ mao_do_ladrao: 2 })), 'eu', { type: 'THIEF_SWAP', handId: 'x', alvoId: 'b1', cego: true, maoIdx: 0 }).ok, 'Mão do Ladrão: às cegas só no III');
      const S3 = mesa(comMods({ mao_do_ladrao: 3 }));
      const alvo = P(S3, 'b2').hand[0];
      const r3 = Core.apply(S3, 'eu', { type: 'THIEF_SWAP', handId: P(S3, 'eu').hand[0].id, alvoId: 'b2', cego: true, maoIdx: 0 });
      ok(r3.ok && P(S3, 'eu').hand[0] === alvo, 'Mão do Ladrão III: às cegas com a mão do adversário');
      // IA: pega um 10 aberto quando a pior carta da mão é baixa
      const S4 = mesa({ jogadores: { b1: { mods: { mao_do_ladrao: 1 } } } });
      vez(S4, 'b1'); P(S4, 'b1').hand = cartas(3, 8, 9); P(S4, 'eu').open = cartas(10, 5, 6); S4.discard = cartas(4);
      const a = AIEngine.decideTurnAction(S4, S4.turnIdx);
      ok(a && a.type === 'THIEF_SWAP' && a.alvoId === 'eu', 'Mão do Ladrão (IA): troca o 3 pelo 10 aberto', a);
      ok(Core.apply(S4, 'b1', a).ok && AIEngine.decideTurnAction(S4, S4.turnIdx).type !== 'THIEF_SWAP', 'Mão do Ladrão (IA): depois do uso, joga');
    }
    // ♣ Interrogatório I: o Marcado é o próximo de verdade, depois que a mesa senta (2026-12-23)
    {
      let certo = 0; const n = 60;
      for (let k = 0; k < n; k++) {
        const slots = ['eu', 'b1', 'b2', 'b3'].map(id => ({ id, name: id, type: 'bot', persona: 'medium' }));
        const S = Core.deal({ rules: CASA, slots, seed: k.toString(16).padStart(32, '0'), mode: 'escalada', escalada: { jogadores: { eu: { mods: { interrogatorio: 1 } } } } }).state;
        S.players.forEach(p => { p.readySwap = true; });
        Core.startIfReady(S);
        for (let g = 0; S.phase === 'SPEED_TIE' && g < 9; g++) Core.speedWin(S, S.tieContext.candidates[0]);
        const prox = S.players[(S.players.indexOf(P(S, 'eu')) + 1) % 4];
        if (S.players.filter(p => Mods.temEstado(p, 'marcado')).map(p => p.id).join() === prox.id) certo++;
      }
      ok(certo === n, 'Interrogatório I: em toda mesa, quem começa Marcado é o próximo', certo);
    }
    // ♠ Trinca Fatal III: a queima que marca não gasta a marca nova (2026-12-23)
    {
      const S = mesa(comMods({ trinca_fatal: 3 }));
      P(S, 'eu').hand = cartas(6, 6, 6, 9, 11); S.discard = cartas(4);
      jogar(S, 'eu', P(S, 'eu').hand.slice(0, 3));
      ok(((P(S, 'b1').estados || {}).marcado || {}).queimas === 2, 'Trinca Fatal III: o próximo fica Marcado por 2 queimas', P(S, 'b1').estados);
      const S2 = mesa(comMods({ trinca_fatal: 3 }));
      P(S2, 'eu').hand = cartas(10, 9, 11); S2.discard = cartas(4);
      jogar(S2, 'eu', P(S2, 'eu').hand.slice(0, 1));
      ok(!Mods.temEstado(P(S2, 'b1'), 'marcado'), 'Trinca Fatal III: uma queima de 1 carta não marca');
    }
    // IA: com a mesa travada, a busca também pede a Coroa Gelada (2026-12-23)
    {
      const S = mesa(comMods({ coroa_gelada: 1 }));
      const eu = P(S, 'eu');
      Object.assign(eu, { type: 'bot', persona: 'hard', hand: cartas(9), open: cartas(5) });
      Object.assign(P(S, 'b1'), { hand: cartas(6), open: [], closed: cartas(8) });
      S.deck = []; S.discard = cartas(4); S.stall = { ...(S.stall || {}), sinceProgress: 80 };
      ok(AIEngine.decideTurnAction(S, 0).coroa === true, 'Coroa Gelada (IA): pedida também com a mesa travada');
    }
    // ♣ Interrogatório: adversários Gelados, Desfalcados ou Marcados mostram cartas
    {
      const S = mesa({ jogadores: { eu: { mods: { interrogatorio: 2 } }, b1: { estados: { gelado: { vezes: 1 } } } } });
      ok(!Mods.temEstado(P(S, 'b2'), 'marcado'), 'Interrogatório: ninguém fica Marcado antes de os lugares estarem definidos');
      Ganchos.de(S).aoComecar(S);
      ok(Mods.temEstado(P(S, 'b2'), 'marcado') && Mods.temEstado(P(S, 'b1'), 'marcado'), 'Interrogatório II: os dois vizinhos começam Marcados');
      const S1 = mesa(comMods({ interrogatorio: 1 }));
      Ganchos.de(S1).aoComecar(S1);
      ok(['b1', 'b2'].filter(id => Mods.temEstado(P(S1, id), 'marcado')).length === 1, 'Interrogatório I: só o próximo começa Marcado');
      delete P(S, 'b2').estados.marcado;
      ok(Mods.cartasMostradas(S, P(S, 'eu'), P(S, 'b1')) === 2 && Mods.cartasMostradas(S, P(S, 'eu'), P(S, 'b2')) === 0, 'Interrogatório II: o Gelado mostra 2; quem não tem estado, nada');
      const S3 = mesa({ jogadores: { eu: { mods: { interrogatorio: 3 } }, b1: { estados: { desfalcado: { vezes: 2 } } } } });
      ok(Mods.cartasMostradas(S3, P(S3, 'eu'), P(S3, 'b1')) === Infinity, 'Interrogatório III: a mão inteira');
      const S4 = mesa({ jogadores: { eu: { mods: { interrogatorio: 1 } }, b1: { estados: { marcado: { por: 'eu', queimas: 2 } } } } });
      ok(Mods.cartasMostradas(S4, P(S4, 'eu'), P(S4, 'b1')) === 1, 'Interrogatório I: o Marcado mostra 1 (redesenho B4)');
      for (const n of [1, 2, 3]) { // a marca volta em todos os níveis; no III dura 1 queima a mais
        const S5 = mesa({ jogadores: { eu: { mods: { interrogatorio: n } } } }), b = P(S5, 'b1');
        Mods.aplicarEstado(S5, b, 'marcado', { por: 'eu' });
        const q = b.estados.marcado.queimas; Mods.aoRecolher(S5, b, []);
        ok(q === (n === 3 ? 3 : 2) && Mods.temEstado(b, 'marcado') && b.estados.marcado.queimas === q, `Interrogatório ${n}: a marca volta e dura ${q} queimas`);
      }
    }
  }

  // ---- Lendários ----------------------------------------------------------------------------
  function casosLendarios() {
    // ♠ Atalho: com 1 carta ou menos e baralho, não compra sozinho; de mão vazia, joga as abertas antes de comprar
    {
      const S = mesa(comMods({ atalho: 1 }));
      const eu = P(S, 'eu');
      eu.hand = []; eu.open = cartas(5, 9, 12); S.discard = cartas(4);
      ok(S.deck.length > 0, 'Atalho: há baralho');
      const r = Core.apply(S, 'eu', { type: 'PLAY_CARDS', handIds: [], openIds: [eu.open[0].id] });
      ok(r.ok && eu.open.length === 2 && eu.hand.length === 0, 'Atalho: joga a aberta com baralho e não compra (ainda há abertas)');
      const S2 = mesa();
      P(S2, 'eu').hand = []; P(S2, 'eu').open = cartas(5, 9); S2.discard = cartas(4);
      ok(!Core.apply(S2, 'eu', { type: 'PLAY_CARDS', handIds: [], openIds: [P(S2, 'eu').open[0].id] }).ok, 'Sem Atalho: aberta com baralho é recusada');
      vez(S, 'eu');
      const rc = Core.apply(S, 'eu', { type: 'ATALHO_COMPRAR' });
      ok(rc.ok && eu.hand.length === 3 && S.players[S.turnIdx] === eu, 'Atalho: Comprar completa a mão e a vez continua');
      ok(!Core.apply(S, 'eu', { type: 'ATALHO_COMPRAR' }).ok, 'Atalho: com mão, não compra');
      // Jogar 2 de 3 deixa 1 carta: a mão não se completa; a aberta ainda não vale (há carta na mão)
      const S5 = mesa(comMods({ atalho: 1 }));
      const e5 = P(S5, 'eu');
      e5.hand = cartas(6, 6, 9); e5.open = cartas(5, 12); S5.discard = cartas(4);
      jogar(S5, 'eu', e5.hand.slice(0, 2));
      ok(e5.hand.length === 1 && S5.deck.length > 0, 'Atalho: com 1 carta na mão, não completa sozinho');
      vez(S5, 'eu');
      ok(!Core.apply(S5, 'eu', { type: 'PLAY_CARDS', handIds: [], openIds: [e5.open[0].id] }).ok, 'Atalho: com 1 carta na mão, a aberta ainda não vale');
      const r5 = Core.apply(S5, 'eu', { type: 'ATALHO_COMPRAR' });
      ok(r5.ok && e5.hand.length === 3, 'Atalho: com 1 carta, Comprar completa até 3');
      // Pegar o monte com 1 carta: a opção de comprar no lugar (a vez continua, o monte fica)
      const S7 = mesa(comMods({ atalho: 1 }));
      const e7 = P(S7, 'eu');
      e7.hand = cartas(3); e7.open = cartas(5); S7.discard = cartas(13);
      ok(Mods.opcoesRecolher(S7, e7).some(o => o.acao.atalhoComprar), 'Atalho: Pegar o monte oferece comprar');
      const r7 = Core.apply(S7, 'eu', { type: 'PICKUP_PILE', atalhoComprar: true, noLugar: true });
      ok(r7.ok && e7.hand.length === 3 && S7.discard.length === 1 && S7.players[S7.turnIdx] === e7, 'Atalho: comprar no lugar de recolher, e a vez continua');
      // Mão já cheia (T 1 com 1 carta): nada a comprar, o Atalho não vale (ciclo sem fim do fuzz, 2026-12-08)
      const S8 = mesa(comMods({ atalho: 1 }));
      const e8 = P(S8, 'eu');
      e8.T = 1; e8.hand = cartas(3); e8.open = cartas(5); S8.discard = cartas(13);
      vez(S8, 'eu');
      ok(!Core.apply(S8, 'eu', { type: 'ATALHO_COMPRAR' }).ok && !Mods.opcoesRecolher(S8, e8).some(o => o.acao.atalhoComprar),
        'Atalho: com a mão cheia (T 1), Comprar não vale');
      const a8 = AIEngine.decideTurnAction(S8, S8.turnIdx);
      ok(a8 && a8.type === 'PICKUP_PILE', 'Atalho: com a mão cheia e sem jogada, o bot recolhe (não fica comprando 0)', a8);
      // Sem Atalho: jogar 2 de 3 completa a mão
      const S6 = mesa();
      const e6 = P(S6, 'eu');
      e6.hand = cartas(6, 6, 9); S6.discard = cartas(4);
      jogar(S6, 'eu', e6.hand.slice(0, 2));
      ok(e6.hand.length === 3, 'Sem Atalho: a mão se completa');
      // A vez começa com a mão vazia: não completa sozinho
      const S3 = mesa(comMods({ atalho: 1 }));
      P(S3, 'eu').hand = []; P(S3, 'eu').open = cartas(5, 9); vez(S3, 'b2'); P(S3, 'b2').hand = cartas(6, 7, 8); S3.discard = cartas(4);
      jogar(S3, 'b2', [P(S3, 'b2').hand[0]]);
      ok(S3.players[S3.turnIdx].id === 'eu' && P(S3, 'eu').hand.length === 0, 'Atalho: no início da vez, a mão vazia fica vazia');
      // IA: sem aberta que sirva, compra (em vez de recolher)
      const S4 = mesa({ jogadores: { b1: { mods: { atalho: 1 } } } });
      vez(S4, 'b1'); P(S4, 'b1').hand = []; P(S4, 'b1').open = cartas(3, 4); S4.discard = cartas(9);
      ok(AIEngine.decideTurnAction(S4, S4.turnIdx).type === 'ATALHO_COMPRAR', 'Atalho (IA): sem jogada na mesa, compra');
    }
    // ♥ Coração de Pedra: nunca leva mais de 5 ao recolher (as de cima ficam)
    {
      const S = mesa(comMods({ coracao_de_pedra: 1 }));
      const eu = P(S, 'eu');
      eu.hand = cartas(14); S.discard = cartas(3, 4, 5, 6, 8, 9, 11, 12, 13);
      const antes = S.burnedCount || 0;
      const r = recolher(S, 'eu');
      ok(r.ok && eu.hand.length === 6 && S.burnedCount === antes + 4 && efeito(r, 'coracao_de_pedra'), 'Coração de Pedra: de 9, leva 5 e queima 4', vals(eu.hand));
      ok(JSON.stringify(vals(eu.hand)) === '[8,9,11,12,13,14]', 'Coração de Pedra: ficam as 5 de cima', vals(eu.hand));
    }
    // ♦ Fortuna: com 5 ou mais na mão, uma 2ª jogada de outro valor (opcional)
    {
      const S = mesa(comMods({ fortuna: 1 }, { T: 5 }));
      const eu = P(S, 'eu');
      eu.hand = [carta(5), carta(5, '♥'), carta(8), carta(9), carta(11)]; S.discard = cartas(4);
      const r = jogar(S, 'eu', [eu.hand[0]]);
      ok(r.ok && S.players[S.turnIdx] === eu && efeito(r, 'fortuna') && /Fortuna: Eu joga de novo/.test(S.bannerText), 'Fortuna: 5 na mão → joga de novo', S.bannerText);
      const outro5 = eu.hand.find(c => c.val === 5);
      ok(!RulesEngine.isCardPlayable(S, outro5) && /Fortuna/.test(RulesEngine.getInvalidMoveReason(S, outro5)), 'Fortuna: a 2ª não pode ser do mesmo valor');
      ok(jogar(S, 'eu', [eu.hand.find(c => c.val === 8)]).ok && S.players[S.turnIdx].id === 'b1', 'Fortuna: a 2ª jogada passa a vez (não há 3ª)');
      const S2 = mesa(comMods({ fortuna: 1 }, { T: 5 }));
      P(S2, 'eu').hand = cartas(5, 8, 9, 11); S2.discard = cartas(4);
      jogar(S2, 'eu', [P(S2, 'eu').hand[0]]);
      ok(S2.players[S2.turnIdx].id === 'b1', 'Fortuna: com 4 na mão, não');
      const S3 = mesa(comMods({ fortuna: 1 }, { T: 5 }));
      P(S3, 'eu').hand = cartas(5, 8, 9, 11, 12); S3.discard = cartas(4);
      jogar(S3, 'eu', [P(S3, 'eu').hand[0]]);
      ok(Core.apply(S3, 'eu', { type: 'PASS_TURN' }).ok && S3.players[S3.turnIdx].id === 'b1', 'Fortuna: a 2ª é opcional (Passar a vez)');
    }
    // ♣ Inverno: os adversários começam Gelados; o 7 de qualquer um obedece ao seu Sete Afiado
    {
      const S = mesa(comMods({ inverno: 1, sete_afiado: 2 }));
      ok(Mods.temEstado(P(S, 'b1'), 'gelado') && Mods.temEstado(P(S, 'b2'), 'gelado') && !Mods.temEstado(P(S, 'eu'), 'gelado'), 'Inverno: os adversários começam Gelados');
      vez(S, 'b1'); P(S, 'b1').hand = cartas(7, 9); S.discard = cartas(4);
      jogar(S, 'b1', [P(S, 'b1').hand[0]]);
      ok(S.limite7 === 3, 'Inverno: o 7 do bot pede 3 ou menos (Sete Afiado II)', S.limite7);
    }
  }

  // ---- Duos ---------------------------------------------------------------------------------
  function casosDuos() {
    // Fornalha: queimar o monte queima a carta mais baixa da mão (2 com 5 ou mais)
    for (const [mao, sai] of [[[10, 3, 5], 1], [[10, 3, 4, 5, 6, 8], 2]]) {
      const S = mesa(comMods({ fornalha: 1 }, { T: 6 }));
      const eu = P(S, 'eu'); eu.hand = cartas(...mao); S.discard = cartas(4);
      const r = jogar(S, 'eu', [eu.hand[0]]);
      const ev = r.events.find(e => e.type === 'efeito' && e.id === 'fornalha');
      ok(ev && ev.cards.length === sai && ev.cards.some(c => c.val === 3), `Fornalha: mão de ${mao.length - 1} depois do 10 → queima ${sai}`, ev && ev.cards.map(c => c.val));
    }
    // Brasa Protetora: cada queima dá 1 escudo (até 3)
    {
      const S = mesa(comMods({ brasa_protetora: 1 }));
      P(S, 'eu').hand = cartas(10, 5); S.discard = cartas(4);
      jogar(S, 'eu', [P(S, 'eu').hand[0]]);
      ok(P(S, 'eu').escudos === 1, 'Brasa Protetora: queimar dá 1 escudo');
    }
    // Choque Térmico: um adversário Vulnerável recolhe → você queima 2 cartas
    for (const [estados, dispara] of [[{ gelado: { vezes: 1 }, desfalcado: { vezes: 2 } }, true], [{ gelado: { vezes: 1 } }, false], [{ marcado: { por: 'b2', queimas: 2 }, gelado: { vezes: 1 } }, true]]) {
      const S = mesa({ jogadores: { eu: { mods: { choque_termico: 1 } }, b1: { estados } } });
      P(S, 'eu').hand = cartas(3, 4, 12); vez(S, 'b1'); S.discard = cartas(13);
      const r = recolher(S, 'b1');
      ok(efeito(r, 'choque_termico') === dispara && (P(S, 'eu').hand.length === (dispara ? 1 : 3)), `Choque Térmico: ${Object.keys(estados).join('+')} → ${dispara ? 'queima 2' : 'nada'}`);
    }
    // Cofre: recolher 8 ou mais queima as abaixo de 7
    {
      const S = mesa(comMods({ cofre: 1 }));
      const eu = P(S, 'eu'); eu.hand = cartas(14); S.discard = cartas(3, 4, 5, 6, 7, 9, 11, 15); // sem Coringa: com ele e jogada possível, não dá para recolher
      const r = recolher(S, 'eu');
      ok(r.ok && efeito(r, 'cofre') && JSON.stringify(vals(eu.hand)) === '[7,9,11,14,15]', 'Cofre: com 8, as abaixo de 7 queimam (o 2 fica)', vals(eu.hand));
      const S2 = mesa(comMods({ cofre: 1 }));
      P(S2, 'eu').hand = []; S2.discard = cartas(3, 4, 5, 6, 7, 9, 11);
      recolher(S2, 'eu');
      ok(P(S2, 'eu').hand.length === 7, 'Cofre: com 7, nada');
    }
    // Vingança: quem jogou a carta de cima fica Gelado e Desfalcado
    {
      const S = mesa(comMods({ vinganca: 1 }));
      S.discard = []; monteDe(S, 'b2', cartas(13));
      const r = recolher(S, 'eu');
      ok(efeito(r, 'vinganca') && Mods.temEstado(P(S, 'b2'), 'gelado') && Mods.temEstado(P(S, 'b2'), 'desfalcado'), 'Vingança: o dono do topo fica Gelado e Desfalcado');
    }
    // Pagar em Dobro (redesenho B4): quem perde a vez pela sua Rasteira também recebe a sua menor carta
    {
      const S = mesa(comMods({ pagar_em_dobro: 1, rasteira: 1 }));
      const eu = P(S, 'eu'), b1 = P(S, 'b1');
      eu.hand = [carta(13), carta(3), carta(9)]; S.discard = cartas(4);
      jogar(S, 'eu', [eu.hand[0]]);
      b1.hand = cartas(5);
      const r = Core.apply(S, 'b1', { type: 'PICKUP_PILE' });
      ok(S.pularVez === 'b1' && efeito(r, 'pagar_em_dobro') && b1.hand.some(c => c.val === 3) && !eu.hand.some(c => c.val === 3), 'Pagar em Dobro: quem perde a vez pela Rasteira recebe a sua menor carta');
      const S2 = mesa(comMods({ pagar_em_dobro: 1, rasteira: 1 }));
      const e2 = P(S2, 'eu');
      e2.hand = cartas(13, 3); S2.discard = cartas(4);
      jogar(S2, 'eu', [e2.hand[0]]);
      P(S2, 'b1').hand = [carta(14), carta(9)];
      jogar(S2, 'b1', [P(S2, 'b1').hand[0]]); // b1 joga por cima: a Rasteira não tira a vez de ninguém
      P(S2, 'b2').hand = cartas(5);
      Core.apply(S2, 'b2', { type: 'PICKUP_PILE' });
      ok(!P(S2, 'b2').hand.some(c => c.val === 3), 'Pagar em Dobro: sem a Rasteira tirar a vez, não entrega');
    }
  }

  // ---- Afinidade e vidas da run ------------------------------------------------------------
  function casosAfinidade() {
    {
      const S = mesa(comMods({ afinidade_espadas: 1 }));
      P(S, 'eu').hand = cartas(10, 5); S.discard = cartas(4);
      jogar(S, 'eu', [P(S, 'eu').hand[0]]);
      ok(Mods.temEstado(P(S, 'b1'), 'marcado'), 'Afinidade ♠ (2): seu 10 Marca o próximo');
    }
    {
      const S = mesa(comMods({ nove_ardente: 1, afinidade_espadas: 2 }));
      for (let k = 0; k < 2; k++) { vez(S, 'eu'); P(S, 'eu').hand = cartas(9, 5); S.discard = cartas(4); jogar(S, 'eu', [P(S, 'eu').hand[0]]); }
      ok(S.discard.length === 0, 'Afinidade ♠ (4): Nove Ardente I ganha +1 uso (2 queimas)');
    }
    ok(mesa(comMods({ afinidade_copas: 1 })).players.find(p => p.id === 'eu').escudos === 1, 'Afinidade ♥ (2): começa com 1 escudo');
    ok(P(mesa(comMods({ afinidade_ouros: 2 })), 'eu').hand.length === 4, 'Afinidade ♦ (4): T + 1');
    {
      const S = mesa(comMods({ gelo_fino: 1, afinidade_paus: 1 }));
      P(S, 'eu').hand = cartas(7, 5); S.discard = cartas(4);
      jogar(S, 'eu', [P(S, 'eu').hand[0]]);
      ok(P(S, 'b1').estados.gelado.vezes === 2, 'Afinidade ♣ (2): o Gelado que você aplica dura +1 vez', P(S, 'b1').estados.gelado);
    }
    {
      const slots = [{ id: 'eu', name: 'Eu', type: 'human' }, { id: 'b1', name: 'B1', type: 'bot', persona: 'easy' }, { id: 'b2', name: 'B2', type: 'bot', persona: 'easy' }];
      const { state } = Core.deal({ rules: CASA, slots, seed: '0123456789abcdef0123456789abcdef', mode: 'escalada', escalada: { jogadores: { eu: { mods: { afinidade_paus: 2 } } }, boss: { id: 'barao', bossId: 'b1', alvo: 'eu' } } });
      ok(Mods.temEstado(state.players.find(p => p.id === 'b1'), 'gelado'), 'Afinidade ♣ (4): o boss começa Gelado');
    }
    // Vidas da run: Fôlego Longo e afinidade de ♥ com 4
    {
      let run = Escalada.novaRun({ estilo: 'casa', regras: CASA, semente: '0123456789abcdef0123456789abcdef' });
      run = { ...run, partida: 5, vidas: 1, build: { folego_longo: 1 } };
      const m = Escalada.montarPartida(run);
      const r = Escalada.resultado(run, { escapeOrder: ['eu', m.boss.bossId], loserId: m.slots[2].id }, 'eu');
      ok(r.vidas === 3, 'Fôlego Longo I: vencer o boss de primeira recupera 2 vidas', r.vidas);
      const r2 = Escalada.resultado({ ...run, tentativa: 2 }, { escapeOrder: ['eu', m.boss.bossId], loserId: m.slots[2].id }, 'eu');
      ok(r2.vidas === 2, 'Fôlego Longo I: vencer o boss na 2ª tentativa recupera só 1 vida', r2.vidas);
      let run3 = { ...Escalada.novaRun({ estilo: 'casa', regras: CASA, semente: '0123456789abcdef0123456789abcdef' }), oferta: { partida: 2, opcoes: [{ id: 'folego_longo', nivel: 3 }] } };
      run3 = Escalada.escolherMelhoria(run3, 0);
      ok(run3.vidasMax === 4 && run3.bonusVida.includes('folego_longo'), 'Fôlego Longo III: +1 vida máxima');
      const de4 = { ...Escalada.novaRun({ estilo: 'casa', regras: CASA }), modo: 'encosta', build: { coracao_quente: 1, seguro_de_monte: 1, revide: 1 }, oferta: { partida: 4, opcoes: [{ id: 'troco', nivel: 1 }] } };
      ok(Escalada.escolherMelhoria(de4, 0).vidasMax === 4, 'Afinidade ♥ (4), no modo com afinidade: +1 vida máxima');
      ok(Escalada.escolherMelhoria({ ...de4, modo: 'trilha' }, 0).vidasMax === 3, 'Na Trilha (sem afinidade): nada');
      let rec = 0;
      for (let k = 0; k < 40; k++) {
        const base = { ...Escalada.novaRun({ estilo: 'casa', regras: CASA }), partida: 3, vidas: 2, build: { folego_longo: 2 } };
        if (Escalada.resultado(base, { escapeOrder: ['eu', 'x'], loserId: 'y' }, 'eu').vidas === 3) rec++;
      }
      ok(rec > 2 && rec < 25, 'Fôlego Longo II: escapar em 1º recupera 1 vida às vezes (25%)', rec);
      // a vida recuperada fica marcada no histórico (a tela do fim de partida avisa)
      const comFolego = Array.from({ length: 40 }, () => Escalada.resultado({ ...Escalada.novaRun({ estilo: 'casa', regras: CASA }), partida: 3, vidas: 2, build: { folego_longo: 2 } }, { escapeOrder: ['eu', 'x'], loserId: 'y' }, 'eu'))
        .filter(r => r.vidas === 3);
      ok(comFolego.length && comFolego.every(r => r.historico[r.historico.length - 1].folego), 'Fôlego Longo II: o histórico marca a vida recuperada');
    }
    // Aba Poderes: de onde vem o +1 uso (Catalisador e afinidade de ♠ com 4)
    {
      ok(Mods.ganhaUsoExtra({ catalisador: 1 }, 'nove_ardente', 1).join() === 'catalisador', '+1 uso: Catalisador');
      ok(Mods.ganhaUsoExtra({ afinidade_espadas: 2 }, 'mao_enxuta', 1).join() === 'afinidade_espadas', '+1 uso: afinidade de ♠ (4) num poder de ♠');
      ok(!Mods.ganhaUsoExtra({ afinidade_espadas: 1 }, 'mao_enxuta', 1).length, '+1 uso: afinidade de ♠ com 2 não dá');
      ok(!Mods.ganhaUsoExtra({ afinidade_espadas: 2 }, 'revide', 1).length, '+1 uso: afinidade de ♠ não vale fora de ♠');
      ok(!Mods.ganhaUsoExtra({ catalisador: 1, afinidade_espadas: 2 }, 'nove_ardente', 3).length, '+1 uso: nada no que já não tem limite');
      ok(Mods.textoUsoExtra(Mods.ganhaUsoExtra({ catalisador: 1, afinidade_espadas: 2 }, 'mao_enxuta', 1)) === 'O Catalisador e a afinidade de ♠ dão +2 usos.', '+1 uso: texto com as duas fontes');
      const run = { ...Escalada.novaRun({ estilo: 'casa', regras: CASA }), modo: 'encosta', build: { nove_ardente: 1, mao_enxuta: 1, trinca_fatal: 1, cinzas: 1 } };
      ok(Escalada.modsDaPartida(run).afinidade_espadas === 2 && !Escalada.modsDaPartida({ ...run, modo: 'trilha' }).afinidade_espadas, 'modsDaPartida: afinidade só no modo que a tem');
    }
  }

  // ---- Oferta (spec 4.2): andar 2, Lendários, Duos, proteção contra azar, naipe e afinidade de ♦ ----
  function casosOferta() {
    const SEM = (k) => k.toString(16).padStart(32, '0');
    const runDe = (modo, build, extra = {}) => ({ ...Escalada.novaRun({ estilo: 'casa', regras: CASA, semente: SEM(1) }), modo, build, ...extra });
    const ofertas = (modo, build, opts = {}, extra = {}, n = 200) =>
      Array.from({ length: n }, (_, k) => Escalada.sortearOferta(runDe(modo, build, { semente: SEM(k + 7), ...extra }), opts));
    const andar = (id) => Mods.porId(id).andar;
    const familia = (id) => Mods.porId(id).familia;
    // Trilha: nada além do andar 1, mesmo com tudo para abrir
    const tr = ofertas('trilha', { nove_ardente: 1, mao_enxuta: 1, trinca_fatal: 1 });
    ok(tr.every(o => o.opcoes.every(x => familia(x.id) === 'melhoria' && andar(x.id) === 1) && !o.azar), 'Oferta (Trilha): só andar 1, sem Lendário, Duo nem contagem de azar');
    // Encosta: o andar 2 de ♠ abre com uma do andar 1 de ♠, e só ele
    const en = ofertas('encosta', { nove_ardente: 1 });
    const do2 = en.flatMap(o => o.opcoes).filter(x => familia(x.id) === 'melhoria' && andar(x.id) === 2);
    ok(do2.length > 0 && do2.every(x => x.naipe === '♠'), 'Oferta (Encosta): o andar 2 aparece, só o do naipe aberto', [...new Set(do2.map(x => x.id))]);
    // Oferta de um naipe só (a mesa de um naipe, B2)
    ok(ofertas('encosta', {}, { naipe: '♥' }).every(o => o.opcoes.length === 3 && o.opcoes.every(x => x.naipe === '♥')), 'Oferta de ♥: as 3 opções são de ♥');
    // Lendário: cerca de 20% das ofertas do naipe, com os pré-requisitos
    const comAtalho = ofertas('encosta', { mao_enxuta: 1, nove_ardente: 1 }, { naipe: '♠' }, {}, 400).filter(o => o.opcoes.some(x => x.id === 'atalho')).length;
    ok(comAtalho > 40 && comAtalho < 130, 'Lendário: ~20% das ofertas de ♠ trazem o Atalho', comAtalho);
    ok(ofertas('encosta', { mao_enxuta: 1 }, { naipe: '♠' }).every(o => !o.opcoes.some(x => x.id === 'atalho')), 'Lendário: sem os pré-requisitos, nunca');
    const at = ofertas('encosta', { mao_enxuta: 1, nove_ardente: 1 }, { naipe: '♠', primeiro: true, limpa: true }, {}, 400).flatMap(o => o.opcoes).find(x => x.id === 'atalho');
    ok(at && at.raridade === 'lendario' && at.nivel === 1 && !at.bonusLimpa, 'Lendário: raridade própria, sem nível e sem bônus de nível', at);
    // Duo: cerca de 25%, numa oferta de qualquer um dos 2 naipes
    const comCofre = ofertas('encosta', { revide: 1, eco: 1 }, { naipe: '♦' }, {}, 400).filter(o => o.opcoes.some(x => x.id === 'cofre')).length;
    ok(comCofre > 60 && comCofre < 150, 'Duo: ~25% das ofertas de ♦ trazem o Cofre (♥ + ♦)', comCofre);
    // Proteção contra azar: 4 ofertas do naipe sem aparecer → a próxima traz garantido
    const garantida = ofertas('encosta', { mao_enxuta: 1, nove_ardente: 1 }, { naipe: '♠' }, { azar: { atalho: 4 } }, 50);
    ok(garantida.every(o => o.opcoes.some(x => x.id === 'atalho')), 'Azar: com 4 ofertas sem aparecer, o Atalho vem garantido');
    const sem = ofertas('encosta', { mao_enxuta: 1, nove_ardente: 1 }, { naipe: '♠' }, {}, 50).find(o => !o.opcoes.some(x => x.id === 'atalho'));
    ok(sem && sem.azar.atalho === 1, 'Azar: a oferta sem o Atalho conta 1', sem && sem.azar);
    const r1 = Escalada.escolherMelhoria({ ...runDe('encosta', { mao_enxuta: 1, nove_ardente: 1 }), oferta: sem }, null);
    ok(r1.azar && r1.azar.atalho === 1, 'Azar: a contagem vai para a run');
    // Afinidade de ♦ (2 de ♦): ofertas de ♦ com 4 opções; nas outras, 3
    ok(ofertas('encosta', { bolso_fundo: 1, eco: 1 }, { naipe: '♦' }, {}, 30).every(o => o.opcoes.length === 4), 'Afinidade ♦ (2): ofertas de ♦ com 4 opções');
    ok(ofertas('encosta', { bolso_fundo: 1, eco: 1 }, { naipe: '♣' }, {}, 30).every(o => o.opcoes.length === 3), 'Afinidade ♦: as de outro naipe continuam com 3');
    // (com só 4 melhorias de ♦ no andar 1, às vezes sobram menos de 3 que sirvam: a regra de sempre)
    ok(ofertas('trilha', { bolso_fundo: 1, eco: 1 }, { naipe: '♦' }, {}, 30).every(o => o.opcoes.length <= 3), 'Na Trilha (sem afinidade): nunca 4');
  }

  function run() {
    falhas = [];
    passou = 0;
    for (const [nome, f] of [['árvores', casosArvores], ['andar 2', casosAndar2], ['Lendários', casosLendarios], ['Duos', casosDuos], ['afinidade', casosAfinidade], ['oferta', casosOferta]]) {
      try { f(); } catch (e) { falhas.push(`erro (${nome}): ` + (e && e.stack || e)); }
    }
    return { ok: falhas.length === 0, passou, falhas };
  }
  return { run };
})();
