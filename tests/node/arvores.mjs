// node tests/node/arvores.mjs → as árvores completas (etapa B1): cada efeito do andar 2, dos
// Lendários, dos Duos e da afinidade numa mesa montada (tests/escalada-arvores.js), e o fuzz
// com esses poderes sorteados (partidas só de bots que têm de terminar sem carta perdida).
import { carregarNucleo, carregarTeste } from './comum.mjs';
await carregarNucleo();
carregarTeste('escalada-motor.js');
carregarTeste('escalada-arvores.js');
const r = EscaladaArvores.run();
const f = EscaladaMotor.fuzz({ partidas: Number(process.argv[2] || 300), semente: Number(process.argv[3] || 4242), comArvores: true });
const ok = r.ok && f.ok;
console.log(JSON.stringify({ teste: 'arvores', ok, passou: r.passou, falhas: r.falhas.slice(0, 8), fuzz: { partidas: f.partidas, recusadas: f.recusadas, perdidas: f.perdidas, duplicadas: f.duplicadas, semFim: f.semFim, semCartas: f.semCartas, problemas: f.problemas.slice(0, 3) } }));
process.exitCode = ok ? 0 : 1;
