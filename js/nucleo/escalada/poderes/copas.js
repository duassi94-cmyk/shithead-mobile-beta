// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

/* Modo Escalada · PODERES DE ♥ COPAS (aguentar o tranco)
   Cada poder: { id, momentos } (os momentos estão em registro.js). Onde mexer: o que um
   poder de Copas faz. Seguro de Monte usa o mecanismo comum do recolher (../recolher.js). */
import { mesaEsfriou, removerEstado } from '../estados.js';
import { efeito, nivel, podeUsar, usar, valorBaixo } from '../jogador.js';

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
    fechadaInvalida(state, E, player, chosen, cIdx, M, action = {}) {
      if (!(state.escalada && !chosen.espiada && player.closed.length > 0 && podeUsar(player, 'rede_de_seguranca'))) return false;
      if (action.semRede) return false; // a pessoa escolheu não usar (recolhe)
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
    /* Depois de recolher, a vez continua com você (usos por partida em ../jogador.js). A vez
       extra pode ser passada (regra "sempre há escolha"): o uso só é gasto quando a vez acaba
       sem passar. Recolher de novo na vez extra também conta como uso dela. */
    jogaAposRecolher(state, player, E) {
      if (!state.escalada || player.escaped) return false;
      if (state.revidePendente === player.id) { usar(player, 'revide'); delete state.revidePendente; }
      if (!podeUsar(player, 'revide')) return false;
      state.revidePendente = player.id;
      efeito(E, player, 'revide');
      return true;
    },
    aoFimDaVez(state, player) {
      if (state.revidePendente !== player.id) return;
      usar(player, 'revide');
      delete state.revidePendente;
    },
    aoPassar(state, player) { if (state.revidePendente === player.id) delete state.revidePendente; }
  }
};

/* ---- Andar 2 (Modo II em diante) ---- */
const TROCO = {
  id: 'troco',
  momentos: {
    /* Ao recolher, quem jogou a carta de cima recebe 1, 2 ou 3 cartas da sua mão: as mais
       baixas (o 2, o 10 e o Coringa por último) entre as que você já tinha antes de recolher
       (a recolhida voltaria para ele e os dois ficariam num vaivém). Você fica sempre com 1.
       Com a mesa fria (estados.js: mesaEsfriou), não age: entre dois jogadores presos, as cartas
       só trocariam de mão para sempre (fuzz, 2026-12-06). */
    aoRecolher(state, player, count, E, marcas) {
      const n = nivel(player, 'troco');
      const alvo = marcas.topoDe;
      if (!n || !alvo || alvo === player || alvo.escaped || mesaEsfriou(state)) return;
      const dadas = [];
      for (let i = 0; i < n && player.hand.length > 1; i++) {
        const minhas = player.hand.filter(c => marcas.maoAntes.has(c.id));
        if (!minhas.length) break;
        const c = minhas.reduce((a, b) => (valorBaixo(b) < valorBaixo(a) ? b : a));
        player.hand.splice(player.hand.indexOf(c), 1);
        c.public = true;
        alvo.hand.push(c);
        dadas.push(c);
      }
      if (dadas.length) efeito(E, player, 'troco', { alvos: [alvo.id], cards: dadas });
    }
  }
};
// Fôlego Longo: vidas da run (vencer boss, escapar em 1º, vida máxima), em ../run.js
const FOLEGO_LONGO = { id: 'folego_longo', naRun: true };

/* ---- Lendário ---- */
// Coração de Pedra: nunca leva mais de 5 cartas ao recolher (mecanismo em ../recolher.js)
const CORACAO_DE_PEDRA = { id: 'coracao_de_pedra', mecanismo: 'recolher' };

export default [CORACAO_QUENTE, SEGURO_DE_MONTE, REDE_DE_SEGURANCA, REVIDE, TROCO, FOLEGO_LONGO, CORACAO_DE_PEDRA];
