'use strict';
/* js/jogo/32-rede-sala.js · REDE · SALA
   Limite de mensagens por convidado, sala trancada, lugares, entrar e sair da sala.
   Onde mexer: regras da sala (trancar, lugares, quem entra).
   Script clássico (não é módulo): divide o escopo global com os outros arquivos de js/jogo/,
   carregados em ordem pela js/ponte.js (veja a lista JOGO lá). Usa as globais que a ponte
   publica (Core, Mods, Mesa, AppConfig...). Comandos que rodam ao carregar só podem usar o
   que já foi definido neste arquivo ou nos anteriores. */
    /* ---- Limite de mensagens por convidado -------------------------------------
       "Balde de fichas" por tipo de mensagem: cada tipo enche a uma taxa por segundo
       até um máximo. O que passar disso é descartado (e contado no log), para um
       aparelho com defeito ou mal-intencionado não sobrecarregar o host. Toque duplo,
       arrastar e o duelo de velocidade ficam bem abaixo destes limites. */
    const RATE_LIMITS = {
      ACTION: [8, 12], REACTION: [3, 5], RESYNC: [0.5, 2], PROFILE: [1, 3],
      NETLOG: [1, 3], TURBO: [1, 2], JOIN: [1, 3], PONG: [2, 4]
    };
    function allowMessage(conn, type) {
      const lim = RATE_LIMITS[type];
      if (!lim) return true;
      const [perSec, burst] = lim;
      const now = Date.now();
      const buckets = conn.__rate || (conn.__rate = {});
      const b = buckets[type] || (buckets[type] = { tokens: burst, at: now });
      b.tokens = Math.min(burst, b.tokens + ((now - b.at) / 1000) * perSec);
      b.at = now;
      if (b.tokens < 1) {
        NetLog.count('rate_limited_' + type);
        return false;
      }
      b.tokens -= 1;
      return true;
    }

    // Trancar a sala: aparelhos novos não entram; quem já esteve na sala pode voltar
    // (a reconexão depois da tela apagar passa pelo mesmo JOIN).
    let roomLocked = false;
    function setRoomLocked(locked) {
      roomLocked = !!locked;
      const btn = document.getElementById('btn-lock-room');
      if (btn) {
        btn.innerHTML = roomLocked
          ? '<svg class="ico"><use href="#i-lock"/></svg> Sala trancada — toque para destrancar'
          : '<svg class="ico"><use href="#i-unlock"/></svg> Sala aberta — toque para trancar';
        btn.setAttribute('aria-pressed', roomLocked ? 'true' : 'false');
        btn.classList.toggle('btn-locked', roomLocked);
      }
      joinedConns().forEach(c => { try { netSend(c, { type: 'LOBBY_LOCK', locked: roomLocked }); } catch (e) {} });
    }

    function handleHostReceive(conn, data) {
      if (!data || typeof data !== 'object') return;
      // Antes do JOIN aceito, a conexão só pode mandar JOIN
      if (!conn.__playerId && data.type !== 'JOIN') return;
      if (!allowMessage(conn, data.type)) return;
      if (data.type === 'PONG') {
        if (Number.isFinite(Number(data.t))) recordRtt(conn, Number(data.t));
        return;
      }
      if (data.type === 'JOIN') {
        // Versão diferente do formato das mensagens: pede para atualizar antes de qualquer coisa
        if (Number(data.protocol) !== AppConfig.PROTOCOL) {
          nlog('join_rejected', { reason: 'versao', guestProtocol: Number(data.protocol) || 0, guestBuild: typeof data.build === 'string' ? data.build.slice(0, 20) : null });
          NetLog.count('join_rejected_version');
          netSend(conn, { type: 'UPDATE_REQUIRED', protocol: AppConfig.PROTOCOL, build: AppConfig.BUILD });
          setTimeout(() => { try { conn.close(); } catch (e) {} }, 1500);
          return;
        }
        const id = typeof data.id === 'string' && GUEST_ID_RE.test(data.id) ? data.id : null;
        const secret = typeof data.secret === 'string' && /^[A-Za-z0-9]{16,64}$/.test(data.secret) ? data.secret : null;
        if (!id || !secret) {
          nlog('join_rejected', { reason: 'id_ou_segredo_invalido' });
          NetLog.count('join_rejected');
          try { conn.close(); } catch (e) {}
          return;
        }
        if (guestSecrets[id] && guestSecrets[id] !== secret) {
          // Alguém tentando entrar com o id de outro aparelho
          nlog('join_rejected', { reason: 'segredo_diferente', pid: shortId(id) });
          NetLog.count('join_rejected');
          try { conn.close(); } catch (e) {}
          return;
        }
        if (roomLocked && !guestSecrets[id]) {
          nlog('join_rejected', { reason: 'sala_trancada', pid: shortId(id) });
          NetLog.count('join_rejected_locked');
          netSend(conn, { type: 'ROOM_LOCKED' });
          setTimeout(() => { try { conn.close(); } catch (e) {} }, 1500);
          return;
        }
        guestSecrets[id] = secret;
        data.id = id;
        conn.__playerId = data.id;
        conn.__openedAt = conn.__openedAt || Date.now();
        const rejoin = lobbySlots.some(s => s.id === data.id) || !!(G && G.players && G.players.some(p => p.id === data.id));
        nlog('guest_join', { pid: shortId(data.id), name: sanitizeName(data.name), rejoin, inGame: hostInGame(), env: sanitizeEnv(data.env) });
        NetLog.count(rejoin ? 'guest_rejoin' : 'guest_join');
        // Mesmo aparelho reconectando: fecha a conexão antiga (sem tratar como saída)
        clientConns.forEach(c => {
          if (c !== conn && c.__playerId === data.id) {
            c.__replaced = true;
            try { c.close(); } catch (e) {}
          }
        });
        for (let i = clientConns.length - 1; i >= 0; i--) {
          if (clientConns[i].__replaced) clientConns.splice(i, 1);
        }
        const name = sanitizeName(data.name);
        const avatar = sanitizeAvatar(data.avatar);

        // Voltando para uma partida em andamento: devolve o lugar
        // (partida já terminada não conta: quem volta fica na sala, sem reabrir a mesa)
        const gp = G && G.phase !== 'ABANDONED' && G.phase !== 'GAMEOVER' ? G.players.find(p => p.id === data.id) : null;
        if (gp) {
          const botHadSeat = gp.type === 'bot';
          clearDropWait(gp.id);
          gp.type = 'human';
          gp.persona = null;
          gp.disconnected = false;
          gp.name = name;
          G.bannerText = `${name} voltou para a mesa!`;
          // Voltou ainda na preparação: o bot o tinha marcado como pronto; libera a troca
          if (botHadSeat && G.phase === 'SWAP' && gp.readySwap) markBackInSwap(gp);
          // Um humano voltou com cartas: sai do modo acelerado
          if (!gp.escaped) { turboMode = false; G.turbo = false; }
          clearTimeout(aiTimeout);
          broadcastState();
          renderGame();
          scheduleBotIfNeeded();
        }

        const existing = lobbySlots.find(s => s.id === data.id);
        if (existing) {
          existing.name = name;
          existing.avatar = avatar;
          existing.type = 'human';
        } else {
          const newSlot = { id: data.id, name, type: 'human', persona: null, avatar };
          const botIdx = lobbySlots.findIndex(s => s.type === 'bot');
          if (lobbySlots.length < 6) lobbySlots.push(newSlot);
          else if (botIdx !== -1) lobbySlots[botIdx] = newSlot;
          else {
            netSend(conn, { type: 'ROOM_FULL' });
            return;
          }
        }
        renderLobbySlots();
        broadcastLobby();
        netSend(conn, { type: 'SESSION', session: sessionRecords });
        if (roomLocked) netSend(conn, { type: 'LOBBY_LOCK', locked: true });
        setNetStatus('host-net-status', `${name} entrou na sala!`, 'ok');
        SoundEngine.select();
        // Quem entra durante uma partida recebe a mesa atual (como espectador se não estiver nela).
        // Partida já terminada: não manda (quem reconecta da sala fica na sala; quem ainda estava
        // na mesa e perdeu o fim recebe o resultado pelo pulso, que pede a mesa de novo).
        if (G && G.phase !== 'ABANDONED' && G.phase !== 'GAMEOVER' && document.getElementById('screen-game').classList.contains('active')) {
          netSend(conn, { type: 'STATE_SYNC', state: stateForNet(conn.__playerId), fx: null });
        }
      } else if (data.type === 'PROFILE') {
        const slot = lobbySlots.find(s => s.id === conn.__playerId);
        if (slot) {
          slot.name = sanitizeName(data.name, slot.name);
          if (data.avatar) slot.avatar = sanitizeAvatar(data.avatar);
          renderLobbySlots();
          broadcastLobby();
        }
      } else if (data.type === 'NETLOG') {
        // Convidado avisando de um problema que ele viu (ex.: reconectou).
        // Só campos conhecidos e curtos entram no log do host.
        const info = data.info && typeof data.info === 'object' ? data.info : {};
        nlog('guest_report', {
          pid: shortId(conn.__playerId),
          what: String(data.what || '').replace(/[^\w-]/g, '').slice(0, 30),
          attempt: Math.min(999, Math.max(0, Number(info.attempt) || 0)),
          lastReason: info.lastReason ? String(info.lastReason).replace(/[^\w-]/g, '').slice(0, 30) : null
        });
      } else if (data.type === 'TURBO') {
        // Convidado pediu para acelerar: só vale se não houver mais humanos com cartas
        const p = G && G.players.find(pl => pl.id === conn.__playerId);
        activateTurbo(p ? p.name : 'convidado');
      } else if (data.type === 'RESYNC') {
        nlog('resync_request', { pid: shortId(conn.__playerId) });
        NetLog.count('resync_request');
        // Convidado perdeu alguma mensagem: reenvia a mesa (ou o lobby)
        if (hostInGame()) netSend(conn, { type: 'STATE_SYNC', state: stateForNet(conn.__playerId), fx: null });
        else netSend(conn, { type: 'LOBBY_SYNC', slots: lobbySlots, rules: getRulesFromUI() });
      } else if (data.type === 'ACTION') {
        // Só aceita ações do próprio jogador daquela conexão, com formato conhecido
        if (!conn.__playerId || data.playerId !== conn.__playerId) return;
        const a = data.action;
        if (!a || typeof a !== 'object') return;
        const idList = (v) => (Array.isArray(v) ? v.filter(x => typeof x === 'string').slice(0, 12) : []);
        const types = ['PLAY_CARDS', 'PICKUP_PILE', 'PLAY_BLIND', 'PASS_TURN', 'SWAP_CARDS', 'READY_SWAP', 'SPEED_TAP'];
        if (!types.includes(a.type)) return;
        const turnAction = TURN_ACTIONS.includes(a.type);
        const rejectToGuest = () => { if (G) netSend(conn, { type: 'STATE_SYNC', state: stateForNet(conn.__playerId), fx: null, rejected: true }); };
        // Jogada feita sobre uma mesa que já mudou (ex.: ficou na fila enquanto o host estava
        // fora do app e o convidado tocou de novo): não vale. tc ausente = versão antiga do jogo.
        const tc = Number(a.tc);
        if (turnAction && G && G.phase === 'PLAY' && a.tc !== undefined && Number.isFinite(tc) && tc !== (G.turnCounter || 0)) {
          nlog('stale_action', { pid: shortId(conn.__playerId), type: a.type, tc, now: G.turnCounter || 0 });
          NetLog.count('stale_action');
          rejectToGuest();
          return;
        }
        const tc0 = G ? (G.turnCounter || 0) : null;
        executePlayerAction(conn.__playerId, {
          type: a.type,
          handIds: idList(a.handIds),
          openIds: idList(a.openIds),
          cardId: typeof a.cardId === 'string' ? a.cardId : null,
          handId: typeof a.handId === 'string' ? a.handId : null,
          openId: typeof a.openId === 'string' ? a.openId : null
          // fromRect (posição na tela de quem jogou) é descartado: não vale em outro aparelho
        });
        // Recusada (a vez não andou): avisa o convidado para destravar a mão dele
        if (turnAction && G && G.phase === 'PLAY' && (G.turnCounter || 0) === tc0) rejectToGuest();
      } else if (data.type === 'REACTION') {
        if (data.playerId !== conn.__playerId || !REACTIONS_OK.includes(data.emoji)) return;
        data.target = sanitizeId(data.target);
        // O host confere as janelas (com uma folga de 2 s pela rede)
        if (data.emoji === 'GOMBRA') {
          const fresh = pickupSeenAt && Date.now() - pickupSeenAt < GOMBRA_WINDOW_MS + 2000;
          if (!fresh || (G && G.lastPickupBy === data.playerId)) return;
        }
        if (data.emoji === 'DORMIU') {
          const cur = G && G.phase === 'PLAY' ? G.players[G.turnIdx] : null;
          if (!cur || cur.id !== data.target || Date.now() - turnStartedAt < SLEEP_AFTER_MS - 2000) return;
        }
        showReaction(data.playerId, data.emoji, data.target || null);
        joinedConns().forEach(c => { if (c !== conn) netSend(c, { type: 'REACTION', playerId: data.playerId, emoji: data.emoji, target: data.target || null }); });
      }
    }

    function handleClientReceive(data) {
      if (!data || typeof data !== 'object') return;
      if (data.type === 'LOBBY_SYNC') {
        if (!Array.isArray(data.slots)) return;
        const slots = data.slots.slice(0, 6).map(sanitizeSlot).filter(Boolean);
        if (slots.length) lobbySlots = slots;
        if (data.rules && typeof data.rules === 'object') roomRules = sanitizeRules(data.rules);
        renderLobbySlots();
      } else if (data.type === 'PING') {
        // Host com outra versão do formato das mensagens: não dá para continuar
        if (Number(data.protocol) !== AppConfig.PROTOCOL) { handleVersionMismatch(Number(data.protocol) || 0, null); return; }
        if (hostConn && hostConn.open && Number.isFinite(Number(data.t))) netSend(hostConn, { type: 'PONG', t: Number(data.t) });
        handlePing({ inGame: !!data.inGame, over: !!data.over, version: Number(data.version) || 0 });
      } else if (data.type === 'UPDATE_REQUIRED') {
        handleVersionMismatch(Number(data.protocol) || 0, typeof data.build === 'string' ? data.build.slice(0, 20) : null);
      } else if (data.type === 'ROOM_LOCKED') {
        nlog('room_locked');
        setNetStatus('join-net-status', 'A sala está trancada pelo host. Peça para ele destrancar e tente de novo.', 'error');
        joinRoomCode = '';
        if (hostConn) hostConn.__stale = true;
        setGuestLobbyMode(false);
        garantirModoLocal(); // não entrou: volta a ser dono da própria mesa
        if (currentView === 'room') showView('home', { replace: true });
      } else if (data.type === 'LOBBY_LOCK') {
        const el = document.getElementById('join-net-status');
        if (el && joinRoomCode) setNetStatus('join-net-status', data.locked ? `✔ Na sala ${joinRoomCode} (trancada pelo host). Aguardando o host iniciar.` : `✔ Na sala ${joinRoomCode}! Aguardando o host iniciar.`, 'ok');
      } else if (data.type === 'MATCH_RESULT') {
        // Guarda no histórico deste aparelho as partidas de que participei
        const rec = sanitizeRecord(data.record);
        if (rec && rec.matchId && rec.players.some(p => p.id === getDeviceId())) addToHistory(rec);
        if (Array.isArray(data.session)) sessionRecords = data.session.slice(-500).map(sanitizeRecord).filter(Boolean);
        renderScoreboard();
        if (G) renderGame();
      } else if (data.type === 'SESSION') {
        if (Array.isArray(data.session)) sessionRecords = data.session.slice(-500).map(sanitizeRecord).filter(Boolean);
        renderScoreboard();
      } else if (data.type === 'STATE_SYNC') {
        const state = sanitizeState(data.state);
        if (!state) { NetLog.count('state_rejected'); return; }
        restoreAvatars(state);
        G = state;
        // Resposta à jogada enviada: a vez andou, ou o host recusou (mesa já tinha mudado)
        if (pendingSend && (data.rejected || (state.turnCounter || 0) !== pendingSend.tc || state.phase !== 'PLAY')) {
          if (data.rejected) showInvalidWarning('A mesa mudou antes da sua jogada chegar. Confira e jogue de novo.');
          pendingSend = null;
        }
        if (hostAway) setHostAway(false);
        // Cronômetro: o host manda quanto falta; aqui conta no relógio deste aparelho
        guestClockEndsAt = state.turnMsLeft ? Date.now() + state.turnMsLeft : 0;
        lastHostPingAt = Date.now();
        document.getElementById('screen-lobby').classList.remove('active');
        document.getElementById('screen-game').classList.add('active');
        keepScreenAwake(G.phase !== 'GAMEOVER');
        if (data.fx && typeof data.fx === 'object') {
          const kinds = ['PLAY', 'PICKUP', 'DRAW', 'SLIDE_INIT', 'SWAP'];
          const fx = {
            kind: kinds.includes(data.fx.kind) ? data.fx.kind : null,
            actorId: sanitizeId(data.fx.actorId),
            cards: sanitizeCards(data.fx.cards),
            count: Math.min(60, Math.max(0, Number(data.fx.count) || 0)),
            sfxTag: typeof data.fx.sfxTag === 'string' ? data.fx.sfxTag.slice(0, 12) : null,
            burned: !!data.fx.burned
          };
          if (fx.kind) triggerFlightVisual({ ...fx, isMe: fx.actorId === myPlayerId });
        }
        renderGame();
      } else if (data.type === 'REACTION') {
        if (!REACTIONS_OK.includes(data.emoji)) return;
        showReaction(sanitizeId(data.playerId), data.emoji, sanitizeId(data.target));
      } else if (data.type === 'KICKED') {
        nlog('kicked');
        joinRoomCode = '';
        if (hostConn) hostConn.__stale = true;
        resetToLocalLobby();
        setNetStatus('join-net-status', 'O host removeu você da sala.', 'error');
        setGuestLobbyMode(false);
        showLobbyAfterGame();
      } else if (data.type === 'ROOM_CLOSED') {
        // O host fechou a sala (botão "Fechar sala")
        nlog('room_closed_by_host');
        joinRoomCode = '';
        hostLostAt = 0;
        clearTimeout(reconnectTimer);
        if (hostConn) hostConn.__stale = true;
        if (myPeer) { try { myPeer.destroy(); } catch (e) {} }
        resetToLocalLobby();
        setGuestLobbyMode(false);
        setNetStatus('join-net-status', 'O host fechou a sala.', 'warn');
        showLobbyAfterGame();
      } else if (data.type === 'ROOM_FULL') {
        nlog('room_full');
        setNetStatus('join-net-status', 'A sala está cheia (6 jogadores).', 'error');
        joinRoomCode = '';
        if (hostConn) hostConn.__stale = true;
        setGuestLobbyMode(false);
        garantirModoLocal(); // não entrou: volta a ser dono da própria mesa
        if (currentView === 'room') showView('home', { replace: true });
      }
    }

    // Conexões já aceitas pelo host (JOIN validado). Quem ainda não entrou não recebe nada.
    function joinedConns() {
      return clientConns.filter(c => !!c.__playerId);
    }

    function broadcastLobby() {
      const rules = getRulesFromUI();
      clientConns.forEach(c => { if (!c.__playerId) return; try { netSend(c, { type: 'LOBBY_SYNC', slots: lobbySlots, rules }); } catch (e) {} });
    }
