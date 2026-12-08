// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

/* Modo Escalada · PODERES DE ♦ OUROS (mão cheia)
   Cada poder: { id, momentos } (os momentos estão em registro.js). Onde mexer: o que um
   poder de Ouros faz. */
import { aplicarEstado } from '../estados.js';
import { efeito, nivel, podeUsar, usar, usos, vizinho, valorBaixo } from '../jogador.js';
import { BOTOES } from '../textos.js';

const BOLSO_FUNDO = {
  id: 'bolso_fundo',
  momentos: {
    /* Na distribuição, as suas 1 / 2 / 3 cartas mais baixas da mão (o 2, o 10 e o Coringa por
       último) voltam para o fim do baralho, e você compra outras do topo, no lugar delas. Redesenho B4 (2026-12-08): com esta IA, o tamanho da mão quase não pesa (docs/escalada-diario.md). */
    aoDistribuir(state, p) {
      const n = nivel(p, 'bolso_fundo');
      if (!n || !state.deck.length) return;
      const fora = p.hand.slice().sort((a, b) => valorBaixo(a) - valorBaixo(b)).slice(0, Math.min(n, state.deck.length));
      if (!fora.length) return;
      p.hand = p.hand.filter(c => !fora.includes(c));
      p.hand.push(...state.deck.splice(0, fora.length));
      state.deck.push(...fora);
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
    quantasEspiar: (p) => nivel(p, 'olho_magico')
  }
};

/* ---- Andar 2 (Modo II em diante) ---- */
// Carta que vale a pena guardar nas fechadas (a IA da Troca Ousada): 2, 10 e Coringa
const especial = (c, r) => (c.isJoker && r.pjoker) || (c.val === 15 && r.p2) || (c.val === 10 && r.p10);
// A troca em si: a carta da mão vai para as fechadas (você sabe qual é: fica espiada) e a fechada vem para a mão
function trocarFechada(p, h, f, E) {
  const daMao = p.hand[h];
  p.hand[h] = p.closed[f];
  p.closed[f] = daMao;
  daMao.espiada = true;
  usar(p, 'troca_ousada');
  efeito(E, p, 'troca_ousada');
}
const TROCA_OUSADA = {
  id: 'troca_ousada',
  momentos: {
    // Ação SWAP_CLOSED { handId, closedId } na preparação, antes de "Pronto". I: 1 troca, II: 2, III: 3
    acao(state, p, action, E) {
      if (action.type !== 'SWAP_CLOSED') return null;
      const h = p.hand.findIndex(c => c.id === action.handId);
      const f = p.closed.findIndex(c => c.id === action.closedId);
      if (state.phase !== 'SWAP' || p.readySwap || h === -1 || f === -1 || !podeUsar(p, 'troca_ousada')) return { ok: false, events: E };
      trocarFechada(p, h, f, E);
      E.push({ type: 'swapped', playerId: p.id, ok: true });
      E.push({ type: 'changed' });
      return { ok: true, events: E };
    },
    // Tela: na preparação, o botão com os 2 passos (qual carta da mão, qual fechada)
    botoesNaVez(state, p) {
      if (state.phase !== 'SWAP' || p.readySwap || !podeUsar(p, 'troca_ousada') || !p.hand.length || !p.closed.length) return [];
      const resta = nivel(p, 'troca_ousada') - usos(p, 'troca_ousada');
      return [{ id: 'troca_ousada', txt: BOTOES.trocaOusada(resta), acao: { type: 'SWAP_CLOSED' }, passos: [
        { titulo: BOTOES.trocaOusadaMao, opcoes: p.hand.slice().sort((a, b) => a.val - b.val).map(c => ({ txt: BOTOES.cartaDaMao(c), campos: { handId: c.id } })) },
        { titulo: BOTOES.trocaOusadaFechada, opcoes: p.closed.map((c, i) => ({ txt: BOTOES.fechadaN(c, i), campos: { closedId: c.id } })) }] }];
    },
    // IA (o bot já nasce pronto): guarda nas fechadas os especiais que sobraram na mão (2, 10, Coringa)
    iaPreparacao(state, bot) {
      while (podeUsar(bot, 'troca_ousada')) {
        const h = bot.hand.findIndex(x => especial(x, state.rules));
        const f = bot.closed.findIndex(x => !x.espiada);
        if (h === -1 || f === -1) break;
        trocarFechada(bot, h, f, null);
      }
    }
  }
};

const AVALANCHE = {
  id: 'avalanche',
  momentos: {
    /* Jogar 2 iguais ou mais: o próximo fica ❄️ Gelado na vez dele (II: por 2 vezes; III: todos
       os adversários, por 2 vezes). Antes deixava Sobrecarregado (mais cartas), o que ajudava o bot. Redesenho B4 (2026-12-08): com esta IA, o tamanho da mão quase não pesa (docs/escalada-diario.md). */
    aposJogada(state, player, sample, burned, playAgain, E, prox, ctx) {
      const n = nivel(player, 'avalanche');
      if (!n || !ctx || ctx.count < 2) return;
      const alvos = (n === 3 ? state.players : [prox]).filter(p => p && p !== player && !p.escaped);
      const feitos = alvos.filter(a => aplicarEstado(state, a, 'gelado', { vezes: n >= 2 ? 2 : 1, por: player.id }, E));
      if (feitos.length) efeito(E, player, 'avalanche', { alvos: feitos.map(a => a.id) });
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
