// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

/* Modo Escalada · PODERES DE ♠ ESPADAS (queimar e correr)
   Cada poder: { id, momentos } (os momentos estão em registro.js). Dados e textos no
   catálogo (../catalogo.js, ../textos.js). Onde mexer: o que um poder de Espadas faz. */
import { aplicarEstado } from '../estados.js';
import { efeito, nivel, podeUsar, usar, vizinho } from '../jogador.js';

const NOVE_ARDENTE = {
  id: 'nove_ardente',
  momentos: {
    // O 9 queima o monte e você joga de novo (I: 1x, II: 2x por partida, III: sempre)
    queimaAoJogar(state, player, sample, count, E) {
      if (!state.escalada || sample.isJoker || sample.val !== 9 || !podeUsar(player, 'nove_ardente')) return null;
      if (nivel(player, 'nove_ardente') < 3) usar(player, 'nove_ardente');
      efeito(E, player, 'nove_ardente');
      return { queima: true, deNovo: true };
    },
    // IA: um 9 que queima vale quase um 10
    iaQueimaComoDez: (p, card) => card.val === 9 && podeUsar(p, 'nove_ardente')
  }
};

const TRINCA_FATAL = {
  id: 'trinca_fatal',
  momentos: {
    // 4 iguais de uma vez (3 iguais no II e III) queimam; no III, o próximo fica Marcado
    queimaAoJogar(state, player, sample, count, E) {
      const tf = nivel(player, 'trinca_fatal');
      if (!state.escalada || sample.isJoker || !tf || count < (tf === 1 ? 4 : 3)) return null;
      efeito(E, player, 'trinca_fatal');
      if (tf === 3) {
        const prox = state.players[vizinho(state, state.players.indexOf(player), 1)];
        if (prox && prox !== player && !prox.escaped) aplicarEstado(state, prox, 'marcado', { por: player.id }, E);
      }
      return { queima: true, deNovo: true };
    }
  }
};

const PONTA_DE_FACA = {
  id: 'ponta_de_faca',
  momentos: {
    /* Se queimou: Marca o próximo (I), o próximo e o anterior (II) ou todos os outros (III).
       Vem depois da contagem de queimas do Marcado: a queima que marca não gasta a marca nova. */
    aposJogada(state, player, sample, burned, playAgain, E, prox) {
      const pf = nivel(player, 'ponta_de_faca');
      if (!burned || !pf) return;
      const idx = state.players.indexOf(player);
      let alvos = [prox];
      if (pf === 2) alvos.push(state.players[vizinho(state, idx, -1)]);
      if (pf === 3) alvos = state.players.filter(p => p !== player && !p.escaped);
      alvos = alvos.filter((p, i) => p && p !== player && !p.escaped && alvos.indexOf(p) === i);
      if (!alvos.length) return;
      alvos.forEach(a => aplicarEstado(state, a, 'marcado', { por: player.id }, E));
      efeito(E, player, 'ponta_de_faca', { alvos: alvos.map(a => a.id) });
    }
  }
};

export default [NOVE_ARDENTE, TRINCA_FATAL, PONTA_DE_FACA];
