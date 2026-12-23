// node tests/node/cenarios/sessao.mjs → quem é o dono da mesa (papel do aparelho).
// Caso de origem: relato do iPhone (build .4). Depois de falhar ao entrar numa sala, ou de
// abrir um convite antigo e voltar ao Início, a partida contra bots começava "sem dono":
// a carta era selecionada, mas o botão Jogar não fazia nada (isHost ficava falso).
// Cada caso joga de verdade pela tela (botões e toques) na bancada (tests/node/bancada.mjs).
import { criarBancada, criarRede, avancarJuntos } from '../bancada.mjs';
import { caso, terminar } from './comum.mjs';

// Nenhuma transição deixou um papel inválido (Sessao.conferir, a cada transição)
const papelValido = (...bs) => bs.flatMap(b => b.sessaoInvalida)[0] || null;

// Começa a partida (troca + prontos), espera a sua vez e joga uma carta pelo botão Jogar
async function jogarUmaCarta(b) {
  await b.trocarEProntos();
  for (let tentativa = 0; tentativa < 6; tentativa++) {
    if (!(await b.esperarMinhaVez())) return 'a sua vez não chegou';
    const c = b.cartaJogavel();
    if (!c) { b.clicar('btn-pickup-pile'); await b.avancar(100); continue; } // sem jogada: recolhe e tenta na próxima vez
    b.tocar(c);
    if (!b.ler('selectedHandIds').has(c.id) && !b.ler('selectedOpenIds').has(c.id)) return 'a carta não ficou selecionada';
    return b.jogar() ? papelValido(b) : 'tocou em Jogar e nada aconteceu (' + (b.avisosDeJogada.at(-1) || 'sem aviso') + ')';
  }
  return 'nenhuma carta jogável em 6 vezes';
}

await caso('mesa local contra bots', async () => {
  const b = await criarBancada();
  await b.mesaLocal();
  if (b.papel() !== 'local') return 'papel ' + b.papel();
  return jogarUmaCarta(b);
});

await caso('falhou ao entrar numa sala → jogar contra bots', async () => {
  const b = await criarBancada();
  await b.falharEntrada('XKR7W');
  await b.mesaLocal();
  if (b.papel() !== 'local') return 'papel ' + b.papel() + ' (a mesa ficou sem dono)';
  return jogarUmaCarta(b);
});

await caso('convite antigo → Início → jogar contra bots', async () => {
  const b = await criarBancada({ busca: '?sala=XKR7W', armazenado: { sh_player_name: 'Edu' } });
  await b.abrirConvite();
  b.ler('showView')('home');
  await b.mesaLocal();
  if (b.papel() !== 'local') return 'papel ' + b.papel() + ' (a mesa ficou sem dono)';
  return jogarUmaCarta(b);
});

await caso('falhou ao entrar → Escalada', async () => {
  const b = await criarBancada();
  await b.falharEntrada('XKR7W');
  await b.partidaEscalada();
  const G = b.ler('G');
  if (!G || G.mode !== 'escalada') return 'a partida da Escalada não começou';
  if (b.papel() !== 'local') return 'papel ' + b.papel();
  return jogarUmaCarta(b);
});

// Host e convidado (duas abas na mesma rede falsa), já na sala
async function sala() {
  const rede = criarRede();
  const host = await criarBancada({ rede, semente: 11 });
  const conv = await criarBancada({ rede, semente: 22, armazenado: { sh_player_name: 'Convidado' } });
  host.clicar('btn-create-host');
  await avancarJuntos([host, conv], 500);
  const codigo = host.ler('roomCode');
  if (!codigo) throw new Error('o host não abriu a sala');
  conv.ler('joinRoom')(codigo);
  if (conv.papel() !== 'entrando') throw new Error('convidado começou como ' + conv.papel());
  await avancarJuntos([host, conv], 3000);
  if (conv.papel() !== 'convidado') throw new Error('convidado ficou como ' + conv.papel());
  if (host.papel() !== 'host') throw new Error('host ficou como ' + host.papel());
  return { host, conv, juntos: (ms) => avancarJuntos([host, conv], ms) };
}

await caso('convidado numa sala de verdade não abre mesa local', async () => {
  const { host, conv } = await sala();
  await conv.mesaLocal();
  if (conv.ler('G')) return 'abriu uma mesa local dentro da sala';
  if (!conv.avisosDeJogada.some(m => /sala online/.test(m))) return 'sem o aviso de sair da sala';
  return papelValido(host, conv);
});

