'use strict';
/* js/escalada-ui/mesa.js · PEÇAS DO ESCALADA NA MESA
   Estados nos assentos dos bots (com Vulnerável e as cartas que um poder mostra), seus efeitos e
   escudos junto da mão, vidas no painel de vez, regra do boss na faixa, os truques, pedidos e ações
   dos poderes como botões na faixa dos seus efeitos e as escolhas ao pegar o monte ou virar uma carta fechada. Esta tela não
   conhece poder pelo nome: os botões e os passos de escolha vêm de cada poder (Mods.opcoesRecolher,
   opcoesFechada, pedidosNoMenu, botoesNaVez; o texto em js/nucleo/escalada/textos.js).
   Onde mexer: como o que aparece do Escalada durante a partida é desenhado. */
(() => {
  const { limpo, el, anexar, icone, botao, maiuscula } = window.EscUI;
  const T = Mods.TELA.mesa; // as frases desta tela (js/nucleo/escalada/textos-tela.js)
  const ICONE_ESTADO = { marcado: 'i-target', gelado: 'i-frost', desfalcado: 'i-cut', sobrecarregado: 'i-anchor' };
  const armados = new Set(); // pedidos armados para a próxima jogada (ex.: Coroa Gelada)
  /* ---- Peças na mesa ---------------------------------------------------------------------- */
  // As cartas da mão de p que você enxerga por um poder (Mods.cartasMostradas): as primeiras da mão
  function cartasQueVejo(p) {
    const me = G && G.players.find(x => x.id === myPlayerId);
    if (!G || !me || me === p || !p.hand.length) return [];
    const n = Mods.cartasMostradas(G, me, p);
    return n > 0 ? p.hand.slice(0, Math.min(n, p.hand.length)) : [];
  }
  function estadosDoAssento(p) {
    if (!p.estados) return null;
    const out = Object.keys(p.estados).map(id => {
      const st = p.estados[id];
      const d = Mods.porId(id);
      const n = st.vezes && st.vezes < 99 ? st.vezes : (st.queimas || 0);
      return { id, icone: ICONE_ESTADO[id], n: n || null, nome: d ? d.nome : id, titulo: d ? `${d.nome}: ${limpo(d.efeito)}` : id };
    });
    // Intenção da elite ou do boss: a contagem regressiva da habilidade, sempre a 1ª pastilha
    const it = G && G.intencoes && G.intencoes[p.id];
    if (it && !p.escaped) {
      const d = Mods.porId(it.id);
      out.unshift({ id: 'intencao', icone: 'i-clock', n: it.faltam, nome: d.contagem.nome, titulo: T.intencao(d.contagem.nome, it.faltam, d.contagem.texto) });
    }
    // Vulnerável (2 estados ou mais), nos modos que o têm (a mesa marca G.vulneravel)
    if (G && G.vulneravel && Mods.vulneravel(p)) out.unshift({ id: 'vulneravel', icone: 'i-crack', n: null, nome: T.vulneravel, titulo: T.vulneravelTitulo(limpo(Mods.explicacao('vulneravel'))) });
    if (p.escudos) out.push({ id: 'escudo', icone: 'i-relic', n: p.escudos, nome: T.nomeEscudos, titulo: `${T.escudos(p.escudos)}. ${limpo(Mods.explicacao('escudo'))}` });
    const vejo = cartasQueVejo(p);
    if (vejo.length) {
      const nomes = vejo.map(c => Mods.nomeCarta(c));
      // na pastilha cabem 2 (o resto e a lista inteira: no título e na aba Poderes, "Nesta mesa")
      out.push({ id: 'mostra', icone: 'i-eye', n: nomes.slice(0, 2).join('') + (nomes.length > 2 ? '…' : ''), nome: T.mostra, titulo: T.naMao(nomes.join(', ')) });
    }
    return out;
  }

  /* Seus efeitos junto da mão (pedido do Eduardo, 2026-12-01): nos cabeçalhos do leque e
     do resumo, cada estado com ícone, nome e o que muda para você agora. Tocar explica.
     Com 2 ou mais, só ícone e nome (o detalhe fica no toque e na aba Poderes). */
  const DETALHE_ESTADO = {
    marcado: () => T.detalhe.marcado,
    gelado: () => T.detalhe.gelado,
    desfalcado: (me) => T.detalhe.mao(Mods.tamanhoMao(me)) + vezesTxt(me, 'desfalcado'),
    sobrecarregado: (me) => T.detalhe.mao(Mods.tamanhoMao(me))
  };
  // duração em vezes (Desfalcado da Rasteira I); "até o baralho acabar" não mostra número
  const vezesTxt = (me, id) => { const v = me.estados && me.estados[id] && me.estados[id].vezes; return v && v < 99 ? ` · ${v} ${v === 1 ? 'vez' : 'vezes'}` : ''; };
  let estadosVistos = '';
  /* Truques (pedido do Eduardo, 2026-12-08): saem do menu ⋯ e viram botões no começo da faixa dos
     seus efeitos, sempre em 1º (a faixa rola de lado, e o começo está sempre à vista).
     Padrão de todo botão de poder (pedido do Eduardo, 2026-12-10): fora da sua vez, ou quando
     ainda não vale, o botão fica esmaecido e sem toque; quando vale, aparência normal e toque. */
  function botaoTruque(G, me, id, vale, varios) {
    const d = Mods.porId(id);
    const nome = d ? d.nome : id;
    const explica = limpo(Mods.explicacao(id) || (d && d.efeito) || '');
    return el('button', { type: 'button', class: 'meu-estado estado-truque' + (vale ? '' : ' apagado'), 'data-truque': id, disabled: !vale,
      'aria-label': T.truque(nome, explica) + (vale ? '' : T.agoraNao),
      on: { click: (ev) => { ev.stopPropagation(); if (vale) usarBotao(id); } } },
      el('span', { class: 'meu-estado-pill' }, icone('i-flask'), el('b', {}, nome)));
  }
  /* As ações e os pedidos dos poderes (pedido do Eduardo, 2026-12-10: "tire do menu"): saem do
     menu ⋯ e viram botões na mesma faixa, logo depois dos truques. Aparecem sempre que você tem o
     poder (Mods.poderesComBotao; o pedido, por pedidosNoMenu): normais quando valem agora
     (botoesNaVez, ou o pedido com uso), esmaecidos e sem toque quando não. O pedido (Coroa
     Gelada) acende quando está armado para a próxima jogada. */
  function rotuloPoder(id, txt) {
    const d = Mods.porId(id);
    if (!txt) return d ? d.nome : id;
    return d && !txt.includes(d.nome) ? `${d.nome}: ${txt}` : txt;
  }
  // aoTocar null: o poder não vale agora (esmaecido e sem toque)
  function botaoPoder(id, txt, iconeId, aoTocar, armado) {
    const d = Mods.porId(id);
    const explica = limpo(Mods.explicacao(id) || (d && d.efeito) || '');
    const rotulo = rotuloPoder(id, txt); // a frase inteira: no aviso e na leitura de tela; na faixa, só o nome (cabe)
    const vale = !!aoTocar;
    return el('button', { type: 'button', class: 'meu-estado estado-truque estado-poder' + (armado ? ' armado' : '') + (vale ? '' : ' apagado'), 'data-poder': id, disabled: !vale,
      'aria-label': (explica ? `${rotulo}. ${explica}` : rotulo) + (vale ? '' : T.agoraNao), ...(armado != null && vale ? { 'aria-pressed': String(!!armado) } : {}),
      on: { click: (ev) => { ev.stopPropagation(); if (vale) aoTocar(); } } },
      el('span', { class: 'meu-estado-pill' }, icone(iconeId || 'i-hand'), el('b', {}, d ? d.nome : rotulo)));
  }
  function botoesDePoder(G, me) {
    if (!me || !G || G.players.find(p => p.id === myPlayerId) !== me) return [];
    const vez = (G.phase === 'SWAP' && !me.readySwap) || (G.phase === 'PLAY' && G.players[G.turnIdx] === me);
    const valem = new Map((vez ? Mods.botoesNaVez(G, me) : []).filter(b => b.aviso !== 'truques').map(b => [b.id, b]));
    const acoes = Mods.poderesComBotao(me).map(id => {
      const b = valem.get(id);
      return b ? botaoPoder(id, b.txt, b.icone, () => usarBotao(id)) : botaoPoder(id, '', null, null);
    });
    const pedidos = Mods.pedidosNoMenu(me)
      .map(p => botaoPoder(p.id, p.txt, p.icone, p.pode ? () => armar(p.id) : null, armados.has(p.id)));
    return [...acoes, ...pedidos];
  }
  function desenharMeusEstados(me) {
    // estados que você está sofrendo + os escudos que tem (pedido do Eduardo); escudos por último
    const todos = me ? (estadosDoAssento(me) || []) : [];
    const lista = [...todos.filter(e => e.id !== 'escudo'), ...todos.filter(e => e.id === 'escudo')];
    const truques = me && Array.isArray(me.truques) ? me.truques : [];
    const valem = new Set(me && G ? Mods.botoesNaVez(G, me).filter(b => b.aviso === 'truques').map(b => b.id) : []);
    const ids = lista.map(e => e.id).join(',');
    const novos = lista.filter(e => !estadosVistos.split(',').includes(e.id)).map(e => e.id);
    estadosVistos = ids;
    const varios = lista.length > 1;
    const pilula = (e) => {
      if (e.id === 'escudo') { // escudo: ícone + quantidade; o nome só quando está sozinho
        const n = e.n || 0;
        const txt = `${n} ${n === 1 ? 'escudo' : 'escudos'}`;
        return el('button', { type: 'button', class: 'meu-estado estado-escudo' + (novos.includes(e.id) ? ' novo' : ''),
          'aria-label': T.voceTem(txt, limpo(Mods.explicacao('escudo'))),
          on: { click: (ev) => { ev.stopPropagation(); showInfoToast(`${maiuscula(txt)}: ${limpo(Mods.explicacao('escudo'))}`); } } },
          el('span', { class: 'meu-estado-pill' }, icone(e.icone), el('b', {}, varios ? String(n) : maiuscula(txt))));
      }
      const d = Mods.porId(e.id);
      const nome = e.nome || (d ? d.nome : e.id);
      const det = !varios && DETALHE_ESTADO[e.id] ? DETALHE_ESTADO[e.id](me) : null;
      const explica = Mods.explicacao(e.id);
      return el('button', { type: 'button', class: 'meu-estado estado-' + e.id + (novos.includes(e.id) ? ' novo' : ''),
        'aria-label': T.voceEsta(nome, limpo(explica)),
        on: { click: (ev) => { ev.stopPropagation(); showInfoToast(`${nome}: ${limpo(explica)}`); } } },
        el('span', { class: 'meu-estado-pill' }, icone(e.icone), el('b', {}, nome), det ? el('small', {}, det) : null));
    };
    /* Onde fica a faixa:
       - leque: na mesma linha das cartas da mesa, entre elas e o botão Resumo, em até 2 linhas
         (relato de 2026-12-09: numa linha própria em cima, ela empurrava a mesa e o leque
         encolhia; agora as cartas ficam do tamanho de quando não há efeito);
       - só com as cartas da mesa e no resumo: uma linha própria no topo. */
    const zona = document.getElementById('player-zone');
    const poderes = botoesDePoder(G, me).length;
    const tem = lista.length + truques.length + poderes > 0;
    if (zona) zona.classList.toggle('com-estados', tem);
    const soMesa = !!zona && zona.classList.contains('table-only');
    [['.hand-layer', 'meus-estados-leque'], ['.hand-dock', 'meus-estados-resumo']].forEach(([sel, id]) => {
      const camada = document.querySelector('#player-zone ' + sel);
      if (!camada) return;
      let box = document.getElementById(id);
      if (!tem) { if (box) box.remove(); return; }
      if (!box) box = el('div', { id, class: 'meus-estados', role: 'group', 'aria-label': T.seusEfeitos });
      const cab = id === 'meus-estados-leque' && !soMesa ? camada.querySelector('.hand-layer-head') : null;
      const slot = cab && cab.querySelector('.layer-table-slot');
      if (slot) { if (box.previousElementSibling !== slot) slot.after(box); }
      else if (camada.firstElementChild !== box) camada.prepend(box);
      box.classList.toggle('na-linha', !!slot);
      box.classList.toggle('varios', varios);
      // os que valem agora primeiro (a faixa estreita rola de lado: o que dá para tocar fica à vista)
      const botoes = [...truques.map(id => botaoTruque(G, me, id, valem.has(id), varios)), ...botoesDePoder(G, me)];
      box.replaceChildren(...botoes.filter(b => !b.disabled), ...botoes.filter(b => b.disabled), ...lista.map(pilula));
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
      const Tm = me ? Mods.tamanhoMao(me) : 3;
      chip.replaceChildren(icone('i-life'), ` ${run.vidas} · P${run.partida}`, ...pills,
        Tm !== 3 ? el('span', { class: 'esc-t', title: T.maoAte(Tm) }, T.mao(Tm)) : '');
      const nomes = pills.map(p => p.title).join('; ');
      chip.setAttribute('aria-label', T.chip(run.vidas, run.partida, nomes, Tm));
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
    desenharBotoesDaVez(G, me);
  }

  /* ---- Ações próprias dos poderes (Mods.botoesNaVez) ---------------------------------------
     Na sua vez (e na preparação): um botão por ação na faixa dos seus efeitos (botoesDePoder);
     com naMao, também no lugar da mão vazia. Na 1ª vez que um aparece na partida, um aviso diz
     onde está. Tocar percorre os passos de escolha do poder (a escolha rápida, abrirEscolha) e
     envia a ação. */
  const avisados = new Set();
  function desenharBotoesDaVez(G, me) {
    document.querySelectorAll('.esc-na-mao').forEach(b => b.remove());
    if (!me || G.players.find(p => p.id === myPlayerId) !== me) return;
    const vez = (G.phase === 'SWAP' && !me.readySwap) || (G.phase === 'PLAY' && G.players[G.turnIdx] === me);
    const lista = vez ? Mods.botoesNaVez(G, me) : [];
    const mao = document.querySelector('#player-zone .hand-layer');
    lista.forEach(b => {
      if (b.aviso === 'truques') return; // truques: botões na faixa dos seus efeitos (desenharMeusEstados)
      if (b.naMao && mao && !me.hand.length) mao.prepend(botao(b.txt, () => usarBotao(b.id), 'btn btn-secondary esc-na-mao', 'i-plus')); // como a faixa de efeitos: fora do que a mesa redesenha
      // um aviso por botão (ou por grupo: os truques avisam uma vez só)
      const chave = b.aviso || b.id;
      if (!avisados.has(chave) && !b.naMao) { avisados.add(chave); showInfoToast(T.avisoBotao(rotuloPoder(b.id, b.txt))); }
    });
  }
  function usarBotao(id) {
    const me = G && G.players.find(p => p.id === myPlayerId);
    const b = me && Mods.botoesNaVez(G, me).find(x => x.id === id);
    if (!b) return;
    const acao = { ...b.acao };
    const passos = b.passos || [];
    const passo = (k) => {
      if (k >= passos.length) { sendOrExecuteAction(acao); return; }
      abrirEscolha(passos[k].titulo, passos[k].opcoes.map(o => ({ txt: o.txt, acao: o.campos })), (campos) => { Object.assign(acao, campos); passo(k + 1); });
    };
    passo(0);
  }
  const desarmarPedidos = () => { armados.clear(); avisados.clear(); }; // partida nova: sem pedido armado e com os avisos de novo
  function armar(id) {
    const me = G && G.players.find(p => p.id === myPlayerId);
    const p = me && Mods.pedidosNoMenu(me).find(x => x.id === id);
    if (!p) return;
    if (armados.has(id)) armados.delete(id); else armados.add(id);
    showInvalidWarning(armados.has(id) ? p.aoArmar : p.aoGuardar);
    desenharMeusEstados(me); // o botão acende ou apaga
  }
  // Os pedidos armados vão junto da próxima jogada (e se desarmam)
  function opcoesJogada() {
    const me = G && G.players.find(p => p.id === myPlayerId);
    const extra = {};
    if (me && armados.size) Mods.pedidosNoMenu(me).forEach(p => { if (armados.has(p.id)) Object.assign(extra, p.pedido); });
    if (armados.size) { armados.clear(); if (me) desenharMeusEstados(me); }
    return extra;
  }

  /* Pegar o monte com poderes que mudam o recolher: uma escolha rápida (os botões vêm dos
     poderes e do mecanismo do recolher, em js/nucleo/escalada/). */
  function aoPegarMonte(me) {
    const ops = Mods.opcoesRecolher(G, me);
    const perguntas = Mods.perguntasNoRecolher(G, me); // Troco: usar ou guardar
    if (!ops.length && !perguntas.length) return false;
    // Escudo de Monte, Reflexo e o comprar do Atalho agem no lugar de recolher (acao.noLugar): aí o Troco não entra e não se pergunta
    const recolher = (acao) => perguntarUsos(acao.queimarMonte || acao.reflexo || acao.noLugar ? [] : perguntas,
      (guardar) => sendOrExecuteAction({ type: 'PICKUP_PILE', ...acao, ...(guardar.length ? { guardar } : {}) }));
    if (!ops.length) recolher({});
    else abrirEscolha(T.pegarMonte, [...ops, { txt: T.recolherTudo, acao: {} }], recolher);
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
    const ops = semRecolher ? [] : Mods.opcoesFechada(G, me, card);
    if (!ops.length) return enviar(semRecolher ? {} : Mods.completarFechada(G, me));
    abrirEscolha(T.seFechadaNaoServir, [...ops, Mods.naoUsarNaFechada(G, me, card)], (acao) => enviar(Mods.completarFechada(G, me, acao)));
  }
  /* Antes de jogar: um poder de uso limitado que esta jogada dispararia (Nove Ardente, Mão Enxuta)
     pergunta "usar ou guardar" (regra "sempre há escolha", 2026-12-06). As perguntas vêm dos
     poderes; uma por vez, e os guardados vão juntos em action.guardar. Devolve true se perguntou
     (a jogada sai depois, por enviar). */
  function perguntarNaJogada(me, cartas, daMao, enviar) {
    if (!G || !G.escalada || !me) return false;
    const perguntas = Mods.perguntasNaJogada(G, me, cartas, daMao);
    if (!perguntas.length) return false;
    perguntarUsos(perguntas, (guardar) => enviar(guardar.length ? { guardar } : {}));
    return true;
  }
  // As perguntas "usar ou guardar", uma por vez; fim(guardar) recebe os ids guardados
  function perguntarUsos(perguntas, fim) {
    const guardar = [];
    const proxima = (i) => {
      if (i >= perguntas.length) return fim(guardar);
      const p = perguntas[i];
      abrirEscolha(p.titulo, [{ txt: p.usar, acao: { usar: true } }, { txt: p.guardar, acao: { usar: false } }], (acao) => {
        if (!acao.usar) guardar.push(p.id);
        proxima(i + 1);
      });
    };
    proxima(0);
  }
  /* No iPhone, depois do toque vem um clique automático no mesmo lugar; a escolha abre por baixo do
     dedo (sobre as fechadas e os botões de baixo) e esse clique escolhia o 1º botão sem a pessoa ver
     (relato de 2026-12-08: o Escudo era usado "sozinho"). Agora um clique só vale se o dedo (ou o
     mouse) desceu na própria escolha; o clique do teclado (detail 0) e o de teste (não confiável) valem. */
  function abrirEscolha(titulo, ops, fn) {
    let box = document.getElementById('esc-escolha');
    const fechar = () => { box.remove(); Foco.fechar(box); };
    if (box) fechar();
    box = el('div', { id: 'esc-escolha', class: 'esc-escolha', role: 'dialog', 'aria-modal': 'true', 'aria-label': titulo },
      el('b', {}, titulo),
      ...ops.map(o => botao(o.txt, () => { fechar(); fn(o.acao); }, 'btn btn-secondary w-full')),
      botao('Cancelar', fechar, 'btn esc-escolha-cancelar w-full'));
    let desceuAqui = false;
    box.addEventListener('pointerdown', () => { desceuAqui = true; }, true);
    box.addEventListener('click', (ev) => {
      if (ev.isTrusted && ev.detail !== 0 && !desceuAqui) { ev.stopPropagation(); ev.preventDefault(); }
    }, true);
    anexar(document.getElementById('screen-game'), box);
    Foco.abrir(box, { foco: box.querySelector('button'), fechar });
  }

  Object.assign(window.EscUI, { desarmarPedidos, estadosDoAssento, cartasQueVejo, desenharMeusEstados, limparMeusEstados, aposDesenhar, opcoesJogada, aoPegarMonte, virarFechada, perguntarNaJogada, abrirEscolha });
})();
