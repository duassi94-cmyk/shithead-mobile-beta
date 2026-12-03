'use strict';
/* js/escalada-ui/mesa.js · PEÇAS DO ESCALADA NA MESA
   Estados nos assentos dos bots, seus efeitos e escudos junto da mão, vidas no painel de vez,
   regra do boss na faixa, os pedidos do menu ⋯ e as escolhas ao pegar o monte ou virar uma
   carta fechada. Esta tela não conhece poder pelo nome: os botões vêm de cada poder
   (Mods.opcoesRecolher, opcoesFechada, pedidosNoMenu; o texto em js/nucleo/escalada/textos.js).
   Onde mexer: como o que aparece do Escalada durante a partida é desenhado. */
(() => {
  const { limpo, el, anexar, icone, botao, maiuscula } = window.EscUI;
  const ICONE_ESTADO = { marcado: 'i-target', gelado: 'i-frost', desfalcado: 'i-cut', sobrecarregado: 'i-anchor' };
  const armados = new Set(); // pedidos do menu ⋯ armados para a próxima jogada (ex.: Coroa Gelada)
  /* ---- Peças na mesa ---------------------------------------------------------------------- */
  function estadosDoAssento(p) {
    if (!p.estados) return null;
    const out = Object.keys(p.estados).map(id => {
      const st = p.estados[id];
      const d = Mods.porId(id);
      const n = st.vezes && st.vezes < 99 ? st.vezes : (st.queimas || 0);
      return { id, icone: ICONE_ESTADO[id], n: n || null, titulo: d ? `${d.nome}: ${limpo(d.efeito)}` : id };
    });
    if (p.escudos) out.push({ id: 'escudo', icone: 'i-relic', n: p.escudos, titulo: `${p.escudos} ${p.escudos === 1 ? 'escudo' : 'escudos'}` });
    return out;
  }

  /* Seus efeitos junto da mão (pedido do Eduardo, 2026-12-01): nos cabeçalhos do leque e
     do resumo, cada estado com ícone, nome e o que muda para você agora. Tocar explica.
     Com 2 ou mais, só ícone e nome (o detalhe fica no toque e na aba Poderes). */
  const DETALHE_ESTADO = {
    marcado: () => 'evite recolher',
    gelado: () => '1 carta, sem 2 e 10',
    desfalcado: (me) => `mão de ${Mods.tamanhoMao(me)}` + vezesTxt(me, 'desfalcado'),
    sobrecarregado: (me) => `mão de ${Mods.tamanhoMao(me)}`
  };
  // duração em vezes (Desfalcado da Rasteira I); "até o baralho acabar" não mostra número
  const vezesTxt = (me, id) => { const v = me.estados && me.estados[id] && me.estados[id].vezes; return v && v < 99 ? ` · ${v} ${v === 1 ? 'vez' : 'vezes'}` : ''; };
  let estadosVistos = '';
  function desenharMeusEstados(me) {
    // estados que você está sofrendo + os escudos que tem (pedido do Eduardo); escudos por último
    const todos = me ? (estadosDoAssento(me) || []) : [];
    const lista = [...todos.filter(e => e.id !== 'escudo'), ...todos.filter(e => e.id === 'escudo')];
    const ids = lista.map(e => e.id).join(',');
    const novos = lista.filter(e => !estadosVistos.split(',').includes(e.id)).map(e => e.id);
    estadosVistos = ids;
    const varios = lista.length > 1;
    const pilula = (e) => {
      if (e.id === 'escudo') { // escudo: ícone + quantidade; o nome só quando está sozinho
        const n = e.n || 0;
        const txt = `${n} ${n === 1 ? 'escudo' : 'escudos'}`;
        return el('button', { type: 'button', class: 'meu-estado estado-escudo' + (novos.includes(e.id) ? ' novo' : ''),
          'aria-label': `Você tem ${txt}. ${limpo(Mods.explicacao('escudo'))}`,
          on: { click: (ev) => { ev.stopPropagation(); showInfoToast(`${maiuscula(txt)}: ${limpo(Mods.explicacao('escudo'))}`); } } },
          el('span', { class: 'meu-estado-pill' }, icone(e.icone), el('b', {}, varios ? String(n) : maiuscula(txt))));
      }
      const d = Mods.porId(e.id);
      const nome = d ? d.nome : e.id;
      const det = !varios && DETALHE_ESTADO[e.id] ? DETALHE_ESTADO[e.id](me) : null;
      const explica = Mods.explicacao(e.id);
      return el('button', { type: 'button', class: 'meu-estado estado-' + e.id + (novos.includes(e.id) ? ' novo' : ''),
        'aria-label': `Você está ${nome}. ${limpo(explica)}`,
        on: { click: (ev) => { ev.stopPropagation(); showInfoToast(`${nome}: ${limpo(explica)}`); } } },
        el('span', { class: 'meu-estado-pill' }, icone(e.icone), el('b', {}, nome), det ? el('small', {}, det) : null));
    };
    // Linha própria no topo do leque e do resumo (na mesma linha das cartas da mesa não cabia)
    const zona = document.getElementById('player-zone');
    if (zona) zona.classList.toggle('com-estados', lista.length > 0);
    [['.hand-layer', 'meus-estados-leque'], ['.hand-dock', 'meus-estados-resumo']].forEach(([sel, id]) => {
      const camada = document.querySelector('#player-zone ' + sel);
      if (!camada) return;
      let box = document.getElementById(id);
      if (!lista.length) { if (box) box.remove(); return; }
      if (!box) {
        box = el('div', { id, class: 'meus-estados', role: 'group', 'aria-label': 'Seus efeitos' });
        camada.prepend(box);
      }
      box.classList.toggle('varios', varios);
      box.replaceChildren(...lista.map(pilula));
    });
  }
  // Mesa comum: tira a faixa de efeitos que ficou da Escalada
  function limparMeusEstados() {
    ['meus-estados-leque', 'meus-estados-resumo'].forEach(id => { const b = document.getElementById(id); if (b) b.remove(); });
    const zona = document.getElementById('player-zone'); if (zona) zona.classList.remove('com-estados');
    estadosVistos = '';
  }

  // Depois de cada desenho da mesa: vidas no painel de vez, regra do boss na faixa, seus estados
  // run: a run atual (quem chama é telas.js, a dona dela)
  function aposDesenhar(G, me, run) {
    desenharMeusEstados(me);
    // Vidas, partida e os seus estados, escudos e tamanho da mão no lugar do cronômetro
    // (o painel de vez fica sempre à vista; o cabeçalho da sua área some na mesa nova)
    const chip = document.getElementById('lbl-clock');
    if (chip && chip.hidden && run) {
      chip.hidden = false;
      chip.classList.add('esc-chip');
      // seus estados e escudos ficam junto da mão (desenharMeusEstados); aqui, vidas e mão
      const pills = [];
      const T = me ? Mods.tamanhoMao(me) : 3;
      chip.replaceChildren(icone('i-life'), ` ${run.vidas} · P${run.partida}`, ...pills,
        T !== 3 ? el('span', { class: 'esc-t', title: `Você completa a mão até ${T} cartas` }, `Mão ${T}`) : '');
      const nomes = pills.map(p => p.title).join('; ');
      chip.setAttribute('aria-label', `${run.vidas} vidas, partida ${run.partida}` + (nomes ? `; ${nomes}` : '') + (T !== 3 ? `; mão de ${T}` : ''));
    }
    // Aba Poderes e item "Seus poderes" no menu ⋯ (só na Escalada; o jogo (js/jogo/60-desenho.js) esconde nas outras mesas)
    const tab = document.querySelector('[data-overlay-tab="powers"]');
    if (tab) tab.hidden = false;
    const bp = document.getElementById('btn-powers-game');
    if (bp) bp.hidden = false;
    const flag = document.getElementById('lbl-rule-flag');
    if (flag && G.boss && flag.hidden && (G.phase === 'PLAY' || G.phase === 'SWAP')) {
      const b = Mods.porId(G.boss.id);
      flag.hidden = false;
      flag.replaceChildren(icone('i-crown'), ` ${b.nome}: ${limpo(b.regra)}`);
    }
    // Pedidos do menu ⋯: um botão por pedido que você tem; escondido quando não dá mais para usar
    const menu = document.getElementById('game-menu');
    const pedidos = me ? Mods.pedidosNoMenu(me) : [];
    pedidos.forEach(p => {
      const id = 'btn-esc-pedido-' + p.id;
      if (menu && !document.getElementById(id)) {
        menu.prepend(el('button', { id, class: 'menu-item', type: 'button', on: { click: () => armar(p.id) } }, icone(p.icone), el('span', {}, p.txt)));
      }
      const b = document.getElementById(id);
      if (b) b.hidden = !p.pode;
    });
    document.querySelectorAll('[id^="btn-esc-pedido-"]').forEach(b => { if (!pedidos.some(p => b.id === 'btn-esc-pedido-' + p.id)) b.hidden = true; });
  }
  const desarmarPedidos = () => { armados.clear(); }; // partida nova: começa sem pedido armado
  function armar(id) {
    const me = G && G.players.find(p => p.id === myPlayerId);
    const p = me && Mods.pedidosNoMenu(me).find(x => x.id === id);
    if (!p) return;
    if (armados.has(id)) armados.delete(id); else armados.add(id);
    showInvalidWarning(armados.has(id) ? p.aoArmar : p.aoGuardar);
    document.getElementById('game-menu').hidden = true;
  }
  // Os pedidos armados vão junto da próxima jogada (e se desarmam)
  function opcoesJogada() {
    const me = G && G.players.find(p => p.id === myPlayerId);
    const extra = {};
    if (me && armados.size) Mods.pedidosNoMenu(me).forEach(p => { if (armados.has(p.id)) Object.assign(extra, p.pedido); });
    armados.clear();
    return extra;
  }

  /* Pegar o monte com poderes que mudam o recolher: uma escolha rápida (os botões vêm dos
     poderes e do mecanismo do recolher, em js/nucleo/escalada/). */
  function aoPegarMonte(me) {
    const ops = Mods.opcoesRecolher(G, me);
    if (!ops.length) return false;
    abrirEscolha('Pegar o monte', [...ops, { txt: 'Recolher tudo', acao: {} }], (acao) => sendOrExecuteAction({ type: 'PICKUP_PILE', ...acao }));
    return true;
  }
  /* Virar uma carta fechada: se ela não servir, você recolhe na hora. Antes era tudo
     automático (Seguro, Escudo e Herança), e o Escudo era gasto sem você querer (teste jogado,
     2026-12-02). Agora: a Herança (sem custo) vale sempre; o Escudo e o Seguro (que gastam)
     você escolhe ANTES de virar, numa escolha rápida, só quando há um deles para usar.
     Não pergunta quando não há o que recolher: fechada já conhecida que serve, ou na vez
     extra do Eco (a desconhecida que não serve vai para a mão). enviar(opções) faz a jogada. */
  function virarFechada(me, card, enviar) {
    if (!G || !G.escalada || !me) return enviar({});
    const semRecolher = (card.espiada && RulesEngine.isCardPlayable(G, card, me)) || (G.ecoPendente === me.id && !card.espiada);
    const ops = semRecolher ? [] : Mods.opcoesFechada(G, me);
    if (!ops.length) return enviar(semRecolher ? {} : Mods.completarFechada(G, me));
    abrirEscolha('Se a fechada não servir', [...ops, { txt: 'Não usar: recolher tudo', acao: {} }], (acao) => enviar(Mods.completarFechada(G, me, acao)));
  }
  function abrirEscolha(titulo, ops, fn) {
    let box = document.getElementById('esc-escolha');
    if (box) box.remove();
    box = el('div', { id: 'esc-escolha', class: 'esc-escolha', role: 'dialog', 'aria-label': titulo },
      el('b', {}, titulo),
      ...ops.map(o => botao(o.txt, () => { box.remove(); fn(o.acao); }, 'btn btn-secondary w-full')),
      botao('Cancelar', () => box.remove(), 'btn btn-link w-full'));
    anexar(document.getElementById('screen-game'), box);
    box.querySelector('button').focus();
  }

  Object.assign(window.EscUI, { desarmarPedidos, estadosDoAssento, desenharMeusEstados, limparMeusEstados, aposDesenhar, opcoesJogada, aoPegarMonte, virarFechada, abrirEscolha });
})();
