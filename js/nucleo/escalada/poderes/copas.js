// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

/* Modo Escalada · PODERES DE ♥ COPAS (aguentar o tranco)
   Cada poder: { id, momentos } (os momentos estão em registro.js). Onde mexer: o que um
   poder de Copas faz. Seguro de Monte usa o mecanismo comum do recolher (../recolher.js). */
import { removerEstado } from '../estados.js';
import { efeito, nivel, podeUsar, usar } from '../jogador.js';

const CORACAO_QUENTE = {
  id: 'coracao_quente',
  momentos: {
    // Começa com escudos (I: 2, II e III: 3; no máximo 3)
    aoDistribuir(state, p) {
      const cq = nivel(p, 'coracao_quente');
      if (cq) p.escudos = Math.min(3, (p.escudos || 0) + (cq === 1 ? 2 : 3));
    },
    // III: gastar um escudo tira os seus estados
    aoUsarEscudo(state, player, E) {
      if (nivel(player, 'coracao_quente') === 3 && player.estados) {
        Object.keys(player.estados).forEach(id => removerEstado(player, id, E, 'escudo'));
      }
    }
  }
};

// Seguro de Monte: leva só a metade de cima ao recolher (mecanismo em ../recolher.js)
const SEGURO_DE_MONTE = { id: 'seguro_de_monte', mecanismo: 'recolher' };

const REDE_DE_SEGURANCA = {
  id: 'rede_de_seguranca',
  momentos: {
    // III: conhece 1 fechada desde o início
    quantasEspiar: (p) => (nivel(p, 'rede_de_seguranca') === 3 ? 1 : 0),
    /* A fechada virada não serviu: ela volta (agora conhecida) e a pessoa escolhe outra.
       Só para carta que ela ainda não conhecia e quando há outra fechada para escolher. */
    fechadaInvalida(state, E, player, chosen, cIdx, M) {
      if (!(state.escalada && !chosen.espiada && player.closed.length > 0 && podeUsar(player, 'rede_de_seguranca'))) return false;
      player.closed.splice(cIdx, 0, chosen);
      chosen.espiada = true;
      usar(player, 'rede_de_seguranca');
      E.push({ type: 'turnLog', entry: { player: player.name, persona: player.persona || 'human', action: 'BLIND_RETRY', cardFlipped: M.label(chosen) } });
      efeito(E, player, 'rede_de_seguranca', { card: chosen });
      state.bannerText = `${player.name} virou ${chosen.label}${chosen.suit}, que não servia: a Rede de Segurança devolveu a carta!`;
      M.advance(state, E, true, { kind: 'RETRY', actorId: player.id });
      return true;
    }
  }
};

const REVIDE = {
  id: 'revide',
  momentos: {
    // Depois de recolher, a vez continua com você (usos por partida em ../jogador.js)
    jogaAposRecolher(state, player, E) {
      if (!state.escalada || !podeUsar(player, 'revide') || player.escaped) return false;
      usar(player, 'revide');
      efeito(E, player, 'revide');
      return true;
    }
  }
};

export default [CORACAO_QUENTE, SEGURO_DE_MONTE, REDE_DE_SEGURANCA, REVIDE];
