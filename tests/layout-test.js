// Teste de layout: confere em vários tamanhos de tela se algo fica cortado, sobreposto ou fora da tela.
// Use numa aba do jogo que não seja a sua (desliga a gravação no armazenamento da aba).
(() => {
  // Nada desta aba grava no armazenamento do navegador (dados do usuário intactos)
  const sp = Storage.prototype;
  if (!sp.__orig) sp.__orig = { set: sp.setItem, rem: sp.removeItem };
  sp.setItem = function (k, v) { if (this === window.sessionStorage) return sp.__orig.set.call(this, k, v); };
  sp.removeItem = function (k) { if (this === window.sessionStorage) return sp.__orig.rem.call(this, k); };
  sp.clear = function () {};
  SoundEngine.init = () => {};
  // Mede a mesa parada: animações e transições desligadas só nesta aba (tests/sem-animacao.css)
  if (!document.getElementById('sem-animacao')) {
    const l = document.createElement('link');
    l.id = 'sem-animacao'; l.rel = 'stylesheet'; l.href = 'tests/sem-animacao.css';
    document.head.appendChild(l);
  }
  const wait = (ms) => new Promise(r => setTimeout(r, ms));
  const R = (e) => e.getBoundingClientRect();
  const inside = (a, b, t = 0.5) => a.left >= b.left - t && a.right <= b.right + t && a.top >= b.top - t && a.bottom <= b.bottom + t;
  const ov = (a, b, t = 4) => { const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left), oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top); return ox > t && oy > t ? Math.round(ox) + 'x' + Math.round(oy) : null; };
  const fits = (e) => !e || !e.offsetWidth || (e.scrollWidth <= e.clientWidth + 1 && e.scrollHeight <= e.clientHeight + 1);

  window.__start = async (n, decks = '1') => {
    if (document.getElementById('screen-game').classList.contains('active')) { document.getElementById('btn-leave').click(); await wait(300); }
    document.getElementById('sel-decks').value = decks; document.getElementById('sel-decks').dispatchEvent(new Event('change'));
    if (decks === '2') { document.getElementById('chk-pjoker').checked = true; document.getElementById('sel-jokers').value = '4'; }
    document.getElementById('chk-sim-bots').checked = false;
    while (lobbySlots.length > n) lobbySlots.pop(); renderLobbySlots();
    for (let i = 0; i < 6 && lobbySlots.length < n; i++) document.getElementById('btn-add-bot')?.click();
    document.getElementById('btn-start-match').click(); await wait(700); document.getElementById('btn-ready-swap').click();
    for (let i = 0; i < 30 && G.phase !== 'PLAY'; i++) { const m = document.getElementById('modal-speed'); if (getComputedStyle(m).display !== 'none') document.getElementById('btn-speed-tap').click(); await wait(120); }
    clearTimeout(aiTimeout);
  };

  // Pior caso de textos + mão grande (e opcionalmente tudo na mão)
  window.__worst = (all = false) => {
    const me = G.players.find(p => p.id === myPlayerId); G.turnIdx = G.players.indexOf(me); G.turnCounter = (G.turnCounter || 0) + 7; G.openingVal = null;
    const bot = G.players.find(p => p.type === 'bot'); G.pickupStamp = Date.now() + 1; G.lastPickupBy = bot.id;
    if (all === true) { const pool = [...G.deck, ...G.discard]; G.players.forEach(p => { if (p !== me) { pool.push(...p.hand); p.hand = []; } }); G.deck = []; me.hand.push(...pool); }
    else if (all === 'fan') { for (let i = 0; i < 5; i++) me.hand.push({ ...G.deck[i + 1], id: 'hh' + i }); } // 8 cartas: leque, sem virar fileira
    else { for (let i = 0; i < 12; i++) me.hand.push({ ...G.deck[i + 1], id: 'hh' + i }); }
    G.discard = [{ ...me.hand[0], id: 'zz', val: 13, label: 'K', isJoker: false }];
    G.discardPlayGroups = [{ playerName: 'Madame Lola (Médio)', cards: G.discard.slice() }];
    G.bannerText = G.players[1].name + ' revelou 10♥ inválido e recolheu tudo!';
    // uma carta repetida selecionada: o botão "+ iguais" aparece no cabeçalho da mão
    const dup = me.hand.find(c => me.hand.some(d => d !== c && d.val === c.val));
    selectedHandIds.clear(); selectedOpenIds.clear(); if (dup) selectedHandIds.add(dup.id);
    renderGame(); refreshSpecialReactions();
  };

  // Mesa nova (fase 1): blocos de altura fixa — painel de vez, fileira de adversários, mesa,
  // sua área (leque ou resumo) e botões; reações numa coluna ao lado.
  window.__check = () => {
    // Os voos do FLIP (leque ↔ fileira, tamanho das cartas da mesa; js/jogo/60-desenho.js) vão
    // para o fim: aqui se mede a disposição parada, não o meio do voo
    if (document.getAnimations) document.getAnimations().filter(a => !(window.CSSAnimation && a instanceof CSSAnimation) && !(window.CSSTransition && a instanceof CSSTransition)).forEach(a => a.finish());
    const vw = innerWidth, vh = innerHeight, out = [];
    const inV = (e, name) => { const r = R(e); if (!r.width) return; if (r.left < -0.5 || r.right > vw + 0.5 || r.top < -0.5 || r.bottom > vh + 0.5) out.push(name + ' fora da tela'); };
    if (document.documentElement.scrollWidth > vw) out.push('página rola na horizontal');
    // reações: dentro da tela, texto inteiro e não cobertas por nada
    const rb = [...document.querySelectorAll('#reaction-bar .react-btn')];
    rb.forEach((b, i) => {
      inV(b, 'reação ' + i); if (!fits(b)) out.push('reação ' + i + ' não cabe');
      const r = R(b); const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (!top || !(top === b || b.contains(top))) out.push('reação ' + i + ' coberta');
    });
    const react = R(document.getElementById('reaction-bar'));
    if (rb.some(b => !inside(R(b), react, 1))) out.push('reação fora da coluna');
    // painel de vez
    document.querySelectorAll('.top-bar > *, .top-actions > *').forEach((b, i) => inV(b, 'topo ' + i));
    if (!fits(document.getElementById('lbl-Constraint'))) out.push('painel: linha de baixo não cabe');
    // nada do painel sai da caixa dele (nome de quem joga, linha de baixo, relógio, ⋯)
    const hudR = R(document.querySelector('#screen-game .hud'));
    document.querySelectorAll('#screen-game .hud-main > *, #lbl-clock, #btn-game-menu, #lbl-direction').forEach(e => { if (e.offsetWidth && !inside(R(e), hudR, 1)) out.push('painel: ' + (e.id || e.className) + ' sai da caixa'); });
    if (!fits(document.getElementById('lbl-turn-who'))) out.push('painel: nome de quem joga cortado');
    // adversários: uma fileira, dentro da sua faixa, sem se encostar
    const opp = R(document.getElementById('opponents-area'));
    const seats = [...document.querySelectorAll('.seat')];
    seats.forEach((b, i) => { inV(b, 'assento ' + i); if (!inside(R(b), opp, 1)) out.push('assento ' + i + ' fora da fileira'); });
    for (let i = 0; i < seats.length; i++) for (let j = i + 1; j < seats.length; j++) { const o = ov(R(seats[i]), R(seats[j]), 2); if (o) out.push('assentos ' + i + '/' + j + ' sobrepostos ' + o); }
    document.querySelectorAll('.seat .opp-mini-table').forEach((m, i) => { if (!inside(R(m), R(m.closest('.seat')), 1)) out.push('cartas do assento ' + i + ' transbordam'); });
    // mesa: montes, rótulos, regra e narração dentro do feltro, sem se encostar
    const felt = R(document.getElementById('center-drop-zone'));
    const piles = ['#draw-pile-visual', '#discard-pile-visual', '#burned-pile-visual'].map(s => R(document.querySelector(s)));
    piles.forEach((p, j) => { if (!inside(p, felt, 2)) out.push('pilha ' + j + ' fora do feltro'); });
    if (ov(felt, opp, 1)) out.push('feltro encosta nos adversários');
    const labels = [...document.querySelectorAll('.pile-label')].map(R);
    labels.forEach((l, i) => { if (!inside(l, felt, 2)) out.push('rótulo pilha ' + i + ' fora do feltro'); });
    for (let i = 0; i < labels.length - 1; i++) if (labels[i].right > labels[i + 1].left - 1) out.push('rótulos ' + i + '/' + (i + 1) + ' encostam');
    const tg = [...document.querySelectorAll('.discard-play-tag')]; tg.forEach(t => { if (!inside(R(t), felt, 2)) out.push('selo do monte fora do feltro'); });
    const banner = document.getElementById('status-banner');
    if (!fits(banner)) out.push('narração não cabe');
    if (!inside(R(banner), felt, 2)) out.push('narração fora do feltro');
    const flag = document.getElementById('lbl-rule-flag');
    if (!flag.hidden && (!inside(R(flag), felt, 2) || !fits(flag))) out.push('regra ativa não cabe');
    piles.forEach((p, j) => { if (ov(p, R(banner), 1)) out.push('narração encosta na pilha ' + j); if (!flag.hidden && ov(p, R(flag), 1)) out.push('regra encosta na pilha ' + j); });
    // botões
    document.querySelectorAll('.action-bar .btn').forEach(b => { if (b.offsetWidth) { inV(b, b.id); if (!fits(b)) out.push(b.id + ' não cabe'); } });
    // sua área: na sua vez, leque; cartas e cartas da mesa dentro dela, nada por cima dos botões
    const zoneEl = document.getElementById('player-zone'), Z = R(zoneEl);
    inV(zoneEl, 'zona do jogador');
    if (ov(Z, felt, 1)) out.push('sua área encosta no feltro');
    if (!zoneEl.classList.contains('hand-open')) out.push('leque não abriu na vez');
    const act = R(document.querySelector('.action-bar'));
    const cards = [...document.querySelectorAll('#my-hand-cards .playing-card')];
    const S = R(document.getElementById('my-hand-cards'));
    const dense = document.getElementById('my-hand-cards').classList.contains('hand-dense');
    // fileira densa: as cartas fora da faixa visível ficam cortadas pela rolagem (confere a faixa)
    if (dense) { if (!inside(S, Z, 1)) out.push('fileira da mão passa da área'); if (ov(S, act, 1)) out.push('fileira da mão encosta nos botões'); }
    // leque: cada carta inteira dentro da sua área (as das pontas giram e caem um pouco)
    else cards.forEach(c => { const r = R(c); if (!inside(r, Z, 1)) out.push('carta do leque sai da área'); if (ov(r, act, 1)) out.push('carta encosta nos botões'); });
    // na fileira e no leque, cada carta fica por cima da vizinha da esquerda (nunca o contrário)
    for (let i = 1; i < cards.length; i++) {
      const a = R(cards[i - 1]), b = R(cards[i]);
      if (b.left >= a.right) continue;
      const x = (b.left + a.right) / 2, y = b.top + b.height * 0.6;
      if (x < S.left || x > S.right || x < 0 || x > vw) continue;
      const top = document.elementFromPoint(x, y);
      if (top && cards[i - 1].contains(top)) { out.push('carta cobre a vizinha da direita'); break; }
    }
    const lt = document.getElementById('layer-table-slot'); [...lt.querySelectorAll('.playing-card')].forEach(c => { if (!inside(R(c), Z, 1)) out.push('carta da mesa cortada'); });
    const toggle = document.getElementById('btn-hand-close');
    if (!toggle.hidden && !inside(R(toggle), Z, 1)) out.push('botão resumo fora da área');
    if (!toggle.hidden) cards.forEach(c => { if (ov(R(c), R(toggle), 2)) out.push('carta embaixo do botão resumo'); });
    if (!fits(document.querySelector('.hand-layer-head'))) out.push('cabeçalho da mão não cabe');
    const meP = G.players.find(p => p.id === myPlayerId);
    const temRepetida = meP && meP.hand.some(c => meP.hand.some(d => d !== c && d.val === c.val));
    if (temRepetida && document.getElementById('btn-select-same').hidden) out.push('+ iguais não apareceu');
    // resumo: mesmo espaço, todas as cartas agrupadas cabendo
    const before = [felt, Z, act].map(r => [r.top, r.height].map(Math.round).join()).join('|');
    setHandOpen(false);
    const dock = R(document.getElementById('hand-dock'));
    document.querySelectorAll('#dock-fan .sum-grp').forEach(c => { if (!inside(R(c), dock, 1)) out.push('resumo transborda'); });
    const lab = document.getElementById('dock-label'); if (!fits(lab) || !inside(R(lab), dock)) out.push('contador da mão não cabe');
    const after = [R(document.getElementById('center-drop-zone')), R(zoneEl), R(document.querySelector('.action-bar'))].map(r => [r.top, r.height].map(Math.round).join()).join('|');
    if (before !== after) out.push('trocar leque/resumo mexe na mesa');
    setHandOpen(true);
    // Tamanhos mínimos: texto visível ≥ 11 px e botões ≥ 44×44 px na mesa
    out.push(...__sizes());
    const compact = document.getElementById('opponents-area').classList.contains('seats-compact');
    const land = LANDSCAPE_MQ.matches ? ' deitado' : '';
    return vw + 'x' + vh + ' ' + G.players.length + 'j' + (G.rules.decks === 2 ? ' 2bar' : '') + (compact ? ' (compacto)' : '') + land + ': ' + (out.length ? [...new Set(out)].join('; ') : 'OK');
  };

  // Texto ≥ 11 px e alvos de toque ≥ 44 px em tudo o que está visível na mesa (menu ⋯ aberto incluso).
  // Usa o tamanho de layout (offsetWidth/Height), que não muda durante animações de escala.
  window.__sizes = () => {
    const out = [], scr = document.getElementById('screen-game');
    const menuBtn = document.getElementById('btn-game-menu'), menu = document.getElementById('game-menu');
    const wasOpen = !menu.hidden; if (!wasOpen) menuBtn.click();
    const vw = innerWidth, vh = innerHeight;
    menu.querySelectorAll('.menu-item').forEach(b => { if (!b.offsetWidth) return; const r = R(b); if (r.left < -0.5 || r.right > vw + 0.5 || r.bottom > vh + 0.5) out.push('menu ⋯ fora da tela'); });
    const tw = document.createTreeWalker(scr, NodeFilter.SHOW_TEXT); let n;
    while ((n = tw.nextNode())) {
      if (!n.textContent.trim()) continue;
      const e = n.parentElement; if (!e.getClientRects().length || getComputedStyle(e).visibility === 'hidden') continue;
      const fs = parseFloat(getComputedStyle(e).fontSize);
      if (fs < 10.95) out.push('texto ' + (e.id || e.className || e.tagName.toLowerCase()) + ' com ' + fs.toFixed(1) + 'px');
    }
    scr.querySelectorAll('button, .hand-dock').forEach(b => {
      if (!b.offsetWidth || getComputedStyle(b).visibility === 'hidden') return;
      if (b.offsetWidth < 44 || b.offsetHeight < 44) out.push((b.id || b.className.split(' ')[0]) + ' com ' + b.offsetWidth + '×' + b.offsetHeight + 'px');
    });
    if (!wasOpen) menuBtn.click();
    if (!menu.hidden) out.push('menu ⋯ não fecha');
    return out;
  };

  window.__run = async () => {
    const res = [];
    for (const [n, d, all] of [[3, '1', false], [4, '1', 'fan'], [4, '1', false], [6, '1', false], [4, '2', true], [6, '2', true]]) {
      await __start(n, d); __worst(all); await wait(250); res.push(__check());
    }
    return res;
  };

  // Mede deslocamentos de layout durante uma partida jogada automaticamente
  window.__shift = async (ms = 30000) => {
    await __start(4);
    const auto = setInterval(() => { if (!G) return; const m = document.getElementById('modal-speed'); if (getComputedStyle(m).display !== 'none') document.getElementById('btn-speed-tap').click(); if (G.phase === 'PLAY' && G.players[G.turnIdx].id === myPlayerId) { const a = AIEngine.decideTurnAction(G, G.turnIdx); if (a) executePlayerAction(myPlayerId, a); } }, 700);
    scheduleBotIfNeeded();
    const sel = ['.top-bar', '#opponents-area', '#table-area', '.piles-row', '#draw-pile-visual', '#discard-pile-visual', '#burned-pile-visual', '.felt-toast', '#reaction-bar', '#player-zone', '#hand-dock', '.action-bar'];
    const geo = {}, chg = {};
    const lay = e => { let x = 0, y = 0, n = e; while (n) { x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent; } return [x, y, e.offsetWidth, e.offsetHeight].join(','); };
    const samp = setInterval(() => { try { for (const s of sel) { const e = document.querySelector(s); if (!e) continue; const k = lay(e); if (geo[s] && geo[s] !== k) (chg[s] ||= []).push(geo[s] + ' → ' + k + ' @t' + G.turnCounter); geo[s] = k; } document.querySelectorAll('#reaction-bar .react-btn').forEach((b, i) => { const k = b.offsetTop + ':' + b.offsetHeight + ':' + b.offsetWidth; const s = 'reação' + i; if (geo[s] && geo[s] !== k) (chg[s] ||= []).push(geo[s] + '→' + k); geo[s] = k; }); } catch (e) {} }, 40);
    await wait(ms); clearInterval(auto); clearInterval(samp);
    return Object.fromEntries(Object.entries(chg).map(([k, v]) => [k, v.length + ' | ' + v.slice(0, 2).join(' ; ')]));
  };
  // Telas de entrada (Início, Convite, Sala, Placar, Ajustes) no tamanho atual da janela:
  // nada fora da tela na horizontal, sem rolagem lateral, textos inteiros e alvos de toque
  // principais com pelo menos 44 px de altura.
  window.__lobby = async () => {
    if (document.getElementById('screen-game').classList.contains('active')) { document.getElementById('btn-leave').click(); await wait(300); }
    const vw = innerWidth, out = [];
    const views = ['home', 'invite', 'room', 'board', 'settings'];
    for (const v of views) {
      showView(v, { push: false });
      if (v === 'room') { document.getElementById('box-rules').style.display = 'flex'; }
      await wait(60);
      const view = document.getElementById('view-' + v);
      const probs = [];
      if (document.documentElement.scrollWidth > vw) probs.push('página rola na horizontal');
      view.querySelectorAll('button, input, select, label, h2, small, b, li, p').forEach(e => {
        if (!e.offsetWidth) return;
        const r = R(e);
        if (r.left < -0.5 || r.right > vw + 0.5) probs.push((e.id || e.tagName.toLowerCase()) + ' fora da tela');
      });
      view.querySelectorAll('.hero-btn, .link-btn, .preset-main, .preset-icon, .btn-big, .room-banner').forEach(e => {
        if (e.offsetWidth && e.offsetHeight < 44) probs.push((e.id || e.className.split(' ')[0]) + ' com ' + e.offsetHeight + 'px de altura');
        if (e.offsetWidth && e.scrollWidth > e.clientWidth + 1) probs.push((e.id || e.className.split(' ')[0]) + ' texto não cabe');
      });
      document.querySelectorAll('#screen-lobby .brand-header .icon-btn').forEach(e => {
        if (e.offsetWidth && (e.offsetWidth < 44 || e.offsetHeight < 44)) probs.push((e.id || 'icon-btn') + ' menor que 44px');
      });
      const head = document.querySelector('#screen-lobby .brand-header');
      if (head.scrollWidth > head.clientWidth + 1) probs.push('cabeçalho não cabe');
      out.push(v + ': ' + (probs.length ? [...new Set(probs)].join('; ') : 'OK'));
      if (v === 'room') { document.getElementById('box-rules').style.display = 'none'; }
    }
    showView('home', { push: false });
    return vw + 'x' + innerHeight + ' → ' + out.join(' | ');
  };

  window.__testReady = true;
})();
