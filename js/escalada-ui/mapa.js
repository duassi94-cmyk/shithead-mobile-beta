'use strict';
/* js/escalada-ui/mapa.js · O MAPA DO CICLO NA TELA (Modo III, Cume; spec 4.1)
   O ciclo inteiro de baixo para cima: 4 partidas, 2 paradas e o boss, com as ligações. Tocar
   num ponto mostra o que ele dá; "Ir para…" confirma (o mesmo jeito das portas e da oferta).
   Por enquanto só a cena mapa-cume usa (mapa fixo em tests/cenas.js): o Cume não abre no jogo.
   Só desenha: não sorteia o mapa nem guarda nada.
   O mapa: { linhas: [{ pontos: [{ tipo, naipe?, elite?, boss?, liga: [índices na linha seguinte] }] }] },
   7 linhas, na ordem partida 1, 2, parada, partida 3, 4, parada, boss.
   Onde mexer: o texto e o ícone de cada ponto (descreverPonto). */
(() => {
  const { el, anexar, icone, limpo, NAIPES, rico } = window.EscUI;
  const T = Mods.TELA.mapa;
  const NOME_NAIPE = Object.fromEntries(NAIPES.map(n => [n[0], n[1]]));
  const PARADAS = { 2: true, 5: true };

  // { titulo, curto (embaixo do ícone), texto, icone ou sym, cls }
  function descreverPonto(p, info = {}) {
    if (p.tipo === 'naipe') return { sym: p.naipe, cls: 'ponto-naipe' + ('♥♦'.includes(p.naipe) ? ' vermelho' : ''), curto: NOME_NAIPE[p.naipe], titulo: Mods.TELA.portas.mesaNaipe(NOME_NAIPE[p.naipe]), texto: T.naipe(NOME_NAIPE[p.naipe]) };
    if (p.tipo === 'bodega') return { icone: 'i-coin', cls: 'ponto-bodega', curto: T.bodega, titulo: T.bodega, texto: T.bodegaTexto };
    if (p.tipo === 'fogueira') return { icone: 'i-campfire', cls: 'ponto-fogueira', curto: T.fogueira, titulo: T.fogueira, texto: T.fogueiraTexto(info.descanso) };
    const d = Mods.porId(p.elite || p.boss);
    if (p.tipo === 'elite') return { icone: 'i-skull', cls: 'ponto-elite', curto: T.elite, titulo: Mods.TELA.portas.elite(d.nome), texto: T.eliteTexto(limpo(Mods.explicacao(p.elite))) };
    return { icone: 'i-crown', cls: 'ponto-boss', titulo: d.nome, texto: T.bossTexto(limpo(d.regra)) };
  }

  /* Os pontos que ainda dá para alcançar: { abertos: Set (os da próxima linha), alcanca: Set }.
     caminho: os índices já escolhidos, um por linha. Chave: "linha:índice". */
  function alcance(mapa, caminho) {
    const passo = caminho.length, alcanca = new Set();
    let frente = passo >= mapa.linhas.length ? [] : passo ? mapa.linhas[passo - 1].pontos[caminho[passo - 1]].liga : mapa.linhas[0].pontos.map((_, i) => i);
    const abertos = new Set(frente.map(i => `${passo}:${i}`));
    for (let l = passo; frente.length; l++) {
      frente.forEach(i => alcanca.add(`${l}:${i}`));
      frente = [...new Set(frente.flatMap(i => mapa.linhas[l].pontos[i].liga || []))];
    }
    return { abertos, alcanca };
  }

  /* As ligações. Os pontos ficam no centro de colunas iguais, em linhas de mesma altura: as
     posições saem da conta (100 × nº de linhas), sem medir a tela nem refazer ao girar. */
  function ligacoes(mapa, caminho, alcanca) {
    const NS = 'http://www.w3.org/2000/svg', n = mapa.linhas.length - 1; // o boss fica fora, no cartão de cima
    const svg = document.createElementNS(NS, 'svg');
    Object.entries({ class: 'esc-mapa-fios', viewBox: `0 0 100 ${n}`, preserveAspectRatio: 'none', 'aria-hidden': 'true' }).forEach(([k, v]) => svg.setAttribute(k, v));
    const x = (l, i) => (l === n ? 50 : (i + 0.5) / mapa.linhas[l].pontos.length * 100);
    const y = (l) => (l === n ? 0 : n - l - 0.5);
    for (let l = 0; l < n; l++) mapa.linhas[l].pontos.forEach((p, i) => p.liga.forEach(j => {
      const feito = caminho[l] === i && caminho[l + 1] === j;
      const vale = (alcanca.has(`${l}:${i}`) || (l === caminho.length - 1 && caminho[l] === i));
      const f = document.createElementNS(NS, 'line');
      Object.entries({ class: 'fio' + (feito ? ' feito' : vale ? ' aberto' : ''), x1: x(l, i), y1: y(l), x2: x(l + 1, j), y2: y(l + 1) }).forEach(([k, v]) => f.setAttribute(k, v));
      svg.appendChild(f);
    }));
    return svg;
  }

  /* O mapa em box. estado: { mapa, caminho, ciclo, vidas, vidasMax, fichas, descanso }.
     aoIr(linha, índice): quem chama guarda a escolha e desenha de novo. */
  function blocoMapa(box, estado, aoIr) {
    const { mapa, caminho } = estado, passo = caminho.length, ultima = mapa.linhas.length - 1;
    const { abertos, alcanca } = alcance(mapa, caminho);
    let marcado = null;
    const rotulo = el('span', {}, T.escolha);
    const ir = el('button', { type: 'button', class: 'btn btn-success w-full esc-confirmar', on: { click: () => { if (marcado) aoIr(...marcado); } } }, icone('i-play'), rotulo);
    ir.disabled = true;
    const info = el('div', { class: 'esc-mapa-info' }, el('b', {}, T.titulo), el('span', {}, T.intro));
    const botoes = [];
    const partida = (l) => (l === ultima ? 5 : l > 2 ? l : l + 1);
    function ponto(l, i) {
      const p = mapa.linhas[l].pontos[i], d = descreverPonto(p, estado), chave = `${l}:${i}`;
      const pode = abertos.has(chave), feito = caminho[l] === i;
      const onde = PARADAS[l] ? T.parada : Mods.TELA.run.partida((estado.ciclo - 1) * 5 + partida(l), l === ultima);
      const situacao = feito ? T.feito : pode ? T.pode : alcanca.has(chave) ? T.depois : T.fora;
      const b = el('button', { type: 'button', 'aria-pressed': 'false', 'aria-label': `${onde}: ${d.titulo}. ${situacao}`,
        class: `${l === ultima ? 'esc-mapa-boss' : 'esc-ponto'} ${d.cls}${PARADAS[l] ? ' parada' : ''}${feito ? ' feito' : pode ? ' pode' : alcanca.has(chave) ? '' : ' fora'}`,
        on: { click: () => {
          botoes.forEach(x => { x.classList.toggle('esc-marcada', x === b); x.setAttribute('aria-pressed', String(x === b)); });
          info.replaceChildren();
          anexar(info, el('small', {}, onde), el('b', {}, d.titulo), el('span', {}, ...rico(d.texto)));
          marcado = pode ? [l, i] : null;
          ir.disabled = !pode;
          rotulo.textContent = pode ? (l === ultima ? Mods.TELA.run.enfrentar(d.titulo) : Mods.TELA.portas.irPara(d.titulo)) : situacao;
        } } },
        el('span', { class: 'esc-ponto-ico', 'aria-hidden': 'true' }, d.sym ? d.sym + '\uFE0E' : icone(d.icone)),
        l === ultima ? el('span', { class: 'esc-porta-corpo' }, el('b', {}, d.titulo), el('span', {}, limpo(Mods.porId(p.boss).regra))) : el('small', {}, d.curto));
      botoes.push(b);
      return b;
    }
    const linhas = [];
    for (let l = ultima - 1; l >= 0; l--) linhas.push(el('div', { class: 'esc-mapa-linha' + (l === passo ? ' atual' : '') }, ...mapa.linhas[l].pontos.map((_, i) => ponto(l, i))));
    anexar(box,
      el('div', { class: 'esc-cab' }, el('b', {}, T.ciclo(estado.ciclo)),
        el('span', { class: 'esc-velas', role: 'img', 'aria-label': Mods.TELA.run.vidas(estado.vidas, estado.vidasMax) },
          ...Array.from({ length: estado.vidasMax }, (_, i) => icone('i-life', 'ico' + (i < estado.vidas ? '' : ' apagada')))),
        el('span', { class: 'esc-fichas', role: 'img', 'aria-label': T.fichas(estado.fichas) }, icone('i-coin'), String(estado.fichas))),
      ponto(ultima, 0),
      el('div', { class: 'esc-mapa', role: 'group', 'aria-label': T.grupo }, ligacoes(mapa, caminho, alcanca), ...linhas),
      el('div', { class: 'esc-oferta-rodape esc-mapa-pe' }, info, ir));
    // Tela baixa: a linha em que se escolhe fica à vista
    const atual = linhas[ultima - 1 - passo];
    if (atual && atual.scrollIntoView) atual.scrollIntoView({ block: 'center' });
  }

  Object.assign(window.EscUI, { blocoMapa });
})();
