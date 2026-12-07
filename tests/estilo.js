// Página de referência do sistema visual (tests/estilo.html). Módulo ES sem build.
// Usa os mesmos componentes do jogo: a carta vem de js/mesa/componentes.js e o mapa de
// som e vibração de js/servicos/sensacoes.js. Nada aqui grava no armazenamento do navegador.
import { Mesa } from '../js/mesa/componentes.js';
import { SENSACOES, sentir } from '../js/servicos/sensacoes.js';
import { SoundEngine } from '../js/servicos/som.js';

const root = document.documentElement;
const $ = (s) => document.querySelector(s);
const state = { visual: 'taverna', suits: '2', back: 'red', felt: 'green', powers: 'on', sound: 'off' };

// Som começa desligado nesta página: um SoundEngine de mentira, sem tocar em sh_muted
const QUIET = new Proxy({}, { get: () => () => {} });
const sound = () => (state.sound === 'on' ? SoundEngine : QUIET);

/* ---- Cartas -------------------------------------------------------------- */
const RED = (s) => s === '♥' || s === '♦';
const mk = (label, val, suit) => ({ id: label + suit, label, val, suit, isRed: RED(suit), isJoker: false });
const JOKER = { id: 'jk', label: '★', val: 16, suit: '', isRed: false, isJoker: true };
function power(card) {
  if (state.powers !== 'on') return '';
  if (card.isJoker) return '🔄';
  return { 15: '↺', 10: '🔥', 7: '↓' }[card.val] || '';
}
const item = (card, cls = '') => ({ key: (card ? card.id : 'back') + cls, card, power: card ? power(card) : '', cls });

function renderCards() {
  const ranks = [['2', 15, '♠'], ['3', 3, '♥'], ['4', 4, '♣'], ['5', 5, '♦'], ['6', 6, '♠'], ['7', 7, '♥'], ['8', 8, '♣'],
    ['9', 9, '♦'], ['10', 10, '♠'], ['J', 11, '♥'], ['Q', 12, '♣'], ['K', 13, '♦'], ['A', 14, '♠']];
  const all = ranks.map(([l, v, s]) => item(mk(l, v, s)));
  all.push(item(JOKER), item(null));
  Mesa.pile($('#cards-all'), all, []);

  const sizes = $('#cards-sizes');
  sizes.textContent = '';
  [[38, 'miniatura'], [58, 'mão hoje (58)'], [72, 'mão fase 1 (72)'], [92, 'monte (92)']].forEach(([w, txt]) => {
    const box = document.createElement('div');
    box.style.setProperty('--card-w', w + 'px');
    box.style.setProperty('--card-h', Math.round(w * 1.4) + 'px');
    const holder = document.createElement('div');
    holder.className = 'st-row';
    box.append(holder, txt);
    sizes.append(box);
    Mesa.pile(holder, [item(mk('8', 8, '♥')), item(mk('10', 10, '♣')), item(JOKER), item(null)], []);
  });

  const states = $('#cards-states');
  states.textContent = '';
  [['', 'normal'], ['playable', 'pode jogar'], ['selected playable', 'escolhida'], ['dragging-source', 'sendo arrastada']].forEach(([cls, txt]) => {
    const box = document.createElement('div');
    const holder = document.createElement('div');
    box.append(holder, txt);
    states.append(box);
    Mesa.pile(holder, [item(mk('Q', 12, '♦'), cls)], []);
  });

  Mesa.pile($('#felt-pile'), [item(mk('3', 3, '♥')), item(mk('9', 9, '♠')), item(mk('4', 4, '♣'))], []);
}

