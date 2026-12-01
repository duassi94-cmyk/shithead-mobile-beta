// node tests/node/modulos.mjs → conferência de módulos e do modo offline.
// Segue tudo o que a página carrega: <script>/<link> do index.html, os import dos módulos ES
// a partir de cada um, os scripts clássicos da lista única (js/arquivos.js) e os url() do CSS. Confere que (1) cada arquivo existe e (2) está no ASSETS do sw.js: um arquivo novo
// fora da lista funciona online, mas some no modo offline.
import { existsSync } from 'node:fs';
import vm from 'node:vm';
import { resolve, dirname, posix } from 'node:path';
import { RAIZ, lerArquivo } from './comum.mjs';

const usados = new Set();
const faltando = [];
const local = (u) => u && !/^(https?:|data:|blob:|#|mailto:)/.test(u);
const norm = (base, rel) => posix.normalize(posix.join(posix.dirname(base), rel.split(/[?#]/)[0]));
function visitar(arq, origem) {
  if (usados.has(arq)) return;
  if (!existsSync(resolve(RAIZ, arq))) { faltando.push(`${arq} (pedido por ${origem})`); return; }
  usados.add(arq);
  const txt = lerArquivo(arq);
  if (arq.endsWith('.js') || arq.endsWith('.mjs')) {
    for (const m of txt.matchAll(/(?:^|\n)\s*import\s[^;]*?from\s*['"]([^'"]+)['"]/g)) if (local(m[1])) visitar(norm(arq, m[1]), arq);
    for (const m of txt.matchAll(/\bimport\(\s*['"]([^'"]+)['"]\s*\)/g)) if (local(m[1])) visitar(norm(arq, m[1]), arq);
  }
  if (arq.endsWith('.css')) {
    for (const m of txt.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)) if (local(m[1])) visitar(norm(arq, m[1]), arq);
  }
}
const html = lerArquivo('index.html');
visitar('index.html', '-');
for (const m of html.matchAll(/<(?:script|img)[^>]*\ssrc="([^"]+)"/g)) if (local(m[1])) visitar(norm('index.html', m[1]), 'index.html');
for (const m of html.matchAll(/<link[^>]*\shref="([^"]+)"/g)) if (local(m[1])) visitar(norm('index.html', m[1]), 'index.html');
for (const m of html.matchAll(/<use\s+href="([^"#][^"]*)"/g)) if (local(m[1])) visitar(norm('index.html', m[1]), 'index.html');

// A lista única dos scripts clássicos (a mesma que a página, a ponte e o sw.js leem)
const caixa = { self: {} };
vm.runInNewContext(lerArquivo('js/arquivos.js'), caixa);
const JOGO = caixa.self.ARQUIVOS.JOGO;
JOGO.forEach(a => visitar(a, 'js/arquivos.js'));

const sw = lerArquivo('sw.js');
const bloco = sw.slice(sw.indexOf('const ASSETS'), sw.indexOf('];', sw.indexOf('const ASSETS')));
const assets = new Set([...bloco.matchAll(/'\.\/([^']*)'/g)].map(m => m[1]).filter(Boolean));
// o sw.js põe a lista única no cache com importScripts + ...self.ARQUIVOS.JOGO
const swUsaLista = /importScripts\('js\/arquivos\.js'\)/.test(sw) && /\.\.\.self\.ARQUIVOS\.JOGO/.test(bloco);
if (swUsaLista) JOGO.forEach(a => assets.add(a));
const foraDoOffline = [...usados].filter(a => a !== 'index.html' && a !== 'sw.js' && !assets.has(a)).sort(); // o sw.js não se guarda
const assetsInexistentes = [...assets].filter(a => !existsSync(resolve(RAIZ, a))).sort();
const ok = swUsaLista && !faltando.length && !foraDoOffline.length && !assetsInexistentes.length;
console.log(JSON.stringify({ teste: 'modulos', ok, arquivos: usados.size, swUsaLista, faltando, foraDoOffline, assetsInexistentes }));
process.exitCode = ok ? 0 : 1;
