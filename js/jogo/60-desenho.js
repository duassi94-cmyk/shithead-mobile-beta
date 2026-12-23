'use strict';
/* js/jogo/60-desenho.js · DESENHO DA MESA
   renderGame: painel de vez, adversários, monte, sua área (leque, resumo, cartas da mesa), botões, fim de partida.
   Onde mexer: o que aparece na mesa. As peças visuais ficam em js/mesa/componentes.js.
   Script clássico (não é módulo): divide o escopo global com os outros arquivos de js/jogo/,
   carregados em ordem pela js/ponte.js (veja a lista JOGO lá). Usa as globais que a ponte
   publica (Core, Mods, Mesa, AppConfig...). Comandos que rodam ao carregar só podem usar o
   que já foi definido neste arquivo ou nos anteriores. */
    /* ==========================================================================
       11. RENDERIZAÇÃO: MESA REDONDA, PILHAS 3D, PLACAR E FIM DE JOGO
       Aqui se calcula o que mostrar; faixa de ordem, assentos, monte, queimadas, mão,
       miniatura e suas cartas da mesa são desenhados pelos componentes de
       js/mesa/componentes.js (Preact + htm), que só mexem no que mudou.
       ========================================================================== */
    // 💀 -X ao lado de cada jogador: derrotas nesta sessão da sala
    function scoreFor(player) {
      if (!player) return '';
      const map = isHost ? sessionLossesForTable() : ((G && G.sessionLosses) || {});
      const v = map[player.id] || 0;
      return v > 0 ? `💀 -${v}` : '';
    }

    // Painel de vez (topo da mesa): de quem é a vez. A linha de baixo (o que dá para jogar
    // ou quem vem depois) é montada no renderGame, junto com a regra ativa.
    function renderTurnSequenceBar(meIdx, spectator) {
      if (!G) return;
      const who = document.getElementById('lbl-turn-who');
      let txt = 'Preparação', mine = false;
      if (G.phase === 'SWAP') txt = 'Troca de cartas';
      else if (G.phase === 'SPEED_TIE') txt = 'Empate!';
      else if (G.phase === 'GAMEOVER') txt = 'Fim da partida';
      else if (G.phase === 'PLAY') {
        const p = G.players[G.turnIdx];
        mine = !spectator && G.turnIdx === meIdx;
        txt = mine ? 'Sua vez' : (p ? seatName(p) : '');
      }
      if (who.textContent !== txt) who.textContent = txt;
      who.classList.toggle('hud-mine', mine);
      document.querySelector('#screen-game .hud').classList.toggle('hud-turn-mine', mine);
    }
    // Nome curto na mesa (bots sem o nível)
    function seatName(p) {
      return p.type === 'bot' ? p.name.replace(/\s*\((Fácil|Médio|Difícil)\)\s*$/, '') : p.name;
    }

    function renderSeats(myIdx, nextIdx) {
      const oppArea = document.getElementById('opponents-area');
      const total = G.players.length;
      // Fileira de altura fixa: menos adversários = lugares mais largos; 5 adversários = versão compacta
      const opp = total - 1;
      oppArea.dataset.n = String(opp);
      oppArea.classList.toggle('seats-compact', opp >= 5);
      const seats = [];
      for (let offset = 1; offset < total; offset++) {
        // Da esquerda para a direita, na ordem de jogada a partir de você
        const idx = (myIdx + offset) % total;
        const p = G.players[idx];
        const turn = G.turnIdx === idx && G.phase === 'PLAY';
        const next = nextIdx === idx && G.phase === 'PLAY' && idx !== G.turnIdx;
        seats.push({
          id: p.id, turn, next, escaped: !!p.escaped,
          avatar: p.avatar || AvatarModule.getDefaultAvatar(p.type, p.persona),
          score: scoreFor(p),
          handCount: p.hand.length,
          estados: G.escalada && window.EscaladaTela ? EscaladaTela.estadosDoAssento(p) : null,
          fullName: p.name,
          name: seatName(p),
          status: p.escaped ? '✔ Salvo!' : (p.disconnected && p.type === 'human' ? (turn ? 'caiu · esperando' : 'caiu')
            : (turn ? 'jogando…' : (next ? 'próximo' : ''))),
          slots: [0, 1, 2].map(i => {
            const o = p.open[i];
            if (o) return { kind: 'open', red: !!o.isRed, suit: o.isJoker ? '' : o.suit, label: o.isJoker ? '★' : o.label, spoken: Mesa.cardSpoken(o) };
            return { kind: p.closed[i] ? 'closed' : 'empty' };
          })
        });
      }
      Mesa.seats(oppArea, seats);
    }

    function renderDrawPile() {
      const stack = document.getElementById('draw-pile-visual');
      const top = stack.querySelector('.deck-top');
      const n = G.deck.length;
      document.getElementById('lbl-deck-count').textContent = n;
      document.getElementById('lbl-deck-badge').textContent = n;
      stack.classList.toggle('empty', n === 0);
      // Espessura 3D: uma "lâmina" de borda para cada ~4 cartas (máx. 10)
      const layers = Math.min(10, Math.ceil(n / 4));
      const shadows = [];
      for (let i = 1; i <= layers; i++) {
        shadows.push(`${i * 0.6}px ${i * 1.1}px 0 ${i % 2 ? '#e2e8f0' : '#94a3b8'}`);
      }
      shadows.push(`${layers * 0.6 + 2}px ${layers * 1.1 + 4}px 8px rgba(0,0,0,0.55)`);
      top.style.boxShadow = shadows.join(', ');
      top.style.transform = `translate(${-layers * 0.6}px, ${-layers * 1.1}px)`;
    }

    function renderBurnedPile() {
      const n = G.burnedCount || 0;
      document.getElementById('lbl-burned-badge').textContent = n;
      const items = [];
      for (let i = 0, layers = Math.min(6, Math.ceil(n / 4)); i < layers; i++) {
        const j = cardJitter({ id: 'burn' + i });
        items.push({ key: 'burn' + i, card: null, style: { transform: `translate(${(j * 6 - 3).toFixed(1)}px, ${-i * 1.5}px) rotate(${(j * 30 - 15).toFixed(1)}deg)` } });
      }
      Mesa.pile(document.getElementById('burned-pile-visual'), items, []);
    }

    let wasPileTense = false;
    function renderDiscardPileMessy() {
      const discardEl = document.getElementById('discard-pile-visual');
      const totalCards = G.discard.length;
      const badge = document.getElementById('lbl-discard-badge');
      badge.textContent = `Monte ${totalCards}`;
      // Tensão: a partir do limite, o feltro pulsa em vermelho e acelera conforme o monte cresce
      const limit = bigPileThreshold();
      const tense = totalCards >= limit && G.phase === 'PLAY';
      const tension = tense ? Math.min(1, (totalCards - limit) / limit) : 0;
      const felt = document.getElementById('center-drop-zone');
      felt.classList.toggle('pile-tension', tense);
      felt.style.setProperty('--tension', tension.toFixed(2));
      discardEl.classList.toggle('pile-tension', tense);
      discardEl.style.setProperty('--tension', tension.toFixed(2));
      badge.classList.toggle('pile-hot', tense);
      if (tense) badge.textContent = `🔥 Monte ${totalCards} 🔥`;
      if (tense && !wasPileTense && !turboMode) SoundEngine.heartbeat();
      wasPileTense = tense;
      const items = [], tags = [];
      if (totalCards > 0) {
        const groups = G.discardPlayGroups && G.discardPlayGroups.length > 0
          ? G.discardPlayGroups
          : [{ playerName: '', cards: G.discard.slice(-2) }];
        const lastGroup = groups[groups.length - 1];
        const penultimateGroup = groups.length >= 2 ? groups[groups.length - 2] : null;
        const visibleCount = lastGroup.cards.length + (penultimateGroup ? penultimateGroup.cards.length : 0);
        const olderCards = G.discard.slice(0, Math.max(0, totalCards - visibleCount));

        // Base volumosa: as cartas soterradas formam um bolo bagunçado (estável entre renders)
        const step = Math.max(1, Math.ceil(olderCards.length / 9));
        let layer = 0;
        for (let i = 0; i < olderCards.length; i += step) {
          const c = olderCards[i];
          const jx = cardJitter(c, 'x') * 16 - 8;
          const jr = cardJitter(c, 'r') * 50 - 25;
          items.push({ key: 'b' + c.id, card: c, power: powerIcon(c), cls: 'pile-body',
            style: { transform: `translate(${jx.toFixed(1)}px, ${(4 - layer * 0.8).toFixed(1)}px) rotate(${jr.toFixed(1)}deg) scale(0.96)` } });
          layer++;
        }
        // Penúltima jogada (à esquerda, levemente escurecida)
        if (penultimateGroup) {
          penultimateGroup.cards.forEach((c, idx) => {
            const angle = -16 + idx * 7 + cardJitter(c, 'p') * 6;
            items.push({ key: 'p' + c.id, card: c, power: powerIcon(c),
              style: { transform: `translate(${-20 + idx * 9}px, ${-6 + idx * 2}px) rotate(${angle.toFixed(1)}deg) scale(0.95)`, filter: 'brightness(0.82)' } });
          });
        }
        // Última jogada (topo, espalhada e nítida)
        lastGroup.cards.forEach((c, idx) => {
          const baseX = penultimateGroup ? 14 : 0;
          const baseY = penultimateGroup ? 5 : 0;
          const angle = (cardJitter(c, 'l') * 26 - 13);
          items.push({ key: 'l' + c.id, card: c, power: powerIcon(c),
            style: { transform: `translate(${baseX + idx * 11}px, ${baseY + (idx % 2 ? -3 : 2)}px) rotate(${angle.toFixed(1)}deg)`, boxShadow: '0 6px 14px rgba(0,0,0,0.55)' } });
        });
        // Selos "quem jogou": fora das cartas (que são giradas) para nunca ficarem escondidos
        // atrás da carta de cima — penúltima jogada à esquerda, última à direita
        if (penultimateGroup) tags.push({ cls: 'tag-prev', text: `${penultimateGroup.playerName.split(' ')[0]} ${penultimateGroup.cards.length}x` });
        tags.push({ cls: 'tag-latest', text: `${(lastGroup.playerName || 'Topo').split(' ')[0]} ${lastGroup.cards.length}x` });
      }
      Mesa.pile(discardEl, items, tags);
      const topCard = G.discard[G.discard.length - 1];
      discardEl.setAttribute('aria-label', totalCards ? `Monte: ${totalCards} ${totalCards === 1 ? 'carta' : 'cartas'}, no topo ${Mesa.cardSpoken(topCard)}` : 'Monte vazio');
    }

    // Sua área: leque (handOpen) ou resumo, no mesmo espaço de altura fixa
    let handOpen = false;
    let lastHandKey = '';
    function setHandOpen(open) {
      handOpen = !!open;
      const zone = document.getElementById('player-zone');
      zone.classList.toggle('hand-open', handOpen);
      const t = document.getElementById('btn-hand-close');
      t.innerHTML = `<svg class="ico" aria-hidden="true"><use href="#i-${handOpen ? 'summary' : 'fan'}"/></svg><span class="vt-txt">${handOpen ? 'Resumo' : 'Ver leque'}</span>`;
      t.setAttribute('aria-label', handOpen ? 'Mostrar o resumo da mão' : 'Mostrar a mão em leque');
      layoutHandFan();
      const fan = document.getElementById('dock-fan');
      if (fan) layoutSummary(fan, fan.children.length);
    }

    // Celular deitado (mesma condição do css/mesa.css): sua área fica numa coluna ao lado da mesa
    const LANDSCAPE_MQ = window.matchMedia('(orientation: landscape) and (max-height: 520px) and (min-width: 640px)');
    LANDSCAPE_MQ.addEventListener?.('change', () => { if (G) renderGame(); });
    // Mesa nova: as cartas da mesa e a faixa de narração têm lugar fixo (nada a mover)
    function placeTableCards() {}
    function syncBannerSpot() {}

    // Lugar fixo das suas cartas da mesa: a carta guarda a pilha (0 a 2) em que apareceu.
    // Devolve [carta|undefined] x 3. Cartas novas (troca, Espelho) ocupam o 1º lugar livre.
    const lugarDaCarta = new Map();
    function lugaresFixos(cartas, tipo) {
      const out = [undefined, undefined, undefined];
      const sem = [];
      cartas.forEach(c => {
        const k = tipo + c.id;
        const l = lugarDaCarta.get(k);
        if (l != null && l < 3 && !out[l]) out[l] = c; else sem.push(c);
      });
      sem.forEach(c => {
        const l = out.findIndex(x => !x);
        if (l === -1) return;
        out[l] = c;
        lugarDaCarta.set(tipo + c.id, l);
      });
      if (lugarDaCarta.size > 400) lugarDaCarta.clear();
      return out;
    }
    const relayout = () => requestAnimationFrame(() => { layoutMesa(); layoutHandFan(); });
    window.addEventListener('resize', relayout);
    // barras do navegador aparecendo/sumindo (iPhone, Android): a altura útil muda sem girar a tela
    if (window.visualViewport) window.visualViewport.addEventListener('resize', relayout);

    // Leque: cada carta recebe deslocamento, giro e queda (--fx, --fr, --fy) conforme a
    // posição. Com cartas demais para a largura, vira uma fileira sobreposta que rola.
    /* Tamanho das cartas da mão: o do tamanho de tela (--hand-cw), mas nunca maior que o espaço
       que sobra de verdade em altura. A altura da sua área é fixa, e nela também entram a faixa de
       efeitos (Escalada) e as cartas da mesa (maiores na troca); com as barras do navegador a tela
       fica ainda mais baixa. Com carta fixa, a mão subia por baixo da mesa e uma cobria a outra
       (vídeo do iPhone, 2026-12-02; cenas troca-escalada e troca-mao). A carta escolhida sobe
       --fan-lift no leque e 16 px na fileira: esse espaço também é reservado. */
    function tamanhoDaMao(el, n) {
      const cs = getComputedStyle(el);
      const base = parseFloat(cs.getPropertyValue('--hand-cw')) || 72;
      const H = el.clientHeight;
      if (!H) return base;
      const fundo = parseFloat(cs.getPropertyValue('--fan-bottom')) || 20;
      const sobe = parseFloat(cs.getPropertyValue('--fan-lift')) || 22;
      const noLeque = (H - fundo - sobe - 12) / 1.43; // 12: as cartas das pontas, inclinadas, sobem um pouco no canto
      const naFileira = (H - 26 - 12 - 2) / 1.43; // espaço de cima e de baixo da fileira (css/mesa.css, .hand-dense)
      const W = el.clientWidth - 12;
      // vira fileira quando o leque não cabe na largura (a mesma conta de sempre, com o tamanho do leque)
      const cwLeque = Math.max(34, Math.min(base, Math.floor(noLeque)));
      const stepLeque = n > 1 ? (W - cwLeque * 0.9 - cwLeque) / (n - 1) : 0;
      const fileira = n > 1 && stepLeque < cwLeque * 0.3;
      return fileira ? Math.max(34, Math.min(base, Math.floor(naFileira))) : cwLeque;
    }
    /* O mesmo para o feltro: o monte, o baralho e as legendas cabem no meio (entre a faixa da
       regra e a dos avisos). Com o tamanho fixo, em tela baixa (barras do navegador) eles desciam
       sobre a faixa de avisos (cenas, telas 390×664 e 375×553; 2026-12-02). O baralho e o "Fora"
       encolhem na mesma proporção do monte. */
    function layoutMesa() {
      const felt = document.getElementById('center-drop-zone');
      const sg = document.getElementById('screen-game');
      if (!felt || !sg) return;
      const cs = getComputedStyle(sg);
      const base = parseFloat(cs.getPropertyValue('--pile-cw')) || 92;
      const baseDeck = parseFloat(cs.getPropertyValue('--deck-cw')) || 56;
      const meio = felt.clientHeight - (parseFloat(cs.getPropertyValue('--rule-h')) || 0) - (parseFloat(cs.getPropertyValue('--toast-h')) || 0);
      if (meio <= 0) return;
      // o monte ocupa a carta + 12 px de pilha, + 6 de espaço + 20 da legenda (css/mesa.css, .pile-box)
      const cabe = Math.floor((meio - 42) / 1.43);
      // Na troca o meio não tem o que mostrar (monte vazio, nada fora): se nem a carta mínima cabe,
      // o feltro mostra só a dica, no centro (css/mesa.css, .feltro-curto)
      felt.classList.toggle('feltro-curto', cabe < 30 && !!G && G.phase === 'SWAP');
      const cw = Math.max(30, Math.min(base, cabe));
      felt.style.setProperty('--pile-cw', cw + 'px');
      felt.style.setProperty('--deck-cw', (baseDeck * cw / base).toFixed(1) + 'px');
    }
    /* FLIP (docs/redesenho-ui.md, "Movimento das cartas entre disposições"): mede cada carta
       antes de trocar a disposição (posição na tela, largura e transform), troca, e anima cada
       uma do lugar antigo para o novo só com transform. Usado em leque ↔ fileira e no tamanho
       das cartas da mesa (troca, mão vazia). Sem animação com "reduzir movimento" e no acelerado.
       Durante o voo a transição do CSS fica desligada (ela teria prioridade sobre a animação). */
    const podeFlip = () => !REDUCED_MOTION.matches && !turboMode && !(G && G.turbo);
    function medirFlip(cartas) {
      if (!podeFlip()) return null;
      const m = new Map();
      for (const c of cartas) {
        if (typeof c.animate !== 'function' || !c.offsetWidth) continue;
        const r = c.getBoundingClientRect();
        m.set(c, { x: r.left + r.width / 2, y: r.top + r.height / 2, w: c.offsetWidth, t: getComputedStyle(c).transform });
        c.style.transition = 'none';
      }
      return m.size ? m : null;
    }
    function animarFlip(antes, dur = 320) {
      if (!antes) return;
      antes.forEach((a, c) => {
        const solta = () => c.style.removeProperty('transition');
        const p = c.offsetParent;
        if (!c.isConnected || !p || !c.offsetWidth || typeof DOMMatrix !== 'function') { solta(); return; }
        const cs = getComputedStyle(c);
        const [ox, oy] = cs.transformOrigin.split(' ').map(parseFloat);
        const pr = p.getBoundingClientRect();
        // a origem do transform na tela, no lugar novo (offsetLeft/Top não contam o transform)
        const O = { x: pr.left + p.clientLeft + c.offsetLeft - p.scrollLeft + ox, y: pr.top + p.clientTop + c.offsetTop - p.scrollTop + oy };
        const s = a.w / c.offsetWidth;
        const antesT = a.t === 'none' ? '' : a.t;
        const fim = cs.transform;
        const r = c.getBoundingClientRect();
        if (Math.abs(r.left + r.width / 2 - a.x) < 1 && Math.abs(r.top + r.height / 2 - a.y) < 1 && Math.abs(s - 1) < 0.02 && a.t === fim) { solta(); return; }
        // começa com o giro de antes, no tamanho de antes, com o centro onde estava
        const v = new DOMMatrix(antesT || undefined).transformPoint({ x: c.offsetWidth / 2 - ox, y: c.offsetHeight / 2 - oy });
        const tx = a.x - O.x - s * v.x, ty = a.y - O.y - s * v.y;
        const anim = c.animate([{ transform: `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) scale(${s.toFixed(3)}) ${antesT}` }, { transform: fim }],
          { duration: dur, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
        anim.onfinish = solta; anim.oncancel = solta;
      });
    }
    function layoutHandFan() {
      const el = document.getElementById('my-hand-cards');
      if (!el) return;
      const cards = [...el.querySelectorAll('.playing-card')];
      const n = cards.length;
      const cw = tamanhoDaMao(el, n);
      // folga para as cartas das pontas: inclinadas (até ~12°, girando em torno de um ponto
      // abaixo delas) elas ocupam quase uma carta a mais de largura
      const W = el.clientWidth - 12 - cw * 0.9;
      const step = n > 1 ? Math.min(cw * 0.78, (W - cw) / (n - 1)) : 0;
      const dense = n > 1 && step < cw * 0.3;
      // leque ↔ fileira: mede antes de trocar, para a troca animar (FLIP) em vez de pular
      const antes = n > 0 && dense !== el.classList.contains('hand-dense') ? medirFlip(cards) : null;
      el.style.setProperty('--card-w', cw + 'px');
      el.style.setProperty('--card-h', (cw * 1.43).toFixed(1) + 'px');
      el.classList.toggle('hand-dense', dense);
      // fileira: cada carta cobre a da esquerda (ordem do HTML); limpa o empilhamento do leque
      if (dense) { cards.forEach((c, i) => { c.style.removeProperty('--fx'); c.style.removeProperty('--fr'); c.style.removeProperty('--fy'); c.style.setProperty('--i', String(i)); c.style.zIndex = ''; }); animarFlip(antes); return; }
      const rot = Math.min(5, 24 / Math.max(1, n - 1));
      // queda das pontas: no máximo 6 px no total (o resto do espaço é da carta escolhida subir)
      const dip = Math.min(3, 6 / Math.max(1, ((n - 1) / 2) ** 2));
      cards.forEach((c, i) => {
        const k = i - (n - 1) / 2;
        c.style.setProperty('--fx', (k * step).toFixed(1) + 'px');
        c.style.setProperty('--fr', (k * rot).toFixed(2) + 'deg');
        // o giro (em torno de um ponto abaixo da carta, css/mesa.css) já afunda o canto de fora:
        // a queda desconta isso, para o canto não passar da linha da carta do meio (cena flip-leque-fileira)
        const th = Math.abs(k * rot) * Math.PI / 180;
        const canto = (cw / 2) * Math.sin(th) - 0.6 * cw * 1.43 * (1 - Math.cos(th));
        c.style.setProperty('--fy', Math.max(0, k * k * dip - canto).toFixed(1) + 'px');
        c.style.zIndex = String(10 + i);
        c.style.setProperty('--i', String(i));
      });
      animarFlip(antes);
    }

    // Resumo (fora da sua vez): todas as cartas agrupadas por valor com ×N, e suas cartas da
    // mesa no cabeçalho. 14 valores possíveis cabem em 2 fileiras de 7.
    function renderHandDock(me, sortedHand, hideHand, isMyTurn) {
      const fan = document.getElementById('dock-fan');
      const label = document.getElementById('dock-label');
      const dock = document.getElementById('hand-dock');
      const n = sortedHand.length;
      const groups = [];
      sortedHand.forEach(c => {
        const key = c.isJoker ? 'J' : c.val;
        const g = groups.find(x => x.key === key);
        if (g) { g.n++; if (!c.isJoker && c.suit !== g.suit) g.mixed = true; }
        else groups.push({ key, val: c.val, label: c.isJoker ? '★' : c.label, suit: c.isJoker ? '' : c.suit, joker: !!c.isJoker, red: !c.isJoker && c.isRed, n: 1, mixed: false, power: powerIcon(c, me) });
      });
      Mesa.summary(fan, groups, hideHand && n > 0);
      layoutSummary(fan, hideHand && n > 0 ? 1 : groups.length);
      label.innerHTML = me.escaped ? '<b>✔ Escapou</b>'
        : `Sua mão<b>${n}</b>${isMyTurn ? '<span class="dock-turn">Sua vez</span>' : ''}`;
      const closedAt = lugaresFixos(me.closed, 'c'), openAt = lugaresFixos(me.open, 'o');
      Mesa.miniTable(document.getElementById('dock-table'), [0, 1, 2].map(i => {
        const o = openAt[i];
        if (o) return { kind: 'open', red: !!o.isRed, suit: o.isJoker ? '' : o.suit, label: o.isJoker ? '★' : o.label };
        const c = closedAt[i];
        // Olho Mágico / Caco de Espelho (Escalada): a fechada que você já viu continua à vista no resumo
        if (c && c.espiada) return { kind: 'peek', red: !!c.isRed, suit: c.isJoker ? '' : c.suit, label: c.isJoker ? '★' : c.label };
        return { kind: c ? 'closed' : 'empty' };
      }));
      dock.setAttribute('aria-label', hideHand ? `Mão de quem você assiste: ${n} cartas`
        : `Sua mão resumida: ${n} ${n === 1 ? 'carta' : 'cartas'}` + (groups.length ? ': ' + groups.map(g => `${g.n} × ${g.joker ? 'Coringa' : g.label}`).join(', ') : '') + '. Toque para ver o leque');
      dock.disabled = n === 0 || hideHand;
    }

    // Tamanho das cartas do resumo: o maior que couber no espaço (1 ou 2 fileiras), até o
    // tamanho das cartas do leque. Poucos valores = cartas grandes; muitos = menores.
    function layoutSummary(fan, g) {
      if (!fan || !g) return;
      const cs = getComputedStyle(document.getElementById('my-hand-cards'));
      const maxW = parseFloat(cs.getPropertyValue('--card-w')) || 72;
      // Altura disponível medida pelo resumo inteiro (do topo das cartas até o fim do botão),
      // não pela própria fileira: ela cresce com as cartas, e medir a si mesma realimentava o
      // tamanho (cada desenho encolhia as cartas até sumirem, quando o navegador não estica a
      // fileira; visto no iPhone, 2026-12-01)
      const dock = fan.closest('.hand-dock');
      const W = fan.clientWidth;
      const H = dock ? dock.getBoundingClientRect().bottom - fan.getBoundingClientRect().top - (parseFloat(getComputedStyle(dock).paddingBottom) || 0) : fan.clientHeight;
      if (!W || !(H > 0)) return;
      const gap = 6, badge = 8;
      let best = { w: 0, cols: g };
      for (const rows of [1, 2]) {
        const cols = Math.ceil(g / rows);
        const byW = (W - gap * (cols - 1)) / cols;
        const byH = ((H - gap * (rows - 1)) / rows - badge) / 1.4;
        const w = Math.min(maxW, byW, byH);
        if (w > best.w + 0.5) best = { w, cols };
      }
      if (best.w < 14) return; // sem espaço medido de verdade (ainda escondido): fica o tamanho anterior
      fan.style.setProperty('--sum-cols', String(best.cols));
      fan.style.setProperty('--sum-w', Math.floor(best.w) + 'px');
    }

    // O desenho tira e troca peças: o foco do teclado volta para a mesma peça ou para a vizinha.
    // A tela de entrada conta também: ao começar a partida, o foco vai para a mesa
    const marcarFocoDaMesa = () => Foco.marcar(...['my-hand-cards', 'my-table-cards', 'meus-estados-leque', 'meus-estados-resumo',
      'opponents-area', 'board-overlay', 'screen-game', 'screen-lobby'].map(id => document.getElementById(id)));
    function renderGame() {
      if (!G) return;
      const foco = marcarFocoDaMesa();
      if (foco && foco.raiz.classList.contains('screen')) foco.indice = -1; // botão que sumiu (Jogar, Pronto): vai para a mão, não para o botão ao lado
      sanitizeUIState();
      trackInteractionClocks();

      // Espectador: simulação local, ou convidado que entrou com a partida já em andamento
      const outsider = !G.players.some(p => p.id === myPlayerId);
      const spectator = G.mode === 'sim' || outsider;
      const hideHand = outsider && G.mode !== 'sim'; // não mostra a mão de outra pessoa
      const me = G.players.find(p => p.id === myPlayerId) || G.players[0];
      const myIdx = G.players.indexOf(me);
      const isMyTurn = !spectator && G.turnIdx === myIdx && G.phase === 'PLAY';
      const nextIdx = G.phase === 'PLAY' ? RulesEngine.getNextActivePlayerIndex(G, G.turnIdx) : -1;

      const dirEl = document.getElementById('lbl-direction');
      dirEl.textContent = G.direction === 1 ? '↻' : '↺';
      dirEl.setAttribute('aria-label', G.direction === 1 ? 'Sentido horário' : 'Sentido anti-horário');
      dirEl.title = G.direction === 1 ? 'Sentido horário' : 'Sentido anti-horário';

      // O que dá para jogar agora (linha de baixo do painel na sua vez) e a regra ativa
      // (faixa de cima da mesa, para todos)
      let needTxt = 'Monte livre: qualquer carta', ruleTxt = '', hot = false;
      if (G.constraint7 && G.rules.p7) { const lim = G.limite7 || 7; needTxt = `Jogue ${lim} ou menos`; ruleTxt = `Só ${lim} ou menos`; hot = true; } // limite7: Sete Afiado e Rainha do Gelo (Escalada)
      else if (G.freePlayAfter2) { needTxt = 'Qualquer carta (2 no topo)'; ruleTxt = '2: qualquer carta'; }
      else if (RulesEngine.hasJokerInDiscard(G)) { needTxt = 'Coringa no monte'; ruleTxt = 'Coringa no monte'; hot = true; }
      else if (G.discard.length > 0) {
        const top = G.discard[G.discard.length - 1];
        if (top.val === 15 && G.rules.p2) { needTxt = 'Qualquer carta (2 no topo)'; ruleTxt = '2: qualquer carta'; }
        else needTxt = `Cubra ${top.label}${top.isJoker ? '' : top.suit} ou maior`;
      }
      if (G.phase === 'SWAP') needTxt = me.readySwap || spectator ? 'Esperando os outros ficarem prontos' : 'Troque cartas da mão com as abertas';
      else if (G.phase === 'PLAY' && !isMyTurn && nextIdx >= 0) {
        const np = G.players[nextIdx];
        needTxt = 'depois: ' + (nextIdx === myIdx && !spectator ? 'você' : seatName(np));
      }
      const chip = document.getElementById('lbl-Constraint');
      if (chip.textContent !== needTxt) chip.textContent = needTxt;
      chip.classList.toggle('rule-hot', hot && isMyTurn);
      const flag = document.getElementById('lbl-rule-flag');
      flag.hidden = !ruleTxt || G.phase !== 'PLAY';
      flag.textContent = ruleTxt;
      flag.classList.toggle('rule-cold', !!(G.constraint7 && G.rules.p7));
      // Só troca o texto quando muda: a faixa é lida pelos leitores de tela (role=status)
      const bannerEl = document.getElementById('status-banner');
      if (bannerEl.textContent !== G.bannerText) bannerEl.textContent = G.bannerText;

      renderTurnSequenceBar(myIdx, spectator);
      renderSeats(myIdx, nextIdx);
      renderDrawPile();
      renderBurnedPile();
      renderDiscardPileMessy();
      refreshHistoryIfOpen();
      renderClock();
      if (G.escalada && window.EscaladaTela) EscaladaTela.aposDesenhar(G, me, isMyTurn); // vidas, regra do boss, seus estados
      else { // a aba e o item "Poderes" são só da Escalada
        if (window.EscaladaTela) EscaladaTela.limparMeusEstados(); // e a faixa de efeitos junto da mão
        const tp = document.querySelector('[data-overlay-tab="powers"]');
        if (tp && !tp.hidden) { tp.hidden = true; document.getElementById('btn-powers-game').hidden = true; if (!document.getElementById('overlay-pane-powers').hidden) setOverlayTab('rules'); }
      }

      // ⏩ "Acelerar até o fim" (menu ⋯, com um pontinho no ⋯): aparece quando você já escapou (ou na simulação)
      // Código da sala no menu ⋯ (partida online)
      const tableCode = isHost ? roomCode : (guestJoinedRoom || joinRoomCode);
      document.getElementById('btn-room-game').hidden = !(tableCode && G.mode !== 'tutorial');
      if (tableCode) document.getElementById('lbl-room-game').textContent = tableCode;
      const turboBtn = document.getElementById('btn-turbo');
      // ⏩ liberado na simulação ou quando todos que ainda têm cartas são bots (host ou convidado)
      const turboOn = turboMode || !!G.turbo;
      const canTurbo = G.phase === 'PLAY' && !turboOn && ((G.mode === 'sim' && isHost) || onlyBotsLeft());
      turboBtn.hidden = !canTurbo;
      // pontinho no ⋯ avisa que há algo novo lá dentro (acelerar)
      document.getElementById('btn-game-menu').classList.toggle('has-news', canTurbo);
      const bigTurbo = document.getElementById('btn-turbo-big');
      const showBig = canTurbo && G.mode !== 'sim';
      bigTurbo.style.display = showBig ? 'block' : 'none';

      // Zona do jogador local
      const zone = document.getElementById('player-zone');
      zone.classList.toggle('my-turn', isMyTurn);
      document.getElementById('screen-game').classList.toggle('my-turn', isMyTurn);
      document.getElementById('img-game-my-avatar').src = me.avatar || AvatarModule.getDefaultAvatar('human', null);
      document.getElementById('lbl-my-name-game').textContent = hideHand
        ? '👁 Você está assistindo — entra na próxima rodada'
        : (spectator ? `👁 Assistindo: ${me.name}` : me.name);
      document.getElementById('lbl-my-score').textContent = spectator ? '' : scoreFor(me);
      document.getElementById('lbl-my-hand-count').textContent =
        me.escaped ? '✔ Você escapou!' : (isMyTurn ? `⚡ Sua vez · ${me.hand.length} na mão` : `🃏 ${me.hand.length} na mão`);

      // Cartas da mesa (fechadas + abertas por cima) e mão: componentes (js/mesa/componentes.js).
      // bind liga o toque uma vez por carta e atualiza os dados a cada desenho.
      // a11y: nome falado + "selecionada" (leitores de tela); só para quem joga (não para quem assiste)
      const spokenOf = (card, sourceType, cls, n) => {
        if (sourceType === 'closed') return `Carta fechada ${n} da sua mesa` + (isMyTurn && me.hand.length === 0 && me.open.length === 0 ? ', virar às cegas' : '');
        if (hideHand) return 'Carta virada';
        return Mesa.cardSpoken(card) + (sourceType === 'open' ? ', na sua mesa' : '') + (cls.includes('playable') ? ', pode jogar' : '');
      };
      const item = (card, sourceType, cls, n = 0) => ({
        card, cls, power: powerIcon(card, me),
        a11y: spectator ? null : { label: spokenOf(card, sourceType, cls, n), pressed: sourceType === 'closed' ? null : cls.includes('selected') },
        bind: (el) => bindCard(el, { card, sourceType, me, isMyTurn, off: spectator })
      });
      const tablePlayable = isMyTurn && me.hand.length === 0 && (G.deck.length === 0 || Ganchos.de(G).mesaCedo(G, me)); // Atalho: antes do baralho acabar
      // Cada carta fica na sua pilha até sair da mesa (jogar uma não faz as outras pularem de lugar)
      const closedAt = lugaresFixos(me.closed, 'c'), openAt = lugaresFixos(me.open, 'o');
      Mesa.table(document.getElementById('my-table-cards'), [0, 1, 2].map(i => {
        const c = closedAt[i], o = openAt[i];
        return {
          closed: c ? { ...item(c, 'closed', c.espiada ? 'espiada' : '', i + 1), peek: !!c.espiada } : null, // espiada: Olho Mágico (Escalada)
          open: o ? item(o, 'open', [selectedOpenIds.has(o.id) && 'selected', tablePlayable && RulesEngine.isCardPlayable(G, o) && 'playable'].filter(Boolean).join(' ')) : null
        };
      }));

      // Mão (o elemento continua o mesmo entre desenhos: a rolagem se mantém sozinha)
      const myHandEl = document.getElementById('my-hand-cards');
      const sortedHand = [...me.hand].sort((a, b) => a.val - b.val);
      Mesa.hand(myHandEl, sortedHand.map(card => {
        const it = item(card, 'hand', [
          ((G.phase === 'SWAP' && swapHandId === card.id) || (G.phase === 'PLAY' && selectedHandIds.has(card.id))) && 'selected',
          isMyTurn && RulesEngine.isCardPlayable(G, card) && 'playable'
        ].filter(Boolean).join(' '));
        it.back = hideHand;
        return it;
      }));
      // Resumo fora da sua vez, leque na sua vez (e na troca)
      renderHandDock(me, sortedHand, hideHand, isMyTurn);
      // (no empate de velocidade o leque também fica aberto: dá para ver a carta empatada)
      const wantOpen = !spectator && me.hand.length > 0 &&
        ((G.phase === 'PLAY' && isMyTurn) || (G.phase === 'SWAP' && !me.readySwap) || G.phase === 'SPEED_TIE');
      // Muda só quando começa/termina a SUA vez (ou a fase): no meio, vale a escolha do botão
      const handKey = `${G.phase}|${wantOpen ? 'on' + (G.turnCounter || 0) : 'off'}`;
      if (handKey !== lastHandKey) {
        lastHandKey = handKey; handOpen = wantOpen;
        if (wantOpen && G.phase === 'PLAY') { announce(me.hand.length ? `Sua vez. ${me.hand.length} na mão.` : 'Sua vez: jogue pelas cartas da sua mesa.'); Efeitos.suaVez(); }
      }
      // Sem cartas na mão (jogando pela mesa): as cartas da mesa ocupam o lugar do leque, grandes
      const tableOnly = !spectator && !me.escaped && me.hand.length === 0 && me.open.length + me.closed.length > 0;
      if (tableOnly) handOpen = true;
      if (hideHand || me.escaped) handOpen = false;
      // O tamanho das cartas da mesa muda com a classe (normal, troca, mão vazia): FLIP para não pular
      const mudaMesa = zone.classList.contains('table-only') !== tableOnly || zone.classList.contains('table-swap') !== (G.phase === 'SWAP');
      const antesMesa = mudaMesa ? medirFlip([...document.querySelectorAll('#my-table-cards .playing-card')]) : null;
      zone.classList.toggle('table-only', tableOnly);
      zone.classList.toggle('table-swap', G.phase === 'SWAP');
      document.getElementById('screen-game').classList.toggle('em-troca', G.phase === 'SWAP' && !spectator); // a sua área cresce na troca (css/mesa.css)
      zone.classList.toggle('spectating', spectator);
      zone.classList.toggle('escaped', !!me.escaped);
      animarFlip(antesMesa, 280);
      const toggle = document.getElementById('btn-hand-close');
      toggle.hidden = tableOnly || hideHand || me.escaped || me.hand.length === 0;
      setHandOpen(handOpen);
      layoutMesa();
      document.getElementById('my-table-slot').classList.toggle('no-cards', me.open.length + me.closed.length === 0);
      // Jogando pelas cartas da mesa (mão vazia): destaque
      document.getElementById('table-area').classList.toggle('player-zone-turn-table', isMyTurn && me.hand.length === 0 && !me.escaped);
      document.getElementById('lbl-hand-layer').textContent = tableOnly ? (isMyTurn ? 'Jogue da mesa' : 'Suas da mesa') : 'Mesa';

      // Botões de ação
      const btnReady = document.getElementById('btn-ready-swap');
      const btnPlay = document.getElementById('btn-play-selected');
      const btnPickup = document.getElementById('btn-pickup-pile');
      const actionBar = btnReady.parentElement;
      actionBar.style.display = (spectator && !showBig) ? 'none' : 'flex';
      document.getElementById('reaction-bar').style.display = (spectator || G.mode === 'tutorial') ? 'none' : ''; // '' = o do CSS (coluna ou grade deitado)
      // sem reações (assistindo, tutorial): a mesa e a sua área ocupam também a coluna delas
      document.getElementById('screen-game').classList.toggle('no-react', spectator || G.mode === 'tutorial');

      if (G.phase === 'SWAP') {
        document.getElementById('btn-select-same').hidden = true;
        btnReady.style.display = 'block';
        btnReady.disabled = me.readySwap;
        btnReady.textContent = me.readySwap ? 'Esperando os outros…' : 'Pronto, começar';
        btnPlay.style.display = 'none';
        btnPickup.style.display = 'none';
      } else {
        btnReady.style.display = 'none';
        btnPlay.style.display = me.escaped ? 'none' : 'block';
        btnPickup.style.display = me.escaped ? 'none' : 'block';

        const totalSel = selectedHandIds.size + selectedOpenIds.size;
        // "+ N iguais" no cabeçalho da mão: aparece quando há mais cartas do mesmo valor para pegar
        const anchor = me.escaped ? null : selectionAnchor(me);
        const group = anchor ? sameValueGroup(me, anchor) : null;
        const extra = group ? group.hand.length + group.open.length - totalSel : 0;
        const btnSame = document.getElementById('btn-select-same');
        btnSame.hidden = extra <= 0;
        if (extra > 0) {
          btnSame.innerHTML = `+<span class="iguais-n">${extra}</span><span class="iguais-txt"> ${extra === 1 ? 'igual' : 'iguais'}</span>`;
          btnSame.setAttribute('aria-label', `Selecionar mais ${extra} ${extra === 1 ? 'carta' : 'cartas'} de mesmo valor`);
        }
        const busy = isMyTurn && !!guestBusyText();
        btnPlay.disabled = !isMyTurn || busy;
        // Toda vez extra (o 2, a queima que dá outra jogada, o Eco, o Revide) é opcional: sem carta
        // escolhida, o botão passa a vez (regra "sempre há escolha", 2026-12-06)
        const podePassar = isMyTurn && G.vezExtra === me.id && totalSel === 0;
        btnPlay.dataset.passar = podePassar ? '1' : '';
        btnPlay.textContent = pendingSend && isMyTurn ? 'Enviando...' : (podePassar ? 'Passar a vez' : totalSel > 0 ? `Jogar (${totalSel})` : 'Jogar');

        const pickupStatus = RulesEngine.canPlayerPickupPile(G, me);
        btnPickup.disabled = !isMyTurn || busy || G.discard.length === 0;
        if (isMyTurn && !podePassar && !RulesEngine.hasAnyPlayableMove(G, me) && G.discard.length > 0) {
          btnPickup.textContent = 'Recolher monte'; // curto: não pode quebrar em 2 linhas no celular
          btnPickup.title = 'Sem jogada válida: recolha o monte';
          btnPickup.classList.add('pulse-btn');
        } else {
          btnPickup.textContent = (pickupStatus.allowed || G.discard.length === 0) ? 'Pegar monte' : 'Monte bloqueado';
          btnPickup.classList.remove('pulse-btn');
        }
      }

      // Modal de empate de velocidade
      const speedModal = document.getElementById('modal-speed');
      if (G.phase === 'SPEED_TIE' && G.tieContext) {
        const amInTie = !spectator && G.tieContext.candidates.includes(myIdx);
        const abriu = !speedModal.classList.contains('active');
        speedModal.classList.add('active');
        document.getElementById('speed-title').textContent =
          G.tieContext.role === 'FIRST'
            ? `Empate na carta mais baixa (${G.tieContext.label})!`
            : `Empate para o 2º a jogar (${G.tieContext.label})!`;
        document.getElementById('speed-desc').textContent = amInTie
          ? 'Você está no empate! Toque primeiro para assumir!'
          : 'Aguardando os jogadores empatados reagirem...';
        document.getElementById('btn-speed-tap').style.display = amInTie ? 'block' : 'none';
        if (abriu) Foco.abrir(speedModal, { foco: amInTie ? document.getElementById('btn-speed-tap') : null });
      } else {
        speedModal.classList.remove('active');
        Foco.fechar(speedModal);
      }

      // Tela de derrota com destaque para o perdedor
      const overModal = document.getElementById('modal-gameover');
      if (G.phase === 'GAMEOVER') {
        const wasActive = overModal.classList.contains('active');
        overModal.classList.add('active');
        document.getElementById('gameover-avatar').src = G.loserAvatar || AvatarModule.getDefaultAvatar('human', null);
        const loserIsMe = G.loserId === myPlayerId;
        document.getElementById('gameover-name').textContent = loserIsMe ? `${G.loserName} (você!)` : G.loserName;
        document.getElementById('gameover-text').textContent = G.mode === 'escalada' && window.EscaladaTela ? EscaladaTela.textoFim(G) :
          G.mode === 'normal'
            ? (G.players.some(p => p.id === G.loserId && p.type === 'human') ? 'Sobrou com cartas por último e leva 💀 no placar.' : 'Sobrou com cartas por último! (bots não entram no placar)')
            : (G.mode === 'tutorial' ? 'Tutorial concluído! Agora você já sabe jogar. 🎉' : 'Simulação encerrada (não conta no placar).');
        // Ordem de saída desta partida + placar da sessão
        const medals = ['🥇', '🥈', '🥉'];
        const order = [...(G.escapeOrder || [])];
        G.players.forEach(p => { if (!order.includes(p.id) && p.id !== G.loserId) order.push(p.id); });
        if (G.loserId) order.push(G.loserId);
        const podium = order.map((id, i) => {
          const p = G.players.find(pl => pl.id === id);
          if (!p) return '';
          const icon = id === G.loserId ? '💩' : (medals[i] || `${i + 1}º`);
          const av = p.avatar || AvatarModule.getDefaultAvatar(p.type, p.persona);
          return `<div class="podium-item${id === G.loserId ? ' podium-loser' : ''}"><span class="podium-icon">${icon}</span><img class="avatar-sm" src="${esc(av)}" alt="" /><span class="podium-name">${esc(p.name)}</span></div>`;
        }).join('');
        document.getElementById('gameover-scores').innerHTML =
          `<div class="podium">${podium}</div>` +
          (G.mode === 'normal' ? `<div class="board-title">Placar da sessão</div>${leaderboardHtml(sessionRecords, 'O placar aparece após a primeira partida.', true)}` : '');
        document.getElementById('btn-rematch').style.display = isHost ? 'block' : 'none';
        if (window.EscaladaTela) EscaladaTela.botaoFim(G); // Escalada: "Continuar" no lugar de "Nova rodada"
        if (!wasActive) Foco.abrir(overModal); // na caixa, e não num botão: um Enter apressado não sai da mesa
        if (!wasActive && loserIsMe) safeVibrate([80, 60, 160]);
      } else {
        overModal.classList.remove('active');
        Foco.fechar(overModal);
      }

      if (G.mode === 'tutorial') runTutorialCoach(me, isMyTurn);
      Foco.repor(foco, { mesmoNome: !foco || foco.raiz.id !== 'my-hand-cards' });
    }

    document.getElementById('btn-select-same').addEventListener('click', () => {
      const me = G && G.players.find(p => p.id === myPlayerId);
      const anchor = me && selectionAnchor(me);
      if (anchor) selectAllSameValue(me, anchor);
    });

    function toggleSelectHandCard(me, card) {
      SoundEngine.select();
      if (selectedHandIds.has(card.id)) {
        selectedHandIds.delete(card.id);
        selectedOpenIds.clear();
      } else {
        const existing = me.hand.find(c => selectedHandIds.has(c.id));
        if (existing && existing.val !== card.val) {
          selectedHandIds.clear();
          selectedOpenIds.clear();
        }
        selectedHandIds.add(card.id);
      }
      renderGame();
    }

    function toggleSelectOpenCard(me, card, domEl) {
      if (G.deck.length > 0 && !Ganchos.de(G).mesaCedo(G, me)) { // Atalho: a mesa antes do baralho acabar
        showInvalidWarning('Ainda há cartas no baralho: as cartas da mesa só valem depois que ele acabar!', domEl);
        return;
      }
      if (me.hand.length > 0) {
        if (G.deck.length > 0 || selectedHandIds.size !== me.hand.length) {
          showInvalidWarning('Jogue todas as cartas da mão antes de selecionar as cartas da mesa!', domEl);
          return;
        }
        const handSample = me.hand[0];
        if (handSample.val !== card.val) {
          showInvalidWarning('A carta da mesa só pode ser combinada com a última da mão se tiver o mesmo valor!', domEl);
          return;
        }
      } else {
        const existing = me.open.find(c => selectedOpenIds.has(c.id));
        if (existing && existing.val !== card.val) {
          selectedOpenIds.clear();
        }
      }

      SoundEngine.select();
      if (selectedOpenIds.has(card.id)) {
        selectedOpenIds.delete(card.id);
      } else {
        selectedOpenIds.add(card.id);
      }
      renderGame();
    }
