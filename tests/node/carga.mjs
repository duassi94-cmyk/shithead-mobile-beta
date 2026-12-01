// node tests/node/carga.mjs → ordem de carregamento dos scripts clássicos (js/arquivos.js).
// Os 19 arquivos de js/jogo/ e js/escalada-ui/ dividem o mesmo escopo global e rodam em ordem:
// um comando que roda ao carregar só pode usar o que já foi definido antes. Aqui eles rodam,
// na ordem da lista única, num contexto separado do Node, com o motor de verdade (Core, Mods...)
// e um "navegador" falso que aceita qualquer coisa (DOM, armazenamento, rede). Um nome usado
// antes de existir vira "X is not defined": é o erro que uma ordem errada causa na página.
import vm from 'node:vm';
import { RAIZ, carregarNucleo, lerArquivo } from './comum.mjs';
import { resolve } from 'node:path';

const nucleo = await carregarNucleo();
// "Qualquer coisa": dá para chamar, criar com new, ler qualquer campo; vira '' ou 0 quando preciso
const qualquer = (() => {
  const alvo = function () {};
  const p = new Proxy(alvo, {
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
const modulo = (p) => import(resolve(RAIZ, p));
const [{ AppConfig }, sanitizar, { HISTORY_MAX, historyBefore, addHistory, historyText }] = await Promise.all([
  modulo('js/config.js'), modulo('js/rede/sanitizar.js'), modulo('js/nucleo/historico.js')]);

const ctx = vm.createContext({});
const g = vm.runInContext('this', ctx);
Object.assign(g, {
  self: g, window: g, globalThis: g, location: { hostname: 'localhost', pathname: '/', search: '', hash: '', href: 'http://localhost/', origin: 'http://localhost' },
  document: qualquer, navigator: qualquer, localStorage: qualquer, sessionStorage: qualquer, indexedDB: qualquer,
  matchMedia: qualquer, requestAnimationFrame: () => 0, cancelAnimationFrame: () => {}, setTimeout: () => 0, clearTimeout: () => {},
  setInterval: () => 0, clearInterval: () => {}, addEventListener: () => {}, removeEventListener: () => {},
  history: qualquer, screen: qualquer, performance: { now: () => 0 }, crypto: globalThis.crypto, fetch: () => new Promise(() => {}),
  console, TextEncoder, TextDecoder, URL, URLSearchParams, Blob: qualquer, FileReader: qualquer, structuredClone, atob, btoa,
  Peer: qualquer, QRCode: qualquer, MutationObserver: qualquer, ResizeObserver: qualquer, Image: qualquer, Audio: qualquer,
  AudioContext: qualquer, Node: qualquer, Event: qualquer, CustomEvent: qualquer, PointerEvent: qualquer, getComputedStyle: () => qualquer,
  // o que a ponte (js/ponte.js) publica em window: o núcleo de verdade, o resto falso
  AppConfig, ...nucleo, Store: qualquer, LogDB: qualquer, AvatarModule: qualquer, NetLog: qualquer, LoggerModule: qualquer,
  SoundEngine: qualquer, Mesa: qualquer, Aparencia: qualquer, Retransmissao: qualquer, Efeitos: qualquer, Rng: qualquer,
  PlayHistory: { MAX: HISTORY_MAX, before: historyBefore, add: addHistory, text: historyText }, ...sanitizar
});
vm.runInContext(lerArquivo('js/arquivos.js'), ctx, { filename: 'js/arquivos.js' });
const erros = [], avisos = [];
for (const arq of g.ARQUIVOS.JOGO) {
  try { vm.runInContext(lerArquivo(arq), ctx, { filename: arq }); }
  catch (e) {
    const onde = (e.stack || '').split('\n').find(l => l.includes('.js:')) || '';
    const msg = `${arq}: ${e.message} ${onde.trim()}`;
    // "não definido" = ordem errada (nome de arquivo posterior); o resto é limitação do navegador falso
    (e instanceof g.ReferenceError || e.name === 'ReferenceError') && /is not defined/.test(e.message) ? erros.push(msg) : avisos.push(msg);
  }
}
const ok = !erros.length;
console.log(JSON.stringify({ teste: 'carga', ok, arquivos: g.ARQUIVOS.JOGO.length, erros, avisos }));
process.exitCode = ok ? 0 : 1;
