// node tests/node/fuzz.mjs [partidas=200] [semente=12345] → partidas só de bots com tudo sorteado
import { carregarNucleo, carregarTeste } from './comum.mjs';
await carregarNucleo();
carregarTeste('escalada-motor.js');
const f = EscaladaMotor.fuzz({ partidas: Number(process.argv[2] || 200), semente: Number(process.argv[3] || 12345) });
console.log(JSON.stringify({ teste: 'fuzz', ok: f.ok, partidas: f.partidas, recusadas: f.recusadas, perdidas: f.perdidas, duplicadas: f.duplicadas, semFim: f.semFim, semCartas: f.semCartas, problemas: (f.problemas || []).slice(0, 3) }));
process.exitCode = f.ok ? 0 : 1;
