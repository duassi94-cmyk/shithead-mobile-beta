'use strict';
/* js/jogo/31-rede-host.js · REDE · HOST
   Pulso do host, o que cada aparelho pode ver da mesa, queda e volta de convidados durante a partida.
   Onde mexer: o que o host manda para cada convidado e como trata quedas.
   Script clássico (não é módulo): divide o escopo global com os outros arquivos de js/jogo/,
   carregados em ordem pela js/ponte.js (veja a lista JOGO lá). Usa as globais que a ponte
   publica (Core, Mods, Mesa, AppConfig...). Comandos que rodam ao carregar só podem usar o
   que já foi definido neste arquivo ou nos anteriores. */
    /* ---- Pulso do host -----------------------------------------------------------
       A cada 2,5 s o host avisa se está numa partida e qual a versão do estado.
       Se o convidado perdeu alguma mensagem, ele pede a mesa de novo (RESYNC).
       Se o convidado ficar 30 s sem ouvir o host, reconecta sozinho. */
    let lastHostPingAt = 0;
    let lastResyncAt = 0;

    function hostInGame() {
      return !!(G && G.phase !== 'ABANDONED' && document.getElementById('screen-game').classList.contains('active'));
    }

    // Tempo de ida e volta de cada convidado (PING → PONG): resumo no log a cada ~30 s
    function recordRtt(conn, sentAt) {
      const rtt = Date.now() - sentAt;
      if (!(rtt >= 0 && rtt < 60000)) return;
      const s = conn.__rtt || (conn.__rtt = { n: 0, sum: 0, max: 0 });
      s.n++; s.sum += rtt; s.max = Math.max(s.max, rtt);
      if (s.n >= 12) {
        nlog('rtt', { pid: shortId(conn.__playerId), avgMs: Math.round(s.sum / s.n), maxMs: s.max, n: s.n });
        conn.__rtt = { n: 0, sum: 0, max: 0 };
      }
    }

    setInterval(() => {
      if (isHost && clientConns.length) {
        // over: a partida terminou e o host ainda está na tela de fim de jogo
        const ping = { type: 'PING', inGame: hostInGame(), over: !!(G && G.phase === 'GAMEOVER'), version: G ? (G.version || 0) : 0, protocol: AppConfig.PROTOCOL, t: Date.now() };
        clientConns.forEach(c => { if (c.__playerId) netSend(c, ping); });
      }
      // Alguns segundos sem sinal (host saiu do app ou a conexão engasgou): avisa na mesa
      // e trava as jogadas até ele voltar, em vez de deixar jogar "no vazio"
      if (!isHost && G && lastHostPingAt && document.getElementById('screen-game').classList.contains('active')) {
        const silent = Date.now() - lastHostPingAt > HOST_AWAY_MS;
        if (silent !== hostAway) setHostAway(silent);
      }
      // 30 s de folga: navegadores "freiam" timers de abas em segundo plano no host
      if (!isHost && joinRoomCode && hostConn && hostConn.open && lastHostPingAt && Date.now() - lastHostPingAt > 30000) {
        nlog('ping_timeout', { gapS: Math.round((Date.now() - lastHostPingAt) / 1000) });
        lastHostPingAt = 0;
        handleHostLost('ping_timeout');
      }
    }, 2500);

    function setHostAway(on) {
      hostAway = !!on;
      if (hostAway) nlog('host_away', { silentS: Math.round((Date.now() - lastHostPingAt) / 1000), pending: !!pendingSend });
      else if (G) nlog('host_back');
      const el = document.getElementById('lbl-host-away');
      if (el) el.hidden = !hostAway;
      if (G) renderGame();
    }

    function handlePing(ping) {
      const gap = lastHostPingAt ? Date.now() - lastHostPingAt : 0;
      if (gap > 8000) nlog('ping_gap', { gapS: Math.round(gap / 1000), hidden: document.hidden });
      lastHostPingAt = Date.now();
      if (hostAway) setHostAway(false);
      // O host está respondendo e a jogada não teve resposta: ela se perdeu (ex.: conexão
      // refeita). Libera a mão para tentar de novo.
      if (pendingSend && Date.now() - pendingSend.at > 6000) {
        nlog('pending_released', { waitedS: Math.round((Date.now() - pendingSend.at) / 1000) });
        Sessao.liberarEnvio();
        if (G) renderGame();
      }
      const inGameHere = document.getElementById('screen-game').classList.contains('active');
      // Partida terminada e eu já saí para a sala: fico na sala (antes o pulso me puxava de
      // volta para a tela de fim de jogo enquanto o host continuava nela).
      // Se eu ainda estou na mesa e perdi o resultado final, peço a mesa de novo.
      const leftAfterEnd = ping.over && !inGameHere;
      const behind = ping.inGame && !leftAfterEnd && (!G || !inGameHere || (G.version || 0) < ping.version);
      if (behind && Date.now() - lastResyncAt > 2000) {
        lastResyncAt = Date.now();
        nlog('resync_sent', { localV: G ? (G.version || 0) : null, hostV: ping.version, inGameHere });
        NetLog.count('resync_sent');
        netSend(hostConn, { type: 'RESYNC' });
      }
      // Host saiu da partida (voltou ao lobby) e eu ainda estou na mesa
      if (!ping.inGame && inGameHere && G && G.phase !== 'GAMEOVER') {
        nlog('host_left_game');
        G = null;
        showLobbyAfterGame();
        setNetStatus('join-net-status', 'O host voltou para a sala. Aguardando nova partida...', 'info');
      }
    }

    function getJoinUrl(code) {
      // Endereço oficial no GitHub Pages; em testes locais usa o endereço atual
      const base = window.location.origin + window.location.pathname.replace(/index\.html$/, '');
      return `${base}?sala=${code}`;
    }

    function setNetStatus(elId, text, kind = 'info') {
      const el = document.getElementById(elId);
      if (!el) return;
      el.textContent = text;
      el.className = 'net-status net-' + kind;
      el.style.display = text ? 'block' : 'none';
    }

    // Mantém a tela acesa durante a partida (se o host apagar a tela, a sala cai)
    async function keepScreenAwake(on) {
      try {
        if (on && 'wakeLock' in navigator && !wakeLock) {
          wakeLock = await navigator.wakeLock.request('screen');
          wakeLock.addEventListener('release', () => { wakeLock = null; });
          nlog('wake_lock', { ok: true });
        } else if (on && !('wakeLock' in navigator)) {
          if (!keepScreenAwake.__warned) { keepScreenAwake.__warned = true; nlog('wake_lock', { ok: false, reason: 'sem suporte' }); }
        } else if (!on && wakeLock) {
          await wakeLock.release();
          wakeLock = null;
        }
      } catch (e) {
        nlog('wake_lock', { ok: false, ...errInfo(e) });
      }
    }
    // Tela apagada / app em segundo plano e internet caindo: causas comuns de queda
    let hiddenAt = 0;
    document.addEventListener('visibilitychange', () => {
      if (clientConns.length || joinRoomCode) {
        if (document.hidden) {
          hiddenAt = Date.now();
          nlog('page_hidden');
        } else {
          nlog('page_visible', { awayS: hiddenAt ? Math.round((Date.now() - hiddenAt) / 1000) : null, connOpen: isHost ? clientConns.filter(c => c.open).length : !!(hostConn && hostConn.open) });
        }
      }
      if (!document.hidden && G && G.phase !== 'GAMEOVER' && (clientConns.length || hostConn)) keepScreenAwake(true);
    });
    window.addEventListener('online', () => nlog('net_online', { netType: (navigator.connection || {}).effectiveType || null }));
    window.addEventListener('offline', () => nlog('net_offline'));
    if (navigator.connection && navigator.connection.addEventListener) {
      navigator.connection.addEventListener('change', () => {
        if (clientConns.length || joinRoomCode) nlog('net_change', { netType: navigator.connection.effectiveType || null, rttMs: navigator.connection.rtt || null });
      });
    }

    function peerErrorText(err) {
      const t = err && err.type;
      if (t === 'peer-unavailable') return 'Sala não encontrada. Confira o código ou peça um novo link ao host.';
      if (t === 'network' || t === 'server-error' || t === 'socket-error' || t === 'socket-closed') return 'Sem conexão com o servidor de salas. Verifique a internet e tente de novo.';
      if (t === 'browser-incompatible') return 'Este navegador não suporta jogo online (WebRTC).';
      if (t === 'webrtc') return 'Não foi possível ligar os aparelhos diretamente (rede bloqueando). Tente outra rede (ex.: Wi-Fi ↔ 4G).';
      return 'Erro de conexão: ' + (t || 'desconhecido');
    }

    function renderHostInvite() {
      document.getElementById('host-qr-box').style.display = 'flex';
      document.getElementById('join-box').style.display = 'none';
      document.getElementById('lbl-room-code').textContent = roomCode;
      const url = getJoinUrl(roomCode);
      document.getElementById('lbl-invite-url').textContent = url.replace(/^https?:\/\//, '');
      const qrEl = document.getElementById('qr-container');
      qrEl.innerHTML = '';
      new QRCode(qrEl, { text: url, width: 156, height: 156, correctLevel: QRCode.CorrectLevel.M });
    }

    // opts.code + opts.resume: reabre a mesma sala (retomada do host), sem zerar placar,
    // trava da sala nem o log da sessão
    let hostRetryTimer = null;
    const REOPEN_WAITS_S = [3, 5, 10, 15, 20, 30]; // ~80 s: o servidor segura o nome por até ~1 min
    async function createHostRoom(attempt = 0, opts = {}) {
      clearTimeout(hostRetryTimer);
      Sessao.abrirSala(opts.code || newRoomCode());
      // "Você" só faz sentido na própria tela: online, o host precisa de um nome
      if (!document.getElementById('inp-name').value.trim() && lobbySlots[0].name === 'Você') {
        lobbySlots[0].name = 'Anfitrião';
        renderLobbySlots();
      }
      if (attempt === 0 && !opts.resume) {
        sessionRecords = []; renderScoreboard(); // sala nova = sessão nova
        setRoomLocked(false);
      }
      setNetStatus('host-net-status', opts.resume ? `Reabrindo a sala ${roomCode}...` : 'Criando sala...', 'info');
      const t0 = Date.now();
      nlog('room_create', { attempt, resume: !!opts.resume, env: attempt === 0 ? NetLog.environment() : undefined });
      // Servidores de retransmissão (TURN) antes de abrir a sala; se o host fechou
      // a sala ou abriu outra enquanto isso, esta tentativa para aqui
      const gen = ++peerGen;
      const code = roomCode;
      const peer = await newPeer(PEER_PREFIX + code);
      if (gen !== peerGen || !isHost || roomCode !== code) { try { peer.destroy(); } catch (e) {} return; }
      Sessao.usarPeer(peer);

      myPeer.on('open', () => {
        renderHostInvite();
        setNetStatus('host-net-status', opts.resume ? `Sala ${roomCode} reaberta! Os convidados estão voltando...` : 'Sala aberta! Aguardando jogadores...', 'ok');
        nlog('room_open', { ms: Date.now() - t0, resume: !!opts.resume, attempt, server: peer.options && peer.options.host });
        if (opts.resume) {
          if (G) { G.bannerText = `Sala ${roomCode} reaberta — esperando os convidados voltarem.`; renderGame(); }
        } else {
          LoggerModule.initNewSession(getRulesFromUI(), lobbySlots);
        }
      });

      myPeer.on('error', (err) => {
        nlog('peer_error', errInfo(err));
        NetLog.count('peer_error_' + (err && err.type));
        if (err.type === 'unavailable-id') {
          peer.__idTaken = true; // o "desconectado" que vem em seguida não é queda de rede
          // Retomada: o nome da sala ainda está preso no servidor (a conexão antiga não
          // expirou). Insiste no MESMO código — com outro, os convidados não achariam a sala.
          if (opts.code && attempt < REOPEN_WAITS_S.length && peer === myPeer) {
            const wait = REOPEN_WAITS_S[attempt];
            setNetStatus('host-net-status', `A sala ${roomCode} ainda está presa no servidor. Tentando de novo em ${wait} s...`, 'warn');
            if (G && opts.resume) { G.bannerText = `Reabrindo a sala ${roomCode}... (tentando de novo em ${wait} s)`; renderGame(); }
            hostRetryTimer = setTimeout(() => { if (myPeer === peer) createHostRoom(attempt + 1, opts); }, wait * 1000);
            return;
          }
          // Sala nova: código já em uso por outra sala, sorteia outro
          if (!opts.code && attempt < 5) { createHostRoom(attempt + 1); return; }
        }
        setNetStatus('host-net-status', peerErrorText(err), 'error');
      });

      // Queda com o servidor de salas: as conexões já abertas continuam; tenta reabrir a sala
      myPeer.on('disconnected', () => {
        if (peer.__idTaken || peer !== myPeer) return;
        nlog('server_disconnected', { guests: clientConns.length });
        NetLog.count('server_disconnected');
        setNetStatus('host-net-status', 'Reconectando ao servidor de salas...', 'warn');
        setTimeout(() => { if (myPeer && !myPeer.destroyed) myPeer.reconnect(); }, 1500);
      });

      myPeer.on('connection', (conn) => {
        const tc = Date.now();
        nlog('guest_connecting', { peer: shortId(conn.peer) });
        conn.on('open', () => {
          clientConns.push(conn);
          nlog('guest_conn_open', { peer: shortId(conn.peer), ms: Date.now() - tc });
          watchPeerConnection(conn, shortId(conn.peer));
          conn.on('data', (d) => netReceive(conn, d, (m) => handleHostReceive(conn, m)));
        });
        conn.on('close', () => { conn.__closeReason = conn.__closeReason || 'close'; handleClientLeft(conn); });
        conn.on('error', (err) => {
          conn.__closeReason = 'error';
          nlog('guest_conn_error', { pid: shortId(conn.__playerId), ...errInfo(err) });
          handleClientLeft(conn);
        });
      });
    }

    function getDeviceId() {
      let id = Store.get('sh_device_id');
      if (!id) {
        const rnd = (window.crypto && crypto.randomUUID) ? crypto.randomUUID().replace(/-/g, '').slice(0, 12) : Math.random().toString(36).slice(2, 14);
        id = 'dev_' + rnd;
        Store.set('sh_device_id', id);
      }
      return id;
    }

    // Segredo do aparelho: só vai para o host da sala, nunca é repassado aos outros jogadores
    function getDeviceSecret() {
      let s = Store.get('sh_device_secret');
      if (!s || !/^[A-Za-z0-9]{16,64}$/.test(s)) {
        const bytes = new Uint8Array(16);
        (window.crypto || {}).getRandomValues ? crypto.getRandomValues(bytes) : bytes.forEach((_, i) => { bytes[i] = Math.random() * 256; });
        s = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
        Store.set('sh_device_secret', s);
      }
      return s;
    }

    function handleClientLeft(conn) {
      const idx = clientConns.indexOf(conn);
      if (idx === -1) return;
      clientConns.splice(idx, 1);
      const pid = conn.__playerId;
      const openedFor = conn.__openedAt ? Math.round((Date.now() - conn.__openedAt) / 1000) : null;
      nlog('guest_conn_closed', {
        pid: shortId(pid), reason: conn.__kicked ? 'kicked' : (conn.__replaced ? 'replaced' : (conn.__closeReason || 'close')),
        connectedS: openedFor, ice: conn.peerConnection ? conn.peerConnection.iceConnectionState : null
      });
      if (!pid || conn.__replaced || conn.__kicked) return;
      // O mesmo aparelho já voltou por outra conexão: não é uma saída
      if (clientConns.some(c => c.__playerId === pid)) return;
      const slot = lobbySlots.find(s => s.id === pid);
      const inGame = G && G.phase !== 'GAMEOVER' && G.phase !== 'ABANDONED' && G.players.some(p => p.id === pid);
      const waits = !!inGame && dropWaits();
      nlog('guest_left', { pid: shortId(pid), name: slot ? slot.name : null, inGame: !!inGame, botTookOver: !!inGame && !waits, waits });
      NetLog.count('guest_left');
      if (inGame) {
        const p = G.players.find(pl => pl.id === pid);
        if (waits) {
          // Regra da mesa: espera a pessoa voltar (a vez dela fica parada); depois de um tempo, bot
          waitForReturn(p);
          G.bannerText = `${p.name} caiu — a mesa espera até ${DROP_WAIT_MIN} min ele(a) voltar.`;
        } else {
          // Um bot assume o lugar até a pessoa voltar
          botTakesSeat(p);
          G.bannerText = `${p.name} caiu — um bot está jogando por ele(a) até voltar.`;
          if (G.phase === 'SWAP' && G.players.every(pl => pl.readySwap)) evaluateStartAndDirection();
        }
        broadcastState();
        renderGame();
        renderLobbySlots();
        scheduleBotIfNeeded();
      } else if (slot) {
        lobbySlots = lobbySlots.filter(s => s.id !== pid);
        renderLobbySlots();
        broadcastLobby();
      }
      setNetStatus('host-net-status', `${slot ? slot.name : 'Um jogador'} saiu da sala.`, 'warn');
    }

    /* ---- Queda de um convidado durante a partida ------------------------------------
       Regra da mesa (rules.drop): 'bot' = um bot joga por ele até voltar (padrão);
       'wait' = a mesa espera (a vez dele fica parada, a troca não começa sem ele) por até
       DROP_WAIT_MIN minutos; se não voltar, um bot assume. Só o host conta o tempo. */
    const DROP_WAIT_MIN = 3;
    const dropWaitTimers = {};
    const dropWaits = () => !!(G && G.rules && G.rules.drop === 'wait');
    function clearDropWait(pid) { clearTimeout(dropWaitTimers[pid]); delete dropWaitTimers[pid]; }
    function botTakesSeat(p) {
      clearDropWait(p.id);
      p.type = 'bot';
      p.persona = 'medium';
      markReadyByTakeover(p);
      p.disconnected = true;
      // Caiu no meio do duelo de velocidade: o bot toca por ela (senão, com todos fora, o duelo não acaba)
      const idx = G ? G.players.indexOf(p) : -1;
      if (G && G.phase === 'SPEED_TIE' && G.tieContext && G.tieContext.candidates.includes(idx)) startBotSpeedTaps([idx]);
    }
    function waitForReturn(p) {
      p.disconnected = true;
      clearDropWait(p.id);
      dropWaitTimers[p.id] = setTimeout(() => {
        delete dropWaitTimers[p.id];
        if (!G || G.phase === 'GAMEOVER' || G.phase === 'ABANDONED') return;
        const q = G.players.find(x => x.id === p.id);
        if (!q || !q.disconnected || q.type !== 'human') return;
        nlog('drop_wait_over', { pid: shortId(q.id), min: DROP_WAIT_MIN });
        botTakesSeat(q);
        G.bannerText = `${q.name} não voltou a tempo — um bot assumiu o lugar.`;
        if (G.phase === 'SWAP' && G.players.every(pl => pl.readySwap)) evaluateStartAndDirection();
        broadcastState();
        renderGame();
        renderLobbySlots();
        scheduleBotIfNeeded();
      }, DROP_WAIT_MIN * 60 * 1000);
    }

    async function joinRoom(code) {
      code = normalizeRoomCode(code);
      if (!ROOM_CODE_RE.test(code)) {
        setNetStatus('join-net-status', `Digite o código da sala: ${ROOM_CODE_LEN} letras ou números (ex.: KX7RD).`, 'error');
        return;
      }
      SoundEngine.init();
      Sessao.comecarEntrada(code); // id fixo do aparelho; a conexão antiga vira "velha"
      const resumeBox = document.getElementById('resume-box');
      if (resumeBox) resumeBox.style.display = 'none';
      clearTimeout(reconnectTimer);
      setNetStatus('join-net-status', `Conectando à sala ${code}...`, 'info');
      document.getElementById('join-box').style.display = 'flex';
      document.getElementById('inp-room-code').value = code;
      const t0 = Date.now();
      joinAttempts++;
      nlog('join_start', { attempt: joinAttempts, reason: lastLostReason || 'inicio', device: shortId(myPlayerId), env: joinAttempts === 1 ? NetLog.environment() : undefined });
      const gen = ++peerGen;
      const peer = await newPeer();
      // Saiu da sala, ou já tentou entrar de novo, enquanto buscava a retransmissão
      if (gen !== peerGen || isHost || joinRoomCode !== code) { try { peer.destroy(); } catch (e) {} return; }
      Sessao.usarPeer(peer);

      peer.on('open', () => {
        if (peer !== myPeer) return;
        nlog('peer_open', { ms: Date.now() - t0, server: peer.options && peer.options.host });
        const conn = peer.connect(PEER_PREFIX + code, CONN_OPTS);
        Sessao.conectando(conn);
        const timeout = setTimeout(() => {
          if (!conn.open && conn === hostConn) {
            nlog('conn_slow', { waitedS: 9, ice: conn.peerConnection ? conn.peerConnection.iceConnectionState : null });
            NetLog.count('conn_slow');
            Retransmissao.forgetIceServers();
            setNetStatus('join-net-status', 'A conexão está demorando... Se não entrar, tente outra rede (Wi-Fi ↔ 4G).', 'warn');
            // Voltando para a sala (ex.: o host recarregou e o nome antigo ainda responde no
            // servidor): tenta de novo em vez de esperar para sempre
            if (waitingHostReturn()) {
              clearTimeout(reconnectTimer);
              reconnectTimer = setTimeout(() => { if (joinRoomCode && !(hostConn && hostConn.open)) joinRoom(joinRoomCode); }, 3000);
            }
          }
        }, 9000);
        /* Primeira entrada (não é a volta para uma sala que caiu): sem abrir em ENTRADA_DESISTE_MS,
           desiste e volta a ser dono da própria mesa, com o aviso de tentar outra rede. Antes ficava
           "entrando" para sempre numa rede que bloqueia a ligação direta (estado-atual, pendência 4). */
        const desiste = setTimeout(() => {
          if (conn.open || conn !== hostConn || joinRoomCode !== code || hostLostAt) return;
          nlog('join_gave_up', { waitedS: Math.round(ENTRADA_DESISTE_MS / 1000), ice: conn.peerConnection ? conn.peerConnection.iceConnectionState : null });
          NetLog.count('join_gave_up');
          voltarAoModoLocal('entrada_sem_conexao');
          setNetStatus('join-net-status', `Não deu para conectar à sala ${code}. A rede pode estar bloqueando a ligação: tente outra rede (Wi-Fi ↔ 4G) e toque em Entrar de novo.`, 'error');
        }, ENTRADA_DESISTE_MS);
        // Acompanha o ICE desde o começo (mostra se a rede está bloqueando a ligação direta)
        setTimeout(() => watchPeerConnection(conn, 'host'), 0);
        conn.on('open', () => {
          clearTimeout(timeout);
          clearTimeout(desiste);
          conn.__openedAt = Date.now();
          nlog('conn_open', { ms: Date.now() - t0, attempt: joinAttempts, afterHostLostS: hostLostAt ? Math.round((Date.now() - hostLostAt) / 1000) : undefined });
          Sessao.conectou();
          retryCount = 0;
          watchPeerConnection(conn, 'host');
          const myName = document.getElementById('inp-name').value.trim() || 'Jogador';
          const avatar = myCustomAvatar || AvatarModule.getDefaultAvatar('human', null);
          netSend(conn, { type: 'JOIN', id: myPlayerId, secret: getDeviceSecret(), name: myName, avatar, env: NetLog.environment(), protocol: AppConfig.PROTOCOL, build: AppConfig.BUILD });
          // Conta ao host por que precisou reconectar (fica no log dos dois lados)
          if (joinAttempts > 1) netSend(conn, { type: 'NETLOG', what: 'reconnected', info: { attempt: joinAttempts, lastReason: lastLostReason } });
          lastLostReason = null;
          lastHostPingAt = Date.now();
          setNetStatus('join-net-status', `✔ Na sala ${code}! Aguardando o host começar.`, 'ok');
          setGuestLobbyMode(true);
          Sessao.entrouNaSala(code);
          if (!gameScreenActive() && currentView !== 'room') showView('room', { replace: currentView === 'invite' });
        });
        conn.on('data', (d) => { if (!conn.__stale) netReceive(conn, d, handleClientReceive); });
        conn.on('close', () => { if (!conn.__stale) handleHostLost('conn_close'); });
        conn.on('error', (err) => {
          nlog('conn_error', { ...errInfo(err), stale: !!conn.__stale });
          if (!conn.__stale) handleHostLost('conn_error');
        });
      });

      peer.on('disconnected', () => {
        if (peer === myPeer) nlog('server_disconnected', { connOpen: !!(hostConn && hostConn.open) });
      });

      myPeer.on('error', (err) => {
        nlog('peer_error', errInfo(err));
        NetLog.count('peer_error_' + (err && err.type));
        setNetStatus('join-net-status', peerErrorText(err), 'error');
        if (err.type === 'peer-unavailable') {
          // Eu estava nesta sala e o host sumiu: ele pode estar recarregando a página
          // (retomada). Continua tentando por alguns minutos em vez de desistir.
          if (waitingHostReturn() && peer === myPeer) {
            retryCount = Math.min(retryCount + 1, 6);
            const wait = Math.min(15000, 2500 * retryCount);
            const leftS = Math.max(0, Math.round((HOST_RETURN_WAIT_MS - (Date.now() - hostLostAt)) / 1000));
            setNetStatus('join-net-status', `O host saiu da sala. Esperando ele voltar (até ${Math.ceil(leftS / 60)} min)...`, 'warn');
            if (G && document.getElementById('screen-game').classList.contains('active')) {
              G.bannerText = 'O host saiu — esperando ele voltar para a mesa...';
              renderGame();
            }
            nlog('host_wait', { retry: retryCount, inS: Math.round(wait / 1000), leftS });
            clearTimeout(reconnectTimer);
            reconnectTimer = setTimeout(() => { if (joinRoomCode && !(hostConn && hostConn.open)) joinRoom(joinRoomCode); }, wait);
            return;
          }
          const gaveUp = !!hostLostAt;
          if (gaveUp) {
            nlog('host_gave_up', { waitedS: Math.round((Date.now() - hostLostAt) / 1000) });
            showInvalidWarning('O host não voltou para a sala.');
          }
          // A sala não existe (mais): volta a ser dono da própria mesa (senão a partida local
          // fica sem dono). Tentar de novo é pelo botão Entrar.
          voltarAoModoLocal('sala_inexistente');
          if (gaveUp) {
            G = null;
            showLobbyAfterGame();
            setNetStatus('join-net-status', 'O host não voltou para a sala. Peça um link novo para jogar de novo.', 'error');
          } else if (currentView === 'room') {
            showView('home', { replace: true });
          }
          return;
        }
        // Falha de rede/servidor (comum ao voltar da tela apagada): tenta de novo com
        // intervalos crescentes (3 s, 6 s, 12 s… até 30 s). Com a tela apagada, espera
        // ela voltar — o aviso de "tela visível" reconecta na hora.
        const transient = ['network', 'server-error', 'socket-error', 'socket-closed', 'disconnected'].includes(err.type);
        if (transient && joinRoomCode && peer === myPeer) {
          retryCount = Math.min(retryCount + 1, 6);
          const wait = Math.min(30000, 3000 * Math.pow(2, retryCount - 1));
          lastLostReason = 'erro_' + err.type;
          if (!document.hidden) {
            clearTimeout(reconnectTimer);
            setNetStatus('join-net-status', `Sem conexão com o servidor. Tentando de novo em ${Math.round(wait / 1000)} s...`, 'warn');
            nlog('retry_scheduled', { inS: Math.round(wait / 1000), retry: retryCount });
            reconnectTimer = setTimeout(() => { if (joinRoomCode && !(hostConn && hostConn.open)) joinRoom(joinRoomCode); }, wait);
          }
        }
      });
    }

    let retryCount = 0;

    // Celular voltou do modo de espera: se a conexão caiu, reconecta na hora
    document.addEventListener('visibilitychange', () => {
      if (document.hidden || isHost || !joinRoomCode) return;
      if (!hostConn || !hostConn.open) {
        clearTimeout(reconnectTimer);
        lastLostReason = lastLostReason || 'voltou_da_espera';
        joinRoom(joinRoomCode);
      }
    });

    let joinAttempts = 0;
    let lastLostReason = null;
    // Enquanto durar a espera (hostLostAt, em 05-sessao.js), o convidado insiste em voltar,
    // mesmo que o servidor diga que a sala não existe (host recarregando).
    const HOST_RETURN_WAIT_MS = 3 * 60 * 1000;
    const ENTRADA_DESISTE_MS = 30 * 1000; // primeira entrada numa sala: desiste se a conexão não abrir
    function waitingHostReturn() {
      return !!(hostLostAt && joinRoomCode && Date.now() - hostLostAt < HOST_RETURN_WAIT_MS);
    }

    function handleHostLost(reason = 'desconhecido') {
      if (isHost || !joinRoomCode) return;
      const openedFor = hostConn && hostConn.__openedAt ? Math.round((Date.now() - hostConn.__openedAt) / 1000) : null;
      nlog('host_lost', { reason, connectedS: openedFor, hidden: document.hidden, online: navigator.onLine,
        ice: hostConn && hostConn.peerConnection ? hostConn.peerConnection.iceConnectionState : null });
      NetLog.count('host_lost_' + reason);
      lastLostReason = reason;
      Sessao.perdeuHost(); // a conexão vai ser refeita: a jogada em trânsito se perdeu
      showInvalidWarning('Conexão com o host perdida. Tentando voltar...');
      setNetStatus('join-net-status', 'Conexão perdida. Tentando voltar à sala...', 'warn');
      clearTimeout(reconnectTimer);
      reconnectTimer = setTimeout(() => joinRoom(joinRoomCode), 2500);
    }

    // Host e convidado com versões diferentes do formato das mensagens.
    // Convidado desatualizado: recarrega a página uma vez (o service worker busca a versão nova).
    // Host desatualizado: avisa para o host recarregar.
    function handleVersionMismatch(hostProtocol, hostBuild) {
      nlog('version_mismatch', { mine: AppConfig.PROTOCOL, host: hostProtocol, hostBuild });
      NetLog.count('version_mismatch');
      const code = joinRoomCode;
      voltarAoModoLocal('versao_diferente');
      showLobbyAfterGame();
      if (hostProtocol > AppConfig.PROTOCOL) {
        let lastTry = 0;
        try { lastTry = Number(sessionStorage.getItem('sh_update_reload')) || 0; } catch (e) {}
        if (Date.now() - lastTry > 120000) {
          try { sessionStorage.setItem('sh_update_reload', String(Date.now())); } catch (e) {}
          setNetStatus('join-net-status', 'O host está com uma versão mais nova do jogo. Atualizando esta página...', 'warn');
          const url = code ? getJoinUrl(code) : location.href;
          setTimeout(() => location.replace(url), 900);
          return;
        }
        setNetStatus('join-net-status', 'Este aparelho está com uma versão antiga do jogo. Feche a aba, abra o link de novo e tente outra vez.', 'error');
      } else {
        setNetStatus('join-net-status', 'O host está com uma versão antiga do jogo. Peça para ele recarregar a página e criar a sala de novo.', 'error');
      }
    }

    // Convidado: esconde o que só o host controla
    function setGuestLobbyMode(guest) {
      // O editor de regras fecha ao trocar de papel; o convidado vê as regras só para leitura
      document.getElementById('box-rules').style.display = 'none';
      document.getElementById('btn-rules-custom').setAttribute('aria-expanded', 'false');
      document.getElementById('btn-rules-custom').hidden = guest;
      document.getElementById('rule-presets').hidden = guest;
      document.getElementById('btn-add-bot').style.display = guest ? 'none' : '';
      document.querySelector('.sim-row').style.display = guest ? 'none' : 'flex';
      document.getElementById('btn-tutorial').hidden = guest;
      document.getElementById('btn-create-host').disabled = guest;
      const startBtn = document.getElementById('btn-start-match');
      startBtn.disabled = guest;
      document.getElementById('lbl-start-match').textContent = guest ? 'Aguardando o host começar...' : 'Começar partida';
      if (!guest) roomRules = null;
      renderRulesSummary();
    }

    document.getElementById('btn-create-host').addEventListener('click', () => {
      SoundEngine.init();
      createHostRoom();
      showView('room');
    });

    document.getElementById('btn-show-join').addEventListener('click', () => {
      SoundEngine.init();
      document.getElementById('join-box').style.display = 'flex';
      document.getElementById('host-qr-box').style.display = 'none';
      document.getElementById('inp-room-code').focus();
    });

    document.getElementById('btn-connect-peer').addEventListener('click', () => {
      joinRoom(document.getElementById('inp-room-code').value);
    });
    // Código digitado: maiúsculas e sem espaços, enquanto a pessoa digita
    document.getElementById('inp-room-code').addEventListener('input', (e) => {
      const v = normalizeRoomCode(e.target.value).slice(0, ROOM_CODE_LEN);
      if (e.target.value !== v) e.target.value = v;
    });
    document.getElementById('btn-lock-room').addEventListener('click', () => {
      setRoomLocked(!roomLocked);
      nlog('room_lock', { locked: roomLocked });
    });
    document.getElementById('inp-room-code').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') joinRoom(e.target.value);
    });

    // Compartilhar convite (WhatsApp etc.) ou copiar o link
    // Convite da sala (link + código): compartilhar do celular ou copiar. say(texto, tipo) avisa o resultado.
    async function shareInvite(code, say) {
      const url = getJoinUrl(code);
      const text = `Bora jogar Shithead! Sala ${code}`;
      try {
        if (navigator.share) {
          await navigator.share({ title: 'Shithead!', text, url });
          return;
        }
      } catch (e) { if (e && e.name === 'AbortError') return; }
      try {
        await navigator.clipboard.writeText(url);
        say('Link copiado! Cole no WhatsApp ou onde quiser.', 'ok');
      } catch (e) {
        say(url, 'info');
      }
    }
    document.getElementById('btn-share-invite').addEventListener('click', () =>
      shareInvite(roomCode, (msg, kind) => setNetStatus('host-net-status', msg, kind)));
    // Na mesa (menu ⋯): o código da sala fica à vista e dá para chamar mais alguém
    document.getElementById('btn-room-game').addEventListener('click', () => {
      const code = isHost ? roomCode : joinRoomCode;
      if (code) shareInvite(code, (msg) => showInfoToast(msg));
    });

    // Segredo de cada aparelho (memória do host): impede que alguém use o id de
    // outra pessoa — os ids aparecem na lista do lobby, o segredo nunca é repassado.
    const guestSecrets = {};
    const GUEST_ID_RE = /^(dev|peer)_[A-Za-z0-9]{4,24}$/;

    function sanitizeEnv(e) {
      if (!e || typeof e !== 'object') return null;
      const s = (v, n = 24) => (v == null ? null : String(v).replace(/[^\w .()-]/g, '').slice(0, n));
      const num = (v) => (Number.isFinite(Number(v)) ? Math.round(Number(v) * 10) / 10 : null);
      return { browser: s(e.browser), os: s(e.os), mobile: !!e.mobile, online: !!e.online, netType: s(e.netType, 8),
        downlinkMbps: num(e.downlinkMbps), rttMs: num(e.rttMs), saveData: !!e.saveData, standalone: !!e.standalone, webrtc: !!e.webrtc };
    }
