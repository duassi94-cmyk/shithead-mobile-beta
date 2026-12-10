// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

/* Modo Escalada · RELÍQUIAS (as que agem na partida)
   Cada relíquia: { id, momentos } (os momentos estão em registro.js). As que mudam níveis
   (Talismãs, Catalisador, Cetro de Gelo, Caco de Espelho) ficam em ../bosses.js
   (nivelEfetivo) e ../jogador.js (usos); Coração Extra, na run. Herança, Escudo de Monte e
   Reflexo mexem no recolher. Onde mexer: o que uma relíquia faz na partida. */
import { aoQueimar, aplicarEstado } from '../estados.js';
import { dezSemPoder } from '../bosses.js';
import { planoRecolher } from '../recolher.js';
import { efeito, nivel, podeUsar, usar, vizinho } from '../jogador.js';
import { BOTOES } from '../textos.js';

const CORINGA_PARTICULAR = {
  id: 'coringa_particular',
  momentos: {
    // Um Coringa na mão desde o início (se houver Coringa nas regras)
    reservar(p, pegar, regras) { if (nivel(p, 'coringa_particular') && regras.pjoker) pegar(c => c.isJoker); }
  }
};

const PA_DO_COVEIRO = {
  id: 'pa_do_coveiro',
  momentos: {
    /* O 10 queima e você joga de novo; se a regra já dá jogar de novo, queima também a sua
       menor carta da mão */
    queimaAoJogar(state, player, sample, count, E) {
      if (!state.escalada || sample.isJoker || sample.val !== 10 || !state.rules.p10 || !nivel(player, 'pa_do_coveiro') || dezSemPoder(state, player)) return null;
      if (state.rules.after10 === 'again' && player.hand.length > 0) {
        let i = 0;
        player.hand.forEach((c, k) => { if (c.val < player.hand[i].val) i = k; });
        const c = player.hand.splice(i, 1)[0];
        state.burnedCount = (state.burnedCount || 0) + 1;
        efeito(E, player, 'pa_do_coveiro', { card: c, queima: 'mao' });
      } else efeito(E, player, 'pa_do_coveiro');
      return { queima: true, deNovo: true };
    }
  }
};

const LAPIDE = {
  id: 'lapide',
  momentos: {
    // Quando você queima, o próximo compra 1 carta
    aposJogada(state, player, sample, burned, playAgain, E, prox) {
      if (!burned || !nivel(player, 'lapide') || !prox || prox === player || state.deck.length === 0) return;
      prox.hand.push(state.deck.shift());
      E && E.push({ type: 'flight', fx: { kind: 'DRAW', actorId: prox.id, count: 1 } });
      efeito(E, player, 'lapide', { alvos: [prox.id] });
    }
  }
};

const COROA_GELADA = {
  id: 'coroa_gelada',
  momentos: {
    // Pedida na jogada (action.coroa): aceita se ainda há uso; o próximo perde a vez
    usarCoroa(state, player) {
      if (!podeUsar(player, 'coroa_gelada')) return false;
      usar(player, 'coroa_gelada');
      state.coroaPendente = player.id;
      return true;
    },
    aposJogada(state, player, sample, burned, playAgain, E, prox) {
      if (state.coroaPendente !== player.id) return;
      state.coroaPendente = null;
      if (prox && prox !== player) {
        state.pularVez = prox.id;
        efeito(E, player, 'coroa_gelada', { alvos: [prox.id] });
      }
    },
    // IA: usa quando o próximo está perto de escapar (3 cartas ou menos)
    iaOpcoesJogada(state, bot, next, totalCards) {
      if (!podeUsar(bot, 'coroa_gelada')) return {};
      return next && next !== bot && totalCards(next) <= 3 ? { coroa: true } : {};
    },
    // Tela: no botão acima da mão, arma a Coroa para a próxima jogada (escondida quando já foi usada)
    pedidosNoMenu: (player) => (nivel(player, 'coroa_gelada') ? [{
      id: 'coroa_gelada', txt: BOTOES.coroa, icone: 'i-crown', pedido: { coroa: true },
      pode: podeUsar(player, 'coroa_gelada'), aoArmar: BOTOES.coroaArmada, aoGuardar: BOTOES.coroaGuardada
    }] : [])
  }
};

const BOLSA_DO_BARAO = {
  id: 'bolsa_do_barao',
  momentos: {
    // Quando você recolhe, o próximo fica Sobrecarregado +2
    aoRecolher(state, player, count, E) {
      if (!nivel(player, 'bolsa_do_barao')) return;
      const prox = state.players[vizinho(state, state.players.indexOf(player), 1)];
      if (prox && prox !== player && aplicarEstado(state, prox, 'sobrecarregado', { mais: 2 }, E)) efeito(E, player, 'bolsa_do_barao', { alvos: [prox.id] });
    }
  }
};

