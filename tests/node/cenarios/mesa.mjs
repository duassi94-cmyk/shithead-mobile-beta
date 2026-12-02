// node tests/node/cenarios/mesa.mjs → toques e botões da mesa, pela tela, na bancada.
// Cada caso monta a situação mexendo direto em G (a mesa) e depois usa só o que o
// jogador usa: tocar nas cartas e nos botões Jogar / Pronto / Recolher.
import { criarBancada } from '../bancada.mjs';
import { caso, terminar } from './comum.mjs';

let n = 0;
const carta = (val, label = String(val), suit = '♠') => ({ label, val, suit, isRed: false, isJoker: false, id: 'cena' + (++n) });

await caso('troca: tocar na mão e depois na mesa troca as duas', async () => {
  const b = await criarBancada();
  await b.mesaLocal();
  const me = b.eu();
  if (b.ler('G').phase !== 'SWAP') return 'não começou na troca';
  const daMao = me.hand[0], daMesa = me.open[0];
  b.tocar(daMao, 'hand');
  b.tocar(daMesa, 'open');
  await b.avancar(50);
  if (!me.hand.some(c => c.id === daMesa.id) || !me.open.some(c => c.id === daMao.id)) return 'as cartas não trocaram de lugar';
  b.clicar('btn-ready-swap');
  await b.avancar(200);
  return b.ler('G').phase === 'SWAP' ? 'Pronto não saiu da troca' : null;
});

await caso('troca: tocar na mesa sem escolher da mão só avisa', async () => {
  const b = await criarBancada();
  await b.mesaLocal();
  const me = b.eu(), antes = me.open.map(c => c.id).join();
  b.tocar(me.open[0], 'open');
  await b.avancar(50);
  if (me.open.map(c => c.id).join() !== antes) return 'mexeu na mesa';
  return b.avisosDeJogada.some(m => /Toque primeiro/.test(m)) ? null : 'sem aviso';
});

// Eco nível 1: jogar o mesmo valor do topo dá uma vez extra, opcional
async function vezDoEco() {
  const b = await criarBancada();
  await b.partidaEscalada({ build: { eco: 1 } });
  await b.trocarEProntos();
  if (!(await b.esperarMinhaVez())) return [b, 'a sua vez não chegou'];
  const G = b.ler('G'), me = b.eu();
  const asNaMesa = carta(14, 'A', '♥'), asNaMao = carta(14, 'A');
  G.discard.push(asNaMesa);
  G.constraint7 = false; G.freePlayAfter2 = false; // o topo agora é o Ás, sem restrição de antes
  me.hand[0] = asNaMao;
  b.tocar(asNaMao, 'hand');
  if (!b.jogar()) return [b, 'o Ás não foi jogado (' + (b.avisosDeJogada.at(-1) || '') + ')'];
  await b.avancar(50);
  if (b.ler('G').ecoPendente !== me.id) return [b, 'o Eco não deu a vez extra'];
  return [b, null];
}

await caso('Eco: sem carta escolhida, o botão vira "Passar a vez" e passa', async () => {
  const [b, erro] = await vezDoEco();
  if (erro) return erro;
  const G = b.ler('G'), me = b.eu(), monte = G.discard.length, mao = me.hand.length;
  b.ler('renderGame')();
  const botao = b.el('btn-play-selected');
  if (botao.textContent !== 'Passar a vez') return 'botão diz "' + botao.textContent + '"';
  if (!b.jogar()) return 'tocou em Passar a vez e nada aconteceu';
  if (b.minhaVez()) return 'a vez não passou';
  if (G.discard.length !== monte || me.hand.length !== mao) return 'mexeu no monte ou na mão ao passar';
  return null;
});

await caso('Eco: com carta escolhida, o botão volta a ser Jogar', async () => {
  const [b, erro] = await vezDoEco();
  if (erro) return erro;
  const me = b.eu(), alta = carta(14, 'A', '♣');
  me.hand.push(alta);
  b.tocar(alta, 'hand');
  b.ler('renderGame')();
  const texto = b.el('btn-play-selected').textContent;
  return /^Jogar/.test(texto) ? null : 'botão diz "' + texto + '"';
});

await caso('Eco: fechada desconhecida que não serve vai para a mão e a vez passa', async () => {
  const [b, erro] = await vezDoEco();
  if (erro) return erro;
  const G = b.ler('G'), me = b.eu();
  me.hand.length = 0; me.open.length = 0;
  const baixa = carta(3);
  me.closed = [baixa];
  const monte = G.discard.length;
  b.tocar(baixa, 'closed');
  await b.avancar(50);
  if (!me.hand.some(c => c.id === baixa.id)) return 'a fechada não foi para a mão';
  if (G.discard.length !== monte) return 'o monte mudou (recolheu?)';
  return b.minhaVez() ? 'a vez não passou' : null;
});

terminar('cenarios/mesa');