await caso('host com a sala aberta não começa a Escalada', async () => {
  const { host, conv } = await sala();
  await host.partidaEscalada();
  const G = host.ler('G');
  if (G && G.mode === 'escalada') return 'começou a Escalada com a sala aberta';
  if (!host.avisosDeJogada.some(m => /Feche a sala/.test(m))) return 'não avisou que a sala está aberta';
  return host.papel() === 'host' ? papelValido(host, conv) : 'host ficou como ' + host.papel();
});

// Rede que bloqueia a ligação direta: a sala existe, mas a conexão nunca abre
async function entradaPresa() {
  const rede = criarRede();
  const host = await criarBancada({ rede, semente: 11 });
  const conv = await criarBancada({ rede, semente: 22 });
  host.clicar('btn-create-host');
  await avancarJuntos([host, conv], 500);
  rede.semLigacao = true;
  conv.ler('joinRoom')(host.ler('roomCode'));
  await conv.avancar(3000);
  if (conv.papel() !== 'entrando') throw new Error('não ficou entrando: ' + conv.papel());
  return { host, conv };
}

await caso('entrada que nunca conecta desiste sozinha, com aviso', async () => {
  const { conv } = await entradaPresa();
  await conv.avancar(30000);
  if (conv.papel() !== 'local') return `depois de 33 s ainda está ${conv.papel()}`;
  const status = conv.texto(conv.el('join-net-status'));
  if (!/outra rede/.test(status)) return 'sem o aviso para tentar outra rede: ' + status;
  return papelValido(conv);
});

await caso('sair da tela durante a entrada desiste dela', async () => {
  const { conv } = await entradaPresa();
  conv.ler('showView')('escalada');
  await conv.avancar(50);
  return conv.papel() === 'local' ? papelValido(conv) : 'continuou ' + conv.papel() + ' fora da tela de entrada';
});

await caso('criar sala no meio de uma entrada larga a entrada', async () => {
  const rede = criarRede();
  const b = await criarBancada({ rede });
  b.ler('joinRoom')('XKR7W');
  if (b.papel() !== 'entrando') return 'não começou a entrar';
  b.clicar('btn-create-host');
  await b.avancar(3000);
  if (b.papel() !== 'host') return 'ficou como ' + b.papel();
  if (b.ler('myPlayerId') !== 'local_host' || b.ler('joinRoomCode') || b.ler('hostConn')) return 'host com sobra de convidado';
  return papelValido(b);
});

await caso('host com versão nova → convidado volta ao local e recarrega pelo link da sala', async () => {
  const { host, conv, juntos } = await sala();
  const codigo = host.ler('roomCode');
  const c = host.ler('clientConns')[0];
  host.ler('netSend')(c, { type: 'UPDATE_REQUIRED', protocol: host.ler('AppConfig').PROTOCOL + 1, build: 'nova' });
  await juntos(2000);
  if (conv.papel() !== 'local') return 'convidado ficou como ' + conv.papel();
  if (!conv.navegacoes.some(u => u.includes('sala=' + codigo))) return 'não recarregou pelo link da sala: ' + JSON.stringify(conv.navegacoes);
  return papelValido(host, conv);
});

await caso('convidado sai da sala → mesa local com dono', async () => {
  const { host, conv, juntos } = await sala();
  conv.clicar('btn-leave-room');
  await juntos(500);
  if (conv.papel() !== 'local') return 'convidado ficou como ' + conv.papel();
  if (conv.ler('hostConn') || conv.ler('myPeer')) return 'sobrou conexão ou peer';
  if (conv.ler('myPlayerId') !== 'local_host') return 'id de convidado na mesa local';
  if (host.ler('clientConns').length) return 'o host não percebeu a saída';
  await conv.mesaLocal();
  return conv.ler('G') ? papelValido(host, conv) : 'não abriu a mesa local depois de sair';
});

await caso('host fecha a sala → convidado volta à mesa local', async () => {
  const { host, conv, juntos } = await sala();
  host.ler('leaveRoom')();
  await juntos(1000);
  if (host.papel() !== 'local') return 'host ficou como ' + host.papel();
  if (conv.papel() !== 'local') return 'convidado ficou como ' + conv.papel();
  return papelValido(host, conv);
});

