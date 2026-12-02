'use strict';
/* js/jogo/90-eventos.js · EVENTOS E INÍCIO
   Liga os botões e eventos da página e faz o que roda ao abrir o jogo. Por isso fica por último: tudo o que ele usa já está definido.
   Onde mexer: o que um botão faz ou o que acontece ao abrir o app.
   Script clássico (não é módulo): divide o escopo global com os outros arquivos de js/jogo/,
   carregados em ordem pela js/ponte.js (veja a lista JOGO lá). Usa as globais que a ponte
   publica (Core, Mods, Mesa, AppConfig...). Comandos que rodam ao carregar só podem usar o
   que já foi definido neste arquivo ou nos anteriores. */
    /* ==========================================================================
       12. EVENTOS DE INTERFACE E UPLOAD DE FOTO
       ========================================================================== */
    document.getElementById('btn-mute-lobby').addEventListener('click', () => SoundEngine.toggleMute());
    document.getElementById('btn-mute-game').addEventListener('click', () => SoundEngine.toggleMute());
    // Placar da sessão na mesa (menu ⋯ ou painel lateral; bots aparecem à parte, fora do ranking)
    function renderBoardOverlay() {
      const list = document.getElementById('board-overlay-list');
      list.innerHTML = leaderboardHtml(sessionRecords, 'Nenhuma partida terminada nesta sessão ainda.', true);
      const room = joinRoomCode || roomCode;
      document.getElementById('lbl-board-overlay-note').textContent =
        (room ? `Sala ${room}` : 'Partidas locais') + ` · ${sessionRecords.length} partida(s) · simulação e tutorial não contam`;
    }
    document.getElementById('btn-board-game').addEventListener('click', () => {
      renderBoardOverlay();
      openBoard('board');
    });
    document.getElementById('btn-history-game').addEventListener('click', () => openBoard('history'));
    document.getElementById('btn-rules-game').addEventListener('click', () => openBoard('rules'));
    document.getElementById('btn-powers-game').addEventListener('click', () => openBoard('powers'));
    // Menu ⋯ da mesa: abre embaixo do botão; fecha ao escolher um item, ao tocar fora ou com Esc
    const gameMenu = document.getElementById('game-menu');
    const gameMenuBtn = document.getElementById('btn-game-menu');
    function setGameMenu(open) {
      gameMenu.hidden = !open;
      gameMenuBtn.setAttribute('aria-expanded', String(open));
      if (open) gameMenu.querySelector('.menu-item:not([hidden])')?.focus({ preventScroll: true });
    }
    gameMenuBtn.addEventListener('click', () => setGameMenu(gameMenu.hidden));
    gameMenu.addEventListener('click', (e) => {
      // o som fica aberto para ver o novo estado; o resto fecha
      if (e.target.closest('.menu-item') && !e.target.closest('#btn-mute-game, #btn-hand-side, #btn-play-side')) setGameMenu(false);
    });
    document.addEventListener('pointerdown', (e) => {
      if (!gameMenu.hidden && !gameMenu.contains(e.target) && !gameMenuBtn.contains(e.target)) setGameMenu(false);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (!gameMenu.hidden) { setGameMenu(false); gameMenuBtn.focus(); return; }
      const ov = document.getElementById('board-overlay');
      if (ov.classList.contains('show')) { ov.classList.remove('show'); gameMenuBtn.focus(); }
    });
    document.getElementById('btn-leave').addEventListener('click', () => setGameMenu(false));
    const closeBoardOverlay = () => document.getElementById('board-overlay').classList.remove('show');
    document.getElementById('btn-board-close').addEventListener('click', closeBoardOverlay);
    document.getElementById('board-overlay').addEventListener('click', (e) => { if (e.target.id === 'board-overlay') closeBoardOverlay(); });

    /* Folha de baixo (celular): arrastar para baixo pela alça ou pelo cabeçalho (abas) fecha.
       A alça era só desenho e não arrastava (teste jogado, 2026-12-02). Só no modo folha
       (o painel fixo ao lado da mesa não arrasta). Um toque sem arrastar continua sendo toque. */
    (() => {
      const ov = document.getElementById('board-overlay');
      const box = ov.querySelector('.card-box');
      const SHEET_MQ = window.matchMedia('(max-width: 1099px), (max-height: 599px)');
      let arr = null; // { id, y0, dy, t0, ativo }
      const solta = (fechar) => {
        box.classList.remove('arrastando');
        box.style.removeProperty('transform');
        if (fechar) closeBoardOverlay();
        arr = null;
      };
      box.addEventListener('pointerdown', (e) => {
        if (!ov.classList.contains('show') || ov.classList.contains('docked') || !SHEET_MQ.matches) return;
        if (!e.target.closest('.sheet-grab, .card-box > .row')) return;
        arr = { id: e.pointerId, y0: e.clientY, dy: 0, t0: Date.now(), ativo: false };
      });
      box.addEventListener('pointermove', (e) => {
        if (!arr || e.pointerId !== arr.id) return;
        arr.dy = Math.max(0, e.clientY - arr.y0);
        if (!arr.ativo && arr.dy > 8) { arr.ativo = true; box.classList.add('arrastando'); try { box.setPointerCapture(e.pointerId); } catch (err) {} }
        if (arr.ativo) box.style.setProperty('transform', `translateY(${arr.dy}px)`);
      });
      const fim = (e) => {
        if (!arr || e.pointerId !== arr.id) return;
        if (!arr.ativo) { arr = null; return; }
        const rapido = arr.dy / Math.max(1, Date.now() - arr.t0) > 0.6; // puxão rápido também fecha
        solta(arr.dy > Math.min(140, box.offsetHeight * 0.3) || (rapido && arr.dy > 60));
      };
      box.addEventListener('pointerup', fim);
      box.addEventListener('pointercancel', (e) => { if (arr && e.pointerId === arr.id) solta(false); });
      // depois de arrastar, o soltar não vira clique numa aba (só o clique logo em seguida:
      // muitas vezes o navegador nem manda clique depois de um arrasto)
      let arrastouEm = 0;
      box.addEventListener('click', (e) => { if (Date.now() - arrastouEm < 400) { e.stopPropagation(); e.preventDefault(); arrastouEm = 0; } }, true);
      box.addEventListener('pointerup', () => { if (box.classList.contains('arrastando')) arrastouEm = Date.now(); }, true);
    })();

    /* Câmera dentro do navegador: abrir o app de câmera do celular faz alguns
       navegadores (ex.: Firefox no Android) descartarem a página por falta de
       memória — ela recarrega e a foto se perde. Aqui a foto é tirada na própria página. */
    let cameraStream = null;
    let cameraFacing = 'user';

    function stopCamera() {
      if (cameraStream) cameraStream.getTracks().forEach(t => t.stop());
      cameraStream = null;
      document.getElementById('camera-video').srcObject = null;
    }

    async function startCamera() {
      stopCamera();
      const video = document.getElementById('camera-video');
      const msg = document.getElementById('camera-msg');
      msg.textContent = 'Abrindo a câmera...';
      try {
        cameraStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: cameraFacing, width: { ideal: 640 }, height: { ideal: 640 } },
          audio: false
        });
        video.srcObject = cameraStream;
        video.classList.toggle('mirror', cameraFacing === 'user');
        await video.play().catch(() => {});
        msg.textContent = 'Centralize o rosto no círculo';
      } catch (e) {
        const denied = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError');
        msg.textContent = denied
          ? 'Permissão da câmera negada. Libere nas configurações do navegador ou use 📁 Arquivo.'
          : 'Não foi possível abrir a câmera. Use 📁 Arquivo.';
      }
    }

    function closeCameraModal() {
      stopCamera();
      document.getElementById('modal-camera').classList.remove('active');
    }

    document.getElementById('btn-camera-photo').addEventListener('click', () => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.isSecureContext) {
        document.getElementById('inp-file-camera').click(); // navegador sem suporte: app de câmera
        return;
      }
      document.getElementById('modal-camera').classList.add('active');
      startCamera();
    });

    document.getElementById('btn-camera-flip').addEventListener('click', () => {
      cameraFacing = cameraFacing === 'user' ? 'environment' : 'user';
      startCamera();
    });

    document.getElementById('btn-camera-cancel').addEventListener('click', closeCameraModal);

    document.getElementById('btn-camera-shot').addEventListener('click', () => {
      const video = document.getElementById('camera-video');
      if (!cameraStream || !video.videoWidth) return;
      const dataUrl = AvatarModule.drawableToAvatar(video, video.videoWidth, video.videoHeight, cameraFacing === 'user');
      myCustomAvatar = dataUrl;
      Store.set('sh_player_avatar', dataUrl);
      syncMyAvatarPreview();
      SoundEngine.select();
      closeCameraModal();
    });
    document.getElementById('btn-gallery-photo').addEventListener('click', () => {
      document.getElementById('inp-file-gallery').click();
    });
    document.getElementById('btn-reset-photo').addEventListener('click', () => {
      myCustomAvatar = null;
      Store.remove('sh_player_avatar');
      syncMyAvatarPreview();
    });

    function handleAvatarInput(e) {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      AvatarModule.processImageFile(
        file,
        (dataUrl) => {
          myCustomAvatar = dataUrl;
          Store.set('sh_player_avatar', dataUrl);
          syncMyAvatarPreview();
        },
        (errMsg) => showInvalidWarning(errMsg)
      );
      e.target.value = '';
    }

    const syncJokerSelect = () => {
      document.getElementById('sel-jokers').disabled = !document.getElementById('chk-pjoker').checked;
    };
    document.getElementById('chk-pjoker').addEventListener('change', syncJokerSelect);
    setTimeout(syncJokerSelect, 0);

    // Aviso: sem nenhuma forma de queimar o monte, as cartas nunca saem do jogo
    const syncBurnWarning = () => {
      const p10 = document.getElementById('chk-p10').checked;
      const burn48 = document.getElementById('chk-p48').checked && document.getElementById('chk-48burn').checked;
      document.getElementById('warn-no-burn').style.display = (!p10 && !burn48) ? 'block' : 'none';
    };
    ['chk-p10', 'chk-p48', 'chk-48burn'].forEach(id => document.getElementById(id).addEventListener('change', syncBurnWarning));
    setTimeout(syncBurnWarning, 0);
    document.getElementById('sel-decks').addEventListener('change', (e) => syncBigPileInput(e.target.value === '2' ? 2 : 1));
    document.getElementById('inp-bigpile').addEventListener('change', () => getRulesFromUI());

    document.getElementById('inp-file-camera').addEventListener('change', handleAvatarInput);
    document.getElementById('inp-file-gallery').addEventListener('change', handleAvatarInput);

    document.getElementById('inp-name').addEventListener('input', (e) => {
      const val = sanitizeName(e.target.value);
      Store.set('sh_player_name', val);
      if (isHost) {
        lobbySlots[0].name = val;
        renderLobbySlots();
        clearTimeout(window.__nameTimer);
        window.__nameTimer = setTimeout(broadcastLobby, 400);
      } else {
        clearTimeout(window.__nameTimer);
        window.__nameTimer = setTimeout(sendProfileToHost, 400);
      }
    });

    document.getElementById('btn-add-bot').addEventListener('click', () => {
      if (lobbySlots.length >= 6) return;
      SoundEngine.select();
      const keys = ['easy', 'medium', 'hard'];
      const pKey = keys[lobbySlots.length % 3];
      lobbySlots.push({
        id: 'bot_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
        name: AppConfig.AI_PERSONAS[pKey].name,
        type: 'bot',
        persona: pKey,
        avatar: AvatarModule.getDefaultAvatar('bot', pKey)
      });
      renderLobbySlots();
    });

    document.querySelectorAll('[data-board]').forEach(btn => btn.addEventListener('click', () => {
      boardTab = btn.dataset.board;
      renderScoreboard();
    }));

    document.getElementById('btn-reset-scores').addEventListener('click', async () => {
      SoundEngine.select();
      if (boardTab === 'session') {
        if (!isHost) return;
        sessionRecords = [];
        joinedConns().forEach(c => netSend(c, { type: 'SESSION', session: sessionRecords }));
      } else {
        if (!(await askDialog({ text: 'Apagar todo o histórico de partidas guardado neste aparelho?', ok: 'Apagar', danger: true }))) return;
        Store.remove(HISTORY_KEY);
      }
      renderScoreboard();
    });

    document.getElementById('btn-download-log').addEventListener('click', () => {
      SoundEngine.select();
      LoggerModule.downloadLastSession();
    });

    /* Copiar texto no toque. O Safari (iPhone) só aceita a cópia dentro do próprio toque:
       o texto é montado na hora, da memória (sem esperar o IndexedDB), e a cópia é pedida
       sem nenhuma espera antes. Se a área de transferência moderna recusar, tenta o
       método antigo (seleção + copiar); se nada der certo, quem chamou baixa o arquivo. */
    function copyTextInGesture(text) {
      const legacyCopy = () => {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.cssText = 'position:fixed; top:0; left:0; width:1px; height:1px; opacity:0;';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        try { ta.setSelectionRange(0, text.length); } catch (e) {}
        let ok = false;
        try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
        ta.remove();
        return ok;
      };
      if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext) {
        return navigator.clipboard.writeText(text).then(() => 'clipboard', () => (legacyCopy() ? 'legacy' : false));
      }
      return Promise.resolve(legacyCopy() ? 'legacy' : false);
    }

    document.getElementById('btn-copy-log').addEventListener('click', () => {
      const saved = LoggerModule.getExport();
      if (!saved) return;
      const btn = document.getElementById('btn-copy-log');
      copyTextInGesture(JSON.stringify(saved)).then((how) => {
        nlog('log_copied', { how: how || 'download' });
        if (!how) {
          LoggerModule.downloadLastSession();
          return;
        }
        const old = btn.textContent;
        btn.textContent = '✅ Log Copiado!';
        setTimeout(() => { btn.textContent = old; }, 2000);
      });
    });

    document.getElementById('btn-start-match').addEventListener('click', () => {
      if (!isHost) return;
      const sim = document.getElementById('chk-sim-bots').checked;
      if (sim && clientConns.length > 0) {
        showInvalidWarning('Há jogadores conectados: desmarque "Simular só bots" para jogar com eles.');
        return;
      }
      if (lobbySlots.length < 3) {
        showInvalidWarning('São precisos pelo menos 3 jogadores: adicione um bot.');
        return;
      }
      if (clientConns.length > 0) keepScreenAwake(true);
      startNewMatch(false, sim ? 'sim' : 'normal');
    });

    document.getElementById('btn-tutorial').addEventListener('click', () => {
      if (!garantirModoLocal()) return;
      if (clientConns.length > 0) {
        showInvalidWarning('O tutorial é só para você: feche a sala online antes.');
        return;
      }
      tutorialSeen = new Set();
      lastTipTurn = -1;
      startNewMatch(false, 'tutorial');
    });

    document.getElementById('btn-rematch').addEventListener('click', () => {
      if (!isHost) return;
      if (currentMode === 'escalada' && window.EscaladaTela) { EscaladaTela.continuar(); return; }
      // Depois do tutorial, a "Nova Rodada" já é uma partida normal
      startNewMatch(true, currentMode === 'tutorial' ? 'normal' : currentMode);
    });

    document.getElementById('btn-coach-ok').addEventListener('click', closeCoach);

    // Só bots ainda têm cartas (humanos escaparam ou caíram e um bot assumiu)
    function onlyBotsLeft() {
      if (!G || G.phase !== 'PLAY') return false;
      const active = G.players.filter(p => !p.escaped);
      return active.length > 1 && active.every(p => p.type === 'bot');
    }

    function activateTurbo(byName) {
      if (!G || G.phase !== 'PLAY' || turboMode) return;
      if (G.mode !== 'sim' && !onlyBotsLeft()) return;
      turboMode = true;
      G.turbo = true;
      G.bannerText = `⏩ Acelerando até o fim${byName ? ' (pedido de ' + byName + ')' : ''}...`;
      nlog('turbo', { by: byName || 'host' });
      broadcastState();
      renderGame();
      scheduleBotIfNeeded();
    }

    function requestTurbo() {
      if (!G || G.phase !== 'PLAY') return;
      if (isHost) activateTurbo(null);
      else if (hostConn) netSend(hostConn, { type: 'TURBO' });
    }

    document.getElementById('btn-turbo').addEventListener('click', requestTurbo);
    document.getElementById('btn-turbo-big').addEventListener('click', requestTurbo);

    document.querySelectorAll('.react-btn').forEach(btn => {
      btn.addEventListener('click', () => sendReaction(btn.dataset.emoji));
    });

    // Mouse: a roda rola a mão na horizontal (desktop)
    document.getElementById('hand-dock').addEventListener('click', () => setHandOpen(true));
    document.getElementById('btn-hand-close').addEventListener('click', () => { setHandOpen(!handOpen); SoundEngine.select(); });
    document.getElementById('my-hand-cards').addEventListener('wheel', (e) => {
      const el = e.currentTarget;
      if (el.scrollWidth <= el.clientWidth) return;
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        el.scrollLeft += e.deltaY;
        e.preventDefault();
      }
    }, { passive: false });

    // Ao voltar para a aba/app, limpa resíduos visuais de gestos interrompidos
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && G) { sanitizeUIState(); renderGame(); }
    });
    window.addEventListener('blur', () => sanitizeUIState());

    document.getElementById('btn-ready-swap').addEventListener('click', () => {
      sendOrExecuteAction({ type: 'READY_SWAP' });
    });

    document.getElementById('btn-play-selected').addEventListener('click', (e) => {
      if (e.currentTarget.dataset.passar === '1' && !selectedHandIds.size && !selectedOpenIds.size) { sendOrExecuteAction({ type: 'PASS_TURN' }); return; }
      attemptLocalPlay(Array.from(selectedHandIds), Array.from(selectedOpenIds));
    });

    document.getElementById('btn-pickup-pile').addEventListener('click', () => {
      if (!G || G.phase !== 'PLAY') return;
      const me = G.players.find(p => p.id === myPlayerId) || G.players[0];
      const check = RulesEngine.canPlayerPickupPile(G, me);
      if (!check.allowed) {
        showInvalidWarning(check.reason);
        return;
      }
      if (G.escalada && window.EscaladaTela && EscaladaTela.aoPegarMonte(me)) return; // escolhas de relíquia e melhoria
      sendOrExecuteAction({ type: 'PICKUP_PILE' });
    });

    document.getElementById('btn-speed-tap').addEventListener('click', () => {
      sendOrExecuteAction({ type: 'SPEED_TAP' });
    });

    function returnToLobbyScreen() {
      clearTimeout(aiTimeout);
      stopTurnClock();
      turboMode = false;
      coachOpen = false;
      document.getElementById('coach-bubble').classList.remove('show');
      const daEscalada = !!(G && window.EscaladaTela && EscaladaTela.aoSairDaMesa(G)); // aplica o resultado da run
      if (G && G.phase !== 'GAMEOVER') G.phase = 'ABANDONED'; // para os bots
      saveHostResume(); // partida abandonada: não há o que retomar
      document.getElementById('modal-gameover').classList.remove('active');
      showLobbyAfterGame();
      if (daEscalada) showView('run', { replace: true });
      refreshLogPanelUI();
    }

    document.getElementById('btn-leave').addEventListener('click', returnToLobbyScreen);
    document.getElementById('btn-play-again').addEventListener('click', returnToLobbyScreen);

    NetLog.log('app_start', { version: AppConfig.VERSION, build: AppConfig.BUILD, device: getDeviceId().slice(-6), viaInvite: /[?&]sala=/.test(location.search), env: AppConfig.ENV, protocol: AppConfig.PROTOCOL });
    // Mostra a versão/build no topo do lobby (ajuda a saber qual versão o celular está rodando)
    (() => {
      // (o subtítulo do topo é escrito por showView: build no Início, nome da tela nas outras)
      // Selo BETA / LOCAL: deixa claro que não é a versão oficial (salas separadas)
      const badge = document.getElementById('lbl-env-badge');
      if (badge && AppConfig.ENV !== 'prod') {
        badge.textContent = AppConfig.ENV === 'beta' ? 'BETA' : 'LOCAL';
        badge.hidden = false;
      }
    })();
    // Mantém o resumo do log atualizado enquanto o lobby está aberto
    setInterval(() => {
      if (document.getElementById('screen-lobby').classList.contains('active')) refreshLogPanelUI();
    }, 5000);

    // Libera o áudio no primeiro gesto em qualquer lugar da página (ex.: convidado que
    // entrou pelo link e só rolou a tela). Chrome/Firefox/Safari só aceitam o desbloqueio
    // em pointerup/touchend/click/keydown — o pointerdown de um toque não conta.
    // Fica sempre ligado: no iPhone, trocar de app ou receber uma ligação interrompe o áudio,
    // e só um gesto o retoma (sem isso, os sons dos bots ficavam mudos até um toque que tocasse som).
    const AUDIO_UNLOCK_EVENTS = ['pointerup', 'touchend', 'click', 'keydown'];
    const unlockAudio = () => { if (!SoundEngine.isReady()) SoundEngine.init(); };
    AUDIO_UNLOCK_EVENTS.forEach(ev => document.addEventListener(ev, unlockAudio, { capture: true, passive: true }));

    loadSavedSetup();
    if (!/[?&]sala=/.test(location.search)) offerHostResume();
    // Logs carregados do IndexedDB: atualiza o resumo do log no lobby
    Promise.all([LoggerModule.ready, NetLog.ready]).then((r) => {
      nlog('log_storage', { idb: r[0].idb && r[1].idb, matches: r[0].matches, migrated: r[0].migrated || undefined, pending: r[0].pending || undefined });
      refreshLogPanelUI();
    }, () => {});
