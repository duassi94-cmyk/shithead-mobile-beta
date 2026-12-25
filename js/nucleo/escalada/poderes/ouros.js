// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

/* Modo Escalada · PODERES DE ♦ OUROS (mão cheia)
   Cada poder: { id, momentos } (os momentos estão em registro.js). Onde mexer: o que um
   poder de Ouros faz. */
import { aplicarEstado } from '../estados.js';
import { efeito, nivel, podeUsar, queimarDaMao, usar, usos, vizinho, valorBaixo, perguntaDeUso } from '../jogador.js';
import { BOTOES } from '../textos.js';

const BOLSO_FUNDO = {
  id: 'bolso_fundo',
  momentos: {
    // I: começa com T+1 cartas na mão (o T não muda)
    maoInicialExtra: (p) => (nivel(p, 'bolso_fundo') === 1 ? 1 : 0),
    // II e III: o seu T sobe 1 e 2
    tamanhoExtra(p) { const b = nivel(p, 'bolso_fundo'); return b >= 2 ? b - 1 : 0; },
    // O baralho acabou: o bolso esvazia e queima as 1, 2 ou 3 menores cartas da mão. A mão maior ajudava
    // no começo e atrapalhava no fim (valia +1 a +2 pontos; assim, +3,6 / +6,3 / +6,9: 2026-12-25)
    aoAcabarBaralho(state, p, E) {
      const n = nivel(p, 'bolso_fundo'); if (!n) return;
      const fora = queimarDaMao(state, p, n);
      if (fora.length) efeito(E, p, 'bolso_fundo', { cards: fora, queima: 'mao' });
    }
  }
};

const DOIS_NA_MANGA_CARTAS = [[], [15], [15, 10], [15, 15, 10]];
const DOIS_NA_MANGA = {
  id: 'dois_na_manga',
  momentos: {
    // Começa com um 2 extra (II: e um 10; III: dois 2 e um 10), separados antes de distribuir
    reservar(p, pegar) {
      for (const val of DOIS_NA_MANGA_CARTAS[nivel(p, 'dois_na_manga')] || []) pegar(c => !c.isJoker && c.val === val);
    }
  }
};

const ECO = {
  id: 'eco',
  // na fechada, o Eco decide antes da Rede de Segurança (copas.js)
  ordem: { fechadaInvalida: -1 },
  momentos: {
    /* Jogar o mesmo valor da carta de cima dá a vez extra (opcional: PASS_TURN).
       II: a jogada extra é livre (como depois do 2); III: e o próximo fica Marcado. */
    cobrirTopo(state, player, sample, topoAntes, E) {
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
      return 'Eco';
    },
    // Na vez extra, a fechada desconhecida que não serve vai para a mão e a vez passa, sem
    // recolher. A espiada (já conhecida) segue a regra normal.
    fechadaInvalida(state, E, player, chosen, cIdx, M) {
      if (state.ecoPendente !== player.id || chosen.espiada) return false;
      chosen.public = true;
      player.hand.push(chosen);
      state.freePlayAfter2 = false;
      E.push({ type: 'turnLog', entry: { player: player.name, persona: player.persona || 'human', action: 'ECO_BLIND_MISS', cardFlipped: M.label(chosen), discardTopBefore: M.topLabel(state) } });
      efeito(E, player, 'eco_fechada', { nivel: nivel(player, 'eco') });
      state.bannerText = `${player.name} virou ${chosen.label}${chosen.isJoker ? '' : chosen.suit}, que não servia: com o Eco, a carta foi para a mão e a vez passou.`;
      M.advance(state, E, false, { kind: 'PASS', actorId: player.id });
      return true;
    },
    // IA: cobrir o topo com o mesmo valor (fora o 2) dá a vez extra
    iaEco: (bot, topo, sample) => !!(nivel(bot, 'eco') && topo && !topo.isJoker && !sample.isJoker && sample.val === topo.val && sample.val !== 15)
  }
};