/* ---- Cor e contraste ---------------------------------------------------- */
const TOKENS = [
  ['--tv-wood-3', 'Madeira (fundo)'], ['--tv-wood-2', 'Madeira 2'], ['--tv-wood-1', 'Madeira 1'],
  ['--tv-rim', 'Borda da mesa'], ['--tv-felt-1', 'Feltro'], ['--tv-felt-2', 'Feltro escuro'],
  ['--tv-brass', 'Latão (ação)'], ['--tv-brass-hi', 'Latão claro'], ['--tv-brass-dk', 'Latão escuro'],
  ['--tv-cream', 'Creme (texto)'], ['--tv-cream-dim', 'Creme apagado'], ['--tv-danger', 'Perigo'],
  ['--tv-success', 'Pronto'], ['--tv-cold', 'Frio (7)'], ['--tv-fire', 'Fogo (10)'],
  ['--tv-card-red', 'Carta vermelha'], ['--tv-suit-d', 'Ouros (4 cores)'], ['--tv-suit-c', 'Paus (4 cores)'],
  ['--tv-rare-common', 'Comum'], ['--tv-rare-uncommon', 'Incomum'], ['--tv-rare-rare', 'Raro'],
  ['--tv-rare-epic', 'Épico'], ['--tv-rare-mythic', 'Mítico'], ['--tv-rare-legendary', 'Lendário'], ['--tv-rare-duo', 'Duo'], ['--tv-rare-pact', 'Pacto']
];
const css = (name) => getComputedStyle(root).getPropertyValue(name).trim();
function parse(c) {
  const ctx = parse.ctx || (parse.ctx = document.createElement('canvas').getContext('2d'));
  ctx.fillStyle = '#000'; ctx.fillStyle = c;
  const v = ctx.fillStyle;
  if (v[0] === '#') return [1, 3, 5].map(i => parseInt(v.slice(i, i + 2), 16)).concat(1);
  const m = v.match(/[\d.]+/g).map(Number);
  return [m[0], m[1], m[2], m[3] == null ? 1 : m[3]];
}
const over = (fg, bg) => fg.slice(0, 3).map((x, i) => x * fg[3] + bg[i] * (1 - fg[3])).concat(1);
const lum = ([r, g, b]) => [r, g, b].map(v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; })
  .reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

function renderColors() {
  const sw = $('#swatches');
  sw.textContent = '';
  const tb = $('#contrast tbody');
  tb.textContent = '';
  if (state.visual !== 'taverna') {
    sw.textContent = 'Os tokens da Taverna só existem com o visual Taverna.';
    return;
  }
  TOKENS.forEach(([name, label]) => {
    const d = document.createElement('div');
    d.className = 'st-sw';
    const i = document.createElement('i');
    i.style.background = `var(${name})`;
    const s = document.createElement('span');
    s.textContent = label;
    const sm = document.createElement('small');
    sm.textContent = `${name} ${css(name)}`;
    s.append(sm);
    d.append(i, s);
    sw.append(d);
  });
  const wood = parse(css('--tv-wood-2'));
  const glass = over(parse(css('--tv-glass')), wood);
  const PAIRS = [
    ['Texto creme na madeira', '--tv-cream', wood, 4.5],
    ['Texto apagado na madeira', '--tv-cream-dim', wood, 4.5],
    ['Latão na madeira (títulos)', '--tv-brass', wood, 3],
    ['Texto creme no vidro', '--tv-cream', glass, 4.5],
    ['Latão no vidro (de quem é a vez)', '--tv-brass', glass, 3],
    ['Texto do botão de latão (parte escura)', '--tv-brass-ink', parse('#c8902f'), 4.5],
    ['Texto do Pegar monte (parte clara)', '--tv-danger-ink', parse(css('--tv-danger-hi')), 4.5],
    ['Texto do Pronto', '--tv-success-ink', parse('#5aa87a'), 4.5],
    ['Carta: preto na face', '--tv-card-ink', parse(css('--tv-card-face-2')), 4.5],
    ['Carta: vermelho na face', '--tv-card-red', parse(css('--tv-card-face-2')), 4.5],
    ['Carta: ouros azul (4 cores)', '--tv-suit-d', parse(css('--tv-card-face-2')), 4.5],
    ['Carta: paus verde (4 cores)', '--tv-suit-c', parse(css('--tv-card-face-2')), 4.5],
    ['Coringa', '--tv-card-joker', parse('#f1d9a0'), 4.5],
    ['Selo do poder', '--tv-brass-ink', parse(css('--tv-brass')), 4.5],
    ['Texto no feltro (centro)', '--tv-felt-ink', parse(css('--tv-felt-1')), 4.5],
    ['Foco na madeira', '--tv-focus', wood, 3]
  ];
  PAIRS.forEach(([label, fgName, bg, min]) => {
    const fg = parse(css(fgName));
    const r = ratio(fg, bg);
    const tr = document.createElement('tr');
    const chip = document.createElement('span');
    chip.className = 'st-chip';
    chip.textContent = 'Aa 4♣';
    chip.style.color = `rgb(${fg.slice(0, 3).join(',')})`;
    chip.style.background = `rgb(${bg.slice(0, 3).map(Math.round).join(',')})`;
    const cells = [label, chip, `${r.toFixed(2)} : 1`, `${min} : 1`];
    cells.forEach((c, k) => {
      const td = document.createElement('td');
      td.append(c);
      if (k === 2) td.className = r >= min ? 'ok' : 'bad';
      tr.append(td);
    });
    tb.append(tr);
  });
}

