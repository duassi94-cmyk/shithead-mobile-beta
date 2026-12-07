// Testes da etapa B3 do modo Escalada (Modo II, Encosta): a intenção dos bosses, os Pactos, os
// truques e os Apostadores, cada um numa mesa montada ou numa run de teste.
// Spec: docs/modo-escalada-mvp.md, seções 7, 8.1, 8.3 e 9.3.
// Numa aba do jogo (http://localhost:8765/), depois de tests/escalada-motor.js:
//
//   const s = document.createElement('script'); s.src = 'tests/escalada-encosta.js'; document.head.appendChild(s);
//   EscaladaEncosta.run()   -> { ok, passou, falhas: [...] }
//
// Em Node: node tests/node/encosta.mjs (junto com o fuzz com elites e intenções).
window.EscaladaEncosta = (() => {
  if (typeof EscaladaMotor === 'undefined') throw new Error('carregue antes tests/escalada-motor.js');
  const { carta, cartas, P, vez, CASA } = EscaladaMotor;
  const SEM = (k) => k.toString(16).padStart(32, '0');
  const jogar = (S, id, cs) => Core.apply(S, id, { type: 'PLAY_CARDS', handIds: cs.map(c => c.id), openIds: [] });
  const efeito = (r, id) => r.events.some(e => e.type === 'efeito' && e.id === id);

  let falhas = [];
  let passou = 0;
  function ok(cond, nome, detalhe) {
    if (cond) passou++;
    else falhas.push(detalhe === undefined ? nome : `${nome} (${JSON.stringify(detalhe)})`);
  }

  // Run da Encosta para teste (o modo ainda não abre sozinho: o perfil vem por cima da Trilha)
  const runEncosta = (extra = {}, k = 1) => ({ ...Escalada.novaRun({ estilo: 'casa', regras: CASA, semente: SEM(k) }), modo: 'encosta', ...extra });

  /* Mesa com o boss em 'b1' contra 'eu'. intencao: o modo tem a intenção dos bosses. */
  function mesaComBoss(id, { intencao = true, mods = {} } = {}) {
    const slots = [{ id: 'eu', name: 'Eu', type: 'human' }, { id: 'b1', name: 'Boss', type: 'bot', persona: 'medium' }, { id: 'b2', name: 'B2', type: 'bot', persona: 'medium' }];
    const { state } = Core.deal({ rules: CASA, slots, seed: SEM(91), mode: 'escalada',
      escalada: { jogadores: { eu: { mods } }, boss: { id, bossId: 'b1', alvo: 'eu' }, ...(intencao ? { intencao: true } : {}) } });
    state.players.sort((a, b) => slots.findIndex(s => s.id === a.id) - slots.findIndex(s => s.id === b.id));
    state.players.forEach((p, i) => { p.seatNumber = i + 1; p.readySwap = true; });
    state.phase = 'PLAY'; state.openingVal = null; state.openingLabel = null;
    return state;
  }
  // Uma vez do boss: joga uma carta baixa sobre um monte com 1 carta (passa a vez)
  function vezDoBoss(S, val = 5) {
    vez(S, 'b1');
    const c = carta(val);
    P(S, 'b1').hand.push(c);
    S.discard = cartas(4);
    S.discardPlayGroups = [{ playerName: 'x', playerId: 'b2', cards: S.discard.slice() }];
    return jogar(S, 'b1', [c]);
  }
  const vezes = (S, n) => { let r = null; for (let i = 0; i < n; i++) r = vezDoBoss(S); return r; };

  // ---- 5.1 Intenção dos bosses ----------------------------------------------------------------
  function casosIntencao() {
    // Trilha (sem intenção): o boss só tem a regra fixa
    {
      const S = mesaComBoss('rainha', { intencao: false });
      ok(!S.intencoes, 'Trilha: o boss não tem intenção');
      const m = Escalada.montarPartida({ ...Escalada.novaRun({ estilo: 'casa', regras: CASA, semente: SEM(2) }), partida: 5 });
      ok(!m.escalada.intencao, 'Trilha: a partida de boss não liga a intenção');
      const e = Escalada.montarPartida(runEncosta({ partida: 5 }));
      ok(e.escalada.intencao === true, 'Encosta: a partida liga a intenção dos bosses');
    }
    // Rainha do Gelo · ⏳3 Nevasca: você fica Gelado
    {
      const S = mesaComBoss('rainha');
      ok(S.intencoes && S.intencoes.b1 && S.intencoes.b1.faltam === 3 && S.intencoes.b1.id === 'rainha', 'Intenção do boss: começa com ⏳3 (Rainha)', S.intencoes);
      vezes(S, 2);
      ok(!Mods.temEstado(P(S, 'eu'), 'gelado') && S.intencoes.b1.faltam === 1, 'Intenção do boss: desconta a cada vez dele');
      const r = vezDoBoss(S);
      ok(Mods.temEstado(P(S, 'eu'), 'gelado') && efeito(r, 'rainha') && S.intencoes.b1.faltam === 3, 'Rainha · Nevasca: você fica Gelado e a contagem recomeça');
    }
    // Barão do Monte · ⏳4 Cobrança: você fica Sobrecarregado +1 (somando)
    {
      const S = mesaComBoss('barao');
      vezes(S, 4);
      ok(Mods.temEstado(P(S, 'eu'), 'sobrecarregado'), 'Barão · Cobrança: você fica Sobrecarregado');
      vezes(S, 4);
      ok(P(S, 'eu').estados.sobrecarregado && P(S, 'eu').estados.sobrecarregado.mais === 2, 'Barão · Cobrança: soma (+2 na 2ª vez)', P(S, 'eu').estados);
    }
    // O Coveiro · ⏳4 Cova: a carta do topo do monte vai para as suas fechadas
    {
      const S = mesaComBoss('coveiro');
      vezes(S, 3);
      const antes = P(S, 'eu').closed.length;
      const r = vezDoBoss(S, 6); // o 6 fica no topo
      const enterrada = P(S, 'eu').closed[P(S, 'eu').closed.length - 1];
      ok(efeito(r, 'coveiro') && P(S, 'eu').closed.length === antes + 1 && enterrada.val === 6 && enterrada.espiada, 'Coveiro · Cova: o topo do monte vai para as suas fechadas (conhecido)');
      ok(S.discard.length === 1 && S.discard.every(c => c.id !== enterrada.id) && S.discardPlayGroups.every(g => g.cards.every(c => c.id !== enterrada.id)), 'Coveiro · Cova: a carta sai do monte e dos grupos do monte');
    }
    // O Espelho · ⏳3 Miragem: a aberta mais baixa dele pela sua melhor carta (sem abertas: da mão)
    {
      const S = mesaComBoss('espelho');
      const boss = P(S, 'b1'), eu = P(S, 'eu');
      ok(eu.open.length === 0 && eu.closed.length === 6, 'Espelho: a regra dele continua (suas abertas viradas)');
      boss.open = [carta(3), carta(12)];
      eu.hand = [carta(5), carta(13), carta(8)];
      vezes(S, 3);
      ok(boss.open.some(c => c.val === 13) && eu.hand.some(c => c.val === 3) && !eu.hand.some(c => c.val === 13), 'Espelho · Miragem: sem abertas, a sua carta mais alta da mão vai para a mesa dele', { aberta: boss.open.map(c => c.val), mao: eu.hand.map(c => c.val) });
    }
    // A vez perdida conta, e a cópia para simulação leva a contagem
    {
      const S = mesaComBoss('rainha');
      const sim = Core.cloneForSim(S);
      ok(sim.intencaoBoss && sim.intencoes && sim.intencoes.b1.faltam === 3 && sim.intencoes !== S.intencoes, 'Simulação: a cópia leva a intenção do boss');
    }
  }

  // ---- 5.2 Pactos -----------------------------------------------------------------------------
  function casosPactos() {
    const ehPacto = (o) => Mods.porId(o.id).familia === 'pacto';
    // Trilha: nunca há Pacto
    let tr = 0;
    for (let k = 1; k <= 120; k++) tr += Escalada.sortearReliquias({ ...Escalada.novaRun({ estilo: 'casa', regras: CASA, semente: SEM(k) }), partida: 5 }, 5).opcoes.filter(ehPacto).length;
    ok(tr === 0, 'Trilha: as relíquias do boss nunca trazem Pacto', tr);
    // Encosta: em cerca de 40% das ofertas, uma das opções é um Pacto (só os que o modo comporta)
    let com = 0, ids = new Set(), miticoOk = true, umSo = true;
    for (let k = 1; k <= 300; k++) {
      const o = Escalada.sortearReliquias(runEncosta({ partida: 20 }, k), 20);
      const p = o.opcoes.filter(ehPacto);
      if (p.length) com++;
      if (p.length > 1) umSo = false;
      p.forEach(x => ids.add(x.id));
      if (!o.opcoes.some(x => x.raridade === 'mitico')) miticoOk = false;
    }
    ok(com > 90 && com < 150, 'Encosta: um Pacto em cerca de 40% das ofertas', com);
    ok(umSo, 'Encosta: no máximo um Pacto por oferta');
    ok([...ids].every(id => id === 'pacto_do_coringa' || id === 'pacto_de_sangue') && ids.size === 2, 'Encosta: só Coringa e Sangue (Mercador e Fogo pedem maldições e Fogueira)', [...ids]);
    ok(miticoOk, 'Encosta: o boss 20 continua garantindo um Mítico');
    // Já tem o Pacto: ele não volta
    const comCoringa = Array.from({ length: 150 }, (_, k) => Escalada.sortearReliquias(runEncosta({ partida: 10, reliquias: ['pacto_do_coringa'] }, k + 400), 10));
    ok(comCoringa.every(o => !o.opcoes.some(x => x.id === 'pacto_do_coringa')), 'Pacto que você já tem não volta');
    // Pacto de Sangue: −1 vida máxima ao escolher e +1 raridade nas ofertas
    {
      const r0 = runEncosta({ partida: 5, vidas: 3, vidasMax: 3, ofertaReliquias: { partida: 5, boss: 'coveiro', opcoes: [{ id: 'pacto_de_sangue', raridade: 'pacto' }] } });
      const r1 = Escalada.escolherReliquia(r0, 0);
      ok(r1.reliquias.includes('pacto_de_sangue') && r1.vidasMax === 2 && r1.vidas === 2, 'Pacto de Sangue: −1 vida máxima (as vidas acompanham)', { max: r1.vidasMax, vidas: r1.vidas });
      const com = Escalada.resultado({ ...r1, partida: 7 }, { escapeOrder: ['x', 'eu'], loserId: 'y' }, 'eu');
      const sem = Escalada.resultado(runEncosta({ partida: 7 }), { escapeOrder: ['x', 'eu'], loserId: 'y' }, 'eu');
      ok(com.oferta.opcoes.every(o => o.bonusSangue || o.especial || o.nivel === 3) && com.oferta.tipo !== 'elite', 'Pacto de Sangue: cada opção da oferta vem com +1 raridade', com.oferta.opcoes);
      ok(com.oferta.opcoes.reduce((t, o) => t + (o.nivel || 0), 0) > sem.oferta.opcoes.reduce((t, o) => t + (o.nivel || 0), 0), 'Pacto de Sangue: a oferta fica melhor');
    }
    // Pacto do Coringa: +1 nível em todas as melhorias (até III) e T −1 na partida
    {
      const run = runEncosta({ partida: 6, build: { nove_ardente: 1, eco: 3 }, reliquias: ['pacto_do_coringa'] });
      const mods = Escalada.modsDaPartida(run);
      ok(mods.nove_ardente === 2 && mods.eco === 3, 'Pacto do Coringa: +1 nível nas melhorias (até III)', mods);
      const m = Escalada.montarPartida(run);
      ok(m.escalada.jogadores.eu.T === 2, 'Pacto do Coringa: o seu T fica 2', m.escalada.jogadores.eu);
      const S = Core.deal(m).state;
      ok(S.players.find(p => p.id === 'eu').hand.length === 2, 'Pacto do Coringa: a mão começa com 2 cartas');
      const sem = Escalada.montarPartida(runEncosta({ partida: 6 }));
      ok(sem.escalada.jogadores.eu.T === undefined, 'Sem o Pacto: o T não vai na config (padrão 3)');
    }
  }

  function run() {
    falhas = []; passou = 0;
    [casosIntencao, casosPactos].forEach(f => {
      try { f(); } catch (e) { falhas.push(`${f.name} quebrou: ${e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e}`); }
    });
    return { ok: falhas.length === 0, passou, falhas };
  }
  return { run, runEncosta, mesaComBoss };
})();
