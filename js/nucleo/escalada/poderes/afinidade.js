// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

/* Modo Escalada · AFINIDADE (spec 3.4): o bônus de juntar melhorias de um naipe.
   A run conta e passa para a partida como afinidade_<naipe> no nível 1 (com 2) ou 2 (com 4):
   ../arvores.js (modsDeAfinidade). O que vale na partida mora aqui; o resto:
   ♠ com 4 (+1 uso nos efeitos ♠): ../jogador.js; ♣ com 2 (estados +1 vez): ../estados.js;
   ♦ com 2 (4 opções nas ofertas ♦): ../run/ofertas.js; ♥ com 4 (+1 vida máxima): ../run.js.
   Onde mexer: o que a afinidade de um naipe faz na partida. */
import { aplicarEstado } from '../estados.js';
import { dezSemPoder } from '../bosses.js';
import { efeito, nivel } from '../jogador.js';

const ESPADAS = {
  id: 'afinidade_espadas',
  momentos: {
    // Com 2: seus 10 (que queimam) deixam o próximo Marcado
    aposJogada(state, player, sample, burned, playAgain, E, prox) {
      if (!nivel(player, 'afinidade_espadas') || sample.isJoker || sample.val !== 10 || !state.rules.p10 || dezSemPoder(state, player)) return;
      if (prox && prox !== player && aplicarEstado(state, prox, 'marcado', { por: player.id }, E)) efeito(E, player, 'afinidade_espadas', { alvos: [prox.id] });
    }
  }
};

const COPAS = {
  id: 'afinidade_copas',
  momentos: {
    // Com 2: começa cada partida com 1 escudo (até 3)
    aoDistribuir(state, p) { if (nivel(p, 'afinidade_copas')) p.escudos = Math.min(3, (p.escudos || 0) + 1); }
  }
};

const OUROS = {
  id: 'afinidade_ouros',
  momentos: {
    // Com 4: T +1
    tamanhoExtra: (p) => (nivel(p, 'afinidade_ouros') >= 2 ? 1 : 0)
  }
};

const PAUS = {
  id: 'afinidade_paus',
  momentos: {
    // Com 4: o boss começa a partida Gelado
    aoDistribuir(state, p) {
      if (nivel(p, 'afinidade_paus') < 2 || !state.boss) return;
      const boss = state.players.find(o => o.id === state.boss.bossId);
      if (boss && boss !== p) aplicarEstado(state, boss, 'gelado', { por: p.id });
    }
  }
};

export default [ESPADAS, COPAS, OUROS, PAUS];
