// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

/* Modo Escalada · AJUDANTES DO JOGADOR, usados por estados, efeitos e bosses: nível de uma
   melhoria, usos por partida (LIMITE_USOS), o evento "efeito", os vizinhos na mesa e a menor
   carta para um poder queimar. Onde mexer: limite de usos por partida de um poder. */
import { POR_ID } from './catalogo.js';
import { BOTOES } from './textos.js';
// Nível efetivo de uma melhoria no jogador (0 = não tem)
function nivel(player, id) {
  return (player && player.mods && player.mods[id]) || 0;
}


const LIMITE_USOS = {
  nove_ardente: (n) => (n === 3 ? Infinity : n),
  // nunca sem limite: dois jogadores com Seguro sempre recolheriam metades para sempre
  seguro_de_monte: (n) => n, // 1x, 2x, 3x (redesenho B4: a metade vai para um bot, como o Troco)
  rede_de_seguranca: (n) => (n === 1 ? 1 : 2),
  revide: (n) => n,
  mao_enxuta: (n) => (n === 3 ? Infinity : n),
  troca_ousada: (n) => n,
  avalanche: (n) => n + 1, // 2x, 3x, 4x por partida (redesenho B4, 3ª rodada: Presente)
  troco: (n) => n, // 1x, 2x, 3x por partida (balanço B4, 2026-12-08: sem limite rendia +11 a +15)
  mao_do_ladrao: (n) => (n === 1 ? 1 : 2),
  escudo_de_monte: () => 1,
  coroa_gelada: () => 1,
  reflexo: () => 1
};
function usos(player, id) {
  return (player && player.usedOnce && player.usedOnce[id]) || 0;
}
// De onde vêm os usos a mais de um efeito com limite (cada fonte dá +1): Catalisador (todos)
// e afinidade de ♠ com 4 (os de ♠). Recebe os poderes { id: nível } de quem joga.
function fontesDeUsoExtra(mods, id) {
  const fontes = [];
  if (mods && mods.catalisador) fontes.push('catalisador');
  const x = POR_ID.get(id);
  if (x && x.naipe === '♠' && mods && (mods.afinidade_espadas || 0) >= 2) fontes.push('afinidade_espadas');
  return fontes;
}
const usosExtras = (player, id) => fontesDeUsoExtra(player && player.mods, id).length;
// Quantos usos ainda restam (Infinity sem limite; 0 se não tem o poder)
function restantes(player, id) {
  const n = nivel(player, id);
  if (!n) return 0;
  return LIMITE_USOS[id] ? Math.max(0, LIMITE_USOS[id](n) + usosExtras(player, id) - usos(player, id)) : Infinity;
}
function podeUsar(player, id) {
  const n = nivel(player, id);
  if (!n) return false;
  const lim = LIMITE_USOS[id] ? LIMITE_USOS[id](n) + usosExtras(player, id) : Infinity;
  return usos(player, id) < lim;
}
// Para a aba Poderes: as fontes de +1 uso deste poder, neste nível (nada se ele já não tem limite)
const temLimite = (id, n) => !!LIMITE_USOS[id] && Number.isFinite(LIMITE_USOS[id](n));
function ganhaUsoExtra(mods, id, n) {
  return temLimite(id, n) ? fontesDeUsoExtra(mods, id) : [];
}
function usar(player, id) {
  if (!player.usedOnce) player.usedOnce = {};
  player.usedOnce[id] = usos(player, id) + 1;
}
const efeito = (E, player, id, extra = {}) => { if (E) E.push({ type: 'efeito', playerId: player.id, id, nivel: nivel(player, id), ...extra }); };

// Próximo e anterior jogador ainda na partida (sem importar as regras: evita ciclo)
function vizinho(state, fromIdx, passo) {
  const n = state.players.length;
  let k = fromIdx;
  for (let i = 0; i < n; i++) {
    k = (k + passo * state.direction + n * 2) % n;
    if (!state.players[k].escaped) return k;
  }
  return fromIdx;
}


// "Menor" para queimar: o 2 e o Coringa valem como as maiores (ninguém quer perdê-los)
const valorBaixo = (c) => (c.isJoker ? 99 : c.val === 15 ? 98 : c.val === 10 ? 97 : c.val);

/* A menor carta de alguém, para um poder queimar (Marcado, Xeque): da mão; com a mão
   vazia, das abertas da mesa; sem abertas, das fechadas. O 2, o 10 e o Coringa contam
   como as maiores (ninguém quer perdê-los). Nunca a última carta: escapar fica para
   uma jogada. Tira a carta do lugar e devolve (ou null). */
function tirarMenorCarta(state, quem) {
  const sobra = quem.hand.length + quem.open.length + quem.closed.length + state.deck.length - 1;
  if (sobra <= 0) return null;
  const zona = quem.hand.length ? quem.hand : quem.open.length ? quem.open : quem.closed;
  if (!zona.length) return null;
  let k = 0;
  zona.forEach((c, j) => { if (valorBaixo(c) < valorBaixo(zona[k])) k = j; });
  return zona.splice(k, 1)[0];
}

/* Queima até n cartas da MÃO de alguém, as mais baixas (Fornalha, Choque Térmico, Cinzas),
   só entre as que passam no filtro. Nunca a última carta: escapar fica para uma jogada.
   Devolve as cartas queimadas (já contadas em burnedCount). */
function queimarDaMao(state, quem, n, filtro = () => true) {
  const fora = [];
  for (let i = 0; i < n; i++) {
    const sobra = quem.hand.length + quem.open.length + quem.closed.length + state.deck.length - 1;
    const pode = quem.hand.filter(filtro);
    if (sobra <= 0 || !pode.length) break;
    const c = pode.reduce((a, b) => (valorBaixo(b) < valorBaixo(a) ? b : a));
    quem.hand.splice(quem.hand.indexOf(c), 1);
    fora.push(c);
  }
  state.burnedCount = (state.burnedCount || 0) + fora.length;
  return fora;
}
// Quem jogou a carta de cima do monte (guardado a cada jogada em efeitos.aposJogada), ou null
const quemJogouOTopo = (state, id) => state.players.find(p => p.id === id) || null;

// A pergunta "usar ou guardar" de um poder de uso limitado (a tela mostra; regra "sempre há escolha")
const perguntaDeUso = (player, id) => {
  const nome = POR_ID.get(id).nome;
  return { id, titulo: BOTOES.perguntaUso(nome), usar: BOTOES.usarPoder(nome, restantes(player, id)), guardar: BOTOES.guardarPoder };
};

/* EXPERIMENTO (redesenho do T, 3ª rodada; sai do código quando a variante for escolhida):
   a variante de um poder que o simulador pediu (globalThis.EXPERIMENTO_T = { avalanche: 'A4' }).
   Fora do simulador é sempre null, e o poder segue a versão da 2ª rodada. */
const variante = (id) => (globalThis.EXPERIMENTO_T && globalThis.EXPERIMENTO_T[id]) || null;
// Usos de uma variante do experimento (contador separado do usedOnce)
function usoExp(player, id, limite) {
  const u = player.usosExp || (player.usosExp = {});
  if ((u[id] || 0) >= limite) return false;
  u[id] = (u[id] || 0) + 1;
  return true;
}

export { variante, usoExp, perguntaDeUso, nivel, usos, restantes, podeUsar, usar, efeito, vizinho, tirarMenorCarta, queimarDaMao, quemJogouOTopo, valorBaixo, ganhaUsoExtra };
