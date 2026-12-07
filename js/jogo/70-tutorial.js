'use strict';
/* js/jogo/70-tutorial.js · TUTORIAL GUIADO
   Dicas que aparecem na hora certa durante a partida do tutorial.
   Onde mexer: texto e momento de cada dica.
   Script clássico (não é módulo): divide o escopo global com os outros arquivos de js/jogo/,
   carregados em ordem pela js/ponte.js (veja a lista JOGO lá). Usa as globais que a ponte
   publica (Core, Mods, Mesa, AppConfig...). Comandos que rodam ao carregar só podem usar o
   que já foi definido neste arquivo ou nos anteriores. */
    /* ==========================================================================
       TUTORIAL GUIADO: dicas que aparecem na hora certa durante a partida
       ========================================================================== */
    let lastTipTurn = -1;
    function coachSay(key, text) {
      if (tutorialSeen.has(key) || coachOpen) return false;
      // Uma dica por turno (na preparação, todas em sequência)
      const turnMark = G.phase === 'SWAP' ? -2 : (G.turnCounter || 0);
      if (turnMark >= 0 && turnMark === lastTipTurn) return false;
      lastTipTurn = turnMark;
      tutorialSeen.add(key);
      coachOpen = true;
      clearTimeout(aiTimeout);
      document.getElementById('coach-text').innerHTML = text;
      const bubble = document.getElementById('coach-bubble');
      bubble.classList.add('show');
      // Destaque no próprio elemento de que a dica fala; o balão sai de cima dele
      document.querySelectorAll('.coach-target').forEach(el => el.classList.remove('coach-target'));
      const target = COACH_TARGET[key] && document.querySelector(COACH_TARGET[key]);
      bubble.classList.remove('coach-low');
      if (target && target.offsetWidth) {
        target.classList.add('coach-target');
        const area = document.getElementById('table-area').getBoundingClientRect();
        const r = target.getBoundingClientRect();
        if (r.bottom > area.top && r.top < area.top + area.height / 2) bubble.classList.add('coach-low');
      }
      return true;
    }
    // Onde está a coisa de que cada dica fala (fase 3: destaques no próprio elemento)
    const COACH_TARGET = {
      swap: '#layer-table-slot', 'start-order': '#opponents-area', dock: '#hand-dock',
      'first-turn': '#my-hand-cards', longpress: '#my-hand-cards', pickup: '#btn-pickup-pile',
      seven: '#lbl-rule-flag', burned: '#burned-pile-visual', 'deck-empty': '#draw-pile-visual',
      joker: '#opponents-area', escaped: '#btn-turbo-big', two: '#my-hand-cards', ten: '#my-hand-cards'
    };

    function closeCoach() {
      coachOpen = false;
      document.getElementById('coach-bubble').classList.remove('show');
      document.querySelectorAll('.coach-target').forEach(el => el.classList.remove('coach-target'));
      if (G) { renderGame(); scheduleBotIfNeeded(); }
    }

    function runTutorialCoach(me, isMyTurn) {
      if (coachOpen || !G) return;
      const top = G.discard[G.discard.length - 1];
      const hasVal = (v) => me.hand.some(c => c.val === v);
      const counts = {};
      me.hand.forEach(c => { counts[c.val] = (counts[c.val] || 0) + 1; });

      if (G.phase === 'SWAP') {
        coachSay('welcome', '<b>Bem-vindo ao Shithead!</b> O objetivo é <b>não ser o último</b> com cartas. Você tem 3 cartas fechadas, 3 abertas na mesa e 3 na mão.') ||
        coachSay('ranks', '<b>Ordem das cartas</b>, da menor para a maior:<br><b>3 · 4 · 5 · 6 · 7 · 8 · 9 · J · Q · K · A</b><br>Você joga uma carta <b>igual ou maior</b> que a do topo. Os <b>especiais</b> fogem dessa regra: o <b>2</b> e o <b>10</b> entram sobre qualquer carta, o <b>7</b> obriga o próximo a jogar ≤ 7 e o <b>Coringa</b> 🃏 gira as mãos.') ||
        coachSay('swap', 'Antes de começar, você pode <b>trocar</b> cartas da mão com as abertas. Dica: deixe cartas fortes (<b>2, 10, A</b>) na mesa para o final. Toque numa carta da mão e depois numa aberta. Quando terminar, toque em <b>Pronto</b>.');
        return;
      }
      if (G.phase === 'GAMEOVER') return;
      if (me.escaped) {
        coachSay('escaped', 'Você <b>escapou</b>! 🎉 O jogo continua até sobrar só um: esse é o <b>Shithead</b>. Use <b>Acelerar</b> (nos botões de baixo ou no menu ⋯) para ir até o fim.');
        return;
      }
      if (G.players.some(p => p.escaped && p.id !== me.id)) {
        if (coachSay('other-escaped', 'Um jogador zerou todas as cartas e está <b>salvo</b>. Quem sobrar por último perde e leva <b>-1</b> no placar 💀.')) return;
      }
      if (RulesEngine.hasJokerInDiscard(G)) {
        if (coachSay('joker', 'Saiu um <b>Coringa</b> 🃏! Todos passaram a mão para o próximo jogador no sentido do jogo. Enquanto houver Coringa no monte, você só pode recolhê-lo se <b>não tiver jogada válida</b>.')) return;
      }
      if (G.burnedCount > 0) {
        if (coachSay('burned', 'O monte foi <b>queimado</b> 🔥 e as cartas saíram do jogo (pilha "Fora", à direita).')) return;
      }
      // Início da partida: como foi decidida a ordem de jogada
      if (G.openingVal != null) {
        const first = G.players[0];
        const second = G.players[1];
        const iStart = first && first.id === me.id;
        if (coachSay('start-order',
          '<b>Quem começa?</b> Quem tem a <b>menor carta</b> na mão abre a partida, e quem tem a <b>segunda menor</b> joga logo depois — por isso a mesa foi reorganizada, com os dois lado a lado. Em caso de empate, vence quem tocar primeiro no duelo de velocidade.<br>' +
          (iStart
            ? `Você tem a menor carta, então <b>você começa</b>! O primeiro lance é <b>obrigatoriamente</b> com ela (<b>${esc(G.openingLabel || '')}</b>); se tiver mais de uma igual, pode jogar todas juntas.`
            : `Quem abre é <b>${esc(first ? first.name : '')}</b>, obrigatoriamente com a menor carta (<b>${esc(G.openingLabel || '')}</b>), e em seguida <b>${esc(second ? second.name : '')}</b>.`))) return;
      }
      // Depois do lance de abertura: como as cartas de cada jogador vão acabando
      if ((G.turnCounter || 0) >= 1 && coachSay('progression',
        '<b>Como as suas cartas vão acabando:</b><br>' +
        '1️⃣ <b>Mão + baralho:</b> enquanto houver baralho de compra, depois de jogar você compra até ficar com <b>3 na mão</b>.<br>' +
        '2️⃣ <b>Baralho acabou:</b> você para de comprar e a mão vai diminuindo.<br>' +
        '3️⃣ <b>Mão vazia:</b> jogue as <b>3 abertas</b> da mesa (dá para juntar a última da mão com abertas do mesmo valor).<br>' +
        '4️⃣ <b>Por último, as 3 fechadas</b>, no escuro: se a carta virada não servir, você recolhe o monte e volta a jogar pela mão.<br>' +
        'Zerou tudo? Você <b>escapou</b>! O último que sobrar com cartas é o <b>Shithead</b> 💩.')) return;
      // A mão recolhida (miniatura embaixo) e a mão ampliada
      if (!isMyTurn && !handOpen && me.hand.length > 0 && (G.turnCounter || 0) >= 2 && coachSay('dock',
        'Fora da sua vez a sua mão vira um <b>resumo</b>: cada valor aparece uma vez (×2 = repetida) e as suas cartas da mesa ficam em cima. ' +
        '<b>Toque no resumo</b> (ou em <b>Ver leque</b>) para abrir o leque. Na sua vez ele abre sozinho.')) return;
      if (!isMyTurn) return;

      if (coachSay('first-turn', 'É a <b>sua vez</b>! Jogue uma carta <b>igual ou maior</b> que a do topo (as que podem ser jogadas ficam com contorno). Toque para selecionar e depois em <b>Jogar</b>, ou toque duas vezes, ou arraste até a mesa.')) return;
      if (G.constraint7 && G.rules.p7) {
        if (coachSay('seven', 'Tem um <b>7</b> no topo: agora vale o contrário! Você precisa jogar uma carta <b>menor ou igual a 7</b> (ou um especial: 2, 10, Coringa).')) return;
      }
      if (hasVal(15) && coachSay('two', 'O <b>2</b> é a carta mais forte: pode ser jogado sobre qualquer carta e você <b>joga de novo</b> logo em seguida (se preferir, toque em <b>Passar a vez</b>).')) return;
      if (hasVal(10) && coachSay('ten', 'O <b>10</b> pode ser jogado a qualquer momento e <b>queima</b> o monte inteiro.')) return;
      if (Object.values(counts).some(n => n >= 2) && coachSay('longpress', 'Você tem cartas repetidas! Jogue todas juntas: <b>segure uma delas por 2 segundos</b> para selecionar todas do mesmo valor.')) return;
      if (G.discard.length > 0 && !RulesEngine.hasAnyPlayableMove(G, me)) {
        if (coachSay('pickup', 'Sem jogada válida? Então você precisa <b>recolher o monte</b> (botão vermelho). Faz parte do jogo! 😅')) return;
      }
      if (G.deck.length === 0 && coachSay('deck-empty', 'O <b>baralho de compra acabou</b>. Quando sua mão zerar, jogue as cartas <b>abertas</b> da mesa e por último as <b>fechadas</b>, no escuro: se a carta virada não servir, você recolhe o monte.')) return;
      if (top && !top.isJoker && top.val >= 11 && top.val <= 14 && !G.freePlayAfter2 && coachSay('high-top', `O topo está alto (${top.label}). Se não tiver carta maior, use um <b>2</b> ou <b>10</b>, ou recolha o monte.`)) return;
    }
