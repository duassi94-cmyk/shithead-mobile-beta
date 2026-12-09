'use strict';
/* js/escalada-ui/arvores.js · ÁRVORES DE PODERES (O CÓDEX) E DICAS DA RUN
   As 4 árvores por naipe: o que você tem (com o nível), o que está disponível nesta run, o que
   está trancado (e do que precisa) e o que fica para outro modo (andar 2, Lendário, afinidade e
   Duos, pelo perfil do modo em run/modos.js). Abre por cima
   da tela da run: no convite opcional do início de toda run e no botão "Ver as árvores de poderes".
   As dicas da run (as frases ficam em js/nucleo/escalada/textos.js, DICAS) aparecem no mesmo convite.
   Onde mexer: como as árvores e as dicas são desenhadas. */
(() => {
  const { ROMANO, NAIPES, limpo, el, anexar, icone, botao, itemDaBuild, rico, glossario, PALAVRAS } = window.EscUI;

  // O 1º modo (na ordem da escalada) cujo perfil traz isto: um andar (1, 2, 3 = Lendário) ou um sistema ('duos', 'afinidade')
  function modoQueTraz(o) {
    const pede = (m) => (o === 3 ? m.lendarios : typeof o === 'number' ? m.andares.includes(o) : !!m[o]);
    const id = Escalada.ORDEM_MODOS.find(x => pede(Escalada.MODOS[x]));
    return id ? Escalada.MODOS[id].nome : null;
  }
  const trancado = (txt, o) => { const m = modoQueTraz(o); return el('p', { class: 'esc-arvore-trancado' }, icone('i-lock'), ` ${txt}${m ? ` a partir do modo ${m}` : ''}`); };
  const PODERES_DO_NAIPE = (naipe) => Mods.REGISTRO.filter(x => x.naipe === naipe && (x.familia === 'melhoria' || x.familia === 'lendario'));
  const andarDe = (x) => (x.familia === 'lendario' ? 3 : x.andar);

  /* Um poder da árvore: nome, nível (I a III), o que faz agora (ou no nível I) e para que serve.
     estado: 'tem' | 'livre' (pode aparecer nas ofertas) | 'trancado' (falta o pré-requisito) |
     'fora' (as regras da run o tiram). Lendário e Duo não têm nível. */
  /* Os pré-requisitos como botões (proposta 6): cada melhoria citada leva até ela na árvore
     (o filtro volta para "Todas" e o item pisca). O que você já tem vem marcado. */
  function linhaPrecisa(x, precisa, estado, run) {
    const ic = estado === 'trancado' ? icone('i-lock') : icone('i-check');
    const grupos = x.andar === 2 ? null : x.requisitos;
    if (!grupos || !grupos.length) return el('small', { class: 'esc-arvore-precisa' }, ic, ' ', precisa);
    const opcao = (op) => {
      if (NAIPES.some(([n]) => n === op)) return el('span', {}, `qualquer melhoria de ${op}`);
      const [id, min] = op.split(':');
      const y = Mods.porId(id);
      if (!y) return el('span', {}, id);
      const tem = (run.build[id] || 0) >= (+min || 1);
      return el('button', { type: 'button', class: 'esc-req' + (tem ? ' cumprido' : ''), 'data-vai': id,
        'aria-label': `${y.nome}${min ? ` nível ${ROMANO[+min]}` : ''}${tem ? ' (já tem)' : ''}: ir até ela`,
        on: { click: () => irAte(id) } }, tem ? icone('i-check') : null, `${y.nome}${min ? ` ${ROMANO[+min]}+` : ''}`);
    };
    const partes = [];
    grupos.forEach((g, i) => {
      if (i) partes.push(el('span', { class: 'esc-req-sep' }, '+'));
      g.forEach((op, k) => { if (k) partes.push(el('span', { class: 'esc-req-sep' }, 'ou')); partes.push(opcao(op)); });
    });
    return el('div', { class: 'esc-arvore-precisa' }, ic, el('span', {}, 'Precisa de'), ...partes);
  }
  // Vai até um poder na folha das árvores: mostra todos, rola até ele e pisca
  function irAte(id) {
    aplicarFiltro('todas');
    const alvo = document.querySelector(`#esc-arvores [data-arvore-id="${id}"]`);
    if (!alvo) return;
    alvo.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    alvo.classList.remove('esc-piscar'); void alvo.offsetWidth; alvo.classList.add('esc-piscar');
    alvo.setAttribute('tabindex', '-1'); alvo.focus({ preventScroll: true });
  }

  /* Filtros da folha (proposta 6): "Minhas" (o que você tem), "Posso pegar" (o que tem e o que
     já pode aparecer nas ofertas) e "Todas". Esconde itens e as seções que ficam vazias. */
  const FILTROS = [['minhas', 'Minhas'], ['posso', 'Posso pegar'], ['todas', 'Todas']];
  let filtroAtual = 'todas';
  function aplicarFiltro(f) {
    filtroAtual = f;
    const folha = document.getElementById('esc-arvores');
    if (!folha) return;
    folha.querySelectorAll('.esc-filtro').forEach(b => b.setAttribute('aria-pressed', String(b.getAttribute('data-filtro') === f)));
    const mostra = (li) => f === 'todas' || li.classList.contains('tem') || (f === 'posso' && li.classList.contains('livre'));
    folha.querySelectorAll('.esc-arvore-item').forEach(li => { li.hidden = !mostra(li); });
    folha.querySelectorAll('.esc-arvore-trancado').forEach(p => { p.hidden = f !== 'todas'; });
    folha.querySelectorAll('.esc-arvore').forEach(sec => {
      sec.hidden = f !== 'todas' && ![...sec.querySelectorAll('.esc-arvore-item')].some(li => !li.hidden);
    });
    const vazio = folha.querySelector('.esc-filtro-vazio');
    if (vazio) vazio.hidden = f === 'todas' || [...folha.querySelectorAll('.esc-arvore-item')].some(li => !li.hidden);
  }
  const barraFiltros = () => el('div', { class: 'esc-filtros', role: 'group', 'aria-label': 'Mostrar' },
    ...FILTROS.map(([id, nome]) => el('button', { type: 'button', class: 'esc-filtro', 'data-filtro': id, 'aria-pressed': String(id === filtroAtual),
      on: { click: () => aplicarFiltro(id) } }, nome)));

  function itemArvore(x, nivel, estado) {
    const tem = nivel > 0;
    const semNivel = x.familia === 'lendario' || x.familia === 'duo';
    const pips = semNivel ? null : el('span', { class: 'esc-pips', 'aria-label': tem ? `nível ${ROMANO[nivel]}` : 'ainda não tem' },
      ...[1, 2, 3].map(k => el('i', { class: k <= nivel ? 'cheio' : null })));
    const it = itemDaBuild(x.id, tem ? nivel : 1);
    const prefixo = semNivel ? '' : (tem ? `${ROMANO[nivel]}: ` : 'I: ');
    const precisa = x.andar === 2 ? `Abre com uma melhoria do andar 1 de ${x.naipe}.` : it.requisitos;
    // A explicação longa fica recolhida (proposta 6): o botão "Como funciona" abre e fecha
    const exp = Mods.explicacao(x.id) ? el('small', { class: 'esc-arvore-exp', hidden: true }, ...rico(limpo(Mods.explicacao(x.id)))) : null;
    if (exp) exp.hidden = true;
    const abrir = exp ? el('button', { type: 'button', class: 'esc-arvore-mais', 'aria-expanded': 'false', 'aria-label': `Como funciona ${x.nome}` }, '?') : null;
    if (abrir) abrir.addEventListener('click', () => { exp.hidden = !exp.hidden; abrir.setAttribute('aria-expanded', String(!exp.hidden)); });
    return el('li', { class: 'esc-arvore-item ' + estado + (semNivel ? ' rar-' + x.familia : ''), 'data-arvore-id': x.id },
      el('div', { class: 'esc-arvore-nome' }, el('b', {}, x.familia === 'duo' ? `${it.naipe} ${x.nome}` : x.nome), pips, abrir),
      el('span', { class: 'esc-arvore-efeito' }, ...rico(prefixo + it.texto)),
      exp,
      !tem && precisa ? linhaPrecisa(x, precisa, estado, runAberta || { build: {} }) : null,
      estado === 'fora' ? el('small', { class: 'esc-arvore-fora' }, 'Não aparece com as regras desta run.') : null,
      botaoObjetivo(x, tem, estado));
  }
  /* O objetivo (proposta 4): um Lendário ou Duo que você ainda não tem pode ser fixado. A tela
     da run guarda (EscUI.fixarObjetivo, telas.js) e as ofertas que levam até ele ganham o selo. */
  let runAberta = null;
  function botaoObjetivo(x, tem, estado) {
    const semNivel = x.familia === 'lendario' || x.familia === 'duo';
    if (!semNivel || tem || estado === 'fora' || !runAberta || typeof window.EscUI.fixarObjetivo !== 'function') return null;
    const fixado = runAberta.objetivo === x.id;
    return el('button', { type: 'button', class: 'esc-objetivo-btn' + (fixado ? ' fixado' : ''), 'aria-pressed': String(fixado), 'data-objetivo': x.id,
      on: { click: () => window.EscUI.fixarObjetivo(fixado ? null : x.id) } },
      icone(fixado ? 'i-check' : 'i-target'), fixado ? 'Objetivo fixado (tocar desfaz)' : 'Fixar como objetivo');
  }
  const estadoDe = (x, run, nivel) => (nivel > 0 ? 'tem'
    : !Mods.compativel(x, run.regras) ? 'fora'
      : Mods.requisitosCumpridos(x, run.build, run.regras) ? 'livre' : 'trancado');

  // A afinidade do naipe (spec 3.4): quantas você tem e o que vale com 2 e com 4
  function linhaAfinidade(naipe, qtd) {
    const a = Mods.REGISTRO.find(x => x.familia === 'afinidade' && x.naipe === naipe);
    const nv = Mods.nivelAfinidade(qtd);
    return el('div', { class: 'esc-afinidade', 'aria-label': `Afinidade: ${qtd} de ${naipe}` },
      el('b', {}, `Afinidade · ${qtd} ${qtd === 1 ? 'melhoria' : 'melhorias'}`),
      ...[2, 4].map((k, i) => el('span', { class: nv > i ? 'ativa' : null }, nv > i ? icone('i-check') : null, ...rico(`Com ${k}: ${limpo(Mods.textoNivel(a.id, i + 1))}`))));
  }

  // As 4 árvores para a run (o que vale vem do perfil do modo e das regras da run), e os Duos
  function arvores(run) {
    const perfil = Escalada.MODOS[run.modo];
    const nivel = Mods.nivelEfetivo(run.build, run.reliquias);
    const naipes = Mods.contarNaipes(run.build, run.reliquias);
    const duos = Mods.REGISTRO.filter(x => x.familia === 'duo');
    const secaoDuos = el('section', { class: 'esc-arvore esc-arvore-duos', 'aria-label': 'Duos: dois naipes' },
      el('h4', {}, 'Duos', el('small', {}, 'dois naipes juntos')),
      perfil.duos ? el('ul', { class: 'esc-arvore-lista' }, ...duos.map(x => itemArvore(x, run.build[x.id] ? 1 : 0, estadoDe(x, run, run.build[x.id] ? 1 : 0))))
        : trancado(`Duos: ${duos.length} poderes`, 'duos'));
    return el('div', { class: 'esc-arvores' },
      perfil.afinidade ? null : trancado('Afinidade (bônus por juntar melhorias de um naipe)', 'afinidade'),
      ...NAIPES.map(([nn, nome, tema]) => {
      const todos = PODERES_DO_NAIPE(nn);
      const andares = [...new Set(todos.map(andarDe))].sort((a, b) => a - b);
      const secao = el('section', { class: 'esc-arvore', 'aria-label': `${nome}: ${tema}` },
        el('h4', {}, `${nn} ${nome}`, el('small', {}, tema)),
        perfil.afinidade ? linhaAfinidade(nn, naipes[nn]) : null);
      andares.forEach(a => {
        const doAndar = todos.filter(x => andarDe(x) === a);
        const vale = a === 3 ? perfil.lendarios : perfil.andares.includes(a);
        if (!vale) {
          anexar(secao, trancado(`${a === 3 ? 'Lendário' : `Andar ${a}`}: ${doAndar.length} ${doAndar.length === 1 ? 'poder' : 'poderes'}`, a));
          return;
        }
        anexar(secao, el('ul', { class: 'esc-arvore-lista' },
          ...doAndar.map(x => { const n = Math.min(3, nivel[x.id] || run.build[x.id] || 0); return itemArvore(x, n, estadoDe(x, run, n)); })));
      });
      return secao;
    }), secaoDuos);
  }

  /* A folha por cima da tela da run. Fecha no botão, no Esc e tocando fora. */
  function fecharArvores() {
    const f = document.getElementById('esc-arvores');
    if (f) f.remove();
    document.removeEventListener('keydown', aoTeclar);
  }
  const aoTeclar = (ev) => { if (ev.key === 'Escape') fecharArvores(); };
  function abrirArvores(run) {
    fecharArvores();
    if (!run) return;
    runAberta = run;
    const fechar = botao('Fechar', fecharArvores, 'btn btn-secondary esc-folha-fechar', 'i-close');
    const folha = el('div', { id: 'esc-arvores', class: 'esc-folha-fundo', on: { click: (ev) => { if (ev.target === folha) fecharArvores(); } } },
      el('div', { class: 'esc-folha', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Árvores de poderes' },
        el('div', { class: 'esc-folha-cab' }, el('h3', {}, 'Árvores de poderes'), fechar),
        el('p', { class: 'esc-nota' }, 'Cada naipe é uma escola. Depois de cada partida vencida você escolhe 1 melhoria entre 3; escolher uma que já tem a evolui (I → II → III).'),
        barraFiltros(),
        el('p', { class: 'esc-nota esc-filtro-vazio', hidden: true }, 'Nada aqui ainda: vença uma partida para escolher a primeira melhoria.'),
        arvores(run),
        // Palavras-chave (proposta 7): o mesmo glossário dos balões, todo junto
        el('details', { class: 'esc-detalhes' }, el('summary', {}, 'Palavras-chave (toque numa para ver)'), glossario(PALAVRAS.map(p => p[0])))));
    anexar(document.body, folha);
    aplicarFiltro(filtroAtual);
    document.addEventListener('keydown', aoTeclar);
    fechar.focus();
  }

  // As dicas da run (uma lista curta)
  const dicas = () => el('ol', { class: 'esc-dicas' }, ...Mods.DICAS.map(t => el('li', {}, t)));

  /* Convite opcional do início de toda run (antes da 1ª partida): as árvores e as dicas.
     Nada é obrigatório: "Jogar partida 1" continua logo abaixo. */
  function conviteInicio(run) {
    return el('div', { class: 'card-box esc-inicio-run' },
      el('h3', {}, 'Antes de começar'),
      el('p', { class: 'esc-nota' }, 'Opcional: veja as árvores de poderes e as dicas desta run.'),
      botao('Ver as árvores de poderes', () => abrirArvores(run), 'btn btn-secondary w-full esc-ver-arvores', 'i-book'),
      el('details', { class: 'esc-detalhes esc-dicas-box' }, el('summary', {}, 'Dicas da run'), dicas()));
  }

  Object.assign(window.EscUI, { arvores, abrirArvores, fecharArvores, conviteInicio });
})();
