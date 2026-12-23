// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

/* ==========================================================================
   MESA EM COMPONENTES (Preact + htm, vendor/preact-htm.module.js)
   O jogo (js/jogo/60-desenho.js) calcula o que mostrar (dados simples) e estes componentes só
   desenham. O Preact compara com o desenho anterior e mexe apenas no que
   mudou: imagens e nós que continuam iguais não são recriados a cada jogada.
   Textos e atributos passam pelo Preact, que nunca interpreta HTML vindo
   dos dados (nomes de jogadores aparecem sempre como texto).
   As classes de CSS são as mesmas do desenho antigo (CSS clássico (css/base, telas, cartas, ajustes) e testes).
   ========================================================================== */
import { html, render } from '../../vendor/preact-htm.module.js';

/* ---- Faixa de ordem de jogada ----------------------------------------------
   nodes: [{ id, avatar, label, title, current, next, escaped, compact }] */
function SeqBar({ nodes }) {
  const out = [];
  nodes.forEach((n, k) => {
    const cls = 'seq-node' + (n.current ? ' seq-active' : '') + (n.next ? ' seq-next' : '') +
      (n.escaped ? ' seq-escaped' : '') + (n.compact ? ' seq-compact' : '');
    out.push(html`<div key=${n.id} class=${cls} title=${n.title}>
      <img src=${n.avatar} alt="" /><span>${n.label}${n.current ? html`<span class="seq-tag"> · VEZ</span>` : null}</span>
    </div>`);
    if (k < nodes.length - 1) out.push(html`<span key=${'a' + k} class="seq-arrow" aria-hidden="true">›</span>`);
  });
  return out;
}

/* ---- Assentos dos adversários ----------------------------------------------
   seats: [{ id, left, top, turn, next, escaped, avatar, score, handCount,
             name, fullName, status, slots: [{ kind: 'open'|'closed'|'empty', red, label }],
             estados: [{ id, icone, n, titulo, nome }] (modo Escalada) }]
   Com estados, o assento inteiro é um botão que explica todos (o balão data-explica da Escalada).
   As pastilhas de estado ficam presas ao avatar: não mudam a altura do assento. */
function MiniSlot({ s }) {
  if (s.kind === 'open') return html`<div class=${'mini-slot open-card' + (s.red ? ' red' : '') + (SUIT_CODE[s.suit] ? ' suit-' + SUIT_CODE[s.suit] : '')}>${s.label}</div>`;
  return html`<div class=${s.kind === 'closed' ? 'mini-slot' : 'mini-slot empty'}></div>`;
}
// Estados no assento: cabem 4 (2 colunas de 2 ao lado do avatar); com mais, 3 e "+N"
function estadosVisiveis(lista) {
  if (lista.length <= 4) return lista;
  const resto = lista.slice(3);
  return [...lista.slice(0, 3), { mais: resto.length, titulo: resto.map(e => e.titulo).join('; ') }];
}
function Seat({ s }) {
  const cls = 'seat' + (s.turn ? ' turn-active' : '') + (s.next ? ' next-active' : '') + (s.escaped ? ' safe-out' : '');
  // Para leitores de tela o assento é lido de uma vez (nome, cartas, mesa, situação)
  const opens = s.slots.filter(x => x.kind === 'open').map(x => x.spoken).join(', ');
  const closed = s.slots.filter(x => x.kind !== 'empty').length;
  const label = `${s.fullName}: ${s.handCount} na mão` + (opens ? `; mesa: ${opens}` : '') +
    `; ${closed} ${closed === 1 ? 'carta' : 'cartas'} na mesa` + (s.status ? `; ${s.status}` : '') + (s.score ? `; ${s.score}` : '');
  const estados = s.estados || [];
  const nomes = estados.map(e => e.nome + (e.n ? ` (${e.n})` : '')).join(', ');
  // Fileira de adversários (mesa nova): a posição vem do CSS; left/top só no arco antigo
  const pos = s.left == null ? null : { left: s.left + '%', top: s.top + '%' };
  return html`<div class=${cls} data-seat-id=${s.id} style=${pos} role="listitem" aria-label=${label}>
    <div class="seat-avatar-wrap" aria-hidden="true">
      <img class="seat-avatar" src=${s.avatar} alt="" />
      <span class="skull-badge">${s.score || null}</span>
      <span class="seat-hand-pill" title="Cartas na mão">${s.handCount}</span>
      ${s.estados && s.estados.length ? html`<span class="seat-estados">${estadosVisiveis(s.estados).map(e => e.mais
        ? html`<span key="mais" class="estado-pill estado-mais" title=${e.titulo}>+${e.mais}</span>`
        : html`<span key=${e.id} class=${'estado-pill estado-' + e.id} title=${e.titulo}><svg class="ico"><use href=${'#' + e.icone} /></svg>${e.n ? html`<b>${e.n}</b>` : null}</span>`)}</span>` : null}
    </div>
    <div class="seat-name" title=${s.fullName} aria-hidden="true">${s.name}</div>
    <div class="opp-mini-table" aria-hidden="true">${s.slots.map((slot, i) => html`<${MiniSlot} key=${i} s=${slot} />`)}</div>
    <div class="seat-status" aria-hidden="true">${s.status}</div>
    ${estados.length ? html`<button type="button" class="seat-explica" aria-label=${`${s.fullName}, estados: ${nomes}. Explicar`}
      data-explica-titulo=${s.fullName} data-explica=${estados.map(e => e.titulo).join('\n')}></button>` : null}
  </div>`;
}
function Seats({ seats }) {
  return seats.map(s => html`<${Seat} key=${s.id} s=${s} />`);
}

