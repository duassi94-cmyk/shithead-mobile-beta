'use strict';
/* js/jogo/15-limpeza-visual.js · LIMPEZA DE ESTADO VISUAL
   sanitizeUIState e companhia: tiram classes e elementos que sobram entre desenhos.
   Onde mexer: quando aparecer um resto visual entre partidas ou telas.
   Script clássico (não é módulo): divide o escopo global com os outros arquivos de js/jogo/,
   carregados em ordem pela js/ponte.js (veja a lista JOGO lá). Usa as globais que a ponte
   publica (Core, Mods, Mesa, AppConfig...). Comandos que rodam ao carregar só podem usar o
   que já foi definido neste arquivo ou nos anteriores. */
    /* ==========================================================================
       LIMPEZA DE ESTADO VISUAL (sanitizeUIState)
       Remove classes e elementos residuais que causam bugs gráficos.
       ========================================================================== */
    function sanitizeUIState() {
      document.querySelectorAll('.dragging-source').forEach(el => el.classList.remove('dragging-source'));
      document.querySelectorAll('.long-pressing').forEach(el => el.classList.remove('long-pressing'));
      document.querySelectorAll('#fx-layer .drag-ghost').forEach(el => el.remove());
      clearDropHighlights();
      if (!G) return;
      const me = G.players.find(p => p.id === myPlayerId);
      // Fora da sua vez não há seleção (ela não sobra de uma jogada para a outra)
      if (!me || G.phase !== 'PLAY' || G.players[G.turnIdx] !== me) {
        selectedHandIds.clear();
        selectedOpenIds.clear();
      } else {
        const handIds = new Set(me.hand.map(c => c.id));
        const openIds = new Set(me.open.map(c => c.id));
        [...selectedHandIds].forEach(id => { if (!handIds.has(id)) selectedHandIds.delete(id); });
        [...selectedOpenIds].forEach(id => { if (!openIds.has(id)) selectedOpenIds.delete(id); });
      }
      if (G.phase !== 'SWAP') swapHandId = null;
    }

    function syncMyAvatarPreview() {
      const src = myCustomAvatar || AvatarModule.getDefaultAvatar('human', null);
      document.getElementById('img-my-avatar').src = src;
      if (isHost) {
        lobbySlots[0].avatar = src;
        renderLobbySlots();
        broadcastLobby();
      } else {
        sendProfileToHost();
      }
    }

    function refreshLogPanelUI() {
      const box = document.getElementById('box-session-log');
      const saved = LoggerModule.getSavedSession();
      const net = NetLog.get();
      const matches = saved && saved.matches ? saved.matches.length : 0;
      // Mostra o log se houver partidas gravadas OU eventos de rede (convidados também)
      if (matches === 0 && net.events.filter(e => e.ev !== 'app_start').length === 0) {
        box.style.display = 'none';
        return;
      }
      box.style.display = 'flex';
      const totalTurns = matches ? saved.matches.reduce((acc, m) => acc + (m.turns ? m.turns.length : 0), 0) : 0;
      const problems = net.events.filter(e => /error|lost|timeout|slow|fail|gap/.test(e.ev)).length;
      document.getElementById('lbl-log-summary').textContent =
        `${matches} partida(s), ${totalTurns} jogadas · ${net.events.length} evento(s) de conexão` +
        (problems ? ` (${problems} com problema)` : '') + '. Baixe ou copie para trazer à conversa.';
    }

    function loadSavedSetup() {
      SoundEngine.updateMuteButtons();
      const savedName = Store.get('sh_player_name');
      if (savedName) {
        const clean = sanitizeName(savedName);
        document.getElementById('inp-name').value = clean;
        lobbySlots[0].name = clean;
      }
      syncMyAvatarPreview();

      const savedRules = Store.get('sh_rules');
      if (savedRules) {
        try {
          const r = JSON.parse(savedRules);
          document.getElementById('sel-decks').value = r.decks || '1';
          document.getElementById('sel-jokers').value = r.jokers ?? '1';
          document.getElementById('chk-p2').checked = r.p2 ?? true;
          document.getElementById('sel-draw2').value = r.draw2 || '1';
          document.getElementById('chk-p7').checked = r.p7 ?? true;
          document.getElementById('chk-p10').checked = r.p10 ?? true;
          document.getElementById('sel-after10').value = r.after10 || 'next';
          document.getElementById('chk-pjoker').checked = r.pjoker ?? true;
          document.getElementById('sel-multijoker').value = r.multijoker || 'once';
          document.getElementById('chk-p48').checked = r.p48 ?? true;
          document.getElementById('sel-48mode').value = r.mode48 || 'sequence';
          document.getElementById('chk-48burn').checked = r.burn48 ?? false;
          document.getElementById('sel-48count').value = String(r.count48 === 4 ? 4 : 8);
          document.getElementById('inp-bigpile').value = sanitizeBigPile(r.bigPile, r.decks === 2 ? 2 : 1);
          const t = sanitizeRules(r);
          document.getElementById('sel-timer').value = String(t.timer);
          document.getElementById('sel-timeout').value = t.timeout;
          document.getElementById('sel-drop').value = t.drop;
        } catch (e) {}
      }
      lastDecksForBigPile = parseInt(document.getElementById('sel-decks').value, 10) === 2 ? 2 : 1;
      renderScoreboard();
      renderLobbySlots();
      refreshLogPanelUI();
      showView('home', { replace: true });

      autoJoinFromUrl();
      runShortcutFromUrl();
    }

    // Atalhos do app instalado (manifest.json → shortcuts): ?atalho=bots ou ?atalho=sala.
    // Só abre a tela certa; nada começa sem o toque da pessoa além do que o atalho pede.
    function runShortcutFromUrl() {
      const params = new URLSearchParams(window.location.search);
      const atalho = params.get('atalho');
      if (!atalho || params.get('sala')) return;
      try { history.replaceState({ view: 'home' }, '', window.location.pathname + '#home'); } catch (e) {}
      if (atalho === 'bots') document.getElementById('btn-play-bots').click();
      else if (atalho === 'sala' && !document.getElementById('btn-create-host').hidden) document.getElementById('btn-create-host').click();
    }

    // Ao trocar a quantidade de baralhos, o padrão acompanha (12 ↔ 20), a menos que o valor tenha sido editado
    let lastDecksForBigPile = 1;
    function syncBigPileInput(decks) {
      const inp = document.getElementById('inp-bigpile');
      let v = sanitizeBigPile(inp.value, decks);
      if (decks !== lastDecksForBigPile && v === defaultBigPile(lastDecksForBigPile)) v = defaultBigPile(decks);
      lastDecksForBigPile = decks;
      if (String(inp.value) !== String(v)) inp.value = v;
      return v;
    }

    function getRulesFromUI() {
      const playerCount = lobbySlots.length;
      let decks = parseInt(document.getElementById('sel-decks').value, 10);
      if (playerCount >= 6) {
        decks = 2;
        document.getElementById('sel-decks').value = '2';
      }
      let maxJokers = decks * 2;
      let jokers = parseInt(document.getElementById('sel-jokers').value, 10);
      if (jokers > maxJokers) {
        jokers = maxJokers;
        document.getElementById('sel-jokers').value = String(maxJokers);
      }

      // Coringa desligado = Coringa fora do baralho
      const pjoker = document.getElementById('chk-pjoker').checked;
      document.getElementById('sel-jokers').disabled = !pjoker;
      if (!pjoker) jokers = 0;

      const rules = {
        decks,
        jokers,
        p2: document.getElementById('chk-p2').checked,
        draw2: parseInt(document.getElementById('sel-draw2').value, 10),
        p7: document.getElementById('chk-p7').checked,
        p10: document.getElementById('chk-p10').checked,
        after10: document.getElementById('sel-after10').value,
        pjoker,
        multijoker: document.getElementById('sel-multijoker').value,
        p48: document.getElementById('chk-p48').checked,
        mode48: document.getElementById('sel-48mode').value,
        burn48: document.getElementById('chk-48burn').checked,
        count48: document.getElementById('sel-48count').value === '4' ? 4 : 8,
        bigPile: syncBigPileInput(decks),
        // Cronômetro: configuração da mesa (fica fora das predefinições e das regras próprias)
        timer: parseInt(document.getElementById('sel-timer').value, 10) || 0,
        timeout: document.getElementById('sel-timeout').value,
        // Queda de conexão: bot assume na hora ou a mesa espera (também fora das predefinições)
        drop: document.getElementById('sel-drop').value === 'wait' ? 'wait' : 'bot'
      };
      document.getElementById('sel-timeout').disabled = !rules.timer;
      Store.set('sh_rules', JSON.stringify(rules));
      return rules;
    }
