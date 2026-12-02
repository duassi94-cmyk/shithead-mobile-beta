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

// Texto de um elemento falso da bancada (o texto fica nos filhos)
const texto = (e) => (e.children || []).map(c => (typeof c === 'string' ? c : c.nodeType === 3 ? c.textContent : texto(c))).join('') || e.textContent || '';
// A escolha rápida aberta na mesa (js/escalada-ui/mesa.js, abrirEscolha) e os botões dela
function escolhaAberta(b) {
  const box = b.el('screen-game').children.filter(c => c.id === 'esc-escolha' || (c.getAttribute && c.getAttribute('id') === 'esc-escolha')).pop();
  return box ? box.children.filter(c => c.tagName === 'BUTTON').map(btn => ({ txt: texto(btn), btn })) : null;
}
async function fechadaComEscudo({ escudos }) {
  const b = await criarBancada();
  await b.partidaEscalada();
  await b.trocarEProntos();
  if (!(await b.esperarMinhaVez())) return [b, null, 'a sua vez não chegou'];
  const G = b.ler('G'), me = b.eu();
  me.hand.length = 0; me.open.length = 0; me.escudos = escudos;
  const baixa = carta(3);
  me.closed = [baixa];
  G.discard.push(carta(5, '5', '♥'), carta(12, 'Q', '♥'));
  G.constraint7 = false; G.freePlayAfter2 = false; G.ecoPendente = null;
  return [b, baixa, null];
}

await caso('fechada com Escudo: pergunta antes e não gasta se recusar', async () => {
  const [b, baixa, erro] = await fechadaComEscudo({ escudos: 1 });
  if (erro) return erro;
  const me = b.eu(), monte = b.ler('G').discard.length;
  b.tocar(baixa, 'closed');
  await b.avancar(50);
  const ops = escolhaAberta(b);
  if (!ops) return 'virou sem perguntar';
  if (b.ler('G').discard.length !== monte) return 'jogou antes de escolher';
  const nao = ops.find(o => /Não usar/.test(o.txt));
  if (!nao || !ops.some(o => /Escudo/.test(o.txt))) return 'opções: ' + ops.map(o => o.txt).join(' | ');
  nao.btn.click();
  await b.avancar(50);
  if (!me.hand.some(c => c.id === baixa.id)) return 'não recolheu';
  return me.escudos === 1 ? null : 'gastou o escudo mesmo recusando';
});

await caso('fechada com Escudo: usar o Escudo queima as mais baixas', async () => {
  const [b, baixa, erro] = await fechadaComEscudo({ escudos: 1 });
  if (erro) return erro;
  const me = b.eu();
  b.tocar(baixa, 'closed');
  await b.avancar(50);
  const ops = escolhaAberta(b) || [];
  const usar = ops.find(o => /Usar o Escudo/.test(o.txt));
  if (!usar) return 'sem a opção do Escudo';
  usar.btn.click();
  await b.avancar(50);
  return me.escudos === 0 ? null : 'o escudo não foi usado';
});

await caso('fechada sem Escudo nem Seguro: vira direto', async () => {
  const [b, baixa, erro] = await fechadaComEscudo({ escudos: 0 });
  if (erro) return erro;
  const me = b.eu();
  b.tocar(baixa, 'closed');
  await b.avancar(50);
  if (escolhaAberta(b)) return 'perguntou sem ter o que usar';
  return me.closed.length === 0 ? null : 'não virou';
});

terminar('cenarios/mesa');
