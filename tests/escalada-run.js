// Testes da run do modo Escalada (etapa A4): js/nucleo/escalada/run.js.
// Spec: docs/modo-escalada-mvp.md, seções 0, 1, 2, 4.2, 4.3 e 8.1.
// Numa aba do jogo (http://localhost:8765/, não a que você usa para jogar):
//
//   const s = document.createElement('script'); s.src = 'tests/escalada-run.js'; document.head.appendChild(s);
//   EscaladaRun.run()                    -> { ok, passou, falhas, sorteio }   (regras da run e 10.000 ofertas)
//   EscaladaRun.simular({ runs: 20 })    -> runs inteiras jogadas só por bots ("você" é o bot construtor)
//   EscaladaRun.balanco({ n: 200 })      -> efeito de cada melhoria e nível na taxa de não ser o último
//
// Usa só Escalada, Core, AIEngine e Mods (publicados em window por js/ponte.js).
window.EscaladaRun = (() => {
  if (typeof Escalada === 'undefined') throw new Error('js/nucleo/escalada/run.js não carregado');

  const CASA = {
    decks: 1, jokers: 1, p2: true, draw2: 1, p7: true, p10: true, after10: 'next', pjoker: true,
    multijoker: 'once', p48: true, mode48: 'sequence', burn48: false, count48: 8, bigPile: null
  };
  const SEED = '00112233445566778899aabbccddeeff';
  let x = 777;
  const rnd = () => { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; return x / 4294967296; };
  const hex = () => Array.from({ length: 32 }, () => '0123456789abcdef'[Math.floor(rnd() * 16)]).join('');
  const nova = (extra = {}) => Escalada.novaRun({ modo: 'trilha', estilo: 'casa', regras: CASA, semente: SEED, ...extra });

  let falhas = [];
  let passou = 0;
  function ok(cond, nome, detalhe) {
    if (cond) passou++;
    else falhas.push(detalhe === undefined ? nome : `${nome} (${JSON.stringify(detalhe)})`);
  }

  function casos() {
    // Run nova
    {
      const r = nova();
      ok(r.vidas === 3 && r.vidasMax === 3 && r.partida === 1 && r.pontos === 0 && !r.fim, 'run nova: 3 vidas, partida 1');
      ok(Escalada.validarRun(r) && !Escalada.validarRun({ ...r, versao: 99 }) && !Escalada.validarRun(null), 'validarRun');
      ok(Escalada.novaRun({ regras: CASA }).semente.length === 32, 'sem semente, sorteia uma');
    }

    // Curva (spec 2)
    {
      const r = nova();
      const p = (n) => Escalada.curva(r, n).map(b => b.persona + (b.boss ? ':' + b.boss : '') + (b.nTracos ? '+' + b.nTracos : '')).join(',');
      ok(p(1) === 'easy,easy' && p(3) === 'easy,medium', 'curva 1–4', [p(1), p(3)]);
      ok(p(5) === 'medium:coveiro,easy' && p(10) === 'medium:rainha,medium', 'curva: bosses 5 e 10', [p(5), p(10)]);
      ok(p(8) === 'medium+1,medium+1' && p(11) === 'medium+3,medium+3,hard+3' && p(16) === 'hard+4,hard+4,hard+4', 'curva: traços a partir da 8 (1, 3 na 11, 4 na 16) e 3 bots a partir da 11', [p(8), p(11), p(16)]);
      ok(p(15) === 'hard:barao+2,medium,medium' && p(20) === 'hard:espelho+3,hard,hard', 'curva: bosses 15 e 20 (com 2 e 3 traços)', [p(15), p(20)]);
      ok(p(21) === 'hard+5,hard+5,hard+5' && p(26) === 'hard+5,hard+5,hard+5' && p(41) === 'hard+5,hard+5,hard+5', 'curva: 5 traços (todos) da 21 em diante', [p(21), p(26), p(41)]);
      let nunca1x1 = true;
      for (let n = 1; n <= 80; n++) if (Escalada.curva(r, n).length < 2) nunca1x1 = false;
      ok(nunca1x1, 'curva: nunca duelo 1 contra 1 (sempre 2 bots ou mais)');
      let repete = false;
      for (let n = 25; n <= 200; n += 5) if (Escalada.bossDaPartida(r, n) === Escalada.bossDaPartida(r, n - 5)) repete = true;
      ok(!repete, 'curva: da 25 em diante o boss nunca repete o anterior');
      ok(Escalada.curva(r, 30)[0].nTracos === 5, 'curva: boss da 30 tem 5 traços');
      // Nível dos traços: 5 partidas adiantado (I até a 10, II da 11 à 20, III da 21)
      const nivelTraco = (N) => { const m = Escalada.montarPartida({ ...nova(), partida: N }); const j = m.escalada.jogadores.b1;
        return j.tracos.map(t => j.mods[Mods.porId(t).melhoria]); };
      ok(nivelTraco(9).every(n => n === 1) && nivelTraco(11).every(n => n === 2) && nivelTraco(21).every(n => n === 3),
        'curva: traços no nível I até a 10, II da 11, III da 21', [nivelTraco(9), nivelTraco(11), nivelTraco(21)]);
      const sem7 = nova({ regras: { ...CASA, p7: false } });
      const seq = [5, 10, 15, 20].map(n => Escalada.bossDaPartida(sem7, n));
      ok(!seq.includes('rainha') && new Set(seq).size === 3, 'curva: sem o 7, a Rainha sai e nenhum boss repete entre os 3 que sobram', seq);
    }

    // Montar a partida
    {
      const r = nova();
      const m1 = Escalada.montarPartida(r);
      ok(m1.slots.length === 3 && m1.slots[0].id === 'eu' && m1.slots[0].type === 'human' && m1.boss === null, 'partida 1: você + 2 bots, sem boss');
      ok(new Set(m1.slots.map(s => s.name)).size === m1.slots.length, 'nomes diferentes na mesa', m1.slots.map(s => s.name));
      ok(Escalada.montarPartida(r).seed === m1.seed && Escalada.montarPartida({ ...r, tentativa: 2 }).seed !== m1.seed, 'semente da mesa: mesma partida = mesma mesa; outra tentativa = outra mesa');
      const r5 = { ...nova(), partida: 5, build: { nove_ardente: 1 }, reliquias: ['catalisador'] };
      const m5 = Escalada.montarPartida(r5);
      ok(m5.boss && m5.boss.id === 'coveiro' && m5.boss.bossId === 'b1' && m5.slots[1].name === 'O Coveiro', 'partida 5: O Coveiro na mesa', m5.boss);
      ok(m5.escalada.jogadores.eu.mods.nove_ardente === 2 && m5.escalada.jogadores.eu.mods.catalisador === 1, 'partida: seus mods são os níveis efetivos');
      const r9 = { ...nova(), partida: 9 };
      const m9 = Escalada.montarPartida(r9);
      ok(['b1', 'b2'].every(id => m9.escalada.jogadores[id].tracos.length === 1), 'partida 9: cada bot com 1 traço');
      const { state } = Core.deal(m5);
      ok(state.boss && state.boss.id === 'coveiro' && state.players.length === 3, 'a partida montada distribui no motor');
    }

    // Resultado
    {
      let r = nova();
      r = Escalada.resultado(r, { escapeOrder: ['b1', 'b2'], loserId: 'eu' });
      ok(r.vidas === 2 && r.partida === 2 && !r.oferta && r.pontos === 0, 'último na partida comum: −1 vida, sem recompensa, segue');
      r = Escalada.resultado(r, { escapeOrder: ['eu', 'b1'], loserId: 'b2' });
      ok(r.pontos === 2 && r.oferta && r.oferta.opcoes.length === 3 && r.partida === 3, 'escapou em 1º: +2 pontos e oferta');
      r = Escalada.escolherMelhoria(r, 0);
      ok(!r.oferta && Object.keys(r.build).length === 1, 'escolher a melhoria entra na build');
      r = Escalada.resultado(r, { escapeOrder: ['b1', 'eu'], loserId: 'b2' });
      ok(r.pontos === 3, 'escapou depois do 1º: +1 ponto');
      r = Escalada.escolherMelhoria(r, null);
      ok(!r.oferta && r.historico.some(h => h.escolha === 'pulou'), 'Pular');

      let b = { ...nova(), partida: 5, vidas: 2 };
      const lost = Escalada.resultado(b, { escapeOrder: ['b1', 'eu'], loserId: 'b2' });
      ok(lost.vidas === 1 && lost.partida === 5 && lost.tentativa === 2 && !lost.ofertaReliquias, 'boss escapou antes: −1 vida e o mesmo boss de novo');
      const won = Escalada.resultado(b, { escapeOrder: ['eu', 'b2'], loserId: 'b1' });
      ok(won.vidas === 3 && won.pontos === 3 && won.bossesVencidos === 1 && won.ofertaReliquias && won.partida === 5, 'escapou antes do boss: +3, recupera 1 vida e oferta de relíquias');
      const depois = Escalada.escolherReliquia(won, 0);
      ok(depois.partida === 6 && depois.reliquias.length === 1 && !depois.ofertaReliquias, 'escolher a relíquia segue para a partida 6');
      const fim = Escalada.resultado({ ...nova(), vidas: 1 }, { escapeOrder: ['b1', 'b2'], loserId: 'eu' });
      ok(fim.fim && fim.vidas === 0, 'sem vidas, a run acaba');
      const ce = Escalada.escolherReliquia({ ...won, ofertaReliquias: { partida: 5, opcoes: [{ id: 'coracao_extra' }] } }, 0);
      ok(ce.vidasMax === 4 && ce.vidas === 4, 'Coração Extra: +1 vida máxima e recupera 1');
    }

    // Ofertas (spec 4.2)
    {
      const cont = { 1: 0, 2: 0, 3: 0 };
      const naipes = {};
      let total = 0;
      let repetidas = 0;
      for (let i = 0; i < 10000; i++) {
        const r = nova({ semente: hex() });
        const o = Escalada.sortearOferta(r);
        if (new Set(o.opcoes.map(x => x.id)).size !== o.opcoes.length) repetidas++;
        o.opcoes.forEach(x => { cont[x.nivel]++; naipes[x.naipe] = (naipes[x.naipe] || 0) + 1; total++; });
      }
      const pct = (n) => Math.round(n / total * 1000) / 10;
      const dist = [pct(cont[1]), pct(cont[2]), pct(cont[3])];
      ok(Math.abs(dist[0] - 65) < 1.5 && Math.abs(dist[1] - 28) < 1.5 && Math.abs(dist[2] - 7) < 1, 'sorteio: raridades do ciclo 1 ≈ 65/28/7', dist);
      ok(repetidas === 0 && total === 30000, 'sorteio: 3 opções diferentes em toda oferta', { repetidas, total });
      ok(Object.values(naipes).every(n => Math.abs(n / total - 0.25) < 0.02), 'sorteio: naipes equilibrados', naipes);
      sorteio = { ofertas: 10000, raridades: dist, naipes };

      const c4 = { 1: 0, 2: 0, 3: 0 };
      for (let i = 0; i < 3000; i++) Escalada.sortearOferta({ ...nova({ semente: hex() }), partida: 17 }).opcoes.forEach(x => c4[x.nivel]++);
      ok(c4[3] / 9000 > 0.13, 'sorteio: no ciclo 4 o Raro passa de 13%', c4);

      let evoluiuCerto = true;
      let apareceuIII = false;
      for (let i = 0; i < 2000; i++) {
        const r = { ...nova({ semente: hex() }), build: { nove_ardente: 2, gelo_fino: 3 } };
        Escalada.sortearOferta(r).opcoes.forEach(o => {
          if (o.id === 'nove_ardente' && (o.nivel !== 3 || o.evoluir !== 2)) evoluiuCerto = false;
          if (o.id === 'gelo_fino') apareceuIII = true;
        });
      }
      ok(evoluiuCerto && !apareceuIII, 'sorteio: o que você tem só aparece como Evoluir; no III não aparece mais');
      let sete = false;
      for (let i = 0; i < 2000; i++) {
        Escalada.sortearOferta(nova({ semente: hex(), regras: { ...CASA, p7: false } })).opcoes.forEach(o => { if (o.id === 'sete_afiado') sete = true; });
      }
      ok(!sete, 'sorteio: sem o 7, Sete Afiado não aparece');
      let bonus = 0;
      for (let i = 0; i < 500; i++) if (Escalada.sortearOferta(nova({ semente: hex() }), { primeiro: true }).opcoes.some(o => o.bonusPrimeiro)) bonus++;
      ok(bonus === 500, 'sorteio: escapar em 1º sempre sobe uma opção', bonus);
      const r = nova();
      ok(JSON.stringify(Escalada.sortearOferta(r)) === JSON.stringify(Escalada.sortearOferta(r)), 'sorteio: mesma run, mesma oferta');
      const cheia = { ...nova(), build: Object.fromEntries(Escalada.elegiveis(nova()).map(x => [x.id, 3])) };
      ok(Escalada.sortearOferta(cheia).opcoes.length === 0, 'sorteio: tudo no III, oferta vazia (só Pular)');
    }

    // Relíquias (spec 8.1)
    {
      let compos = true;
      let mitico20 = true;
      let semPacto = true;
      let miticos = 0;
      let n = 0;
      for (let i = 0; i < 1000; i++) {
        const r = nova({ semente: hex() });
        const o = Escalada.sortearReliquias(r, 5);
        const doBoss = o.opcoes.filter(x => x.boss === 'coveiro').length;
        const gerais = o.opcoes.filter(x => !x.boss).length;
        if (o.opcoes.length !== 3 || doBoss !== 1 || gerais !== 2) compos = false;
        o.opcoes.forEach(x => { n++; if (x.raridade === 'mitico') miticos++; if (Mods.porId(x.id).familia !== 'reliquia') semPacto = false; });
        if (!Escalada.sortearReliquias(r, 20).opcoes.some(x => x.raridade === 'mitico')) mitico20 = false;
      }
      ok(compos, 'relíquias: 1 do boss e 2 gerais');
      ok(semPacto, 'relíquias: no Modo I, nenhum Pacto');
      ok(Math.abs(miticos / n - 0.25) < 0.05, 'relíquias: Mítico ≈ 25%', miticos / n);
      ok(mitico20, 'relíquias: o boss 20 garante um Mítico');
      const tem = { ...nova(), reliquias: ['catalisador', 'escudo_de_monte'] };
      let repetiu = false;
      for (let i = 0; i < 300; i++) Escalada.sortearReliquias({ ...tem, semente: hex() }, 5).opcoes.forEach(o => { if (tem.reliquias.includes(o.id)) repetiu = true; });
      ok(!repetiu, 'relíquias: nunca uma que você já tem');
      let coringa = false;
      for (let i = 0; i < 300; i++) Escalada.sortearReliquias(nova({ semente: hex(), regras: { ...CASA, jokers: 0, pjoker: false } }), 5).opcoes.forEach(o => { if (o.id === 'coringa_particular') coringa = true; });
      ok(!coringa, 'relíquias: sem Coringa nas regras, sem Coringa Particular');
    }

    // Contra a bola de neve (A5): a mesa copia a sua build, e a pressão da build
    // deixa o boss mais forte e as ofertas mais raras
    {
      const build = { nove_ardente: 2, gelo_fino: 3, dois_na_manga: 1, bolso_fundo: 2, olho_magico: 1, rede_de_seguranca: 1 };
      const r = { ...nova(), build, reliquias: ['catalisador'] };
      ok(Escalada.poder(r) === 12, 'poder: soma dos níveis + 2 por relíquia', Escalada.poder(r));
      ok(Escalada.pressao(r, 10) === 0 && Escalada.pressao(r, 11) === 2, 'pressão: só depois do boss 10, o que passar de 10 de poder');
      const copias = (N) => { r.partida = N; const m = Escalada.montarPartida(r); return m.slots.filter(s => s.type === 'bot').map(s => m.escalada.jogadores[s.id].copiadas); };
      ok(copias(9).every(c => c.length === 0), 'cópia: até a partida 10, os bots não copiam');
      const c11 = copias(11);
      ok(c11.length === 3 && c11.every(c => c.length === 4 && c.every(id => build[id])), 'cópia: da 11, cada bot copia 2/3 das suas melhorias (4 de 6)', c11);
      r.partida = 11;
      const m11 = Escalada.montarPartida(r);
      ok(m11.slots.filter(s => s.type === 'bot').every(s => m11.escalada.jogadores[s.id].copiadas.every(id => m11.escalada.jogadores[s.id].mods[id] >= build[id])), 'cópia: no seu nível');
      ok(copias(15).every(c => c.length === 4), 'cópia: na partida de boss, o boss e os capangas também copiam', copias(15));
      const forte = { ...nova(), build, reliquias: ['catalisador', 'escudo_de_monte', 'reflexo', 'coroa_gelada', 'heranca', 'lapide', 'pa_do_coveiro'] };
      ok(Escalada.pressao(forte, 15) === 14 && Escalada.curva(forte, 15)[0].nTracos === 2 + 3 && Escalada.curva(forte, 15)[0].nivelExtra === 1,
        'boss: +1 traço a cada 4 de pressão e traços 1 nível acima com 10', Escalada.curva(forte, 15)[0]);
      ok(Escalada.curva({ ...nova(), build }, 15)[0].nTracos === 2, 'boss: sem pressão, só os traços da curva');
      // Raridade: com 30 de pressão, Comum cai de ~60% para ~30% das ofertas (build vazia: toda melhoria chega no nível sorteado)
      const comum = (rels) => { let c = 0, t = 0; for (let i = 0; i < 1500; i++) Escalada.sortearOferta({ ...nova({ semente: hex() }), partida: 11, reliquias: rels }).opcoes.forEach(o => { t++; if (o.nivel === 1) c++; }); return c / t; };
      const semP = comum([]), comP = comum(Array.from({ length: 20 }, (_, i) => 'r' + i));
      ok(semP > 0.53 && semP < 0.67 && comP > 0.23 && comP < 0.37, 'pressão: ofertas mais raras (Comum ~60% → ~30%)', [semP, comP]);
      // Peso: Dois na Manga (0,3) aparece cerca de 30% do que as outras de Ouros
      let dois = 0, bolso = 0;
      for (let i = 0; i < 3000; i++) Escalada.sortearOferta(nova({ semente: hex() })).opcoes.forEach(o => { if (o.id === 'dois_na_manga') dois++; if (o.id === 'bolso_fundo') bolso++; });
      ok(dois / bolso > 0.2 && dois / bolso < 0.42, 'peso: Dois na Manga aparece ~30% do que o Bolso Fundo', dois / bolso);
    }

    // Vitória limpa e baralhos (teste jogado, 2026-12-01)
    {
      const l = Escalada.resultado(nova(), { escapeOrder: ['eu', 'b1'], loserId: 'b2', limpa: true });
      ok(l.pontos === 4 && l.historico[0].limpa, 'vitória limpa: +2 pontos (além do +1 e do 1º lugar)', l.pontos);
      ok(l.oferta.opcoes.every(o => o.nivel >= 2 && (o.bonusLimpa || o.nivel === 3)), 'vitória limpa: as 3 opções sobem um nível', l.oferta.opcoes);
      const nl = Escalada.resultado(nova(), { escapeOrder: ['b1', 'eu'], loserId: 'b2', limpa: true });
      ok(nl.pontos === 1 && !nl.historico[0].limpa, 'vitória limpa: só vale escapando em 1º');
      const b = { ...nova(), partida: 5 };
      const lb = Escalada.resultado(b, { escapeOrder: ['eu', 'b2'], loserId: 'b1', limpa: true });
      ok(lb.pontos === 5 && lb.ofertaReliquias.opcoes.some(o => o.raridade === 'mitico'), 'vitória limpa no boss: +2 pontos e um Mítico garantido', lb.ofertaReliquias.opcoes);
      const r4 = Escalada.regrasDaPartida(nova(), 4), r5 = Escalada.regrasDaPartida(nova(), 5);
      ok(r4.decks === 1 && r4.jokers === 1 && r5.decks === 2 && r5.jokers === 2, 'baralhos: comum com 1, boss com 2 (coringas acompanham)', [r4.decks, r4.jokers, r5.decks, r5.jokers]);
      const dois = nova({ regras: { ...CASA, decks: 2, jokers: 4 } });
      const d3 = Escalada.regrasDaPartida(dois, 3), d10 = Escalada.regrasDaPartida(dois, 10);
      ok(d3.decks === 1 && d3.jokers === 2 && d10.decks === 2 && d10.jokers === 4, 'baralhos: estilo de 2 baralhos joga a comum com 1', [d3, d10].map(x => [x.decks, x.jokers]));
      ok(Escalada.montarPartida({ ...nova(), partida: 10 }).rules.decks === 2, 'baralhos: a partida de boss já vem montada com 2');
    }

    // Recorde e modos liberados
    {
      let meta = Escalada.metaVazia();
      meta = Escalada.registrarFim(meta, { ...nova(), pontos: 12, bossMaisAlto: 2 });
      meta = Escalada.registrarFim(meta, { ...nova(), pontos: 5, bossMaisAlto: 1 });
      ok(meta.recordes['trilha|casa'].pontos === 12, 'recorde: guarda o melhor por modo e estilo');
      ok(meta.liberados.encosta && !meta.liberados.cume, 'vencer o boss 10 no Modo I libera o Modo II');
      ok(Escalada.modosLiberados(Escalada.metaVazia(), 'prod').join() === 'trilha', 'na oficial, só a Trilha no começo');
      ok(Escalada.modosLiberados(Escalada.metaVazia(), 'beta').length === 3 && Escalada.modosLiberados(Escalada.metaVazia(), 'local').length === 3, 'no beta e no local, os 3 liberados');
    }
  }

  let sorteio = null;
  function run() {
    falhas = [];
    passou = 0;
    try { casos(); } catch (e) { falhas.push('erro: ' + (e && e.stack || e)); }
    return { ok: falhas.length === 0, passou, falhas, sorteio };
  }

  /* ---- Runs inteiras só de bots ----------------------------------------------------
     "Você" é um bot Difícil que sempre fica com a 1ª opção (o "bot construtor" mais
     simples). Joga cada partida no motor até o fim e aplica o resultado. Confere que
     nenhuma jogada é recusada, que toda partida termina e que a run termina. */
  function jogarPartida(m, maxAcoes) {
    const S = Core.deal(m).state;
    S.players.forEach((p, i) => AIEngine.performInitialSwap(S, i));
    Core.startIfReady(S);
    let g = 0;
    while (S.phase === 'SPEED_TIE' && g++ < 10) Core.speedWin(S, S.tieContext.candidates[0]);
    let acoes = 0;
    while (S.phase === 'PLAY' && acoes < maxAcoes) {
      const a = AIEngine.decideTurnAction(S, S.turnIdx);
      if (!a || !Core.apply(S, S.players[S.turnIdx].id, a).ok) return { erro: true, acoes };
      acoes++;
    }
    return { S, acoes, fim: S.phase === 'GAMEOVER' };
  }
  function simular({ runs = 20, maxPartidas = 40, maxAcoes = 4000, semente = 4242 } = {}) {
    x = semente;
    const res = { runs: 0, partidas: 0, recusas: 0, semFim: 0, alcancada: [], bosses: [], porBoss: {} };
    for (let k = 0; k < runs; k++) {
      let r = nova({ semente: hex() });
      while (!r.fim && r.partida <= maxPartidas) {
        const m = Escalada.montarPartida(r, { euComoBot: true });
        const p = jogarPartida(m, maxAcoes);
        res.partidas++;
        if (p.erro) { res.recusas++; break; }
        if (!p.fim) { res.semFim++; break; }
        const N = r.partida;
        r = Escalada.resultado(r, { escapeOrder: p.S.escapeOrder, loserId: p.S.loserId });
        if (m.boss) {
          const b = res.porBoss[m.boss.id] || (res.porBoss[m.boss.id] = { tentativas: 0, vitorias: 0 });
          b.tentativas++;
          if (r.historico[r.historico.length - 1].venceu) b.vitorias++;
        }
        if (r.oferta) r = Escalada.escolherMelhoria(r, r.oferta.opcoes.length ? 0 : null);
        if (r.ofertaReliquias) r = Escalada.escolherReliquia(r, r.ofertaReliquias.opcoes.length ? 0 : null);
        if (r.partida === N && !Escalada.ehBoss(N)) break; // não pode acontecer
      }
      res.runs++;
      res.alcancada.push(r.partida);
      res.bosses.push(r.bossesVencidos);
    }
    const ord = res.alcancada.slice().sort((a, b) => a - b);
    res.medianaPartida = ord[Math.floor(ord.length / 2)];
    res.ok = res.recusas === 0 && res.semFim === 0;
    return res;
  }

  /* ---- Balanceamento (spec, seção 12) ----------------------------------------------
     Taxa de "não ser o último" de "você" (bot do nível `persona`) na partida `partida`
     da curva, sem nada e com cada melhoria do andar 1 em cada nível (ou cada relíquia,
     com `familia: 'reliquia'`). As mesmas `n` sementes valem para todas as condições,
     então a diferença para a linha "base" mede o efeito do item, não a sorte. */
  function balanco({ partida = 7, persona = 'medium', n = 200, familia = 'melhoria', ids = null } = {}) {
    const conds = [{ id: 'base', build: {}, rel: [] }];
    Mods.REGISTRO.filter(x => x.familia === familia && (familia !== 'melhoria' || x.andar === 1)
      && Mods.compativel(x, CASA) && (!ids || ids.includes(x.id))).forEach(x => {
      if (familia === 'melhoria') [1, 2, 3].forEach(L => conds.push({ id: x.id + ':' + L, build: { [x.id]: L }, rel: [] }));
      else conds.push({ id: x.id, build: {}, rel: [x.id] });
    });
    const sementes = [];
    x = 9001;
    for (let k = 0; k < n; k++) sementes.push(hex());
    const linhas = conds.map(c => {
      let n2 = 0, venceu = 0, primeiro = 0;
      sementes.forEach(sem => {
        const r = nova({ semente: sem });
        r.partida = partida; r.build = c.build; r.reliquias = c.rel;
        const p = jogarPartida(Escalada.montarPartida(r, { euComoBot: true, personaEu: persona }), 4000);
        if (p.erro || !p.fim) return;
        n2++;
        if (p.S.loserId !== 'eu') venceu++;
        if (p.S.escapeOrder[0] === 'eu') primeiro++;
      });
      return { id: c.id, n: n2, venceu: +(100 * venceu / n2).toFixed(1), primeiro: +(100 * primeiro / n2).toFixed(1) };
    });
    const base = linhas[0];
    linhas.forEach(l => { l.delta = +(l.venceu - base.venceu).toFixed(1); });
    return linhas;
  }

  return { run, simular, balanco };
})();
