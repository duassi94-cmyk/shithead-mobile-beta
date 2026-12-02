// node tests/node/cenarios/sessao.mjs → quem é o dono da mesa (papel do aparelho).
// Caso de origem: relato do iPhone (build .4). Depois de falhar ao entrar numa sala, ou de
// abrir um convite antigo e voltar ao Início, a partida contra bots começava "sem dono":
// a carta era selecionada, mas o botão Jogar não fazia nada (isHost ficava falso).
// Cada caso joga de verdade pela tela (botões e toques) na bancada (tests/node/bancada.mjs).
import { criarBancada, criarRede, avancarJuntos } from '../bancada.mjs';
import { caso, terminar } from './comum.mjs';

// Começa a partida (troca + prontos), espera a sua vez e joga uma carta pelo botão Jogar
async function jogarUmaCarta(b) {
  await b.trocarEProntos();
  for (let tentativa = 0; tentativa < 6; tentativa++) {
    if (!(await b.esperarMinhaVez())) return 'a sua vez não chegou';
    const c = b.cartaJogavel();
    if (!c) { b.clicar('btn-pickup-pile'); await b.avancar(100); continue; } // sem jogada: recolhe e tenta na próxima vez
    b.tocar(c);
    if (!b.ler('selectedHandIds').has(c.id) && !b.ler('selectedOpenIds').has(c.id)) return 'a carta não ficou selecionada';
    return b.jogar() ? null : 'tocou em Jogar e nada aconteceu (' + (b.avisosDeJogada.at(-1) || 'sem aviso') + ')';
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

await caso('convidado numa sala de verdade não abre mesa local', async () => {
  const rede = criarRede();
  const host = await criarBancada({ rede, semente: 11 });
  const conv = await criarBancada({ rede, semente: 22, armazenado: { sh_player_name: 'Convidado' } });
  host.clicar('btn-create-host');
  await avancarJuntos([host, conv], 500);
  const codigo = host.ler('roomCode');
  if (!codigo) return 'o host não abriu a sala';
  conv.ler('joinRoom')(codigo);
  await avancarJuntos([host, conv], 3000);
  if (conv.papel() !== 'convidado') return 'convidado ficou como ' + conv.papel();
  if (host.papel() !== 'host') return 'host ficou como ' + host.papel();
  await conv.mesaLocal();
  if (conv.ler('G')) return 'abriu uma mesa local dentro da sala';
  if (!conv.avisosDeJogada.some(m => /sala online/.test(m))) return 'sem o aviso de sair da sala';
  return null;
});

terminar('cenarios/sessao');
