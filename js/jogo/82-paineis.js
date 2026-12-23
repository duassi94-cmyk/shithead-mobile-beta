'use strict';
/* js/jogo/82-paineis.js · PAINÉIS E AJUSTES
   Painel lateral (placar, jogadas e regras), histórico de jogadas, ajustes (instalar, diagnóstico, versão), aparência e convite.
   Onde mexer: painéis da partida e itens de ajustes.
   Script clássico (não é módulo): divide o escopo global com os outros arquivos de js/jogo/,
   carregados em ordem pela js/ponte.js (veja a lista JOGO lá). Usa as globais que a ponte
   publica (Core, Mods, Mesa, AppConfig...). Comandos que rodam ao carregar só podem usar o
   que já foi definido neste arquivo ou nos anteriores. */
    /* ---- Painel lateral (telas largas): placar, jogadas e regras sempre à vista ----------
       Mesma caixa da janela do ⋯; em telas a partir de 1100×600 (e com o painel ligado em
       Ajustes) ela fica fixa ao lado da mesa, sem fundo escuro e sem "Fechar". */
    const PANEL_MQ = window.matchMedia('(min-width: 1100px) and (min-height: 600px)');
    let dockTabChosen = false;
    function boardDocked() {
      return document.documentElement.dataset.panel !== 'off' && PANEL_MQ.matches;
    }
    function syncBoardDock() {
      const ov = document.getElementById('board-overlay');
      const docked = boardDocked();
      ov.classList.toggle('docked', docked);
      // Fixo é uma região da página, não uma janela por cima
      ov.setAttribute('role', docked ? 'complementary' : 'dialog');
      if (docked) { ov.removeAttribute('aria-modal'); ov.classList.remove('show'); Foco.fechar(ov); }
      else ov.setAttribute('aria-modal', 'true');
      if (docked && !dockTabChosen) { dockTabChosen = true; setOverlayTab('history'); } // na partida, jogadas
    }
    function openBoard(tab) {
      dockTabChosen = true;
      setOverlayTab(tab);
      const aba = document.querySelector(`[data-overlay-tab="${tab}"]`);
      if (!boardDocked()) {
        const ov = document.getElementById('board-overlay');
        ov.classList.add('show');
        Foco.abrir(ov, { foco: aba, fechar: closeBoardOverlay, volta: document.getElementById('btn-game-menu') });
      }
      aba.focus();
    }
    function closeBoardOverlay() {
      const ov = document.getElementById('board-overlay');
      ov.classList.remove('show');
      Foco.fechar(ov);
    }
    PANEL_MQ.addEventListener?.('change', () => { syncBoardDock(); if (G) renderGame(); });

    /* ---- Jogadas: histórico público da partida (o mais recente em cima) -------------- */
    function renderHistoryList() {
      const el = document.getElementById('overlay-history-list');
      const list = G && Array.isArray(G.history) ? G.history : [];
      if (!list.length) { el.innerHTML = '<li class="history-empty">Nenhuma jogada ainda.</li>'; return; }
      const nameOf = (id) => {
        const p = G.players.find(x => x.id === id);
        if (!p) return null;
        return id === myPlayerId && G.mode !== 'sim' ? 'Você' : p.name;
      };
      el.innerHTML = list.slice().reverse().map(e =>
        `<li class="history-item h-${e.k}${e.fx ? ' fx-' + e.fx : ''}"><span class="history-turn">${e.t}</span><span>${esc(PlayHistory.text(e, nameOf))}</span></li>`
      ).join('');
    }
    // Aba aberta durante a partida: acompanha as jogadas novas
    function refreshHistoryIfOpen() {
      syncBoardDock();
      const ov = document.getElementById('board-overlay');
      if (!ov.classList.contains('show') && !boardDocked()) return;
      // A aba à vista acompanha a partida (no painel fixo, as três)
      if (!document.getElementById('overlay-pane-history').hidden) renderHistoryList();
      else if (!document.getElementById('overlay-pane-board').hidden) renderBoardOverlay();
      else if (!document.getElementById('overlay-pane-powers').hidden) setOverlayTab('powers');
      else setOverlayTab('rules');
    }

    /* ---- Ajustes: instalar no celular, diagnóstico, versão --------------------------- */
    let deferredInstall = null;
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault(); // o jogo mostra o próprio botão "Instalar" em Ajustes
      deferredInstall = e;
      if (currentView === 'settings') renderInstallBox();
    });
    window.addEventListener('appinstalled', () => {
      deferredInstall = null;
      nlog('app_installed');
      renderInstallBox();
    });
    function isStandalone() {
      return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
    }
    function renderInstallBox() {
      const ua = navigator.userAgent || '';
      const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      const installed = isStandalone();
      document.getElementById('lbl-install-status').textContent = installed
        ? 'O jogo já está instalado neste aparelho e abre em tela cheia.'
        : (deferredInstall ? 'Instale para abrir em tela cheia, direto da tela inicial, mesmo sem internet para jogar contra bots.'
          : (ios ? 'No iPhone e no iPad, a instalação é pelo Safari:' : 'Instale pelo menu do navegador:'));
      document.getElementById('btn-install').hidden = installed || !deferredInstall;
      document.getElementById('install-ios').hidden = installed || !ios;
      document.getElementById('install-other').hidden = installed || ios || !!deferredInstall;
    }
    document.getElementById('btn-install').addEventListener('click', () => {
      if (!deferredInstall) return;
      const ev = deferredInstall;
      ev.prompt();
      ev.userChoice.then((c) => {
        nlog('install_choice', { outcome: c && c.outcome });
        deferredInstall = null;
        renderInstallBox();
      }, () => {});
    });
    /* ---- Ajustes → Aparência (naipes, verso, mesa) ------------------------------------ */
    function renderLookBox() {
      const look = Aparencia.get();
      document.querySelectorAll('#box-look [data-look]').forEach(b => {
        b.setAttribute('aria-pressed', String(look[b.dataset.look] === b.dataset.value));
      });
      // Prévia: uma carta de cada naipe + um verso, sobre o feltro escolhido
      const sample = [['A', 14, '♠'], ['K', 13, '♥'], ['7', 7, '♦'], ['10', 10, '♣']].map(([label, val, suit], i) => ({
        key: 'pv' + i, card: { id: 'pv' + i, label, val, suit, isRed: suit === '♥' || suit === '♦', isJoker: false }
      }));
      sample.push({ key: 'pvback', card: null });
      Mesa.pile(document.getElementById('look-preview'), sample, []);
    }
    // Menu ⋯ da mesa: lado da mão (mesma opção de Ajustes → Aparência); o menu fica aberto
    function renderHandSideItem() {
      const left = Aparencia.get().hand === 'left';
      const b = document.getElementById('btn-hand-side');
      b.setAttribute('aria-pressed', String(left));
      b.querySelector('span').textContent = left ? 'Mão à esquerda: ligado' : 'Mão à esquerda: desligado';
    }
    document.getElementById('btn-hand-side').addEventListener('click', () => {
      Aparencia.set('hand', Aparencia.get().hand === 'left' ? 'right' : 'left');
      SoundEngine.select();
      renderHandSideItem();
      if (G) renderGame();
    });
    renderHandSideItem();
    // Menu ⋯ da mesa: lado do botão Jogar (mesma opção de Ajustes → Aparência)
    function renderPlaySideItem() {
      const right = Aparencia.get().play === 'right';
      const b = document.getElementById('btn-play-side');
      b.setAttribute('aria-pressed', String(right));
      b.querySelector('span').textContent = right ? 'Jogar à direita: ligado' : 'Jogar à direita: desligado';
    }
    document.getElementById('btn-play-side').addEventListener('click', () => {
      Aparencia.set('play', Aparencia.get().play === 'right' ? 'left' : 'right');
      SoundEngine.select();
      renderPlaySideItem();
    });
    renderPlaySideItem();

    document.getElementById('box-look').addEventListener('click', (e) => {
      const b = e.target.closest('[data-look]');
      if (!b) return;
      Aparencia.set(b.dataset.look, b.dataset.value);
      SoundEngine.select();
      renderLookBox();
      if (b.dataset.look === 'panel') syncBoardDock();
      if (b.dataset.look === 'hand') renderHandSideItem();
      if (b.dataset.look === 'play') renderPlaySideItem();
    });

    /* ---- Ajustes → Som e vibração (só neste aparelho) ---------------------------------- */
    function renderSenseBox() {
      const val = { vibrar: Vibracao.ligada() ? 'on' : 'off', som: SoundEngine.modo() };
      document.querySelectorAll('#box-sense [data-pref]').forEach(b => {
        b.setAttribute('aria-pressed', String(val[b.dataset.pref] === b.dataset.value));
      });
      const aviso = document.getElementById('lbl-vibrar-aviso');
      aviso.textContent = Vibracao.aviso();
      aviso.hidden = !aviso.textContent;
    }
    document.getElementById('box-sense').addEventListener('click', (e) => {
      const b = e.target.closest('[data-pref]');
      if (!b) return;
      if (b.dataset.pref === 'vibrar') Vibracao.definir(b.dataset.value === 'on');
      else SoundEngine.definirModo(b.dataset.value);
      SoundEngine.select();
      renderSenseBox();
    });

    function renderSettingsView() {
      renderLookBox();
      renderSenseBox();
      renderInstallBox();
      refreshLogPanelUI();
      document.getElementById('lbl-about').textContent =
        `Shithead! · build ${AppConfig.BUILD}${AppConfig.ENV !== 'prod' ? ' (' + AppConfig.ENV + ')' : ''}. ` +
        'Jogue com amigos (conexão direta entre os aparelhos) ou contra bots.';
    }

    /* ---- Convite: quem abriu o link ou leu o QR Code --------------------------------- */
    document.getElementById('btn-join-invite').addEventListener('click', () => {
      SoundEngine.init();
      joinRoom(document.getElementById('inp-room-code').value);
    });
    document.getElementById('btn-invite-home').addEventListener('click', () => showView('home', { replace: true }));