const OLHO_MAGICO = {
  id: 'olho_magico',
  momentos: {
    // Espia 1, 2 ou as 3 fechadas desde o início
    quantasEspiar: (p) => nivel(p, 'olho_magico'),
    /* III: uma fechada já espiada que não serve vai para a mão e a vez passa, sem recolher o monte
       (proposta 2, 2026-12-08: o III era igual ao II) */
    fechadaInvalida(state, E, player, chosen, cIdx, M) {
      if (nivel(player, 'olho_magico') !== 3 || !chosen.espiada) return false;
      chosen.public = true;
      player.hand.push(chosen);
      efeito(E, player, 'olho_magico');
      M.advance(state, E, false, { kind: 'PASS', actorId: player.id });
      return true;
    }
  }
};

/* ---- Andar 2 (Modo II em diante) ---- */
// Carta especial (a IA da Troca Ousada pega primeiro): 2, 10 e Coringa
const especial = (c, r) => (c.isJoker && r.pjoker) || (c.val === 15 && r.p2) || (c.val === 10 && r.p10);
// A troca em si: a carta da mão vai para as fechadas (você sabe qual é: fica espiada) e a fechada vem para a mão
/* Roubo: a aberta do adversário vai para a sua fechada f (você sabe qual é), e a sua fechada,
   que ninguém conhecia, fica no lugar dela, aberta. Antes trocava uma fechada com a sua mão e
   media ~0 (2ª rodada de ideias, 2026-12-09: agora +4,2 / +11,3 / +14,0). */
function trocarFechada(p, alvo, j, f, E) {
  const deles = alvo.open[j];
  alvo.open[j] = p.closed[f];
  p.closed[f] = deles;
  deles.espiada = true;
  usar(p, 'troca_ousada');
  efeito(E, p, 'troca_ousada');
}
const TROCA_OUSADA = {
  id: 'troca_ousada',
  momentos: {
    // Ação SWAP_CLOSED { alvoId, openId, closedId } na preparação, antes de "Pronto". I: 1 troca, II: 2, III: 3
    acao(state, p, action, E) {
      if (action.type !== 'SWAP_CLOSED') return null;
      const alvo = state.players.find(o => o.id === action.alvoId && o !== p);
      const j = alvo ? alvo.open.findIndex(c => c.id === action.openId) : -1;
      const f = p.closed.findIndex(c => c.id === action.closedId);
      if (state.phase !== 'SWAP' || p.readySwap || j === -1 || f === -1 || !podeUsar(p, 'troca_ousada')) return { ok: false, events: E };
      trocarFechada(p, alvo, j, f, E);
      E.push({ type: 'swapped', playerId: p.id, ok: true });
      E.push({ type: 'changed' });
      return { ok: true, events: E };
    },
    // Tela: na preparação, o botão com os 2 passos (qual aberta de um adversário, qual fechada sua)
    botoesNaVez(state, p) {
      const abertas = [];
      state.players.forEach(o => { if (o !== p) o.open.forEach(c => abertas.push({ txt: BOTOES.ladraoDaMesa(c, o), campos: { alvoId: o.id, openId: c.id } })); });
      if (state.phase !== 'SWAP' || p.readySwap || !podeUsar(p, 'troca_ousada') || !abertas.length || !p.closed.length) return [];
      const resta = nivel(p, 'troca_ousada') - usos(p, 'troca_ousada');
      return [{ id: 'troca_ousada', txt: BOTOES.trocaOusada(resta), acao: { type: 'SWAP_CLOSED' }, passos: [
        { titulo: BOTOES.trocaOusadaPegar, opcoes: abertas },
        { titulo: BOTOES.trocaOusadaFechada, opcoes: p.closed.map((c, i) => ({ txt: BOTOES.fechadaN(c, i), campos: { closedId: c.id } })) }] }];
    },
    // IA (o bot já nasce pronto): pega a melhor aberta dos adversários (2, 10 e Coringa primeiro, ou Dama para cima)
    iaPreparacao(state, bot) {
      const forca = (c) => (especial(c, state.rules) ? 100 : c.isJoker ? 0 : c.val);
      while (podeUsar(bot, 'troca_ousada')) {
        let alvo = null, j = -1;
        state.players.forEach(o => { if (o !== bot) o.open.forEach((c, i) => { if (!alvo || forca(c) > forca(alvo.open[j])) { alvo = o; j = i; } }); });
        const f = bot.closed.findIndex(x => !x.espiada);
        if (!alvo || f === -1 || forca(alvo.open[j]) < 12) break;
        trocarFechada(bot, alvo, j, f, null);
      }
    }
  }
};

