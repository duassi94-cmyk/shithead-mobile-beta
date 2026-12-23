'use strict';
/* js/jogo/00-estado.js · ESTADO E AJUDANTES DA TELA
   Variáveis compartilhadas por todos os arquivos de js/jogo/ (G = a mesa, myPlayerId, lobbySlots, cartas selecionadas, conexões), avisos curtos (toast), desenho de carta e voo de cartas.
   Onde mexer: nome e estado inicial das variáveis globais; aviso de jogada inválida; animação de carta voando.
   Script clássico (não é módulo): divide o escopo global com os outros arquivos de js/jogo/,
   carregados em ordem pela js/ponte.js (veja a lista JOGO lá). Usa as globais que a ponte
   publica (Core, Mods, Mesa, AppConfig...). Comandos que rodam ao carregar só podem usar o
   que já foi definido neste arquivo ou nos anteriores. */
    /* ==========================================================================
       7. CONTROLADOR DE ESTADO E INTERFACE (GameApp)
       ========================================================================== */
    // isHost, myPlayerId, roomCode, myPeer, hostConn, joinRoomCode, guestJoinedRoom, pendingSend: js/jogo/05-sessao.js
    let clientConns = [];
    let myCustomAvatar = Store.get('sh_player_avatar') || null;

    let lobbySlots = [
      { id: 'local_host', name: 'Você', type: 'human', persona: null, avatar: myCustomAvatar || AvatarModule.getDefaultAvatar('human', null) },
      { id: 'bot_1', name: AppConfig.AI_PERSONAS.easy.name, type: 'bot', persona: 'easy', avatar: AvatarModule.getDefaultAvatar('bot', 'easy') },
      { id: 'bot_2', name: AppConfig.AI_PERSONAS.medium.name, type: 'bot', persona: 'medium', avatar: AvatarModule.getDefaultAvatar('bot', 'medium') },
      { id: 'bot_3', name: AppConfig.AI_PERSONAS.hard.name, type: 'bot', persona: 'hard', avatar: AvatarModule.getDefaultAvatar('bot', 'hard') }
    ];

    let G = null;
    let selectedHandIds = new Set();
    let selectedOpenIds = new Set();
    let swapHandId = null;
    // Convidado: o host parou de dar sinal (a jogada em trânsito, pendingSend, fica em 05-sessao.js)
    let hostAway = false;
    const HOST_AWAY_MS = 6000; // o host avisa a cada 2,5 s
    const TURN_ACTIONS = ['PLAY_CARDS', 'PICKUP_PILE', 'PLAY_BLIND', 'PASS_TURN'];
    // Todas as ações que o motor conhece; outra é ação própria de um poder da Escalada (Core.apply → gancho acaoDoPoder)
    const ACOES_DO_MOTOR = [...TURN_ACTIONS, 'SWAP_CARDS', 'READY_SWAP', 'READY_AUTO', 'UNREADY_RETURN', 'SPEED_TAP', 'SPEED_WIN'];
    function guestBusyText() {
      if (isHost || !G) return '';
      if (hostAway) return 'O host saiu do jogo por um instante. Aguarde ele voltar...';
      if (pendingSend) return 'Enviando sua jogada...';
      return '';
    }
    let aiTimeout = null;
    let speedLock = false;
    let toastTimer = null;
    const HOME_TAGLINE = 'Cartas com amigos ou contra bots'; // subtítulo da tela inicial

    /* A limpeza de tudo que vem da rede (sanitize*, esc) e o código da sala moram em
       js/rede/sanitizar.js; chegam aqui pela ponte (js/ponte.js). */

    // Monte grande da mesa atual (regra da partida ou o padrão do nº de baralhos)
    function bigPileThreshold() {
      return (G && G.rules && G.rules.bigPile) || defaultBigPile(G && G.rules ? G.rules.decks : 1);
    }

    // Vibra pela porta única (js/servicos/vibracao.js: a opção de Ajustes e o primeiro toque)
    function safeVibrate(pattern) { Vibracao.vibrar(pattern); }

    /* Caixa do próprio jogo no lugar de confirm()/prompt() do navegador, que são
       bloqueados em navegadores dentro de apps (e no navegador embutido do Claude).
       askDialog({ text, ok, input }) → Promise: true/false, ou o texto digitado / null. */
    function askDialog({ text, ok = 'OK', input = null, danger = false }) {
      const box = document.getElementById('modal-dialog');
      const inp = document.getElementById('inp-dialog');
      const yes = document.getElementById('btn-dialog-yes');
      const no = document.getElementById('btn-dialog-no');
      document.getElementById('lbl-dialog').textContent = text;
      yes.textContent = ok;
      yes.className = 'btn' + (danger ? ' btn-danger' : '');
      inp.hidden = input == null;
      inp.value = input == null ? '' : input;
      box.hidden = false;
      Foco.fechar(box); // uma pergunta por cima de outra: a caixa é a mesma
      Foco.abrir(box, { foco: input == null ? yes : inp, fechar: () => no.onclick() });
      if (input != null) inp.select();
      return new Promise(resolve => {
        const done = (v) => {
          box.hidden = true;
          yes.onclick = no.onclick = box.onclick = inp.onkeydown = null;
          Foco.fechar(box);
          resolve(v);
        };
        yes.onclick = () => done(input == null ? true : inp.value);
        no.onclick = () => done(input == null ? false : null);
        box.onclick = (e) => { if (e.target === box) no.onclick(); };
        inp.onkeydown = (e) => { if (e.key === 'Enter') yes.onclick(); }; // o Esc é do Foco
      });
    }

    // Aviso curto na mesa, sem som de erro nem tremida
    function showInfoToast(msg) {
      const toast = document.getElementById('toast-warning');
      toast.textContent = msg;
      toast.classList.add('show');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => toast.classList.remove('show'), 2500);
    }

    function showInvalidWarning(msg, elementToShake = null) {
      SoundEngine.invalidError();
      const toast = document.getElementById('toast-warning');
      toast.textContent = msg;
      toast.classList.add('show');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => toast.classList.remove('show'), 2500);

      const target = elementToShake || document.getElementById('discard-pile-visual');
      if (target) {
        target.classList.remove('shake-error');
        void target.offsetWidth;
        target.classList.add('shake-error');
        setTimeout(() => target.classList.remove('shake-error'), 400);
      }
    }

    // Carta simplificada: valor grande no canto (o que aparece com as cartas sobrepostas),
    // naipe grande no centro e um selo pequeno nas cartas especiais (2, 7, 10, Coringa)
    // dono (opcional): quem tem a carta. No Escalada o ícone segue as regras dessa pessoa:
    // o 10 do alvo do Coveiro não queima (sem 🔥) e o 9 com Nove Ardente queima (🔥)
    function powerIcon(card, dono = null) {
      const r = (G && G.rules) || {};
      const esc = !!(dono && G && G.escalada);
      if (card.isJoker) return r.pjoker === false ? '' : '🔄';
      if (card.val === 15 && r.p2 !== false) return '↺';
      if (card.val === 10 && r.p10 !== false) return esc && Ganchos.de(G).dezSemPoder(G, dono) ? '' : '🔥';
      if (esc && Ganchos.doJogador(dono).queimaComoDez(dono, card)) return '🔥';
      if (card.val === 7 && r.p7 !== false) return '↓';
      return '';
    }

    function createCardDOM(card, isFaceDown = false, dono = null) {
      const el = document.createElement('div');
      if (isFaceDown || !card || card.hidden) {
        el.className = 'playing-card card-back';
        return el;
      }
      const isFace = !card.isJoker && card.val >= 11 && card.val <= 13;
      el.className = 'playing-card' + (card.isRed ? ' red' : '') + (Mesa.suitCode(card.suit) ? ' suit-' + Mesa.suitCode(card.suit) : '') + (card.isJoker ? ' joker-card' : '') + (isFace ? ' face-card' : '');
      const icon = powerIcon(card, dono);
      const badge = icon ? `<div class="card-power">${icon}</div>` : '';
      if (card.isJoker) {
        el.innerHTML = `
          <div class="card-corner"><span class="rank">★</span></div>
          <div class="card-center">🃏</div>${badge}`;
        return el;
      }
      const center = isFace ? `<b>${card.label}</b>` : card.suit;
      el.innerHTML = `
        <div class="card-corner"><span class="rank">${card.label}</span><span class="suit">${card.suit}</span></div>
        <div class="card-center">${center}</div>${badge}`;
      return el;
    }

    // Número pseudo-aleatório estável por carta (o monte fica "bagunçado" sem tremer a cada render)
    function cardJitter(card, salt = 0) {
      const s = String(card && card.id || '') + salt;
      let h = 0;
      for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
      return ((h >>> 0) % 1000) / 1000; // 0..1
    }

    // "Reduzir movimento" ligado no sistema: as cartas não voam (aparecem direto no lugar)
    const REDUCED_MOTION = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
    function animateCardFlight(fromRect, toRect, card, isFaceDown = false, duration = 340) {
      if (!fromRect || !toRect || REDUCED_MOTION.matches) return;
      const fxLayer = document.getElementById('fx-layer');
      const flyingCard = createCardDOM(card, isFaceDown);
      flyingCard.classList.add('flying-card');
      flyingCard.style.position = 'fixed';
      flyingCard.style.left = `${fromRect.left}px`;
      flyingCard.style.top = `${fromRect.top}px`;
      flyingCard.style.margin = '0';
      flyingCard.style.zIndex = '999';
      fxLayer.appendChild(flyingCard);

      const dx = toRect.left - fromRect.left;
      const dy = toRect.top - fromRect.top;
      const spin = (Math.random() * 24 - 12).toFixed(1);

      // Remoção garantida mesmo se a animação não rodar (aba em segundo plano etc.)
      const killer = setTimeout(() => flyingCard.remove(), duration + 250);
      try {
        const anim = flyingCard.animate([
          { transform: 'translate(0px, 0px) scale(1) rotate(0deg)', opacity: 1 },
          { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 22}px) scale(1.1) rotate(${spin / 2}deg)`, opacity: 1, offset: 0.5 },
          { transform: `translate(${dx}px, ${dy}px) scale(1) rotate(${spin}deg)`, opacity: 0.95 }
        ], { duration, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
        anim.onfinish = () => { clearTimeout(killer); flyingCard.remove(); };
      } catch (e) {
        flyingCard.remove();
      }
    }

    function getSeatRect(playerId) {
      if (playerId === myPlayerId) {
        // Mão aberta: a própria mão; recolhida: o leque no canto
        const open = document.getElementById('player-zone')?.classList.contains('hand-open');
        const el = document.getElementById(open ? 'my-hand-cards' : 'hand-dock');
        return el ? el.getBoundingClientRect() : null;
      }
      const seat = document.querySelector(`.seat[data-seat-id="${CSS.escape(playerId || '')}"] .seat-avatar`);
      if (seat) return seat.getBoundingClientRect();
      const area = document.getElementById('opponents-area');
      return area ? area.getBoundingClientRect() : null;
    }

    /* Cartas avulsas queimadas por um poder do Escalada: saem do monte (Escudo, Herança) ou
       da mão de quem queima (Xeque, Marcado, Pá do Coveiro) e voam até a pilha "Fora", que
       pega fogo. Da mão de outra pessoa, voam viradas para baixo. */
    function queimarCartasVisual(playerId, cards, origem) {
      if (turboMode || (G && G.turbo)) return;
      const fora = document.getElementById('burned-pile-visual');
      const de = origem === 'monte' ? document.getElementById('discard-pile-visual') : null;
      const fromRect = de ? de.getBoundingClientRect() : getSeatRect(playerId);
      const toRect = fora ? fora.getBoundingClientRect() : null;
      const visivel = origem === 'monte' || playerId === myPlayerId;
      cards.slice(0, 6).forEach((c, i) => setTimeout(() => animateCardFlight(fromRect, toRect, c, !visivel, 380), 150 + i * 70));
      setTimeout(() => {
        if (origem !== 'monte') SoundEngine.playByTag('BURN10'); // no Escudo e na Herança o som é o de recolher
        Efeitos.queimarCartas(playerId === myPlayerId);
      }, 150 + Math.min(6, cards.length) * 70 + 300);
    }

    function triggerFlightVisual(fx) {
      if (!fx) return;
      if (turboMode || (G && G.turbo)) return; // acelerado: sem animações nem sons por jogada
      if (fx.sfxTag) SoundEngine.playByTag(fx.sfxTag);
      if (fx.kind === 'PLAY') Efeitos.vibrarJogada(fx.sfxTag, (fx.cards || []).length, fx.isMe);

      const discardEl = document.getElementById('discard-pile-visual');
      const deckEl = document.getElementById('draw-pile-visual');
      const burnedEl = document.getElementById('burned-pile-visual');
      const discardRect = discardEl ? discardEl.getBoundingClientRect() : null;
      const deckRect = deckEl ? deckEl.getBoundingClientRect() : null;
      const actorRect = fx.actorId ? getSeatRect(fx.actorId) : null;
      const handRect = getSeatRect(myPlayerId);

      if (fx.kind === 'PLAY') {
        const startRect = fx.fromRect || (fx.isMe ? handRect : actorRect);
        const n = (fx.cards || []).length;
        if (startRect && discardRect) {
          fx.cards.forEach((c, i) => {
            setTimeout(() => animateCardFlight(startRect, discardRect, c, false, 330), i * 55);
          });
        }
        // Sensação de jogo (js/mesa/efeitos.js): batida no monte e o efeito da carta especial
        const land = 300 + Math.max(0, n - 1) * 55;
        setTimeout(() => {
          Efeitos.pousar(n);
          if (fx.sfxTag === 'BURN10') { const c0 = (fx.cards || [])[0]; Efeitos.queimar(!!(c0 && !c0.isJoker && c0.val === 10)); }
          else if (fx.sfxTag === 'POWER2') Efeitos.dois();
          else if (fx.sfxTag === 'POWER7') Efeitos.sete((G && G.constraint7 && G.limite7) || 7);
          else if (fx.sfxTag === 'JOKER') Efeitos.coringa(G ? G.direction : 1);
          else if (fx.sfxTag === 'REVERSE') Efeitos.inverter();
        }, land);
        if (fx.burned && burnedEl) {
          setTimeout(() => {
            burnedEl.classList.remove('burn-flash');
            void burnedEl.offsetWidth;
            burnedEl.classList.add('burn-flash');
          }, 300);
        }
      } else if (fx.kind === 'PICKUP') {
        const targetRect = fx.isMe ? handRect : actorRect;
        if (discardRect && targetRect) {
          // cascata: até 8 cartas, uma atrás da outra
          for (let i = 0; i < Math.min(8, fx.count || 3); i++) {
            setTimeout(() => animateCardFlight(discardRect, targetRect, null, true, 380), i * 55);
          }
        }
        Efeitos.recolher(fx.count || 0, fx.isMe);
      } else if (fx.kind === 'DRAW') {
        const targetRect = fx.isMe ? handRect : (fx.actorId ? getSeatRect(fx.actorId) : null);
        if (deckRect && targetRect) {
          for (let i = 0; i < (fx.count || 1); i++) {
            setTimeout(() => {
              SoundEngine.slide();
              animateCardFlight(deckRect, targetRect, null, true, 320);
            }, i * 70);
          }
        }
      }
    }
