// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

/* Modo Escalada · EFEITOS DAS MELHORIAS NO MOTOR: cada função é um ponto de encaixe que o
   motor (js/nucleo/motor.js) chama: distribuir, jogar (queimas extras, 7, Gelo Fino, Eco),
   depois da jogada (Ponta de Faca, Rasteira, Lápide, Coroa), recolher (Seguro, Escudo,
   Herança, Xeque, Revide) e carta fechada (Rede). Onde mexer: o que um poder faz na partida. */
import { bossAtivo, dezSemPoder, ehAlvo } from './bosses.js';
import { aplicarEstado, removerEstado, tamanhoMao } from './estados.js';
import { efeito, nivel, podeUsar, tirarMenorCarta, usar, vizinho } from './jogador.js';

/* ==========================================================================
   Efeitos do andar 1 (etapa A2). Cada função diz o que a melhoria muda; o
   motor chama nos pontos de encaixe (distribuir, jogar, recolher, carta fechada).
   "1x por partida" e "2x" contam em player.usedOnce.
   ========================================================================== */
/* ---- Distribuição ------------------------------------------------------------ */
// Cartas na mão ao distribuir: T efetivo, +1 com Bolso Fundo I
function maoInicial(cfg) {
  const p = { T: cfg.T, estados: cfg.estados, mods: cfg.mods };
  return tamanhoMao(p) + (nivel(p, 'bolso_fundo') === 1 ? 1 : 0);
}
const DOIS_NA_MANGA = [[], [15], [15, 10], [15, 15, 10]];

/* Antes de distribuir: separa do baralho embaralhado as cartas extras de cada lugar,
   para elas virem sempre (se o baralho as tiver: nenhuma carta é criada):
   - Dois na Manga: o 2 (e o 10);
   - Coringa Particular: um Coringa (se houver Coringa nas regras).
   Na ordem dos lugares: a mesma semente dá o mesmo resultado.
   Devolve { [id do lugar]: [cartas] }. */
function reservarExtras(deck, slots, cfgDe, rules) {
  const reservas = {};
  slots.forEach(slot => {
    const p = { mods: (cfgDe(slot) || {}).mods };
    const pegar = (pred) => { const i = deck.findIndex(pred); if (i !== -1) (reservas[slot.id] = reservas[slot.id] || []).push(deck.splice(i, 1)[0]); };
    for (const val of DOIS_NA_MANGA[nivel(p, 'dois_na_manga')] || []) pegar(c => !c.isJoker && c.val === val);
    if (nivel(p, 'coringa_particular') && rules.pjoker) pegar(c => c.isJoker);
  });
  return reservas;
}

/* Depois de distribuir:
   - Coração Quente: escudos iniciais (máximo 3);
   - O Espelho: as abertas de quem está na run viram fechadas;
   - Olho Mágico, Rede de Segurança III e Caco de Espelho: fechadas espiadas (card.espiada). */
function aposDistribuir(state) {
  state.players.forEach(p => {
    // O Espelho: as abertas de quem está na run começam viradas (6 fechadas, nenhuma aberta)
    if (bossAtivo(state, 'espelho') && ehAlvo(state, p)) {
      p.closed.push(...p.open);
      p.open = [];
    }
    p.mesaInicial = p.open.length + p.closed.length; // para a vitória limpa
    const cq = nivel(p, 'coracao_quente');
    if (cq) p.escudos = Math.min(3, (p.escudos || 0) + (cq === 1 ? 2 : 3));
    const espiar = nivel(p, 'caco_de_espelho') ? p.closed.length // Caco de Espelho: vê todas
      : Math.min(p.closed.length, nivel(p, 'olho_magico') + (nivel(p, 'rede_de_seguranca') === 3 ? 1 : 0));
    for (let i = 0; i < espiar; i++) p.closed[i].espiada = true;
  });
}

/* ---- Jogar --------------------------------------------------------------------
   Queimas extras: Nove Ardente (9) e Trinca Fatal (4 ou 3 iguais de uma vez).
   Devolve { queima, deNovo } ou null. */
