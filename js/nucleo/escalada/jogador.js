// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

/* Modo Escalada · AJUDANTES DO JOGADOR, usados por estados, efeitos e bosses: nível de uma
   melhoria, usos por partida (LIMITE_USOS), o evento "efeito", os vizinhos na mesa e a menor
   carta para um poder queimar. Onde mexer: limite de usos por partida de um poder. */
// Nível efetivo de uma melhoria no jogador (0 = não tem)
function nivel(player, id) {
  return (player && player.mods && player.mods[id]) || 0;
}


const LIMITE_USOS = {
  nove_ardente: (n) => (n === 3 ? Infinity : n),
  // nunca sem limite: dois jogadores com Seguro sempre recolheriam metades para sempre
  seguro_de_monte: (n) => n + 1,
  rede_de_seguranca: (n) => (n === 1 ? 1 : 2),
  revide: (n) => n,
  escudo_de_monte: () => 1,
  coroa_gelada: () => 1,
  reflexo: () => 1
};
function usos(player, id) {
  return (player && player.usedOnce && player.usedOnce[id]) || 0;
}
function podeUsar(player, id) {
  const n = nivel(player, id);
  if (!n) return false;
  // Catalisador: todo efeito com limite por partida ganha +1 uso
  const lim = LIMITE_USOS[id] ? LIMITE_USOS[id](n) + (nivel(player, 'catalisador') ? 1 : 0) : Infinity;
  return usos(player, id) < lim;
}
// Catalisador: este poder, neste nível, tem limite por partida (e ganha +1 uso)?
const temLimite = (id, n) => !!LIMITE_USOS[id] && Number.isFinite(LIMITE_USOS[id](n));
function ganhaUsoExtra(reliquias, id, n) {
  return (reliquias || []).includes('catalisador') && temLimite(id, n);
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

export { nivel, usos, podeUsar, usar, efeito, vizinho, tirarMenorCarta, ganhaUsoExtra };
