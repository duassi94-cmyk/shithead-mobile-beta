// node tests/node/frases-soltas.mjs [--listar] → frases para quem joga escritas direto nas telas da Escalada
// Todo texto que quem joga lê mora em js/nucleo/escalada/textos.js (pedido do Eduardo, 2026-12-09:
// "uma alteração altera todos"). As telas (js/escalada-ui/) só chamam os textos pelo nome.
// Este teste acha cadeias com cara de frase (letra + espaço + letra) fora dos comentários.
// --listar: mostra todas, sem falhar (para mapear).
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { RAIZ } from './comum.mjs';

const PASTA = resolve(RAIZ, 'js/escalada-ui');
function semComentarios(src) {
  let out = '', i = 0, q = null;
  while (i < src.length) {
    const c = src[i], d = src[i + 1];
    if (q) { out += c; if (c === '\\') { out += d; i += 2; continue; } if (c === q) q = null; i++; continue; }
    if (c === '/' && d === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (c === '/' && d === '*') { const f = src.indexOf('*/', i + 2) + 2; out += src.slice(i, f).replace(/[^\n]/g, ''); i = f; continue; } // guarda as quebras: a linha bate
    if (c === "'" || c === '"' || c === '`') q = c;
    out += c; i++;
  }
  return out;
}
export function frasesSoltas() {
  const achadas = [];
  for (const nome of readdirSync(PASTA).filter(f => f.endsWith('.js'))) {
    const src = semComentarios(readFileSync(resolve(PASTA, nome), 'utf8'));
    const linhas = src.split('\n');
    linhas.forEach((linha, n) => {
      for (const m of linha.matchAll(/'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g)) {
        const t = (m[1] ?? m[2] ?? m[3]).replace(/\$\{[^}]*\}/g, 'X');
        if (!/[A-Za-zÀ-ú]{2,}[,:;.!?]?\s+[A-Za-zÀ-ú]+/.test(t)) continue; // frase: 2 palavras ou mais
        if (t === 'use strict' || /^\(.*:.*\)$/.test(t)) continue; // e consulta de mídia
        if (/^[.#\[][\w-]/.test(t) || /^[\w-]+:\s/.test(t)) continue; // seletor, CSS
        if (/^[a-z][\w-]*(\s+[a-z][\w-]*)*$/.test(t) && /-/.test(t)) continue; // lista de classes (com hífen)
        if (/^#?[\w-]+(\s+[.#]?[\w-]+)+$/.test(t) && /[#.]/.test(t)) continue; // seletor composto
        achadas.push({ arquivo: nome, linha: n + 1, texto: t });
      }
    });
  }
  return achadas;
}
if (process.argv[1] && process.argv[1].endsWith('frases-soltas.mjs')) {
  const a = frasesSoltas();
  if (process.argv.includes('--listar')) { a.forEach(x => console.log(`${x.arquivo}:${x.linha}  ${x.texto}`)); console.log(a.length); }
  else {
    const ok = !a.length;
    console.log(JSON.stringify({ teste: 'frases-soltas', ok, total: a.length, exemplos: a.slice(0, 5).map(x => `${x.arquivo}:${x.linha} ${x.texto}`) }));
    process.exitCode = ok ? 0 : 1;
  }
}
