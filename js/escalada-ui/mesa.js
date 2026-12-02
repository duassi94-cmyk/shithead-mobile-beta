'use strict';
/* js/escalada-ui/mesa.js · PEÇAS DO ESCALADA NA MESA
   Estados nos assentos dos bots, seus efeitos e escudos junto da mão, vidas no painel de vez,
   regra do boss na faixa, Coroa Gelada no menu, e as escolhas ao pegar o monte ou virar uma
   carta fechada (Seguro, Escudo, Herança, Reflexo). Onde mexer: o que aparece do Escalada
   durante a partida. */
(() => {
  const { NOME_VALOR, limpo, el, anexar, icone, botao, maiuscula } = window.EscUI;
  const ICONE_ESTADO = { marcado: 'i-target', gelado: 'i-frost', desfalcado: 'i-cut', sobrecarregado: 'i-anchor' };
  let coroaArmada = false; // Coroa Gelada pedida para a próxima jogada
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
    const menu = document.getElementById('game-menu');
    if (menu && me && Mods.nivel(me, 'coroa_gelada') && !document.getElementById('btn-esc-coroa')) {
      menu.prepend(el('button', { id: 'btn-esc-coroa', class: 'menu-item', type: 'button', on: { click: armarCoroa } }, icone('i-crown'), el('span', {}, 'Coroa Gelada: o próximo perde a vez')));
    }
    const bc = document.getElementById('btn-esc-coroa');
    if (bc) bc.hidden = !me || !Mods.podeUsar(me, 'coroa_gelada');
  }
  const desarmarCoroa = () => { coroaArmada = false; }; // partida nova: começa sem Coroa pedida
  function armarCoroa() {
    coroaArmada = !coroaArmada;
    showInvalidWarning(coroaArmada ? 'Coroa Gelada pronta: vale na sua próxima jogada.' : 'Coroa Gelada guardada.');
    document.getElementById('game-menu').hidden = true;
  }
  function opcoesJogada() {
    if (!coroaArmada) return {};
    coroaArmada = false;
    return { coroa: true };
  }

  /* Pegar o monte com relíquias e melhorias que mudam o recolher: uma escolha rápida.
     Escudo e Herança queimam as cartas mais baixas (as mais difíceis de largar). */
  function aoPegarMonte(me) {
    const ops = [];
    const n = G.discard.length;
    const piores = (k, fora = []) => G.discard.filter(c => !fora.includes(c.id)).slice().sort((a, b) => a.val - b.val).slice(0, k).map(c => c.id);
    if (Mods.podeUsar(me, 'escudo_de_monte')) ops.push({ txt: 'Escudo de Monte: queimar o monte', acao: { queimarMonte: true } });
    if (Mods.podeUsar(me, 'reflexo')) ops.push({ txt: 'Reflexo: o anterior recolhe', acao: { reflexo: true } });
    if (Mods.podeUsar(me, 'seguro_de_monte') && n >= 2) ops.push({ txt: `Seguro: levar só ${Math.ceil(n / 2)} de cima`, acao: { seguro: true } });
    if ((me.escudos || 0) > 0 && n >= 2) {
      const q = Mods.cartasDoEscudo(G.discard);
      const vals = [...new Set(q.map(c => NOME_VALOR(c.val)))];
      ops.push({ txt: `Escudo: queimar ${vals.map(v => 'os ' + v).join(' e ')} (${q.length} ${q.length === 1 ? 'carta' : 'cartas'})`, acao: { escudo: true } });
    }
    if (Mods.nivel(me, 'heranca') && n >= 2) ops.push({ txt: `Herança: queimar as ${Math.min(3, n)} mais baixas`, acao: { herancaIds: piores(3) } });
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
    const heranca = () => (Mods.nivel(me, 'heranca') ? { herancaIds: G.discard.slice().sort((a, b) => a.val - b.val).slice(0, 3).map(c => c.id) } : {});
    const semRecolher = (card.espiada && RulesEngine.isCardPlayable(G, card, me)) || (G.ecoPendente === me.id && !card.espiada);
    const n = G.discard.length + 1;
    const ops = [];
    if (!semRecolher && (me.escudos || 0) > 0 && G.discard.length >= 1) {
      const q = Mods.cartasDoEscudo(G.discard);
      const vals = [...new Set(q.map(c => NOME_VALOR(c.val)))];
      ops.push({ txt: `Usar o Escudo: queimar ${vals.map(v => 'os ' + v).join(' e ')} (fica ${me.escudos - 1})`, acao: { escudo: true } });
    }
    if (!semRecolher && Mods.podeUsar(me, 'seguro_de_monte') && n >= 2) ops.push({ txt: `Usar o Seguro: levar só ${Math.ceil(n / 2)} de cima`, acao: { seguro: true } });
    if (!ops.length) return enviar(semRecolher ? {} : heranca());
    if (ops.length === 2) ops.push({ txt: 'Usar os dois', acao: { escudo: true, seguro: true } });
    // a Herança entra em todas (o Escudo fica com as dele; a Herança, com as outras mais baixas)
    const comHeranca = (acao) => {
      const h = heranca();
      if (h.herancaIds && acao.escudo) { const fora = new Set(Mods.cartasDoEscudo(G.discard).map(c => c.id)); h.herancaIds = G.discard.filter(c => !fora.has(c.id)).sort((a, b) => a.val - b.val).slice(0, 3).map(c => c.id); }
      return { ...acao, ...h };
    };
    abrirEscolha('Se a fechada não servir', [...ops, { txt: 'Não usar: recolher tudo', acao: {} }], (acao) => enviar(comHeranca(acao)));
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

  Object.assign(window.EscUI, { desarmarCoroa, estadosDoAssento, desenharMeusEstados, limparMeusEstados, aposDesenhar, armarCoroa, opcoesJogada, aoPegarMonte, virarFechada, abrirEscolha });
})();
