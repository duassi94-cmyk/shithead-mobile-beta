'use strict';
/* ==========================================================================
   TELAS DO MODO ESCALADA (só no beta e no computador local)
   Script clássico carregado depois do game.js (js/ponte.js): usa as funções
   dele (startNewMatch, showView, askDialog, returnToLobbyScreen, regras salvas).
   A regra da run mora em js/nucleo/escalada/run.js (pura); aqui só tela e armazenamento.
   Spec: docs/modo-escalada-mvp.md, seção 10.5. Padrões de interface: docs/redesenho-ui.md, seção 6.
   ========================================================================== */
window.EscaladaTela = (() => {
  const MODO = 'trilha'; // Modo I; Encosta e Cume entram nos marcos B e C
  const NOME_VALOR = (v) => ({ 11: 'J', 12: 'Q', 13: 'K', 14: 'A', 15: '2' }[v] || String(v));
  const ROMANO = ['', 'I', 'II', 'III'];
  const NOME_RARIDADE = { comum: 'Comum', incomum: 'Incomum', raro: 'Raro', epico: 'Épico', mitico: 'Mítico', lendario: 'Lendário', duo: 'Duo' };
  const NOME_NAIPE = { '♠': 'Espadas', '♥': 'Copas', '♦': 'Ouros', '♣': 'Paus' };
  const ICONE_ESTADO = { marcado: 'i-target', gelado: 'i-frost', desfalcado: 'i-cut', sobrecarregado: 'i-anchor' };
  const disponivel = () => AppConfig.ENV !== 'prod';

  let run = null;
  let meta = null;
  let estilo = 'casa';
  let coroaArmada = false;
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

  /* ---- Textos ---------------------------------------------------------------------
     Os textos do registro vêm da spec (com ** e emoji de abreviação). Na tela: sem
     marcação e sem emoji (o padrão da interface: emoji só nas reações). */
  function limpo(t) {
    return String(t || '')
      .replace(/(\d+) 🛡️/g, (m, n) => (n === '1' ? '1 escudo' : `${n} escudos`))
      .replace(/🛡️/g, 'escudo')
      .replace(/[🎯❄️✂️⚓⏳]️?/gu, '')
      .replace(/\*\*?/g, '')
      .replace(/\s+/g, ' ').replace(/ ([,.:])/g, '$1').trim();
  }
  const el = (tag, attrs = {}, ...filhos) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'style') Object.entries(v).forEach(([prop, val]) => e.style.setProperty(prop, String(val))); // CSSOM: a política style-src 'self' bloqueia o atributo style
      else if (k === 'on') Object.entries(v).forEach(([ev, fn]) => e.addEventListener(ev, fn));
      else e.setAttribute(k, v === true ? '' : v);
    }
    filhos.flat().forEach(f => { if (f != null && f !== false) e.append(f instanceof Node ? f : String(f)); });
    return e;
  };
  const icone = (id, cls = 'ico') => {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('class', cls);
    s.setAttribute('aria-hidden', 'true');
    const u = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    u.setAttribute('href', '#' + id);
    s.append(u);
    return s;
  };
  const botao = (texto, fn, cls = 'btn btn-secondary', ico = null) => el('button', { type: 'button', class: cls, on: { click: fn } }, ico ? icone(ico) : null, texto);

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
    for (let i = 0; i < r.vidasMax; i++) box.append(icone('i-life', 'ico' + (i < r.vidas ? '' : ' apagada')));
    return box;
  }

  /* ---- Tela: início da Escalada ----------------------------------------------------- */
  function renderInicio() {
    const box = document.getElementById('esc-inicio');
    box.textContent = '';
    box.append(
      el('h2', { class: 'esc-titulo' }, 'Escalada'),
      el('p', { class: 'esc-intro' }, 'Partidas seguidas contra bots cada vez mais fortes. Ficar por último custa 1 das 3 vidas. A cada 5 partidas vem um boss, e é preciso escapar antes dele. Cada vitória dá uma melhoria, e cada boss vencido, uma relíquia.')
    );
    if (run && run.fim) { run = null; salvar(); }
    if (emAndamento()) {
      box.append(el('div', { class: 'card-box esc-continuar' },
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
      const pronto = id === 'trilha';
      const rec = Object.entries(meta.recordes).filter(([k]) => k.startsWith(id + '|')).sort((a, b) => b[1].pontos - a[1].pontos)[0];
      modos.append(el('div', { class: 'esc-modo' + (pronto ? ' ativo' : ' trancado'), role: 'listitem' },
        el('b', {}, `Modo ${ROMANO[i + 1]} · ${m.nome}`),
        el('small', {}, pronto
          ? (rec ? `Recorde: ${rec[1].pontos} pontos, ${rec[1].bossMaisAlto} ${rec[1].bossMaisAlto === 1 ? 'boss' : 'bosses'}` : 'Sem recorde ainda')
          : (lib.includes(id) ? 'Em construção' : 'Vença o boss 10 no modo anterior'))));
    });
    box.append(el('h3', { class: 'esc-sub' }, 'Modo'), modos);

    const lista = el('div', { class: 'esc-estilos', role: 'radiogroup', 'aria-label': 'Estilo de regras' });
    const todos = estilos();
    if (!todos.some(e => e.id === estilo)) estilo = 'casa';
    todos.forEach(e => {
      lista.append(el('button', {
        type: 'button', role: 'radio', 'aria-checked': String(e.id === estilo), class: 'esc-estilo' + (e.id === estilo ? ' sel' : ''),
        on: { click: () => { estilo = e.id; renderInicio(); } }
      }, el('b', {}, e.nome), el('small', {}, e.desc)));
    });
    box.append(el('h3', { class: 'esc-sub' }, 'Estilo de regras'), lista,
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

  function listaBuild() {
    const box = el('div', { class: 'esc-build' });
    const ids = Object.keys(run.build);
    if (!ids.length && !run.reliquias.length) {
      box.append(el('p', { class: 'esc-nota' }, 'Nenhuma melhoria ainda. Vença uma partida para escolher a primeira.'));
      return box;
    }
    ['♠', '♥', '♦', '♣'].forEach(naipe => {
      const doNaipe = ids.filter(id => Mods.porId(id).naipe === naipe);
      if (!doNaipe.length) return;
      box.append(el('div', { class: 'esc-naipe' }, el('span', { class: 'esc-naipe-sym', 'aria-label': NOME_NAIPE[naipe] }, naipe),
        ...doNaipe.map(id => { const d = Mods.porId(id); const n = run.build[id]; return el('span', { class: 'esc-item rar-' + ['', 'comum', 'incomum', 'raro'][n], title: limpo(d.niveis[n - 1]) }, `${d.nome} ${ROMANO[n]}`); })));
    });
    if (run.reliquias.length) {
      box.append(el('div', { class: 'esc-naipe' }, icone('i-relic'),
        ...run.reliquias.map(id => { const d = Mods.porId(id); return el('span', { class: 'esc-item rar-' + d.raridade, title: limpo(d.efeito) }, d.nome); })));
    }
    // A mesa aprende os seus truques (spec 2): da partida 11, nas partidas comuns
    const copia = Math.floor(ids.length / 3);
    if (run.partida >= Escalada.COPIA_DESDE && !Escalada.ehBoss(run.partida) && copia > 0) {
      box.append(el('p', { class: 'esc-nota' }, `A mesa aprendeu seus truques: nesta partida, cada bot copia ${copia} das suas melhorias.`));
    }
    return box;
  }

  function cartaOferta(o, i, tipo) {
    const d = Mods.porId(o.id);
    const texto = tipo === 'melhoria' ? limpo(Mods.textoNivel(o.id, o.nivel)) : maiuscula(limpo(d.efeito));
    const exp = tipo === 'melhoria' ? Mods.explicacao(o.id) : '';
    const sub = tipo === 'melhoria'
      ? (o.evoluir ? `Evoluir ${ROMANO[o.evoluir]} → ${ROMANO[o.nivel]}` : `Nova · nível ${ROMANO[o.nivel]}`)
      : (d.boss ? `Do ${Mods.porId(d.boss).nome}` : 'Geral');
    const escolher = () => {
      run = tipo === 'melhoria' ? Escalada.escolherMelhoria(run, i) : Escalada.escolherReliquia(run, i);
      salvar();
      render('run');
    };
    // Evolução: o que muda em destaque, e o antes/depois (pedido do Eduardo: deixar claro o que é adicionado)
    const evolui = tipo === 'melhoria' && o.evoluir > 0;
    const muda = evolui ? Mods.textoMuda(o.id, o.evoluir, o.nivel) : '';
    const corpo = evolui
      ? [muda ? el('span', { class: 'esc-oferta-muda' }, icone('i-plus'), el('span', {}, muda)) : null,
        el('span', { class: 'esc-oferta-antes' }, el('em', {}, `Agora (${ROMANO[o.evoluir]}): `), limpo(Mods.textoNivel(o.id, o.evoluir))),
        el('span', { class: 'esc-oferta-txt' }, el('em', {}, `Com ${ROMANO[o.nivel]}: `), texto)]
      : [el('span', { class: 'esc-oferta-txt' }, texto), exp ? el('span', { class: 'esc-oferta-exp' }, exp) : null];
    return el('button', { type: 'button', class: 'esc-oferta rar-' + o.raridade + (evolui ? ' esc-evolui' : ''), style: { '--i': i }, on: { click: escolher },
      'aria-label': evolui ? `${d.nome}, evoluir do nível ${ROMANO[o.evoluir]} para ${ROMANO[o.nivel]}. ${muda}. Com ${ROMANO[o.nivel]}: ${texto}` : null },
      el('span', { class: 'esc-rar' }, NOME_RARIDADE[o.raridade] || ''),
      el('b', {}, d.naipe ? `${d.naipe} ${d.nome}` : d.nome),
      el('small', {}, sub + (o.bonusLimpa ? ' · bônus de vitória limpa' : o.bonusPrimeiro ? ' · bônus de 1º lugar' : '')),
      ...corpo);
  }

  /* ---- Poderes explicados: na tela da run ("Como funciona cada poder") e na aba Poderes
     da mesa. Cada um com o texto completo do nível atual e para que serve. ------------- */
  const maiuscula = (t) => t ? t[0].toUpperCase() + t.slice(1) : t;
  function itemPoder(titulo, texto, explica, cls = '') {
    return el('li', { class: 'esc-poder ' + cls }, el('b', {}, titulo), texto ? el('span', {}, limpo(texto)) : null, explica ? el('small', {}, limpo(explica)) : null);
  }
  /* "Seus poderes" com chave de ordem (pedido do Eduardo, 2026-12-01):
     - por naipe: um grupo por naipe (com o tema), relíquias à parte;
     - por força: relíquias míticas, épicas, depois melhorias do nível III ao I.
     A escolha fica no aparelho (só conveniência: sem armazenamento, volta a "naipe"). */
  const NAIPES = [
    ['♠', 'Espadas', 'queimar o monte', 'talisma_espadas'], ['♥', 'Copas', 'aguentar o tranco', 'talisma_copas'],
    ['♦', 'Ouros', 'mão cheia', 'talisma_ouros'], ['♣', 'Paus', 'atrapalhar os bots', 'talisma_paus']
  ];
  const CHAVE_ORDEM = 'esc_poderes_ordem';
  const lerOrdem = () => { try { return localStorage.getItem(CHAVE_ORDEM) === 'forca' ? 'forca' : 'naipe'; } catch (e) { return 'naipe'; } };
  const gravarOrdem = (v) => { try { localStorage.setItem(CHAVE_ORDEM, v); } catch (e) {} };
  function itensDaBuild(r) {
    const efetivo = Mods.nivelEfetivo(r.build, r.reliquias); // Catalisador e Talismãs sobem níveis
    const mel = Object.keys(r.build).map(id => {
      const d = Mods.porId(id);
      const n = Math.min(3, efetivo[id] || r.build[id]);
      // Catalisador: os efeitos "X vezes por partida" ganham +1 uso (Nove Ardente III já é sempre)
      const usoExtra = r.reliquias.includes('catalisador') && (id === 'seguro_de_monte' || id === 'rede_de_seguranca' || id === 'revide' || (id === 'nove_ardente' && n < 3));
      return { id, naipe: d.naipe, n, nome: d.nome,
        li: itemPoder(`${d.naipe} ${d.nome} ${ROMANO[n]}` + (n > r.build[id] ? ' (elevada por relíquia)' : ''), Mods.textoNivel(id, n) + (usoExtra ? ' O Catalisador dá +1 uso.' : ''), Mods.explicacao(id), 'rar-' + ['', 'comum', 'incomum', 'raro'][n]) };
    });
    const rel = r.reliquias.map(id => {
      const d = Mods.porId(id);
      return { id, mitico: d.raridade === 'mitico', nome: d.nome,
        li: itemPoder(d.nome, maiuscula(limpo(d.efeito)), d.raridade === 'mitico' ? 'Relíquia mítica' : 'Relíquia épica', 'rar-' + d.raridade) };
    });
    return { mel, rel };
  }
  function grupoPoderes(titulo, nota, itens) {
    return el('div', { class: 'esc-grupo' },
      el('div', { class: 'esc-grupo-cab' }, el('span', {}, titulo), nota ? el('small', {}, nota) : null),
      el('ul', { class: 'esc-poderes-lista' }, ...itens.map(x => x.li)));
  }
  function seusPoderes(r) {
    const sec = el('div', { class: 'esc-seus' });
    const lista = el('div', { class: 'esc-grupos' });
    const total = Object.keys(r.build).length + r.reliquias.length;
    const desenhar = (ordem) => {
      const { mel, rel } = itensDaBuild(r);
      const nomeOrd = (a, b) => a.nome.localeCompare(b.nome, 'pt');
      const grupos = [];
      if (ordem === 'forca') {
        const mit = rel.filter(x => x.mitico).sort(nomeOrd), epi = rel.filter(x => !x.mitico).sort(nomeOrd);
        if (mit.length) grupos.push(grupoPoderes('Relíquias míticas', null, mit));
        if (epi.length) grupos.push(grupoPoderes('Relíquias épicas', null, epi));
        const ordNaipe = (x) => NAIPES.findIndex(nn => nn[0] === x.naipe);
        [3, 2, 1].forEach(n => {
          const it = mel.filter(x => x.n === n).sort((a, b) => ordNaipe(a) - ordNaipe(b) || nomeOrd(a, b));
          if (it.length) grupos.push(grupoPoderes(`Nível ${ROMANO[n]}`, it.length === 1 ? '1 melhoria' : `${it.length} melhorias`, it));
        });
      } else {
        NAIPES.forEach(([nn, nome, tema, talisma]) => {
          const it = mel.filter(x => x.naipe === nn).sort((a, b) => b.n - a.n || nomeOrd(a, b));
          if (!it.length) return;
          grupos.push(grupoPoderes(`${nn} ${nome} · ${tema}`, r.reliquias.includes(talisma) ? 'Talismã: +1 nível' : null, it));
        });
        if (rel.length) grupos.push(grupoPoderes('Relíquias', null, rel.sort((a, b) => (b.mitico - a.mitico) || nomeOrd(a, b))));
      }
      lista.replaceChildren(...grupos);
      botoes.forEach(([v, b]) => b.setAttribute('aria-pressed', String(v === ordem)));
    };
    const botoes = [['naipe', 'Por naipe'], ['forca', 'Por força']].map(([v, txt]) => [v,
      el('button', { type: 'button', class: 'esc-seg-btn', 'aria-pressed': 'false', on: { click: () => { gravarOrdem(v); desenhar(v); } } }, txt)]);
    sec.append(el('div', { class: 'esc-seus-cab' },
      el('h4', { class: 'esc-sub' }, 'Seus poderes', total ? el('span', { class: 'esc-conta' }, ` · ${total}`) : null),
      total > 1 ? el('div', { class: 'esc-seg', role: 'group', 'aria-label': 'Ordenar os poderes' }, ...botoes.map(x => x[1])) : null));
    if (!total) { sec.append(el('p', { class: 'esc-nota' }, 'Nenhum poder ainda. Vença uma partida para escolher o primeiro.')); return sec; }
    sec.append(lista);
    desenhar(lerOrdem());
    return sec;
  }
  function listaPoderes(r, { me = null, G = null } = {}) {
    const box = el('div', { class: 'esc-poderes' });
    box.append(seusPoderes(r));
    if (G && me) {
      const agora = el('ul', { class: 'esc-poderes-lista' });
      if (me.escudos) agora.append(itemPoder(`Escudos: ${me.escudos}`, Mods.explicacao('escudo')));
      Object.keys(me.estados || {}).forEach(id => { const d = Mods.porId(id); if (d) agora.append(itemPoder(`Você está ${d.nome}`, Mods.explicacao(id))); });
      if (G.boss) { const b = Mods.porId(G.boss.id); agora.append(itemPoder(`Boss: ${b.nome}`, b.regra, 'Para vencer, escape antes dele.')); }
      const m = Escalada.montarPartida(run, { euId: myPlayerId });
      m.slots.filter(sl => sl.type === 'bot').forEach(sl => {
        const j = m.escalada.jogadores[sl.id] || {};
        const cop = (j.copiadas || []).map(id => `${Mods.porId(id).nome} ${ROMANO[r.build[id]] || ''}`.trim());
        const tr = (j.tracos || []).map(id => `${Mods.porId(id).nome} (${Mods.porId(id).igualA})`);
        if (cop.length || tr.length) agora.append(itemPoder(sl.name, [cop.length ? 'Copiou de você: ' + cop.join(', ') : '', tr.length ? 'Traços: ' + tr.join(', ') : ''].filter(Boolean).join('. ') + '.'));
      });
      if (agora.children.length) box.append(el('h4', { class: 'esc-sub' }, 'Nesta mesa'), agora);
    }
    const estados = el('ul', { class: 'esc-poderes-lista' }, ...['gelado', 'marcado', 'desfalcado', 'sobrecarregado'].map(id => itemPoder(Mods.porId(id).nome, Mods.explicacao(id))), itemPoder('Escudo', Mods.explicacao('escudo')));
    box.append(el('details', { class: 'esc-detalhes' }, el('summary', {}, 'O que são os estados e o escudo'), estados));
    return box;
  }
  // Aba Poderes do painel da mesa (game.js chama ao abrir a aba)
  function renderPoderes(alvo) {
    if (!alvo) return;
    if (!run) carregar();
    const me = G && G.players ? G.players.find(p => p.id === myPlayerId) : null;
    alvo.replaceChildren(run ? listaPoderes(run, { me, G }) : el('p', { class: 'esc-nota' }, 'Sem run em andamento.'));
  }

  function renderRun() {
    const box = document.getElementById('esc-run');
    box.textContent = '';
    if (!run) { showView('escalada', { replace: true }); return; }
    if (run.fim) { renderFim(box); return; }
    box.append(cabecalhoRun());
    if (run.ofertaReliquias) {
      const o = run.ofertaReliquias;
      box.append(el('h2', { class: 'esc-titulo' }, `${Mods.porId(o.boss) ? Mods.porId(o.boss).nome : 'O boss'} foi vencido!`),
        el('p', { class: 'esc-intro' }, 'Escolha 1 relíquia. Elas são mais fortes que as melhorias e valem até o fim da run.'),
        el('div', { class: 'esc-ofertas' }, ...o.opcoes.map((x, i) => cartaOferta(x, i, 'reliquia'))),
        botao('Pular', () => { run = Escalada.escolherReliquia(run, null); salvar(); render('run'); }, 'btn btn-secondary w-full'));
      return;
    }
    if (run.oferta) {
      const o = run.oferta;
      box.append(el('h2', { class: 'esc-titulo' }, 'Você escapou!'),
        el('p', { class: 'esc-intro' }, o.opcoes.length ? 'Escolha 1 melhoria.' : 'Todas as melhorias já estão no nível III.'),
        el('div', { class: 'esc-ofertas' }, ...o.opcoes.map((x, i) => cartaOferta(x, i, 'melhoria'))),
        botao('Pular', () => { run = Escalada.escolherMelhoria(run, null); salvar(); render('run'); }, 'btn btn-secondary w-full'));
      return;
    }
    const boss = Escalada.ehBoss(run.partida) ? Mods.porId(Escalada.bossDaPartida(run, run.partida)) : null;
    box.append(
      proximoBoss() || el('span'),
      el('h3', { class: 'esc-sub' }, 'Sua build'), listaBuild(),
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
    box.append(el('h2', { class: 'esc-titulo' }, 'Fim da run'),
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
    if (!run || run.fim || run.oferta || run.ofertaReliquias) return;
    coroaArmada = false;
    const m = Escalada.montarPartida(run, { euId: myPlayerId, avatarEu: lobbySlots[0] && lobbySlots[0].avatar });
    startNewMatch(false, 'escalada', { rules: m.rules, slots: m.slots, seed: m.seed, escalada: m.escalada });
  }

  // Texto do fim da partida (antes de aplicar o resultado): o que vai acontecer na run
  function textoFim(G) {
    if (!run) return '';
    const prev = Escalada.resultado(run, { escapeOrder: G.escapeOrder || [], loserId: G.loserId, limpa: limpaDe(G) }, myPlayerId);
    const h = prev.historico[prev.historico.length - 1];
    if (prev.fim) return 'Sem vidas: a run acabou.';
    const limpa = h.limpa ? 'Vitória limpa! Ninguém tirou uma carta da mesa: +2 pontos e ' : '';
    if (G.boss) return h.venceu ? (limpa ? limpa + 'uma relíquia Mítica garantida. Recupera 1 vida.' : 'Você escapou antes do boss! Recupera 1 vida e escolhe uma relíquia.') : 'O boss escapou antes de você: perdeu 1 vida. Ele espera você de novo.';
    return h.venceu ? (limpa ? limpa + 'as 3 melhorias sobem um nível.' : 'Você escapou! Escolha uma melhoria.') : 'Você ficou por último e perdeu 1 vida.';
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
    const fim = G.phase === 'GAMEOVER'
      ? { escapeOrder: G.escapeOrder || [], loserId: G.loserId, limpa: limpaDe(G) }
      : { escapeOrder: (G.escapeOrder || []).filter(id => id !== myPlayerId), loserId: myPlayerId };
    run = Escalada.resultado(run, fim, myPlayerId);
    if (run.fim) meta = Escalada.registrarFim(meta, run);
    salvar();
    return true;
  }
  // Saindo da mesa (game.js, returnToLobbyScreen): se era da Escalada, aplica e volta para a run
  function aoSairDaMesa(G) {
    if (!G || G.mode !== 'escalada') return false;
    if (G.phase !== 'GAMEOVER' && G.phase !== 'PLAY' && G.phase !== 'SWAP' && G.phase !== 'SPEED_TIE') return false;
    return aplicarResultado(G);
  }
  // "Continuar" no fim da partida
  function continuar() {
    returnToLobbyScreen(); // aplica o resultado (aoSairDaMesa) e volta para o lobby
    showView('run', { replace: true });
  }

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
  function aposDesenhar(G, me) {
    desenharMeusEstados(me);
    if (!run) carregar();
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
    // Aba Poderes e item "Seus poderes" no menu ⋯ (só na Escalada; o game.js esconde nas outras mesas)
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
  /* Carta fechada que não serve: você recolhe na hora, sem tempo para escolher. Então os
     poderes de recolher entram sozinhos, como um jogador cuidadoso usaria: Seguro com 4
     cartas ou mais, Escudo sempre que houver, Herança nas 3 mais baixas. */
  function opcoesCego(me) {
    if (!G || !G.escalada || !me) return {};
    const o = {};
    const n = G.discard.length + 1;
    if (Mods.podeUsar(me, 'seguro_de_monte') && n >= 4) o.seguro = true;
    if ((me.escudos || 0) > 0) o.escudo = true;
    if (Mods.nivel(me, 'heranca')) {
      const fora = new Set(o.escudo ? Mods.cartasDoEscudo(G.discard).map(c => c.id) : []);
      o.herancaIds = G.discard.filter(c => !fora.has(c.id)).slice().sort((a, b) => a.val - b.val).slice(0, 3).map(c => c.id);
    }
    return o;
  }
  function abrirEscolha(titulo, ops, fn) {
    let box = document.getElementById('esc-escolha');
    if (box) box.remove();
    box = el('div', { id: 'esc-escolha', class: 'esc-escolha', role: 'dialog', 'aria-label': titulo },
      el('b', {}, titulo),
      ...ops.map(o => botao(o.txt, () => { box.remove(); fn(o.acao); }, 'btn btn-secondary w-full')),
      botao('Cancelar', () => box.remove(), 'btn btn-link w-full'));
    document.getElementById('screen-game').append(box);
    box.querySelector('button').focus();
  }

  /* ---- Início ----------------------------------------------------------------------------- */
  function iniciar() {
    const b = document.getElementById('btn-escalada');
    if (!b || !disponivel()) return;
    b.hidden = false;
    b.addEventListener('click', () => { SoundEngine.init(); showView('escalada'); });
  }
  iniciar();

  return { render, textoFim, botaoFim, continuar, aoSairDaMesa, estadosDoAssento, aposDesenhar, limparMeusEstados, aoPegarMonte, opcoesCego, opcoesJogada, renderPoderes, limpo };
})();
