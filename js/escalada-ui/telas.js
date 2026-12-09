'use strict';
/* js/escalada-ui/telas.js · TELAS DA RUN DO ESCALADA (e dona do estado da run)
   Início do Escalada (modo e estilo), a run entre partidas (vidas, build, próximo boss,
   oferta de melhoria e de relíquia), o fim da run, e a ligação com a partida (jogar, aplicar
   o resultado, continuar). Guarda a run (Store) e publica window.EscaladaTela, a API que o
   jogo (js/jogo/) usa. A regra da run mora em js/nucleo/escalada/run.js (pura).
   Onde mexer: telas da run (renderInicio, renderRun, renderFim), entrar na partida (jogar),
   o texto e o resultado do fim da partida (textoFim, aplicarResultado).
   Script clássico carregado depois de js/jogo/ (usa startNewMatch, showView, askDialog,
   returnToLobbyScreen, regras salvas). Fluxograma da run: ARQUITETURA.md, seção 6. */
(() => {
  const { ROMANO, limpo, el, anexar, icone, botao, maiuscula, itemDaBuild, rico, palavrasEm, glossario , explicaAfinidade } = window.EscUI;
  const { conviteInicio, abrirArvores, fecharArvores } = window.EscUI;
  const { blocoPortas, proximaMesa } = window.EscUI;
  const { listaPoderes, renderPoderes, estadosDoAssento, aposDesenhar, limparMeusEstados, aoPegarMonte, virarFechada, perguntarNaJogada, opcoesJogada, desarmarPedidos } = window.EscUI;
  const NOME_RARIDADE = { comum: 'Comum', incomum: 'Incomum', raro: 'Raro', epico: 'Épico', mitico: 'Mítico', lendario: 'Lendário', duo: 'Duo', pacto: 'Pacto' };
  // O texto de uma relíquia (o Pacto tem ganho e preço)
  const textoReliquia = (d) => (d.familia === 'pacto' ? `${limpo(d.ganho)}. Preço: ${limpo(d.preco)}.` : limpo(d.efeito));
  const NOME_NAIPE = { '♠': 'Espadas', '♥': 'Copas', '♦': 'Ouros', '♣': 'Paus' };
  const disponivel = () => AppConfig.ENV !== 'prod';

  let run = null;
  let meta = null;
  let estilo = 'casa';
  let rotuloRematch = null;
  /* O modo escolhido (B3): lembrado no aparelho, só por conveniência (sem armazenamento, volta à
     Trilha). Cada modo tem a sua run salva (Escalada.chaveRun). */
  const CHAVE_MODO = 'esc_modo';
  let modo = (() => { try { const m = localStorage.getItem(CHAVE_MODO); return Escalada.MODOS[m] ? m : Escalada.ORDEM_MODOS[0]; } catch (e) { return Escalada.ORDEM_MODOS[0]; } })();
  const guardarModo = () => { try { localStorage.setItem(CHAVE_MODO, modo); } catch (e) { /* só conveniência */ } };
  // A escolha da nova run nos modos com Apostadores (o personagem e a melhoria inicial)
  let apostador = null;
  let melhoriaInicial = null;
  // Uma frase do que cada modo traz (a tabela "Sistema × modo" fica na spec)
  const DESC_MODO = {
    trilha: 'Partidas em sequência: uma melhoria a cada vitória e uma relíquia a cada boss.',
    encosta: 'Você escolhe a mesa de cada partida. Elites, intenções dos bosses, Pactos, truques e um Apostador.',
    cume: 'O mapa do ciclo, com paradas, economia e eventos.'
  };

  /* ---- Armazenamento (uma run por modo; recordes e modos liberados à parte) ---- */
  function lerJSON(chave) { try { return JSON.parse(Store.get(chave) || 'null'); } catch (e) { return null; } }
  // A run que acabou fica guardada à parte só até a tela de fim ser vista
  const chaveFim = () => Escalada.chaveRun(modo) + '_fim';
  function carregar() {
    const r = lerJSON(Escalada.chaveRun(modo));
    const f = lerJSON(chaveFim());
    run = Escalada.validarRun(r) ? r : (Escalada.validarRun(f) && f.fim ? f : null);
    meta = lerJSON(Escalada.CHAVE_META) || Escalada.metaVazia();
  }
  function salvar() {
    if (run && !run.fim) { Store.set(Escalada.chaveRun(modo), JSON.stringify(run)); Store.remove(chaveFim()); }
    else if (run && run.fim) { Store.remove(Escalada.chaveRun(modo)); Store.set(chaveFim(), JSON.stringify(run)); }
    else { Store.remove(Escalada.chaveRun(modo)); Store.remove(chaveFim()); }
    Store.set(Escalada.CHAVE_META, JSON.stringify(meta));
  }
  const emAndamento = () => !!(run && !run.fim);
  /* O objetivo fixado nas árvores (proposta 4): fica na run (run.objetivo), que o núcleo copia
     de partida em partida. Fixar ou desfazer redesenha a run e reabre as árvores. */
  window.EscUI.fixarObjetivo = (id) => {
    if (!emAndamento()) return;
    if (id) run.objetivo = id; else delete run.objetivo;
    const folha = document.querySelector('#esc-arvores .esc-folha');
    const rolagem = folha ? folha.scrollTop : 0; // reabre no mesmo ponto, com o botão à vista
    const foco = id || (document.activeElement && document.activeElement.getAttribute('data-objetivo'));
    salvar(); render('run'); abrirArvores(run);
    const nova = document.querySelector('#esc-arvores .esc-folha');
    if (nova) nova.scrollTop = rolagem;
    const btn = foco && document.querySelector(`#esc-arvores [data-objetivo="${foco}"]`);
    if (btn) btn.focus({ preventScroll: true });
  };
  // A linha do objetivo (na run e na oferta): quanto falta, ou que já pode aparecer
  function linhaObjetivo() {
    const x = run && run.objetivo && Mods.porId(run.objetivo);
    if (!x) return null;
    const faltam = Escalada.faltamParaObjetivo(run);
    const tem = !!run.build[x.id];
    const det = tem ? 'cumprido: já está na sua build'
      : faltam === 0 ? 'pré-requisitos cumpridos: já pode aparecer nas ofertas'
      : `falta${faltam === 1 ? '' : 'm'} ${faltam} ${faltam === 1 ? 'pré-requisito' : 'pré-requisitos'} (${limpo(Mods.textoRequisitos(x.id)).replace(/^Precisa de /, '')})`;
    return el('p', { class: 'esc-objetivo' + (tem || faltam === 0 ? ' pronto' : '') }, icone('i-target'), el('b', {}, `Objetivo: ${x.nome}`), ' · ', det);
  }


  /* ---- Estilos de regras (os mesmos da mesa: prontos e os seus) ------------------- */
  function estilos() {
    const prontos = RULE_PRESETS.map(p => ({ id: p.id, nome: p.name, desc: p.desc, rules: rulesFromOption(p, 1) }));
    const meus = loadMyRules().map(p => ({ id: p.id, nome: '★ ' + p.name, desc: 'Regra própria', rules: rulesFromOption(p, p.rules && p.rules.decks ? p.rules.decks : 1), mine: true }));
    return [...prontos, ...meus];
  }
  const nomeEstilo = (id) => { const e = estilos().find(x => x.id === id); return e ? e.nome : 'Personalizado'; };

  /* ---- Vidas como velas ------------------------------------------------------------ */
  function velas(r) {
    const box = el('span', { class: 'esc-velas', role: 'img', 'aria-label': r.vidas > r.vidasMax ? `${r.vidas} vidas (a ${r.vidas}ª não volta)` : `${r.vidas} de ${r.vidasMax} vidas` });
    for (let i = 0; i < Math.max(r.vidas, r.vidasMax); i++) anexar(box, icone('i-life', 'ico' + (i < r.vidas ? '' : ' apagada')));
    return box;
  }

  /* ---- Tela: início da Escalada ----------------------------------------------------- */
  function renderInicio() {
    const box = document.getElementById('esc-inicio');
    box.textContent = '';
    anexar(box, 
      el('h2', { class: 'esc-titulo' }, 'Escalada'),
      el('p', { class: 'esc-intro' }, 'Partidas seguidas contra bots cada vez mais fortes. Ficar por último custa 1 das 3 vidas. A cada 5 partidas vem um boss, e é preciso escapar antes dele. Cada vitória dá uma melhoria, e cada boss vencido, uma relíquia.')
    );
    if (run && run.fim) { run = null; salvar(); }
    if (emAndamento()) {
      anexar(box, el('div', { class: 'card-box esc-continuar' },
        el('h3', {}, 'Run em andamento'),
        el('p', {}, velas(run), ` Partida ${run.partida} · ${run.pontos} ${run.pontos === 1 ? 'ponto' : 'pontos'} · ${nomeEstilo(run.estilo)}`),
        el('div', { class: 'row gap-6' },
          botao('Continuar', () => showView('run'), 'btn btn-success flex-1', 'i-play'),
          botao('Abandonar', abandonar, 'btn btn-secondary'))
      ));
    }
    // Os modos: tocar num modo jogável escolhe (e mostra a run salva dele, se houver)
    const lib = Escalada.modosLiberados(meta, AppConfig.ENV);
    const modos = el('div', { class: 'esc-modos', role: 'radiogroup', 'aria-label': 'Modo' });
    Escalada.ORDEM_MODOS.forEach((id, i) => {
      const m = Escalada.MODOS[id];
      const jogavel = m.implementado && lib.includes(id);
      const rec = Object.entries(meta.recordes).filter(([k]) => k.startsWith(id + '|')).sort((a, b) => b[1].pontos - a[1].pontos)[0];
      const situacao = jogavel
        ? (rec ? `Recorde: ${rec[1].pontos} pontos, ${rec[1].bossMaisAlto} ${rec[1].bossMaisAlto === 1 ? 'boss' : 'bosses'}` : 'Sem recorde ainda')
        : (!lib.includes(id) ? 'Vença o boss 10 no modo anterior' : 'Em construção');
      anexar(modos, el(jogavel ? 'button' : 'div', {
        type: jogavel ? 'button' : null, role: 'radio', 'aria-checked': String(id === modo), 'aria-disabled': jogavel ? null : 'true',
        class: 'esc-modo' + (jogavel ? ' ativo' : ' trancado') + (id === modo ? ' sel' : ''),
        on: jogavel ? { click: () => { if (modo === id) return; modo = id; guardarModo(); apostador = null; melhoriaInicial = null; carregar(); renderInicio(); } } : null
      }, el('b', {}, `Modo ${ROMANO[i + 1]} · ${m.nome}`), el('small', {}, DESC_MODO[id] || ''), el('small', {}, situacao)));
    });
    anexar(box, el('h3', { class: 'esc-sub' }, 'Modo'), modos);
    if (Escalada.MODOS[modo].apostadores) anexar(box, blocoApostador());

    const lista = el('div', { class: 'esc-estilos', role: 'radiogroup', 'aria-label': 'Estilo de regras' });
    const todos = estilos();
    if (!todos.some(e => e.id === estilo)) estilo = 'casa';
    todos.forEach(e => {
      anexar(lista, el('button', {
        type: 'button', role: 'radio', 'aria-checked': String(e.id === estilo), class: 'esc-estilo' + (e.id === estilo ? ' sel' : ''),
        on: { click: () => { estilo = e.id; renderInicio(); } }
      }, el('b', {}, e.nome), el('small', {}, e.desc)));
    });
    anexar(box, el('h3', { class: 'esc-sub' }, 'Estilo de regras'), lista,
      el('p', { class: 'esc-nota' }, 'O estilo fica fixo até o fim da run. O recorde é separado por estilo.'),
      botao(emAndamento() ? 'Começar outra run' : 'Começar run', comecar, 'btn btn-success w-full esc-comecar', 'i-play'));
  }

  /* A escolha do Apostador e da melhoria inicial (modos com Apostadores, spec 7): os liberados
     escolhem; os trancados dizem como liberar. Começa no 1º liberado e na 1ª melhoria do naipe. */
  function blocoApostador() {
    const box = el('div', { class: 'esc-apostador' });
    const todos = Mods.REGISTRO.filter(x => x.familia === 'apostador');
    const lib = Escalada.apostadoresLiberados(meta, AppConfig.ENV);
    if (!lib.includes(apostador)) apostador = lib[0];
    const iniciais = Escalada.melhoriasIniciais(apostador, (estilos().find(x => x.id === estilo) || estilos()[0]).rules);
    if (!iniciais.includes(melhoriaInicial)) melhoriaInicial = iniciais[0];
    const lista = el('div', { class: 'esc-estilos', role: 'radiogroup', 'aria-label': 'Apostador' });
    todos.forEach(a => {
      const livre = lib.includes(a.id);
      const como = a.liberadoPor ? `Vença o boss 10 com ${Mods.porId(a.liberadoPor).nome}` : '';
      anexar(lista, el(livre ? 'button' : 'div', {
        type: livre ? 'button' : null, role: 'radio', 'aria-checked': String(a.id === apostador), 'aria-disabled': livre ? null : 'true',
        class: 'esc-estilo' + (a.id === apostador ? ' sel' : '') + (livre ? '' : ' trancado'),
        on: livre ? { click: () => { apostador = a.id; melhoriaInicial = null; renderInicio(); } } : null
      }, el('b', {}, `${a.naipe} ${a.nome}`), el('small', {}, livre ? maiuscula(limpo(a.passiva)) + `. Naipe favorito: ${a.naipe}.` : como)));
    });
    const mels = el('div', { class: 'esc-estilos', role: 'radiogroup', 'aria-label': 'Melhoria inicial' });
    iniciais.forEach(id => {
      const it = itemDaBuild(id, 1);
      anexar(mels, el('button', {
        type: 'button', role: 'radio', 'aria-checked': String(id === melhoriaInicial), class: 'esc-estilo' + (id === melhoriaInicial ? ' sel' : ''),
        on: { click: () => { melhoriaInicial = id; renderInicio(); } }
      }, el('b', {}, `${it.naipe} ${it.rotulo}`), el('small', {}, it.texto)));
    });
    return anexar(box, el('h3', { class: 'esc-sub' }, 'Apostador'), lista,
      el('h3', { class: 'esc-sub' }, 'Melhoria inicial'), mels);
  }

  async function comecar() {
    if (emAndamento() && !(await askDialog({ text: 'Começar outra run? A run em andamento será perdida.', ok: 'Começar', danger: true }))) return;
    const e = estilos().find(x => x.id === estilo) || estilos()[0];
    const escolha = Escalada.MODOS[modo].apostadores ? { apostador, melhoriaInicial } : {};
    run = Escalada.novaRun({ modo, estilo: e.id, regras: e.rules, nome: (lobbySlots[0] && lobbySlots[0].name) || 'Você', agora: Date.now(), ...escolha });
    salvar();
    showView('run');
  }
  async function abandonar() {
    if (!(await askDialog({ text: 'Abandonar a run? O progresso dela será perdido (o recorde continua).', ok: 'Abandonar', danger: true }))) return;
    meta = Escalada.registrarFim(meta, run);
    run = null;
    salvar();
    showView('escalada', { replace: true });
  }

  /* ---- Tela: a run --------------------------------------------------------------------- */
  function cabecalhoRun() {
    return el('div', { class: 'esc-cab' },
      velas(run),
      el('span', { class: 'esc-partida' }, Escalada.ehBoss(run.partida) ? `Partida ${run.partida} · boss` : `Partida ${run.partida}`),
      el('span', { class: 'esc-pontos' }, `${run.pontos} ${run.pontos === 1 ? 'ponto' : 'pontos'}`));
  }

  function proximoBoss() {
    const N = Math.ceil(run.partida / 5) * 5;
    const id = Escalada.bossDaPartida(run, N);
    const b = id ? Mods.porId(id) : null;
    if (!b) return null;
    const agora = N === run.partida;
    // Pressão da build (spec 4.2): o boss ganha traços e as ofertas ficam mais raras
    const P = Escalada.pressao(run, N);
    const extra = Math.floor(P / 5);
    return el('div', { class: 'card-box esc-boss' + (agora ? ' agora' : '') },
      el('div', { class: 'esc-boss-nome' }, icone('i-crown'), el('b', {}, b.nome), el('small', {}, agora ? 'agora' : `na partida ${N}`)),
      el('p', {}, limpo(b.regra)),
      el('p', { class: 'esc-nota' }, 'Para vencer, escape antes do boss.'),
      P > 0 ? el('p', { class: 'esc-nota' }, `Sua build está forte (pressão ${P}): ${extra ? `o boss ganha +${extra} ${extra === 1 ? 'traço' : 'traços'}, e ` : ''}as recompensas vêm mais raras.`) : null);
  }

  /* A build como painel compacto (proposta 5 da pesquisa de 2026-12-08): uma linha por naipe,
     cada melhoria com os pontos de nível (●●○) e, nos modos com afinidade, a contagem do naipe.
     Tudo é botão: tocar abre logo abaixo uma ficha curta (o efeito, com as palavras-chave, e
     para que serve); tocar de novo fecha. É a mesma na run, na oferta, nas mesas e no fim. */
  function listaBuild({ nota = true } = {}) {
    const box = el('div', { class: 'esc-build' });
    const ids = Object.keys(run.build);
    if (!ids.length && !run.reliquias.length && !(run.truques || []).length) {
      anexar(box, el('p', { class: 'esc-nota' }, 'Nenhuma melhoria ainda. Vença uma partida para escolher a primeira.'));
      return box;
    }
    const ficha = el('div', { class: 'esc-ficha', hidden: true, 'aria-live': 'polite' });
    ficha.hidden = true; // a propriedade também (o DOM falso da bancada não liga o atributo a ela)
    let aberta = null;
    const abrirFicha = (botaoEl, titulo, linhas) => {
      if (aberta) aberta.setAttribute('aria-expanded', 'false');
      if (aberta === botaoEl) { aberta = null; ficha.hidden = true; return; }
      aberta = botaoEl;
      botaoEl.setAttribute('aria-expanded', 'true');
      ficha.textContent = '';
      anexar(ficha, el('b', {}, titulo), ...linhas.filter(Boolean).map((t, k) => el(k ? 'small' : 'span', {}, ...rico(t))));
      ficha.hidden = false;
    };
    const pips = (n) => el('span', { class: 'esc-pips esc-pips-mini', 'aria-hidden': 'true' }, ...[1, 2, 3].map(k => el('i', { class: k <= n ? 'cheio' : null })));
    // Uma peça da build: botão com o nome (e os pontos, se tiver nível) que abre a ficha
    const peca = (cls, nome, nivel, titulo, linhas, dataId) => {
      const b = el('button', { type: 'button', class: 'esc-item ' + cls, 'aria-expanded': 'false', 'data-id': dataId || null,
        'aria-label': `${nome}${nivel ? `, nível ${ROMANO[nivel]}` : ''}: ver o que faz` }, nome, nivel ? pips(nivel) : null);
      b.addEventListener('click', () => abrirFicha(b, titulo, linhas));
      return b;
    };
    const pilula = (id) => {
      const it = itemDaBuild(id, run.build[id]);
      const semNivel = it.familia === 'lendario' || it.familia === 'duo';
      return peca('rar-' + it.rar, Mods.porId(id).nome, semNivel ? 0 : run.build[id],
        semNivel ? it.rotulo : `${Mods.porId(id).nome} ${ROMANO[run.build[id]]}`, [it.texto, limpo(Mods.explicacao(id))], id);
    };
    // Melhorias e Lendários na linha do naipe; os Duos (dois naipes) numa linha própria
    const perfil = Escalada.MODOS[run.modo];
    const contagem = perfil && perfil.afinidade ? Mods.contarNaipes(run.build, run.reliquias) : null;
    ['♠', '♥', '♦', '♣'].forEach(naipe => {
      const doNaipe = ids.filter(id => Mods.porId(id).naipe === naipe);
      if (!doNaipe.length) return;
      const q = contagem ? contagem[naipe] : 0;
      // tocar abre o balão com o que a afinidade dá (base.js, explicaAfinidade)
      const afin = contagem ? el('button', { type: 'button', class: 'esc-afin' + (Mods.nivelAfinidade(q) ? ' ativa' : ''), ...explicaAfinidade(naipe, q),
        'aria-label': `Afinidade de ${NOME_NAIPE[naipe]}: ${q}. Ver o que ela dá` }, `Afinidade ${q >= 4 ? '4/4' : `${q}/${q >= 2 ? 4 : 2}`}`) : null;
      anexar(box, el('div', { class: 'esc-naipe' }, el('span', { class: 'esc-naipe-sym', 'aria-label': NOME_NAIPE[naipe] }, naipe), ...doNaipe.map(pilula), afin));
    });
    const duos = ids.filter(id => Mods.porId(id).familia === 'duo');
    if (duos.length) anexar(box, el('div', { class: 'esc-naipe' }, el('span', { class: 'esc-naipe-sym esc-naipe-duo' }, 'Duos'), ...duos.map(pilula)));
    if (run.apostador) { // o Apostador da run (B3)
      const a = Mods.porId(run.apostador);
      anexar(box, el('div', { class: 'esc-naipe esc-apostador-linha' }, el('span', { class: 'esc-naipe-sym' }, a.naipe),
        peca('', a.nome, 0, `${a.nome} (Apostador)`, [maiuscula(limpo(a.passiva)) + '.', `Naipe favorito: ${a.naipe}.`]), el('small', {}, ...rico(maiuscula(limpo(a.passiva))))));
    }
    if ((run.truques || []).length) { // os truques guardados (B3)
      anexar(box, el('div', { class: 'esc-naipe esc-truques' }, icone('i-flask'),
        ...run.truques.map(id => { const d = Mods.porId(id); return peca('rar-' + (d.raro ? 'raro' : 'comum'), d.nome, 0, `${d.nome} (truque)`, [maiuscula(limpo(d.efeito)) + '.', 'Use na sua vez, pelo menu ⋯ da mesa.']); })));
    }
    if (run.reliquias.length) {
      anexar(box, el('div', { class: 'esc-naipe' }, icone('i-relic'),
        ...run.reliquias.map(id => { const d = Mods.porId(id); return peca('rar-' + d.raridade, d.nome, 0, d.nome, [maiuscula(textoReliquia(d))], id); })));
    }
    anexar(box, ficha);
    // A mesa aprende os seus truques (spec 2): da partida 11, nas partidas comuns
    const copia = Math.floor(ids.length / 3);
    if (nota && run.partida >= Escalada.COPIA_DESDE && !Escalada.ehBoss(run.partida) && copia > 0) {
      anexar(box, el('p', { class: 'esc-nota' }, `A mesa aprendeu seus truques: nesta partida, cada bot copia ${copia} das suas melhorias.`));
    }
    return box;
  }

  // Uma opção da oferta. Tocar só escolhe (marca); quem confirma é o botão embaixo (blocoOferta)
  /* O texto novo com as palavras que mudaram em dourado (proposta 2 da pesquisa de 2026-12-08:
     "2 → 3 vezes", só o que é novo se destaca). Diferença por palavras (maior subsequência comum).
     Se menos da metade das palavras continua igual, devolve o texto sem destaque. */
  function textoComNovidade(antes, depois) {
    const a = antes.split(/\s+/), b = depois.split(/\s+/);
    const L = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
    for (let x = a.length - 1; x >= 0; x--) for (let y = b.length - 1; y >= 0; y--) L[x][y] = a[x] === b[y] ? L[x + 1][y + 1] + 1 : Math.max(L[x + 1][y], L[x][y + 1]);
    const partes = [];
    let x = 0, y = 0, novo = [];
    const fecha = () => { if (novo.length) { partes.push(el('em', { class: 'esc-novo' }, ...rico(novo.join(' '))), ' '); novo = []; } };
    while (y < b.length) {
      if (x < a.length && a[x] === b[y]) { fecha(); partes.push(...rico(b[y]), ' '); x++; y++; }
      else if (x < a.length && L[x + 1][y] >= L[x][y + 1]) x++;
      else { novo.push(b[y]); y++; }
    }
    fecha();
    // Mudou quase tudo (ex.: Bolso Fundo I → II): o destaque não ajuda; a faixa "+" já resume
    return L[0][0] * 2 < b.length ? rico(depois) : partes;
  }
  // Os selos de ligação com a build (proposta 3): Nova/Sobe, Afinidade, Abre, Rumo a
  function selosDoCartao(o) {
    const nome = (id) => Mods.porId(id).nome;
    // O selo do objetivo fixado vem primeiro (proposta 4)
    const objetivo = Escalada.ajudaObjetivo(run, o) ? [el('span', { class: 'esc-selo esc-selo-objetivo' }, icone('i-target'), 'Objetivo')] : [];
    return objetivo.concat(Escalada.selosDaOferta(run, o).map(s => {
      if (s.tipo === 'novo') return el('span', { class: 'esc-selo esc-selo-novo' }, 'Nova');
      if (s.tipo === 'sobe') return el('span', { class: 'esc-selo esc-selo-sobe' }, `Sobe ${ROMANO[s.de]} → ${ROMANO[s.para]}`);
      if (s.tipo === 'afinidade') return el('span', { class: 'esc-selo esc-selo-afinidade', ...explicaAfinidade(s.naipe, s.qtd) }, `Afinidade ${s.naipe} ${s.qtd}/${s.nivel === 2 ? 4 : 2}`);
      if (s.tipo === 'abre') return el('span', { class: 'esc-selo esc-selo-abre' }, `Abre ${nome(s.id)}`);
      if (s.tipo === 'andar2') return el('span', { class: 'esc-selo esc-selo-andar' }, `Abre o andar 2 de ${s.naipe}`);
      return el('span', { class: 'esc-selo' }, `Rumo a ${nome(s.id)} · falta ${s.faltam}`);
    }));
  }
  // Os pontos de nível (●●○): cheios até o nível oferecido; os que esta escolha acrescenta, em dourado
  const pontosNivel = (o) => el('span', { class: 'esc-niveis', 'aria-hidden': 'true' },
    ...[1, 2, 3].map(n => el('i', { class: n <= (o.evoluir || 0) ? 'cheio' : n <= o.nivel ? 'cheio esc-novo' : '' })));

  /* O cartão em 3 camadas (proposta 1): no topo, naipe grande, nome e nível; depois os selos e a
     linha do efeito; a explicação longa e o "Agora" da evolução ficam no "Como funcionam"
     (.esc-ver-mais, um botão só para a tela toda: botão dentro de botão não vale). */
  function cartaOferta(o, i, tipo, aoTocar) {
    const d = Mods.porId(o.id);
    const it = tipo === 'melhoria' ? itemDaBuild(o.id, o.nivel) : null;
    const pacto = d.familia === 'pacto';
    const texto = it ? it.texto : maiuscula(limpo(pacto ? d.ganho : d.efeito));
    const exp = tipo === 'melhoria' ? Mods.explicacao(o.id) : '';
    // Lendário e Duo (Modo II em diante): sem nível; mostram os pré-requisitos que você cumpriu
    const especial = it && (it.familia === 'lendario' || it.familia === 'duo');
    const melhoria = tipo === 'melhoria' && !especial;
    const bonus = [o.bonusLimpa ? 'bônus de vitória limpa' : o.bonusPrimeiro ? 'bônus de 1º lugar' : '', o.bonusElite ? 'bônus da elite' : o.bonusSangue ? 'Pacto de Sangue' : ''].filter(Boolean);
    const sub = especial ? (it.familia === 'duo' ? `Junta ${d.naipesLista.join(' e ')}` : `Topo da árvore de ${NOME_NAIPE[d.naipe]}`)
      : melhoria ? '' : pacto ? 'Vale até o fim da run, com o preço' : (d.boss ? `Do ${Mods.porId(d.boss).nome}` : 'Geral');
    const linhaSub = [sub, ...bonus].filter(Boolean).join(' · ');
    // Evolução: o que muda em destaque, e o antes/depois (pedido do Eduardo: deixar claro o que é adicionado)
    const evolui = tipo === 'melhoria' && o.evoluir > 0;
    const muda = evolui ? Mods.textoMuda(o.id, o.evoluir, o.nivel) : '';
    const antes = evolui ? limpo(Mods.textoNivel(o.id, o.evoluir)) : '';
    const corpo = evolui
      ? [muda ? el('span', { class: 'esc-oferta-muda' }, icone('i-plus'), el('span', {}, ...rico(muda))) : null,
        el('span', { class: 'esc-oferta-txt' }, el('em', {}, `Com ${ROMANO[o.nivel]}: `), ...textoComNovidade(antes, texto)),
        el('span', { class: 'esc-oferta-antes esc-mais' }, el('em', {}, `Agora (${ROMANO[o.evoluir]}): `), ...rico(antes)),
        exp ? el('span', { class: 'esc-oferta-exp esc-mais' }, ...rico(exp)) : null]
      : [el('span', { class: 'esc-oferta-txt' }, ...rico(texto)), exp ? el('span', { class: 'esc-oferta-exp esc-mais' }, ...rico(exp)) : null,
        pacto ? el('span', { class: 'esc-oferta-preco' }, el('em', {}, 'Preço: '), maiuscula(limpo(d.preco))) : null,
        especial && it.requisitos ? el('span', { class: 'esc-oferta-req' }, icone('i-check'), el('span', {}, it.requisitos.replace(/^Precisa de/, 'Você cumpriu:'))) : null];
    const selos = tipo === 'melhoria' ? selosDoCartao(o) : [];
    const naipe = it ? it.naipe : d.naipe || '';
    const vermelho = naipe === '♥' || naipe === '♦';
    return el('button', { type: 'button', class: 'esc-oferta rar-' + o.raridade + (evolui ? ' esc-evolui' : ''), style: { '--i': i }, 'aria-pressed': 'false', 'data-id': o.id, on: { click: () => aoTocar(i) },
      'aria-label': evolui ? `${d.nome}, evoluir do nível ${ROMANO[o.evoluir]} para ${ROMANO[o.nivel]}. ${muda}. Com ${ROMANO[o.nivel]}: ${texto}`
        : melhoria ? `${d.nome}, ${o.evoluir ? '' : 'nova, '}nível ${ROMANO[o.nivel]}. ${texto}` : null },
      el('span', { class: 'esc-oferta-topo' },
        naipe ? el('span', { class: 'esc-oferta-naipe' + (vermelho ? ' vermelho' : '') + (naipe.length > 2 ? ' duo' : ''), 'aria-hidden': 'true' }, naipe) : null,
        el('span', { class: 'esc-oferta-nome' },
          el('span', { class: 'esc-rar' }, NOME_RARIDADE[o.raridade] || ''),
          el('b', {}, d.nome)),
        melhoria ? pontosNivel(o) : null),
      linhaSub ? el('small', {}, linhaSub) : null,
      selos.length ? el('span', { class: 'esc-selos' }, ...selos) : null,
      ...corpo);
  }


  /* Oferta (melhoria ou relíquia): as opções, as suas melhorias ativas (para comparar) e,
     embaixo, Confirmar e Pular. Tocar numa opção só a marca; vale ao confirmar (pedido do
     Eduardo, 2026-12-02: antes o toque já escolhia, sem chance de rever). */
  /* Cálice (pedido do Eduardo): ao marcar uma opção, a linha embaixo diz qual sobe junto, e o
     cartão dela ganha o selo "Sobe junto"; depois de confirmar, um aviso curto diz o que subiu. */
  const CHAVE_DETALHES = 'esc_oferta_detalhes';
  const nomeNivel = (id, n) => `${Mods.porId(id).nome} ${ROMANO[Math.min(3, n)]}`;
  function blocoOferta(box, titulo, intro, opcoes, tipo, oferta = null) {
    let marcada = null;
    const calice = !!(oferta && oferta.tipo === 'calice');
    const novas = calice && !!oferta.novas; // outras melhorias (as suas no III): a de baixo entra junto
    const aplicar = (i) => {
      const o = i == null ? null : opcoes[i];
      const junto = calice ? Escalada.juntoDoCalice(oferta, o) : null;
      run = tipo === 'melhoria' ? Escalada.escolherMelhoria(run, i) : Escalada.escolherReliquia(run, i);
      salvar();
      render('run');
      if (junto) showInfoToast(novas ? `Entraram: ${nomeNivel(o.id, o.nivel)} e, junto, ${nomeNivel(junto.id, junto.nivel)}.`
        : `Subiram: ${nomeNivel(o.id, o.nivel)} e, junto, ${nomeNivel(junto.id, junto.evoluir + 1)}.`);
    };
    const linhaJunto = calice && opcoes.length > 1 ? el('p', { class: 'esc-junto', 'aria-live': 'polite' }, novas ? 'Toque numa melhoria para ver qual entra junto.' : 'Toque numa melhoria para ver qual sobe junto.') : null;
    const confirmar = botao('Escolha uma opção', () => { if (marcada != null) aplicar(marcada); }, 'btn btn-success w-full esc-confirmar', 'i-check');
    confirmar.disabled = true;
    const lista = el('div', { class: 'esc-ofertas' + (novas ? ' esc-novas' : ''), role: 'group', 'aria-label': tipo === 'melhoria' ? 'Melhorias oferecidas' : 'Relíquias oferecidas' });
    const marcar = (i) => {
      marcada = i;
      [...lista.children].forEach((c, k) => { c.classList.toggle('esc-marcada', k === i); c.setAttribute('aria-pressed', String(k === i)); });
      const d = Mods.porId(opcoes[i].id);
      confirmar.disabled = false;
      confirmar.lastChild.textContent = `Confirmar: ${d.nome}`;
      // a pílula dela na sua build acende (proposta 2): mostra o que sobe
      pilulas.forEach(p => p.classList.toggle('esc-acende', p.getAttribute('data-id') === opcoes[i].id));
      if (linhaJunto) {
        const j = Escalada.juntoDoCalice(oferta, opcoes[i]);
        [...lista.children].forEach((c, k) => c.classList.toggle('esc-sobe-junto', !!j && opcoes[k] === j));
        linhaJunto.textContent = !j ? '' : novas ? `Entra junto: ${nomeNivel(j.id, j.nivel)}`
          : `Sobe junto: ${Mods.porId(j.id).nome} ${ROMANO[j.evoluir]} → ${ROMANO[Math.min(3, j.evoluir + 1)]}`;
      }
    };
    opcoes.forEach((x, i) => anexar(lista, cartaOferta(x, i, tipo, marcar)));
    const temBuild = Object.keys(run.build).length || run.reliquias.length;
    const buildBox = temBuild ? listaBuild({ nota: false }) : null;
    // as pílulas da build (percorre os filhos: vale também na bancada de testes, sem querySelectorAll)
    const pilulas = [];
    const juntar = (e) => [...(e.children || [])].forEach(f => { if (f && f.nodeType === 1) { if (f.getAttribute('data-id')) pilulas.push(f); juntar(f); } });
    if (buildBox) juntar(buildBox);
    // "Como funcionam": mostra ou esconde a explicação longa de todos os cartões (fica lembrado)
    const temMais = !!lista.querySelector('.esc-mais');
    // As palavras-chave destes cartões (proposta 7), explicadas junto com o "Como funcionam"
    const textosDe = (o) => { const d = Mods.porId(o.id); return tipo === 'melhoria'
      ? [Mods.textoNivel(o.id, o.nivel), o.evoluir ? Mods.textoNivel(o.id, o.evoluir) : '', o.evoluir ? Mods.textoMuda(o.id, o.evoluir, o.nivel) : '', Mods.explicacao(o.id)].join(' ')
      : textoReliquia(d); };
    const gloss = glossario(palavrasEm(...opcoes.map(textosDe)));
    const glossBox = gloss ? el('div', { class: 'esc-oferta-gloss', hidden: true }, el('h3', { class: 'esc-sub' }, 'Palavras-chave'), gloss) : null;
    const verMais = temMais ? botao('Como funcionam', () => {
      const aberto = !lista.classList.contains('esc-abertas');
      lista.classList.toggle('esc-abertas', aberto);
      if (glossBox) glossBox.hidden = !aberto;
      verMais.setAttribute('aria-expanded', String(aberto));
      verMais.lastChild.textContent = aberto ? 'Esconder detalhes' : 'Como funcionam';
      try { localStorage.setItem(CHAVE_DETALHES, aberto ? '1' : '0'); } catch (e) { /* só conveniência */ }
    }, 'esc-ver-mais', 'i-book') : null;
    if (verMais) {
      let aberto = false;
      try { aberto = localStorage.getItem(CHAVE_DETALHES) === '1'; } catch (e) { /* só conveniência */ }
      lista.classList.toggle('esc-abertas', aberto);
      if (glossBox) glossBox.hidden = !aberto;
      verMais.setAttribute('aria-expanded', String(aberto));
      verMais.lastChild.textContent = aberto ? 'Esconder detalhes' : 'Como funcionam';
    }
    anexar(box, el('h2', { class: 'esc-titulo' }, titulo), el('p', { class: 'esc-intro' }, intro), verMais, lista, verMais ? glossBox : null, linhaJunto,
      temBuild ? el('h3', { class: 'esc-sub' }, 'Suas melhorias ativas') : null,
      buildBox, tipo === 'melhoria' ? linhaObjetivo() : null,
      el('div', { class: 'esc-oferta-rodape' },
        opcoes.length ? confirmar : null,
        botao('Pular', () => aplicar(null), 'btn btn-secondary w-full')));
  }

  function renderRun() {
    const box = document.getElementById('esc-run');
    box.textContent = '';
    if (!run) { showView('escalada', { replace: true }); return; }
    if (run.fim) { renderFim(box); return; }
    anexar(box, cabecalhoRun());
    if (run.ofertaReliquias) {
      const o = run.ofertaReliquias;
      blocoOferta(box, `${Mods.porId(o.boss) ? Mods.porId(o.boss).nome : 'O boss'} foi vencido!`,
        'Escolha 1 relíquia. Elas são mais fortes que as melhorias e valem até o fim da run.', o.opcoes, 'reliquia');
      return;
    }
    if (run.oferta) {
      const o = run.oferta;
      // A oferta vem da mesa (Encosta): do Cálice, da elite, de um naipe; ou a aberta
      const titulo = o.tipo === 'calice' ? 'Mesa do Cálice' : o.tipo === 'elite' ? 'Você venceu a elite!' : 'Você escapou!';
      const intro = !o.opcoes.length ? 'Todas as melhorias já estão no nível III.'
        : o.novas ? 'Suas melhorias já estão todas no nível III. Escolha 1 entre estas outras; a de nível mais baixo entre as demais entra junto.'
        : o.semDoNaipe ? `Suas melhorias de ${NOME_NAIPE[o.semDoNaipe]} já estão todas no III: escolha 1 melhoria de qualquer naipe.`
        : o.tipo === 'calice' ? 'Escolha 1 melhoria sua para subir um nível.' + (o.opcoes.length > 2 ? ' A de nível mais baixo entre as outras duas sobe junto.' : o.opcoes.length === 2 ? ' A outra sobe junto.' : '')
          : o.tipo === 'elite' ? 'Escolha 1 melhoria. Cada opção vem com +1 raridade.'
            : o.naipe ? `Escolha 1 melhoria de ${NOME_NAIPE[o.naipe]}.` : 'Escolha 1 melhoria.';
      blocoOferta(box, titulo, intro, o.opcoes, 'melhoria', o);
      return;
    }
    // Encosta: depois da recompensa, a mesa da próxima partida
    if (run.portas) {
      // a sua build embaixo das mesas, para ajudar na escolha (pedido do Eduardo, 2026-12-08)
      const suaBuild = el('div', { class: 'esc-portas-build' }, el('h3', { class: 'esc-sub' }, 'Sua build'), listaBuild({ nota: false }));
      blocoPortas(box, run, (i) => { run = Escalada.escolherPorta(run, i); salvar(); render('run'); }, suaBuild);
      return;
    }
    const boss = Escalada.ehBoss(run.partida) ? Mods.porId(Escalada.bossDaPartida(run, run.partida)) : null;
    const inicio = run.partida === 1 && !run.historico.length; // início de toda run: convite opcional
    anexar(box,
      inicio ? conviteInicio(run) : null,
      proximaMesa(run),
      proximoBoss() || el('span'),
      el('h3', { class: 'esc-sub' }, 'Sua build'), listaBuild(), linhaObjetivo(),
      inicio ? null : botao('Ver as árvores de poderes', () => abrirArvores(run), 'btn btn-secondary w-full esc-ver-arvores', 'i-book'),
      Object.keys(run.build).length || run.reliquias.length ? el('details', { class: 'esc-detalhes' }, el('summary', {}, 'Como funciona cada poder'), listaPoderes(run)) : null,
      botao(boss ? `Enfrentar ${boss.nome}` : `Jogar partida ${run.partida}`, jogar, 'btn btn-success w-full esc-comecar', 'i-play'),
      el('div', { class: 'row gap-6 esc-rodape' },
        botao('Início', () => showView('home'), 'btn btn-secondary flex-1', 'i-back'),
        botao('Abandonar run', abandonar, 'btn btn-secondary flex-1')));
  }

  function renderFim(box) {
    const chave = `${run.modo}|${run.estilo}`;
    const rec = meta.recordes[chave];
    const novo = rec && rec.semente === run.semente;
    anexar(box, el('h2', { class: 'esc-titulo' }, 'Fim da run'),
      el('p', { class: 'esc-intro' }, `Você chegou à partida ${run.partida} com ${run.pontos} ${run.pontos === 1 ? 'ponto' : 'pontos'} e venceu ${run.bossesVencidos} ${run.bossesVencidos === 1 ? 'boss' : 'bosses'}.`),
      novo ? el('p', { class: 'esc-recorde' }, icone('i-trophy'), ' Novo recorde no estilo ' + nomeEstilo(run.estilo) + '!') : null,
      el('h3', { class: 'esc-sub' }, 'Build final'), listaBuild(),
      el('div', { class: 'row gap-6 esc-rodape' },
        botao('Nova run', () => { run = null; salvar(); showView('escalada', { replace: true }); }, 'btn btn-success flex-1', 'i-play'),
        botao('Início', () => { run = null; salvar(); showView('home'); }, 'btn btn-secondary flex-1')));
  }

  function render(nome) {
    carregar();
    if (nome === 'run') renderRun();
    else renderInicio();
  }

  /* ---- Partida ---------------------------------------------------------------------------- */
  function jogar() {
    if (!run || run.fim || run.oferta || run.ofertaReliquias || run.portas) return;
    // partida só com este aparelho como dono da mesa e fora de uma sala aberta (igual ao "Jogar contra bots")
    if (!garantirModoLocal() || avisarSalaAberta()) return;
    desarmarPedidos();
    fecharArvores(); // a folha das árvores não fica aberta por baixo da mesa
    const m = Escalada.montarPartida(run, { euId: myPlayerId, avatarEu: lobbySlots[0] && lobbySlots[0].avatar });
    startNewMatch(false, 'escalada', { rules: m.rules, slots: m.slots, seed: m.seed, escalada: m.escalada });
  }

  /* Fim da partida (o modal de fim): o resultado vai para a run NESSA hora, e o texto conta o
     que aconteceu. Antes ia só no "Continuar", e recarregar a página no fim fazia a run repetir
     a partida (teste jogado, A4). Pode ser chamado de novo (cada desenho do modal): aplica uma vez. */
  function textoFim(G) {
    aplicarResultado(G);
    if (!run || !run.historico.length) return '';
    const h = run.historico[run.historico.length - 1];
    if (run.fim) return 'Sem vidas: a run acabou.';
    const limpa = h.limpa ? 'Vitória limpa! Ninguém tirou uma carta da mesa: +2 pontos e ' : '';
    const truqueBoss = h.truque ? ` Caiu um truque: ${Mods.porId(h.truque).nome}.` : '';
    if (G.boss) return h.venceu ? (limpa ? limpa + 'uma relíquia Mítica garantida. Recupera 1 vida.' : 'Você escapou antes do boss! Recupera 1 vida e escolhe uma relíquia.') + truqueBoss : 'O boss escapou antes de você: perdeu 1 vida. Ele espera você de novo.';
    const folego = h.folego ? ' O Fôlego Longo devolveu 1 vida.' : ''; // II e III: 25% ao escapar em 1º
    if (!h.venceu) return 'Você ficou por último e perdeu 1 vida.';
    // Encosta: a recompensa é a da mesa escolhida
    const p = h.porta;
    const ganho = h.mesaDoFolego ? (h.limpa ? 'Vitória limpa! Ninguém tirou uma carta da mesa: +2 pontos. ' : 'Você escapou! ') + 'A Mesa do Fôlego devolveu 1 vida.'
      : run.oferta && run.oferta.novas ? (limpa ? limpa + 'o Cálice oferece outras melhorias (as suas já estão no III).' : 'Você escapou! Suas melhorias já estão no III: escolha uma entre outras; mais uma entra junto.')
      : p && p.tipo === 'calice' ? (limpa ? limpa + 'a evolução sobe mais um nível.' : 'Você escapou! Escolha uma melhoria para subir de nível; outra sobe junto.')
        : p && p.tipo === 'elite' ? (limpa ? limpa + 'as melhorias sobem ainda mais.' : 'Você venceu a elite! Escolha uma melhoria com +1 raridade.')
          : (limpa ? limpa + 'as 3 melhorias sobem um nível.' : p && p.tipo === 'naipe' ? `Você escapou! Escolha uma melhoria de ${NOME_NAIPE[p.naipe]}.` : 'Você escapou! Escolha uma melhoria.');
    const truque = h.truque ? ` Caiu um truque: ${Mods.porId(h.truque).nome}.` : '';
    return ganho + folego + truque;
  }
  // Vitória limpa: o motor marca no momento em que você escapa
  const limpaDe = (G) => !!(G && G.vitoriaLimpa && G.vitoriaLimpa[myPlayerId]);
  function botaoFim(G) {
    const b = document.getElementById('btn-rematch');
    if (rotuloRematch == null) rotuloRematch = b.innerHTML;
    if (G.mode === 'escalada') b.textContent = 'Continuar';
    else if (b.textContent === 'Continuar') b.innerHTML = rotuloRematch;
  }
  /* Aplica o resultado da partida à run, uma vez só. Vale para qualquer saída da mesa:
     "Continuar", voltar ao início e sair no meio (que conta como ficar por último),
     para que sair não seja um jeito de escapar da perda de vida. */
  function aplicarResultado(G) {
    if (!G || G.mode !== 'escalada' || G.escaladaAplicada) return false;
    carregar();
    if (!emAndamento()) return false;
    G.escaladaAplicada = true;
    const eu = (G.players || []).find(p => p.id === myPlayerId);
    const usados = eu && eu.truquesUsados ? { truquesUsados: eu.truquesUsados.slice() } : {}; // os truques gastos saem da run
    const fim = G.phase === 'GAMEOVER'
      ? { escapeOrder: G.escapeOrder || [], loserId: G.loserId, limpa: limpaDe(G), ...usados }
      : { escapeOrder: (G.escapeOrder || []).filter(id => id !== myPlayerId), loserId: myPlayerId, ...usados };
    run = Escalada.resultado(run, fim, myPlayerId);
    if (run.fim) meta = Escalada.registrarFim(meta, run);
    salvar();
    return true;
  }
  // Saindo da mesa (js/jogo/, returnToLobbyScreen): se era da Escalada, aplica (se ainda não foi,
  // no fim da partida) e devolve true para voltar à tela da run
  function aoSairDaMesa(G) {
    if (!G || G.mode !== 'escalada') return false;
    if (G.phase !== 'GAMEOVER' && G.phase !== 'PLAY' && G.phase !== 'SWAP' && G.phase !== 'SPEED_TIE') return false;
    return aplicarResultado(G) || !!G.escaladaAplicada;
  }
  // "Continuar" no fim da partida
  function continuar() {
    returnToLobbyScreen(); // aplica o resultado (aoSairDaMesa) e volta para o lobby
    showView('run', { replace: true });
  }


  /* ---- Início ----------------------------------------------------------------------------- */
  function iniciar() {
    const b = document.getElementById('btn-escalada');
    if (!b || !disponivel()) return;
    b.hidden = false;
    b.addEventListener('click', () => { SoundEngine.init(); showView('escalada'); });
  }
  iniciar();

  // A run atual para a aba Poderes e as peças da mesa (carrega do armazenamento na 1ª vez)
  const runAtual = () => { if (!run) carregar(); return run; };

  // API que o jogo (js/jogo/) usa. A aba Poderes e as peças da mesa recebem a run daqui.
  window.EscaladaTela = {
    render, jogar, textoFim, botaoFim, continuar, aoSairDaMesa, estadosDoAssento, limparMeusEstados,
    aoPegarMonte, virarFechada, perguntarNaJogada, opcoesJogada,
    aposDesenhar: (G, me) => aposDesenhar(G, me, runAtual()),
    renderPoderes: (alvo) => renderPoderes(alvo, runAtual()),
    // O modo da tela (as cenas de teste usam; a pessoa escolhe tocando no modo). Não guarda a escolha.
    escolherModo: (id) => { if (Escalada.MODOS[id]) { modo = id; run = null; } }
  };
})();
