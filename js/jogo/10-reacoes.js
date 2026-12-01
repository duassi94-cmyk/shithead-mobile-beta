'use strict';
/* js/jogo/10-reacoes.js · REAÇÕES RÁPIDAS
   Emojis que flutuam na mesa, GOMBRA! (depois de alguém recolher) e DORMIU?? (quem demora), também dos bots.
   Onde mexer: janelas de tempo das reações e o que os bots reagem.
   Script clássico (não é módulo): divide o escopo global com os outros arquivos de js/jogo/,
   carregados em ordem pela js/ponte.js (veja a lista JOGO lá). Usa as globais que a ponte
   publica (Core, Mods, Mesa, AppConfig...). Comandos que rodam ao carregar só podem usar o
   que já foi definido neste arquivo ou nos anteriores. */
    /* ==========================================================================
       REAÇÕES RÁPIDAS (emojis flutuantes + GOMBRA!)
       ========================================================================== */
    let lastReactionAt = 0;

    /* Janelas das interações especiais (medidas no relógio de cada aparelho,
       a partir do momento em que ele viu o evento acontecer):
       - GOMBRA!  : até 10 s depois que OUTRO jogador recolheu o monte
       - DORMIU?? : quando o jogador da vez (humano, outro) passou de 10 s sem jogar */
    const GOMBRA_WINDOW_MS = 10000;
    const SLEEP_AFTER_MS = 10000;
    const DORMIU_COOLDOWN_MS = 6000;
    let seenPickupSeq = 0;
    let pickupSeenAt = 0;
    let turnKey = '';
    let turnStartedAt = 0;
    let lastDormiuAt = 0;

    // Chamado a cada render: detecta compra nova do monte e troca de vez
    function trackInteractionClocks() {
      if (!G) return;
      if ((G.pickupStamp || 0) !== seenPickupSeq) {
        seenPickupSeq = G.pickupStamp || 0;
        pickupSeenAt = seenPickupSeq ? Date.now() : 0;
      }
      const key = `${G.phase}|${G.turnIdx}|${G.turnCounter || 0}`;
      if (key !== turnKey) {
        turnKey = key;
        turnStartedAt = Date.now();
      }
    }

    function gombraRemainingMs() {
      if (!G || !pickupSeenAt || G.lastPickupBy === myPlayerId) return 0;
      return Math.max(0, GOMBRA_WINDOW_MS - (Date.now() - pickupSeenAt));
    }

    function sleepyPlayer() {
      if (!G || G.phase !== 'PLAY') return null;
      const p = G.players[G.turnIdx];
      if (!p || p.id === myPlayerId || p.type !== 'human' || p.escaped) return null;
      return Date.now() - turnStartedAt >= SLEEP_AFTER_MS ? p : null;
    }

    // Atualiza os botões GOMBRA! / DORMIU?? (contagem regressiva e liberação)
    function refreshSpecialReactions() {
      const gBtn = document.querySelector('.gombra-btn');
      const dBtn = document.querySelector('.dormiu-btn');
      if (!gBtn || !dBtn) return;
      const left = gombraRemainingMs();
      gBtn.disabled = left <= 0;
      // A contagem fica num espaço de largura fixa: o botão não muda de tamanho
      const gTxt = left > 0 ? String(Math.ceil(left / 1000)) : '';
      if (gBtn.dataset.count !== gTxt) {
        gBtn.dataset.count = gTxt;
        gBtn.innerHTML = `GOMBRA!<span class="gcount">${gTxt}</span>`;
      }
      gBtn.title = left > 0 ? 'Liberado: alguém acabou de recolher o monte!' : 'Liberado por 10 s quando outro jogador recolhe o monte';
      const sleeper = sleepyPlayer();
      const cooling = Date.now() - lastDormiuAt < DORMIU_COOLDOWN_MS;
      dBtn.disabled = !sleeper || cooling;
      dBtn.title = sleeper ? `Acordar ${sleeper.name}!` : 'Liberado quando o jogador da vez demora mais de 10 s';
      dBtn.classList.toggle('dormiu-ready', !!sleeper && !cooling);
    }
    setInterval(refreshSpecialReactions, 250);

    function showReaction(playerId, emoji, target = null) {
      const layer = document.getElementById('reaction-layer');
      const area = document.getElementById('table-area');
      if (!layer || !area) return;
      const areaRect = area.getBoundingClientRect();
      let x = areaRect.width / 2;
      let y = areaRect.height - 10;
      if (playerId !== myPlayerId) {
        const r = getSeatRect(playerId);
        if (r) {
          x = r.left + r.width / 2 - areaRect.left;
          y = r.top + r.height / 2 - areaRect.top;
        }
      }
      const p = G ? G.players.find(pl => pl.id === playerId) : null;

      if (emoji === 'GOMBRA') {
        const burst = document.createElement('div');
        burst.className = 'gombra-burst';
        // Se a compra que liberou o GOMBRA! foi de um monte grande, ele vira "organismo vivo"
        const alive = G && (G.lastPickupCount || 0) >= bigPileThreshold();
        burst.innerHTML = `GOMBRA!${alive ? '<span class="organismo">🦠 organismo vivo 🦠</span>' : ''}<small>${p ? esc(p.name) : ''}</small>`;
        if (alive) burst.classList.add('gombra-alive');
        layer.appendChild(burst);
        SoundEngine.gombra();
        setTimeout(() => burst.remove(), 1900);
        return;
      }

      if (emoji === 'DORMIU') {
        const t = G ? G.players.find(pl => pl.id === target) : null;
        const isMe = target === myPlayerId;
        // Balão em cima de quem está demorando (ou no centro, se for você)
        let tx = areaRect.width / 2;
        let ty = areaRect.height * 0.45;
        if (!isMe && target) {
          const r = getSeatRect(target);
          if (r) { tx = r.left + r.width / 2 - areaRect.left; ty = r.top - areaRect.top + 10; }
        }
        const burst = document.createElement('div');
        burst.className = 'dormiu-burst' + (isMe ? ' dormiu-me' : '');
        burst.style.left = `${tx}px`;
        burst.style.top = `${ty}px`;
        burst.innerHTML = `💤 DORMIU?? ⏰<small>${p ? esc(p.name) : ''}${t && !isMe ? ' → ' + esc(t.name) : ''}</small>`;
        layer.appendChild(burst);
        setTimeout(() => burst.remove(), isMe ? 2600 : 1800);
        if (isMe) {
          // O despertador toca só para quem está demorando (respeita o botão de mudo; a vibração vale sempre)
          SoundEngine.alarm();
          document.getElementById('player-zone')?.classList.add('wake-shake');
          setTimeout(() => document.getElementById('player-zone')?.classList.remove('wake-shake'), 1200);
          safeVibrate([200, 100, 200, 100, 400]);
        } else {
          SoundEngine.select();
        }
        return;
      }
      for (let i = 0; i < 3; i++) {
        const el = document.createElement('div');
        el.className = 'float-emoji';
        el.textContent = emoji;
        el.style.left = `${x + (i - 1) * 14}px`;
        el.style.top = `${y}px`;
        el.style.setProperty('--drift', `${(Math.random() * 60 - 30).toFixed(0)}px`);
        el.style.animationDelay = `${i * 120}ms`;
        layer.appendChild(el);
        setTimeout(() => el.remove(), 1900 + i * 120);
      }
      SoundEngine.select();
    }

    function sendReaction(emoji) {
      const now = Date.now();
      if (now - lastReactionAt < 700) return; // evita spam
      let target = null;
      if (emoji === 'GOMBRA' && gombraRemainingMs() <= 0) return;
      if (emoji === 'DORMIU') {
        const sleeper = sleepyPlayer();
        if (!sleeper || now - lastDormiuAt < DORMIU_COOLDOWN_MS) return;
        target = sleeper.id;
        lastDormiuAt = now;
      }
      lastReactionAt = now;
      const msg = { type: 'REACTION', playerId: myPlayerId, emoji, target };
      if (isHost) {
        showReaction(myPlayerId, emoji, target);
        joinedConns().forEach(c => netSend(c, msg));
      } else if (hostConn) {
        // O convidado vê na hora; o host repassa para os outros
        showReaction(myPlayerId, emoji, target);
        netSend(hostConn, msg);
      }
      refreshSpecialReactions();
    }

    // Bots também reagem de vez em quando (só o host decide)
    function maybeBotReact(actor, event, count = 0) {
      if (!isHost || !G || turboMode || !event) return;
      const bots = G.players.filter(p => p.type === 'bot' && p.id !== actor.id && !p.escaped);
      if (bots.length === 0) return;
      let pool = null;
      let chance = 0;
      // GOMBRA! só vale logo depois de alguém recolher o monte
      if (event === 'PICKUP') { pool = count >= 6 ? ['GOMBRA', 'GOMBRA', '😂', '💩'] : ['GOMBRA', '😂']; chance = count >= 6 ? 0.55 : 0.2; }
      else if (event === 'BURN') { pool = ['🔥', '😱']; chance = 0.25; }
      else if (event === 'JOKER') { pool = ['😱', '😡', '😂']; chance = 0.5; }
      else if (event === 'REVERSE') { pool = ['😱']; chance = 0.3; }
      if (!pool || Math.random() > chance) return;
      const bot = bots[Math.floor(Math.random() * bots.length)];
      const emoji = pool[Math.floor(Math.random() * pool.length)];
      setTimeout(() => {
        showReaction(bot.id, emoji);
        joinedConns().forEach(c => netSend(c, { type: 'REACTION', playerId: bot.id, emoji }));
      }, 450 + Math.random() * 2500);
    }

    // Bots também cobram quem demora: depois de 12–18 s, às vezes um bot manda DORMIU??
    let botDormiuKey = '';
    setInterval(() => {
      if (!isHost || !G || G.phase !== 'PLAY' || turboMode || coachOpen) return;
      const p = G.players[G.turnIdx];
      if (!p || p.type !== 'human' || p.escaped) return;
      const key = `${G.turnIdx}|${G.turnCounter || 0}`;
      if (key === botDormiuKey || Date.now() - turnStartedAt < 12000) return;
      botDormiuKey = key;
      if (Math.random() > 0.6) return;
      const bots = G.players.filter(b => b.type === 'bot' && !b.escaped);
      if (!bots.length) return;
      const bot = bots[Math.floor(Math.random() * bots.length)];
      setTimeout(() => {
        if (!G || `${G.turnIdx}|${G.turnCounter || 0}` !== key) return; // já jogou
        showReaction(bot.id, 'DORMIU', p.id);
        joinedConns().forEach(c => netSend(c, { type: 'REACTION', playerId: bot.id, emoji: 'DORMIU', target: p.id }));
      }, Math.random() * 6000);
    }, 1000);