function queimaExtra(state, player, sample, count, E = null) {
  if (!state.escalada || sample.isJoker) return null;
  let queima = false;
  let deNovo = false;
  if (sample.val === 9 && podeUsar(player, 'nove_ardente')) {
    const n = nivel(player, 'nove_ardente');
    if (n < 3) usar(player, 'nove_ardente');
    queima = true;
    deNovo = true;
    efeito(E, player, 'nove_ardente');
  }
  // Pá do Coveiro: o 10 queima e você joga de novo; se a regra já dá jogar de novo,
  // queima também a sua menor carta da mão
  if (sample.val === 10 && state.rules.p10 && nivel(player, 'pa_do_coveiro') && !dezSemPoder(state, player)) {
    queima = true;
    deNovo = true;
    if (state.rules.after10 === 'again' && player.hand.length > 0) {
      let i = 0;
      player.hand.forEach((c, k) => { if (c.val < player.hand[i].val) i = k; });
      const c = player.hand.splice(i, 1)[0];
      state.burnedCount = (state.burnedCount || 0) + 1;
      efeito(E, player, 'pa_do_coveiro', { card: c });
    } else efeito(E, player, 'pa_do_coveiro');
  }
  const tf = nivel(player, 'trinca_fatal');
  if (tf && count >= (tf === 1 ? 4 : 3)) {
    queima = true;
    deNovo = true;
    efeito(E, player, 'trinca_fatal');
    if (tf === 3) { // Trinca Fatal III: o próximo jogador fica Marcado
      const prox = state.players[vizinho(state, state.players.indexOf(player), 1)];
      if (prox && prox !== player && !prox.escaped) aplicarEstado(state, prox, 'marcado', { por: player.id }, E);
    }
  }
  return queima ? { queima, deNovo } : null;
}

// Sete Afiado: o 7 de quem tem exige 6, 5 ou 4 ou menos
function limiteDo7(player) {
  const n = nivel(player, 'sete_afiado');
  return n ? 6 - n : 7;
}

// Gelo Fino: esta carta deixa o próximo Gelado?
function geloFinoAplica(player, sample, rules) {
  const n = nivel(player, 'gelo_fino');
  if (!n) return false;
  const v = sample.val;
  if (!sample.isJoker && v === 7) return true;
  if (n >= 2 && !sample.isJoker && v === 8) return true;
  if (n === 3) return (v === 10 && rules.p10) || (v === 15 && rules.p2) || (sample.isJoker && rules.pjoker);
  return false;
}

/* Depois de uma jogada que não terminou a partida:
   - Ponta de Faca (se queimou): Marca o próximo (I), o próximo e o anterior (II)
     ou todos os outros (III). Vem depois da contagem de queimas do Marcado, então
     a queima que marca não gasta a marca nova;
   - Gelo Fino: o próximo fica Gelado;
   - Rasteira: guarda quem é o próximo; se ele recolher logo em seguida, fica Desfalcado. */
function aposJogada(state, player, sample, burned, playAgain, E = null) {
  if (!state.escalada) return;
  const idx = state.players.indexOf(player);
  const prox = state.players[vizinho(state, idx, 1)];
  const pf = nivel(player, 'ponta_de_faca');
  if (burned && pf) {
    let alvos = [prox];
    if (pf === 2) alvos.push(state.players[vizinho(state, idx, -1)]);
    if (pf === 3) alvos = state.players.filter(p => p !== player && !p.escaped);
    alvos = alvos.filter((p, i) => p && p !== player && !p.escaped && alvos.indexOf(p) === i);
    if (alvos.length) {
      alvos.forEach(a => aplicarEstado(state, a, 'marcado', { por: player.id }, E));
      efeito(E, player, 'ponta_de_faca', { alvos: alvos.map(a => a.id) });
    }
  }
  if (prox && prox !== player && geloFinoAplica(player, sample, state.rules)) {
    aplicarEstado(state, prox, 'gelado', {}, E);
    efeito(E, player, 'gelo_fino', { alvos: [prox.id] });
  }
  state.rasteira = (!playAgain && prox && prox !== player && nivel(player, 'rasteira'))
    ? { de: player.id, alvo: prox.id } : null;
  state.xeque = (!playAgain && prox && prox !== player && nivel(player, 'xeque'))
    ? { de: player.id, alvo: prox.id } : null;
  // Lápide: quando você queima, o próximo compra 1 carta
  if (burned && nivel(player, 'lapide') && prox && prox !== player && state.deck.length > 0) {
    prox.hand.push(state.deck.shift());
    E && E.push({ type: 'flight', fx: { kind: 'DRAW', actorId: prox.id, count: 1 } });
    efeito(E, player, 'lapide', { alvos: [prox.id] });
  }
  // Coroa Gelada (pedida na jogada): o próximo perde a vez
  if (state.coroaPendente === player.id) {
    state.coroaPendente = null;
    if (prox && prox !== player) {
      state.pularVez = prox.id;
      efeito(E, player, 'coroa_gelada', { alvos: [prox.id] });
    }
  }
}

