// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

/* Modo Escalada · AS PASSIVAS DOS APOSTADORES NA PARTIDA (spec 7, B3)
   O Apostador da run entra nos mods de "você" (mods[id] = 1, run/build.js). Aqui ficam as
   passivas que agem na partida. Seu Amparo (vidas) e Nhô Moeda (T) agem na run (run.js e
   run/build.js), e A Rasteira (estados +1 vez) em ../estados.js (aplicarEstado).
   Onde mexer: o que a passiva de um Apostador faz na partida. */
import { aplicarEstado } from '../estados.js';
import { efeito, nivel } from '../jogador.js';

// Dona Brasa: seus 10 deixam o próximo Marcado
const DONA_BRASA = {
  id: 'dona_brasa',
  momentos: {
    aposJogada(state, player, sample, burned, playAgain, E, prox) {
      if (!nivel(player, 'dona_brasa') || sample.isJoker || sample.val !== 10 || !prox || prox === player || prox.escaped) return;
      if (aplicarEstado(state, prox, 'marcado', { por: player.id }, E)) efeito(E, player, 'dona_brasa', { alvos: [prox.id] });
    }
  }
};
// Os outros agem fora da partida ou na regra dos estados: ficam no registro para a lista ficar completa
const NA_RUN = ['seu_amparo', 'nho_moeda', 'a_rasteira'].map(id => ({ id, naRun: true }));

export default [DONA_BRASA, ...NA_RUN];
