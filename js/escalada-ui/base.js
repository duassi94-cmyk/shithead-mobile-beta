'use strict';
/* js/escalada-ui/base.js · AJUDANTES DA TELA DO ESCALADA (sem estado)
   O que mais de um arquivo usa: o modo, números romanos e nomes de valores, limpeza dos textos
   da spec (tira ** e emoji) e as peças de DOM (el, icone, botao). Publicadas em window.EscUI
   para os outros arquivos de js/escalada-ui/. Onde mexer: nomes mostrados e peças de DOM.
   Ordem de carregamento (js/ponte.js): base → poderes → mesa → telas. */
window.EscUI = (() => {
  // O modo da run: por enquanto o 1º da escalada (a escolha do modo entra quando o 2º ficar pronto)
  const MODO = Escalada.ORDEM_MODOS[0];
  const NOME_VALOR = Mods.nomeValor; // um lugar só: js/nucleo/escalada/textos.js
  const ROMANO = ['', 'I', 'II', 'III'];
  // Os naipes da Escalada, cada um uma escola com o seu tema (aba Poderes e árvores)
  const NAIPES = [
    ['♠', 'Espadas', 'queimar o monte'], ['♥', 'Copas', 'aguentar o tranco'],
    ['♦', 'Ouros', 'mão cheia'], ['♣', 'Paus', 'atrapalhar os bots']
  ];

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
  return { MODO, NOME_VALOR, ROMANO, NAIPES, limpo, el, anexar, icone, botao, maiuscula, itemDaBuild };
})();