await caso('host remove o convidado → convidado volta à mesa local', async () => {
  const { host, conv, juntos } = await sala();
  const idConv = conv.ler('myPlayerId');
  const c = host.ler('clientConns').find(x => x.__playerId === idConv);
  if (!c) return 'o host não tem a conexão do convidado';
  host.ler('netSend')(c, { type: 'KICKED' });
  await juntos(500);
  if (conv.papel() !== 'local') return 'convidado ficou como ' + conv.papel();
  return conv.ler('myPeer') ? 'o peer do convidado ficou vivo' : papelValido(host, conv);
});

await caso('conexão com o host cai → convidado espera e volta sozinho', async () => {
  const { host, conv, juntos } = await sala();
  conv.ler('hostConn').close();
  await juntos(100);
  if (conv.papel() !== 'entrando') return 'depois da queda ficou como ' + conv.papel();
  if (!conv.ler('hostLostAt')) return 'não marcou quando o host caiu';
  await juntos(6000);
  if (conv.papel() !== 'convidado') return 'não voltou para a sala (' + conv.papel() + ')';
  return conv.ler('hostLostAt') ? 'continuou marcando o host como perdido' : papelValido(host, conv);
});

// Revisão do código (bloco 3, 2026-12-23): quem caiu e não voltou travava a revanche e o duelo
await caso('revanche com o convidado fora → um bot assume e a partida começa', async () => {
  const { host, conv, juntos } = await sala();
  host.ler('startNewMatch')(false, 'normal');
  await juntos(500);
  const id = conv.ler('myPlayerId');
  conv.ler('voltarAoModoLocal')('teste'); // sai de vez: não tenta reconectar
  await host.avancar(500);
  host.ler('G').phase = 'GAMEOVER';
  host.clicar('btn-rematch');
  await host.avancar(100);
  const p = host.ler('G').players.find(x => x.id === id);
  if (!p || p.type !== 'bot' || !p.disconnected) return 'o lugar do ausente ficou como ' + (p && p.type);
  host.ler('executePlayerAction')(host.ler('myPlayerId'), { type: 'READY_SWAP' });
  await host.avancar(5000);
  return host.ler('G').phase === 'SWAP' ? 'a troca não terminou' : papelValido(host);
});

await caso('revanche com o convidado fora, regra "esperar" → bot só depois de 3 min', async () => {
  const { host, conv, juntos } = await sala();
  host.ler('startNewMatch')(false, 'normal');
  await juntos(500);
  const id = conv.ler('myPlayerId');
  conv.ler('voltarAoModoLocal')('teste');
  await host.avancar(500);
  host.el('sel-drop').value = 'wait';
  host.ler('startNewMatch')(true, 'normal');
  const lugar = () => host.ler('G').players.find(x => x.id === id);
  if (host.ler('G').rules.drop !== 'wait') return 'a regra não foi aplicada no teste';
  if (lugar().type !== 'human' || !lugar().disconnected) return 'não ficou esperando';
  await host.avancar(3 * 60 * 1000 + 1000);
  return lugar().type === 'bot' ? null : 'o bot não assumiu depois da espera';
});

await caso('revanche com o convidado na sala → o lugar continua dele', async () => {
  const { host, conv, juntos } = await sala();
  host.ler('startNewMatch')(true, 'normal');
  await juntos(500);
  const p = host.ler('G').players.find(x => x.id === conv.ler('myPlayerId'));
  return p.type === 'human' && !p.disconnected ? null : 'virou ' + p.type;
});

await caso('duelo de velocidade: o empatado que cai é substituído e o duelo termina', async () => {
  const { host, conv, juntos } = await sala();
  host.ler('startNewMatch')(false, 'normal');
  await juntos(500);
  const G = host.ler('G');
  const i = G.players.findIndex(p => p.id === conv.ler('myPlayerId'));
  const eu = G.players.findIndex(p => p.id === host.ler('myPlayerId'));
  G.players.forEach(p => { p.readySwap = true; });
  G.phase = 'SPEED_TIE';
  G.tieContext = { role: 'SECOND', candidates: [i, eu], cardVal: 4, label: '4', fixedFirstIdx: G.players.findIndex((p, k) => k !== i && k !== eu) };
  conv.ler('voltarAoModoLocal')('teste');
  await host.avancar(5000);
  return host.ler('G').phase === 'SPEED_TIE' ? 'o duelo não terminou' : papelValido(host);
});

terminar('cenarios/sessao');