/* ---- Recolher ----------------------------------------------------------------
   Plano de quem recolhe, a partir da ação { seguro, escudo, herancaIds }:
   - Seguro de Monte: leva só a metade de cima (arredondada para cima; o monte
     precisa ter 2 cartas ou mais);
   - Escudo: gasta 1 para queimar TODAS as cartas dos 2 menores valores entre as que
     vai levar (Coringa fora). Ex.: três 3, dois 4 e dois 5 → queima os 3 e os 4.
     Com Coração Quente III, gastar tira os seus estados;
   - Herança: até 3 cartas à escolha entre as que vai levar (fora as do Escudo).
   estrito (PICKUP_PILE): opção que não vale recusa a ação, sem mexer na mesa.
   tolerante (carta fechada que não serviu): opção que não vale é ignorada. */
// Escudo: todas as cartas dos 2 menores valores (o Coringa não conta)
function cartasDoEscudo(cartas) {
  const valores = [...new Set(cartas.filter(c => !c.isJoker).map(c => c.val))].sort((a, b) => a - b).slice(0, 2);
  return cartas.filter(c => !c.isJoker && valores.includes(c.val));
}
function planoRecolher(state, player, action = {}, tolerante = false) {
  const n = state.discard.length;
  let seguro = !!action.seguro;
  if (seguro && !(podeUsar(player, 'seguro_de_monte') && n >= 2)) {
    if (!tolerante) return { ok: false };
    seguro = false;
  }
  const k = seguro ? Math.ceil(n / 2) : n;
  const levar = state.discard.slice(n - k);
  const ficar = state.discard.slice(0, n - k);
  let escudo = [];
  if (action.escudo) {
    const cartas = cartasDoEscudo(levar);
    if ((player.escudos || 0) > 0 && cartas.length) escudo = cartas;
    else if (!tolerante) return { ok: false };
  }
  // Herança: até 3 cartas das que vai levar, queimadas sem custo (fora as do Escudo)
  let heranca = [];
  const hIds = Array.isArray(action.herancaIds) ? action.herancaIds : [];
  if (hIds.length) {
    const unicos = new Set(hIds);
    const noEscudo = new Set(escudo.map(c => c.id));
    const cartas = levar.filter(c => unicos.has(c.id) && !noEscudo.has(c.id));
    const valido = nivel(player, 'heranca') > 0 && unicos.size === hIds.length && hIds.length <= 3 && cartas.length === hIds.length;
    if (valido) heranca = cartas;
    else if (!tolerante) return { ok: false };
  }
  return {
    ok: true, seguro, levar, ficar, escudo, heranca,
    levados: levar.length - escudo.length - heranca.length
  };
}

// Grupos do monte (quem jogou o quê) depois de levar as cartas de cima: ficam as k de baixo
function gruposDeBaixo(grupos, k) {
  const out = [];
  let resta = k;
  for (const g of grupos) {
    if (resta <= 0) break;
    const cards = g.cards.slice(0, resta);
    resta -= cards.length;
    out.push({ ...g, cards });
  }
  return out;
}

// Executa o plano (o motor já zerou as regras ativas do monte). Devolve quantas cartas
// foram para a mão.
function executarRecolher(state, player, plano, E = null) {
  const fora = new Set([...plano.escudo, ...(plano.heranca || [])].map(c => c.id));
  plano.levar.forEach(c => { c.public = true; });
  player.hand.push(...plano.levar.filter(c => !fora.has(c.id)));
  if (plano.escudo.length) {
    player.escudos -= 1;
    state.burnedCount = (state.burnedCount || 0) + plano.escudo.length;
    E && E.push({ type: 'efeito', playerId: player.id, id: 'escudo', cards: plano.escudo.slice() });
    if (nivel(player, 'coracao_quente') === 3 && player.estados) {
      Object.keys(player.estados).forEach(id => removerEstado(player, id, E, 'escudo'));
    }
  }
  if (plano.heranca && plano.heranca.length) {
    state.burnedCount = (state.burnedCount || 0) + plano.heranca.length;
    efeito(E, player, 'heranca', { cards: plano.heranca.slice() });
  }
  if (plano.seguro) {
    usar(player, 'seguro_de_monte');
    efeito(E, player, 'seguro_de_monte', { ficaram: plano.ficar.length });
  }
  if (!plano.ficar.length) {
    state.discard = [];
    state.discardPlayGroups = [];
  } else {
    state.discardPlayGroups = gruposDeBaixo(state.discardPlayGroups || [], plano.ficar.length);
    state.discard = plano.ficar;
  }
  return plano.levados;
}

/* Rasteira: quem recolheu logo depois da jogada de quem tem a melhoria fica
   Desfalcado. A vez de quem recolhe acaba agora e já desconta 1, por isso +1. */
function aoRecolherRasteira(state, player, E = null) {
  const r = state.rasteira;
  state.rasteira = null;
  if (!r || r.alvo !== player.id) return;
  const de = state.players.find(p => p.id === r.de);
  const n = nivel(de, 'rasteira');
  if (!n) return;
  const opc = n >= 2 ? { vezes: 999, ateBaralho: true } : { vezes: 3 + 1 };
  aplicarEstado(state, player, 'desfalcado', opc, E);
  if (n === 3) aplicarEstado(state, player, 'gelado', { vezes: 1 + 1 }, E); // Rasteira III: e Gelado
  efeito(E, de, 'rasteira', { alvos: [player.id] });
}

