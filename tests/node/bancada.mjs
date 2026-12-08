// Bancada: o jogo inteiro (tela, sessão, rede) rodando em Node, sem navegador.
// Carrega o núcleo de verdade (Core, Mods, IA...) e os scripts clássicos de js/arquivos.js
// num contexto separado (vm), com um navegador falso que dá para controlar:
//   - DOM falso: cada id é um elemento que guarda classes, atributos e ouvintes;
//     clicar('btn-play-bots') roda o ouvinte de verdade do jogo;
//   - relógio falso: setTimeout/setInterval/Date.now só andam com avancar(ms);
//   - PeerJS falso: salas registradas numa "rede" compartilhada; código sem sala
//     responde 'peer-unavailable', como o servidor do PeerJS;
//   - Store num Map (armazenamento do aparelho), som e desenho da mesa mudos.
//
// Uso (veja tests/node/cenarios/):
//   const b = await criarBancada();
//   b.clicar('btn-play-bots'); await b.avancar(5000);
//   b.ler('G').phase   → lê qualquer variável global do jogo (let/const/function)
//   b.ler('isHost = false')  → executa código no escopo do jogo (avisos: console.warn/error do jogo)
// Ajudantes de cenário: mesaLocal, partidaEscalada, falharEntrada, abrirConvite,
// trocarEProntos, minhaVez, tocar, jogar, esperarMinhaVez.
import vm from 'node:vm';
import { resolve } from 'node:path';
import { RAIZ, CASA, carregarNucleo, lerArquivo, lcg, hex } from './comum.mjs';

const nucleo = await carregarNucleo();
// A IA e o núcleo rodam no Node (fora do vm): o sorteio deles também fica previsível
Math.random = lcg(0x5eed);
const modulo = (p) => import(resolve(RAIZ, p));
const [{ AppConfig }, sanitizar, { HISTORY_MAX, historyBefore, addHistory, historyText }, { Rng }] = await Promise.all([
  modulo('js/config.js'), modulo('js/rede/sanitizar.js'), modulo('js/nucleo/historico.js'), modulo('js/nucleo/sorteio.js')]);

// "Qualquer coisa": dá para chamar, criar com new, ler qualquer campo; vira '' ou 0 quando preciso.
// Só para o que não importa à lógica (som, desenho da mesa, log).
const qualquer = (() => {
  const p = new Proxy(function () {}, {
    get(_, k) {
      if (k === Symbol.toPrimitive) return (dica) => (dica === 'number' ? 0 : '');
      if (k === Symbol.iterator) return function* () {};
      if (k === 'then') return undefined; // não é uma Promise
      if (k === 'length') return 0;
      return p;
    },
    apply: () => p, construct: () => p, has: () => true, set: () => true
  });
  return p;
})();

/* ---- Relógio falso ---------------------------------------------------------------- */
function criarRelogio() {
  let agora = 1_800_000_000_000, seq = 1;
  const fila = new Map(); // id → { quando, fn, args, cada }
  const agendar = (fn, ms, args, cada) => {
    const id = seq++;
    if (typeof fn === 'function') fila.set(id, { quando: agora + Math.max(0, +ms || 0), fn, args, cada, ordem: id });
    return id;
  };
  return {
    agora: () => agora,
    setTimeout: (fn, ms, ...args) => agendar(fn, ms, args, 0),
    setInterval: (fn, ms, ...args) => agendar(fn, ms, args, Math.max(1, +ms || 0)),
    clear: (id) => { fila.delete(id); },
    // Roda, em ordem, tudo que vence até agora+ms (e o que isso agendar no caminho)
    async avancar(ms, aoRodar) {
      const fim = agora + ms;
      for (let guarda = 0; guarda < 200000; guarda++) {
        await new Promise(r => setImmediate(r)); // deixa as Promises do jogo andarem
        let prox = null;
        for (const [id, t] of fila) if (t.quando <= fim && (!prox || t.quando < prox[1].quando || (t.quando === prox[1].quando && t.ordem < prox[1].ordem))) prox = [id, t];
        if (!prox) break;
        const [id, t] = prox;
        agora = Math.max(agora, t.quando);
        if (t.cada) { t.quando = agora + t.cada; t.ordem = seq++; } else fila.delete(id);
        try { t.fn(...(t.args || [])); } catch (e) { aoRodar(e); }
      }
      agora = Math.max(agora, fim);
      await new Promise(r => setImmediate(r));
    }
  };
}

