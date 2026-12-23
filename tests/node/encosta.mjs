// node tests/node/encosta.mjs [partidas] [semente] → a etapa B3 (Modo II): a intenção dos bosses,
// os Pactos, os truques e os Apostadores (tests/escalada-encosta.js), e o fuzz com elites,
// intenções dos bosses e os traços do Modo II (partidas só de bots que têm de terminar sem
// carta perdida).
import { carregarNucleo, carregarTeste } from './comum.mjs';
await carregarNucleo();
carregarTeste('escalada-motor.js');
carregarTeste('escalada-encosta.js');
const r = EscaladaEncosta.run();
const f = EscaladaMotor.fuzz({ partidas: Number(process.argv[2] || 300), semente: Number(process.argv[3] || 3691), comArvores: true, comElites: true });
const ok = r.ok && f.ok;
console.log(JSON.stringify({ teste: 'encosta', ok, passou: r.passou, falhas: r.falhas.slice(0, 8), fuzz: { partidas: f.partidas, recusadas: f.recusadas, perdidas: f.perdidas, duplicadas: f.duplicadas, semFim: f.semFim, semCartas: f.semCartas, problemas: f.problemas.slice(0, 3) } }));
process.exitCode = ok ? 0 : 1;
