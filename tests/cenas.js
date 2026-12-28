'use strict';
/* tests/cenas.js · CENAS: situações prontas da mesa para reproduzir e conferir um relato
   Cada cena monta, num passo, uma situação específica (mesa, mão, fase, Escalada, telas) e
   diz o que conferir nela. Onde mexer: as cenas no fim deste arquivo (cena(...)); as
   conferências em CONFERE.
   Roda em dois lugares, com o mesmo código (é um script clássico: usa as globais do jogo,
   como G, renderGame e startNewMatch, de js/jogo/):
     - na página: http://localhost:8765/?cena=fileira-selecionada (beta também; nunca na
       oficial). A ponte (js/ponte.js) carrega este arquivo depois do jogo; som desligado,
       sem service worker. O resultado aparece num selo no canto e em window.CENA.
       O painel tests/cenas.html roda todas, em vários tamanhos de tela.
     - na bancada (Node, tests/node/bancada.mjs): b.cena('nome'). Sem layout de verdade, as
       conferências de toque e medida são puladas; as de lógica rodam.
   Guia: guias/reproduzir-relato.md. */
self.Cenas = (() => {
  const CASA = { decks: 1, jokers: 1, p2: true, draw2: 1, p7: true, p10: true, after10: 'next', pjoker: true,
    multijoker: 'once', p48: true, mode48: 'sequence', burn48: false, count48: 8, bigPile: null };
  const SEMENTE = 'c0ffee00c0ffee00c0ffee00c0ffee00';
  const REG = new Map();
  // Há layout de verdade (navegador)? Na bancada o DOM é falso e tudo mede 0
  const temLayout = () => !!(document.body && document.body.getBoundingClientRect && document.documentElement.clientWidth > 0 &&
    typeof document.elementFromPoint === 'function' && document.body.getBoundingClientRect().width > 0);

  // Consulta ao DOM. Na bancada, document.__consulta é a de verdade (o querySelector falso do
  // jogo nunca devolve null); no navegador, a de sempre
  const $$ = (sel) => (document.__consulta ? document.__consulta(sel) : [...document.querySelectorAll(sel)]);
  const $ = (sel) => $$(sel)[0] || null;

  /* ---- Ajudantes para montar ------------------------------------------------------- */
  const eu = () => G && G.players.find(p => p.id === myPlayerId);
  let n = 0;
  const carta = (val, label = String(val), suit = '♠') => ({ label, val, suit, isRed: suit === '♥' || suit === '♦', isJoker: false, id: 'cena' + (++n) });
  // Volta ao estado limpo entre cenas (na página, uma cena por carregamento; na sequência, várias)
  function limpar() {
    const dock = document.getElementById('hand-dock');
    if (dock && dock.style) dock.style.removeProperty('display');
    const esc = document.getElementById('esc-escolha');
    if (esc && esc.remove) esc.remove();
    const arv = document.getElementById('esc-arvores'); // a folha das árvores
    if (arv && arv.remove) arv.remove();
    closeBoardOverlay();
    if (typeof G !== 'undefined' && G) { G.phase = 'ABANDONED'; }
  }
  // Partida local contra bots, com sorteio fixo, sem som
  function mesaLocal() {
    limpar();
    if (!garantirModoLocal()) throw new Error('não deu para abrir a mesa local');
    while (lobbySlots.length < 3) lobbySlots.push({ id: 'bot_x' + lobbySlots.length, name: 'Bot', type: 'bot', persona: 'easy' });
    startNewMatch(false, 'normal', { seed: SEMENTE, rules: { ...CASA } });
    return G;
  }
  // Partida da Escalada (Trilha), entrando pelo mesmo caminho do botão Jogar da tela da run
  function mesaEscalada({ partida = 1, build = {}, reliquias = [], ...resto } = {}) {
    limpar();
    gravarRun({ partida, build, reliquias, ...resto });
    EscaladaTela.render('run');
    EscaladaTela.jogar();
    if (!G || G.mode !== 'escalada') throw new Error('a partida da Escalada não começou');
    return G;
  }
  // modo: o perfil que a run usa (a Encosta ainda não abre sozinha: aqui é só a prévia);
  // oferta: true sorteia, um objeto põe aquela oferta; resto: outros campos da run (portas, porta)
  function gravarRun({ partida = 1, build = {}, reliquias = [], oferta = false, modo = 'trilha', ...resto } = {}) {
    let run = { ...Escalada.novaRun({ modo: 'trilha', estilo: 'casa', regras: { ...CASA }, semente: SEMENTE, agora: 0 }), partida, build, reliquias, modo, ...resto };
    if (oferta) run = { ...run, oferta: oferta === true ? Escalada.sortearOferta(run) : oferta };
    Store.set(Escalada.chaveRun(modo), JSON.stringify(run)); // cada modo tem a sua run salva
    EscaladaTela.escolherModo(modo);
    return run;
  }
  // Pula a troca: a partida já está em jogo e é a sua vez (os bots esperam)
  function suaVez() {
    G.players.forEach(p => { p.readySwap = true; });
    G.phase = 'PLAY';
    G.turnIdx = G.players.indexOf(eu());
    G.openingVal = null;
    G.openingLabel = null;
    G.constraint7 = false; G.freePlayAfter2 = false; G.freePlayAfterJoker = false;
    if (!G.discard.length) G.discard.push(carta(4, '4', '♣'));
    renderGame();
  }
  // Mais cartas na mão (do baralho, e se faltar, inventadas)
  function maoCom(qtd) {
    const me = eu();
    while (me.hand.length < qtd) me.hand.push(G.deck.length ? G.deck.shift() : carta(5 + (me.hand.length % 9)));
    renderGame();
  }
  // Texto de um elemento, no navegador e na bancada (no DOM falso, o texto fica nos filhos)
  const textoDe = (e) => (e && e.textContent) || (e && Array.isArray(e.children)
    ? e.children.map(c => (typeof c === 'string' ? c : c && c.nodeType === 3 ? c.textContent : textoDe(c))).join('') : '');
  const cartasDaMao = () => $$('#my-hand-cards .playing-card');
  // A carta do meio da mão como aparece na tela (sem desenho, na bancada: a do meio da mão)
  function selecionarMeio() {
    const cs = cartasDaMao();
    const id = cs.length ? cs[Math.floor(cs.length / 2)].dataset.cardId : eu().hand[Math.floor(eu().hand.length / 2)].id;
    selectedHandIds.clear();
    selectedHandIds.add(id);
    renderGame();
    return id;
  }

  /* ---- Conferências ------------------------------------------------------------------
     Cada uma devolve null (ok) ou o motivo. layout: true = só onde há layout (navegador). */
  const CONFERE = {
    // Cada elemento recebe o próprio toque no centro e nos 4 cantos (8 px para dentro):
    // nada por cima dele pega o toque (ex.: a carta da mão subindo sobre a da mesa)
    toque: { layout: true, fn(sel) {
      const els = $$(sel).filter(e => e.getBoundingClientRect().width > 0);
      if (!els.length) return `nenhum ${sel} à vista`;
      const falhas = [];
      els.forEach((e, i) => {
        if (e.scrollIntoView) e.scrollIntoView({ block: 'center', inline: 'center' }); // como o dedo: primeiro rola até ela
        const r = e.getBoundingClientRect();
        const pts = { centro: [r.left + r.width / 2, r.top + r.height / 2], 'canto sup. esq.': [r.left + 8, r.top + 8],
          'canto sup. dir.': [r.right - 8, r.top + 8], 'canto inf. esq.': [r.left + 8, r.bottom - 8], 'canto inf. dir.': [r.right - 8, r.bottom - 8] };
        Object.entries(pts).forEach(([onde, [x, y]]) => {
          const hit = document.elementFromPoint(x, y);
          if (!hit || (hit !== e && !e.contains(hit))) falhas.push(`${sel} nº ${i + 1}, ${onde}: o toque cai em ${descrever(hit)}`);
        });
      });
      return falhas.length ? falhas.slice(0, 4).join('; ') : null;
    } },
    // A carta selecionada sobe, mas a vizinha da direita continua por cima dela
    vizinhaPorCima: { layout: true, fn() {
      const cs = cartasDaMao();
      const k = cs.findIndex(c => c.classList.contains('selected'));
      if (k < 0 || k === cs.length - 1) return 'sem carta selecionada com vizinha à direita';
      const a = cs[k].getBoundingClientRect(), v = cs[k + 1].getBoundingClientRect();
      if (v.left >= a.right) return null; // não se tocam
      const hit = document.elementFromPoint((Math.max(a.left, v.left) + Math.min(a.right, v.right)) / 2, v.top + v.height * 0.6);
      return hit && cs[k + 1].contains(hit) ? null : `a selecionada cobre a vizinha da direita (o toque cai em ${descrever(hit)})`;
    } },
    // O elemento tem pelo menos esta largura (ex.: o título da vez espremido pelo chip das vidas)
    larguraMinima: { layout: true, fn(sel, minimo) {
      const e = $(sel);
      if (!e) return `nenhum ${sel}`;
      const w = Math.round(e.getBoundingClientRect().width);
      return w >= minimo ? null : `${sel} com ${w} px (mínimo ${minimo})`;
    } },
    // Desenhar de novo não muda a medida (ex.: o resumo encolhendo a cada desenho)
    estavel: { layout: true, fn(medir, minimo = 0) {
      const vals = [];
      for (let i = 0; i < 5; i++) { renderGame(); vals.push(medir()); }
      if (new Set(vals).size > 1) return `muda a cada desenho: ${vals.join(' → ')}`;
      if (parseFloat(vals[0]) < minimo) return `pequeno demais: ${vals[0]} (mínimo ${minimo})`;
      return null;
    } },
    /* Nada de um grupo cobre o outro (ex.: as cartas da mesa e as da mão na troca). Tolera
       2 px de encosto. Relato de 2026-12-02 (iPhone com as barras do Safari: tela mais baixa) */
    semSobreposicao: { layout: true, fn(selA, selB, tolerancia = 2, vazioOk = false) {
      const vis = (sel) => $$(sel).filter(e => e.getBoundingClientRect().width > 0);
      const as = vis(selA), bs = vis(selB);
      if (!as.length || !bs.length) return vazioOk ? null : `nada à vista em ${!as.length ? selA : selB}`;
      const falhas = [];
      as.forEach((a, i) => bs.forEach((b, j) => {
        if (a === b || a.contains(b) || b.contains(a)) return;
        const r = a.getBoundingClientRect(), q = b.getBoundingClientRect();
        const w = Math.min(r.right, q.right) - Math.max(r.left, q.left), h = Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top);
        if (w > tolerancia && h > tolerancia) falhas.push(`${selA} nº ${i + 1} e ${selB} nº ${j + 1} se cobrem (${Math.round(w)}×${Math.round(h)} px)`);
      }));
      return falhas.length ? falhas.slice(0, 3).join('; ') + (falhas.length > 3 ? ` (+${falhas.length - 3})` : '') : null;
    } },
    // Cada elemento cabe inteiro dentro do pai (ex.: as cartas da mão dentro da sua área; tolera 2 px)
    dentroDe: { layout: true, fn(selFilhos, selPai, tolerancia = 2, soAltura = false) {
      const pai = $(selPai);
      if (!pai) return `${selPai} não existe`;
      const p = pai.getBoundingClientRect();
      const op = getComputedStyle(pai);
      const paiRola = /(auto|scroll)/.test(op.overflowY) && pai.scrollHeight > pai.clientHeight;
      // Dentro de uma área que rola (ex.: a mão deitada, em linhas), conta só a parte à vista
      const rolagem = (e) => { for (let a = e.parentElement; a && a !== pai; a = a.parentElement) { const o = getComputedStyle(a); if (/(auto|scroll)/.test(o.overflowY + o.overflowX) && (a.scrollHeight > a.clientHeight || a.scrollWidth > a.clientWidth)) return a; } return null; };
      const fora = $$(selFilhos).filter(e => e.getBoundingClientRect().width > 0).map((e, i) => {
        let r = e.getBoundingClientRect();
        const rol = rolagem(e);
        if (rol) { const q = rol.getBoundingClientRect(); r = { left: Math.max(r.left, q.left), right: Math.min(r.right, q.right), top: Math.max(r.top, q.top), bottom: Math.min(r.bottom, q.bottom) }; }
        // O próprio pai rola na vertical (ex.: a folha das árvores): o que está abaixo da dobra
        // não está "fora"; confere só a largura
        const vert = paiRola ? [] : [p.top - r.top, r.bottom - p.bottom];
        const corte = Math.max(...(soAltura ? [] : [p.left - r.left, r.right - p.right]), ...vert, -Infinity);
        return corte > tolerancia ? `${selFilhos} nº ${i + 1} sai ${Math.round(corte)} px de ${selPai}` : null;
      }).filter(Boolean);
      return fora.length ? fora.slice(0, 3).join('; ') + (fora.length > 3 ? ` (+${fora.length - 3})` : '') : null;
    } },
    // Elemento à vista (tamanho > 0)
    visivel: { layout: true, fn(sel) {
      const e = $(sel);
      return e && e.getBoundingClientRect().width > 0 && e.getBoundingClientRect().height > 0 ? null : `${sel} não aparece`;
    } },
    // Uma condição sobre o estado do jogo (vale na bancada também)
    estado: { layout: false, fn(teste, motivo) { return teste() ? null : motivo; } },
    // Nenhum texto quebrado à vista: "null", "undefined", "NaN" (roda em toda cena; relato de
    // 2026-12-02: a oferta mostrava "nullnull")
    semTextoQuebrado: { layout: true, fn() {
      const t = document.body.innerText || '';
      // "null" grudado também conta ("nullnull"); dentro de uma palavra, não (sem lookbehind: iOS 15.4)
      const m = t.match(/(^|[^A-Za-zÀ-ú])((?:null)+|undefined|NaN)(?![A-Za-zÀ-ú])/m);
      if (!m) return null;
      const i = t.indexOf(m[2], m.index);
      return `aparece "${m[2]}" na tela: …${t.slice(Math.max(0, i - 30), i + m[2].length + 30).replace(/\s+/g, ' ').trim()}…`;
    } }
  };
  function descrever(el) {
    if (!el) return 'nada';
    const c = el.closest && el.closest('.playing-card');
    if (c) return `a carta ${c.getAttribute('aria-label') || c.dataset.cardId}`;
    return el.id ? '#' + el.id : (el.className && String(el.className).split(' ')[0] ? '.' + String(el.className).split(' ')[0] : el.tagName);
  }

  /* ---- Registro e execução ------------------------------------------------------------ */
  // cena(nome, o que reproduz, montar(), [[conferência, ...argumentos], ...])
  function cena(nome, descricao, montar, conferir) { REG.set(nome, { nome, descricao, montar, conferir }); }
  function montar(nome) {
    const c = REG.get(nome);
    if (!c) throw new Error(`cena desconhecida: ${nome} (veja Cenas.lista())`);
    c.montar();
    return c;
  }
  // Monta e confere. Devolve { cena, ok, resultados: [{ confere, ok, motivo, pulada }] }
  function conferir(nome) {
    const c = REG.get(nome);
    const layout = temLayout();
    // Toda cena com a mesa à vista confere também: a faixa de avisos não cobre o monte nem as legendas
    const naMesa = typeof G !== 'undefined' && G && document.getElementById('screen-game').classList.contains('active');
    const extras = [['semTextoQuebrado'], ...(naMesa ? [
      ['semSobreposicao', '#screen-game .status-banner', '#screen-game .pile-label, #screen-game .table-area .playing-card', 2, true],
      ['dentroDe', '#player-zone.hand-open #my-hand-cards .playing-card:not(.selected)', '#player-zone', 2, true], // na altura: a fileira rola de lado de propósito
      ['semSobreposicao', '#my-table-cards .playing-card', '#btn-select-same:not([hidden])', 2, true]
    ] : [])];
    const resultados = [...c.conferir, ...extras].map(([qual, ...args]) => {
      const def = CONFERE[qual];
      if (def.layout && !layout) return { confere: qual, ok: true, pulada: 'sem layout (bancada)' };
      let motivo;
      try { motivo = def.fn(...args); } catch (e) { motivo = 'quebrou: ' + e.message; }
      return { confere: qual + (typeof args[0] === 'string' ? ' ' + args[0] : ''), ok: !motivo, motivo: motivo || undefined };
    });
    return { cena: nome, ok: resultados.every(r => r.ok), resultados };
  }

  /* ---- As cenas --------------------------------------------------------------------- */
  cena('troca-mao', 'Troca antes da partida, com a carta do meio da mão escolhida: toda carta da mesa recebe o toque (relato de 2026-12-02)',
    () => { mesaLocal(); const me = eu(); swapHandId = me.hand[Math.floor(me.hand.length / 2)].id; renderGame(); },
    [['toque', '#my-table-cards .open-over'], ['semSobreposicao', '#my-table-cards .playing-card', '#my-hand-cards .playing-card'],
      ['estado', () => G.phase === 'SWAP' && !!swapHandId, 'não ficou na troca com uma carta escolhida']]);

  cena('troca-escalada', 'Troca na Escalada com 3 escudos (faixa de efeitos) e 5 cartas na mão: mesa e mão não se cobrem, nem em tela baixa (vídeo do iPhone, 2026-12-02)',
    () => { mesaEscalada({ build: { coracao_quente: 2, bolso_fundo: 2 } }); maoCom(5); const me = eu(); swapHandId = me.hand[Math.floor(me.hand.length / 2)].id; renderGame(); },
    [['estado', () => G.phase === 'SWAP' && eu().hand.length >= 5, 'não ficou na troca com 5 cartas na mão'],
      ['semSobreposicao', '#my-table-cards .playing-card', '#my-hand-cards .playing-card'], ['toque', '#my-table-cards .open-over']]);

  cena('troca-mao-cheia', 'Troca com 6 cartas na mão (Bolso Fundo) e a do meio escolhida',
    () => { mesaLocal(); maoCom(6); const me = eu(); swapHandId = me.hand[3].id; renderGame(); },
    [['toque', '#my-table-cards .open-over'], ['semSobreposicao', '#my-table-cards .playing-card', '#my-hand-cards .playing-card']]);

  cena('leque-selecionada', 'Sua vez, leque de 3 cartas, a do meio selecionada',
    () => { mesaLocal(); suaVez(); selecionarMeio(); },
    [['vizinhaPorCima'], ['estado', () => selectedHandIds.size === 1, 'nenhuma carta selecionada']]);

  /* ---- FLIP: leque ↔ fileira e cartas da mesa mudam de lugar animando, sem pular ---------- */
  // Animações do FLIP (Web Animations) rodando nas cartas; as transições do CSS não contam
  const voando = (sel) => $$(sel).filter(c => typeof c.getAnimations === 'function' &&
    c.getAnimations().some(a => a.playState === 'running' && !(window.CSSTransition && a instanceof CSSTransition) && !(window.CSSAnimation && a instanceof CSSAnimation))).length;
  cena('flip-leque-fileira', 'FLIP (redesenho-ui.md): a mão passa de leque para fileira e volta animando; a mesa muda de tamanho ao sair da troca animando',
    () => { mesaLocal(); suaVez(); maoCom(5); },
    [['estado', () => !$('#my-hand-cards').classList.contains('hand-dense'), 'com 5 cartas a mão já está em fileira'],
      ['estado', () => { if (!temLayout()) return true; maoCom(16); return $('#my-hand-cards').classList.contains('hand-dense') && voando('#my-hand-cards .playing-card') >= 5; }, 'leque → fileira não animou as cartas que já estavam na mão'],
      ['estado', () => { if (!temLayout()) return true; eu().hand.splice(5); renderGame(); return !$('#my-hand-cards').classList.contains('hand-dense') && voando('#my-hand-cards .playing-card') >= 3; }, 'fileira → leque não animou'],
      // o fim do voo (assíncrono) devolve a transição do CSS: toda animação do FLIP tem quem a devolva
      ['estado', () => { if (!temLayout()) return true; const flip = $$('#my-hand-cards .playing-card').flatMap(c => c.getAnimations().filter(a => !(window.CSSAnimation && a instanceof CSSAnimation) && !(window.CSSTransition && a instanceof CSSTransition)));
        const ok = flip.length > 0 && flip.every(a => typeof a.onfinish === 'function' && typeof a.oncancel === 'function'); flip.forEach(a => a.finish()); return ok; }, 'o voo não devolve a transição do CSS ao terminar']]);
  cena('flip-mesa-troca', 'FLIP: na troca as cartas da mesa são menores; ao sair da troca elas crescem animando, sem pular',
    () => { mesaLocal(); },
    [['estado', () => G.phase === 'SWAP' && (!temLayout() || document.querySelector('.player-zone.table-swap') !== null), 'não começou na troca'],
      ['estado', () => { if (!temLayout()) return true; G.phase = 'PLAY'; renderGame(); return voando('#my-table-cards .playing-card') >= 3; }, 'as cartas da mesa mudaram de tamanho sem animar']]);

  cena('fileira-selecionada', 'Mão em fileira (11 cartas), a do meio selecionada: não cobre a da direita (vídeo do iPhone, 2026-12-01)',
    () => { mesaLocal(); suaVez(); maoCom(11); selecionarMeio(); },
    [['vizinhaPorCima']]); // (no tablet, 11 cartas ainda cabem no leque: vale a mesma conferência)

  const larguraResumo = () => document.getElementById('dock-fan').style.getPropertyValue('--sum-w') || '';
  cena('resumo', 'Resumo da mão (11 cartas): tamanho das cartas estável (vídeo do iPhone, 2026-12-01)',
    () => { mesaLocal(); suaVez(); maoCom(11); setHandOpen(false); renderGame(); },
    [['visivel', '#dock-fan .sum-grp'], ['estavel', larguraResumo, 20]]);

  cena('resumo-sem-grade', 'O mesmo resumo com o botão do resumo sem grade (como o Safari do iPhone pode desenhar)',
    () => { mesaLocal(); suaVez(); maoCom(11); setHandOpen(false); document.getElementById('hand-dock').style.setProperty('display', 'block'); renderGame(); },
    [['estavel', larguraResumo, 20]]);

  cena('escalada-estados', 'Escalada: Gelado e 2 escudos junto da mão, no leque e no resumo',
    () => {
      mesaEscalada({ build: { eco: 1 } }); suaVez();
      const me = eu(); me.escudos = 2; Mods.aplicarEstado(G, me, 'gelado', {}, null); renderGame();
      setHandOpen(false); renderGame();
    },
    [['visivel', '#meus-estados-resumo'], ['toque', '#meus-estados-resumo .meu-estado'], ['estavel', larguraResumo, 20]]);

  // Relato de 2026-12-09: com efeitos (estados, escudos, truques) no leque, as cartas da mesa
  // ficavam pequenas e empilhadas; elas ficam do tamanho de quando não há efeito
  cena('mesa-estados-leque', 'Escalada: Gelado, 2 escudos e um truque no leque; as cartas da mesa do mesmo tamanho de quando não há efeito',
    () => {
      mesaEscalada({ build: { eco: 1 } }); suaVez();
      const me = eu(); me.escudos = 2; me.truques = ['jejum']; Mods.aplicarEstado(G, me, 'gelado', {}, null); renderGame();
      setHandOpen(true); renderGame();
    },
    [['visivel', '#meus-estados-leque'], ['visivel', '#my-table-cards .playing-card'],
      ['semSobreposicao', '#meus-estados-leque .meu-estado', '#my-table-cards .playing-card', 2, true],
      ['estado', () => {
        if (!temLayout()) return true;
        const larg = (s) => $(s).getBoundingClientRect().width;
        const com = [larg('#my-table-cards .playing-card'), larg('#my-hand-cards .playing-card')];
        const me = eu(); me.escudos = 0; me.truques = []; me.estados = {}; renderGame();
        const sem = [larg('#my-table-cards .playing-card'), larg('#my-hand-cards .playing-card')];
        return com[0] >= sem[0] - 1 && com[1] >= sem[1] - 1;
      }, 'com efeitos no leque, as cartas da mesa ou da mão ficam menores que sem efeito']]);

  cena('recolher-troco', 'Escalada: Troco II. Pegar o monte pergunta se usa ou guarda o Troco; guardar não gasta (regra "sempre há escolha", balanço B4)',
    () => {
      mesaEscalada({ build: { troco: 2 }, modo: 'encosta' }); suaVez(); // o Troco é do andar 2 (Encosta)
      const me = eu(), outro = G.players.find(p => p !== me);
      const c = carta(13, 'K'); G.discard.push(c); G.discardPlayGroups.push({ playerId: outro.id, playerName: outro.name, cards: [c] });
      renderGame();
      document.getElementById('btn-pickup-pile').click();
    },
    [['estado', () => !!document.getElementById('esc-escolha'), 'recolheu sem perguntar sobre o Troco'],
      ['estado', () => G.discard.length > 0 && Mods.perguntasNoRecolher(G, eu()).length === 1, 'recolheu ou gastou antes de escolher'],
      ['toque', '#esc-escolha button']]);

  // Relato de 2026-12-09 ("escolher usar o poder quando revidar"): pegar o monte com o Revide
  // pergunta usar ou guardar; guardar passa a vez e não gasta, usar joga em seguida
  const recolherComRevide = () => {
    mesaEscalada({ build: { revide: 1 } }); suaVez();
    const me = eu(), outro = G.players.find(p => p !== me);
    const c = carta(13, 'K'); G.discard.push(c); G.discardPlayGroups.push({ playerId: outro.id, playerName: outro.name, cards: [c] });
    renderGame();
    document.getElementById('btn-pickup-pile').click();
  };
  const escolherNoRevide = (txt) => { const b = $$('#esc-escolha button').find(x => x.textContent.includes(txt)); if (b) b.click(); return !!b; };
  cena('recolher-revide', 'Escalada: Revide I. Pegar o monte pergunta se usa ou guarda o Revide; guardar passa a vez e não gasta (regra "sempre há escolha")',
    recolherComRevide,
    [['estado', () => !!document.getElementById('esc-escolha') && /Revide/.test(textoDe($('#esc-escolha'))), 'recolheu sem perguntar sobre o Revide'],
      ['estado', () => !temLayout() || escolherNoRevide('Guardar') && G.discard.length === 0 && G.players[G.turnIdx] !== eu() && !Mods.usos(eu(), 'revide'),
        'guardar o Revide jogou em seguida ou gastou o uso']]);
  cena('recolher-revide-usar', 'Escalada: Revide I. Usar o Revide ao pegar o monte: você joga em seguida',
    recolherComRevide,
    [['estado', () => !temLayout() || escolherNoRevide('Usar') && G.discard.length === 0 && G.players[G.turnIdx] === eu(), 'usar o Revide não deu a vez em seguida']]);

  // Redesenho B4 (2026-12-08): Avalanche (Presente) e Mão Enxuta (o monte passa) perguntam na jogada
  const jogarParComPergunta = (build, extras) => () => {
    mesaEscalada({ build, modo: 'encosta' }); suaVez();
    const me = eu();
    me.hand = [carta(6, '6'), carta(6, '6', '♥'), carta(3, '3'), ...extras.map(v => carta(v))];
    G.discard.push(carta(4, '4'));
    selectedHandIds.clear(); selectedHandIds.add(me.hand[0].id); selectedHandIds.add(me.hand[1].id);
    renderGame();
    document.getElementById('btn-play-selected').click();
  };
  cena('jogada-presente', 'Escalada: Avalanche I. Jogar um par pergunta se usa ou guarda o Presente (redesenho B4)',
    jogarParComPergunta({ avalanche: 1 }, []),
    [['estado', () => !!document.getElementById('esc-escolha'), 'jogou o par sem perguntar sobre a Avalanche'],
      ['estado', () => eu().hand.length === 3 && !(eu().usedOnce && eu().usedOnce.avalanche), 'jogou ou gastou antes de escolher'],
      ['toque', '#esc-escolha button']]);
  cena('jogada-mao-enxuta', 'Escalada: Mão Enxuta I com 6 cartas. Jogar um par pergunta se passa o monte ao próximo (redesenho B4)',
    jogarParComPergunta({ mao_enxuta: 1 }, [9, 11, 12]),
    [['estado', () => !!document.getElementById('esc-escolha'), 'jogou o par sem perguntar sobre a Mão Enxuta'],
      ['estado', () => eu().hand.length === 6 && !(eu().usedOnce && eu().usedOnce.mao_enxuta), 'jogou ou gastou antes de escolher'],
      ['toque', '#esc-escolha button']]);

  // Ciclo sem fim (2026-12-08): o K e o Q rodam entre os 3 (ninguém vence, recolher e jogar de volta
  // são forçados). A jogada logo antes da queima avisa na faixa e no aviso curto
  cena('mesa-travada', 'Mesa travada: as mesmas cartas rodando avisam que a próxima recolhida queima o monte (pedido de 2026-12-08)',
    () => {
      mesaLocal(); suaVez();
      const me = eu(), n = G.players.length, i = G.players.indexOf(me);
      const p1 = G.players[(i + G.direction + n) % n], p2 = G.players[(i + 2 * G.direction + n) % n];
      G.deck.length = 0; G.discard.length = 0; G.discardPlayGroups = [];
      G.players.forEach(p => { p.hand = []; p.open = [carta(3)]; p.closed = [carta(4)]; });
      me.hand = [carta(13, 'K')]; p2.hand = [carta(12, 'Q')];
      G.players.filter(p => p !== me && p !== p1 && p !== p2).forEach(p => { p.open = []; p.closed = []; p.escaped = true; }); // o ciclo é entre 3
      for (let k = 0; k < 80 && !G.avisoMesaTravada && G.phase === 'PLAY'; k++) {
        const q = G.players[G.turnIdx];
        executePlayerAction(q.id, q.hand.length ? { type: 'PLAY_CARDS', handIds: [q.hand[0].id], openIds: [] } : { type: 'PICKUP_PILE' });
      }
      renderGame();
    },
    [['estado', () => !!G.avisoMesaTravada, 'o ciclo não chegou ao aviso'],
      ['estado', () => /será queimado/.test(G.bannerText || ''), 'a faixa não avisa da queima'],
      ['estado', () => { const t = document.getElementById('toast-warning'); return !!t && /Mesa travada/.test(t.textContent) && t.classList.contains('show'); }, 'o aviso curto não apareceu']]);

  cena('chip-mao','Escalada: partida 27 e mão de 5 (Bolso Fundo). O chip das vidas não espreme o título da vez em celular estreito (A4)',
    () => { mesaEscalada({ partida: 27, build: { bolso_fundo: 3 } }); suaVez(); },
    [['visivel', '#lbl-clock'], ['larguraMinima', '#lbl-turn-who', 96]]);

  cena('fechada-escudo', 'Escalada: só a fechada e 1 escudo. Virar pergunta antes se usa o Escudo (relato de 2026-12-02)',
    () => {
      mesaEscalada(); suaVez();
      const me = eu(); me.hand.length = 0; me.open.length = 0; me.escudos = 1;
      me.closed = [carta(3)]; G.discard.push(carta(12, 'Q', '♥')); G.deck.length = 0; G.ecoPendente = null;
      renderGame();
      handleCardTap(me.closed[0], 'closed', me, true, document.createElement('div'));
    },
    [['estado', () => !!document.getElementById('esc-escolha'), 'virou sem perguntar sobre o Escudo'],
      ['estado', () => eu().escudos === 1 && eu().closed.length === 1, 'gastou o escudo ou virou antes de escolher'],
      ['toque', '#esc-escolha button']]);

  cena('oferta', 'Escalada: oferta de melhoria com 2 ativas. Tocar só marca; Confirmar embaixo (pedido de 2026-12-02)',
    () => { limpar(); gravarRun({ build: { eco: 1, nove_ardente: 2 }, oferta: true }); showView('run'); EscaladaTela.render('run'); },
    [['visivel', '.esc-confirmar'], ['toque', '.esc-oferta'], ['estado', () => { const b = $('.esc-confirmar'); return !!b && b.disabled; }, 'Confirmar já vem liberado'],
      ['estado', () => !!$('.esc-build'), 'não mostra as melhorias ativas']]);

  // Selos com balão (pedido de 2026-12-10): tocar em "Abre Fornalha" ou "Rumo a" explica e não marca a opção
  cena('oferta-selos', 'Escalada: oferta da Encosta com Abre e Rumo a. Tocar no selo abre o balão com o que o poder faz e pede',
    () => {
      limpar();
      gravarRun({ modo: 'encosta', partida: 4, build: { nove_ardente: 1, trinca_fatal: 2, eco: 3 },
        oferta: { partida: 4, opcoes: [{ id: 'olho_magico', naipe: '♦', nivel: 1, evoluir: 0, raridade: 'comum' }, { id: 'bolso_fundo', naipe: '♦', nivel: 2, evoluir: 0, raridade: 'incomum' }, { id: 'avalanche', naipe: '♦', nivel: 1, evoluir: 0, raridade: 'comum' }] } });
      showView('run'); EscaladaTela.render('run');
    },
    [['estado', () => { const a = $('.esc-selo-abre'); const d = a && a.getAttribute('data-explica'); return !!d && /Fornalha/.test(a.getAttribute('data-explica-titulo')) && /Precisa/.test(d); }, 'o selo Abre não traz a explicação da Fornalha'],
      ['estado', () => [...document.querySelectorAll('.esc-selo')].filter(x => /Rumo a/.test(x.textContent)).every(x => /Precisa/.test(x.getAttribute('data-explica') || '')), 'o selo Rumo a não traz a explicação'],
      ['estado', () => { if (!temLayout()) return true; $('.esc-selo-abre').click(); const b = $('#esc-kw-balao'); const ok = !!b && /Fornalha/.test(textoDe(b)) && !$('.esc-oferta[aria-pressed="true"]'); document.body.click(); return ok; }, 'tocar no selo não abriu o balão ou marcou a opção']]);

  // Cálice (2026-12-08): marcar uma opção diz qual sobe junto (linha e selo); Confirmar sobe as duas
  cena('oferta-calice', 'Escalada: Mesa do Cálice. Marcar uma melhoria mostra qual sobe junto; Confirmar sobe as duas',
    () => {
      limpar();
      const run = gravarRun({ modo: 'encosta', partida: 6, build: { eco: 2, nove_ardente: 1, coracao_quente: 1 } });
      gravarRun({ modo: 'encosta', partida: 6, build: run.build, oferta: Escalada.ofertaCalice(run) });
      showView('run'); EscaladaTela.render('run');
      $('.esc-oferta').click();
    },
    [['visivel', '.esc-junto'], ['visivel', '.esc-sobe-junto'],
      ['estado', () => /^Sobe junto: /.test($('.esc-junto').textContent) || !!$('.esc-oferta.esc-sobe-junto'), 'não disse qual sobe junto'],
      ['estado', () => { const salva = () => JSON.parse(Store.get(Escalada.chaveRun('encosta'))).build; const antes = salva(); $('.esc-confirmar').click(); const b = salva(); return Object.keys(b).filter(k => b[k] > antes[k]).length === 2; }, 'Confirmar não subiu as duas']]);

  cena('run-inicio', 'Escalada: a tela da run antes da 1ª partida, sem melhorias (relato de 2026-12-02: aparecia "null")',
    () => { limpar(); gravarRun({}); showView('run'); EscaladaTela.render('run'); },
    [['visivel', '.esc-comecar'], ['toque', '.esc-comecar'], ['visivel', '.esc-inicio-run'], ['toque', '.esc-ver-arvores'], ['toque', '.esc-dicas-box > summary']]);

  cena('arvores', 'Escalada: árvores de poderes abertas no início da run (convite opcional), com 2 melhorias na build',
    () => { limpar(); gravarRun({ build: { eco: 2, nove_ardente: 1 } }); showView('run'); EscaladaTela.render('run'); $('.esc-ver-arvores').click(); },
    [['visivel', '#esc-arvores .esc-folha'], ['toque', '.esc-folha-fechar'], ['estado', () => $$('.esc-arvore').length === 5 && $$('.esc-arvore-duos').length === 1, 'não mostrou as 4 árvores e os Duos'],
      ['estado', () => $$('.esc-arvore-item.tem').length === 2, 'não marcou as 2 melhorias que você tem'],
      ['dentroDe', '.esc-arvore', '.esc-folha', 2]]);

  /* ---- B1: árvores completas (Modo II em diante; a Encosta só abre na B3, então as cenas
     usam o perfil dela numa run de teste) ---------------------------------------------- */
  const OFERTA_B1 = { partida: 4, opcoes: [
    { id: 'atalho', naipe: '♠', nivel: 1, evoluir: 0, especial: true, raridade: 'lendario' },
    { id: 'brasa_protetora', naipe: '♠', nivel: 1, evoluir: 0, especial: true, raridade: 'duo' },
    { id: 'cinzas', naipe: '♠', nivel: 2, evoluir: 0, raridade: 'incomum' }] };
  cena('oferta-lendario', 'Escalada (B1): oferta com um Lendário, um Duo e uma do andar 2; os especiais mostram os pré-requisitos cumpridos',
    () => { limpar(); gravarRun({ modo: 'encosta', build: { mao_enxuta: 1, nove_ardente: 1, coracao_quente: 1 }, oferta: OFERTA_B1 }); showView('run'); EscaladaTela.render('run'); },
    [['visivel', '.esc-oferta.rar-duo'], ['toque', '.esc-oferta'], ['visivel', '.esc-confirmar'],
      ['estado', () => $$('.esc-oferta-req').length > 0 && $$('.esc-oferta-req').length === $$('.esc-oferta.rar-lendario').length + $$('.esc-oferta.rar-duo').length, 'os especiais não mostram os pré-requisitos'],
      ['estado', () => /Duos/.test($('.esc-build') ? $('.esc-build').textContent : '') === false, 'mostrou linha de Duos sem Duo na build']]);

  // Cartão em 3 camadas (pesquisa de 2026-12-08, propostas 1 a 3): naipe, nome e pontos de nível;
  // selos (Nova, Sobe, Abre, Afinidade); o que muda em dourado; detalhes atrás de "Como funcionam"
  const OFERTA_CAMADAS = { partida: 5, opcoes: [
    { id: 'nove_ardente', naipe: '♠', nivel: 2, evoluir: 1, raridade: 'incomum' },
    { id: 'mao_enxuta', naipe: '♠', nivel: 1, evoluir: 0, raridade: 'comum' },
    { id: 'bolso_fundo', naipe: '♦', nivel: 2, evoluir: 1, raridade: 'incomum' }] };
  cena('oferta-camadas', 'Escalada: cartão da oferta em camadas, com pontos de nível, selos da build, o novo em dourado e "Como funcionam"',
    () => {
      limpar();
      try { localStorage.removeItem('esc_oferta_detalhes'); } catch (e) { /* sem armazenamento */ }
      gravarRun({ modo: 'encosta', build: { nove_ardente: 1, bolso_fundo: 1, avalanche: 1 }, oferta: OFERTA_CAMADAS });
      showView('run'); EscaladaTela.render('run');
    },
    [['visivel', '.esc-oferta-topo'],
      ['estado', () => $$('.esc-niveis').length > 0 && $$('.esc-oferta .esc-niveis').length === $$('.esc-oferta').length && $$('.esc-niveis .esc-novo').length === $$('.esc-niveis').length, 'os pontos de nível não marcam o que a escolha acrescenta'],
      ['estado', () => $$('.esc-selo').some(s => /^Sobe I → II$/.test(textoDe(s))) && $$('.esc-selo').some(s => /^Nova$/.test(textoDe(s))), 'faltou o selo Nova ou Sobe'],
      ['estado', () => $$('.esc-selo').some(s => /^Abre Atalho$/.test(textoDe(s))) && $$('.esc-selo').some(s => /^Abre Fortuna$/.test(textoDe(s))), 'faltou o selo que abre o Lendário'],
      ['estado', () => $$('.esc-oferta-txt em.esc-novo').some(e => /^2 vezes$/.test(textoDe(e))), 'o número novo não ficou em destaque'],
      ['estado', () => $$('.esc-mais').length > 0 && !$('.esc-ofertas').classList.contains('esc-abertas') && $$('.esc-mais').every(e => [undefined, 'none'].includes(getComputedStyle(e).display)), 'a explicação longa já vem aberta'],
      ['toque', '.esc-ver-mais'],
      ['estado', () => { $('.esc-ver-mais').click(); return $('.esc-ofertas').classList.contains('esc-abertas') && $$('.esc-mais').every(e => getComputedStyle(e).display !== 'none') && $('.esc-ver-mais').getAttribute('aria-expanded') === 'true'; }, '"Como funcionam" não abriu os detalhes'],
      ['toque', '.esc-oferta'],
      ['estado', () => { $('.esc-oferta').click(); return true; }],
      ['estado', () => $$('.esc-item.esc-acende').length === 1 && $('.esc-item.esc-acende').getAttribute('data-id') === 'nove_ardente', 'a pílula da opção marcada não acendeu']]);

  /* ---- Proposta 7 da pesquisa de 2026-12-08: palavras-chave com cor e ícone ---------------- */
  const OFERTA_KW = { partida: 4, opcoes: [
    { id: 'interrogatorio', naipe: '♣', nivel: 2, evoluir: 1, raridade: 'incomum' },
    { id: 'gelo_fino', naipe: '♣', nivel: 1, evoluir: 0, raridade: 'comum' },
    { id: 'nove_ardente', naipe: '♠', nivel: 1, evoluir: 0, raridade: 'comum' }] };
  const dentroDaTela = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; };
  cena('palavras-chave', 'Escalada (proposta 7): Marcado, Gelado e queima com cor e ícone na oferta; o "Como funcionam" traz o glossário delas',
    () => {
      limpar();
      try { localStorage.removeItem('esc_oferta_detalhes'); } catch (e) { /* sem armazenamento */ }
      gravarRun({ modo: 'encosta', build: { interrogatorio: 1 }, oferta: OFERTA_KW });
      showView('run'); EscaladaTela.render('run');
    },
    [['visivel', '.esc-oferta .esc-kw'],
      ['estado', () => ['marcado', 'gelado', 'queima'].every(k => $$(`.esc-oferta .esc-kw[data-kw="${k}"] svg`).length > 0), 'Marcado, Gelado ou queima sem ícone e cor na oferta'],
      ['estado', () => !temLayout() || getComputedStyle($('.esc-oferta .esc-kw[data-kw="gelado"]')).color !== getComputedStyle($('.esc-oferta .esc-oferta-txt')).color, 'Gelado com a mesma cor do texto'],
      ['estado', () => $('.esc-oferta-gloss') && $('.esc-oferta-gloss').hidden, 'o glossário já vem aberto'],
      ['toque', '.esc-ver-mais'],
      ['estado', () => { $('.esc-ver-mais').click(); const g = $('.esc-oferta-gloss'); return !g.hidden && ['marcado', 'gelado', 'queima'].every(k => $$(`.esc-oferta-gloss .estado-${k}`).length >= 1); }, 'o "Como funcionam" não mostrou o glossário das palavras da oferta'],
      // relato de 2026-12-09: a palavra dentro do cartão explica (abre o balão) e não escolhe o cartão
      ['estado', () => { if (!temLayout()) return true; const k = $('.esc-oferta .esc-kw'); const card = k.closest('.esc-oferta'); k.click(); const ok = !!$('#esc-kw-balao') && !card.classList.contains('esc-marcada'); document.body.click(); return ok; }, 'tocar na palavra dentro do cartão não abriu o balão ou escolheu o cartão'],
      // o ✓ da opção marcada fica na borda, sem cobrir os pontos de nível
      ['estado', () => { if (!temLayout()) return true; const card = $$('.esc-oferta')[0]; card.click(); const pips = card.querySelector('.esc-niveis'); if (!pips) return false; const r = pips.getBoundingClientRect(), c = card.getBoundingClientRect(); const ck = getComputedStyle(card, '::after'); const x = c.left + parseFloat(ck.left), y = c.top + parseFloat(ck.top), w = parseFloat(ck.width), h = parseFloat(ck.height); return x + w <= r.left || x >= r.right || y + h <= r.top || y >= r.bottom; }, 'o ✓ da opção marcada cobre os pontos de nível']]);

  cena('palavras-chave-balao', 'Escalada (proposta 7): nas árvores, tocar numa palavra-chave abre o balão com a explicação, dentro da tela',
    () => { limpar(); gravarRun({ modo: 'encosta', build: { gelo_fino: 1 } }); showView('run'); EscaladaTela.render('run'); $('.esc-ver-arvores').click(); },
    [['visivel', '#esc-arvores .esc-arvore-efeito .esc-kw[data-kw]'],
      ['estado', () => { if (!temLayout()) return true; const k = $('#esc-arvores .esc-arvore-efeito .esc-kw[data-kw="gelado"]'); k.scrollIntoView({ block: 'center' }); k.click(); const b = $('#esc-kw-balao'); return !!b && /Gelado/.test(textoDe(b)) && /só pode jogar 1 carta/.test(textoDe(b)) && dentroDaTela(b); }, 'o balão do Gelado não abriu ou saiu da tela'],
      ['estado', () => { if (!temLayout()) return true; document.body.click(); return !$('#esc-kw-balao'); }, 'o balão não fechou com outro toque'],
      ['estado', () => $$('#esc-arvores .esc-detalhes .esc-glossario-item').length === 7, 'faltou o glossário completo nas árvores']]);

  /* ---- Proposta 5: a build como painel compacto (pontos de nível, afinidade, ficha) ------- */
  cena('build-painel', 'Escalada (proposta 5): build com pontos de nível e afinidade por naipe; tocar numa melhoria abre a ficha curta e tocar de novo fecha',
    () => { limpar(); gravarRun({ modo: 'encosta', build: { nove_ardente: 2, trinca_fatal: 1, gelo_fino: 1 }, reliquias: ['pa_do_coveiro'] }); showView('run'); EscaladaTela.render('run'); },
    [['visivel', '.esc-build button.esc-item[data-id="nove_ardente"]'],
      // (na bancada a tela é desenhada duas vezes: conta por botão)
      ['estado', () => $$('.esc-build button.esc-item[data-id="nove_ardente"] .esc-pips-mini i.cheio').length === 2 * $$('.esc-build button.esc-item[data-id="nove_ardente"]').length, 'Nove Ardente II sem 2 pontos de nível'],
      ['estado', () => $$('.esc-build .esc-afin').some(e => /^Afinidade 2\/4$/.test(textoDe(e)) && e.classList.contains('ativa')), 'faltou "Afinidade 2/4" acesa em Espadas'],
      ['estado', () => $('.esc-build .esc-ficha').hidden, 'a ficha já vem aberta'],
      ['toque', '.esc-build button.esc-item[data-id="gelo_fino"]'],
      ['estado', () => { $('.esc-build button.esc-item[data-id="gelo_fino"]').click(); const f = $('.esc-build .esc-ficha'); return !f.hidden && /Gelo Fino I/.test(textoDe(f)) && $$('.esc-build .esc-ficha .esc-kw[data-kw="gelado"]').length > 0; }, 'a ficha do Gelo Fino não abriu com o efeito e o Gelado em destaque'],
      ['estado', () => $('.esc-build button.esc-item[data-id="gelo_fino"]').getAttribute('aria-expanded') === 'true', 'o botão aberto não diz aria-expanded'],
      ['estado', () => { $('.esc-build button.esc-item[data-id="gelo_fino"]').click(); return $('.esc-build .esc-ficha').hidden; }, 'tocar de novo não fechou a ficha'],
      ['estado', () => { $('.esc-build button.esc-item[data-id="pa_do_coveiro"]').click(); return /Pá do Coveiro/.test(textoDe($('.esc-build .esc-ficha'))); }, 'a relíquia não abre a ficha'],
      ['dentroDe', '.esc-build .esc-naipe', '.esc-build', 2]]);

  /* ---- Proposta 4: objetivo fixado (Inverno pede Sete Afiado + Gelo Fino) --------------- */
  cena('objetivo-oferta', 'Escalada (proposta 4): com o Inverno fixado, o Gelo Fino da oferta ganha o selo "Objetivo" e a linha diz quanto falta',
    () => { limpar(); gravarRun({ modo: 'encosta', build: { sete_afiado: 1 }, objetivo: 'inverno', oferta: OFERTA_KW }); showView('run'); EscaladaTela.render('run'); },
    [['visivel', '.esc-oferta .esc-selo-objetivo'],
      ['estado', () => $$('.esc-oferta').some(o => /Gelo Fino/.test(textoDe(o)) && o.querySelector('.esc-selo-objetivo')), 'o Gelo Fino não tem o selo "Objetivo"'],
      // só o Gelo Fino leva ao Inverno: um selo por cartão do Gelo Fino (na bancada a tela sai em dobro)
      ['estado', () => $$('.esc-oferta .esc-selo-objetivo').length === $$('.esc-oferta').filter(o => /Gelo Fino/.test(textoDe(o))).length, 'o selo "Objetivo" apareceu em opção que não leva ao Inverno'],
      ['estado', () => /Objetivo: Inverno/.test(textoDe($('.esc-objetivo'))) && /falta 1 pré-requisito/.test(textoDe($('.esc-objetivo'))), 'a linha do objetivo não diz "falta 1 pré-requisito"']]);
  cena('objetivo-arvores', 'Escalada (proposta 4): nas árvores, fixar um Lendário salva na run e mostra a linha do objetivo; tocar de novo desfaz',
    () => { limpar(); gravarRun({ modo: 'encosta', build: { sete_afiado: 1 } }); showView('run'); EscaladaTela.render('run'); $('.esc-ver-arvores').click(); },
    [['visivel', '#esc-arvores .esc-objetivo-btn[data-objetivo="inverno"]'],
      ['estado', () => !$('.esc-objetivo'), 'já tem objetivo sem fixar'],
      ['estado', () => { if (!temLayout()) return true; $('#esc-arvores .esc-objetivo-btn[data-objetivo="inverno"]').scrollIntoView({ block: 'center' }); $('#esc-arvores .esc-objetivo-btn[data-objetivo="inverno"]').click(); return $('#esc-arvores .esc-folha').scrollTop > 200; }, 'fixar reabriu as árvores no topo (perdeu o ponto da lista)'],
      ['estado', () => { if (temLayout()) $('#esc-arvores .esc-objetivo-btn[data-objetivo="inverno"]').click(); $('#esc-arvores .esc-objetivo-btn[data-objetivo="inverno"]').click(); return /Objetivo: Inverno/.test(textoDe($('.esc-objetivo'))) && $('#esc-arvores .esc-objetivo-btn[data-objetivo="inverno"]').getAttribute('aria-pressed') === 'true'; }, 'fixar não mostrou a linha do objetivo nem marcou o botão'],
      ['estado', () => { $('#esc-arvores .esc-objetivo-btn[data-objetivo="inverno"]').click(); return !JSON.parse(Store.get(Escalada.chaveRun('encosta'))).objetivo; }, 'tocar de novo não desfez o objetivo']]);

  /* ---- Proposta 6: árvores com filtro e pré-requisitos como botões ----------------------- */
  const visiveis = () => $$('#esc-arvores .esc-arvore-item').filter(li => !li.hidden && li.getBoundingClientRect().height > 0);
  cena('arvores-filtro', 'Escalada (proposta 6): filtros Minhas / Posso pegar / Todas; o "?" abre a explicação; o pré-requisito leva até a melhoria',
    () => { limpar(); gravarRun({ modo: 'encosta', build: { sete_afiado: 1 } }); showView('run'); EscaladaTela.render('run'); $('.esc-ver-arvores').click(); },
    [['visivel', '#esc-arvores .esc-filtro[data-filtro="minhas"]'],
      ['toque', '#esc-arvores .esc-filtro[data-filtro="posso"]'],
      ['estado', () => $$('#esc-arvores .esc-arvore-item[data-arvore-id="inverno"] .esc-req[data-vai="sete_afiado"].cumprido').length > 0 && $$('#esc-arvores .esc-arvore-item[data-arvore-id="inverno"] .esc-req[data-vai="gelo_fino"]').some(b => !b.classList.contains('cumprido')), 'o Inverno não mostra Sete Afiado (cumprido) e Gelo Fino como botões'],
      ['estado', () => { if (!temLayout()) return true; $('#esc-arvores .esc-filtro[data-filtro="minhas"]').click(); const v = visiveis(); return v.length === 1 && v[0].getAttribute('data-arvore-id') === 'sete_afiado'; }, '"Minhas" não mostrou só o Sete Afiado'],
      ['estado', () => { if (!temLayout()) return true; $('#esc-arvores .esc-filtro[data-filtro="posso"]').click(); const v = visiveis(); return v.some(li => li.classList.contains('livre')) && !v.some(li => li.classList.contains('trancado')); }, '"Posso pegar" mostrou trancados ou nenhum livre'],
      ['estado', () => { if (!temLayout()) return true; $('#esc-arvores .esc-filtro[data-filtro="todas"]').click(); return visiveis().some(li => li.classList.contains('trancado')); }, '"Todas" não voltou a mostrar os trancados'],
      ['estado', () => { if (!temLayout()) return true; const li = $('#esc-arvores .esc-arvore-item[data-arvore-id="gelo_fino"]'); const b = li.querySelector('.esc-arvore-mais'); const exp = li.querySelector('.esc-arvore-exp'); if (!exp.hidden) return false; b.click(); const ok = !exp.hidden && b.getAttribute('aria-expanded') === 'true'; b.click(); return ok && exp.hidden; }, 'o "?" não abre e fecha a explicação'],
      ['estado', () => { if (!temLayout()) return true; $('#esc-arvores .esc-filtro[data-filtro="minhas"]').click();
        $('#esc-arvores .esc-arvore-item[data-arvore-id="inverno"]').hidden = false; // o botão está no Inverno (trancado): mostra só ele para tocar
        $('#esc-arvores .esc-arvore-item[data-arvore-id="inverno"] .esc-req[data-vai="gelo_fino"]').click();
        const alvo = $('#esc-arvores .esc-arvore-item[data-arvore-id="gelo_fino"]'); 
        // (a rolagem é suave: a conferência síncrona vê o foco e o pisca, não a posição final)
        return !alvo.hidden && alvo.classList.contains('esc-piscar') && document.activeElement === alvo && $('#esc-arvores .esc-filtro[data-filtro="todas"]').getAttribute('aria-pressed') === 'true'; }, 'o botão do pré-requisito não levou até o Gelo Fino']]);

  cena('arvores-encosta', 'Escalada (B1): árvores no perfil da Encosta, com afinidade, Duos, Lendário na build e itens trancados',
    () => {
      limpar();
      gravarRun({ modo: 'encosta', build: { nove_ardente: 2, trinca_fatal: 1, mao_enxuta: 1, atalho: 1, coracao_quente: 1, brasa_protetora: 1 } });
      showView('run'); EscaladaTela.render('run'); $('.esc-ver-arvores').click();
    },
    [['visivel', '#esc-arvores .esc-folha'], ['toque', '.esc-folha-fechar'],
      ['estado', () => $$('.esc-afinidade').length === 4, 'não mostrou a afinidade dos 4 naipes'],
      ['estado', () => $$('.esc-afinidade span.ativa').length >= 1, 'a afinidade de ♠ (4 com o Duo) não aparece ativa'],
      ['estado', () => $$('.esc-arvore-duos .esc-arvore-item').length === 6, 'não listou os 6 Duos'],
      ['estado', () => $$('.esc-arvore-item.trancado').length > 0 && !$('.esc-arvore-trancado'), 'sem item trancado, ou ainda há andar inteiro trancado'],
      ['dentroDe', '.esc-arvore', '.esc-folha', 2]]);

  cena('passar-depois-do-2', 'Sempre há escolha: na mesa comum, depois do 2 o botão vira "Passar a vez", e passar entrega a vez',
    () => {
      mesaLocal(); suaVez();
      const me = eu();
      const dois = carta(15, '2', '♥');
      me.hand.unshift(dois);
      renderGame();
      sendOrExecuteAction({ type: 'PLAY_CARDS', handIds: [dois.id], openIds: [] });
    },
    [['estado', () => G.vezExtra === eu().id && $('#btn-play-selected').dataset.passar === '1' && /Passar a vez/.test($('#btn-play-selected').textContent), 'depois do 2 o botão não oferece passar a vez'],
      ['estado', () => { $('#btn-play-selected').click(); return G.players[G.turnIdx] !== eu() && !G.vezExtra; }, 'tocar em Passar a vez não entregou a vez']]);

  cena('pergunta-nove', 'Sempre há escolha: jogar um 9 com o Nove Ardente I pergunta "usar ou guardar"; guardar joga sem queimar',
    () => {
      mesaEscalada({ build: { nove_ardente: 1 } }); suaVez();
      const me = eu();
      const nove = carta(9, '9', '♣');
      me.hand.unshift(nove);
      G.discard = [carta(4, '4', '♣')];
      renderGame();
      attemptLocalPlay([nove.id], []);
    },
    [['visivel', '#esc-escolha'],
      ['estado', () => clicarEscolha(1) && G.discard.length === 2 && Mods.podeUsar(eu(), 'nove_ardente'), 'guardar o Nove Ardente queimou o monte ou gastou o uso']]);

  cena('mesa-atalho', 'Escalada (B1): Atalho com a mão vazia e baralho. Comprar no lugar da mão, e as abertas valem',
    () => {
      mesaEscalada({ build: { atalho: 1 } }); suaVez();
      const me = eu(); me.hand.length = 0; me.open = [carta(9, '9', '♥'), carta(12, 'Q', '♣')];
      renderGame();
    },
    [['visivel', '.esc-na-mao'], ['toque', '.esc-na-mao'],
      ['estado', () => Ganchos.de(G).mesaCedo(G, eu()) && G.deck.length > 0, 'as abertas não valem com baralho'],
      ['estado', () => { $('.esc-na-mao').click(); return eu().hand.length === 3 && G.players[G.turnIdx] === eu(); }, 'Comprar não completou a mão, ou passou a vez']]);

  // Atalho (redesenho B4, 2026-12-08): com 1 carta na mão que não serve, "Pegar o monte" oferece comprar no lugar
  cena('mesa-atalho-1-carta', 'Escalada: Atalho com 1 carta na mão e baralho. Pegar o monte oferece comprar no lugar, e a vez continua',
    () => {
      mesaEscalada({ build: { atalho: 1 } }); suaVez();
      const me = eu(), outro = G.players.find(p => p !== me);
      me.hand = [carta(3, '3', '♠')]; me.open = [carta(9, '9', '♥'), carta(12, 'Q', '♣')];
      const c = carta(13, 'K'); G.discard.push(c); G.discardPlayGroups.push({ playerId: outro.id, playerName: outro.name, cards: [c] });
      renderGame();
      document.getElementById('btn-pickup-pile').click();
    },
    [['estado', () => !!document.getElementById('esc-escolha') && Mods.opcoesRecolher(G, eu()).some(o => o.acao.atalhoComprar), 'a escolha não oferece comprar'],
      ['toque', '#esc-escolha button'],
      ['estado', () => { $('#esc-escolha button').click(); return eu().hand.length === 3 && G.discard.length > 0 && G.players[G.turnIdx] === eu(); }, 'comprar não completou a mão, recolheu, ou passou a vez']]);

  const clicarEscolha = (i = 0) => { const b = $$('#esc-escolha button')[i]; if (b) b.click(); return !!b; };
  cena('mesa-ladrao', 'Escalada (B1): Mão do Ladrão como botão acima da mão, com os 2 passos (pegar e dar)',
    () => {
      mesaEscalada({ build: { mao_do_ladrao: 2 } }); suaVez();
      const bot = G.players.find(p => p !== eu()); bot.open = [carta(10, '10', '♦'), carta(5, '5', '♣')];
      renderGame();
    },
    [['estado', () => Mods.botoesNaVez(G, eu()).some(b => b.id === 'mao_do_ladrao'), 'a Mão do Ladrão não oferece o botão na sua vez'],
      ['estado', () => { if (!temLayout()) return true; const b = $('.meus-estados [data-poder="mao_do_ladrao"]'); if (!b || $$('#game-menu button').some(x => /Ladrão/.test(x.textContent))) return false; b.click(); return !!$('#esc-escolha'); }, 'o botão não está acima da mão (ou ainda está no menu ⋯), ou tocar não abriu a escolha'],
      ['toque', '#esc-escolha button'],
      ['estado', () => { if (!temLayout()) return true; const antes = eu().hand.length; return clicarEscolha(0) && clicarEscolha(0) && eu().hand.length === antes && eu().hand.some(c => c.val === 10) && G.players[G.turnIdx] === eu(); }, 'a troca não pegou o 10, ou passou a vez']]);

  cena('troca-ousada', 'Escalada (B1): Troca Ousada na preparação, pelo botão acima da mão (qual aberta de um bot, qual fechada sua)',
    () => { mesaEscalada({ build: { troca_ousada: 2 } }); eu().readySwap = false; renderGame(); },
    [['estado', () => G.phase === 'SWAP' && Mods.botoesNaVez(G, eu()).some(b => b.id === 'troca_ousada'), 'a Troca Ousada não oferece o botão na preparação'],
      ['estado', () => { if (!temLayout()) return true; const b = $('.meus-estados [data-poder="troca_ousada"]'); if (!b) return false; b.click(); return clicarEscolha(0) && clicarEscolha(1) && eu().closed[1].espiada; }, 'a aberta do bot não foi para a 2ª fechada']]);

  // Padrão dos botões de poder (2026-12-10): tem o poder mas não vale agora = esmaecido e sem toque; vale = normal
  cena('poderes-apagados', 'Escalada: fora da sua vez, Mão do Ladrão, Atalho, Troca Ousada e um truque ficam esmaecidos e sem toque; na vez, o Ladrão volta ao normal',
    () => {
      mesaEscalada({ build: { mao_do_ladrao: 2, atalho: 1, troca_ousada: 1 } }); suaVez();
      eu().truques = ['fosforo'];
      const bot = G.players.find(p => p !== eu()); bot.open = [carta(10, '10', '♦')];
      G.turnIdx = G.players.indexOf(bot);
      renderGame();
    },
    [['estado', () => ['mao_do_ladrao', 'atalho', 'troca_ousada'].every(id => Mods.poderesComBotao(eu()).includes(id)), 'poderesComBotao não lista os poderes que você tem'],
      ['estado', () => { if (!temLayout()) return true; const bs = $$('#meus-estados-leque [data-poder], #meus-estados-leque [data-truque]'); return bs.length === 4 && bs.every(b => b.disabled && b.classList.contains('apagado')); }, 'fora da vez, algum botão não está esmaecido e sem toque (ou faltou botão)'],
      ['estado', () => { if (!temLayout()) return true; $('#meus-estados-leque [data-poder="mao_do_ladrao"]').click(); return !$('#esc-escolha'); }, 'o botão esmaecido ainda responde ao toque'],
      ['estado', () => { if (!temLayout()) return true; G.turnIdx = G.players.indexOf(eu()); renderGame(); const b = $('#meus-estados-leque [data-poder="mao_do_ladrao"]'); const t = $('#meus-estados-leque [data-poder="troca_ousada"]'); const bs = $$('#meus-estados-leque [data-poder], #meus-estados-leque [data-truque]'); const vale = bs.findIndex(x => x.disabled); return !!b && !b.disabled && !b.classList.contains('apagado') && !!t && t.disabled && bs.slice(vale).every(x => x.disabled); }, 'na sua vez o Ladrão não voltou ao normal, a Troca Ousada (só na preparação) não ficou esmaecida, ou um esmaecido veio antes de um que vale']]);

  // Coroa Gelada (2026-12-10): saiu do menu ⋯; o botão acima da mão arma e acende, e a jogada leva o pedido
  cena('mesa-coroa', 'Escalada: Coroa Gelada como botão acima da mão. Tocar arma (acende); tocar de novo guarda',
    () => { mesaEscalada({ build: {}, reliquias: ['coroa_gelada'] }); suaVez(); renderGame(); },
    [['estado', () => Mods.pedidosNoMenu(eu()).some(p => p.id === 'coroa_gelada' && p.pode), 'a Coroa não oferece o pedido'],
      ['estado', () => { if (!temLayout()) return true; if (!$('.meus-estados [data-poder="coroa_gelada"]')) return false; $('.meus-estados [data-poder="coroa_gelada"]').click(); const b = $('.meus-estados [data-poder="coroa_gelada"]'); return b.getAttribute('aria-pressed') === 'true' && b.classList.contains('armado'); }, 'tocar não armou'],
      ['estado', () => { if (!temLayout()) return true; $('.meus-estados [data-poder="coroa_gelada"]').click(); return $('.meus-estados [data-poder="coroa_gelada"]').getAttribute('aria-pressed') === 'false'; }, 'tocar de novo não guardou']]);

  cena('mesa-vulneravel', 'Escalada (B1): bot Gelado e Desfalcado (Vulnerável) mostrando 2 cartas (Interrogatório II) no assento',
    () => {
      mesaEscalada({ build: { interrogatorio: 2 } }); suaVez(); Ganchos.de(G).aoComecar(G); G.vulneravel = true;
      const bot = G.players.find(p => p !== eu());
      Mods.aplicarEstado(G, bot, 'gelado', {}, null); Mods.aplicarEstado(G, bot, 'desfalcado', {}, null);
      renderGame();
    },
    // O assento exato: o Interrogatório marca também os vizinhos, então há selos em mais de um
    // assento, e o dentroDe compara com o 1º elemento do seletor pai
    [['visivel', '.seat .estado-vulneravel'], ['visivel', '.seat .estado-mostra'], ['toque', '.seat-explica'],
      ['estado', () => { if (!temLayout()) return true; $('.seat-explica').click(); const b = $('#esc-kw-balao'); const ok = !!b && /Vulnerável/.test(b.textContent) && /Gelado/.test(b.textContent); if (b) b.remove(); return ok; }, 'tocar no assento não explicou os estados'],
      ['dentroDe', '.seat[data-seat-id="b1"] .estado-pill', '.seat[data-seat-id="b1"]', 2],
      ['dentroDe', '.seat[data-seat-id="b2"] .estado-pill', '.seat[data-seat-id="b2"]', 2]]);

  // Bloco 4 (2026-12-23): janelas e foco do teclado. Só no navegador: a bancada não tem foco de verdade
  const tecla = (key) => (document.activeElement || document.body).dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  const foco = (sel) => !!(document.activeElement && document.activeElement.matches(sel));
  const noNavegador = (fn) => () => !temLayout() || fn();
  cena('foco-janelas', 'Teclado: painel, confirmação e escolha recebem o foco, fecham no Esc e o devolvem; jogar uma carta mantém o foco na mesa',
    () => { mesaLocal(); suaVez(); },
    [['estado', noNavegador(() => { openBoard('rules'); return foco('#board-overlay [data-overlay-tab="rules"]'); }), 'o painel abriu sem receber o foco'],
      ['estado', noNavegador(() => { tecla('Escape'); return foco('#btn-game-menu') && !$('#board-overlay').classList.contains('show'); }), 'o Esc não fechou o painel ou perdeu o foco'],
      ['estado', noNavegador(() => { askDialog({ text: 'Teste?' }); const entrou = foco('#btn-dialog-yes'); tecla('Escape'); return entrou && $('#modal-dialog').hidden && foco('#btn-game-menu'); }), 'a confirmação não fechou no Esc ou perdeu o foco'],
      ['estado', noNavegador(() => { EscUI.abrirEscolha('Teste', [{ txt: 'Uma', acao: {} }], () => {}); const entrou = foco('#esc-escolha button'); tecla('Escape'); return entrou && !$('#esc-escolha') && foco('#btn-game-menu'); }), 'a escolha não fechou no Esc ou perdeu o foco'],
      ['estado', noNavegador(() => { const c = cartasDaMao().find(x => /pode jogar/.test(x.getAttribute('aria-label'))); if (!c) return false; c.focus(); tecla('Enter'); return foco('.playing-card, #hand-dock'); }), 'jogar uma carta perdeu o foco']]);

  cena('portas', 'Escalada (B2): a escolha da próxima mesa na Encosta (3 antes do boss: naipe, Cálice e Elite); tocar marca, Ir para confirma',
    () => {
      limpar();
      gravarRun({ modo: 'encosta', partida: 9, build: { nove_ardente: 1, eco: 2 },
        portas: { partida: 9, opcoes: [{ tipo: 'naipe', naipe: '♠' }, { tipo: 'calice' }, { tipo: 'elite', elite: 'ilusionista' }] } });
      showView('run'); EscaladaTela.render('run');
    },
    [['visivel', '.esc-porta'], ['estado', () => $$('.esc-porta').length >= 3 && $$('.esc-porta').length % 3 === 0, 'não mostrou as 3 mesas'],
      ['estado', () => $('.esc-confirmar').disabled, 'Ir para já vem liberado sem escolher'],
      ['toque', '.esc-porta'],
      ['estado', () => { $$('.esc-porta')[2].click(); $('.esc-confirmar').click(); return !!$('.esc-porta-escolhida.porta-elite') && !!$('.esc-comecar'); }, 'escolher a Elite não mostrou a mesa escolhida e o botão de jogar']]);

  // Relato de 2026-12-09: na escolha da mesa, a mesa de um naipe mostra o tema, o que pode sair
  // (as suas com o nível que sobem) e a afinidade, que explica no toque sem escolher a mesa
  cena('portas-naipe', 'Escalada (Encosta): a mesa de um naipe mostra o tema, as melhorias que podem sair e a afinidade; tocar na afinidade explica sem escolher a mesa',
    () => {
      limpar();
      gravarRun({ modo: 'encosta', partida: 9, build: { nove_ardente: 1, eco: 2 },
        portas: { partida: 9, opcoes: [{ tipo: 'naipe', naipe: '♠' }, { tipo: 'calice' }, { tipo: 'elite', elite: 'ilusionista' }] } });
      showView('run'); EscaladaTela.render('run');
    },
    [['visivel', '.esc-porta .esc-porta-naipe-info'],
      ['estado', () => /Tema: queimar o monte/.test(textoDe($('.esc-porta-naipe-info'))), 'a mesa de Espadas não diz o tema'],
      ['estado', () => $$('.esc-porta-poder.tem').some(x => /Nove Ardente I→II/.test(textoDe(x))), 'a mesa não mostra a sua melhoria do naipe com o nível que sobe'],
      ['estado', () => $$('.esc-porta-poder').length >= 3, 'a mesa não lista as melhorias que podem sair'],
      ['estado', () => {
        if (!temLayout()) return true;
        const a = $('.esc-porta .esc-selo-afinidade'), porta = a.closest('.esc-porta');
        a.click();
        const b = $('#esc-kw-balao');
        const ok = !!b && /Com 2:/.test(textoDe(b)) && /Com 4:/.test(textoDe(b)) && !porta.classList.contains('esc-marcada') && $('.esc-confirmar').disabled;
        document.body.click();
        return ok;
      }, 'tocar na afinidade não explicou o que ela dá, ou escolheu a mesa'],
      ['estado', () => {
        if (!temLayout()) return true;
        $('.esc-portas-build .esc-afin').click();
        const b = $('#esc-kw-balao'); const ok = !!b && /Afinidade de/.test(textoDe(b));
        document.body.click(); return ok;
      }, 'tocar na afinidade da sua build não explicou o que ela dá'],
      ['estado', () => {
        if (!temLayout()) return true;
        $('.esc-porta-poder.tem').click();
        const b = $('#esc-kw-balao'); const ok = !!b && /Nove Ardente II/.test(textoDe(b)) && $('.esc-confirmar').disabled;
        document.body.click(); return ok;
      }, 'tocar numa melhoria da mesa não explicou o nível que viria, ou escolheu a mesa']]);

  // Relato de 2026-12-08: Cálice com todas as melhorias no III. A mesa avisa que oferece outras
  // melhorias (regra do Cálice: mais uma entra junto), e a sua build aparece embaixo das mesas
  cena('portas-calice-iii', 'Escalada (Encosta): todas as melhorias no III. A Mesa do Cálice avisa que oferece outras melhorias (a de baixo entra junto); a sua build aparece embaixo das mesas',
    () => {
      limpar();
      gravarRun({ modo: 'encosta', partida: 7, build: { nove_ardente: 3, eco: 3 },
        portas: { partida: 7, opcoes: [{ tipo: 'naipe', naipe: '♦' }, { tipo: 'calice' }] } });
      showView('run'); EscaladaTela.render('run');
    },
    [['visivel', '.esc-porta.porta-aviso'], ['visivel', '.esc-portas-build .esc-item'],
      ['estado', () => /outras melhorias/.test(textoDe($('.esc-porta.porta-calice'))), 'a Mesa do Cálice não avisou que oferece outras melhorias'],
      ['estado', () => $$('.esc-portas-build .esc-item').some(x => /Eco/.test(textoDe(x))), 'a build não aparece na escolha da mesa'],
      ['estado', () => {
        const r = gravarRun({ modo: 'encosta', partida: 7, build: { nove_ardente: 3, eco: 3 } });
        gravarRun({ modo: 'encosta', partida: 7, build: r.build, oferta: Escalada.ofertaCalice(r) });
        EscaladaTela.render('run');
        if (!$$('.esc-intro').some(x => /outras/.test(textoDe(x))) || $$('.esc-oferta').length < 2) return false;
        $('.esc-oferta').click();
        return $$('.esc-junto').some(x => /^Entra junto: /.test(textoDe(x)));
      }, 'a oferta do Cálice com tudo no III não ofereceu outras melhorias, ou não disse qual entra junto']]);

  cena('mesa-boss-intencao', 'Escalada (B3): partida de boss na Encosta (Rainha do Gelo): a contagem da intenção no assento dele',
    () => { mesaEscalada({ modo: 'encosta', partida: 10 }); suaVez(); },
    [['visivel', '.seat .estado-intencao'],
      ['estado', () => G.boss && G.intencoes && G.intencoes[G.boss.bossId] && G.intencoes[G.boss.bossId].faltam === 3, 'o boss não tem a intenção com ⏳3'],
      ['dentroDe', '.seat[data-seat-id="b1"] .estado-pill', '.seat[data-seat-id="b1"]', 2]]);

  cena('oferta-pacto', 'Escalada (B3): relíquias depois do boss na Encosta, com um Pacto (borda de brasa, ganho e preço)',
    () => {
      limpar();
      gravarRun({ modo: 'encosta', partida: 5, ofertaReliquias: { partida: 5, boss: 'coveiro',
        opcoes: [{ id: 'pa_do_coveiro', raridade: 'epico', boss: 'coveiro' }, { id: 'pacto_de_sangue', raridade: 'pacto' }, { id: 'catalisador', raridade: 'mitico' }] } });
      showView('run'); EscaladaTela.render('run');
    },
    [['visivel', '.esc-oferta.rar-pacto'], ['visivel', '.esc-oferta-preco'],
      ['dentroDe', '.esc-oferta-preco', '.esc-oferta.rar-pacto', 2]]);

  // 2026-12-08: os truques saíram do menu ⋯ e viraram botões no começo da faixa dos seus efeitos
  cena('mesa-truques', 'Escalada (B3): truques como botões no começo da faixa dos seus efeitos (fora do menu ⋯): o Fósforo queima o monte e a vez continua; a Lixa pergunta qual carta',
    () => { mesaEscalada({ modo: 'encosta', partida: 3, truques: ['fosforo', 'lixa'] }); suaVez(); maoCom(3); G.discard = [carta(6, '6', '♣'), carta(9, '9', '♦')]; renderGame(); },
    [['visivel', '[data-truque="fosforo"]'],
      ['estado', () => !$('#btn-esc-vez-fosforo') && !$('#btn-esc-vez-lixa'), 'os truques ainda estão no menu ⋯'],
      ['estado', () => { const b = $('[data-truque="fosforo"]'); return !!b && b.parentNode.firstChild === b && !b.classList.contains('apagado'); }, 'o truque não é o 1º da faixa, ou está apagado na sua vez'],
      ['estado', () => { $('[data-truque="fosforo"]').click(); return G.discard.length === 0 && G.players[G.turnIdx] === eu() && !eu().truques.includes('fosforo') && !$('[data-truque="fosforo"]'); }, 'o Fósforo não queimou o monte, ou passou a vez'],
      ['estado', () => { const n = eu().hand.length; $('[data-truque="lixa"]').click(); return clicarEscolha(0) && eu().hand.length === n - 1; }, 'a Lixa não queimou a carta escolhida']]);

  cena('inicio-encosta', 'Escalada (B3): o início com a Encosta escolhida: Apostador e melhoria inicial; começar com Seu Amparo dá 4 vidas',
    () => {
      limpar();
      Store.remove(Escalada.chaveRun('encosta'));
      EscaladaTela.escolherModo('encosta');
      showView('escalada'); EscaladaTela.render('escalada');
    },
    [['visivel', '.esc-apostador'],
      ['estado', () => $$('.esc-modo.sel').length > 0 && textoDe($$('.esc-modo.sel')[0]).includes('Encosta'), 'a Encosta não aparece escolhida'],
      ['estado', () => {
        const b = $$('.esc-apostador button.esc-estilo').find(x => textoDe(x).includes('Seu Amparo'));
        if (!b) return false;
        b.click();
        $('.esc-comecar').click();
        const r = JSON.parse(Store.get(Escalada.chaveRun('encosta')) || 'null');
        return !!r && r.modo === 'encosta' && r.apostador === 'seu_amparo' && r.vidas === 4 && Object.keys(r.build).length === 1;
      }, 'começar com Seu Amparo não criou a run da Encosta com 4 vidas e a melhoria inicial']]);

  // Protótipo da tela do mapa (Cume, entrega 0.2): mapa fixo, para o Eduardo aprovar no aparelho.
  // Dá para andar até o boss; "Enfrentar" recomeça o mapa. Não toca na run salva.
  const MAPA_FIXO = { linhas: [
    { pontos: [{ tipo: 'naipe', naipe: '♠', liga: [0, 1] }, { tipo: 'naipe', naipe: '♦', liga: [1, 2] }] },
    { pontos: [{ tipo: 'naipe', naipe: '♥', liga: [0, 1] }, { tipo: 'naipe', naipe: '♣', liga: [0, 1] }, { tipo: 'naipe', naipe: '♠', liga: [0, 1] }] },
    { pontos: [{ tipo: 'bodega', liga: [0, 1] }, { tipo: 'fogueira', liga: [1, 2] }] },
    { pontos: [{ tipo: 'naipe', naipe: '♣', liga: [0] }, { tipo: 'elite', elite: 'agiota', liga: [0, 1] }, { tipo: 'naipe', naipe: '♦', liga: [1] }] },
    { pontos: [{ tipo: 'naipe', naipe: '♥', liga: [0] }, { tipo: 'naipe', naipe: '♠', liga: [0] }] },
    { pontos: [{ tipo: 'fogueira', liga: [0] }] },
    { pontos: [{ tipo: 'boss', boss: 'rainha' }] }
  ] };
  function mapaFixo(inicio) {
    limpar();
    const chave = Escalada.chaveRun('encosta'), antes = Store.get(chave);
    gravarRun({ modo: 'encosta' }); // só para a tela da run abrir
    showView('run');
    if (antes == null) Store.remove(chave); else Store.set(chave, antes);
    let caminho = inicio;
    const box = document.getElementById('esc-run');
    const desenhar = () => {
      box.replaceChildren();
      window.EscUI.blocoMapa(box, { mapa: MAPA_FIXO, caminho, ciclo: 2, vidas: 2, vidasMax: 3, fichas: 85, descanso: 30 },
        (l, i) => { caminho = l === MAPA_FIXO.linhas.length - 1 ? [] : [...caminho, i]; desenhar(); });
    };
    desenhar();
  }
  const irNoMapa = (seletor, k = 0) => { $$(seletor)[k].click(); $('.esc-confirmar').click(); };
  cena('mapa-cume', 'Cume (protótipo): o mapa do ciclo, do começo. Tocar num ponto mostra o que ele dá; Ir para anda até o boss; Enfrentar recomeça',
    () => mapaFixo([]),
    [['visivel', '.esc-mapa'], ['toque', '.esc-mapa-boss'], ['toque', '.esc-ponto'],
      ['estado', () => $$('.esc-ponto.pode').length === 2 && $('.esc-confirmar').disabled, 'o começo não mostra só as 2 mesas da 1ª linha livres'],
      ['estado', () => { $$('.esc-ponto.parada')[0].click(); return $('.esc-confirmar').disabled && /Fogueira/.test(textoDe($('.esc-mapa-info'))); }, 'um ponto de mais adiante não explica, ou deixa ir'],
      ['estado', () => { for (let i = 0; i < 6; i++) irNoMapa('.esc-ponto.pode'); return !!$('.esc-mapa-boss.pode') && $$('.esc-ponto.feito').length === 6; }, 'não dá para andar até o boss'],
      ['estado', () => { irNoMapa('.esc-mapa-boss'); return $$('.esc-ponto.feito').length === 0 && $$('.esc-ponto.pode').length === 2; }, 'Enfrentar não recomeça o mapa']]);
  cena('mapa-cume-meio', 'Cume (protótipo): o mapa no meio do ciclo, com o caminho feito, os pontos livres e os que ficaram de fora',
    () => mapaFixo([0, 1, 1]),
    [['visivel', '.esc-ponto.pode'], ['toque', '.esc-ponto.pode'],
      ['estado', () => $$('.esc-ponto.feito').length === 3 && $$('.esc-ponto.pode').length === 2 && $$('.esc-ponto.fora').length >= 3, 'os pontos feitos, livres e de fora não batem com o caminho'],
      ['estado', () => { const e = $$('.esc-ponto.ponto-elite')[0]; e.click(); return !$('.esc-confirmar').disabled && /Agiota/.test(textoDe($('.esc-confirmar'))); }, 'a Elite não pode ser escolhida']]);

  cena('mesa-elite', 'Escalada (B2): partida da Encosta com a elite (O Agiota): a contagem da intenção no assento dela',
    () => { mesaEscalada({ modo: 'encosta', partida: 7, porta: { tipo: 'elite', elite: 'agiota' } }); suaVez(); },
    [['visivel', '.seat .estado-intencao'],
      ['estado', () => G.elite && G.intencoes && G.intencoes[G.elite.eliteId].faltam === 3, 'a partida não tem a elite com ⏳3'],
      // a elite é o último bot (b2 na partida 7): o dentroDe compara com um assento só
      ['dentroDe', '.seat[data-seat-id="b2"] .estado-pill', '.seat[data-seat-id="b2"]', 2]]);

  cena('oferta-primeira', 'Escalada: a 1ª oferta, sem melhorias ainda (relato de 2026-12-02: aparecia "nullnull")',
    () => { limpar(); gravarRun({ oferta: true }); showView('run'); EscaladaTela.render('run'); },
    [['visivel', '.esc-confirmar'], ['toque', '.esc-oferta'], ['estado', () => !$('.esc-build'), 'mostra a lista de melhorias ativas sem nenhuma']]);

  cena('folha-poderes', 'Escalada: aba Poderes aberta como folha; a alça recebe o toque (para arrastar)',
    () => { mesaEscalada({ build: { eco: 1 } }); suaVez(); openBoard('powers'); },
    [['estado', () => document.getElementById('board-overlay').classList.contains('show') || document.getElementById('board-overlay').classList.contains('docked'), 'a folha não abriu'],
      ['toque', '#board-overlay.show .sheet-grab']]);

  cena('poderes-uso-extra', 'Escalada (B1): a aba Poderes diz de onde vem o +1 uso (Catalisador e afinidade de ♠)',
    () => {
      // a mesa da Encosta ainda não monta (faltam os traços novos): a aba é desenhada da tela da run
      limpar();
      gravarRun({ modo: 'encosta', build: { nove_ardente: 1, trinca_fatal: 1, mao_enxuta: 1, cinzas: 1 }, reliquias: ['catalisador'] });
      showView('run'); EscaladaTela.render('run');
      EscaladaTela.renderPoderes(document.getElementById('overlay-powers'));
    },
    [['estado', () => textoDe(document.getElementById('overlay-powers')).includes('O Catalisador e a afinidade de ♠ dão +2 usos.'), 'a aba Poderes não diz as duas fontes do +1 uso']]);

  /* Medir o som no próprio aparelho (relato do Android, 2026-12-02): o celular só libera o
     áudio depois de um toque, por isso a medição começa no botão. Nada sai no alto-falante:
     SoundEngine.medirSessao mede pelo caminho de sempre (mestre e limitador) num medidor. */
  function painelSom() {
    const box = document.createElement('div');
    box.id = 'cena-som';
    const st = { position: 'fixed', inset: '12px 12px auto 12px', 'z-index': '9998', padding: '12px', 'border-radius': '12px',
      background: '#1d140c', color: '#f3ead7', font: '14px/1.4 system-ui, sans-serif', 'max-height': '80vh', overflow: 'auto' };
    Object.entries(st).forEach(([k, v]) => box.style.setProperty(k, v));
    const titulo = document.createElement('b'); titulo.textContent = 'Volume dos efeitos ao longo de uma partida';
    const info = document.createElement('p'); info.textContent = 'Toca cada efeito, depois 400 sons seguidos (uma partida acelerada) e mede de novo. Leva cerca de 1 minuto e não sai som.';
    const botao = document.createElement('button'); botao.type = 'button'; botao.id = 'cena-som-medir'; botao.textContent = 'Medir o som';
    Object.entries({ padding: '10px 16px', font: '700 15px system-ui', 'border-radius': '8px', border: '0', background: '#e9b864', color: '#1a120a' })
      .forEach(([k, v]) => botao.style.setProperty(k, v));
    const saida = document.createElement('pre'); saida.id = 'cena-som-resultado';
    saida.style.setProperty('white-space', 'pre-wrap'); saida.style.setProperty('font', '12px/1.35 ui-monospace, monospace');
    botao.addEventListener('click', async () => {
      botao.disabled = true;
      const r = await SoundEngine.medirSessao({ aoAndar: (t) => { saida.textContent = t; } });
      window.SOM_MEDICAO = r;
      saida.textContent = r.erro ? r.erro : [
        r.queda ? '✘ O VOLUME CAIU durante a partida' : '✔ Volume estável durante a partida',
        `variação média: ${r.variacaoMedia_dB} dB · diferença entre efeitos: ${r.espalhamento_dB} dB`,
        `sons ligados agora: ${r.estado.vozes} · volume geral reposto: ${r.estado.correcoes}x · áudio: ${r.estado.estado}, ${r.estado.taxa} Hz`,
        `áudio levou ${r.inicioAudio_ms} ms para ligar · saída mantida acordada: ${r.estado.acordado ? 'sim' : 'não'}`,
        '', 'efeito          começo   fim   variação',
        ...r.porEfeito.map(x => `${x.efeito.padEnd(14)} ${String(x.inicio_dB).padStart(6)} ${String(x.fim_dB).padStart(6)} ${String(x.variacao_dB).padStart(6)}`),
        '', 'Tire um print desta tela (o resultado também vai para o log: Ajustes → Baixar log).'
      ].join('\n');
      botao.disabled = false;
    });
    box.append(titulo, info, botao, saida);
    document.body.appendChild(box);
  }
  cena('som-volume', 'Som: mede o volume de cada efeito antes e depois de uma partida acelerada, no próprio aparelho (botão Medir o som; relato do Android, 2026-12-02)',
    () => { limpar(); showView('home'); painelSom(); },
    [['visivel', '#cena-som-medir']]);

  /* ---- Na página: ?cena=nome ---------------------------------------------------------- */
  function selo(res) {
    const b = document.createElement('div');
    b.id = 'cena-selo';
    b.setAttribute('role', 'status');
    b.textContent = `${res.ok ? '✔' : '✘'} cena ${res.cena}` + (res.ok ? '' : ': ' + res.resultados.filter(r => !r.ok).map(r => r.motivo).join(' | '));
    const st = { position: 'fixed', left: '8px', right: '8px', bottom: '8px', 'z-index': '9999', padding: '8px 10px', 'border-radius': '10px',
      font: '700 13px/1.3 system-ui, sans-serif', color: '#fff', background: res.ok ? '#166534' : '#991b1b', 'pointer-events': 'none' };
    Object.entries(st).forEach(([k, v]) => b.style.setProperty(k, v));
    document.body.appendChild(b);
    // tudo certo: sai sozinho, para não cobrir os botões de baixo de quem confere no celular
    if (res.ok) setTimeout(() => b.remove(), 4000);
  }
  async function pelaUrl() {
    const nome = new URLSearchParams(location.search).get('cena');
    if (!nome) return null;
    let res;
    try {
      montar(nome);
      await new Promise(r => setTimeout(r, 600)); // animações de entrada e medidas
      res = conferir(nome);
    } catch (e) {
      res = { cena: nome, ok: false, resultados: [{ confere: 'montar', ok: false, motivo: e.message }] };
    }
    window.CENA = res;
    selo(res);
    try { if (window.parent !== window) window.parent.postMessage({ tipo: 'cena', ...res, largura: innerWidth, altura: innerHeight }, location.origin); } catch (e) {}
    return res;
  }

  return { lista: () => [...REG.values()].map(({ nome, descricao }) => ({ nome, descricao })), montar, conferir, pelaUrl, temLayout, CONFERE };
})();
