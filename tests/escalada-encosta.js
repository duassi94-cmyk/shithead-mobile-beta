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
    // O Coveiro · ⏳4 Cova (uma vez por partida): a carta do topo do monte vai para as suas fechadas
    {
      const S = mesaComBoss('coveiro');
      vezes(S, 3);
      const antes = P(S, 'eu').closed.length;
      const r = vezDoBoss(S, 6); // o 6 fica no topo
      const enterrada = P(S, 'eu').closed[P(S, 'eu').closed.length - 1];
      ok(efeito(r, 'coveiro') && P(S, 'eu').closed.length === antes + 1 && enterrada.val === 6 && enterrada.espiada, 'Coveiro · Cova: o topo do monte vai para as suas fechadas (conhecido)');
      ok(S.discard.length === 1 && S.discard.every(c => c.id !== enterrada.id) && S.discardPlayGroups.every(g => g.cards.every(c => c.id !== enterrada.id)), 'Coveiro · Cova: a carta sai do monte e dos grupos do monte');
      // B4: uma vez por partida (a intenção some depois da Cova)
      ok(!(S.intencoes && S.intencoes[P(S, 'b1').id]), 'Coveiro · Cova: depois dela, a intenção some (uma vez por partida)', S.intencoes);
      const depois = P(S, 'eu').closed.length;
      const r2 = vezes(S, 8);
      ok(!efeito(r2, 'coveiro') && P(S, 'eu').closed.length === depois, 'Coveiro · Cova: não volta na mesma partida');
    }
    // Cova sobre um 7 (achado no fuzz, 2026-12-08): o 7 vai para as fechadas e a regra dele sai junto.
    // Antes, a marca "7 ou menos" ficava; com o monte vazio, quem só tinha cartas altas travava
    {
      const S = mesaComBoss('coveiro');
      vezes(S, 3);
      const r = vezDoBoss(S, 7);
      const quem = S.players[S.turnIdx];
      const k = carta(13);
      quem.hand.push(k);
      ok(efeito(r, 'coveiro') && !S.constraint7 && jogar(S, quem.id, [k]).ok, 'Coveiro · Cova sobre um 7: a regra do 7 sai com a carta (o próximo joga um K)', { c7: S.constraint7 });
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

  // ---- 5.3 Truques ----------------------------------------------------------------------------
  function casosTruques() {
    const usar = (S, truque, campos = {}) => Core.apply(S, 'eu', { type: 'USE_TRICK', truque, ...campos });
    // Mesa com "você" levando truques (a vez é sua)
    function mesaComTruques(truques) {
      const S = mesaComBoss('rainha', { intencao: false });
      delete S.boss;
      const eu = P(S, 'eu');
      eu.truques = truques.slice();
      vez(S, 'eu');
      return { S, eu };
    }
    // A run: cai com 35%, no máximo 3, a Elite garante; só nos modos com truques
    {
      let caiu = 0, cheio = 0;
      for (let k = 1; k <= 300; k++) {
        const r = Escalada.resultado(runEncosta({ partida: 3 }, k), { escapeOrder: ['x', 'eu'], loserId: 'y' }, 'eu');
        if ((r.truques || []).length) caiu++;
        const c = Escalada.resultado(runEncosta({ partida: 3, truques: ['lixa', 'pinga', 'jejum'] }, k), { escapeOrder: ['x', 'eu'], loserId: 'y' }, 'eu');
        if (c.truques.length > 3) cheio++;
      }
      ok(caiu > 75 && caiu < 135, 'Truques: caem em cerca de 35% das vitórias', caiu);
      ok(!cheio, 'Truques: no máximo 3 guardados');
      const tr = Array.from({ length: 120 }, (_, k) => Escalada.resultado({ ...Escalada.novaRun({ estilo: 'casa', regras: CASA, semente: SEM(k + 1) }), partida: 3 }, { escapeOrder: ['x', 'eu'], loserId: 'y' }, 'eu'));
      ok(tr.every(r => !r.truques), 'Trilha: nenhum truque');
      const el = Array.from({ length: 40 }, (_, k) => Escalada.resultado(runEncosta({ partida: 7, porta: { tipo: 'elite', elite: 'agiota' } }, k + 600), { escapeOrder: ['x', 'eu'], loserId: 'y' }, 'eu'));
      ok(el.every(r => r.truques && r.truques.length === 1), 'Elite: a vitória garante um truque');
      const perdeu = Escalada.resultado(runEncosta({ partida: 3 }), { escapeOrder: ['x', 'y'], loserId: 'eu' }, 'eu');
      ok(!perdeu.truques, 'Perder: nenhum truque cai');
      const gasto = Escalada.resultado(runEncosta({ partida: 3, truques: ['lixa', 'lixa', 'pinga'] }), { escapeOrder: ['x', 'y'], loserId: 'eu', truquesUsados: ['lixa'] }, 'eu');
      ok(JSON.stringify(gasto.truques) === '["lixa","pinga"]', 'Truques usados saem da run (cada um uma vez)', gasto.truques);
      const m = Escalada.montarPartida(runEncosta({ partida: 3, truques: ['fosforo'] }));
      const S = Core.deal(m).state;
      ok(JSON.stringify(S.players.find(p => p.id === 'eu').truques) === '["fosforo"]', 'A partida leva os truques da run');
    }
    // Usar não gasta a vez, e o truque sai da mão de truques
    {
      const { S, eu } = mesaComTruques(['fosforo']);
      S.discard = cartas(5, 8, 12);
      const antes = S.burnedCount || 0;
      const r = usar(S, 'fosforo');
      ok(r.ok && S.discard.length === 0 && S.burnedCount === antes + 3 && S.players[S.turnIdx] === eu, 'Fósforo: queima o monte e a vez continua');
      ok(!eu.truques.length && eu.truquesUsados[0] === 'fosforo', 'Truque usado: sai e fica em truquesUsados');
      ok(!usar(S, 'fosforo').ok, 'Sem o truque: a ação é recusada');
      vez(S, 'b1');
      eu.truques = ['fosforo']; S.discard = cartas(5);
      ok(!usar(S, 'fosforo').ok, 'Fora da sua vez: recusado');
    }
    {
      const { S, eu } = mesaComTruques(['lixa']);
      eu.hand = cartas(4, 9, 13);
      const alvo = eu.hand[1];
      const b = Mods.botoesNaVez(S, eu).find(x => x.id === 'lixa');
      ok(b && b.passos && b.passos[0].opcoes.length === 3, 'Lixa: o botão pergunta qual carta');
      ok(usar(S, 'lixa', { cartaId: alvo.id }).ok && eu.hand.length === 2 && !eu.hand.includes(alvo), 'Lixa: queima a carta escolhida da mão');
      const { S: S2, eu: e2 } = mesaComTruques(['lixa']);
      e2.hand = cartas(4);
      ok(!Mods.botoesNaVez(S2, e2).some(x => x.id === 'lixa') && !usar(S2, 'lixa', { cartaId: e2.hand[0].id }).ok, 'Lixa: nunca a última carta da mão');
      // Antes do lance de abertura, a Lixa e a Isca esperam (senão queimariam a carta de abertura e a partida travaria)
      const { S: S3, eu: e3 } = mesaComTruques(['lixa', 'isca']);
      e3.hand = cartas(3, 9, 13); e3.open = [carta(12)]; S3.openingVal = 3;
      const bs = Mods.botoesNaVez(S3, e3).map(x => x.id);
      ok(!bs.includes('lixa') && !bs.includes('isca') && !usar(S3, 'lixa', { cartaId: e3.hand[0].id }).ok && !usar(S3, 'isca', { abertaId: e3.open[0].id, maoId: e3.hand[0].id }).ok && e3.hand.length === 3,
        'Lixa e Isca: só depois do lance de abertura');
      S3.openingVal = null;
      ok(Mods.botoesNaVez(S3, e3).some(x => x.id === 'lixa'), 'Lixa: depois da abertura, volta a aparecer');
    }
    {
      const { S, eu } = mesaComTruques(['espelhinho']);
      const prox = S.players[S.players.indexOf(eu) + 1];
      ok(usar(S, 'espelhinho').ok && Mods.cartasMostradas(S, eu, prox) === Infinity, 'Espelhinho: você vê a mão do próximo');
      const c = carta(14); eu.hand.push(c); S.discard = cartas(4);
      Core.apply(S, 'eu', { type: 'PLAY_CARDS', handIds: [c.id], openIds: [] });
      ok(!Mods.cartasMostradas(S, eu, prox), 'Espelhinho: só nesta vez');
    }
    {
      const { S, eu } = mesaComTruques(['pinga', 'jejum']);
      eu.hand = cartas(4, 5, 6);
      ok(usar(S, 'pinga').ok && Mods.tamanhoMao(eu) === 4 && eu.hand.length === 4, 'Pinga: T +1 e já completa a mão');
      ok(usar(S, 'jejum').ok && Mods.tamanhoMao(eu) === 3, 'Jejum: T −1');
    }
    {
      const { S, eu } = mesaComTruques(['bola_de_neve', 'meia_volta']);
      const prox = S.players[S.players.indexOf(eu) + 1];
      ok(usar(S, 'bola_de_neve').ok && Mods.temEstado(prox, 'gelado'), 'Bola de Neve: o próximo fica Gelado');
      const d = S.direction;
      ok(usar(S, 'meia_volta').ok && S.direction === -d, 'Meia-volta: inverte o sentido');
    }
    {
      const { S, eu } = mesaComTruques(['isca']);
      eu.open = [carta(3), carta(12)]; eu.hand = cartas(5, 14);
      const a = eu.open[0], m = eu.hand[1];
      const b = Mods.botoesNaVez(S, eu).find(x => x.id === 'isca');
      ok(b && b.passos.length === 2, 'Isca: dois passos (a aberta e a carta da mão)');
      ok(usar(S, 'isca', { abertaId: a.id, maoId: m.id }).ok && eu.open[0] === m && eu.hand.includes(a), 'Isca: troca a aberta pela carta da mão');
    }
    // Os bots não usam truques; a cópia para simulação leva os truques
    {
      const { S, eu } = mesaComTruques(['lixa']);
      const sim = Core.cloneForSim(S);
      ok(sim.players.find(p => p.id === 'eu').truques[0] === 'lixa', 'Simulação: a cópia leva os truques');
    }
  }

  // ---- 5.4 Apostadores ------------------------------------------------------------------------
  function casosApostadores() {
    const nova = (extra = {}, k = 1) => Escalada.novaRun({ modo: 'encosta', estilo: 'casa', regras: CASA, semente: SEM(k), ...extra });
    // A run da Encosta começa com um Apostador e a melhoria inicial do naipe favorito
    {
      const r = nova();
      const a = Mods.porId(r.apostador);
      const ids = Object.keys(r.build);
      ok(a && a.familia === 'apostador' && a.livre, 'Encosta: a run começa com um Apostador (sem escolha: um dos livres)', r.apostador);
      ok(ids.length === 1 && r.build[ids[0]] === 1 && Mods.porId(ids[0]).naipe === a.naipe && Mods.porId(ids[0]).andar === 1, 'Encosta: a melhoria inicial é do andar 1 do naipe favorito, no nível I', r.build);
      const t = Escalada.novaRun({ estilo: 'casa', regras: CASA, semente: SEM(1) });
      ok(!t.apostador && !Object.keys(t.build).length, 'Trilha: sem Apostador nem melhoria inicial');
      ok(JSON.stringify(Escalada.melhoriasIniciais('dona_brasa', CASA)) === JSON.stringify(['nove_ardente', 'trinca_fatal', 'ponta_de_faca']), 'Melhorias iniciais: as do andar 1 do naipe', Escalada.melhoriasIniciais('dona_brasa', CASA));
    }
    // Seu Amparo: 4 vidas (máximo 3: a 4ª, perdida, não volta); a escolha da melhoria inicial vale
    {
      const r = nova({ apostador: 'seu_amparo', melhoriaInicial: 'revide' });
      ok(r.vidas === 4 && r.vidasMax === 3 && JSON.stringify(r.build) === '{"revide":1}', 'Seu Amparo: 4 vidas (máximo 3), e a melhoria inicial escolhida', { vidas: r.vidas, vidasMax: r.vidasMax, build: r.build });
      // Vencer o boss com a vida extra não tira vida (a cura não passa do máximo, mas também não desce)
      const b = Escalada.resultado({ ...r, partida: 5, oferta: null }, { escapeOrder: ['eu', 'b1'], loserId: 'b2' });
      ok(b.vidas === 4, 'Seu Amparo: vencer o boss com 4 vidas continua com 4', b.vidas);
      ok(JSON.stringify(nova({ apostador: 'seu_amparo', melhoriaInicial: 'nove_ardente' }).build) !== '{"nove_ardente":1}', 'Melhoria inicial de outro naipe não vale');
    }
    // Nhô Moeda: o T começa em 4
    {
      const m = Escalada.montarPartida(nova({ apostador: 'nho_moeda', melhoriaInicial: 'eco' })); // o Eco não mexe na mão inicial
      ok(m.escalada.jogadores.eu.T === 4 && m.escalada.jogadores.eu.mods.nho_moeda === 1, 'Nhô Moeda: o T começa em 4', m.escalada.jogadores.eu);
      const S = Core.deal(m).state;
      ok(S.players.find(p => p.id === 'eu').hand.length === 4, 'Nhô Moeda: a mão começa com 4 cartas');
    }
    // Dona Brasa: seus 10 deixam o próximo Marcado
    {
      const S = mesaComBoss('rainha', { intencao: false, mods: { dona_brasa: 1 } });
      delete S.boss;
      vez(S, 'eu');
      const dez = carta(10); P(S, 'eu').hand.push(dez); S.discard = cartas(4);
      const r = jogar(S, 'eu', [dez]);
      ok(Mods.temEstado(P(S, 'b1'), 'marcado') && efeito(r, 'dona_brasa'), 'Dona Brasa: o 10 deixa o próximo Marcado');
      // Toda queima sua também (aqui, o 9 do Nove Ardente)
      const S2 = mesaComBoss('rainha', { intencao: false, mods: { dona_brasa: 1, nove_ardente: 1 } });
      delete S2.boss;
      vez(S2, 'eu');
      const nove = carta(9); P(S2, 'eu').hand.push(nove); S2.discard = cartas(4);
      const r2 = jogar(S2, 'eu', [nove]);
      ok(Mods.temEstado(P(S2, 'b1'), 'marcado') && efeito(r2, 'dona_brasa'), 'Dona Brasa: a queima do Nove Ardente deixa o próximo Marcado');
    }
    // A Rasteira: estados que você aplica duram +1 vez
    {
      const S = mesaComBoss('rainha', { intencao: false, mods: { a_rasteira: 1 } });
      Mods.aplicarEstado(S, P(S, 'b1'), 'gelado', { por: 'eu' });
      const S2 = mesaComBoss('rainha', { intencao: false });
      Mods.aplicarEstado(S2, P(S2, 'b1'), 'gelado', { por: 'eu' });
      ok(P(S, 'b1').estados.gelado.vezes === P(S2, 'b1').estados.gelado.vezes + 1, 'A Rasteira: o estado que você aplica dura +1 vez');
    }
    // Naipe favorito: pesa ×1,5 nas portas
    {
      const conta = (apostador) => {
        let n = 0;
        for (let k = 1; k <= 400; k++) n += Escalada.sortearPortas(runEncosta({ partida: 7, apostador }, k), 7).opcoes.filter(o => o.tipo === 'naipe' && o.naipe === '♠').length;
        return n;
      };
      const com = conta('dona_brasa'), sem = conta(null);
      ok(com > sem * 1.15, 'Naipe favorito: a mesa de ♠ aparece mais com Dona Brasa', { com, sem });
    }
    // Desbloqueio: na oficial, Dona Brasa e Nhô Moeda; o boss 10 com Dona Brasa libera Seu Amparo
    {
      const meta = Escalada.metaVazia();
      ok(JSON.stringify(Escalada.apostadoresLiberados(meta, 'prod')) === '["dona_brasa","nho_moeda"]', 'Oficial: Dona Brasa e Nhô Moeda vêm liberados');
      ok(Escalada.apostadoresLiberados(meta, 'beta').length === 4, 'Beta e computador: todos liberados');
      const m2 = Escalada.registrarFim(meta, { ...nova({ apostador: 'dona_brasa' }), bossMaisAlto: 2, pontos: 9 });
      ok(Escalada.apostadoresLiberados(m2, 'prod').includes('seu_amparo') && !Escalada.apostadoresLiberados(m2, 'prod').includes('a_rasteira'), 'Vencer o boss 10 com Dona Brasa libera Seu Amparo');
      const m3 = Escalada.registrarFim(meta, { ...nova({ apostador: 'nho_moeda' }), bossMaisAlto: 1, pontos: 3 });
      ok(!m3.apostadores, 'Sem vencer o boss 10, nada é liberado');
    }
  }

  function run() {
    falhas = []; passou = 0;
    [casosIntencao, casosPactos, casosTruques, casosApostadores].forEach(f => {
      try { f(); } catch (e) { falhas.push(`${f.name} quebrou: ${e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e}`); }
    });
    return { ok: falhas.length === 0, passou, falhas };
  }
  return { run, runEncosta, mesaComBoss };
})();
