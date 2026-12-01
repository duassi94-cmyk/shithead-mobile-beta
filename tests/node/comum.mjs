// Base dos testes em Node: o jogo é feito para o navegador, então aqui criamos um
// window/location falso, carregamos os módulos ES de js/ e os testes clássicos de tests/
// (os mesmos que rodam no navegador). Node 18+, sem npm e sem dependências.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

export const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
globalThis.window = globalThis;
globalThis.location = { hostname: 'localhost', pathname: '/' };

const mod = (p) => import(resolve(RAIZ, p));
export async function carregarNucleo() {
  const { Core } = await mod('js/nucleo/motor.js');
  const { RulesEngine } = await mod('js/nucleo/regras.js');
  const { AIEngine } = await mod('js/bots/ia.js');
  const { Mods } = await mod('js/nucleo/modificadores.js');
  const { Escalada } = await mod('js/nucleo/escalada/run.js');
  const { stateDigest } = await mod('js/nucleo/sorteio.js');
  Object.assign(globalThis, { Core, RulesEngine, AIEngine, Mods, Escalada, stateDigest });
  return { Core, RulesEngine, AIEngine, Mods, Escalada, stateDigest };
}
// Avalia um teste clássico de tests/ (ele se publica em window, ex.: EscaladaMotor)
export function carregarTeste(nome) {
  (0, eval)(readFileSync(resolve(RAIZ, 'tests', nome), 'utf8'));
}
export const lerArquivo = (p) => readFileSync(resolve(RAIZ, p), 'utf8');
