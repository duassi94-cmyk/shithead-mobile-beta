// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

/* Modo Escalada · PODERES DE ♦ OUROS (mão cheia)
   Cada poder: { id, momentos } (os momentos estão em registro.js). Onde mexer: o que um
   poder de Ouros faz. */
import { aplicarEstado } from '../estados.js';
import { efeito, nivel, podeUsar, usar, usos, vizinho, variante, usoExp } from '../jogador.js';
import { BOTOES } from '../textos.js';

const BOLSO_FUNDO = {
  id: 'bolso_fundo',
  momentos: {
    // I: começa com T+1 cartas na mão (o T não muda)
    maoInicialExtra: (p) => (nivel(p, 'bolso_fundo') === 1 ? 1 : 0),
    // II e III: o seu T sobe 1 e 2
    tamanhoExtra(p) { const b = nivel(p, 'bolso_fundo'); return b >= 2 ? b - 1 : 0; }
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
    /* Jogar iguais deixa o próximo ❄️ Gelado na vez dele: I com 3 iguais ou mais; II com 2 ou
       mais; III com 2 ou mais, e todos os adversários. Antes deixava Sobrecarregado (mais cartas),
       o que ajudava o bot; com Gelado a partir de 2 iguais, rendia +16 a +23. Redesenho B4, 2ª rodada (2026-12-08; docs/simulacao/plano-redesenho-t.md).
       EXPERIMENTO (3ª rodada, sem Gelado): A3 Marcado, A4 Muralha, A5 Presente (variante()). */
    aposJogada(state, player, sample, burned, playAgain, E, prox, ctx) {
      const n = nivel(player, 'avalanche');
      const v = variante('avalanche');
      if (!n || !ctx) return;
      if (v) {
        if (ctx.count < 2) return;
        // A3: o próximo (III: todos os adversários) fica 🎯 Marcado
        if (v === 'A3') {
          const alvos = (n === 3 ? state.players : [prox]).filter(p => p && p !== player && !p.escaped);
          const feitos = alvos.filter(a => aplicarEstado(state, a, 'marcado', { por: player.id }, E));
          if (feitos.length) efeito(E, player, 'avalanche', { alvos: feitos.map(a => a.id) });
        }
        // A4: os seus iguais só são cobertos com o mesmo valor ou um 10 (I: o 2 também salva)
        if (v === 'A4' && !burned && state.discard.length && prox && prox !== player) {
          state.muralha = { de: player.id, alvo: prox.id, topo: state.discard[state.discard.length - 1].id, salva2: n < 3 };
          efeito(E, player, 'avalanche', { alvos: [prox.id] });
        }
        // A5: entrega a sua menor carta da mão ao próximo (I: 2x, III: 4x por partida)
        if (v === 'A5' && prox && prox !== player && !player.escaped && player.hand.length) {
          const menor = player.hand.reduce((a, c) => (c.val < a.val ? c : a), player.hand[0]);
          if (!usoExp(player, 'avalanche', n === 3 ? 4 : 2)) return;
          player.hand.splice(player.hand.indexOf(menor), 1);
          prox.hand.push(menor);
          efeito(E, player, 'avalanche', { alvos: [prox.id] });
        }
        return;
      }
      if (ctx.count < (n === 1 ? 3 : 2)) return;
      const alvos = (n === 3 ? state.players : [prox]).filter(p => p && p !== player && !p.escaped);
      const feitos = alvos.filter(a => aplicarEstado(state, a, 'gelado', { vezes: 1, por: player.id }, E));
      if (feitos.length) efeito(E, player, 'avalanche', { alvos: feitos.map(a => a.id) });
    },
    // A4 (experimento): enquanto o topo for a jogada da Avalanche, o alvo só cobre com o mesmo valor ou especial
    cartaBloqueada(state, card, player) {
      const m = state.muralha;
      if (!m || m.alvo !== player.id || !state.discard.length) return false;
      const topo = state.discard[state.discard.length - 1];
      if (topo.id !== m.topo) return false;
      const r = state.rules;
      if (card.val === topo.val || (card.isJoker && r.pjoker) || (card.val === 10 && r.p10) || (m.salva2 && card.val === 15 && r.p2)) return false;
      return 'Avalanche: cubra com o mesmo valor ou com um 10.';
    },
    aoFimDaVez(state, player) { if (state.muralha && state.muralha.alvo === player.id) delete state.muralha; },
    aoRecolher(state) { delete state.muralha; },
    aoQueimarMonte(state) { delete state.muralha; }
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
