// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

/* Modo Escalada · PODERES DE ♣ PAUS (atrapalhar a mesa)
   Cada poder: { id, momentos } (os momentos estão em registro.js). Onde mexer: o que um
   poder de Paus faz. */
import { aplicarEstado } from '../estados.js';
import { efeito, nivel, tirarMenorCarta } from '../jogador.js';

const SETE_AFIADO = {
  id: 'sete_afiado',
  momentos: {
    // O seu 7 exige 6, 5 ou 4 ou menos (I, II, III)
    limite7(player) { const n = nivel(player, 'sete_afiado'); return n ? 6 - n : null; }
  }
};

// Gelo Fino: esta carta deixa o próximo Gelado? (7; II: e o 8; III: e o 2, o 10 e o Coringa)
function geloFinoAplica(player, sample, rules) {
  const n = nivel(player, 'gelo_fino');
  if (!n) return false;
  const v = sample.val;
  if (!sample.isJoker && v === 7) return true;
  if (n >= 2 && !sample.isJoker && v === 8) return true;
  if (n === 3) return (v === 10 && rules.p10) || (v === 15 && rules.p2) || (sample.isJoker && rules.pjoker);
  return false;
}
const GELO_FINO = {
  id: 'gelo_fino',
  momentos: {
    aposJogada(state, player, sample, burned, playAgain, E, prox) {
      if (!prox || prox === player || !geloFinoAplica(player, sample, state.rules)) return;
      aplicarEstado(state, prox, 'gelado', {}, E);
      efeito(E, player, 'gelo_fino', { alvos: [prox.id] });
    }
  }
};

const RASTEIRA = {
  id: 'rasteira',
  momentos: {
    // Guarda quem é o próximo: se ele recolher logo em seguida, fica Desfalcado
    aposJogada(state, player, sample, burned, playAgain, E, prox) {
      if (!playAgain && prox && prox !== player && nivel(player, 'rasteira')) state.rasteira = { de: player.id, alvo: prox.id };
    },
    /* Quem recolheu logo depois da sua jogada fica Desfalcado (I: 3 vezes; II e III: até o
       baralho acabar; III: e Gelado). A vez de quem recolhe acaba agora e já desconta 1: +1. */
    aoRecolher(state, player, count, E, marcas) {
      const r = marcas.rasteira;
      if (!r || r.alvo !== player.id) return;
      const de = state.players.find(p => p.id === r.de);
      const n = nivel(de, 'rasteira');
      if (!n) return;
      aplicarEstado(state, player, 'desfalcado', n >= 2 ? { vezes: 999, ateBaralho: true } : { vezes: 3 + 1 }, E);
      if (n === 3) aplicarEstado(state, player, 'gelado', { vezes: 1 + 1 }, E);
      efeito(E, de, 'rasteira', { alvos: [player.id] });
    }
  }
};

const XEQUE = {
  id: 'xeque',
  momentos: {
    aposJogada(state, player, sample, burned, playAgain, E, prox) {
      if (!playAgain && prox && prox !== player && nivel(player, 'xeque')) state.xeque = { de: player.id, alvo: prox.id };
    },
    /* Quem recolheu logo depois da sua jogada → você queima a(s) menor(es) carta(s) (da mão;
       sem mão, das abertas). I: só com 5 cartas ou mais no monte; III: 2 cartas com 8 ou mais.
       Nunca a última carta: escapar fica para uma jogada. */
    aoRecolher(state, player, count, E, marcas) {
      const r = marcas.xeque;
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
  }
};

export default [SETE_AFIADO, GELO_FINO, RASTEIRA, XEQUE];
export { geloFinoAplica };
