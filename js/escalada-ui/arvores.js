'use strict';
/* js/escalada-ui/arvores.js · ÁRVORES DE PODERES (O CÓDEX) E DICAS DA RUN
   As 4 árvores por naipe: o que você tem (com o nível), o que está disponível nesta run e o que
   fica para outro modo (andar 2 e Lendário, pelo perfil do modo em run/modos.js). Abre por cima
   da tela da run: no convite opcional do início de toda run e no botão "Ver as árvores de poderes".
   As dicas da run (as frases ficam em js/nucleo/escalada/textos.js, DICAS) aparecem no mesmo convite.
   Onde mexer: como as árvores e as dicas são desenhadas. */
(() => {
  const { ROMANO, NAIPES, limpo, el, anexar, icone, botao } = window.EscUI;

  // O 1º modo (na ordem da escalada) cujo perfil traz o que este andar pede
  function modoQueTraz(andar) {
    const pede = (m) => (andar === 3 ? m.lendarios : m.andares.includes(andar));
    const id = Escalada.ORDEM_MODOS.find(x => pede(Escalada.MODOS[x]));
    return id ? Escalada.MODOS[id].nome : null;
  }
  const PODERES_DO_NAIPE = (naipe) => Mods.REGISTRO.filter(x => x.naipe === naipe && (x.familia === 'melhoria' || x.familia === 'lendario'));
  const andarDe = (x) => (x.familia === 'lendario' ? 3 : x.andar);

  // Um poder da árvore: nome, nível (I a III), o que faz agora (ou no nível I) e para que serve
  function itemArvore(x, nivel, disponivel) {
    const tem = nivel > 0;
    const estado = tem ? 'tem' : disponivel ? 'livre' : 'fora';
    const pips = x.familia === 'lendario' ? null : el('span', { class: 'esc-pips', 'aria-label': tem ? `nível ${ROMANO[nivel]}` : 'ainda não tem' },
      ...[1, 2, 3].map(k => el('i', { class: k <= nivel ? 'cheio' : null })));
    const agora = tem ? Mods.textoNivel(x.id, nivel) : (x.familia === 'lendario' ? '' : Mods.textoNivel(x.id, 1));
    return el('li', { class: 'esc-arvore-item ' + estado },
      el('div', { class: 'esc-arvore-nome' }, el('b', {}, x.nome), pips),
      agora ? el('span', {}, (tem ? `${ROMANO[nivel]}: ` : 'I: ') + limpo(agora)) : null,
      Mods.explicacao(x.id) ? el('small', {}, limpo(Mods.explicacao(x.id))) : null,
      !tem && !disponivel ? el('small', { class: 'esc-arvore-fora' }, 'Não aparece com as regras desta run.') : null);
  }

  // As 4 árvores para a run (o que vale vem do perfil do modo e das regras da run)
  function arvores(run) {
    const perfil = Escalada.MODOS[run.modo];
    const elegiveis = new Set(Escalada.elegiveis(run).map(x => x.id));
    const nivel = Mods.nivelEfetivo(run.build, run.reliquias);
    return el('div', { class: 'esc-arvores' }, ...NAIPES.map(([nn, nome, tema]) => {
      const todos = PODERES_DO_NAIPE(nn);
      const andares = [...new Set(todos.map(andarDe))].sort((a, b) => a - b);
      const secao = el('section', { class: 'esc-arvore', 'aria-label': `${nome}: ${tema}` },
        el('h4', {}, `${nn} ${nome}`, el('small', {}, tema)));
      andares.forEach(a => {
        const doAndar = todos.filter(x => andarDe(x) === a);
        const vale = a === 3 ? perfil.lendarios : perfil.andares.includes(a);
        if (!vale) {
          const m = modoQueTraz(a);
          anexar(secao, el('p', { class: 'esc-arvore-trancado' }, icone('i-lock'),
            ` ${a === 3 ? 'Lendário' : `Andar ${a}`}: ${doAndar.length} ${doAndar.length === 1 ? 'poder' : 'poderes'}${m ? ` a partir do modo ${m}` : ''}`));
          return;
        }
        anexar(secao, el('ul', { class: 'esc-arvore-lista' },
          ...doAndar.map(x => itemArvore(x, Math.min(3, nivel[x.id] || run.build[x.id] || 0), elegiveis.has(x.id)))));
      });
      return secao;
    }));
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
    const fechar = botao('Fechar', fecharArvores, 'btn btn-secondary esc-folha-fechar', 'i-close');
    const folha = el('div', { id: 'esc-arvores', class: 'esc-folha-fundo', on: { click: (ev) => { if (ev.target === folha) fecharArvores(); } } },
      el('div', { class: 'esc-folha', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Árvores de poderes' },
        el('div', { class: 'esc-folha-cab' }, el('h3', {}, 'Árvores de poderes'), fechar),
        el('p', { class: 'esc-nota' }, 'Cada naipe é uma escola. Depois de cada partida vencida você escolhe 1 melhoria entre 3; escolher uma que já tem a evolui (I → II → III).'),
        arvores(run)));
    anexar(document.body, folha);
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