/* ---- DOM falso -------------------------------------------------------------------- */
function criarDom(registrarErro) {
  const porId = new Map();
  const ouvintesDoc = {};
  const evento = (type, alvo, extra = {}) => ({
    type, target: alvo, currentTarget: alvo, defaultPrevented: false, clientX: 0, clientY: 0, pointerId: 1, button: 0,
    touches: [], changedTouches: [], key: '', preventDefault() { this.defaultPrevented = true; }, stopPropagation() {},
    stopImmediatePropagation() {}, ...extra
  });
  const disparar = (ouvintes, ev) => (ouvintes[ev.type] || []).slice().forEach(f => {
    try { typeof f === 'function' ? f(ev) : f.handleEvent(ev); } catch (e) { registrarErro(e); }
  });
  const rect = () => ({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0 });
  const animacao = () => ({ finished: Promise.resolve(), onfinish: null, cancel() {}, finish() {}, play() {}, pause() {} });
  function elemento(tag = 'div', id = '') {
    const ouvintes = {}, classes = new Set(), attrs = {}, estilo = {};
    const el = {
      id, tagName: String(tag).toUpperCase(), nodeName: String(tag).toUpperCase(), nodeType: 1,
      hidden: false, disabled: false, checked: false, open: false, value: '', textContent: '', innerHTML: '', innerText: '',
      title: '', src: '', href: '', type: '', name: '', placeholder: '', files: [], options: [], selectedIndex: 0,
      dataset: {}, children: [], childNodes: [], parentNode: null, parentElement: null, firstChild: null, lastChild: null,
      firstElementChild: null, lastElementChild: null, nextSibling: null, previousSibling: null, isConnected: true,
      offsetWidth: 0, offsetHeight: 0, offsetLeft: 0, offsetTop: 0, clientWidth: 390, clientHeight: 844,
      scrollWidth: 0, scrollHeight: 0, scrollTop: 0, scrollLeft: 0,
      style: new Proxy(estilo, { get: (o, k) => (k === 'setProperty' ? (n, v) => { o[n] = v; } : k === 'removeProperty' ? (n) => { delete o[n]; } : k === 'getPropertyValue' ? (n) => o[n] || '' : (o[k] ?? '')) }),
      classList: {
        add: (...c) => c.forEach(x => classes.add(x)), remove: (...c) => c.forEach(x => classes.delete(x)),
        contains: (c) => classes.has(c), replace: (a, b) => { classes.delete(a); classes.add(b); },
        toggle: (c, f) => { const on = f === undefined ? !classes.has(c) : !!f; on ? classes.add(c) : classes.delete(c); return on; },
        get length() { return classes.size; }, [Symbol.iterator]: () => classes.values()
      },
      get className() { return [...classes].join(' '); },
      set className(v) { classes.clear(); String(v).split(/\s+/).filter(Boolean).forEach(c => classes.add(c)); },
      addEventListener: (t, f) => { if (f) (ouvintes[t] = ouvintes[t] || []).push(f); },
      removeEventListener: (t, f) => { if (ouvintes[t]) ouvintes[t] = ouvintes[t].filter(x => x !== f); },
      dispatchEvent: (ev) => { disparar(ouvintes, ev); return true; },
      click: () => { if (!el.disabled) disparar(ouvintes, evento('click', el)); },
      disparar: (tipo, extra) => disparar(ouvintes, evento(tipo, el, extra)),
      ouvintes,
      setAttribute: (k, v) => { attrs[k] = String(v); if (k === 'id') { el.id = String(v); porId.set(el.id, el); } }, getAttribute: (k) => (k in attrs ? attrs[k] : null),
      removeAttribute: (k) => { delete attrs[k]; }, hasAttribute: (k) => k in attrs, toggleAttribute: (k, f) => { const on = f === undefined ? !(k in attrs) : !!f; on ? (attrs[k] = '') : delete attrs[k]; return on; },
      appendChild: (c) => { el.children.push(c); if (c && typeof c === 'object') c.parentNode = c.parentElement = el; return c; },
      append: (...cs) => cs.forEach(c => el.appendChild(typeof c === 'string' ? { nodeType: 3, textContent: c } : c)), // texto vira nó de texto, como no navegador
      prepend: (...cs) => { el.children.unshift(...cs); cs.forEach(c => { if (c && typeof c === 'object') c.parentNode = c.parentElement = el; }); },
      insertBefore: (c) => el.appendChild(c), removeChild: (c) => { el.children = el.children.filter(x => x !== c); return c; },
      replaceChildren: (...cs) => { el.children = []; cs.forEach(c => el.appendChild(c)); },
      // remove: sai do pai e do índice de ids (antes não fazia nada, e uma caixa removida, como a
      // escolha rápida da Escalada, continuava achável pelas consultas das cenas)
      remove: () => {
        const pai = el.parentNode;
        if (pai && Array.isArray(pai.children)) pai.children = pai.children.filter(x => x !== el);
        el.parentNode = el.parentElement = null;
        if (el.id && porId.get(el.id) === el) porId.delete(el.id);
      },
      replaceWith: () => {}, before: () => {}, after: () => {},
      cloneNode: () => elemento(tag), querySelector: () => elemento(), querySelectorAll: () => [], getElementsByTagName: () => [],
      getElementsByClassName: () => [], closest: () => null, contains: () => false, matches: () => false,
      getBoundingClientRect: rect, getClientRects: () => [], focus: () => {}, blur: () => {}, select: () => {},
      scrollIntoView: () => {}, scrollTo: () => {}, scrollBy: () => {}, animate: animacao, getAnimations: () => [],
      insertAdjacentHTML: () => {}, insertAdjacentElement: (_, c) => c, insertAdjacentText: () => {},
      setPointerCapture: () => {}, releasePointerCapture: () => {}, hasPointerCapture: () => false,
      showModal: () => { el.open = true; }, show: () => { el.open = true; }, close: () => { el.open = false; },
      play: () => Promise.resolve(), pause: () => {}, load: () => {}, getContext: () => qualquer, toDataURL: () => '',
      reset: () => {}, submit: () => {}, requestSubmit: () => {}, checkValidity: () => true
    };
    // O primeiro e o último filho seguem a lista (ex.: o rótulo do Confirmar da oferta é o último filho)
    Object.defineProperty(el, 'firstChild', { get: () => el.children[0] || null, set: () => {} });
    Object.defineProperty(el, 'lastChild', { get: () => el.children[el.children.length - 1] || null, set: () => {} });
    return el;
  }
  const corpo = elemento('body'), raiz = elemento('html'), cabeca = elemento('head');
  const documento = {
    body: corpo, documentElement: raiz, head: cabeca, visibilityState: 'visible', hidden: false, readyState: 'complete',
    title: '', cookie: '', referrer: '', activeElement: corpo, fonts: { ready: Promise.resolve(), load: () => Promise.resolve([]) },
    fullscreenElement: null, pointerLockElement: null, scrollingElement: raiz,
    getElementById: (id) => {
      if (!porId.has(id)) { const e = elemento('div', id); e.parentNode = e.parentElement = elemento('div'); porId.set(id, e); }
      return porId.get(id);
    },
    createElement: (t) => elemento(t), createElementNS: (_, t) => elemento(t), createTextNode: (t) => ({ nodeType: 3, textContent: t }),
    createDocumentFragment: () => elemento('#fragment'), createComment: () => ({ nodeType: 8 }),
    querySelector: (s) => documento.getElementById('?' + s), querySelectorAll: () => [], getElementsByClassName: () => [], getElementsByTagName: () => [],
    addEventListener: (t, f) => { if (f) (ouvintesDoc[t] = ouvintesDoc[t] || []).push(f); },
    removeEventListener: (t, f) => { if (ouvintesDoc[t]) ouvintesDoc[t] = ouvintesDoc[t].filter(x => x !== f); },
    dispatchEvent: (ev) => { disparar(ouvintesDoc, ev); return true; },
    elementFromPoint: () => null, elementsFromPoint: () => [], hasFocus: () => true, exitFullscreen: () => Promise.resolve(),
    execCommand: () => false, getSelection: () => qualquer
  };
  /* Consulta de verdade para os testes (o querySelector do jogo devolve sempre um elemento, para
     o jogo não quebrar): percorre a árvore a partir do body e dos elementos com id. Seletores
     simples: tag, #id, .classe (várias), [atributo] e descendente com espaço. */
  const raizes = () => [corpo, ...porId.values()];
  const filhos = (e) => (e && Array.isArray(e.children) ? e.children.filter(c => c && typeof c === 'object' && c.nodeType === 1) : []);
  function casa(e, simples) {
    const m = simples.match(/^([a-zA-Z0-9-]*)((?:[#.][\w-]+|\[[\w-]+(?:="[^"]*")?\])*)$/);
    if (!m) return false;
    if (m[1] && e.tagName !== m[1].toUpperCase()) return false;
    for (const p of m[2].match(/[#.][\w-]+|\[[^\]]+\]/g) || []) {
      if (p[0] === '#' && e.id !== p.slice(1) && e.getAttribute('id') !== p.slice(1)) return false;
      if (p[0] === '.' && !e.classList.contains(p.slice(1))) return false;
      if (p[0] === '[') { const [k, v] = p.slice(1, -1).split('='); const a = e.getAttribute(k); if (a == null || (v != null && a !== v.replace(/"/g, ''))) return false; }
    }
    return true;
  }
  function todos(sel) {
    const partes = sel.trim().split(/\s+/);
    const vistos = new Set(), out = [];
    const descer = (e, i, dentro) => {
      if (!e || vistos.has(e + '|' + i)) return;
      const ok = casa(e, partes[i]);
      if (ok && i === partes.length - 1 && dentro && !out.includes(e)) out.push(e);
      filhos(e).forEach(f => { descer(f, i, true); if (ok && i < partes.length - 1) descer(f, i + 1, true); });
    };
    raizes().forEach(r0 => { descer(r0, 0, true); });
    return out;
  }
  // Texto de um elemento (o texto fica nos filhos: strings, nós de texto e elementos)
  const texto = (e) => (Array.isArray(e && e.children) && e.children.length
    ? e.children.map(c => (typeof c === 'string' ? c : c && c.nodeType === 3 ? c.textContent : texto(c))).join('')
    : (e && e.textContent) || '');
  documento.__consulta = todos; // as cenas (tests/cenas.js) usam esta, quando existe
  return { documento, todos, texto };
}

/* ---- Rede falsa (PeerJS) ---------------------------------------------------------- */
// Compartilhável entre duas bancadas (host e convidado) para testar uma sala de verdade.
// semLigacao = true: a sala existe, mas a conexão nunca abre (rede que bloqueia a ligação direta).
export function criarRede() {
  return { pares: new Map(), semLigacao: false }; // id do peer → Peer falso aberto
}
function criarPeerFalso(rede, relogio) {
  const emissor = () => {
    const ouv = {};
    return {
      on(t, f) { (ouv[t] = ouv[t] || []).push(f); return this; },
      off(t, f) { if (ouv[t]) ouv[t] = ouv[t].filter(x => x !== f); return this; },
      emitir(t, ...a) { (ouv[t] || []).slice().forEach(f => f(...a)); }
    };
  };
  const idAleatorio = () => 'peer-' + Math.random().toString(36).slice(2, 10);
  function conexao(peerLocal, peerRemotoId, metadata) {
    const c = Object.assign(emissor(), {
      open: false, peer: peerRemotoId, metadata, label: 'dc', serialization: 'json', reliable: true,
      peerConnection: { iceConnectionState: 'connected', getStats: () => Promise.resolve(new Map()), addEventListener() {} },
      outro: null,
      send(d) {
        if (!c.open || !c.outro) return;
        const copia = JSON.parse(JSON.stringify(d)), alvo = c.outro;
        alvo.relogio.setTimeout(() => { if (alvo.open) alvo.emitir('data', copia); }, 1);
      },
      close() {
        if (!c.open) return;
        c.open = false; relogio.setTimeout(() => c.emitir('close'), 0);
        const o = c.outro; if (o && o.open) { o.open = false; o.relogio.setTimeout(() => o.emitir('close'), 0); }
      },
      relogio, local: peerLocal
    });
    return c;
  }
  return class Peer {
    constructor(a, b) {
      const id = typeof a === 'string' ? a : idAleatorio();
      Object.assign(this, emissor());
      this.id = id; this.options = typeof a === 'string' ? b : a; this.open = false; this.destroyed = false; this.disconnected = false;
      this.connections = {};
      relogio.setTimeout(() => {
        if (this.destroyed) return;
        if (rede.pares.has(id)) { this.emitir('error', Object.assign(new Error('ID is taken'), { type: 'unavailable-id' })); return; }
        rede.pares.set(id, this); this.open = true; this.emitir('open', id);
      }, 5);
    }
    connect(remotoId, opts = {}) {
      const c = conexao(this, remotoId, opts.metadata);
      relogio.setTimeout(() => {
        const remoto = rede.pares.get(remotoId);
        if (!remoto || remoto.destroyed) { this.emitir('error', Object.assign(new Error('Could not connect to peer ' + remotoId), { type: 'peer-unavailable' })); return; }
        if (rede.semLigacao) return; // fica abrindo para sempre, sem erro
        const r = conexao(remoto, this.id, opts.metadata);
        r.relogio = remoto.__relogio; c.outro = r; r.outro = c;
        remoto.emitir('connection', r);
        c.open = true; r.open = true;
        r.relogio.setTimeout(() => r.emitir('open'), 1);
        relogio.setTimeout(() => c.emitir('open'), 2);
      }, 10);
      return c;
    }
    get __relogio() { return relogio; }
    disconnect() { this.disconnected = true; }
    reconnect() { this.disconnected = false; }
    destroy() { if (this.destroyed) return; this.destroyed = true; this.open = false; if (rede.pares.get(this.id) === this) rede.pares.delete(this.id); }
    // para os cenários: derrubar a conexão com o servidor de sinalização
    cair() { this.disconnected = true; this.emitir('disconnected'); }
  };
}

/* ---- A bancada --------------------------------------------------------------------- */
export async function criarBancada({ rede = criarRede(), busca = '', armazenado = {}, largura = 390, altura = 844, semente = 1 } = {}) {
  const erros = [];
  const registrarErro = (e) => erros.push(e);
  const relogio = criarRelogio();
  const { documento, todos, texto } = criarDom(registrarErro);
  const loja = new Map(Object.entries(armazenado));
  const Store = {
    get: (k, fb = null) => (loja.has(k) ? loja.get(k) : fb),
    set: (k, v) => { loja.set(k, String(v)); return true; },
    remove: (k) => { loja.delete(k); },
    keys: () => [...loja.keys()]
  };
  const armazenamentoWeb = {
    getItem: (k) => (loja.has(k) ? loja.get(k) : null), setItem: (k, v) => loja.set(k, String(v)),
    removeItem: (k) => loja.delete(k), clear: () => loja.clear(), key: (i) => [...loja.keys()][i] ?? null, get length() { return loja.size; }
  };
  // Math.random previsível (embaralhar, ids): a mesma semente repete o cenário
  const aleatorio = lcg(semente);

  const ctx = vm.createContext({});
  const g = vm.runInContext('this', ctx);
  const DataFalsa = vm.runInContext(`(agora) => class extends Date {
    constructor(...a) { if (a.length) super(...a); else super(agora()); }
    static now() { return agora(); }
  }`, ctx)(relogio.agora);
  g.Math.random = aleatorio;
  const avisos = [];
  const navegacoes = []; // location.replace/assign pedidos pelo jogo (ex.: recarregar para atualizar)
  Object.assign(g, {
    self: g, window: g, globalThis: g, top: g, parent: g, Date: DataFalsa,
    location: { hostname: 'localhost', pathname: '/', search: busca, hash: '', href: 'http://localhost/' + busca, origin: 'http://localhost', protocol: 'http:', host: 'localhost', reload() {}, replace: (u) => navegacoes.push(String(u)), assign: (u) => navegacoes.push(String(u)) },
    document: documento, navigator: { userAgent: 'bancada', language: 'pt-BR', onLine: true, maxTouchPoints: 5, vibrate: () => true, clipboard: { writeText: () => Promise.resolve() }, share: undefined, serviceWorker: undefined, wakeLock: undefined },
    localStorage: armazenamentoWeb, sessionStorage: armazenamentoWeb, indexedDB: undefined,
    innerWidth: largura, innerHeight: altura, devicePixelRatio: 2, visualViewport: null,
    matchMedia: (q) => ({ matches: /orientation:\s*landscape/.test(q) ? largura > altura : false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }),
    requestAnimationFrame: (f) => relogio.setTimeout(() => f(relogio.agora()), 16), cancelAnimationFrame: relogio.clear,
    setTimeout: relogio.setTimeout, clearTimeout: relogio.clear, setInterval: relogio.setInterval, clearInterval: relogio.clear,
    queueMicrotask, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => true,
    history: { pushState() {}, replaceState() {}, back() {}, state: null, length: 1 }, screen: { orientation: { type: 'portrait-primary', addEventListener() {} } },
    performance: { now: () => relogio.agora() },
    crypto: { getRandomValues: (a) => { for (let i = 0; i < a.length; i++) a[i] = Math.floor(aleatorio() * 2 ** (8 * (a.BYTES_PER_ELEMENT || 1))); return a; }, randomUUID: () => 'u' + Math.floor(aleatorio() * 1e12), subtle: globalThis.crypto.subtle }, fetch: () => new Promise(() => {}),
    console: { log() {}, info() {}, debug() {}, warn: (...a) => avisos.push(a.join(' ')), error: (...a) => avisos.push(a.join(' ')) },
    CSS: { escape: (s) => String(s).replace(/[^\w-]/g, (c) => '\\' + c), supports: () => true },
    TextEncoder, TextDecoder, URL, URLSearchParams, Blob: qualquer, FileReader: qualquer, structuredClone, atob, btoa, alert: () => {}, confirm: () => true, prompt: () => null,
    Peer: criarPeerFalso(rede, relogio), QRCode: qualquer, MutationObserver: qualquer, ResizeObserver: qualquer, IntersectionObserver: qualquer,
    Image: qualquer, Audio: qualquer, AudioContext: qualquer, webkitAudioContext: qualquer, Node: qualquer, Event: function (t) { this.type = t; }, CustomEvent: function (t, o) { this.type = t; this.detail = o && o.detail; },
    PointerEvent: qualquer, getComputedStyle: () => ({ getPropertyValue: () => '' }), scrollTo: () => {}, open: () => null,
    // o que a ponte (js/ponte.js) publica em window: o núcleo de verdade, o resto falso
    AppConfig, ...nucleo, Rng: { ...Rng, newSeed: () => hex(aleatorio) }, Store, LogDB: qualquer, AvatarModule: qualquer, NetLog: qualquer, LoggerModule: qualquer,
    SoundEngine: qualquer, Mesa: qualquer, Aparencia: { get: () => ({}), set: () => ({}), apply() {}, OPTIONS: {}, DEFAULTS: {} },
    Retransmissao: { getIceServers: () => Promise.resolve({ servers: [], source: 'teste' }), forgetIceServers() {}, prefetch() {} }, Efeitos: qualquer,
    PlayHistory: { MAX: HISTORY_MAX, before: historyBefore, add: addHistory, text: historyText }, ...sanitizar
  });
  vm.runInContext(lerArquivo('js/arquivos.js'), ctx, { filename: 'js/arquivos.js' });
  for (const arq of g.ARQUIVOS.JOGO) {
    try { vm.runInContext(lerArquivo(arq), ctx, { filename: arq }); }
    catch (e) { throw new Error(`bancada: ${arq} quebrou ao carregar: ${e.message}`); }
  }
  await relogio.avancar(0, registrarErro);

  const ler = (expr) => vm.runInContext(expr, ctx);
  const b = {
    g, ctx, rede, erros, avisos, navegacoes, loja, relogio, el: (id) => documento.getElementById(id), ler,
    // Consultas de verdade (o querySelector do jogo nunca devolve null): achar('.esc-oferta'),
    // acharTodos('#esc-escolha button'), comTexto('button', /Não usar/), texto(elemento)
    acharTodos: (sel) => todos(sel), achar: (sel) => todos(sel)[0] || null, texto,
    comTexto: (sel, re) => todos(sel).find(e => (re instanceof RegExp ? re : new RegExp(re)).test(texto(e))) || null,
    // Monta uma cena de tests/cenas.js e confere o que dá sem layout (as de toque e medida são puladas)
    cena(nome) {
      if (!g.Cenas) vm.runInContext(lerArquivo('tests/cenas.js'), ctx, { filename: 'tests/cenas.js' });
      g.Cenas.montar(nome);
      return g.Cenas.conferir(nome);
    },
    avancar: (ms = 0) => relogio.avancar(ms, registrarErro),
    clicar(id) { documento.getElementById(id).click(); return b; },
    // avisos de jogada inválida (showInvalidWarning) desde o começo
    avisosDeJogada: [],
    eu() { const G = ler('G'); return G && (G.players.find(p => p.id === ler('myPlayerId')) || null); },
    minhaVez() { const G = ler('G'); const me = b.eu(); return !!(G && me && G.phase === 'PLAY' && G.players[G.turnIdx] === me); },
    papel: () => ler('Sessao.papel()'),
    // Transições da sessão que deixaram um papel inválido (conferidas a cada transição)
    sessaoInvalida: [],

    /* ---- ajudantes de cenário ---- */
    // Entra num código de sala que não existe e espera o aviso de sala inexistente
    async falharEntrada(codigo = 'XKR7W') {
      ler('joinRoom')(codigo);
      await b.avancar(3000);
      return b;
    },
    // Abre a página por um link de convite (?sala=CODIGO): use criarBancada({ busca: '?sala=XKR7W' })
    // e depois este ajudante espera a tentativa de entrada.
    async abrirConvite() { await b.avancar(3000); return b; },
    // Partida local contra bots, pelo botão da tela inicial
    async mesaLocal() { b.clicar('btn-play-bots'); await b.avancar(50); return b; },
    // Escalada: grava uma run nova (opcional: partida, build de poderes, relíquias) e entra
    // na partida pelo mesmo caminho do botão "Jogar" da tela da run (EscaladaTela.jogar)
    async partidaEscalada({ partida = 1, build = {}, reliquias = [], semente = 'a'.repeat(32), regras = CASA } = {}) {
      const { Escalada } = nucleo;
      const run = { ...Escalada.novaRun({ modo: 'trilha', estilo: 'casa', regras, semente, agora: relogio.agora() }), partida, build, reliquias };
      Store.set(Escalada.chaveRun('trilha'), JSON.stringify(run));
      g.EscaladaTela.render('run');
      g.EscaladaTela.jogar();
      await b.avancar(50);
      return b;
    },
    // Fase de troca: confirma (sem trocar) e espera os bots
    async trocarEProntos() {
      const G = ler('G');
      if (G && G.phase === 'SWAP') b.clicar('btn-ready-swap');
      await b.avancar(200);
      const G2 = ler('G');
      if (G2 && G2.phase === 'SPEED_TIE') { await b.avancar(10000); }
      return b;
    },
    async esperarMinhaVez(limiteMs = 120000) {
      for (let t = 0; t < limiteMs && !b.minhaVez(); t += 500) {
        const G = ler('G'); if (!G || G.phase === 'GAMEOVER') break;
        await b.avancar(500);
      }
      return b.minhaVez();
    },
    // Toca numa carta (como o dedo): na troca seleciona/troca; na partida seleciona
    tocar(carta, origem = null) {
      const G = ler('G'), me = b.eu();
      const de = origem || (me.hand.some(c => c.id === carta.id) ? 'hand' : me.open.some(c => c.id === carta.id) ? 'open' : 'closed');
      ler('handleCardTap')(carta, de, me, b.minhaVez(), documento.createElement('div'));
      return b;
    },
    // Botão Jogar (o de verdade): joga as selecionadas, ou "Passar a vez" quando o Eco deixa.
    // Devolve se a mesa mudou (alguma carta saiu de você ou a vez passou).
    jogar() {
      const G = ler('G'), antes = G && JSON.stringify([G.turnIdx, G.discard.length, G.turnCounter]);
      b.clicar('btn-play-selected');
      const G2 = ler('G');
      return !!G2 && JSON.stringify([G2.turnIdx, G2.discard.length, G2.turnCounter]) !== antes;
    },
    // Uma carta da mão que dá para jogar agora (ou null)
    cartaJogavel() {
      const G = ler('G'), me = b.eu();
      const fonte = me.hand.length ? me.hand : me.open;
      return fonte.find(c => nucleo.RulesEngine.isCardPlayable(G, c)) || null;
    }
  };
  // Confere o papel do aparelho depois de cada transição da sessão (js/jogo/05-sessao.js)
  const Sessao = ler('Sessao');
  for (const nome of Object.keys(Sessao)) {
    if (['papel', 'conferir'].includes(nome)) continue;
    const orig = Sessao[nome];
    Sessao[nome] = (...a) => {
      const r = orig(...a);
      const erro = Sessao.conferir();
      if (erro) b.sessaoInvalida.push(nome + ': ' + erro);
      return r;
    };
  }
  // Guarda os avisos de jogada inválida (o que o jogador leria na tela)
  g.__anotarAviso = (msg) => b.avisosDeJogada.push(String(msg));
  vm.runInContext('showInvalidWarning = (function (orig) { return function (msg, ...r) { __anotarAviso(msg); return orig.call(this, msg, ...r); }; })(showInvalidWarning)', ctx);
  return b;
}

// Duas bancadas (host e convidado) andam juntas, em passos curtos, para as mensagens irem e voltarem
export async function avancarJuntos(bancadas, ms, passo = 20) {
  for (let t = 0; t < ms; t += passo) for (const b of bancadas) await b.avancar(passo);
}
