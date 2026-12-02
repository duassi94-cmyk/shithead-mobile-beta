// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

/* Modo Escalada · PODERES DE ♦ OUROS (mão cheia)
   Cada poder: { id, momentos } (os momentos estão em registro.js). Onde mexer: o que um
   poder de Ouros faz. */
import { aplicarEstado } from '../estados.js';
import { efeito, nivel, podeUsar, usar, vizinho } from '../jogador.js';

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
      return true;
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

export default [BOLSO_FUNDO, DOIS_NA_MANGA, ECO, OLHO_MAGICO];