/* ---- Texto, espaço, raio, elevação, movimento --------------------------- */
function renderScales() {
  const type = $('#type-scale');
  type.textContent = '';
  [['92', 'd', '10!'], ['40', 'd', 'Shithead!'], ['28', 'd', 'Ajustes'], ['20', 'd', 'Sua vez · Jogar (2)'],
    ['17', 'd', '0:12 · Monte 18'], ['15', 'b', 'Jogue uma ou mais cartas de mesmo valor, iguais ou maiores que a do topo.'],
    ['13', 'b', 'Lola jogou 1× 4♣ · próximo: Tio Barnabé'], ['11', 'b', 'jogando… · caiu · esperando']].forEach(([px, f, txt]) => {
    const d = document.createElement('div');
    const s = document.createElement('small');
    s.textContent = `${px} px ${f === 'd' ? 'Display' : 'Barlow'}`;
    const p = document.createElement('p');
    p.className = f;
    p.style.fontSize = px + 'px';
    p.textContent = txt;
    d.append(s, p);
    type.append(d);
  });
  const sp = $('#spacing');
  sp.textContent = '';
  [1, 2, 3, 4, 5, 6, 8].forEach(n => {
    const d = document.createElement('div');
    const i = document.createElement('i');
    i.style.width = `var(--tv-sp-${n}, ${n * 4}px)`;
    d.append(i, `sp-${n} · ${n * 4}`);
    sp.append(d);
  });
  const ra = $('#radii');
  ra.textContent = '';
  ['xs', 'sm', 'md', 'lg', 'xl'].forEach(n => {
    const d = document.createElement('div');
    d.style.borderRadius = `var(--tv-r-${n}, 12px)`;
    d.textContent = `r-${n} ${css('--tv-r-' + n)}`;
    ra.append(d);
  });
  const el = $('#elev');
  el.textContent = '';
  ['1', '2', '3', 'press'].forEach(n => {
    const d = document.createElement('div');
    d.style.boxShadow = `var(--tv-elev-${n})`;
    d.textContent = `elev-${n}`;
    el.append(d);
  });
  const sg = $('#springs');
  sg.textContent = '';
  ['--spring-snappy', '--spring-soft', '--spring-bouncy', '--ease-out'].forEach(n => {
    const d = document.createElement('div');
    const t = document.createElement('span');
    t.className = 'track';
    const dot = document.createElement('i');
    dot.className = 'dot';
    dot.style.transitionTimingFunction = `var(${n}, ease)`;
    t.append(dot);
    d.append(n, t);
    sg.append(d);
  });
  const rm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  $('#rm-state').textContent = rm ? 'Agora: movimento reduzido LIGADO neste aparelho.' : 'Agora: movimento normal.';
}