/* ---- Nome falado de uma carta (leitores de tela) ---------------------------- */
const RANK_NAME = { A: 'Ás', J: 'Valete', Q: 'Dama', K: 'Rei' };
// classe por naipe (4 cores nos naipes: CSS clássico (css/base, telas, cartas, ajustes), html[data-suits="4"])
const SUIT_CODE = { '♠': 's', '♥': 'h', '♦': 'd', '♣': 'c' };
const SUIT_NAME = { '♠': 'espadas', '♥': 'copas', '♦': 'ouros', '♣': 'paus' };
function cardSpoken(card) {
  if (!card || card.hidden) return 'carta virada';
  if (card.isJoker) return 'Coringa';
  return `${RANK_NAME[card.label] || card.label} de ${SUIT_NAME[card.suit] || card.suit}`;
}

/* ---- Carta (mesmo desenho do createCardDOM de js/jogo/00-estado.js) ----------------------
   card: { label, suit, val, isRed, isJoker } ou null/hidden = verso.
   power: ícone do poder da carta ('' = sem). cls: classes extras. style: objeto de estilo. */
function Card({ card, power = '', cls = '', style = null, back = false, id = null, bind = null, a11y = null }) {
  // a11y: { label, pressed } → carta que se toca: botão com nome, focável pelo teclado
  const ax = a11y ? { role: 'button', tabindex: 0, 'aria-label': a11y.label, 'aria-pressed': a11y.pressed == null ? null : String(a11y.pressed) } : { 'aria-hidden': 'true' };
  // bind(el): chamado a cada desenho com o elemento (eventos de toque ligados pelo jogo (js/jogo/50-toque.js))
  const ref = bind ? (el) => { if (el) bind(el); } : null;
  if (back || !card || card.hidden) return html`<div class=${'playing-card card-back' + (cls ? ' ' + cls : '')} style=${style} data-card-id=${id} ref=${ref} ...${ax}></div>`;
  const face = !card.isJoker && card.val >= 11 && card.val <= 13;
  const c = 'playing-card' + (card.isRed ? ' red' : '') + (SUIT_CODE[card.suit] ? ' suit-' + SUIT_CODE[card.suit] : '') + (card.isJoker ? ' joker-card' : '') + (face ? ' face-card' : '') + (cls ? ' ' + cls : '');
  const badge = power ? html`<div class="card-power">${power}</div>` : null;
  if (card.isJoker) {
    return html`<div class=${c} style=${style} data-card-id=${id} ref=${ref} ...${ax}><div class="card-corner"><span class="rank">★</span></div><div class="card-center">🃏</div>${badge}</div>`;
  }
  return html`<div class=${c} style=${style} data-card-id=${id} ref=${ref} ...${ax}>
    <div class="card-corner"><span class="rank">${card.label}</span><span class="suit">${card.suit}</span></div>
    <div class="card-center">${face ? html`<b>${card.label}</b>` : card.suit}</div>${badge}
  </div>`;
}

/* ---- Monte (descarte) e queimadas -------------------------------------------
   items: [{ key, card, power, cls, style }]; tags: [{ cls, text }] (selos "quem jogou") */
function Pile({ items, tags = [] }) {
  return [
    ...items.map(it => html`<${Card} key=${it.key} card=${it.card} power=${it.power} cls=${it.cls} style=${it.style} />`),
    ...tags.map(t => html`<div key=${'tag-' + t.cls} class=${'discard-play-tag ' + t.cls}>${t.text}</div>`)
  ];
}

