// node tests/node/motor.mjs → mesas montadas do modo Escalada (tests/escalada-motor.js)
import { carregarNucleo, carregarTeste } from './comum.mjs';
await carregarNucleo();
carregarTeste('escalada-motor.js');
const r = EscaladaMotor.run();
console.log(JSON.stringify({ teste: 'motor', ok: r.ok, passou: r.passou, falhas: r.falhas.slice(0, 5) }));
process.exitCode = r.ok ? 0 : 1;
