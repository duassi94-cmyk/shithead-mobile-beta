// Testes das portas e das elites do modo Escalada (etapa B2, Modo II): o sorteio das mesas
// (nunca iguais, 3 antes do boss, pesos, Fôlego só sem vidas cheias, Cálice só com melhoria
// abaixo do III, Elite a partir da 6 e nunca duas seguidas), a recompensa de cada porta, a
// elite montada na mesa e a habilidade de cada uma (a intenção com contagem regressiva).
// Spec: docs/modo-escalada-mvp.md, seções 4.0 e 8.4.
// Numa aba do jogo (http://localhost:8765/), depois de tests/escalada-motor.js:
//
//   const s = document.createElement('script'); s.src = 'tests/escalada-portas.js'; document.head.appendChild(s);
//   EscaladaPortas.run()   -> { ok, passou, falhas: [...] }
//
// Em Node: node tests/node/portas.mjs (junto com o fuzz com elites).
window.EscaladaPortas = (() => {
  if (typeof EscaladaMotor === 'undefined') throw new Error('carregue antes tests/escalada-motor.js');
  const { mesa, carta, cartas, P, vez, CASA } = EscaladaMotor;
  const SEM = (k) => k.toString(16).padStart(32, '0');
  const jogar = (S, id, cs) => Core.apply(S, id, { type: 'PLAY_CARDS', handIds: cs.map(c => c.id), openIds: [] });
  const efeito = (r, id) => r.events.some(e => e.type === 'efeito' && e.id === id);

  let falhas = [];
  let passou = 0;
  function ok(cond, nome, detalhe) {
    if (cond) passou++;
    else falhas.push(detalhe === undefined ? nome : `${nome} (${JSON.stringify(detalhe)})`);
  }

  // Uma run da Encosta (o modo ainda não abre sozinho: o perfil vem por cima da run da Trilha)
  const runEncosta = (extra = {}, k = 1) => ({ ...Escalada.novaRun({ estilo: 'casa', regras: CASA, semente: SEM(k) }), modo: 'encosta', ...extra });
  // Termina a partida atual: 'eu' escapa em 2º (vence sem bônus de 1º) ou fica por último
  const venceu = (run) => Escalada.resultado(run, { escapeOrder: ['x', 'eu'], loserId: 'y' }, 'eu');
  const perdeu = (run) => Escalada.resultado(run, { escapeOrder: ['x', 'y'], loserId: 'eu' }, 'eu');

  // ---- O sorteio das portas ----------------------------------------------------------------
  function casosSorteio() {
    let iguais = 0, tres = true, dois = true, folegoCheio = 0, caliceSem = 0, eliteCedo = 0, eliteSeguida = 0;
    const conta = {};
    for (let k = 1; k <= 300; k++) {
      const run = runEncosta({ partida: 3 + (k % 6), build: k % 3 ? { nove_ardente: 1 } : {} }, k);
      const M = run.partida;
      const anterior = k % 4 === 0 ? { tipo: 'elite', elite: 'agiota' } : null;
      const p = Escalada.sortearPortas(run, M, anterior);
      const chaves = p.opcoes.map(o => o.tipo + (o.naipe || ''));
      if (new Set(chaves).size !== chaves.length) iguais++;
      if (Escalada.ehBoss(M + 1) && p.opcoes.length !== 3) tres = false;
      if (!Escalada.ehBoss(M + 1) && p.opcoes.length !== 2) dois = false;
      p.opcoes.forEach(o => {
        conta[o.tipo] = (conta[o.tipo] || 0) + 1;
        if (o.tipo === 'folego') folegoCheio++; // vidas cheias aqui
        if (o.tipo === 'calice' && !Object.keys(run.build).length) caliceSem++;
        if (o.tipo === 'elite' && M < 6) eliteCedo++;
        if (o.tipo === 'elite' && anterior) eliteSeguida++;
      });
    }
    ok(!iguais, 'Portas: as mesas oferecidas de uma vez nunca são iguais', iguais);
    ok(tres, 'Portas: 3 mesas quando a próxima é a última antes do boss');
    ok(dois, 'Portas: 2 mesas nas outras partidas');
    ok(!folegoCheio, 'Portas: Mesa do Fôlego só quando faltam vidas', folegoCheio);
    ok(!caliceSem, 'Portas: Mesa do Cálice só com melhoria abaixo do III', caliceSem);
    ok(!eliteCedo, 'Portas: Elite só a partir da partida 6', eliteCedo);
    ok(!eliteSeguida, 'Portas: Elite nunca duas seguidas', eliteSeguida);
    ok(conta.naipe > conta.calice && conta.calice > (conta.elite || 0), 'Portas: o peso (naipe > Cálice > Elite)', conta);
    // Fôlego aparece quando faltam vidas
    const comFalta = Array.from({ length: 60 }, (_, k) => Escalada.sortearPortas(runEncosta({ partida: 7, vidas: 1 }, k + 50), 7));
    ok(comFalta.some(p => p.opcoes.some(o => o.tipo === 'folego')), 'Portas: com vidas faltando, o Fôlego aparece às vezes');
    // Cálice: build toda no III não tem Cálice
    const noIII = Array.from({ length: 60 }, (_, k) => Escalada.sortearPortas(runEncosta({ partida: 7, build: { nove_ardente: 3 } }, k + 120), 7));
    ok(noIII.every(p => !p.opcoes.some(o => o.tipo === 'calice')), 'Portas: sem melhoria abaixo do III, sem Cálice');
    // A mesma semente dá as mesmas portas
    const a = JSON.stringify(Escalada.sortearPortas(runEncosta({ partida: 7 }, 9), 7));
    ok(a === JSON.stringify(Escalada.sortearPortas(runEncosta({ partida: 7 }, 9), 7)), 'Portas: a mesma semente dá as mesmas mesas');
  }

  // ---- O fluxo da run com portas --------------------------------------------------------------
  function casosFluxo() {
    // Trilha: nunca há portas
    const tr = venceu({ ...Escalada.novaRun({ estilo: 'casa', regras: CASA, semente: SEM(3) }), partida: 2 });
    ok(!tr.portas && tr.oferta && !tr.historico[0].porta, 'Trilha: vencer dá a oferta aberta e nenhuma porta');
    // Encosta: vencer a 1ª partida (sem porta) dá a oferta aberta e as portas da 2ª
    let r = venceu(runEncosta());
    ok(r.oferta && !r.oferta.naipe && r.portas && r.portas.partida === 2 && r.portas.opcoes.length === 2, 'Encosta: sem porta, oferta aberta; depois, 2 portas para a próxima', r.portas);
    r = Escalada.escolherMelhoria(r, 0);
    const naipeIdx = r.portas.opcoes.findIndex(o => o.tipo === 'naipe');
    r = Escalada.escolherPorta(r, naipeIdx);
    ok(!r.portas && r.porta && r.porta.tipo === 'naipe' && r.historico.some(h => h.porta), 'Escolher a porta: vira a porta da próxima partida');
    const naipe = r.porta.naipe;
    r = venceu(r);
    ok(r.oferta && r.oferta.naipe === naipe && r.oferta.opcoes.every(o => o.naipe === naipe || (Mods.porId(o.id).naipesLista || []).includes(naipe)), 'Mesa de um naipe: a oferta é só daquele naipe', r.oferta);
    ok(!r.porta && r.historico.find(h => h.partida === 2 && h.venceu !== undefined).porta.naipe === naipe, 'A porta usada fica no histórico da partida');
    // Perder: nada de recompensa nem de portas
    let p = Escalada.escolherPorta(Escalada.escolherMelhoria(venceu(runEncosta({ partida: 3 })), null), 0);
    p = perdeu(p);
    ok(!p.portas && !p.porta && !p.oferta && p.vidas === 2, 'Perder: sem recompensa e sem portas (a próxima partida não tem porta)');
    // Antes do boss: a partida 4 vencida não dá portas para a 5 (o boss)
    const b = venceu(runEncosta({ partida: 4 }));
    ok(!b.portas && b.partida === 5, 'A partida de boss não tem porta');
    // Cálice: evoluir uma melhoria sua
    const c = venceu(runEncosta({ partida: 6, build: { nove_ardente: 1, eco: 2, revide: 3 }, porta: { tipo: 'calice' } }));
    ok(c.oferta.tipo === 'calice' && c.oferta.opcoes.length === 2 && c.oferta.opcoes.every(o => o.evoluir && o.nivel === o.evoluir + 1 && o.id !== 'revide'), 'Mesa do Cálice: +1 nível numa melhoria sua abaixo do III', c.oferta);
    const c2 = Escalada.escolherMelhoria(c, c.oferta.opcoes.findIndex(o => o.id === 'eco'));
    ok(c2.build.eco === 3, 'Mesa do Cálice: a escolhida sobe um nível');
    ok(c2.build.nove_ardente === 2 && c2.historico[c2.historico.length - 1].junto.id === 'nove_ardente', 'Mesa do Cálice: a outra opção (a mais baixa) sobe junto', c2.build);
    const c3 = Escalada.escolherMelhoria(c, c.oferta.opcoes.findIndex(o => o.id === 'nove_ardente'));
    ok(c3.build.nove_ardente === 2 && c3.build.eco === 3, 'Mesa do Cálice: escolhendo a mais baixa, a outra sobe junto', c3.build);
    const c4 = Escalada.escolherMelhoria(c, null);
    ok(c4.build.nove_ardente === 1 && c4.build.eco === 2, 'Mesa do Cálice: pular não sobe nada', c4.build);
    /* Relato de 2026-12-08: as mesas são sorteadas antes de escolher a recompensa anterior, que
       pode levar ao III a última melhoria que subiria. O Cálice sem nada para subir dá 1 nova. */
    const noIII = { nove_ardente: 3, eco: 3, revide: 3 };
    const sit = Escalada.situacaoDaPorta(runEncosta({ partida: 6, build: noIII }), { tipo: 'calice' });
    ok(sit.sobem && sit.sobem.length === 0, 'Mesa do Cálice: a tela sabe que nada sobe (para avisar)', sit);
    ok(Escalada.situacaoDaPorta(runEncosta({ partida: 6, build: { ...noIII, eco: 2 } }), { tipo: 'calice' }).sobem.join() === 'eco', 'Mesa do Cálice: a tela sabe que só uma sobe');
    const cn = venceu(runEncosta({ partida: 6, build: noIII, porta: { tipo: 'calice' } }));
    ok(cn.oferta.tipo === 'calice' && cn.oferta.novas && cn.oferta.opcoes.length > 1 && cn.oferta.opcoes.every(o => !noIII[o.id]), 'Mesa do Cálice com tudo no III: oferece outras melhorias', cn.oferta);
    const cn2 = Escalada.escolherMelhoria(cn, 0);
    const jn = Escalada.juntoDoCalice(cn.oferta, cn.oferta.opcoes[0]);
    ok(jn && Object.keys(cn2.build).length === 5 && cn2.build[jn.id] === jn.nivel && cn2.historico[cn2.historico.length - 1].junto.id === jn.id,
      'Mesa do Cálice com tudo no III: a escolhida e, junto, a de nível mais baixo entre as outras (regra do Cálice)', cn2.build);
    // Mesa de um naipe já todo no III: a oferta vira a de qualquer naipe
    const espadas = {};
    Mods.REGISTRO.filter(x => x.familia === 'melhoria' && x.naipe === '♠').forEach(x => { espadas[x.id] = 3; });
    ok(Escalada.situacaoDaPorta(runEncosta({ partida: 6, build: espadas }), { tipo: 'naipe', naipe: '♠' }).esgotado, 'Mesa de um naipe todo no III: a tela sabe (para avisar)');
    const ne = venceu(runEncosta({ partida: 6, build: espadas, porta: { tipo: 'naipe', naipe: '♠' } }));
    ok(ne.oferta.semDoNaipe === '♠' && ne.oferta.opcoes.length > 0, 'Mesa de um naipe todo no III: oferece melhoria de qualquer naipe', ne.oferta);
    // Fôlego: recupera 1 vida, sem oferta
    const f = venceu(runEncosta({ partida: 6, vidas: 1, porta: { tipo: 'folego' } }));
    ok(f.vidas === 2 && !f.oferta && f.historico[f.historico.length - 1].mesaDoFolego, 'Mesa do Fôlego: recupera 1 vida, sem oferta');
    // Elite: a oferta aberta com +1 raridade em cada opção
    const e = venceu(runEncosta({ partida: 7, porta: { tipo: 'elite', elite: 'agiota' } }));
    const base = venceu(runEncosta({ partida: 7 }));
    ok(e.oferta.tipo === 'elite' && e.oferta.opcoes.every(o => o.bonusElite || o.especial || o.nivel === 3), 'Elite: a melhoria vem com +1 raridade', e.oferta.opcoes);
    ok(e.oferta.opcoes.reduce((t, o) => t + (o.nivel || 0), 0) > base.oferta.opcoes.reduce((t, o) => t + (o.nivel || 0), 0), 'Elite: a oferta é melhor que a comum');
    ok(!e.portas.opcoes.some(o => o.tipo === 'elite'), 'Elite: a partida seguinte não oferece outra elite');
  }

  // ---- A elite na mesa ------------------------------------------------------------------------
  function casosMontagem() {
    const run = runEncosta({ partida: 7, porta: { tipo: 'elite', elite: 'piromante' } });
    const m = Escalada.montarPartida(run);
    const ultimo = m.slots[m.slots.length - 1];
    const j = m.escalada.jogadores[ultimo.id];
    ok(ultimo.name === 'O Piromante' && j.mods.piromante === 1 && j.tracos.length === 2, 'Elite: o último bot vira a elite, com 2 traços', { name: ultimo.name, tracos: j.tracos });
    ok(m.elite && m.elite.eliteId === ultimo.id && m.elite.alvo === 'eu' && m.escalada.elite, 'Elite: a partida sabe quem é a elite e contra quem');
    ok(m.slots.length === Escalada.montarPartida(runEncosta({ partida: 7 })).slots.length, 'Elite: substitui um bot (não soma)');
    const tr = Escalada.montarPartida({ ...Escalada.novaRun({ estilo: 'casa', regras: CASA, semente: SEM(5) }), partida: 12 });
    const enc = Escalada.montarPartida(runEncosta({ partida: 12 }, 5));
    const todosTr = Object.values(tr.escalada.jogadores).flatMap(x => x.tracos || []);
    ok(!todosTr.includes('gelido') && !todosTr.includes('sabotador'), 'Trilha: só os 5 traços básicos');
    let novos = 0;
    for (let k = 1; k <= 40; k++) novos += Object.values(Escalada.montarPartida(runEncosta({ partida: 16 }, k)).escalada.jogadores).flatMap(x => x.tracos || []).filter(t => t === 'gelido' || t === 'sabotador').length;
    ok(novos > 0 && enc, 'Encosta: Gélido e Sabotador entram no sorteio dos traços', novos);
  }

  // Mesa com a elite em 'b1' (alvo: 'eu'); a contagem desconta no fim de cada vez dela
  function mesaComElite(id, extra = {}) {
    const slots = [{ id: 'eu', name: 'Eu', type: 'human' }, { id: 'b1', name: 'Elite', type: 'bot', persona: 'medium' }, { id: 'b2', name: 'B2', type: 'bot', persona: 'medium' }];
    const { state } = Core.deal({ rules: CASA, slots, seed: SEM(77), mode: 'escalada',
      escalada: { jogadores: { b1: { mods: { [id]: 1 }, ...extra } }, elite: { id, eliteId: 'b1', alvo: 'eu' } } });
    state.players.sort((a, b) => slots.findIndex(s => s.id === a.id) - slots.findIndex(s => s.id === b.id));
    state.players.forEach((p, i) => { p.seatNumber = i + 1; p.readySwap = true; });
    state.phase = 'PLAY'; state.openingVal = null; state.openingLabel = null;
    return state;
  }
  // Uma vez da elite: joga uma carta baixa num monte vazio (passa a vez)
  function vezDaElite(S, val = 4) {
    vez(S, 'b1');
    const b1 = P(S, 'b1');
    const c = carta(val);
    b1.hand.push(c);
    S.discard = [];
    return jogar(S, 'b1', [c]);
  }

  // ---- As habilidades das elites ------------------------------------------------------------
  function casosElites() {
    // O Agiota: ⏳3 Juros → você fica Sobrecarregado +1 (somando)
    {
      const S = mesaComElite('agiota');
      ok(S.intencoes && S.intencoes.b1 && S.intencoes.b1.faltam === 3 && S.intencoes.b1.id === 'agiota', 'Intenção: começa a contagem da elite (⏳3)', S.intencoes);
      vezDaElite(S); vezDaElite(S);
      ok(S.intencoes.b1.faltam === 1 && !Mods.temEstado(P(S, 'eu'), 'sobrecarregado'), 'Intenção: desconta 1 no fim de cada vez dela');
      const r = vezDaElite(S);
      ok(Mods.temEstado(P(S, 'eu'), 'sobrecarregado') && efeito(r, 'agiota') && S.intencoes.b1.faltam === 3, 'O Agiota: no zero, você fica Sobrecarregado e a contagem recomeça');
      vezDaElite(S); vezDaElite(S); vezDaElite(S);
      ok(P(S, 'eu').estados.sobrecarregado && P(S, 'eu').estados.sobrecarregado.mais === 2, 'O Agiota: os Juros somam (+2 na 2ª vez)', P(S, 'eu').estados);
    }
    // A Sentinela: começa com 2 escudos; ⏳4 ganha mais 1 (até 3)
    {
      const S = mesaComElite('sentinela');
      ok(P(S, 'b1').escudos === 2, 'A Sentinela: começa com 2 escudos', P(S, 'b1').escudos);
      for (let i = 0; i < 4; i++) vezDaElite(S);
      ok(P(S, 'b1').escudos === 3, 'A Sentinela: ⏳4 ganha mais 1');
      for (let i = 0; i < 4; i++) vezDaElite(S);
      ok(P(S, 'b1').escudos === 3, 'A Sentinela: no máximo 3 escudos');
    }
    // O Piromante: os 8 e 9 dele queimam; ⏳3 Labareda: o próximo fica Marcado
    {
      const S = mesaComElite('piromante');
      vez(S, 'b1');
      const b1 = P(S, 'b1');
      const oito = carta(8); b1.hand.push(oito); S.discard = cartas(4);
      const r = jogar(S, 'b1', [oito]);
      ok(r.ok && S.discard.length === 0 && efeito(r, 'piromante') && S.players[S.turnIdx].id === 'b1', 'O Piromante: o 8 dele queima e ele joga de novo');
      const S2 = mesaComElite('piromante');
      vezDaElite(S2); vezDaElite(S2); vezDaElite(S2);
      ok(Mods.temEstado(P(S2, 'b2'), 'marcado'), 'O Piromante: Labareda marca o próximo jogador dele');
      const S3 = mesaComElite('piromante');
      vez(S3, 'eu');
      const nove = carta(9); P(S3, 'eu').hand.push(nove); S3.discard = cartas(4);
      jogar(S3, 'eu', [nove]);
      ok(S3.discard.length > 0, 'O Piromante: o seu 9 não queima (só o dele)');
    }
    // O Ilusionista: ⏳5 troca a mão dele com a sua
    {
      const S = mesaComElite('ilusionista');
      for (let i = 0; i < 4; i++) vezDaElite(S);
      const minha = P(S, 'eu').hand.map(c => c.id).join();
      const dele = P(S, 'b1').hand.map(c => c.id).join();
      const r = vezDaElite(S);
      const deleDepois = P(S, 'b1').hand.filter(c => c.val !== 4).map(c => c.id).join();
      ok(efeito(r, 'ilusionista') && P(S, 'b1').hand.map(c => c.id).join() === minha, 'O Ilusionista: ⏳5 troca a mão dele com a sua', { minha, deleDepois });
      ok(P(S, 'eu').hand.length > 0 && dele !== minha, 'O Ilusionista: você fica com a mão dele');
      // com uma das mãos vazia, não troca (ninguém fica sem carta nenhuma)
      const S2 = mesaComElite('ilusionista');
      for (let i = 0; i < 4; i++) vezDaElite(S2);
      P(S2, 'eu').hand = [];
      const r2 = vezDaElite(S2);
      ok(!efeito(r2, 'ilusionista') && P(S2, 'eu').hand.length === 0, 'O Ilusionista: com a sua mão vazia, não troca');
    }
    // A vez perdida também conta (como nos estados)
    {
      const S = mesaComElite('agiota');
      S.pularVez = 'b1';
      vez(S, 'eu');
      const c = carta(5); P(S, 'eu').hand.push(c); S.discard = [];
      jogar(S, 'eu', [c]);
      ok(S.intencoes.b1.faltam === 2, 'Intenção: a vez que a elite perde também conta', S.intencoes.b1);
    }
    // A cópia para simulação leva a contagem
    {
      const S = mesaComElite('agiota');
      const sim = Core.cloneForSim(S);
      ok(sim.intencoes && sim.intencoes.b1.faltam === 3 && sim.intencoes !== S.intencoes && sim.elite.alvo === 'eu', 'Simulação: a cópia leva a intenção e a elite');
    }
  }

  // ---- Selos da oferta (o que a opção faz pela build) ----------------------------------------
  function casosSelos() {
    const tipos = (sel) => sel.map(s => s.tipo + (s.id ? ':' + s.id : s.naipe ? ':' + s.naipe : ''));
    const s1 = Escalada.selosDaOferta(runEncosta({ build: {} }), { id: 'nove_ardente', nivel: 1 });
    ok(tipos(s1).join() === 'novo,andar2:♠,rumo:atalho', 'Selos: a 1ª de um naipe é Nova, abre o andar 2 e vai rumo ao Atalho', s1);
    const s2 = Escalada.selosDaOferta(runEncosta({ build: { nove_ardente: 1 } }), { id: 'nove_ardente', nivel: 2 });
    ok(s2[0].tipo === 'sobe' && s2[0].de === 1 && s2[0].para === 2 && s2.length === 1, 'Selos: a que você tem Sobe (I → II)', s2);
    const s3 = Escalada.selosDaOferta(runEncosta({ build: { nove_ardente: 1 } }), { id: 'trinca_fatal', nivel: 1 });
    ok(s3.some(s => s.tipo === 'afinidade' && s.naipe === '♠' && s.qtd === 2 && s.nivel === 1), 'Selos: a 2ª do naipe abre a Afinidade ♠', s3);
    const s4 = Escalada.selosDaOferta(runEncosta({ build: { nove_ardente: 1 } }), { id: 'mao_enxuta', nivel: 1 });
    ok(tipos(s4).includes('abre:atalho'), 'Selos: Mão Enxuta com Nove Ardente abre o Atalho', s4);
    const s5 = Escalada.selosDaOferta(runEncosta({ build: { coracao_quente: 1 } }), { id: 'mao_enxuta', nivel: 1 });
    ok(s5.some(s => s.tipo === 'rumo' && s.id === 'atalho' && s.faltam === 1), 'Selos: Mão Enxuta sem ♠ do andar 1 fica rumo ao Atalho (falta 1)', s5);
    const s6 = Escalada.selosDaOferta(runEncosta({ build: { bolso_fundo: 1, avalanche: 1 } }), { id: 'bolso_fundo', nivel: 2 });
    ok(tipos(s6).includes('abre:fortuna'), 'Selos: subir Bolso Fundo para II abre a Fortuna', s6);
    const trilha = { ...Escalada.novaRun({ estilo: 'casa', regras: CASA, semente: SEM(9) }), build: { nove_ardente: 1 } };
    const s7 = Escalada.selosDaOferta(trilha, { id: 'trinca_fatal', nivel: 1 });
    ok(tipos(s7).join() === 'novo', 'Selos: a Trilha não tem afinidade, andar 2 nem especiais', s7);
    ok(Escalada.selosDaOferta(trilha, null).length === 0, 'Selos: sem opção, nada');
  }

  function run() {
    falhas = []; passou = 0;
    [casosSorteio, casosFluxo, casosMontagem, casosElites, casosSelos].forEach(f => {
      try { f(); } catch (e) { falhas.push(`${f.name} quebrou: ${e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e}`); }
    });
    return { ok: falhas.length === 0, passou, falhas };
  }
  return { run };
})();
