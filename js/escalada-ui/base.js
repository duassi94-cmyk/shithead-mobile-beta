'use strict';
/* js/escalada-ui/base.js · AJUDANTES DA TELA DO ESCALADA (sem estado)
   Constantes de nome (raridade, naipe, romano, ícone de cada estado), limpeza dos textos da
   spec (tira ** e emoji), e as peças de DOM (el, icone, botao). Publicadas em window.EscUI
   para os outros arquivos de js/escalada-ui/. Onde mexer: nomes mostrados e peças de DOM.
   Ordem de carregamento (js/ponte.js): base → poderes → mesa → telas. */
window.EscUI = (() => {
  const MODO = 'trilha'; // Modo I; Encosta e Cume entram nos marcos B e C
  const NOME_VALOR = (v) => ({ 11: 'J', 12: 'Q', 13: 'K', 14: 'A', 15: '2' }[v] || String(v));
  const ROMANO = ['', 'I', 'II', 'III'];
  const NOME_RARIDADE = { comum: 'Comum', incomum: 'Incomum', raro: 'Raro', epico: 'Épico', mitico: 'Mítico', lendario: 'Lendário', duo: 'Duo' };
  const NOME_NAIPE = { '♠': 'Espadas', '♥': 'Copas', '♦': 'Ouros', '♣': 'Paus' };
  const ICONE_ESTADO = { marcado: 'i-target', gelado: 'i-frost', desfalcado: 'i-cut', sobrecarregado: 'i-anchor' };
  const disponivel = () => AppConfig.ENV !== 'prod';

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

  const maiuscula = (t) => t ? t[0].toUpperCase() + t.slice(1) : t;
  // A run atual (só leitura fora de telas.js, que é o dono dela e troca esta função)
  const runAtual = () => null;
  return { MODO, NOME_VALOR, ROMANO, NOME_RARIDADE, NOME_NAIPE, ICONE_ESTADO, disponivel, limpo, el, icone, botao, maiuscula, runAtual };
})();
