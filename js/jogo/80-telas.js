'use strict';
/* js/jogo/80-telas.js · TELAS DE ENTRADA
   Início, convite, sala, placar e ajustes: uma vista por vez em #screen-lobby, com o botão voltar do celular; sair ou fechar a sala.
   Onde mexer: navegação entre telas.
   Script clássico (não é módulo): divide o escopo global com os outros arquivos de js/jogo/,
   carregados em ordem pela js/ponte.js (veja a lista JOGO lá). Usa as globais que a ponte
   publica (Core, Mods, Mesa, AppConfig...). Comandos que rodam ao carregar só podem usar o
   que já foi definido neste arquivo ou nos anteriores. */
    /* ==========================================================================
       TELAS DE ENTRADA: Início, Convite, Sala, Placar e Ajustes
       Uma "vista" ativa por vez dentro da tela de entrada (#screen-lobby). Cada troca
       entra no histórico do navegador: o botão voltar do celular volta para a vista
       anterior em vez de fechar o jogo. O perfil (foto e nome) e os avisos de conexão
       são um bloco só, colocado na vista ativa.
       ========================================================================== */
    const LOBBY_VIEWS = ['home', 'invite', 'room', 'board', 'settings', 'escalada', 'run']; // escalada e run: js/escalada-ui/
    let currentView = 'home';
    let viewDepth = 0; // quantas vistas o jogo empilhou no histórico (voltar não sai do jogo)

    // Numa sala online: host com sala aberta ou convidado ligado a uma sala
    function inRoom() {
      return isHost ? !!roomCode : (!!joinRoomCode && guestJoinedRoom === joinRoomCode);
    }
    // Partida sozinho com uma sala online aberta: avisa e devolve true (quem chama não começa)
    function avisarSalaAberta() {
      if (!inRoom()) return false;
      showInvalidWarning(isHost ? 'Feche a sala para jogar sozinho.' : 'Você está numa sala online: saia dela para jogar sozinho.');
      return true;
    }
    const gameScreenActive = () => document.getElementById('screen-game').classList.contains('active');

    const TELAS_DA_ENTRADA = ['home', 'invite', 'room'];
    function showView(name, { push = true, replace = false } = {}) {
      if (!LOBBY_VIEWS.includes(name)) name = 'home';
      // Saiu das telas de entrada (Início, Convite, Sala) no meio de uma primeira entrada que
      // ainda não conectou: desiste dela (a volta para uma sala que caiu continua esperando)
      if (!TELAS_DA_ENTRADA.includes(name) && Sessao.papel() === 'entrando' && !hostLostAt && !guestJoinedRoom) voltarAoModoLocal('saiu_da_entrada');
      // Telas de jogo online: já busca a retransmissão (o Metered leva alguns segundos)
      if (name === 'invite' || name === 'room') Retransmissao.prefetch();
      const prev = currentView;
      currentView = name;
      document.querySelectorAll('.lobby-view').forEach(v => v.classList.toggle('active', v.dataset.view === name));
      const view = document.getElementById('view-' + name);
      const profile = document.getElementById('profile-card');
      const profileSlot = view.querySelector('.profile-slot');
      if (profileSlot) profileSlot.appendChild(profile);
      profile.hidden = !profileSlot;
      const statusSlot = view.querySelector('.status-slot');
      if (statusSlot) statusSlot.appendChild(document.getElementById('join-net-status'));
      document.getElementById('btn-view-back').hidden = name === 'home';
      document.querySelector('#screen-lobby .brand-header').classList.toggle('has-back', name !== 'home');
      const subs = { invite: 'Convite para uma sala', board: 'Placar', settings: 'Ajustes', escalada: 'Escalada', run: 'Escalada' };
      // (Início e Sala reescrevem o subtítulo com o estado da sala: "● Online")
      setBrandSub(name === 'home' ? HOME_TAGLINE : (name === 'room' ? 'Mesa e regras' : subs[name]));
      if (name === 'home') renderHomeView();
      else if (name === 'room') renderRoomView();
      else if (name === 'board') renderScoreboard();
      else if (name === 'settings') renderSettingsView();
      else if ((name === 'escalada' || name === 'run') && window.EscaladaTela) EscaladaTela.render(name);
      if (name !== prev) {
        const sp = view.querySelector('.scroll-panel');
        if (sp) sp.scrollTop = 0;
        Foco.naVista();
      }
      try {
        if (replace) history.replaceState({ view: name }, '', '#' + name);
        else if (push && name !== prev) { history.pushState({ view: name }, '', '#' + name); viewDepth++; }
      } catch (e) { /* histórico indisponível (ex.: arquivo local): segue sem ele */ }
    }

    // Botão voltar (do celular ou do navegador)
    window.addEventListener('popstate', (e) => {
      if (gameScreenActive()) {
        // Na mesa, voltar não tira ninguém da partida sem querer
        try { history.pushState({ view: 'game' }, '', '#jogo'); } catch (err) {}
        showInvalidWarning('Para sair da partida, use ⋯ → Sair da mesa.');
        return;
      }
      viewDepth = Math.max(0, viewDepth - 1);
      const v = e.state && e.state.view;
      showView(LOBBY_VIEWS.includes(v) ? v : 'home', { push: false });
    });
    document.getElementById('btn-view-back').addEventListener('click', () => {
      if (viewDepth > 0) history.back();
      else showView('home', { replace: true });
    });

    // Entrou na mesa: cria uma entrada no histórico. Sem ela, o voltar do celular na
    // primeira página fecharia o jogo no meio da partida (com ela, cai no aviso acima).
    new MutationObserver(() => {
      if (gameScreenActive() && !(history.state && history.state.view === 'game')) {
        try { history.pushState({ view: 'game' }, '', '#jogo'); viewDepth++; } catch (e) {}
      }
    }).observe(document.getElementById('screen-game'), { attributes: true, attributeFilter: ['class'] });

    // Volta para a entrada depois da mesa: a sala, se ainda estiver numa; senão o início
    function showLobbyAfterGame() {
      document.getElementById('screen-game').classList.remove('active');
      document.getElementById('screen-lobby').classList.add('active');
      showView(inRoom() ? 'room' : 'home', { replace: true });
      Foco.naVista(); // a tela pode ser a mesma de antes da partida
    }

    function renderHomeView() {
      const room = inRoom();
      const code = isHost ? roomCode : joinRoomCode;
      const banner = document.getElementById('btn-back-to-room');
      banner.hidden = !room;
      document.getElementById('btn-home-leave-room').hidden = !room;
      if (room) {
        document.getElementById('lbl-back-to-room').textContent = isHost ? `Sua sala ${code} está aberta` : `Você está na sala ${code}`;
        document.getElementById('lbl-home-leave-room').textContent = isHost ? 'Fechar sala' : 'Sair da sala';
      }
      // Topo: "● Online · sala X" enquanto houver sala; senão a versão
      if (currentView === 'home') setBrandSub(room ? `Online · sala ${code}` : HOME_TAGLINE, room);
      // Numa sala, os caminhos de começar outra coisa ficam escondidos (evita confusão)
      ['play-bots-row', 'btn-create-host', 'btn-show-join'].forEach(id => { document.getElementById(id).hidden = room; });
      if (room) document.getElementById('join-box').style.display = 'none';
      const bots = lobbySlots.filter(s => s.type === 'bot').length;
      const preset = presetFor(currentLobbyRules());
      document.getElementById('lbl-play-bots-sub').textContent =
        `${bots} bot${bots === 1 ? '' : 's'} · ${preset ? (preset.mine ? '★ ' : 'regras ') + preset.name : 'regras personalizadas'} · começa na hora`;
    }

    function renderRoomView() {
      const room = inRoom();
      if (currentView === 'room') {
        setBrandSub(room ? (isHost ? 'Sua sala online' : 'Sala online') : 'Mesa e regras', room);
      }
      const box = document.getElementById('box-online');
      box.style.display = room ? 'flex' : 'none';
      if (room) {
        const code = isHost ? roomCode : joinRoomCode;
        document.getElementById('lbl-room-title').textContent = `Sala ${code}`;
        document.getElementById('lbl-leave-room').textContent = isHost ? 'Fechar sala' : 'Sair da sala';
        if (!isHost) document.getElementById('host-qr-box').style.display = 'none';
      }
      renderRulesSummary();
    }

    document.getElementById('btn-open-settings').addEventListener('click', () => showView('settings'));
    document.getElementById('btn-open-board').addEventListener('click', () => showView('board'));
    document.getElementById('btn-open-table').addEventListener('click', () => showView('room'));
    document.getElementById('btn-bots-custom').addEventListener('click', () => {
      showView('room');
      const box = document.getElementById('box-rules');
      box.style.display = 'flex';
      document.getElementById('btn-rules-custom').setAttribute('aria-expanded', 'true');
      document.getElementById('box-rules-summary').scrollIntoView({ block: 'start' });
    });
    document.getElementById('btn-back-to-room').addEventListener('click', () => showView('room'));
    document.getElementById('btn-avatar-menu').addEventListener('click', () => {
      const box = document.getElementById('photo-actions');
      box.hidden = !box.hidden;
    });

    // Jogar contra bots: começa na hora, com os lugares e as regras guardados
    document.getElementById('btn-play-bots').addEventListener('click', () => {
      if (!garantirModoLocal() || avisarSalaAberta()) return;
      SoundEngine.init();
      while (lobbySlots.length < 3) document.getElementById('btn-add-bot').click();
      startNewMatch(false, 'normal');
    });

    /* ---- Sair da sala (convidado) / fechar a sala (host) ----------------------------- */
    function leaveRoom() {
      if (isHost && roomCode) {
        nlog('room_closed', { guests: joinedConns().length });
        joinedConns().forEach(c => { try { netSend(c, { type: 'ROOM_CLOSED' }); } catch (e) {} });
        const conns = clientConns.slice();
        conns.forEach(c => { c.__kicked = true; });
        clientConns = [];
        const peer = Sessao.fecharSala();
        clearTimeout(hostRetryTimer);
        setTimeout(() => {
          conns.forEach(c => { try { c.close(); } catch (e) {} });
          if (peer) { try { peer.destroy(); } catch (e) {} }
        }, 300);
        setRoomLocked(false);
        Object.keys(guestSecrets).forEach(k => { delete guestSecrets[k]; });
        lobbySlots = lobbySlots.filter(s => s.type === 'bot' || s.id === myPlayerId);
        document.getElementById('host-qr-box').style.display = 'none';
        setNetStatus('host-net-status', '', 'info');
        renderLobbySlots();
      } else if (!isHost && joinRoomCode) {
        nlog('room_left');
        voltarAoModoLocal('saiu');
        setNetStatus('join-net-status', '', 'info');
      }
      showView('home', { replace: true });
    }
    async function confirmLeaveRoom() {
      if (isHost && joinedConns().length &&
        !(await askDialog({ text: 'Fechar a sala? Os convidados serão desconectados.', ok: 'Fechar sala', danger: true }))) return;
      leaveRoom();
    }
    document.getElementById('btn-leave-room').addEventListener('click', confirmLeaveRoom);
    document.getElementById('btn-home-leave-room').addEventListener('click', confirmLeaveRoom);

    // Subtítulo do topo; online = bolinha verde antes do texto.
    // O número da build fica em Ajustes → Ajuda e diagnóstico (não na tela inicial).
    function setBrandSub(text, online = false) {
      const el = document.getElementById('lbl-brand-sub');
      el.classList.toggle('is-online', !!online);
      el.innerHTML = (online ? '<span class="online-dot" aria-hidden="true"></span>' : '') + esc(text);
    }