/* ---- Experimentais (C1) ------------------------------------------------------------ */
// Eco: a carta jogada tem o mesmo valor da carta de cima (antes da jogada) → joga de novo
function ecoAplica(state, player, sample, topoAntes, E = null) {
  if (!state.escalada || !nivel(player, 'eco') || sample.isJoker || !topoAntes || topoAntes.isJoker) return false;
  if (sample.val !== topoAntes.val || sample.val === 15) return false; // o 2 já joga de novo
  if (!podeUsar(player, 'eco')) return false;
  usar(player, 'eco');
  const n = nivel(player, 'eco');
  if (n >= 2) state.ecoLivre = true; // o motor libera a próxima jogada (como depois do 2)
  if (n === 3) {
    const prox = state.players[vizinho(state, state.players.indexOf(player), 1)];
    if (prox && prox !== player && !prox.escaped) aplicarEstado(state, prox, 'marcado', { por: player.id }, E);
  }
  efeito(E, player, 'eco');
  return true;
}
// Xeque: quem recolheu logo depois da sua jogada → você queima a(s) menor(es) carta(s)
// (da mão; sem mão, das abertas). Nunca a última carta: escapar fica para uma jogada.
function aoRecolherXeque(state, player, count, E = null) {
  const r = state.xeque;
  state.xeque = null;
  if (!r || r.alvo !== player.id) return;
  const de = state.players.find(p => p.id === r.de);
  const n = nivel(de, 'xeque');
  if (!n || de.escaped) return;
  if (n === 1 && count < 5) return;
  const qtd = n === 3 && count >= 8 ? 2 : 1;
  const queimadas = [];
  for (let i = 0; i < qtd; i++) {
    const c = tirarMenorCarta(state, de);
    if (!c) break;
    queimadas.push(c);
  }
  if (!queimadas.length) return;
  state.burnedCount = (state.burnedCount || 0) + queimadas.length;
  efeito(E, de, 'xeque', { alvos: [player.id], cards: queimadas });
}

// Revide: depois de recolher, a vez continua com você
function revideAplica(state, player, E = null) {
  if (!state.escalada || !podeUsar(player, 'revide') || player.escaped) return false;
  usar(player, 'revide');
  efeito(E, player, 'revide');
  return true;
}

/* ---- Carta fechada ---------------------------------------------------------------
   Rede de Segurança: a carta virada não serviu; ela volta (agora conhecida) e a
   pessoa escolhe outra. Só vale para carta que ela ainda não conhecia e quando há
   outra fechada para escolher. */
function redeSalva(state, player, carta) {
  return !!state.escalada && !carta.espiada && player.closed.length > 0 && podeUsar(player, 'rede_de_seguranca');
}


// Limite do 7 jogado agora: Sete Afiado de quem jogou e a Rainha do Gelo (5 ou menos para todos)
function limiteDo7Mesa(state, player) {
  const lim = limiteDo7(player);
  return bossAtivo(state, 'rainha') ? Math.min(lim, 5) : lim;
}

/* Recolher, efeitos extras: o Barão do Monte faz você comprar 2 do baralho; a
   Bolsa do Barão deixa o próximo Sobrecarregado +2. */
function aoRecolherBoss(state, player, E = null) {
  if (bossAtivo(state, 'barao') && ehAlvo(state, player) && state.deck.length > 0) {
    const n = Math.min(2, state.deck.length);
    player.hand.push(...state.deck.splice(0, n));
    E && E.push({ type: 'flight', fx: { kind: 'DRAW', actorId: player.id, count: n } });
    E && E.push({ type: 'efeito', playerId: state.boss.bossId, id: 'barao', alvos: [player.id] });
  }
  if (nivel(player, 'bolsa_do_barao')) {
    const prox = state.players[vizinho(state, state.players.indexOf(player), 1)];
    if (prox && prox !== player && aplicarEstado(state, prox, 'sobrecarregado', { mais: 2 }, E)) efeito(E, player, 'bolsa_do_barao', { alvos: [prox.id] });
  }
}

export { maoInicial, DOIS_NA_MANGA, reservarExtras, aposDistribuir, queimaExtra, limiteDo7, geloFinoAplica, aposJogada, cartasDoEscudo, planoRecolher, gruposDeBaixo, executarRecolher, aoRecolherRasteira, ecoAplica, aoRecolherXeque, revideAplica, redeSalva, limiteDo7Mesa, aoRecolherBoss };
