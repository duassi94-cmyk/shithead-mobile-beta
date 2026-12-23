'use strict';
/* js/escalada-ui/base.js · AJUDANTES DA TELA DO ESCALADA (sem estado)
   O que mais de um arquivo usa: o modo, números romanos e nomes de valores, limpeza dos textos
   da spec (tira ** e emoji) e as peças de DOM (el, icone, botao). Publicadas em window.EscUI
   para os outros arquivos de js/escalada-ui/. Onde mexer: nomes mostrados e peças de DOM.
   Ordem de carregamento (js/ponte.js): base → poderes → mesa → telas. */
window.EscUI = (() => {
  const NOME_VALOR = Mods.nomeValor; // um lugar só: js/nucleo/escalada/textos.js
  const ROMANO = ['', 'I', 'II', 'III'];
  // Os naipes da Escalada, cada um uma escola com o seu tema (aba Poderes e árvores)
  const NAIPES = Object.entries(Mods.TELA.naipes).map(([s, n]) => [s, n.nome, n.tema]); // textos em textos-tela.js

  /* ---- Textos ---------------------------------------------------------------------
     Os textos do registro vêm da spec (com ** e emoji de abreviação). Na tela: sem
     marcação e sem emoji (o padrão da interface: emoji só nas reações). */
  function limpo(t) {
    return String(t || '')
      .replace(/(\d+) 🛡️/g, (m, n) => (n === '1' ? '1 escudo' : `${n} escudos`))
      .replace(/🛡️/g, 'escudo')
      .replace(/[🎯❄️✂️⚓⏳]️?/gu, '')
      .replace(/\*\*?/g, '')
      .replace(/\bSeu T\b/g, Mods.TELA.sigla.seuT).replace(/\bT ([+−-]\d)/g, `${Mods.TELA.sigla.t} $1`) // a sigla T (tamanho da mão) não é explicada na tela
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
    return anexar(e, ...filhos);
  };
  /* Põe filhos num elemento que já existe, pulando os vazios (null, undefined, false). O
     append do navegador escreve "null" na tela: use sempre este (relato de 2026-12-02, a
     oferta mostrava "nullnull"; tests/cenas.js confere que nenhuma tela mostra null). */
  function anexar(pai, ...filhos) {
    filhos.flat().forEach(f => { if (f != null && f !== false) pai.append(f instanceof Node ? f : String(f)); });
    return pai;
  }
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

  const maiuscula = (t) => t ? t[0].toUpperCase() + t.slice(1) : t;

  /* Um item da build para mostrar (lista da build, oferta, aba Poderes): melhoria com nível
     (raridade pelo nível), Lendário (sem nível) ou Duo (dois naipes, sem nível).
     { naipe: '♠' ou '♠ + ♦', nome, rotulo (com o nível), rar, texto, requisitos } */
  const RAR_DO_NIVEL = ['', 'comum', 'incomum', 'raro'];
  function itemDaBuild(id, n = 1) {
    const x = Mods.porId(id);
    if (!x) return null;
    const semNivel = x.familia === 'lendario' || x.familia === 'duo';
    return {
      naipe: x.familia === 'duo' ? x.naipesLista.join(' + ') : x.naipe, nome: x.nome, familia: x.familia,
      rotulo: semNivel ? x.nome : `${x.nome} ${ROMANO[n]}`,
      rar: semNivel ? x.familia : RAR_DO_NIVEL[n],
      texto: limpo(Mods.textoNivel(id, n)), requisitos: limpo(Mods.textoRequisitos(id))
    };
  }
  /* ---- Palavras-chave (proposta 7 da pesquisa de 2026-12-08) -------------------------
     Estados, escudo e queima: sempre com a mesma cor e o mesmo ícone em todo texto de poder
     (oferta, árvores, poderes, mesas). Fora de um botão, tocar abre o glossário curto; dentro
     de um cartão que é botão (a oferta), o "Como funcionam" mostra o glossário das palavras
     que aparecem. A explicação vem de Mods.explicacao (js/nucleo/escalada/textos.js). */
  const PALAVRAS = [
    ['marcado', 'i-target', 'Marcado', 'Marcad[oa]s?'],
    ['gelado', 'i-frost', 'Gelado', 'Gelad[oa]s?'],
    ['desfalcado', 'i-cut', 'Desfalcado', 'Desfalcad[oa]s?'],
    ['sobrecarregado', 'i-anchor', 'Sobrecarregado', 'Sobrecarregad[oa]s?'],
    ['vulneravel', 'i-crack', 'Vulnerável', 'Vulner[aá]ve(?:l|is)'],
    ['escudo', 'i-relic', 'Escudo', 'escudos?'],
    ['queima', 'i-fire', 'Queima', 'queim(?:a|am|ar|ado|ada|ados|adas|ou|e|em|ando)']
  ];
  // Sem lookbehind (Safari do iOS 15.4): o caractere de antes entra no 1º grupo e volta ao texto
  const LETRA = 'A-Za-zÀ-ÖØ-öø-ÿ';
  const RX_PALAVRAS = new RegExp(`(^|[^${LETRA}])(?:${PALAVRAS.map(p => `(${p[3]})`).join('|')})(?=$|[^${LETRA}])`, 'gi');
  const palavra = (id) => PALAVRAS.find(p => p[0] === id);
  // O texto com as palavras-chave em destaque: [texto, <span>, texto, ...] (para el/anexar)
  function rico(t) {
    const s = String(t == null ? '' : t), partes = [];
    let ult = 0, m;
    RX_PALAVRAS.lastIndex = 0;
    while ((m = RX_PALAVRAS.exec(s))) {
      const k = m.slice(2).findIndex(x => x != null);
      const ini = m.index + m[1].length;
      if (ini > ult) partes.push(s.slice(ult, ini));
      const [id, ico] = PALAVRAS[k];
      partes.push(el('span', { class: `esc-kw estado-${id}`, 'data-kw': id }, icone(ico), m[k + 2]));
      ult = ini + m[k + 2].length;
    }
    if (ult < s.length) partes.push(s.slice(ult));
    return partes;
  }
  // As palavras-chave que aparecem nestes textos, na ordem da lista
  const palavrasEm = (...textos) => { const t = textos.join(' '); return PALAVRAS.filter(p => { RX_PALAVRAS.lastIndex = 0; return [...t.matchAll(RX_PALAVRAS)].some(m => m[PALAVRAS.indexOf(p) + 2] != null); }).map(p => p[0]); };
  const itemGlossario = (id) => { const [, ico, nome] = palavra(id); return el('li', { class: 'esc-glossario-item' }, el('b', { class: `esc-kw estado-${id}` }, icone(ico), nome), el('span', {}, limpo(Mods.explicacao(id)))); };
  // O glossário de uma lista de palavras (vazio: nada)
  const glossario = (ids) => (ids.length ? el('ul', { class: 'esc-glossario' }, ...ids.map(itemGlossario)) : null);

  /* Tocar numa palavra-chave abre a explicação curta perto dela (um balão só). Vale também
     dentro de um cartão que é botão (a oferta, as mesas): o toque na palavra só explica, não
     escolhe o cartão (relato de 2026-12-09: a explicação não era clicável na oferta). */
  function fecharBalao() { const b = document.getElementById('esc-kw-balao'); if (b) b.remove(); }
  function abrirBalao(alvo) {
    fecharBalao();
    const id = alvo.getAttribute('data-kw');
    // data-explica: um texto curto qualquer (linhas separadas por \n), com título em data-explica-titulo
    const conteudo = id ? glossario([id]) : el('div', { class: 'esc-explica' },
      alvo.getAttribute('data-explica-titulo') ? el('b', {}, alvo.getAttribute('data-explica-titulo')) : null,
      ...alvo.getAttribute('data-explica').split('\n').map(l => el('span', {}, ...rico(l))));
    const b = el('div', { id: 'esc-kw-balao', class: 'esc-kw-balao', role: 'tooltip' }, conteudo);
    anexar(document.body, b);
    const r = alvo.getBoundingClientRect(), w = b.offsetWidth, h = b.offsetHeight;
    const x = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2));
    const y = r.bottom + 6 + h > innerHeight - 8 ? r.top - 6 - h : r.bottom + 6;
    announce(b.textContent); // leitor de tela: o balão não recebe o foco
    b.style.setProperty('left', `${Math.round(x)}px`);
    b.style.setProperty('top', `${Math.round(Math.max(8, Math.min(innerHeight - h - 8, y)))}px`);
  }
  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('click', (ev) => {
      const alvo = ev.target && ev.target.closest ? ev.target.closest('.esc-kw[data-kw], [data-explica]') : null;
      if (alvo && !alvo.closest('#esc-kw-balao')) { ev.preventDefault(); ev.stopPropagation(); abrirBalao(alvo); return; }
      fecharBalao();
    }, true);
    document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') fecharBalao(); });
  }

  /* A afinidade de um naipe explicada no balão (relato de 2026-12-09: "deixar clicável para
     listar os poderes que se ganha"): o que vale com 2 e com 4, quanto você tem e o que conta.
     Devolve os atributos para pôr no elemento (el(..., { ...explicaAfinidade(naipe, qtd) })). */
  function explicaAfinidade(naipe, qtd) {
    const a = Mods.REGISTRO.find(x => x.familia === 'afinidade' && x.naipe === naipe);
    if (!a) return {};
    const nome = (NAIPES.find(n => n[0] === naipe) || [])[1] || naipe;
    const nv = Mods.nivelAfinidade(qtd);
    return {
      'data-explica-titulo': Mods.TELA.afinidade.titulo(nome, qtd),
      'data-explica': [
        `${nv >= 1 ? '✓' : '○'} ${Mods.TELA.afinidade.com(2, limpo(Mods.textoNivel(a.id, 1)))}`,
        `${nv >= 2 ? '✓' : '○'} ${Mods.TELA.afinidade.com(4, limpo(Mods.textoNivel(a.id, 2)))}`,
        Mods.TELA.afinidade.contam(naipe, nome)].join('\n')
    };
  }

  return { NOME_VALOR, ROMANO, NAIPES, limpo, el, anexar, icone, botao, maiuscula, itemDaBuild, rico, palavrasEm, glossario, PALAVRAS, explicaAfinidade };
})();