/* ---- Sua mão e suas cartas da mesa -------------------------------------------
   hand: [{ card, back, cls, power, bind }] (já ordenada) — entre dois espaçadores
   table: 3 pilhas [{ closed: item|null, open: item|null }] (item = como na mão) */
const cardOf = (it, extra) => html`<${Card} key=${it.card.id} id=${it.card.id} card=${it.card} back=${it.back}
  power=${it.power} cls=${(extra || '') + (it.cls ? ' ' + it.cls : '')} style=${it.style || null} bind=${it.bind} a11y=${it.a11y} />`;
function Hand({ hand }) {
  return [html`<div key="s1" class="hand-spacer"></div>`, ...hand.map(it => cardOf(it, '')), html`<div key="s2" class="hand-spacer"></div>`];
}
function TableStacks({ table }) {
  return table.map((st, i) => html`<div key=${i} class=${'table-stack' + (!st.closed && !st.open ? ' empty-slot' : '')}>
    ${st.closed ? cardOf({ ...st.closed, back: !st.closed.peek }, 'closed-under') : null}
    ${st.open ? cardOf(st.open, 'open-over') : null}
  </div>`);
}

/* ---- Miniatura da mão (leque recolhido) ---------------------------------------
   rows: [[{ key, label, joker, n, back }]] — uma ou duas linhas */
function DockFan({ rows }) {
  return rows.map((row, r) => html`<span key=${r} class="dock-row">${row.map(g => g.back
    ? html`<span key="back" class="dock-card back"></span>`
    : html`<span key=${g.key} class=${'dock-card' + (g.joker ? ' joker' : '')}>${g.label}${g.n > 1 ? html`<i>×${g.n}</i>` : null}</span>`)}</span>`);
}

/* ---- Resumo da mão (fora da sua vez) ------------------------------------------
   groups: [{ key, label, suit, red, joker, n, mixed }] na ordem da mão; back: mão escondida.
   Um grupo com naipes misturados mostra só o valor; com 2 ou mais, a pilha ganha "×N". */
function Summary({ groups, back }) {
  // A mesma carta do leque (componente Card), só no tamanho que couber (--card-w do .sum-grp)
  if (back) return html`<span class="sum-grp"><${Card} back=${true} /></span>`;
  return groups.map(g => html`<span key=${g.key} class=${'sum-grp' + (g.n > 1 ? ' stack' : '')}>
    <${Card} card=${{ label: g.joker ? '★' : g.label, suit: g.mixed ? '' : g.suit, val: g.val, isRed: g.red && !g.mixed, isJoker: g.joker }}
      power=${g.power || ''} cls=${g.mixed ? 'sum-mixed' : ''} />${g.n > 1 ? html`<em>×${g.n}</em>` : null}
  </span>`);
}
/* Suas cartas da mesa no cabeçalho do resumo: abertas com o valor, fechadas como verso */
// kind: open (aberta), peek (fechada que você espiou: Olho Mágico), closed, empty
function MiniTable({ slots }) {
  const face = (x) => x.kind === 'open' || x.kind === 'peek';
  return slots.map((x, i) => html`<span key=${i} class=${'mini-slot' + (face(x) ? ' open-card' : (x.kind === 'empty' ? ' empty' : '')) + (x.kind === 'peek' ? ' espiada' : '') + (x.red ? ' red' : '') + (SUIT_CODE[x.suit] ? ' suit-' + SUIT_CODE[x.suit] : '')}>${face(x) ? x.label : null}</span>`);
}

// Na primeira vez, o container pode ter sobras do desenho antigo: limpa uma vez só
function mount(el, vnode) {
  if (!el.__preact) { el.textContent = ''; el.__preact = true; }
  render(vnode, el);
}

const Mesa = {
  cardSpoken,
  suitCode: (suit) => SUIT_CODE[suit] || '',
  seqBar: (el, nodes) => mount(el, html`<${SeqBar} nodes=${nodes} />`),
  seats: (el, seats) => mount(el, html`<${Seats} seats=${seats} />`),
  pile: (el, items, tags) => mount(el, html`<${Pile} items=${items} tags=${tags} />`),
  hand: (el, hand) => mount(el, html`<${Hand} hand=${hand} />`),
  table: (el, table) => mount(el, html`<${TableStacks} table=${table} />`),
  dock: (el, rows) => mount(el, html`<${DockFan} rows=${rows} />`),
  summary: (el, groups, back = false) => mount(el, html`<${Summary} groups=${groups} back=${back} />`),
  miniTable: (el, slots) => mount(el, html`<${MiniTable} slots=${slots} />`)
};

export { Mesa, cardSpoken };