/* ---- Ícones (o sprite vem do próprio index.html: pacote único) ------------ */
const ICONS = [
  ['back', 'Voltar'], ['forward', 'Avançar'], ['settings', 'Ajustes'], ['sound', 'Som'], ['mute', 'Mudo'],
  ['play', 'Jogar'], ['users', 'Amigos'], ['enter', 'Entrar'], ['exit', 'Sair'], ['cap', 'Tutorial'],
  ['trophy', 'Placar'], ['table', 'Mesa'], ['camera', 'Câmera'], ['image', 'Foto'], ['share', 'Compartilhar'],
  ['lock', 'Trancar'], ['unlock', 'Abrir'], ['hand', 'Lado da mão'], ['list', 'Jogadas'], ['book', 'Regras'],
  ['download', 'Baixar'], ['copy', 'Copiar'], ['phone', 'Instalar'], ['plus', 'Novo'], ['pencil', 'Editar'],
  ['close', 'Fechar'], ['sliders', 'Personalizar'], ['fast', 'Acelerar']
];
const NEW_ICONS = [
  ['skull', 'Placar de derrotas', '💀'], ['fire', '10 · monte quente', '🔥'], ['swap', 'Coringa', '🔄'],
  ['again', '2 · de novo', '↺'], ['down', '7 ou menos', '↓'], ['reverse', 'Inverter', '4 iguais'],
  ['check', 'Pronto', '✔ ✅'], ['star', 'Destaque', '★'], ['clock', 'Cronômetro', '⏰ ⏱'],
  ['bolt', 'Rápido', '⚡'], ['eye', 'Ver cartas', '👁'], ['folder', 'Log', '📁'], ['bot', 'Bot', '🤖'],
  ['medal', 'Pódio', '🥇 🥈 🥉'], ['party', 'Vitória', '🎉'], ['sleep', 'Dormiu', '💤'],
  ['direction', 'Sentido do jogo', '↻'], ['more', 'Mais opções', '⋯'], ['fan', 'Ver leque', 'novo'],
  ['summary', 'Resumo da mão', 'novo'], ['coin', 'Fichas (Escalada)', '🪙'], ['map', 'Mapa do ciclo', 'novo'],
  ['relic', 'Relíquia', 'novo'], ['target', 'Marcado (Escalada)', '🎯'], ['frost', 'Gelado (Escalada)', '❄️'],
  ['cut', 'Desfalcado (Escalada)', '✂️'], ['anchor', 'Sobrecarregado (Escalada)', '⚓']
];
async function renderIcons() {
  try {
    const txt = await (await fetch('../index.html', { cache: 'no-cache' })).text();
    const doc = new DOMParser().parseFromString(txt, 'text/html');
    const sprite = doc.querySelector('svg.start-hidden');
    if (sprite) $('#sprite-host').append(document.importNode(sprite, true));
  } catch (e) { /* sem o sprite, os ícones ficam vazios */ }
  const box = $('#icons');
  box.textContent = '';
  const add = ([id, label, was], isNew) => {
    const d = document.createElement('div');
    if (isNew) d.className = 'new';
    d.innerHTML = `<svg class="ico" aria-hidden="true"><use href="#i-${id}"/></svg>`;
    const b = document.createElement('b');
    b.textContent = label;
    d.append(b, isNew ? `no lugar de ${was}` : `i-${id}`);
    box.append(d);
  };
  ICONS.forEach(x => add(x, false));
  NEW_ICONS.forEach(x => add(x, true));
}

/* ---- Som e vibração ------------------------------------------------------ */
function renderSense() {
  const tb = $('#sense tbody');
  tb.textContent = '';
  Object.entries(SENSACOES).forEach(([ev, l]) => {
    const tr = document.createElement('tr');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-secondary btn-xs';
    btn.textContent = 'Tocar';
    btn.addEventListener('click', () => {
      SoundEngine.init && state.sound === 'on' && SoundEngine.init();
      sentir(ev, { sound: sound() });
    });
    [ev.replace(/_/g, ' '), l.som || '—', l.vibra == null ? '—' : [].concat(l.vibra).join(' · '), l.visual,
      l.hoje === true ? 'sim' : (l.hoje || '—'), btn].forEach(c => {
      const td = document.createElement('td');
      td.append(c);
      tr.append(td);
    });
    tb.append(tr);
  });
}

/* ---- Interruptores (só nesta página) ------------------------------------- */
function syncSwitches() {
  document.querySelectorAll('.st-switch button').forEach(b => b.setAttribute('aria-pressed', String(state[b.dataset.k] === b.dataset.v)));
  root.dataset.visual = state.visual;
  root.dataset.suits = state.suits;
  root.dataset.back = state.back;
  root.dataset.felt = state.felt;
}
document.querySelector('.st-switches').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-k]');
  if (!b) return;
  state[b.dataset.k] = b.dataset.v;
  syncSwitches();
  renderAll();
});
$('#btn-run-springs').addEventListener('click', () => $('#springs').classList.toggle('go'));

function renderAll() {
  renderCards();
  renderColors();
  renderScales();
}
syncSwitches();
renderAll();
renderSense();
renderIcons();
// As fontes chegam depois da primeira pintura: medir de novo não é preciso, só redesenhar o texto
if (document.fonts && document.fonts.ready) document.fonts.ready.then(renderScales);
