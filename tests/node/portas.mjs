// node tests/node/portas.mjs [partidas] [semente] → as portas e as elites (etapa B2): o sorteio das
// mesas, a recompensa de cada porta, a elite na mesa e a habilidade de cada uma
// (tests/escalada-portas.js), e o fuzz com elites, Gélido e Sabotador (partidas só de bots que
// têm de terminar sem carta perdida).
import { carregarNucleo, carregarTeste } from './comum.mjs';
await carregarNucleo();
carregarTeste('escalada-motor.js');
carregarTeste('escalada-portas.js');
const r = EscaladaPortas.run();
const f = EscaladaMotor.fuzz({ partidas: Number(process.argv[2] || 300), semente: Number(process.argv[3] || 2468), comArvores: true, comElites: true });
const ok = r.ok && f.ok;
console.log(JSON.stringify({ teste: 'portas', ok, passou: r.passou, falhas: r.falhas.slice(0, 8), fuzz: { partidas: f.partidas, recusadas: f.recusadas, perdidas: f.perdidas, duplicadas: f.duplicadas, semFim: f.semFim, semCartas: f.semCartas, problemas: f.problemas.slice(0, 3) } }));
process.exitCode = ok ? 0 : 1;
