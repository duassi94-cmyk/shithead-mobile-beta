'use strict';
/* js/jogo/20-placar.js · PLACAR
   Histórico geral (neste aparelho) e da sessão da sala: quem escapou em que ordem, por id do aparelho.
   Onde mexer: pontuação, ranking e o que é gravado de cada partida.
   Script clássico (não é módulo): divide o escopo global com os outros arquivos de js/jogo/,
   carregados em ordem pela js/ponte.js (veja a lista JOGO lá). Usa as globais que a ponte
   publica (Core, Mods, Mesa, AppConfig...). Comandos que rodam ao carregar só podem usar o
   que já foi definido neste arquivo ou nos anteriores. */
    /* ==========================================================================
       PLACAR: histórico geral (neste aparelho) + sessão da sala
       - Cada partida vira um registro com a ordem em que os jogadores escaparam.
       - Jogadores são identificados pelo id do aparelho (trocar o nome não perde o histórico).
       - Só pessoas entram no placar; simulação e tutorial não contam.
       - Geral: cada aparelho guarda as partidas de que participou (host e convidados).
       - Sessão: contada pelo host enquanto a sala estiver aberta e enviada a todos.
       ========================================================================== */
    const HISTORY_KEY = 'sh_history_v1';
    const HISTORY_MAX = 500;
    let sessionRecords = [];
    let boardTab = 'session';

    // O host aparece como 'local_host' na mesa; no histórico vale o id do aparelho dele
    function canonicalId(id) {
      return id === 'local_host' ? getDeviceId() : id;
    }

    function loadHistory() {
      try {
        const arr = JSON.parse(Store.get(HISTORY_KEY) || '[]');
        return Array.isArray(arr) ? arr : [];
      } catch (e) {
        return [];
      }
    }

    function addToHistory(record) {
      const hist = loadHistory();
      if (hist.some(r => r.matchId === record.matchId)) return; // já registrada
      hist.push(record);
      while (hist.length > HISTORY_MAX) hist.shift();
      Store.set(HISTORY_KEY, JSON.stringify(hist));
    }

    function buildMatchRecord() {
      const n = G.players.length;
      const order = G.escapeOrder || [];
      return {
        matchId: `${getDeviceId()}_${Date.now().toString(36)}`,
        at: new Date().toISOString(),
        room: roomCode || null,
        n,
        players: G.players.map(p => {
          const idx = order.indexOf(p.id);
          return {
            id: canonicalId(p.id),
            name: p.name,
            human: p.type === 'human' || !!p.disconnected,
            place: p.id === G.loserId ? n : (idx === -1 ? n - 1 : idx + 1)
          };
        })
      };
    }

    function computeStats(records, wantBots = false) {
      const stats = {};
      records.forEach(rec => {
        rec.players.forEach(p => {
          if (p.human === wantBots) return;
          const s = stats[p.id] || (stats[p.id] = { id: p.id, name: p.name, played: 0, losses: 0, firsts: 0, placeSum: 0, lastAt: '' });
          s.played++;
          if (p.place === rec.n) s.losses++;
          if (p.place === 1) s.firsts++;
          s.placeSum += p.place;
          if (rec.at >= s.lastAt) { s.name = p.name; s.lastAt = rec.at; }
        });
      });
      return Object.values(stats).sort((a, b) =>
        (a.losses / a.played) - (b.losses / b.played) || b.played - a.played || b.firsts - a.firsts);
    }

    function avatarForId(id) {
      const slot = lobbySlots.find(s => canonicalId(s.id) === id || s.id === id);
      return slot ? slot.avatar : AvatarModule.getDefaultAvatar('human', null);
    }

    // withBots: na sessão, os bots aparecem numa seção à parte, sem posição no ranking
    function leaderboardHtml(records, emptyText, withBots = false) {
      const rows = computeStats(records);
      const botRows = withBots ? computeStats(records, true) : [];
      // Placar vazio: ícone, o motivo e o que vai aparecer aqui
      if (rows.length === 0 && botRows.length === 0) return `<div class="board-empty board-empty-full">` +
        `<svg class="ico" aria-hidden="true"><use href="#i-trophy"/></svg><b>${emptyText}</b>` +
        `<span>Ao fim de cada partida, o placar mostra quem sobrou com cartas (💀) e quem saiu primeiro (🥇).</span></div>`;
      let html = rows.length ? statsTableHtml(rows, true) : `<div class="board-empty">${emptyText}</div>`;
      if (botRows.length) html += `<div class="board-section-title">🤖 Bots (fora do ranking)</div>${statsTableHtml(botRows, false)}`;
      return html;
    }

    function botAvatarForId(id) {
      const slot = lobbySlots.find(s => s.id === id);
      const gp = G && G.players.find(p => p.id === id);
      const persona = (slot && slot.persona) || (gp && gp.persona) || 'medium';
      return (slot && slot.avatar) || AvatarModule.getDefaultAvatar('bot', persona);
    }

    function statsTableHtml(rows, ranked) {
      const me = getDeviceId();
      return `<table class="board">
        <thead><tr><th></th><th class="b-name">${ranked ? 'Jogador' : 'Bot'}</th><th title="Partidas">P</th><th title="Vezes que foi o Shithead">💀</th><th title="% de derrotas">%</th><th title="Vezes que saiu em 1º">🥇</th><th title="Posição média de saída (1 = melhor)">Pos</th></tr></thead>
        <tbody>${rows.map((s, i) => {
          const isMe = ranked && s.id === me;
          const av = ranked ? avatarForId(s.id) : botAvatarForId(s.id);
          return `
          <tr class="${isMe ? 'b-me' : (ranked ? '' : 'b-bot')}">
            <td class="b-rank">${ranked ? i + 1 : '–'}</td>
            <td class="b-name"><img class="avatar-sm b-av" src="${esc(av)}" alt="" /><span>${esc(s.name)}${isMe ? ' <em>(você)</em>' : ''}</span></td>
            <td>${s.played}</td>
            <td class="b-loss">${s.losses}</td>
            <td>${Math.round((s.losses / s.played) * 100)}%</td>
            <td>${s.firsts}</td>
            <td>${(s.placeSum / s.played).toFixed(1)}</td>
          </tr>`;
        }).join('')}</tbody></table>`;
    }

    function renderScoreboard() {
      const el = document.getElementById('scoreboard-list');
      if (!el) return;
      if (document.getElementById('board-overlay')?.classList.contains('show')) renderBoardOverlay();
      document.querySelectorAll('[data-board]').forEach(b => b.classList.toggle('active', b.dataset.board === boardTab));
      const note = document.getElementById('lbl-board-note');
      const resetBtn = document.getElementById('btn-reset-scores');
      if (boardTab === 'session') {
        el.innerHTML = leaderboardHtml(sessionRecords, 'Nenhuma partida nesta sessão ainda.', true);
        note.textContent = (joinRoomCode ? `Sala ${joinRoomCode}` : (roomCode ? `Sala ${roomCode}` : 'Partidas locais')) + ` · ${sessionRecords.length} partida(s) · zera ao abrir uma sala nova`;
        resetBtn.style.display = isHost ? 'inline-block' : 'none';
      } else {
        const hist = loadHistory();
        el.innerHTML = leaderboardHtml(hist, 'Nenhuma partida registrada neste aparelho ainda.');
        note.textContent = `${hist.length} partida(s) guardadas neste aparelho`;
        resetBtn.style.display = 'inline-block';
      }
    }

    // Derrotas na sessão por jogador da mesa (para o 💀 ao lado de cada um)
    function sessionLossesForTable() {
      const out = {};
      if (!G) return out;
      G.players.forEach(p => {
        const cid = canonicalId(p.id);
        out[p.id] = sessionRecords.filter(r => r.players.some(x => x.id === cid && x.place === r.n)).length;
      });
      return out;
    }

    // Fim de partida (host): grava, atualiza a sessão e avisa todos os aparelhos
    function recordMatchResult() {
      if (!G || G.mode !== 'normal' || G.resultRecorded) return;
      G.resultRecorded = true;
      const record = buildMatchRecord();
      if (!record.players.some(p => p.human)) return;
      addToHistory(record);
      sessionRecords.push(record);
      G.sessionLosses = sessionLossesForTable();
      joinedConns().forEach(c => netSend(c, { type: 'MATCH_RESULT', record, session: sessionRecords }));
      renderScoreboard();
    }

    function renderLobbySlots() {
      const container = document.getElementById('slots-container');
      document.getElementById('lbl-player-count').textContent = lobbySlots.length;
      if (lobbySlots.length >= 6) {
        document.getElementById('sel-decks').value = '2';
      }
      const foco = Foco.marcar(container);
      container.innerHTML = '';

      lobbySlots.forEach((slot, idx) => {
        const div = document.createElement('div');
        div.className = 'slot-item';
        const avatarSrc = slot.avatar || AvatarModule.getDefaultAvatar(slot.type, slot.persona);

        if (slot.type === 'human') {
          div.innerHTML = `
            <div class="slot-left">
              <span class="badge slot-num">#${idx + 1}</span>
              <img src="${esc(avatarSrc)}" class="avatar-sm" alt="" />
              <strong>${esc(slot.name)}${slot.id === myPlayerId ? ' <span class="you-tag">(você)</span>' : ''}</strong>
            </div>
            <div class="slot-right">
              ${idx === 0 ? '<span class="badge">Host</span>' : (isHost
                ? `<span class="badge ${clientConns.some(c => c.__playerId === slot.id) ? 'badge-online' : 'badge-offline'}">${clientConns.some(c => c.__playerId === slot.id) ? 'online' : 'offline'}</span>
                   <button data-kick="${idx}" class="btn btn-danger slot-x" title="Remover jogador" aria-label="Remover ${esc(slot.name)}">X</button>`
                : '<span class="badge">Humano</span>')}
            </div>
          `;
        } else {
          // Bot: o seletor já mostra o nome (sem nome repetido sobreposto ao seletor)
          div.innerHTML = isHost ? `
            <div class="slot-left slot-left-bot">
              <span class="badge slot-num">#${idx + 1}</span>
              <img src="${esc(avatarSrc)}" class="avatar-sm" alt="" />
              <select data-idx="${idx}" class="sel-bot-persona" title="Nível do bot" aria-label="Bot do lugar ${idx + 1}">
                <option value="easy" ${slot.persona === 'easy' ? 'selected' : ''}>Tio Barnabé (Fácil)</option>
                <option value="medium" ${slot.persona === 'medium' ? 'selected' : ''}>Madame Lola (Médio)</option>
                <option value="hard" ${slot.persona === 'hard' ? 'selected' : ''}>Dr. Chaos (Difícil)</option>
                <option value="random">Aleatório</option>
              </select>
            </div>
            ${lobbySlots.length > 3 ? `<button data-remove="${idx}" class="btn btn-danger slot-x" title="Remover bot" aria-label="Remover ${esc(slot.name)}, lugar ${idx + 1}">X</button>` : ''}
          ` : `
            <div class="slot-left">
              <span class="badge slot-num">#${idx + 1}</span>
              <img src="${esc(avatarSrc)}" class="avatar-sm" alt="" />
              <strong>${esc(slot.name)}</strong>
            </div>
            <span class="badge slot-ia">IA</span>
          `;
        }
        container.appendChild(div);
      });

      container.querySelectorAll('.sel-bot-persona').forEach(sel => {
        sel.addEventListener('change', (e) => {
          const i = parseInt(e.target.dataset.idx, 10);
          let val = e.target.value;
          if (val === 'random') {
            const keys = ['easy', 'medium', 'hard'];
            val = keys[Math.floor(Math.random() * keys.length)];
          }
          lobbySlots[i].persona = val;
          lobbySlots[i].name = AppConfig.AI_PERSONAS[val].name;
          lobbySlots[i].avatar = AvatarModule.getDefaultAvatar('bot', val);
          renderLobbySlots();
          broadcastLobby();
        });
      });

      container.querySelectorAll('[data-remove]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          if (lobbySlots.length <= 3) return;
          const i = parseInt(e.target.dataset.remove, 10);
          lobbySlots.splice(i, 1);
          renderLobbySlots();
          broadcastLobby();
        });
      });

      // Host remove um jogador humano (ex.: duplicado ou que saiu)
      container.querySelectorAll('[data-kick]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          const i = parseInt(e.target.dataset.kick, 10);
          const slot = lobbySlots[i];
          if (!slot || i === 0) return;
          kickPlayer(slot.id);
        });
      });
      Foco.repor(foco);
      renderRulesSummary();
      if (currentView === 'home') renderHomeView();
    }

    // Volta a ser o "dono" da própria mesa local (depois de sair/ser removido de uma sala):
    // larga a sala (Sessao.virarLocal, js/jogo/05-sessao.js) e refaz os lugares da mesa
    function resetToLocalLobby() {
      Sessao.virarLocal();
      if (hostAway) setHostAway(false);
      const myName = document.getElementById('inp-name').value.trim() || 'Você';
      lobbySlots = [
        { id: 'local_host', name: myName, type: 'human', persona: null, avatar: myCustomAvatar || AvatarModule.getDefaultAvatar('human', null) },
        ...['easy', 'medium', 'hard'].map((p, i) => ({ id: 'bot_' + (i + 1), name: AppConfig.AI_PERSONAS[p].name, type: 'bot', persona: p, avatar: AvatarModule.getDefaultAvatar('bot', p) }))
      ];
      G = null;
      renderLobbySlots();
    }

    // Sai da sala de outro (ou da tentativa de entrar) e volta a ser dono da própria mesa
    function voltarAoModoLocal(motivo) {
      nlog('local_mode_restored', { motivo, hadConn: !!hostConn });
      resetToLocalLobby();
      setGuestLobbyMode(false);
    }

    /* Partida local (bots, tutorial, Escalada) só começa com este aparelho como dono da mesa.
       Uma tentativa de entrar numa sala que falhou deixava isHost = false sem conexão nenhuma:
       a partida local ficava sem dono (bots parados; troca e jogada que não iam a lugar
       nenhum). Relato do iPhone, 2026-12-01; caso em tests/node/cenarios/sessao.mjs.
       Recusa (com aviso) só se há de fato uma sala online: convidado conectado ao host ou
       esperando ele voltar. */
    function garantirModoLocal() {
      if (isHost) return true;
      if (Sessao.papel() === 'convidado' || (joinRoomCode && waitingHostReturn())) {
        showInvalidWarning('Você está numa sala online: saia dela para jogar sozinho.');
        return false;
      }
      voltarAoModoLocal('partida_local');
      return true;
    }

    function kickPlayer(pid) {
      nlog('kick', { pid: shortId(pid) });
      clientConns.filter(c => c.__playerId === pid).forEach(c => {
        c.__kicked = true;
        try { netSend(c, { type: 'KICKED' }); } catch (e) {}
        setTimeout(() => { try { c.close(); } catch (e) {} }, 300);
      });
      for (let i = clientConns.length - 1; i >= 0; i--) {
        if (clientConns[i].__playerId === pid) clientConns.splice(i, 1);
      }
      // Se estiver numa partida em andamento, um bot assume o lugar
      const gp = G && G.phase !== 'GAMEOVER' && G.phase !== 'ABANDONED' ? G.players.find(p => p.id === pid) : null;
      if (gp) {
        botTakesSeat(gp); // removido pelo host: o bot assume na hora (mesmo com a mesa esperando quedas)
        // Na preparação, se todos os outros já estavam prontos, a partida começa
        if (G.phase === 'SWAP' && G.players.every(pl => pl.readySwap)) evaluateStartAndDirection();
        broadcastState();
        scheduleBotIfNeeded();
      }
      lobbySlots = lobbySlots.filter(s => s.id !== pid);
      // Removido deixa de ser "conhecido": com a sala trancada, não volta sozinho
      delete guestSecrets[pid];
      renderLobbySlots();
      broadcastLobby();
    }