const AVALANCHE = {
  id: 'avalanche',
  momentos: {
    /* Presente: jogar 2 iguais ou mais entrega a sua menor carta da mão ao próximo jogador
       (I: 2x, II: 3x, III: 4x por partida). Antes deixava Sobrecarregado (−1 a −2 pontos) e, no
       redesenho, Gelado (+10 a +23, forte demais). Redesenho B4, 3ª rodada (2026-12-08): +4,1 / +11,8
       (docs/simulacao/plano-redesenho-t.md). */
    aposJogada(state, player, sample, burned, playAgain, E, prox, ctx) {
      if (!nivel(player, 'avalanche') || !ctx || ctx.count < 2 || player.escaped || !player.hand.length) return;
      if (!prox || prox === player || prox.escaped || !podeUsar(player, 'avalanche')) return;
      if (ctx.guardar && ctx.guardar.includes('avalanche')) return; // a pessoa guardou o uso
      // Nunca a última carta: escapar fica para uma jogada (como nas queimas da mão)
      if (player.hand.length + player.open.length + player.closed.length + state.deck.length <= 1) return;
      const menor = player.hand.reduce((a, c) => (valorBaixo(c) < valorBaixo(a) ? c : a));
      player.hand.splice(player.hand.indexOf(menor), 1);
      prox.hand.push(menor);
      usar(player, 'avalanche');
      efeito(E, player, 'avalanche', { alvos: [prox.id] });
    },
    // Tela: a jogada de 2 iguais ou mais pergunta se usa ou guarda (regra "sempre há escolha")
    perguntasNaJogada(state, player, cartas, daMao) {
      if (!state.escalada || cartas.length < 2 || !podeUsar(player, 'avalanche')) return [];
      const resto = player.hand.length - (daMao ? cartas.length : 0) + state.deck.length;
      if (resto <= 0 || resto + player.open.length + player.closed.length - (daMao ? 0 : cartas.length) <= 1) return []; // nada para entregar
      return [perguntaDeUso(player, 'avalanche')];
    }
  }
};

/* ---- Lendário ---- */
// Fortuna: com 5 cartas ou mais na mão no início da vez, uma segunda jogada (opcional), de outro valor
const valorDe = (c) => (c.isJoker ? 'J' : c.val);
const FORTUNA = {
  id: 'fortuna',
  momentos: {
    // A 1ª jogada da vez, com 5 ou mais na mão antes dela, dá a 2ª (que não dispara de novo)
    cobrirTopo(state, player, sample, topoAntes, E, ctx) {
      if (!state.escalada || !nivel(player, 'fortuna') || !ctx || ctx.maoAntes < 5 || state.ecoPendente === player.id) return false;
      state.fortuna = { id: player.id, val: valorDe(sample) };
      efeito(E, player, 'fortuna');
      return 'Fortuna';
    },
    // Na 2ª jogada, o valor da 1ª não vale (a carta de cima já pede igual ou maior)
    cartaBloqueada(state, card, player) {
      const f = state.fortuna;
      return f && f.id === player.id && state.ecoPendente === player.id && valorDe(card) === f.val
        ? 'Fortuna: a segunda jogada precisa ser de outro valor.' : false;
    }
  }
};

export default [BOLSO_FUNDO, DOIS_NA_MANGA, ECO, OLHO_MAGICO, TROCA_OUSADA, AVALANCHE, FORTUNA];
