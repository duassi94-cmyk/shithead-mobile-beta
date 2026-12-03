// node tests/node/cenarios/run.mjs → a run da Escalada pela tela, na bancada: o resultado de
// cada partida vai para a run guardada no aparelho, aconteça o que acontecer depois.
import { criarBancada } from '../bancada.mjs';
import { caso, terminar } from './comum.mjs';

// Termina a partida da Escalada com você escapando em 1º (sem jogar: mexe direto em G) e desenha
// a mesa, como o jogo faz ao chegar no fim (o modal de fim aparece)
async function fimDaPartida(b) {
  const G = b.ler('G'), me = b.eu();
  const outros = G.players.filter(p => p !== me).map(p => p.id);
  Object.assign(G, { phase: 'GAMEOVER', escapeOrder: [me.id, ...outros.slice(0, -1)], loserId: outros[outros.length - 1] });
  b.ler('renderGame')();
  await b.avancar(50);
}
const runGuardada = (b) => JSON.parse(b.ler('Store').get(b.ler('Escalada').chaveRun(b.ler('Escalada').ORDEM_MODOS[0])) || 'null');

await caso('fim da partida: recarregar antes de "Continuar" não perde o resultado', async () => {
  const b = await criarBancada();
  await b.partidaEscalada({ partida: 1 });
  await b.trocarEProntos();
  await fimDaPartida(b);
  if (!b.el('modal-gameover').classList.contains('active')) return 'o fim da partida não apareceu';
  const r = runGuardada(b);
  if (!r || r.partida !== 2) return `a run guardada ainda está na partida ${r && r.partida} (o resultado só ia na hora de "Continuar")`;
  if (!r.oferta) return 'a oferta de melhoria não foi guardada';
  // "Recarregar a página": uma bancada nova com o mesmo armazenamento
  const b2 = await criarBancada({ armazenado: Object.fromEntries(b.loja) });
  b2.g.EscaladaTela.render('run');
  const r2 = runGuardada(b2);
  return r2 && r2.partida === 2 && r2.oferta ? null : 'depois de recarregar, a run voltou para a partida 1';
});

await caso('fim da partida: "Continuar" não aplica o resultado duas vezes e volta para a run', async () => {
  const b = await criarBancada();
  await b.partidaEscalada({ partida: 1 });
  await b.trocarEProntos();
  await fimDaPartida(b);
  const pontos = runGuardada(b).pontos;
  b.clicar('btn-rematch');
  await b.avancar(50);
  const r = runGuardada(b);
  if (r.partida !== 2 || r.pontos !== pontos) return `aplicou de novo (partida ${r.partida}, pontos ${pontos} → ${r.pontos})`;
  return b.ler('currentView') === 'run' ? null : `foi para a tela ${b.ler('currentView')}, não para a run`;
});

await caso('fim da partida: "Início" também volta para a run, com o resultado guardado', async () => {
  const b = await criarBancada();
  await b.partidaEscalada({ partida: 1 });
  await b.trocarEProntos();
  await fimDaPartida(b);
  b.clicar('btn-play-again');
  await b.avancar(50);
  const r = runGuardada(b);
  if (r.partida !== 2) return `a run está na partida ${r.partida}`;
  return b.ler('currentView') === 'run' ? null : `foi para a tela ${b.ler('currentView')}, não para a run`;
});

terminar('cenarios/run');
