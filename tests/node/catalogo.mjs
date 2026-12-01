// node tests/node/catalogo.mjs → registro de modificadores.js x tabelas da spec (docs/, privado)
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { RAIZ, carregarNucleo, carregarTeste, lerArquivo } from './comum.mjs';
const spec = 'docs/modo-escalada-mvp.md';
if (!existsSync(resolve(RAIZ, spec))) { console.log(JSON.stringify({ teste: 'catalogo', ok: true, pulado: 'sem docs/ (repositório privado)' })); process.exit(0); }
await carregarNucleo();
carregarTeste('escalada-catalogo.js');
const r = EscaladaCatalogo.comparar(lerArquivo(spec));
const ok = r.ok && !r.divergencias.length && !r.soNaSpec.length && !r.soNoRegistro.length && !r.idsRepetidos.length;
console.log(JSON.stringify({ teste: 'catalogo', ok, conferidos: r.conferidos, divergencias: r.divergencias.slice(0, 5), soNaSpec: r.soNaSpec, soNoRegistro: r.soNoRegistro }));
process.exitCode = ok ? 0 : 1;
