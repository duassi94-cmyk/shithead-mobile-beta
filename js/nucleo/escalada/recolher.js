// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

/* Modo Escalada · MECANISMO DO RECOLHER COM PLANO (Seguro de Monte, Escudo, Herança, Cofre, Coração de Pedra)
   Um mecanismo comum que alguns poderes ligam, e não um poder: quem recolhe pode levar só
   parte do monte e queimar cartas do que leva. Também a escolha da IA para isso.
   Onde mexer: as regras do Seguro, do Escudo e da Herança ao recolher. */
import { efeito, nivel, podeUsar, usar, restantes } from './jogador.js';
import { BOTOES } from './textos.js';

/* Plano de quem recolhe, a partir da ação { seguro, escudo, herancaIds, guardar }:
   - Seguro de Monte: leva só a metade de cima (arredondada para cima; o monte precisa ter
     2 cartas ou mais), e a metade de baixo vai para quem jogou a carta de cima;
   - Escudo: gasta 1 para queimar TODAS as cartas dos 2 menores valores entre as que vai
     levar (Coringa fora). Ex.: três 3, dois 4 e dois 5 → queima os 3 e os 4. Na fechada que não
     serviu (cego), os 2 menores valores do monte (os que a escolha prometeu antes de virar) e
     também a carta virada (relato de 2026-12-08: antes a virada tomava o lugar de um valor
     prometido, e a promessa não batia);
   - Herança: até 3 cartas à escolha entre as que vai levar (fora as do Escudo);
   - Cofre (Duo): levando 8 ou mais, as abaixo de 7 (fora o Coringa) são queimadas;
   - Coração de Pedra (Lendário): das que sobram, leva no máximo 5 (as de cima); o resto queima.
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
    const virada = tolerante && n ? state.discard[n - 1] : null; // a fechada que não serviu (no topo)
    const cartas = virada && levar.includes(virada)
      ? [...cartasDoEscudo(levar.filter(c => c !== virada)), virada]
      : cartasDoEscudo(levar);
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
  // Cofre e Coração de Pedra: sem escolha, sobre o que ainda iria para a mão
  const usadas = new Set([...escudo, ...heranca].map(c => c.id));
  let resto = levar.filter(c => !usadas.has(c.id));
  let cofre = [];
  if (nivel(player, 'cofre') && levar.length >= 8) {
    cofre = resto.filter(c => !c.isJoker && c.val < 7);
    resto = resto.filter(c => !cofre.includes(c));
  }
  const pedra = nivel(player, 'coracao_de_pedra') && resto.length > 5 ? resto.slice(0, resto.length - 5) : [];
  return {
    ok: true, seguro, levar, ficar, escudo, heranca, cofre, pedra,
    levados: resto.length - pedra.length,
    guardar: Array.isArray(action.guardar) ? action.guardar.slice() : [] // poderes que a pessoa guardou (Troco)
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

/* Executa o plano (o motor já zerou as regras ativas do monte). Devolve quantas cartas foram
   para a mão. aoUsarEscudo(state, player, E): o que os poderes fazem quando um escudo é gasto
   (Coração Quente III), passado por quem chama (../efeitos.js) para este mecanismo não
   depender da lista de poderes. */