const CETRO_DE_GELO = {
  id: 'cetro_de_gelo',
  momentos: {
    // Sobre o seu 7 não dá para fugir com o 2 (e Sete Afiado e Gelo Fino vão a III: ../bosses.js)
    seteSemFuga: (state, player) => !!nivel(player, 'cetro_de_gelo')
  }
};

const CACO_DE_ESPELHO = {
  id: 'caco_de_espelho',
  momentos: {
    // Conhece todas as fechadas desde o início (e Olho Mágico vai a III: ../bosses.js)
    quantasEspiar: (p) => (nivel(p, 'caco_de_espelho') ? Infinity : 0)
  }
};

// Escudo de Monte e Reflexo: no lugar de recolher (1x por partida cada); em seguida a vez passa
function noLugarDeRecolher(id) {
  return (state, E, player, action, M) => {
    if (!(id === 'escudo_de_monte' ? action.queimarMonte : action.reflexo && !action.queimarMonte)) return null;
    const count = state.discard.length;
    if (!podeUsar(player, id)) return { ok: false, events: E };
    const prev = state.players[vizinho(state, state.players.indexOf(player), -1)];
    if (id === 'reflexo' && (!prev || prev === player)) return { ok: false, events: E };
    usar(player, id);
    E.push({ type: 'turnLog', entry: {
      player: player.name, persona: player.persona || 'human',
      action: id === 'reflexo' ? 'PICKUP_REFLECTED' : 'PILE_BURNED_RELIC',
      handBefore: player.hand.map(M.label), openBefore: player.open.map(M.label),
      discardTopBefore: M.topLabel(state), discardCountBefore: count
    } });
    efeito(E, player, id, { nivel: 1, alvos: id === 'reflexo' ? [prev.id] : [] });
    let fx;
    if (id === 'escudo_de_monte') {
      state.burnedCount = (state.burnedCount || 0) + count;
      state.discard = [];
      state.discardPlayGroups = [];
      state.constraint7 = false;
      state.freePlayAfterJoker = false;
      state.freePlayAfter2 = false;
      state.rasteira = null;
      aoQueimar(state, null, E);
      state.bannerText = `${player.name} usou o Escudo de Monte: o monte foi queimado!`;
      fx = { kind: 'PLAY', actorId: player.id, cards: [], sfxTag: 'BURN10', burned: true };
      E.push({ type: 'flight', fx }); // som, chamas e brasa no "Fora"
    } else {
      const plano = planoRecolher(state, prev, {});
      const got = M.collectPile(state, prev, count, E, plano);
      state.bannerText = `${player.name} usou o Reflexo: ${prev.name} recolheu o monte (${got} cartas)!`;
      E.push({ type: 'pickup', playerId: prev.id, count: got });
      fx = { kind: 'PICKUP', actorId: prev.id, count: got, sfxTag: 'PICKUP' };
      E.push({ type: 'flight', fx });
      if (M.fugasAposRecolher(state, E, prev, fx)) return { ok: true, events: E };
    }
    M.advance(state, E, false, fx);
    return { ok: true, events: E };
  };
}
const botaoNoLugar = (id, txt, acao) => (state, player) => (podeUsar(player, id) ? [{ txt, acao }] : []);
const ESCUDO_DE_MONTE = { id: 'escudo_de_monte', momentos: {
  recolherNoLugar: noLugarDeRecolher('escudo_de_monte'),
  opcoesRecolher: botaoNoLugar('escudo_de_monte', BOTOES.escudoDeMonte, { queimarMonte: true }) } };
const REFLEXO = { id: 'reflexo', momentos: {
  recolherNoLugar: noLugarDeRecolher('reflexo'),
  opcoesRecolher: botaoNoLugar('reflexo', BOTOES.reflexo, { reflexo: true }) } };

// Herança: queima até 3 das cartas que leva ao recolher (mecanismo em ../recolher.js)
const HERANCA = { id: 'heranca', mecanismo: 'recolher' };

// Agem fora da partida (níveis, usos, vidas): ficam no registro para a lista ficar completa
const NA_RUN = ['talisma_espadas', 'talisma_copas', 'talisma_ouros', 'talisma_paus', 'catalisador', 'coracao_extra']
  .map(id => ({ id, naRun: true }));

export default [CORINGA_PARTICULAR, PA_DO_COVEIRO, LAPIDE, COROA_GELADA, BOLSA_DO_BARAO, CETRO_DE_GELO, CACO_DE_ESPELHO,
  ESCUDO_DE_MONTE, REFLEXO, HERANCA, ...NA_RUN];
