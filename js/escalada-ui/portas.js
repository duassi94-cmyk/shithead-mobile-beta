'use strict';
/* js/escalada-ui/portas.js · AS PORTAS DA ENCOSTA NA TELA (B2; spec 4.0)
   A escolha da próxima mesa depois de uma partida vencida: 2 ou 3 cartões, cada um com a
   recompensa que dá (naipe, Cálice, Fôlego ou Elite). Tocar marca; "Ir para…" confirma (o mesmo
   jeito da oferta). Depois, a tela da run mostra a mesa escolhida antes de jogar (proximaMesa).
   A regra das portas mora em js/nucleo/escalada/run/portas.js. Quem guarda a run é telas.js.
   Onde mexer: o texto e o ícone de cada porta (descreverPorta). */
(() => {
  const { el, anexar, icone, limpo, rico, NAIPES, ROMANO, explicaAfinidade } = window.EscUI;
  const T = Mods.TELA.portas;
  const NOME_NAIPE = Object.fromEntries(NAIPES.map(n => [n[0], n[1]]));

  /* O que a porta mostra: { titulo, texto, icone ou sym (símbolo do naipe), cls, aviso }.
     elite: o nome e a habilidade vêm do catálogo (Mods), o texto de ajuda de textos.js.
     Com a run, a porta confere o que dá de fato com a build de agora (Escalada.situacaoDaPorta):
     o Cálice sem melhoria para subir dá uma nova, e o aviso diz isso (relato de 2026-12-08). */
  function descreverPorta(p, run = null) {
    const sit = run ? Escalada.situacaoDaPorta(run, p) : {};
    if (p.tipo === 'naipe') {
      if (sit.esgotado) {
        return { sym: p.naipe, cls: 'porta-naipe', titulo: T.mesaNaipe(NOME_NAIPE[p.naipe]), aviso: true,
          texto: T.naipeEsgotado(NOME_NAIPE[p.naipe]) };
      }
      return { sym: p.naipe, cls: 'porta-naipe', titulo: T.mesaNaipe(NOME_NAIPE[p.naipe]), naipe: p.naipe,
        texto: T.naipe(NOME_NAIPE[p.naipe]) };
    }
    if (p.tipo === 'calice') {
      const sobem = sit.sobem;
      if (sobem && !sobem.length) {
        return { icone: 'i-trophy', cls: 'porta-calice', titulo: T.calice, aviso: true,
          texto: T.caliceTudoIII };
      }
      if (sobem && sobem.length === 1) {
        return { icone: 'i-trophy', cls: 'porta-calice', titulo: T.calice, aviso: true,
          texto: T.caliceSoUma(Mods.porId(sobem[0]).nome) };
      }
      return { icone: 'i-trophy', cls: 'porta-calice', titulo: T.calice, texto: T.caliceTexto };
    }
    if (p.tipo === 'folego') return { icone: 'i-life', cls: 'porta-folego', titulo: T.folego, texto: T.folegoTexto };
    const d = Mods.porId(p.elite);
    return { icone: 'i-skull', cls: 'porta-elite', titulo: T.elite(d.nome),
      texto: T.eliteTexto(limpo(Mods.explicacao(p.elite))) };
  }

  /* A mesa de um naipe por dentro (relato de 2026-12-09: "me senti meio perdido sobre os poderes
     que tem em cada naipe"): o tema do naipe, as melhorias que podem sair (as suas com o nível)
     e a afinidade, que explica no toque. */
  function dentroDoNaipe(naipe, run) {
    if (!run || !window.Escalada) return null;
    const tema = (NAIPES.find(n => n[0] === naipe) || [])[2];
    const podem = Escalada.elegiveis(run).filter(x => x.naipe === naipe && (run.build[x.id] || 0) < 3);
    const perfil = Escalada.MODOS[run.modo];
    const q = perfil && perfil.afinidade ? Mods.contarNaipes(run.build, run.reliquias)[naipe] : null;
    return el('span', { class: 'esc-porta-naipe-info' },
      tema ? el('em', {}, T.tema(tema)) : null,
      podem.length ? el('span', { class: 'esc-porta-podem' }, el('small', {}, T.podeSair),
        // cada uma explica no toque o nível que viria (I se nova, o próximo se já é sua)
        ...podem.map(x => { const n = (run.build[x.id] || 0) + 1; return el('span', { class: 'esc-porta-poder' + (run.build[x.id] ? ' tem' : ''),
          'data-explica-titulo': `${x.nome} ${ROMANO[n]}`, 'data-explica': limpo(Mods.textoNivel(x.id, n)) },
          x.nome, run.build[x.id] ? ` ${ROMANO[n - 1]}→${ROMANO[n]}` : ''); })) : null,
      q != null ? el('span', { class: 'esc-selo esc-selo-afinidade', ...explicaAfinidade(naipe, q) }, Mods.TELA.afinidade.rotuloNaipe(naipe, q)) : null);
  }
  function cartaPorta(p, i, aoTocar, run) {
    const d = descreverPorta(p, run);
    return el('button', { type: 'button', class: 'esc-porta ' + d.cls + (d.aviso ? ' porta-aviso' : ''), style: { '--i': i }, 'aria-pressed': 'false', on: { click: () => aoTocar(i) } },
      el('span', { class: 'esc-porta-ico', 'aria-hidden': 'true' }, d.sym ? d.sym : icone(d.icone)),
      el('span', { class: 'esc-porta-corpo' }, el('b', {}, d.titulo), el('span', {}, ...rico(d.texto)), d.naipe && !d.aviso ? dentroDoNaipe(d.naipe, run) : null));
  }

  /* As portas da run (run.portas) em box. aoEscolher(i): telas.js aplica a escolha e redesenha.
     extra: o que vem antes do botão (telas.js põe a sua build, para ajudar na escolha). */
  function blocoPortas(box, run, aoEscolher, extra = null) {
    let marcada = null;
    const opcoes = run.portas.opcoes;
    const rotulo = el('span', {}, T.escolha);
    const confirmar = el('button', { type: 'button', class: 'btn btn-success w-full esc-confirmar', on: { click: () => { if (marcada != null) aoEscolher(marcada); } } }, icone('i-play'), rotulo);
    confirmar.disabled = true;
    const lista = el('div', { class: 'esc-portas', role: 'group', 'aria-label': T.grupo });
    const marcar = (i) => {
      marcada = i;
      [...lista.children].forEach((c, k) => { c.classList.toggle('esc-marcada', k === i); c.setAttribute('aria-pressed', String(k === i)); });
      confirmar.disabled = false;
      rotulo.textContent = T.irPara(descreverPorta(opcoes[i], run).titulo);
    };
    opcoes.forEach((p, i) => anexar(lista, cartaPorta(p, i, marcar, run)));
    anexar(box, el('h2', { class: 'esc-titulo' }, T.titulo(run.portas.partida)),
      el('p', { class: 'esc-intro' }, T.intro),
      lista, extra, el('div', { class: 'esc-oferta-rodape' }, confirmar));
  }

  // A mesa escolhida para a partida atual (tela da run, antes de jogar), ou null
  function proximaMesa(run) {
    if (!run.porta) return null;
    const d = descreverPorta(run.porta, run);
    return el('div', { class: 'esc-porta-escolhida ' + d.cls + (d.aviso ? ' porta-aviso' : '') },
      el('span', { class: 'esc-porta-ico', 'aria-hidden': 'true' }, d.sym ? d.sym : icone(d.icone)),
      el('span', { class: 'esc-porta-corpo' }, el('small', {}, T.proxima), el('b', {}, d.titulo), el('span', {}, d.texto)));
  }

  Object.assign(window.EscUI, { descreverPorta, blocoPortas, proximaMesa });
})();
