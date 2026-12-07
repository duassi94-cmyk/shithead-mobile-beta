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
  const { MODO, ROMANO, limpo, el, anexar, icone, botao, maiuscula, itemDaBuild } = window.EscUI;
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

  /* ---- Armazenamento (uma run por modo; recordes e modos liberados à parte) ---- */
  function lerJSON(chave) { try { return JSON.parse(Store.get(chave) || 'null'); } catch (e) { return null; } }
  // A run que acabou fica guardada à parte só até a tela de fim ser vista
  const chaveFim = () => Escalada.chaveRun(MODO) + '_fim';
  function carregar() {
    const r = lerJSON(Escalada.chaveRun(MODO));
    const f = lerJSON(chaveFim());
    run = Escalada.validarRun(r) ? r : (Escalada.validarRun(f) && f.fim ? f : null);
    meta = lerJSON(Escalada.CHAVE_META) || Escalada.metaVazia();
  }
  function salvar() {
    if (run && !run.fim) { Store.set(Escalada.chaveRun(MODO), JSON.stringify(run)); Store.remove(chaveFim()); }
    else if (run && run.fim) { Store.remove(Escalada.chaveRun(MODO)); Store.set(chaveFim(), JSON.stringify(run)); }
    else { Store.remove(Escalada.chaveRun(MODO)); Store.remove(chaveFim()); }
    Store.set(Escalada.CHAVE_META, JSON.stringify(meta));
  }
  const emAndamento = () => !!(run && !run.fim);


  /* ---- Estilos de regras (os mesmos da mesa: prontos e os seus) ------------------- */
  function estilos() {
    const prontos = RULE_PRESETS.map(p => ({ id: p.id, nome: p.name, desc: p.desc, rules: rulesFromOption(p, 1) }));
    const meus = loadMyRules().map(p => ({ id: p.id, nome: '★ ' + p.name, desc: 'Regra própria', rules: rulesFromOption(p, p.rules && p.rules.decks ? p.rules.decks : 1), mine: true }));
    return [...prontos, ...meus];
  }
  const nomeEstilo = (id) => { const e = estilos().find(x => x.id === id); return e ? e.nome : 'Personalizado'; };

  /* ---- Vidas como velas ------------------------------------------------------------ */
  function velas(r) {
    const box = el('span', { class: 'esc-velas', role: 'img', 'aria-label': `${r.vidas} de ${r.vidasMax} vidas` });
    for (let i = 0; i < r.vidasMax; i++) anexar(box, icone('i-life', 'ico' + (i < r.vidas ? '' : ' apagada')));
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
    const lib = Escalada.modosLiberados(meta, AppConfig.ENV);
    const modos = el('div', { class: 'esc-modos', role: 'list' });
    Escalada.ORDEM_MODOS.forEach((id, i) => {
      const m = Escalada.MODOS[id];
      const pronto = m.implementado;
      const rec = Object.entries(meta.recordes).filter(([k]) => k.startsWith(id + '|')).sort((a, b) => b[1].pontos - a[1].pontos)[0];
      anexar(modos, el('div', { class: 'esc-modo' + (pronto ? ' ativo' : ' trancado'), role: 'listitem' },
        el('b', {}, `Modo ${ROMANO[i + 1]} · ${m.nome}`),
        el('small', {}, pronto
          ? (rec ? `Recorde: ${rec[1].pontos} pontos, ${rec[1].bossMaisAlto} ${rec[1].bossMaisAlto === 1 ? 'boss' : 'bosses'}` : 'Sem recorde ainda')
          : (lib.includes(id) ? 'Em construção' : 'Vença o boss 10 no modo anterior'))));
    });
    anexar(box, el('h3', { class: 'esc-sub' }, 'Modo'), modos);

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

  async function comecar() {
    if (emAndamento() && !(await askDialog({ text: 'Começar outra run? A run em andamento será perdida.', ok: 'Começar', danger: true }))) return;
    const e = estilos().find(x => x.id === estilo) || estilos()[0];
    run = Escalada.novaRun({ modo: MODO, estilo: e.id, regras: e.rules, nome: (lobbySlots[0] && lobbySlots[0].name) || 'Você', agora: Date.now() });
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

  function listaBuild({ nota = true } = {}) {
    const box = el('div', { class: 'esc-build' });
    const ids = Object.keys(run.build);
    if (!ids.length && !run.reliquias.length && !(run.truques || []).length) {
      anexar(box, el('p', { class: 'esc-nota' }, 'Nenhuma melhoria ainda. Vença uma partida para escolher a primeira.'));
      return box;
    }
    // Melhorias e Lendários na linha do naipe; os Duos (dois naipes) numa linha própria
    const pilula = (id) => { const it = itemDaBuild(id, run.build[id]); return el('span', { class: 'esc-item rar-' + it.rar, title: it.texto }, it.rotulo); };
    ['♠', '♥', '♦', '♣'].forEach(naipe => {
      const doNaipe = ids.filter(id => Mods.porId(id).naipe === naipe);
      if (!doNaipe.length) return;
      anexar(box, el('div', { class: 'esc-naipe' }, el('span', { class: 'esc-naipe-sym', 'aria-label': NOME_NAIPE[naipe] }, naipe), ...doNaipe.map(pilula)));
    });
    const duos = ids.filter(id => Mods.porId(id).familia === 'duo');
    if (duos.length) anexar(box, el('div', { class: 'esc-naipe' }, el('span', { class: 'esc-naipe-sym esc-naipe-duo' }, 'Duos'), ...duos.map(pilula)));
    if ((run.truques || []).length) { // os truques guardados (B3)
      anexar(box, el('div', { class: 'esc-naipe esc-truques' }, icone('i-flask'),
        ...run.truques.map(id => { const d = Mods.porId(id); return el('span', { class: 'esc-item rar-' + (d.raro ? 'raro' : 'comum'), title: limpo(d.efeito) }, d.nome); })));
    }
    if (run.reliquias.length) {
      anexar(box, el('div', { class: 'esc-naipe' }, icone('i-relic'),
        ...run.reliquias.map(id => { const d = Mods.porId(id); return el('span', { class: 'esc-item rar-' + d.raridade, title: textoReliquia(d) }, d.nome); })));
    }
    // A mesa aprende os seus truques (spec 2): da partida 11, nas partidas comuns
    const copia = Math.floor(ids.length / 3);
    if (nota && run.partida >= Escalada.COPIA_DESDE && !Escalada.ehBoss(run.partida) && copia > 0) {
      anexar(box, el('p', { class: 'esc-nota' }, `A mesa aprendeu seus truques: nesta partida, cada bot copia ${copia} das suas melhorias.`));
    }
    return box;
  }

  // Uma opção da oferta. Tocar só escolhe (marca); quem confirma é o botão embaixo (blocoOferta)
  function cartaOferta(o, i, tipo, aoTocar) {
    const d = Mods.porId(o.id);
    const it = tipo === 'melhoria' ? itemDaBuild(o.id, o.nivel) : null;
    const pacto = d.familia === 'pacto';
    const texto = it ? it.texto : maiuscula(limpo(pacto ? d.ganho : d.efeito));
    const exp = tipo === 'melhoria' ? Mods.explicacao(o.id) : '';
    // Lendário e Duo (Modo II em diante): sem nível; mostram os pré-requisitos que você cumpriu
    const especial = it && (it.familia === 'lendario' || it.familia === 'duo');
    const sub = especial ? (it.familia === 'duo' ? `Junta ${d.naipesLista.join(' e ')}` : `Topo da árvore de ${NOME_NAIPE[d.naipe]}`)
      : tipo === 'melhoria'
        ? (o.evoluir ? `Evoluir ${ROMANO[o.evoluir]} → ${ROMANO[o.nivel]}` : `Nova · nível ${ROMANO[o.nivel]}`)
        : pacto ? 'Vale até o fim da run, com o preço' : (d.boss ? `Do ${Mods.porId(d.boss).nome}` : 'Geral');
    // Evolução: o que muda em destaque, e o antes/depois (pedido do Eduardo: deixar claro o que é adicionado)
    const evolui = tipo === 'melhoria' && o.evoluir > 0;
    const muda = evolui ? Mods.textoMuda(o.id, o.evoluir, o.nivel) : '';
    const corpo = evolui
      ? [muda ? el('span', { class: 'esc-oferta-muda' }, icone('i-plus'), el('span', {}, muda)) : null,
        el('span', { class: 'esc-oferta-antes' }, el('em', {}, `Agora (${ROMANO[o.evoluir]}): `), limpo(Mods.textoNivel(o.id, o.evoluir))),
        el('span', { class: 'esc-oferta-txt' }, el('em', {}, `Com ${ROMANO[o.nivel]}: `), texto)]
      : [el('span', { class: 'esc-oferta-txt' }, texto), exp ? el('span', { class: 'esc-oferta-exp' }, exp) : null,
        pacto ? el('span', { class: 'esc-oferta-preco' }, el('em', {}, 'Preço: '), maiuscula(limpo(d.preco))) : null,
        especial && it.requisitos ? el('span', { class: 'esc-oferta-req' }, icone('i-check'), el('span', {}, it.requisitos.replace(/^Precisa de/, 'Você cumpriu:'))) : null];
    return el('button', { type: 'button', class: 'esc-oferta rar-' + o.raridade + (evolui ? ' esc-evolui' : ''), style: { '--i': i }, 'aria-pressed': 'false', on: { click: () => aoTocar(i) },
      'aria-label': evolui ? `${d.nome}, evoluir do nível ${ROMANO[o.evoluir]} para ${ROMANO[o.nivel]}. ${muda}. Com ${ROMANO[o.nivel]}: ${texto}` : null },
      el('span', { class: 'esc-rar' }, NOME_RARIDADE[o.raridade] || ''),
      el('b', {}, it ? `${it.naipe} ${d.nome}` : d.nome),
      el('small', {}, sub + (o.bonusLimpa ? ' · bônus de vitória limpa' : o.bonusPrimeiro ? ' · bônus de 1º lugar' : '') + (o.bonusElite ? ' · bônus da elite' : o.bonusSangue ? ' · Pacto de Sangue' : '')),
      ...corpo);
  }


  /* Oferta (melhoria ou relíquia): as opções, as suas melhorias ativas (para comparar) e,
     embaixo, Confirmar e Pular. Tocar numa opção só a marca; vale ao confirmar (pedido do
     Eduardo, 2026-12-02: antes o toque já escolhia, sem chance de rever). */
  function blocoOferta(box, titulo, intro, opcoes, tipo) {
    let marcada = null;
    const aplicar = (i) => {
      run = tipo === 'melhoria' ? Escalada.escolherMelhoria(run, i) : Escalada.escolherReliquia(run, i);
      salvar();
      render('run');
    };
    const confirmar = botao('Escolha uma opção', () => { if (marcada != null) aplicar(marcada); }, 'btn btn-success w-full esc-confirmar', 'i-check');
    confirmar.disabled = true;
    const lista = el('div', { class: 'esc-ofertas', role: 'group', 'aria-label': tipo === 'melhoria' ? 'Melhorias oferecidas' : 'Relíquias oferecidas' });
    const marcar = (i) => {
      marcada = i;
      [...lista.children].forEach((c, k) => { c.classList.toggle('esc-marcada', k === i); c.setAttribute('aria-pressed', String(k === i)); });
      const d = Mods.porId(opcoes[i].id);
      confirmar.disabled = false;
      confirmar.lastChild.textContent = `Confirmar: ${d.nome}`;
    };
    opcoes.forEach((x, i) => anexar(lista, cartaOferta(x, i, tipo, marcar)));
    const temBuild = Object.keys(run.build).length || run.reliquias.length;
    anexar(box, el('h2', { class: 'esc-titulo' }, titulo), el('p', { class: 'esc-intro' }, intro), lista,
      temBuild ? el('h3', { class: 'esc-sub' }, 'Suas melhorias ativas') : null,
      temBuild ? listaBuild({ nota: false }) : null,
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
        : o.tipo === 'calice' ? 'Escolha 1 melhoria sua para subir um nível.'
          : o.tipo === 'elite' ? 'Escolha 1 melhoria. Cada opção vem com +1 raridade.'
            : o.naipe ? `Escolha 1 melhoria de ${NOME_NAIPE[o.naipe]}.` : 'Escolha 1 melhoria.';
      blocoOferta(box, titulo, intro, o.opcoes, 'melhoria');
      return;
    }
    // Encosta: depois da recompensa, a mesa da próxima partida
    if (run.portas) {
      blocoPortas(box, run, (i) => { run = Escalada.escolherPorta(run, i); salvar(); render('run'); });
      return;
    }
    const boss = Escalada.ehBoss(run.partida) ? Mods.porId(Escalada.bossDaPartida(run, run.partida)) : null;
    const inicio = run.partida === 1 && !run.historico.length; // início de toda run: convite opcional
    anexar(box,
      inicio ? conviteInicio(run) : null,
      proximaMesa(run),
      proximoBoss() || el('span'),
      el('h3', { class: 'esc-sub' }, 'Sua build'), listaBuild(),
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
      : p && p.tipo === 'calice' ? (limpa ? limpa + 'a evolução sobe mais um nível.' : 'Você escapou! Escolha uma melhoria para subir de nível.')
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
    renderPoderes: (alvo) => renderPoderes(alvo, runAtual())
  };
})();
