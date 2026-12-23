'use strict';
/* js/jogo/40-partida.js · FLUXO DA PARTIDA
   Cronômetro da jogada, começar a partida, executar jogadas (todas passam por executePlayerAction → Core.apply), registro para replay e retomada do host.
   Onde mexer: o que acontece em volta de uma jogada: som, animação, log, rede, vez dos bots. As REGRAS ficam no motor (js/nucleo/motor.js).
   Script clássico (não é módulo): divide o escopo global com os outros arquivos de js/jogo/,
   carregados em ordem pela js/ponte.js (veja a lista JOGO lá). Usa as globais que a ponte
   publica (Core, Mods, Mesa, AppConfig...). Comandos que rodam ao carregar só podem usar o
   que já foi definido neste arquivo ou nos anteriores. */
    /* ---- Cronômetro da jogada (regras: timer em segundos, timeout = o que acontece) ----
       Só o host mede o tempo (G.turnEndsAt, no relógio dele). Os convidados recebem quanto
       falta (turnMsLeft) a cada atualização da mesa e contam no próprio relógio.
       Vale para jogadores humanos na partida normal (não na simulação nem no tutorial):
       na troca de cartas (quem ainda não tocou em Pronto) e em cada vez de jogar. */
    let turnTimer = null;
    let turnClockKey = '';
    const TIMER_GRACE_MS = 4000; // folga depois de o host voltar de segundo plano
    let guestClockEndsAt = 0; // convidado: fim do tempo no relógio deste aparelho
    function timerSecs() {
      return G && G.mode === 'normal' && G.rules && [15, 30, 60].includes(G.rules.timer) ? G.rules.timer : 0;
    }
    function syncTurnClock() {
      if (!isHost || !G) return;
      const secs = timerSecs();
      let key = '';
      if (secs && G.phase === 'SWAP' && G.players.some(p => p.type === 'human' && !p.readySwap)) key = 'SWAP|' + matchStartedAt;
      else if (secs && G.phase === 'PLAY') {
        const p = G.players[G.turnIdx];
        if (p && p.type === 'human' && !p.escaped) key = `PLAY|${G.turnCounter || 0}|${G.turnIdx}`;
      }
      if (key === turnClockKey) return;
      turnClockKey = key;
      clearTimeout(turnTimer);
      turnTimer = null;
      if (!key) delete G.turnEndsAt;
      else {
        G.turnEndsAt = Date.now() + secs * 1000;
        turnTimer = setTimeout(onTurnTimeout, secs * 1000 + 60);
      }
      renderClock(); // a contagem na tela acompanha na hora (sem esperar o próximo desenho)
    }
    function stopTurnClock() {
      clearTimeout(turnTimer);
      turnTimer = null;
      turnClockKey = '';
      if (G) delete G.turnEndsAt;
      renderClock();
    }
    // Fim do tempo: o bot joga pela pessoa (padrão), ela recolhe o monte, ou só um aviso
    function onTurnTimeout() {
      turnTimer = null;
      if (!isHost || !G || !timerSecs()) return;
      const how = G.rules.timeout || 'bot';
      if (how === 'warn') return; // cada aparelho mostra "Tempo!" e toca o alarme sozinho
      // Disparou bem atrasado: o host estava parado (app em segundo plano). As jogadas que
      // os convidados fizeram nesse meio-tempo ainda estão chegando: dá alguns segundos a elas
      // antes de jogar por alguém.
      if (G.turnEndsAt && Date.now() - G.turnEndsAt > 2000) {
        nlog('timer_grace', { lateS: Math.round((Date.now() - G.turnEndsAt) / 1000) });
        G.turnEndsAt = Date.now() + TIMER_GRACE_MS;
        turnTimer = setTimeout(onTurnTimeout, TIMER_GRACE_MS + 60);
        broadcastState();
        renderClock();
        return;
      }
      if (G.phase === 'SWAP') {
        G.players.filter(p => p.type === 'human' && !p.readySwap)
          .forEach(p => { if (G.phase === 'SWAP') executePlayerAction(p.id, { type: 'READY_SWAP', byTimer: true }); });
        return;
      }
      if (G.phase !== 'PLAY') return;
      const p = G.players[G.turnIdx];
      if (!p || p.type !== 'human' || turnClockKey !== `PLAY|${G.turnCounter || 0}|${G.turnIdx}`) return;
      let action = null;
      if (G.vezExtra === p.id) action = { type: 'PASS_TURN' }; // toda vez extra é opcional: o tempo acabou, passa
      if (!action && how === 'pickup' && G.discard.length > 0 && RulesEngine.canPlayerPickupPile(G, p).allowed) action = { type: 'PICKUP_PILE' };
      if (!action) action = AIEngine.decideTurnAction(G, G.turnIdx);
      if (action) executePlayerAction(p.id, { ...action, byTimer: true });
    }
    // Contagem na mesa (todos os aparelhos). Só roda um relógio de 250 ms enquanto há tempo correndo.
    let clockInterval = null;
    let clockAlerted = '';
    function renderClock() {
      const el = document.getElementById('lbl-clock');
      const end = G && (G.phase === 'PLAY' || G.phase === 'SWAP') ? clockEndsAt() : 0;
      el.hidden = !end;
      if (!end) {
        if (clockInterval) { clearInterval(clockInterval); clockInterval = null; }
        return;
      }
      if (!clockInterval) clockInterval = setInterval(renderClock, 250);
      const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      const me = G.players.find(p => p.id === myPlayerId);
      const mine = !!me && me.type === 'human' &&
        ((G.phase === 'PLAY' && G.players[G.turnIdx] === me) || (G.phase === 'SWAP' && !me.readySwap));
      const txt = left > 0 ? String(left) : 'Tempo!'; // o ícone ⏱ vem do CSS (some em tela estreita)
      if (el.textContent !== txt) el.textContent = txt;
      el.classList.toggle('clock-mine', mine);
      el.classList.toggle('clock-low', left <= 5);
      el.setAttribute('aria-label', left > 0 ? `Tempo da vez: ${left} segundos` : 'Tempo esgotado');
      // Avisos só para quem está com o tempo correndo: 5 s (vibra e fala) e fim (alarme)
      const key = `${G.phase}|${G.turnCounter || 0}|${end}`;
      if (mine && left > 0 && left <= 5 && clockAlerted !== key + '|5') { clockAlerted = key + '|5'; safeVibrate(40); announce('Faltam 5 segundos'); }
      if (mine && left === 0 && clockAlerted !== key + '|0') { clockAlerted = key + '|0'; safeVibrate([80, 60, 80]); SoundEngine.alarm(); announce('Tempo esgotado'); }
    }

    // Fim do tempo em qualquer aparelho (0 = sem cronômetro agora)
    function clockEndsAt() {
      if (!G || !timerSecs()) return 0;
      return isHost ? (G.turnEndsAt || 0) : guestClockEndsAt;
    }

    function broadcastState(fx = null) {
      syncTurnClock(); // antes de salvar e transmitir: a mesa já leva o tempo da vez nova
      saveHostResume(); // entrada, saída, bot assumindo: tudo que muda a mesa passa por aqui
      if (!isHost || clientConns.length === 0) return;
      // Uma versão nova por transmissão (antes subia uma vez por convidado)
      G.version = (G.version || 0) + 1;
      // fromRect é coordenada da tela de quem jogou: não serve para os outros aparelhos
      const cleanFx = fx ? { ...fx, fromRect: undefined } : null;
      // Só para conexões já aceitas (JOIN validado): quem ainda não entrou não recebe nada da mesa
      clientConns.forEach(c => { if (!c.__playerId) return; try { netSend(c, { type: 'STATE_SYNC', state: stateForNet(c.__playerId), fx: cleanFx }); } catch (e) {} });
    }

    // Entrada direta pelo link/QR (?sala=1234)
    function autoJoinFromUrl() {
      const params = new URLSearchParams(window.location.search);
      const sala = normalizeRoomCode(params.get('sala'));
      if (!ROOM_CODE_RE.test(sala)) {
        if (params.get('sala')) {
          // Link de uma versão antiga (código de 4 números) ou digitado errado
          document.getElementById('join-box').style.display = 'flex';
          setNetStatus('join-net-status', 'Este link de sala não é válido nesta versão do jogo. Peça um link novo ao host.', 'error');
          showView('home', { replace: true });
        }
        return;
      }
      document.getElementById('inp-room-code').value = sala;
      document.getElementById('lbl-invite-code').textContent = sala;
      showView('invite', { replace: true });
      // Quem já tem nome neste aparelho entra na hora (também ao recarregar a página durante
      // a partida); quem chega pela primeira vez confere nome e foto e toca em Entrar
      if (Store.get('sh_player_name')) joinRoom(sala);
      else document.getElementById('inp-name').focus();
    }

    function sendProfileToHost() {
      if (isHost || !hostConn || !hostConn.open) return;
      netSend(hostConn, {
        type: 'PROFILE',
        name: document.getElementById('inp-name').value.trim() || 'Jogador',
        avatar: myCustomAvatar || AvatarModule.getDefaultAvatar('human', null)
      });
    }

    /* ==========================================================================
       9. FLUXO DA PARTIDA E EXECUÇÃO DE JOGADAS
       ========================================================================== */
    // Modo da partida: 'normal' | 'sim' (só bots, você assiste) | 'tutorial'
    let currentMode = 'normal';
    let turboMode = false;
    let tutorialSeen = new Set();
    let coachOpen = false;

    function buildSlotsForMode(mode) {
      if (mode === 'tutorial') {
        return [
          { ...lobbySlots[0] },
          { id: 'tut_bot_1', name: 'Tio Barnabé', type: 'bot', persona: 'easy', avatar: AvatarModule.getDefaultAvatar('bot', 'easy') },
          { id: 'tut_bot_2', name: 'Madame Lola', type: 'bot', persona: 'easy', avatar: AvatarModule.getDefaultAvatar('bot', 'medium') }
        ];
      }
      if (mode === 'sim') {
        // O seu lugar vira um bot; você assiste à mesa a partir dele
        return lobbySlots.map(s => s.type === 'human'
          ? { id: 'sim_' + s.id, name: 'Bot Espelho', type: 'bot', persona: 'hard', avatar: AvatarModule.getDefaultAvatar('bot', 'hard') }
          : { ...s });
      }
      return lobbySlots.map(s => ({ ...s }));
    }

    /* ---- Registro para replay -----------------------------------------------------
       Toda ação que o host aplica (dele, dos convidados e dos bots) entra no log com o
       tempo desde o início da partida. A cada 20 ações grava a impressão digital da mesa.
       Ações que não poderiam valer naquele momento (fora da vez, fase errada) não entram. */
    let matchStartedAt = 0;
    let matchActionCount = 0;
    function compactAction(a) {
      // os campos a mais de uma jogada (Coroa, guardar um poder, opções da fechada) vão em "a"
      const resto = (a, fora) => { const o = {}; Object.keys(a).forEach(k => { if (!fora.includes(k)) o[k] = a[k]; }); return Object.keys(o).length ? { a: o } : {}; };
      const FORA = ['type', 'fromRect', 'tc', 'byTimer'];
      switch (a.type) {
        case 'PLAY_CARDS': return { h: a.handIds || [], o: a.openIds || [], ...resto(a, [...FORA, 'handIds', 'openIds']) };
        case 'SWAP_CARDS': return { h: a.handId, o: a.openId };
        case 'PLAY_BLIND': return { c: a.cardId, ...resto(a, [...FORA, 'cardId']) };
        case 'SPEED_WIN': return { i: a.idx };
        default: { // as demais (recolher com opções, ações dos poderes da Escalada): os campos da ação
          const { type, fromRect, tc, byTimer, ...campos } = a;
          return Object.keys(campos).length ? { a: campos } : null;
        }
      }
    }
    function recordReplayAction(playerId, action) {
      const entry = [Date.now() - matchStartedAt, playerId, action.type];
      const data = compactAction(action);
      if (data) entry.push(data);
      LoggerModule.logAction(entry);
      matchActionCount++;
    }
    // Um bot assumiu o lugar de alguém (caiu ou foi removido): na preparação isso conta
    // como "pronto" — sem jogada de ninguém — e o replay precisa saber
    function markReadyByTakeover(p) {
      if (!G) return;
      if (G.phase === 'SWAP' && !p.readySwap) recordReplayAction(p.id, { type: 'READY_AUTO' });
      Core.apply(G, p.id, { type: 'READY_AUTO' });
    }

    // A pessoa voltou antes do começo: pode trocar cartas de novo (o replay também refaz)
    function markBackInSwap(p) {
      if (!G || G.phase !== 'SWAP' || !p.readySwap) return;
      recordReplayAction(p.id, { type: 'UNREADY_RETURN' });
      Core.apply(G, p.id, { type: 'UNREADY_RETURN' });
    }

    function recordReplayCheck() {
      if (G && matchActionCount > 0 && matchActionCount % 20 === 0) LoggerModule.logCheck(matchActionCount, stateDigest(G));
    }

    /* ---- Retomada do host --------------------------------------------------------
       O host grava a partida em andamento a cada mudança (mesa, lugares, segredos dos
       convidados, código da sala). Se a página recarregar ou o celular fechar o app,
       ao abrir de novo o jogo oferece retomar: reabre a mesma sala, os convidados voltam
       sozinhos e um bot joga por eles até reconectarem. Vale por 30 minutos.
       A gravação roda no fim da mesma tarefa da jogada (microtarefa): se a página
       morrer, morre entre jogadas, e o log e a mesa gravada ficam sempre de acordo. */
    const RESUME_KEY = 'sh_host_resume';
    const RESUME_MAX_AGE_MS = 30 * 60 * 1000;
    const RESUMABLE = ['SWAP', 'SPEED_TIE', 'PLAY'];
    let resumeSavePending = false;

    function saveHostResume() {
      if (resumeSavePending) return;
      resumeSavePending = true;
      queueMicrotask(() => { resumeSavePending = false; writeHostResume(); });
    }

    function writeHostResume() {
      // Sem mesa (página acabou de abrir, oferta de retomada na tela): não mexe no que está gravado
      if (!isHost || !G) return;
      // Começou outra coisa: a oferta antiga deixa de valer
      const box = document.getElementById('resume-box');
      if (box) box.style.display = 'none';
      if (!RESUMABLE.includes(G.phase) || G.mode === 'tutorial') { Store.remove(RESUME_KEY); return; }
      Store.set(RESUME_KEY, JSON.stringify({
        v: 1, at: Date.now(), build: AppConfig.BUILD, protocol: AppConfig.PROTOCOL, env: AppConfig.ENV,
        roomCode, roomLocked, mode: currentMode, matchStartedAt, matchActionCount,
        log: LoggerModule.currentMatchRef(), lobbySlots, guestSecrets, sessionRecords, G
      }));
    }

    function loadHostResume() {
      let d = null;
      try { d = JSON.parse(Store.get(RESUME_KEY) || 'null'); } catch (e) { d = null; }
      const ok = d && d.v === 1 && d.G && Array.isArray(d.G.players) && RESUMABLE.includes(d.G.phase) &&
        Date.now() - d.at < RESUME_MAX_AGE_MS && d.protocol === AppConfig.PROTOCOL && d.env === AppConfig.ENV;
      if (!ok) { if (d) Store.remove(RESUME_KEY); return null; }
      return d;
    }

    // Ao abrir o jogo: se há partida interrompida deste aparelho como host, oferece retomar
    function offerHostResume() {
      const d = loadHostResume();
      const box = document.getElementById('resume-box');
      if (!d || !box) return;
      const mins = Math.max(1, Math.round((Date.now() - d.at) / 60000));
      const where = d.roomCode ? `na sala ${d.roomCode}` : 'contra os bots';
      document.getElementById('lbl-resume').textContent =
        `Sua partida ${where} (${d.G.players.length} jogadores) foi interrompida há ${mins} min.` +
        (d.roomCode ? ' Os convidados voltam sozinhos quando a sala reabrir.' : '');
      box.style.display = 'flex';
      // O log da partida vem do IndexedDB: espera ele carregar para continuar na mesma partida
      document.getElementById('btn-resume').onclick = () => {
        LoggerModule.ready.then(() => resumeHostMatch(d), () => resumeHostMatch(d));
      };
      document.getElementById('btn-resume-discard').onclick = () => {
        Store.remove(RESUME_KEY);
        box.style.display = 'none';
        nlog('host_resume_discarded', { awayS: Math.round((Date.now() - d.at) / 1000) });
      };
    }

    function resumeHostMatch(d) {
      document.getElementById('resume-box').style.display = 'none';
      SoundEngine.init();
      Sessao.retomarComoDono();
      lobbySlots = d.lobbySlots;
      Object.keys(guestSecrets).forEach(k => { delete guestSecrets[k]; });
      Object.assign(guestSecrets, d.guestSecrets || {});
      sessionRecords = Array.isArray(d.sessionRecords) ? d.sessionRecords : [];
      currentMode = d.mode || 'normal';
      matchStartedAt = d.matchStartedAt || Date.now();
      matchActionCount = d.matchActionCount || 0;
      turboMode = false;
      coachOpen = false;
      speedLock = false;
      G = d.G;
      // Os convidados podem ter recebido uma versão um pouco mais nova: a retomada passa à frente
      G.version = (G.version || 0) + 1000;
      G.turbo = false;
      const logOk = LoggerModule.resumeSession(d.log);
      nlog('host_resumed', { phase: G.phase, actions: matchActionCount, online: !!d.roomCode, awayS: Math.round((Date.now() - d.at) / 1000), log: logOk });
      // Os convidados estão fora até reconectarem: um bot joga por eles (como numa queda)
      const away = G.players.filter(p => p.id !== myPlayerId && (p.type === 'human' || p.disconnected));
      // Quem já estava com bot continua com bot; os outros seguem a regra da mesa para quedas
      away.forEach(p => { if (p.type !== 'human') return; if (dropWaits()) waitForReturn(p); else botTakesSeat(p); });
      G.bannerText = !away.length ? 'Partida retomada!'
        : (dropWaits() ? `Partida retomada! A mesa espera os convidados voltarem (até ${DROP_WAIT_MIN} min).`
          : 'Partida retomada! Os convidados estão voltando — um bot joga por eles até reconectarem.');
      renderScoreboard();
      selectedHandIds.clear();
      selectedOpenIds.clear();
      document.getElementById('modal-gameover').classList.remove('active');
      document.getElementById('screen-lobby').classList.remove('active');
      document.getElementById('screen-game').classList.add('active');
      if (d.roomCode) {
        setRoomLocked(!!d.roomLocked);
        createHostRoom(0, { code: d.roomCode, resume: true });
      }
      renderGame();
      if (G.phase === 'SWAP' && G.players.every(p => p.readySwap)) evaluateStartAndDirection();
      else if (G.phase === 'SPEED_TIE' && G.tieContext) startBotSpeedTaps(G.tieContext.candidates);
      scheduleBotIfNeeded();
      saveHostResume();
    }

    // Página sendo fechada/escondida: grava na hora (não espera a próxima jogada)
    window.addEventListener('pagehide', () => writeHostResume());
    document.addEventListener('visibilitychange', () => { if (document.hidden) writeHostResume(); });

    /* Quem caiu na partida anterior continua no lobby. Se não voltou até a nova começar, segue a
       regra da mesa para quedas (bot assume, ou a mesa espera): sem isso o lugar ficava como
       humano sem ninguém, e a troca de cartas nunca terminava (2026-12-23). */
    function ausentesDoComeco() {
      const fora = G.players.filter(p => p.type === 'human' && p.id !== myPlayerId && !clientConns.some(c => c.__playerId === p.id));
      if (!fora.length) return;
      const espera = dropWaits();
      fora.forEach(p => { if (espera) waitForReturn(p); else botTakesSeat(p); });
      const nomes = fora.map(p => p.name).join(', ');
      G.bannerText = espera ? `Fora da sala: ${nomes}. A mesa espera até ${DROP_WAIT_MIN} min.`
        : `Fora da sala: ${nomes}. Um bot joga no lugar até voltar.`;
      nlog('match_start_absent', { pids: fora.map(p => shortId(p.id)), waits: espera });
    }

    // opts (usado pelo replay): { seed, rules, slots } — sem eles, sorteia uma semente nova
    // e usa as regras e os lugares do lobby, como sempre.
    function startNewMatch(isRematch = false, mode = null, opts = {}) {
      if (mode) currentMode = mode;
      turboMode = false;
      coachOpen = false;
      document.getElementById('coach-bubble').classList.remove('show');
      SoundEngine.init();
      SoundEngine.slide();
      const rules = opts.rules ? { ...opts.rules } : (currentMode === 'tutorial'
        ? { decks: 1, jokers: 1, p2: true, draw2: 1, p7: true, p10: true, after10: 'next', pjoker: true, multijoker: 'once', p48: true, mode48: 'sequence', burn48: false, count48: 8, bigPile: 12 }
        : getRulesFromUI());
      // O motor embaralha, sorteia os lugares e distribui. A semente é secreta: fica só no
      // host e no log dele (nunca entra em G, que vai pela rede).
      const dealt = Core.deal({
        rules,
        slots: opts.slots || buildSlotsForMode(currentMode),
        seed: Rng.isSeed(opts.seed) ? opts.seed : Rng.newSeed(),
        mode: currentMode,
        escalada: opts.escalada || null // modo Escalada: T, melhorias, relíquias e boss (js/escalada-ui/)
      });
      matchStartedAt = Date.now();
      matchActionCount = 0;
      const players = dealt.state.players;
      players.forEach(p => { if (!p.avatar) p.avatar = AvatarModule.getDefaultAvatar(p.type, p.persona); });

      if (!isRematch) {
        LoggerModule.initNewSession(rules, players);
      }
      LoggerModule.startMatchLog(rules, players, { seed: dealt.seed, mode: currentMode, lobby: dealt.lobby });
      LoggerModule.setMatchMode(currentMode, { online: clientConns.length > 0, guestsConnected: clientConns.length });

      G = dealt.state;

      G.players.forEach((p, idx) => {
        if (p.type !== 'bot') return;
        AIEngine.performInitialSwap(G, idx);
        LoggerModule.logSwap(p, p.open, p.hand);
      });
      if (!opts.slots) ausentesDoComeco();

      selectedHandIds.clear();
      selectedOpenIds.clear();
      swapHandId = null;

      document.getElementById('screen-lobby').classList.remove('active');
      document.getElementById('screen-game').classList.add('active');
      document.getElementById('modal-gameover').classList.remove('active');
      document.getElementById('modal-speed').classList.remove('active');

      broadcastState({ kind: 'SLIDE_INIT', sfxTag: 'SLIDE' });
      renderGame();
      saveHostResume();

      // Todos são bots (simulação): começa sozinho após a preparação
      if (G.players.every(p => p.readySwap)) {
        setTimeout(() => { if (G && G.phase === 'SWAP') evaluateStartAndDirection(); }, 900);
      }
    }

    // Todos prontos: o motor decide quem começa (ou abre o duelo de velocidade)
    function evaluateStartAndDirection() {
      if (!G) return;
      runCoreEvents(Core.startIfReady(G));
      saveHostResume();
    }

    // Duelo de velocidade: cada bot empatado "toca" depois de um tempo sorteado
    function startBotSpeedTaps(candidates) {
      candidates.forEach(cIdx => {
        const p = G.players[cIdx];
        if (p.type === 'bot') {
          const delay = 750 + Math.random() * 1350;
          setTimeout(() => {
            if (G && G.phase === 'SPEED_TIE' && !speedLock && G.players[cIdx] === p && p.type === 'bot') { // a pessoa pode ter voltado
              handleSpeedTieWin(cIdx);
            }
          }, delay);
        }
      });
    }

    function handleSpeedTieWin(winnerIdx) {
      if (!G || G.phase !== 'SPEED_TIE' || speedLock) return;
      if (!G.tieContext.candidates.includes(winnerIdx)) return;
      speedLock = true;
      // O duelo depende de quem tocou primeiro: o replay usa o vencedor gravado
      recordReplayAction(G.players[winnerIdx].id, { type: 'SPEED_WIN', idx: winnerIdx });

      runCoreEvents(Core.speedWin(G, winnerIdx).events);
      saveHostResume();
    }

    function attemptLocalPlay(handIds, openIds, fromRect = null) {
      if (!G || G.phase !== 'PLAY') return false;
      const me = G.players.find(p => p.id === myPlayerId) || G.players[0];
      const myIdx = G.players.indexOf(me);

      if (G.turnIdx !== myIdx) {
        showInvalidWarning('Aguarde a sua vez de jogar!');
        return false;
      }

      const handChosen = me.hand.filter(c => handIds.includes(c.id));
      const openChosen = me.open.filter(c => openIds.includes(c.id));
      const allChosen = [...handChosen, ...openChosen];

      if (allChosen.length === 0) {
        showInvalidWarning('Selecione pelo menos uma carta para jogar!');
        return false;
      }

      const firstVal = allChosen[0].val;
      if (!allChosen.every(c => c.val === firstVal)) {
        showInvalidWarning('As cartas jogadas juntas devem ter o mesmo valor!');
        return false;
      }

      if (handChosen.length === 0 && me.hand.length > 0) {
        showInvalidWarning('Você precisa acabar com as cartas da mão antes de jogar as da mesa!');
        return false;
      }

      if (openChosen.length > 0 && G.deck.length > 0 && !Ganchos.de(G).mesaCedo(G, me)) { // Atalho: a mesa antes do baralho acabar
        showInvalidWarning('Ainda há cartas no baralho: as cartas da mesa só valem depois que ele acabar!');
        return false;
      }

      if (handChosen.length > 0 && openChosen.length > 0) {
        if (G.deck.length > 0 || handChosen.length !== me.hand.length) {
          showInvalidWarning('Só é possível combinar cartas da mesa com a última jogada da mão quando o baralho zerar!');
          return false;
        }
      }

      if (!RulesEngine.isCardPlayable(G, allChosen[0])) {
        showInvalidWarning(RulesEngine.getInvalidMoveReason(G, allChosen[0]));
        return false;
      }

      if (G.escalada && allChosen.length > 1 && Ganchos.doJogador(me).so1Carta(me)) {
        showInvalidWarning('Você está Gelado: nesta vez, só 1 carta.');
        return false;
      }

      const extra = G.escalada && window.EscaladaTela ? EscaladaTela.opcoesJogada() : {}; // Coroa Gelada armada
      const enviar = (mais = {}) => sendOrExecuteAction({ type: 'PLAY_CARDS', handIds, openIds, fromRect, ...extra, ...mais });
      // Escalada: poder de uso limitado que esta jogada dispararia (Nove Ardente…): a pessoa escolhe usar ou guardar
      if (G.escalada && window.EscaladaTela && EscaladaTela.perguntarNaJogada(me, allChosen, handChosen.length > 0, enviar)) return true;
      enviar();
      return true;
    }

    function sendOrExecuteAction(action) {
      if (isHost) {
        executePlayerAction(myPlayerId, action);
      } else if (hostConn) {
        const turnAction = TURN_ACTIONS.includes(action.type);
        if (turnAction) {
          const busy = guestBusyText();
          if (busy) { showInvalidWarning(busy); return; }
          Sessao.marcarEnvio(G ? (G.turnCounter || 0) : 0);
        }
        // tc: a vez em que a jogada foi feita. O host descarta se a mesa já mudou.
        netSend(hostConn, { type: 'ACTION', playerId: myPlayerId, action: { ...action, tc: G ? (G.turnCounter || 0) : 0 } });
        if (turnAction) renderGame();
      }
    }

    // Porta de entrada de todas as ações (você, convidados e bots): grava para o replay
    // e aplica. Só grava o que poderia valer naquele momento (fase e vez certas).
    function executePlayerAction(playerId, action) {
      if (!G || !action) return;
      const pIdx = G.players.findIndex(p => p.id === playerId);
      if (pIdx === -1) return;
      const t = action.type;
      // Ação própria de um poder da Escalada (Troca Ousada, Mão do Ladrão, Atalho): tipo fora dos do motor
      const doPoder = !!G.escalada && !ACOES_DO_MOTOR.includes(t);
      const plausible = (G.phase === 'SWAP' && (t === 'SWAP_CARDS' || t === 'READY_SWAP' || doPoder)) ||
        (G.phase === 'PLAY' && pIdx === G.turnIdx && (TURN_ACTIONS.includes(t) || doPoder));
      if (plausible) recordReplayAction(playerId, action);
      applyPlayerAction(playerId, action);
      if (plausible) recordReplayCheck();
      saveHostResume();
    }

    function applyPlayerAction(playerId, action) {
      const pIdx = G.players.findIndex(p => p.id === playerId);
      if (pIdx === -1) return;
      // Duelo de velocidade: quem tocou primeiro é decidido aqui (relógio do host)
      if (action.type === 'SPEED_TAP') {
        if (G.phase === 'SPEED_TIE') handleSpeedTieWin(pIdx);
        return;
      }
      // Histórico público: anotado antes dos eventos (que já transmitem a mesa)
      const before = PlayHistory.before(G, playerId);
      if (action.byTimer) before.timer = true;
      const res = Core.apply(G, playerId, action);
      if (res.ok) PlayHistory.add(G, res.events, before);
      if (res.ok && action.byTimer && action.type !== 'READY_SWAP') G.bannerText = `⏰ Tempo esgotado! ${G.bannerText}`;
      runCoreEvents(res.events, action.fromRect || null);
    }

    /* Tudo o que acontece em volta de uma jogada (tela, som, animação, log, rede, bots)
       sai dos eventos que o motor devolve, na ordem em que aconteceram.
       fromRect: de onde a carta saiu na tela (só para a animação de quem jogou aqui). */
    function runCoreEvents(events, fromRect = null) {
      const byId = (id) => G.players.find(p => p.id === id);
      const fly = (fx, withRect) => triggerFlightVisual({ ...fx, isMe: fx.actorId === myPlayerId, ...(withRect ? { fromRect } : {}) });
      for (const ev of events) {
        switch (ev.type) {
          case 'turnLog':
            LoggerModule.logTurn(ev.entry);
            break;
          case 'swapped':
            if (ev.ok) SoundEngine.slide();
            broadcastState({ kind: 'SWAP', sfxTag: 'SLIDE' });
            renderGame();
            break;
          case 'ready': {
            const p = byId(ev.playerId);
            LoggerModule.logSwap(p, p.open, p.hand);
            SoundEngine.select();
            break;
          }
          case 'changed':
            broadcastState();
            renderGame();
            break;
          case 'seated':
            nlog('seating', { order: ev.order.map(shortId) });
            SoundEngine.power2();
            broadcastState();
            renderGame();
            scheduleBotIfNeeded();
            break;
          case 'speedTie':
            speedLock = false;
            SoundEngine.power7();
            broadcastState();
            renderGame();
            startBotSpeedTaps(ev.candidates);
            break;
          case 'pickup':
            G.pickupStamp = Date.now() + Math.random(); // libera o GOMBRA! por 10 s
            break;
          case 'blindFail':
            if (ev.playerId === myPlayerId) {
              showInvalidWarning(`Carta fechada (${ev.card.label}${ev.card.suit}) menor que o monte! Você recolheu tudo.`);
            }
            break;
          case 'flight':
            fly(ev.fx, ev.useFromRect);
            break;
          // Escalada: cartas avulsas queimadas por um poder voam até o "Fora" e pegam fogo
          case 'efeito':
            // ev.queima diz de onde ('monte' ou 'mao'); uma carta só (card) queima só com ev.queima
            // (a Rede de Segurança também manda card, mas a carta volta: não queima)
            if (Array.isArray(ev.cards) && ev.cards.length) queimarCartasVisual(ev.playerId, ev.cards, ev.queima || 'mao');
            else if (ev.queima && ev.card) queimarCartasVisual(ev.playerId, [ev.card], ev.queima);
            break;
          case 'estado':
            if (ev.acao === 'queimou' && ev.card) queimarCartasVisual(ev.playerId, [ev.card], 'mao');
            break;
          case 'botReact':
            maybeBotReact(byId(ev.playerId), ev.kind, ev.count);
            break;
          // A mesa travou num ciclo: a próxima recolhida forçada queima o monte (motor, mesaVaiQueimar)
          case 'avisoMesaTravada': {
            const quem = byId(ev.playerId);
            showInfoToast(ev.playerId === myPlayerId
              ? 'Mesa travada: se você recolher o monte agora, ele será queimado.'
              : `Mesa travada: se ${quem ? quem.name : 'o próximo'} recolher o monte agora, ele será queimado.`);
            break;
          }
          case 'gameOver': {
            const loser = byId(ev.loserId);
            G.loserAvatar = loser.avatar || AvatarModule.getDefaultAvatar(loser.type, loser.persona);
            turboMode = false;
            recordMatchResult(); // simulação e tutorial não contam
            LoggerModule.logMatchEnd(loser.name, {
              actions: matchActionCount + 0, turnCounter: G.turnCounter || 0, loserId: loser.id,
              escapeOrder: (G.escapeOrder || []).slice(), burned: G.burnedCount || 0, digest: stateDigest(G)
            });
            fly(ev.fx, true);
            broadcastState(ev.fx);
            renderGame();
            break;
          }
          case 'turnAdvanced':
            selectedHandIds.clear();
            selectedOpenIds.clear();
            if (turboShouldPaint()) {
              broadcastState(ev.fx);
              renderGame();
            }
            scheduleBotIfNeeded();
            break;
          default:
            break;
        }
      }
    }

    // Tempo de "pensar" de cada bot: varia de jogada em jogada, como gente olhando a mão,
    // e dá um respiro depois que o monte é queimado ou recolhido (para dar tempo de ver).
    // Ajustes → Aparência → Ritmo dos bots multiplica tudo (calmo, normal, rápido).
    const BOT_PACE = { slow: 1.6, normal: 1, fast: 0.55 };
    function botDelayMs() {
      let ms = 1200 + Math.random() * 800; // 1,2 a 2,0 s
      if (G && G.discard.length === 0) ms += 500;
      return Math.round(ms * (BOT_PACE[Aparencia.get().bots] || 1));
    }
    const TURBO_DELAY_MS = 45;

    function scheduleBotIfNeeded() {
      if (!isHost || !G || G.phase !== 'PLAY') return;
      clearTimeout(aiTimeout);
      if (coachOpen) return; // tutorial pausado enquanto o balão está aberto
      const current = G.players[G.turnIdx];
      if (!current || current.type !== 'bot') return;

      const run = () => {
        if (!G || G.phase !== 'PLAY' || coachOpen) return;
        const decision = AIEngine.decideTurnAction(G, G.turnIdx);
        if (decision) executePlayerAction(current.id, decision);
      };
      if (turboMode) {
        // Acelerado: próxima jogada imediatamente (MessageChannel não sofre o atraso mínimo de 4 ms dos timers)
        const mc = new MessageChannel();
        mc.port1.onmessage = run;
        mc.port2.postMessage(0);
        return;
      }
      aiTimeout = setTimeout(run, botDelayMs());
    }

    // No modo acelerado, redesenhar/enviar a mesa a cada jogada é o que mais pesa:
    // limita a ~8 atualizações por segundo (o fim da partida sempre é enviado)
    let lastTurboPaint = 0;
    function turboShouldPaint() {
      if (!turboMode || !G || G.phase !== 'PLAY') return true;
      const now = Date.now();
      if (now - lastTurboPaint < 120) return false;
      lastTurboPaint = now;
      return true;
    }