function executarRecolher(state, player, plano, E = null, aoUsarEscudo = () => {}) {
  const fora = new Set([...plano.escudo, ...(plano.heranca || []), ...(plano.cofre || []), ...(plano.pedra || [])].map(c => c.id));
  plano.levar.forEach(c => { c.public = true; });
  player.hand.push(...plano.levar.filter(c => !fora.has(c.id)));
  if (plano.escudo.length) {
    player.escudos -= 1;
    state.burnedCount = (state.burnedCount || 0) + plano.escudo.length;
    E && E.push({ type: 'efeito', playerId: player.id, id: 'escudo', cards: plano.escudo.slice(), queima: 'monte' });
    aoUsarEscudo(state, player, E);
  }
  if (plano.heranca && plano.heranca.length) {
    state.burnedCount = (state.burnedCount || 0) + plano.heranca.length;
    efeito(E, player, 'heranca', { cards: plano.heranca.slice(), queima: 'monte' });
  }
  for (const id of ['cofre', 'pedra']) {
    const cartas = plano[id] || [];
    if (!cartas.length) continue;
    state.burnedCount = (state.burnedCount || 0) + cartas.length;
    efeito(E, player, id === 'pedra' ? 'coracao_de_pedra' : 'cofre', { cards: cartas.slice(), queima: 'monte' });
  }
  if (plano.seguro) {
    /* a metade de baixo vai para a mão de quem jogou a carta de cima (se não for você e ele ainda
       estiver na partida; senão, fica na mesa, como antes). Redesenho B4, 2ª rodada (2026-12-08):
       queimar a metade tirava dos bots a chance de recolher. */
    usar(player, 'seguro_de_monte');
    const grupos = state.discardPlayGroups || [];
    const topo = grupos.length ? state.players.find(p => p.id === grupos[grupos.length - 1].playerId) : null;
    if (topo && topo !== player && !topo.escaped && plano.ficar.length) {
      plano.ficar.forEach(c => { c.public = true; });
      topo.hand.push(...plano.ficar);
      efeito(E, player, 'seguro_de_monte', { alvos: [topo.id], cards: plano.ficar.slice() });
      plano = { ...plano, ficar: [] };
    } else efeito(E, player, 'seguro_de_monte', { ficaram: plano.ficar.length });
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

/* IA, ao recolher: Escudo de Monte ou Reflexo com 5 cartas ou mais (só no recolher de
   propósito); Seguro de Monte com 4 ou mais; Escudo quando queima 2 cartas ou mais (todas
   as dos 2 menores valores entre as que vai levar); Herança: queima até 3 das piores.
   cego = carta fechada (a virada ainda vai para o monte: escolhe entre as de agora).
   peso(carta, regras, bot): o peso estratégico da IA (as piores têm peso menor). */
function iaOpcoesRecolher(state, bot, cego, peso) {
  const o = {};
  const n = state.discard.length + (cego ? 1 : 0);
  if (!cego && n >= 5) {
    if (podeUsar(bot, 'escudo_de_monte')) return { queimarMonte: true };
    if (podeUsar(bot, 'reflexo')) return { reflexo: true };
  }
  if (podeUsar(bot, 'seguro_de_monte') && n >= 4) o.seguro = true;
  const k = o.seguro ? Math.ceil(n / 2) : n;
  const visiveisTodas = state.discard.slice(Math.max(0, state.discard.length - (cego ? k - 1 : k)));
  let usadas = new Set();
  const doEscudo = (bot.escudos || 0) > 0 ? cartasDoEscudo(visiveisTodas) : [];
  if ((bot.escudos || 0) > 0 && (cego || doEscudo.length >= 2)) {
    o.escudo = true;
    usadas = new Set(doEscudo.map(c => c.id));
  }
  if (nivel(bot, 'heranca') && k >= 4) {
    const visiveis = visiveisTodas.filter(c => !usadas.has(c.id));
    const piores = visiveis.sort((a, b) => peso(a, state.rules, bot) - peso(b, state.rules, bot)).slice(0, 3);
    if (piores.length) o.herancaIds = piores.map(c => c.id);
  }
  return o;
}

/* ---- Tela: as escolhas de quem recolhe (o texto em textos.js) ----------------------------
   Pegar o monte: Seguro, Escudo e Herança (os poderes que agem no lugar de recolher põem os
   botões deles antes, pelo momento opcoesRecolher). A Herança queima as mais baixas. */
const maisBaixas = (cartas, k) => cartas.slice().sort((a, b) => a.val - b.val).slice(0, k).map(c => c.id);
function opcoesRecolher(state, player) {
  const n = state.discard.length;
  const ops = [];
  if (podeUsar(player, 'seguro_de_monte') && n >= 2) ops.push({ txt: BOTOES.seguro(n), acao: { seguro: true } });
  if ((player.escudos || 0) > 0 && n >= 2) ops.push({ txt: BOTOES.escudo(cartasDoEscudo(state.discard)), acao: { escudo: true } });
  if (nivel(player, 'heranca') && n >= 2) ops.push({ txt: BOTOES.heranca(n), acao: { herancaIds: maisBaixas(state.discard, 3) } });
  return ops;
}
/* Virar uma fechada que pode não servir: o Escudo e o Seguro (que gastam) se escolhem antes
   de virar; a Herança (sem custo) vale sempre (completarFechada). n conta a carta virada. */
/* Opções escolhidas antes de virar uma fechada desconhecida. A Rede de Segurança (a carta volta)
   vem primeiro; as outras (Escudo, Seguro) valem quando a pessoa recolhe, e por isso levam semRede.
   A última opção, "não usar nada", é naoUsarNaFechada. */
function opcoesFechada(state, player, card = null) {
  const n = state.discard.length + 1;
  const ops = [];
  const comRede = redeDisponivel(player, card);
  if (comRede) ops.push({ txt: BOTOES.usarRede(restantes(player, 'rede_de_seguranca')), acao: {} });
  const recolhendo = comRede ? { semRede: true } : {};
  if ((player.escudos || 0) > 0 && state.discard.length >= 1) ops.push({ txt: BOTOES.usarEscudo(cartasDoEscudo(state.discard), player.escudos - 1, true), acao: { escudo: true, ...recolhendo } });
  if (podeUsar(player, 'seguro_de_monte') && n >= 2) ops.push({ txt: BOTOES.usarSeguro(n), acao: { seguro: true, ...recolhendo } });
  if ((comRede ? ops.length === 3 : ops.length === 2)) ops.push({ txt: BOTOES.usarOsDois, acao: { escudo: true, seguro: true, ...recolhendo } });
  return ops;
}
// A Rede pode agir nesta fechada? (desconhecida, com outra fechada para escolher depois, e uso sobrando)
const redeDisponivel = (player, card) => !!(card && !card.espiada && player.closed.length > 1 && podeUsar(player, 'rede_de_seguranca'));
// A opção "não usar nada" da fechada: recolhe tudo (sem a Rede, se ela estava disponível)
const naoUsarNaFechada = (state, player, card = null) => ({ txt: BOTOES.semRede, acao: redeDisponivel(player, card) ? { semRede: true } : {} });
// A Herança entra em toda escolha da fechada: o Escudo fica com as dele; a Herança, com as outras mais baixas
function completarFechada(state, player, acao = {}) {
  if (!nivel(player, 'heranca')) return { ...acao };
  const fora = acao.escudo ? new Set(cartasDoEscudo(state.discard).map(c => c.id)) : new Set();
  return { ...acao, herancaIds: maisBaixas(state.discard.filter(c => !fora.has(c.id)), 3) };
}

export { cartasDoEscudo, planoRecolher, executarRecolher, iaOpcoesRecolher, opcoesRecolher, opcoesFechada, naoUsarNaFechada, completarFechada };
