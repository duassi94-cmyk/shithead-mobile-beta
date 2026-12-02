'use strict';
/* js/jogo/50-toque.js · TOQUE E MOUSE
   Interação unificada: tocar, segurar, arrastar e soltar cartas; teclado nas cartas.
   Onde mexer: gestos e o que cada toque faz numa carta.
   Script clássico (não é módulo): divide o escopo global com os outros arquivos de js/jogo/,
   carregados em ordem pela js/ponte.js (veja a lista JOGO lá). Usa as globais que a ponte
   publica (Core, Mods, Mesa, AppConfig...). Comandos que rodam ao carregar só podem usar o
   que já foi definido neste arquivo ou nos anteriores. */
    /* ==========================================================================
       10. INTERAÇÃO DE PONTEIRO UNIFICADA (MOUSE + TOUCH)
       - Toque: seleciona | toque duplo: joga | arrastar até a mesa: joga
       - Segurar 2 s numa carta da mão (ou o botão "+ N iguais"): seleciona todas do mesmo valor
       - Na mão, deslizar na horizontal rola as cartas (touch-action: pan-x)
       ========================================================================== */
    const LONG_PRESS_MS = 2000;
    let lastTapInfo = { id: null, t: 0 };

    // Aviso só para leitores de tela (região #sr-announce, invisível na tela)
    function announce(text) {
      const el = document.getElementById('sr-announce');
      if (!el) return;
      el.textContent = '';
      setTimeout(() => { el.textContent = text; }, 30); // limpa antes: o mesmo texto é lido de novo
    }

    // Teclado nas cartas (foco com Tab): Espaço = tocar (seleciona / troca / vira às cegas);
    // Enter = jogar a seleção (ou só esta carta), como o toque duplo
    function onCardKey(domEl, e) {
      if (e.key !== ' ' && e.key !== 'Enter') return;
      const ci = domEl.__ci;
      if (!ci || ci.off) return;
      e.preventDefault();
      SoundEngine.init();
      const { card, sourceType, me, isMyTurn } = ci;
      if (e.key === 'Enter' && G.phase === 'PLAY' && sourceType !== 'closed') {
        const ids = sourceType === 'hand'
          ? (selectedHandIds.has(card.id) ? [Array.from(selectedHandIds), Array.from(selectedOpenIds)] : [[card.id], []])
          : (selectedOpenIds.has(card.id) ? [Array.from(selectedHandIds), Array.from(selectedOpenIds)] : [[], [card.id]]);
        attemptLocalPlay(ids[0], ids[1], domEl.getBoundingClientRect());
        return;
      }
      handleCardTap(card, sourceType, me, isMyTurn, domEl);
    }

    // Liga os eventos de toque uma vez por elemento (os componentes reaproveitam o elemento
    // entre desenhos). Os dados atuais (carta, origem, você, sua vez) ficam em domEl.__ci,
    // atualizados a cada desenho, e são lidos no início de cada toque.
    function bindCard(domEl, ci) {
      domEl.__ci = ci;
      if (!domEl.__ciBound) { domEl.__ciBound = true; attachCardInteraction(domEl); domEl.addEventListener('keydown', (e) => onCardKey(domEl, e)); }
    }

    function attachCardInteraction(domEl) {
      let card = null, sourceType = null, me = null, isMyTurn = false;
      let startX = 0;
      let startY = 0;
      let isDragging = false;
      let ghostEl = null;
      let longPressTimer = null;
      let holdVisualTimer = null;
      let longPressFired = false;
      let tiltV = 0, lastMoveX = 0;

      domEl.addEventListener('contextmenu', (e) => e.preventDefault());

      domEl.addEventListener('pointerdown', (e) => {
        if (e.button !== undefined && e.button !== 0) return;
        const ci = domEl.__ci;
        if (!ci || ci.off) return; // assistindo: as cartas não respondem
        ({ card, sourceType, me, isMyTurn } = ci);
        SoundEngine.init();
        startX = e.clientX;
        startY = e.clientY;
        lastMoveX = e.clientX;
        tiltV = 0;
        isDragging = false;
        longPressFired = false;
        try { domEl.setPointerCapture(e.pointerId); } catch (err) {}

        // Segurar para selecionar todas as cartas iguais da mão
        if (sourceType === 'hand' && G && G.phase === 'PLAY' && isMyTurn) {
          domEl.style.setProperty('--lp-ms', `${LONG_PRESS_MS - 250}ms`);
          holdVisualTimer = setTimeout(() => domEl.classList.add('long-pressing'), 250);
          longPressTimer = setTimeout(() => {
            longPressFired = true;
            domEl.classList.remove('long-pressing');
            selectAllSameValue(me, card);
          }, LONG_PRESS_MS);
        }

        const cancelLongPress = () => {
          clearTimeout(holdVisualTimer);
          clearTimeout(longPressTimer);
          holdVisualTimer = null;
          longPressTimer = null;
          domEl.classList.remove('long-pressing');
        };

        const cleanup = (ev) => {
          cancelLongPress();
          try { domEl.releasePointerCapture(ev.pointerId); } catch (err) {}
          domEl.removeEventListener('pointermove', onPointerMove);
          domEl.removeEventListener('pointerup', onPointerUp);
          domEl.removeEventListener('pointercancel', onPointerCancel);
          domEl.classList.remove('dragging-source');
          clearDropHighlights();
          if (ghostEl) { ghostEl.remove(); ghostEl = null; }
        };

        const onPointerMove = (moveEv) => {
          const dx = moveEv.clientX - startX;
          const dy = moveEv.clientY - startY;
          if (Math.hypot(dx, dy) > 8) cancelLongPress();

          // Na mão, gesto horizontal é rolagem (o navegador assume e dispara pointercancel)
          if (!isDragging && Math.hypot(dx, dy) > 8) {
            // (deitado a mão rola na vertical: aí o gesto vertical é a rolagem e o horizontal arrasta)
            const handScrolls = document.getElementById('my-hand-cards').classList.contains('hand-dense');
            if (sourceType === 'hand' && e.pointerType !== 'mouse' && handScrolls &&
              (LANDSCAPE_MQ.matches ? Math.abs(dy) > Math.abs(dx) : Math.abs(dx) > Math.abs(dy))) return;
            isDragging = true;
            SoundEngine.select();
            domEl.classList.add('dragging-source');
            ghostEl = createCardDOM(card, sourceType === 'closed', me);
            ghostEl.classList.add('drag-ghost');

            let dragCount = 1;
            if (G.phase === 'PLAY') {
              const inSel = (sourceType === 'hand' && selectedHandIds.has(card.id)) ||
                (sourceType === 'open' && selectedOpenIds.has(card.id));
              if (inSel) dragCount = selectedHandIds.size + selectedOpenIds.size;
            }
            if (dragCount > 1) {
              const badge = document.createElement('div');
              badge.className = 'drag-count-badge';
              badge.textContent = `x${dragCount}`;
              ghostEl.appendChild(badge);
            }
            document.getElementById('fx-layer').appendChild(ghostEl);
          }

          if (isDragging && ghostEl) {
            // a carta inclina para o lado em que o dedo anda (suavizado)
            tiltV = tiltV * 0.7 + (moveEv.clientX - lastMoveX) * 0.9;
            lastMoveX = moveEv.clientX;
            Efeitos.inclinar(ghostEl, tiltV);
            ghostEl.style.left = `${moveEv.clientX}px`;
            ghostEl.style.top = `${moveEv.clientY}px`;
            highlightDropTargets(moveEv.clientX, moveEv.clientY, sourceType);
          }
        };

        // Cancelado pelo navegador (ex.: rolagem da mão): só limpa, nunca conta como toque
        const onPointerCancel = (cancelEv) => cleanup(cancelEv);

        const onPointerUp = (upEv) => {
          const wasDragging = isDragging;
          const dropRect = ghostEl ? ghostEl.getBoundingClientRect() : domEl.getBoundingClientRect();
          cleanup(upEv);

          if (longPressFired) return;
          if (wasDragging) {
            handleCardDrop(upEv.clientX, upEv.clientY, card, sourceType, me, isMyTurn, dropRect, domEl);
            return;
          }
          // O 1º toque redesenha a mão (novo elemento), então o toque anterior fica guardado por carta
          const now = Date.now();
          const lastTapTime = lastTapInfo.id === card.id ? lastTapInfo.t : 0;
          lastTapInfo = { id: card.id, t: now };
          if (G.phase === 'PLAY' && now - lastTapTime < 380 && sourceType !== 'closed') {
            lastTapInfo = { id: null, t: 0 };
            const ids = sourceType === 'hand'
              ? (selectedHandIds.has(card.id) ? [Array.from(selectedHandIds), Array.from(selectedOpenIds)] : [[card.id], []])
              : (selectedOpenIds.has(card.id) ? [Array.from(selectedHandIds), Array.from(selectedOpenIds)] : [[], [card.id]]);
            attemptLocalPlay(ids[0], ids[1], domEl.getBoundingClientRect());
            return;
          }
          handleCardTap(card, sourceType, me, isMyTurn, domEl);
        };

        domEl.addEventListener('pointermove', onPointerMove);
        domEl.addEventListener('pointerup', onPointerUp);
        domEl.addEventListener('pointercancel', onPointerCancel);
      });
    }

    // "+ iguais": todas as cartas com o mesmo valor da carta de referência que podem ir
    // juntas nesta jogada — as da mão e, com o baralho vazio e a mão toda desse valor,
    // também as da mesa (mesma regra de toggleSelectOpenCard)
    function sameValueGroup(me, card) {
      const same = (c) => (c.isJoker || card.isJoker ? c.isJoker && card.isJoker : c.val === card.val);
      const hand = me.hand.filter(same);
      const fromHand = me.hand.some(c => c.id === card.id);
      let open = [];
      if (G.deck.length === 0 && (fromHand ? hand.length === me.hand.length : me.hand.length === 0)) open = me.open.filter(same);
      return { hand, open };
    }
    // Carta de referência = a primeira selecionada; null sem seleção
    function selectionAnchor(me) {
      return me.hand.find(c => selectedHandIds.has(c.id)) || me.open.find(c => selectedOpenIds.has(c.id)) || null;
    }
    function selectAllSameValue(me, card) {
      if (!G || G.phase !== 'PLAY' || guestBusyText()) return;
      const { hand, open } = sameValueGroup(me, card);
      selectedHandIds.clear();
      selectedOpenIds.clear();
      hand.forEach(c => selectedHandIds.add(c.id));
      open.forEach(c => selectedOpenIds.add(c.id));
      safeVibrate(30);
      SoundEngine.select();
      renderGame();
    }

    function highlightDropTargets(x, y, sourceType) {
      clearDropHighlights();
      if (!G) return;

      if (G.phase === 'SWAP') {
        if (sourceType === 'hand') {
          document.querySelectorAll('.open-over').forEach(el => {
            const r = el.getBoundingClientRect();
            if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) {
              el.classList.add('drop-target-glow');
            }
          });
        } else if (sourceType === 'open') {
          document.querySelectorAll('#my-hand-cards .playing-card').forEach(el => {
            const r = el.getBoundingClientRect();
            if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) {
              el.classList.add('drop-target-glow');
            }
          });
        }
      } else if (G.phase === 'PLAY') {
        const felt = document.getElementById('center-drop-zone');
        const discard = document.getElementById('discard-pile-visual');
        const r = felt.getBoundingClientRect();
        if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) {
          felt.classList.add('drop-ready');
          discard.classList.add('highlight-drop');
        }
      }
    }

    function clearDropHighlights() {
      document.querySelectorAll('.drop-target-glow').forEach(el => el.classList.remove('drop-target-glow'));
      document.getElementById('center-drop-zone')?.classList.remove('drop-ready');
      document.getElementById('discard-pile-visual')?.classList.remove('highlight-drop');
    }

    function handleCardDrop(x, y, card, sourceType, me, isMyTurn, dropRect, domEl) {
      if (!G) return;

      if (G.phase === 'SWAP' && !me.readySwap) {
        if (sourceType === 'hand') {
          for (const el of document.querySelectorAll('.open-over')) {
            const r = el.getBoundingClientRect();
            if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom && el.dataset.cardId) {
              sendOrExecuteAction({ type: 'SWAP_CARDS', handId: card.id, openId: el.dataset.cardId });
              swapHandId = null;
              return;
            }
          }
        } else if (sourceType === 'open') {
          for (const el of document.querySelectorAll('#my-hand-cards .playing-card')) {
            const r = el.getBoundingClientRect();
            if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom && el.dataset.cardId) {
              sendOrExecuteAction({ type: 'SWAP_CARDS', handId: el.dataset.cardId, openId: card.id });
              swapHandId = null;
              return;
            }
          }
        }
        return;
      }

      if (G.phase === 'PLAY') {
        const felt = document.getElementById('center-drop-zone').getBoundingClientRect();
        if (x >= felt.left && x <= felt.right && y >= felt.top && y <= felt.bottom) {
          if (!isMyTurn) {
            showInvalidWarning('Aguarde a sua vez de jogar!', domEl);
            return;
          }
          if (sourceType === 'closed') {
            if (me.hand.length > 0 || me.open.length > 0) {
              showInvalidWarning('Jogue todas as cartas da mão e as abertas antes de virar as fechadas!', domEl);
              return;
            }
            virarFechada(me, card, dropRect);
            return;
          }

          let hIds = [];
          let oIds = [];
          if (sourceType === 'hand') {
            if (selectedHandIds.has(card.id)) {
              hIds = Array.from(selectedHandIds);
              oIds = Array.from(selectedOpenIds);
            } else {
              hIds = [card.id];
            }
          } else if (sourceType === 'open') {
            if (selectedOpenIds.has(card.id)) {
              hIds = Array.from(selectedHandIds);
              oIds = Array.from(selectedOpenIds);
            } else {
              oIds = [card.id];
            }
          }

          const ok = attemptLocalPlay(hIds, oIds, dropRect);
          if (!ok) {
            domEl.classList.add('shake-error');
            setTimeout(() => domEl.classList.remove('shake-error'), 400);
          }
        }
      }
    }

    // Virar uma fechada. No modo Escalada, quem tem Escudo ou Seguro escolhe antes se vai usá-los
    // caso a carta não sirva (js/escalada-ui/mesa.js, virarFechada)
    function virarFechada(me, card, fromRect) {
      const enviar = (op) => sendOrExecuteAction({ type: 'PLAY_BLIND', cardId: card.id, fromRect, ...op });
      if (G.escalada && window.EscaladaTela) EscaladaTela.virarFechada(me, card, enviar);
      else enviar({});
    }

    function handleCardTap(card, sourceType, me, isMyTurn, domEl) {
      if (!G) return;

      if (G.phase === 'SWAP' && !me.readySwap) {
        if (sourceType === 'hand') {
          SoundEngine.select();
          swapHandId = swapHandId === card.id ? null : card.id;
          renderGame();
        } else if (sourceType === 'open') {
          if (swapHandId) {
            sendOrExecuteAction({ type: 'SWAP_CARDS', handId: swapHandId, openId: card.id });
            swapHandId = null;
          } else {
            showInvalidWarning('Toque primeiro em uma carta da mão (ou arraste-a) para trocar com a mesa!');
          }
        }
        return;
      }

      if (G.phase === 'PLAY') {
        const busy = guestBusyText();
        if (busy && isMyTurn) {
          showInvalidWarning(busy, domEl);
          return;
        }
        if (!isMyTurn) {
          showInvalidWarning('Aguarde a sua vez de jogar!', domEl);
          return;
        }
        if (sourceType === 'closed') {
          if (me.hand.length > 0 || me.open.length > 0) {
            showInvalidWarning('Você só pode virar as cartas fechadas quando acabar com a mão e as abertas!', domEl);
            return;
          }
          virarFechada(me, card, domEl.getBoundingClientRect());
          return;
        }
        if (sourceType === 'hand') {
          toggleSelectHandCard(me, card);
        } else if (sourceType === 'open') {
          toggleSelectOpenCard(me, card, domEl);
        }
      }
    }
