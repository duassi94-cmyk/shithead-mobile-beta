'use strict';
/* js/jogo/30-rede-conexao.js · REDE · CONEXÃO
   PeerJS/WebRTC: abrir a sala ou entrar, envio confiável de mensagens e log de conexão.
   Onde mexer: conexão, reconexão e servidores (TURN em js/rede/retransmissao.js).
   Script clássico (não é módulo): divide o escopo global com os outros arquivos de js/jogo/,
   carregados em ordem pela js/ponte.js (veja a lista JOGO lá). Usa as globais que a ponte
   publica (Core, Mods, Mesa, AppConfig...). Comandos que rodam ao carregar só podem usar o
   que já foi definido neste arquivo ou nos anteriores. */
    /* ==========================================================================
       8. CONEXÃO MULTIPLAYER P2P (PeerJS / WebRTC)
       - Sinalização: servidor público gratuito do PeerJS (0.peerjs.com). Ele só
         apresenta os aparelhos; depois os dados vão direto de um para o outro.
       - Retransmissão (TURN) do Metered para redes que não deixam a ligação
         direta (4G, CGNAT): js/rede/retransmissao.js.
       - O Host é a "mesa": guarda o estado, roda os bots e valida as jogadas.
       - Link/QR: ...?sala=1234 abre o jogo e entra direto na sala.
       ========================================================================== */
    // Beta e testes locais usam salas separadas das oficiais (convidados de um não entram no outro)
    const PEER_PREFIX = AppConfig.ENV === 'prod' ? 'shithead-mobile-v5-sala-' : 'shithead-mobile-beta-sala-';
    const CONN_OPTS = { reliable: true, serialization: 'json' };
    // Cada nova tentativa de abrir/entrar numa sala ganha um número; uma tentativa
    // antiga que termina de buscar a retransmissão depois disso é descartada
    let peerGen = 0;
    // Peer com os servidores de retransmissão (TURN) do Metered; sem eles, só STUN
    // (ligação direta, como antes). Veja js/rede/retransmissao.js.
    async function newPeer(id) {
      const ice = await Retransmissao.getIceServers();
      nlog('ice_servers', { source: ice.source, why: ice.why, ms: ice.ms, turn: ice.servers.some(s => String(s.urls).startsWith('turn')) });
      NetLog.count('ice_src_' + ice.source);
      const options = { config: { iceServers: ice.servers } };
      return id ? new Peer(id, options) : new Peer(options);
    }
    let wakeLock = null;
    let joinRoomCode = '';
    let guestJoinedRoom = ''; // sala em que o convidado entrou de fato (conexão aberta)
    let reconnectTimer = null;

    /* ---- Envio confiável -------------------------------------------------------
       Mensagens WebRTC acima de ~16 KB podem sumir em silêncio entre navegadores
       diferentes (ex.: Firefox Android ↔ Chrome). Aqui toda mensagem grande é
       dividida em pedaços pequenos e remontada do outro lado. */
    const NET_CHUNK = 12000;
    // O PeerJS ('json') transforma em texto de novo o que mandamos e recusa acima de
    // 16.300 bytes ("Message too big for JSON channel"), derrubando a conexão. Conta em
    // bytes do que vai de fato pelo fio: aspas escapadas duas vezes e naipes (♠ = 3 bytes).
    const NET_MAX_BYTES = 15000;
    const netEncoder = new TextEncoder();
    const wireBytes = (payload) => netEncoder.encode(JSON.stringify(payload)).length;
    let netMsgSeq = 0;

    /* ---- Log de conexão ---------------------------------------------------------
       Tudo que acontece na rede vai para o NetLog (baixado junto com o log da sessão).
       Ids aparecem encurtados (6 últimos caracteres); nada de IPs ou conteúdo. */
    const shortId = (id) => (id ? String(id).slice(-6) : null);
    function nlog(ev, details = {}) {
      NetLog.log(ev, { role: isHost ? 'host' : 'guest', room: (isHost ? roomCode : joinRoomCode) || null, ...details });
    }
    function errInfo(err) {
      return err ? { errType: err.type || err.name || null, errMsg: String(err.message || err).slice(0, 160) } : {};
    }

    // Estado ICE da ligação direta e qual rota foi usada (direta, via STUN ou via TURN/relay)
    function watchPeerConnection(conn, who) {
      const pc = conn && conn.peerConnection;
      if (!pc || pc.__watched) return;
      pc.__watched = true;
      const report = () => reportRoute(pc, who);
      pc.addEventListener('iceconnectionstatechange', () => {
        nlog('ice_state', { who, state: pc.iceConnectionState });
        NetLog.count('ice_' + pc.iceConnectionState);
        if (pc.iceConnectionState === 'failed') Retransmissao.forgetIceServers();
        if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') report();
      });
      if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') report();
    }

    async function reportRoute(pc, who) {
      try {
        const stats = await pc.getStats();
        let pair = null;
        stats.forEach(s => {
          if (s.type === 'transport' && s.selectedCandidatePairId) pair = stats.get(s.selectedCandidatePairId) || pair;
        });
        if (!pair) stats.forEach(s => { if (s.type === 'candidate-pair' && (s.selected || (s.nominated && s.state === 'succeeded'))) pair = s; });
        if (!pair) return;
        const local = stats.get(pair.localCandidateId) || {};
        const remote = stats.get(pair.remoteCandidateId) || {};
        // host = rede local; srflx = direto pela internet (STUN); relay = passou pelo servidor TURN
        nlog('route', {
          who,
          local: local.candidateType || null,
          remote: remote.candidateType || null,
          protocol: local.protocol || null,
          relayProtocol: local.relayProtocol || null,
          rttMs: pair.currentRoundTripTime != null ? Math.round(pair.currentRoundTripTime * 1000) : null
        });
        NetLog.count('route_' + (local.candidateType === 'relay' || remote.candidateType === 'relay' ? 'relay' : 'direct'));
      } catch (e) { /* getStats indisponível */ }
    }

    function netSend(conn, msg) {
      if (!conn || !conn.open) {
        NetLog.count('send_skipped_closed');
        return false;
      }
      const text = JSON.stringify(msg);
      try {
        if (text.length <= NET_CHUNK && wireBytes(text) <= NET_MAX_BYTES) {
          conn.send(text);
        } else {
          const id = `${Date.now().toString(36)}_${netMsgSeq++}`;
          // Pedaços que cabem no limite em bytes (diminui o pedaço até caber)
          const parts = [];
          let size = NET_CHUNK;
          for (let pos = 0; pos < text.length;) {
            let part;
            for (;;) {
              let end = Math.min(text.length, pos + size);
              // não corta um emoji (par de substitutos) ao meio
              if (end < text.length && /[\ud800-\udbff]/.test(text[end - 1])) end--;
              part = text.slice(pos, end);
              if (size <= 500 || wireBytes(JSON.stringify({ type: 'CHUNK', id, i: 99, n: 99, part })) <= NET_MAX_BYTES) break;
              size = Math.floor(size * 0.7);
            }
            parts.push(part);
            pos += part.length;
          }
          const n = parts.length;
          if (n > 100) { nlog('send_too_big', { type: msg.type, bytes: text.length, parts: n }); NetLog.count('send_too_big'); return false; }
          parts.forEach((part, i) => conn.send(JSON.stringify({ type: 'CHUNK', id, i, n, part })));
          NetLog.count('chunked_out');
          if (text.length > 30000) nlog('big_message', { type: msg.type, bytes: text.length, parts: n });
        }
        NetLog.count('msg_out');
        NetLog.count('bytes_out', text.length);
        return true;
      } catch (e) {
        NetLog.count('send_fail');
        nlog('send_fail', { type: msg && msg.type, bytes: text.length, ...errInfo(e) });
        return false;
      }
    }

    function netReceive(conn, raw, handler) {
      let msg = raw;
      if (typeof raw === 'string') {
        NetLog.count('bytes_in', raw.length);
        try { msg = JSON.parse(raw); } catch (e) { NetLog.count('parse_fail'); return; }
      }
      if (!msg || typeof msg !== 'object') return;
      NetLog.count('msg_in');
      if (msg.type === 'CHUNK') {
        // Limites: até 100 pedaços por mensagem (~1,2 MB), 8 mensagens em montagem por conexão
        const n = Number(msg.n);
        const i = Number(msg.i);
        if (!Number.isInteger(n) || n < 1 || n > 100 || !Number.isInteger(i) || i < 0 || i >= n ||
            typeof msg.part !== 'string' || msg.part.length > NET_CHUNK || typeof msg.id !== 'string' || msg.id.length > 40) {
          NetLog.count('chunk_rejected');
          return;
        }
        const buf = conn.__chunks || (conn.__chunks = {});
        if (!buf[msg.id] && Object.keys(buf).length >= 8) { NetLog.count('chunk_rejected'); return; }
        const entry = buf[msg.id] || (buf[msg.id] = { parts: new Array(n), got: 0, at: Date.now() });
        if (entry.parts.length !== n) { NetLog.count('chunk_rejected'); return; }
        if (entry.parts[msg.i] === undefined) { entry.parts[msg.i] = msg.part; entry.got++; }
        if (entry.got === msg.n) {
          delete buf[msg.id];
          NetLog.count('chunked_in');
          try { handler(JSON.parse(entry.parts.join(''))); } catch (e) { NetLog.count('chunk_parse_fail'); }
        }
        // descarta pedaços órfãos antigos (mensagem que nunca completou)
        Object.keys(buf).forEach(k => {
          if (Date.now() - buf[k].at > 30000) {
            nlog('chunk_lost', { got: buf[k].got, of: buf[k].parts.length });
            NetLog.count('chunk_lost');
            delete buf[k];
          }
        });
        return;
      }
      handler(msg);
    }

    // Estado da partida sem as fotos (elas já vão no lobby): mensagem bem menor
    /* ---- O que cada aparelho pode ver ------------------------------------------
       O host guarda a mesa inteira, mas manda a cada convidado só a parte dele:
       - a própria mão completa;
       - as próprias cartas fechadas viradas (só o id, para escolher qual virar);
       - das outras pessoas, a mão e as fechadas como cartas viradas sem id real;
       - o baralho como cartas viradas (só a quantidade importa).
       Cartas abertas na mesa e o monte continuam visíveis para todos.
       viewerId que não está na mesa (espectador) não vê nenhuma carta escondida. */
    function hiddenRun(n, tag) {
      const out = new Array(n);
      for (let i = 0; i < n; i++) out[i] = { id: tag + i, hidden: true };
      return out;
    }
    function stateForNet(viewerId) {
      if (!G) return G;
      return {
        ...G,
        stall: undefined,
        turnEndsAt: undefined,
        turnMsLeft: G.turnEndsAt ? Math.max(0, G.turnEndsAt - Date.now()) : 0,
        deck: hiddenRun(G.deck.length, 'd'),
        sessionLosses: sessionLossesForTable(),
        loserAvatar: null,
        players: G.players.map((p, pi) => {
          const mine = !!viewerId && p.id === viewerId;
          return {
            ...p,
            avatar: null,
            hand: mine ? p.hand : hiddenRun(p.hand.length, 'h' + pi + '_'),
            closed: mine ? p.closed.map(c => ({ id: c.id, hidden: true })) : hiddenRun(p.closed.length, 'f' + pi + '_')
          };
        })
      };
    }

    function restoreAvatars(state) {
      const byId = {};
      lobbySlots.forEach(s => { byId[s.id] = s.avatar; });
      state.players.forEach(p => {
        p.avatar = byId[p.id] || AvatarModule.getDefaultAvatar(p.type === 'bot' && p.persona ? 'bot' : 'human', p.persona);
      });
      if (state.loserId) {
        const lp = state.players.find(p => p.id === state.loserId);
        state.loserAvatar = lp ? lp.avatar : null;
      }
    }
