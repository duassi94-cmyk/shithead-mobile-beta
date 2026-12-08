// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

/* Modo Escalada · DUOS (spec 6): um poder de dois naipes, que aparece nas ofertas de qualquer
   um dos dois quando você cumpre os pré-requisitos (catalogo.js: REQUISITOS).
   Cada Duo: { id, momentos } (os momentos estão em registro.js). Onde mexer: o que um Duo faz.
   Cofre usa o mecanismo comum do recolher (../recolher.js). */
import { aplicarEstado, temEstado } from '../estados.js';
import { efeito, nivel, queimarDaMao, valorBaixo } from '../jogador.js';

const FORNALHA = {
  id: 'fornalha',
  momentos: {
    // Quando você queima o monte, queima junto 1 carta da mão (2 com 5 ou mais), as mais baixas
    aoQueimarMonte(state, quem, E) {
      if (!quem || quem.escaped || !nivel(quem, 'fornalha')) return;
      const fora = queimarDaMao(state, quem, quem.hand.length >= 5 ? 2 : 1);
      if (fora.length) efeito(E, quem, 'fornalha', { cards: fora, queima: 'mao' });
    }
  }
};

const BRASA_PROTETORA = {
  id: 'brasa_protetora',
  momentos: {
    // Cada queima sua dá 1 escudo (até 3)
    aoQueimarMonte(state, quem, E) {
      if (!quem || !nivel(quem, 'brasa_protetora') || (quem.escudos || 0) >= 3) return;
      quem.escudos = (quem.escudos || 0) + 1;
      efeito(E, quem, 'brasa_protetora');
    }
  }
};

const CHOQUE_TERMICO = {
  id: 'choque_termico',
  momentos: {
    // Quando um adversário Vulnerável (2 estados ou mais antes de recolher) recolhe, você queima 2 cartas da mão
    aoRecolher(state, player, count, E, marcas) {
      if (!marcas.vulneravel) return;
      state.players.forEach(p => {
        if (p === player || p.escaped || !nivel(p, 'choque_termico')) return;
        const fora = queimarDaMao(state, p, 2);
        if (fora.length) efeito(E, p, 'choque_termico', { alvos: [player.id], cards: fora, queima: 'mao' });
      });
    }
  }
};

// Cofre: recolher 8 ou mais queima as recolhidas abaixo de 7 (mecanismo em ../recolher.js)
const COFRE = { id: 'cofre', mecanismo: 'recolher' };

const VINGANCA = {
  id: 'vinganca',
  momentos: {
    // Quando você recolhe, quem jogou a carta de cima fica Gelado e Desfalcado
    aoRecolher(state, player, count, E, marcas) {
      const alvo = marcas.topoDe;
      if (!nivel(player, 'vinganca') || !alvo || alvo === player || alvo.escaped) return;
      aplicarEstado(state, alvo, 'gelado', { por: player.id }, E);
      aplicarEstado(state, alvo, 'desfalcado', { por: player.id }, E);
      efeito(E, player, 'vinganca', { alvos: [alvo.id] });
    }
  }
};

const PAGAR_EM_DOBRO = {
  id: 'pagar_em_dobro',
  momentos: {
    // Com 5 cartas ou mais na mão, cada jogada sua deixa o próximo Sobrecarregado +1 (somando, até +3)
    aposJogada(state, player, sample, burned, playAgain, E, prox, ctx) {
      if (state.dobroPulou) delete state.dobroPulou[player.id]; // jogou: pode perder a vez de novo depois
      const exp = (globalThis.EXPERIMENTO_T || {}).pagar_em_dobro; // EXPERIMENTO (sai depois da escolha)
      if (exp) {
        const u = state.ultimoPresente;
        delete state.ultimoPresente;
        // P1: quem recebe o seu Presente também perde a próxima vez
        if (exp === 'P1' && u && u.de === player.id && nivel(player, 'pagar_em_dobro')) {
          state.pularVez = u.alvo;
          efeito(E, player, 'pagar_em_dobro', { alvos: [u.alvo] });
        }
        return;
      }
      if (!nivel(player, 'pagar_em_dobro') || !ctx || ctx.maoAntes < 5 || !prox || prox === player) return;
      const antes = temEstado(prox, 'sobrecarregado') ? (prox.estados.sobrecarregado.mais || 1) : 0;
      if (aplicarEstado(state, prox, 'sobrecarregado', { mais: Math.min(3, antes + 1), por: player.id }, E)) efeito(E, player, 'pagar_em_dobro', { alvos: [prox.id] });
    },
    /* Adversário Sobrecarregado e 🎯 Marcado ao mesmo tempo perde a próxima vez (1 vez, até jogar de novo).
       Antes era Desfalcado, que vinha da Rasteira antiga; no redesenho B4 (2026-12-08) quase nada
       deixa Desfalcado, e a Rasteira II/III deixa Marcado. */
    perdeAVez(state, atual) {
      if ((globalThis.EXPERIMENTO_T || {}).pagar_em_dobro) return false; // EXPERIMENTO
      if (nivel(atual, 'pagar_em_dobro') || !temEstado(atual, 'sobrecarregado') || !temEstado(atual, 'marcado')) return false;
      if (!state.players.some(p => p !== atual && !p.escaped && nivel(p, 'pagar_em_dobro'))) return false;
      if (state.dobroPulou && state.dobroPulou[atual.id]) return false;
      (state.dobroPulou || (state.dobroPulou = {}))[atual.id] = true;
      return true;
    },
    aoRecolher(state, player, count, E, marcas) {
      if (state.dobroPulou) delete state.dobroPulou[player.id];
      // EXPERIMENTO P2: quem perde a vez pela sua Rasteira também recebe a sua menor carta
      if ((globalThis.EXPERIMENTO_T || {}).pagar_em_dobro !== 'P2') return;
      const r = marcas && marcas.rasteira;
      if (!r || r.alvo !== player.id || state.pularVez !== player.id) return;
      const de = state.players.find(p => p.id === r.de);
      if (!de || !nivel(de, 'pagar_em_dobro') || !de.hand.length) return;
      if (de.hand.length + de.open.length + de.closed.length + state.deck.length <= 1) return;
      const menor = de.hand.reduce((a, c) => (valorBaixo(c) < valorBaixo(a) ? c : a));
      de.hand.splice(de.hand.indexOf(menor), 1);
      player.hand.push(menor);
      efeito(E, de, 'pagar_em_dobro', { alvos: [player.id] });
    }
  }
};

export default [FORNALHA, BRASA_PROTETORA, CHOQUE_TERMICO, COFRE, VINGANCA, PAGAR_EM_DOBRO];
