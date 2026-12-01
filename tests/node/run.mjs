// node tests/node/run.mjs → a run do modo Escalada (tests/escalada-run.js)
import { carregarNucleo, carregarTeste } from './comum.mjs';
await carregarNucleo();
carregarTeste('escalada-run.js');
const r = EscaladaRun.run();
console.log(JSON.stringify({ teste: 'run', ok: r.ok, passou: r.passou, falhas: (r.falhas || []).slice(0, 5) }));
process.exitCode = r.ok ? 0 : 1;
