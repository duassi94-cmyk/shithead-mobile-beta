'use strict';
/* js/escalada-ui/portas.js · AS PORTAS DA ENCOSTA NA TELA (B2; spec 4.0)
   A escolha da próxima mesa depois de uma partida vencida: 2 ou 3 cartões, cada um com a
   recompensa que dá (naipe, Cálice, Fôlego ou Elite). Tocar marca; "Ir para…" confirma (o mesmo
   jeito da oferta). Depois, a tela da run mostra a mesa escolhida antes de jogar (proximaMesa).
   A regra das portas mora em js/nucleo/escalada/run/portas.js. Quem guarda a run é telas.js.
   Onde mexer: o texto e o ícone de cada porta (descreverPorta). */
(() => {
  const { el, anexar, icone, limpo } = window.EscUI;
  const NOME_NAIPE = { '♠': 'Espadas', '♥': 'Copas', '♦': 'Ouros', '♣': 'Paus' };

  /* O que a porta mostra: { titulo, texto, icone ou sym (símbolo do naipe), cls }.
     elite: o nome e a habilidade vêm do catálogo (Mods), o texto de ajuda de textos.js. */
  function descreverPorta(p) {
    if (p.tipo === 'naipe') {
      return { sym: p.naipe, cls: 'porta-naipe', titulo: `Mesa de ${NOME_NAIPE[p.naipe]}`,
        texto: `Vença para escolher 1 melhoria de ${NOME_NAIPE[p.naipe]}, entre 3.` };
    }
    if (p.tipo === 'calice') return { icone: 'i-trophy', cls: 'porta-calice', titulo: 'Mesa do Cálice', texto: 'Vença para subir uma melhoria sua um nível (escolha entre 3); a mais baixa das outras sobe junto.' };
    if (p.tipo === 'folego') return { icone: 'i-life', cls: 'porta-folego', titulo: 'Mesa do Fôlego', texto: 'Vença para recuperar 1 vida.' };
    const d = Mods.porId(p.elite);
    return { icone: 'i-skull', cls: 'porta-elite', titulo: `Elite: ${d.nome}`,
      texto: `${limpo(Mods.explicacao(p.elite))} Vença (sem ficar por último) para escolher 1 melhoria com +1 raridade.` };
  }

  function cartaPorta(p, i, aoTocar) {
    const d = descreverPorta(p);
    return el('button', { type: 'button', class: 'esc-porta ' + d.cls, style: { '--i': i }, 'aria-pressed': 'false', on: { click: () => aoTocar(i) } },
      el('span', { class: 'esc-porta-ico', 'aria-hidden': 'true' }, d.sym ? d.sym : icone(d.icone)),
      el('span', { class: 'esc-porta-corpo' }, el('b', {}, d.titulo), el('span', {}, d.texto)));
  }

  /* As portas da run (run.portas) em box. aoEscolher(i): telas.js aplica a escolha e redesenha. */
  function blocoPortas(box, run, aoEscolher) {
    let marcada = null;
    const opcoes = run.portas.opcoes;
    const rotulo = el('span', {}, 'Escolha uma mesa');
    const confirmar = el('button', { type: 'button', class: 'btn btn-success w-full esc-confirmar', on: { click: () => { if (marcada != null) aoEscolher(marcada); } } }, icone('i-play'), rotulo);
    confirmar.disabled = true;
    const lista = el('div', { class: 'esc-portas', role: 'group', 'aria-label': 'Mesas para a próxima partida' });
    const marcar = (i) => {
      marcada = i;
      [...lista.children].forEach((c, k) => { c.classList.toggle('esc-marcada', k === i); c.setAttribute('aria-pressed', String(k === i)); });
      confirmar.disabled = false;
      rotulo.textContent = `Ir para: ${descreverPorta(opcoes[i]).titulo}`;
    };
    opcoes.forEach((p, i) => anexar(lista, cartaPorta(p, i, marcar)));
    anexar(box, el('h2', { class: 'esc-titulo' }, `Partida ${run.portas.partida}: escolha a mesa`),
      el('p', { class: 'esc-intro' }, 'Cada mesa mostra o que você ganha se vencer nela.'),
      lista, el('div', { class: 'esc-oferta-rodape' }, confirmar));
  }

  // A mesa escolhida para a partida atual (tela da run, antes de jogar), ou null
  function proximaMesa(run) {
    if (!run.porta) return null;
    const d = descreverPorta(run.porta);
    return el('div', { class: 'esc-porta-escolhida ' + d.cls },
      el('span', { class: 'esc-porta-ico', 'aria-hidden': 'true' }, d.sym ? d.sym : icone(d.icone)),
      el('span', { class: 'esc-porta-corpo' }, el('small', {}, 'Próxima mesa'), el('b', {}, d.titulo), el('span', {}, d.texto)));
  }

  Object.assign(window.EscUI, { descreverPorta, blocoPortas, proximaMesa });
})();
