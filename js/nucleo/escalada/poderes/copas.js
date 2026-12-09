// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

/* Modo Escalada · PODERES DE ♥ COPAS (aguentar o tranco)
   Cada poder: { id, momentos } (os momentos estão em registro.js). Onde mexer: o que um
   poder de Copas faz. Seguro de Monte usa o mecanismo comum do recolher (../recolher.js). */
import { mesaEsfriou, removerEstado } from '../estados.js';
import { efeito, nivel, podeUsar, usar, valorBaixo, perguntaDeUso, restantes } from '../jogador.js';

const CORACAO_QUENTE = {
  id: 'coracao_quente',
  momentos: {
    // Começa com escudos (I: 1, II: 2, III: 3; no máximo 3). Balanço B4 (2026-12-08): com 2/3/3 rendia acima da meta
    aoDistribuir(state, p) {
      const cq = nivel(p, 'coracao_quente');
      if (cq) p.escudos = Math.min(3, (p.escudos || 0) + cq);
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
      // III: a última fechada que não serve vai para a mão, e a vez passa sem recolher (2ª rodada de ideias, 2026-12-09)
      if (state.escalada && nivel(player, 'rede_de_seguranca') === 3 && player.closed.length === 0) {
        chosen.public = true; player.hand.push(chosen); efeito(E, player, 'rede_de_seguranca', { card: chosen });
        M.advance(state, E, false, { kind: 'PASS', actorId: player.id }); return true;
      }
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
    /* Depois de recolher, a vez continua com você (usos por partida em ../jogador.js). Regra
       "sempre há escolha": ao pegar o monte, a pessoa escolhe usar ou guardar (perguntasNoRecolher;
       guardado, não joga em seguida e não gasta; relato de 2026-12-09), e a vez extra ainda pode
       ser passada: o uso só é gasto quando a vez acaba sem passar. Recolher de novo na vez extra
       também conta como uso dela. */
    aoRecolher(state, player, count, E, marcas) {
      if (marcas.guardar.has('revide')) state.revideGuardado = player.id; else delete state.revideGuardado;
    },
    jogaAposRecolher(state, player, E) {
      if (!state.escalada || player.escaped) return false;
      if (state.revidePendente === player.id) { usar(player, 'revide'); delete state.revidePendente; }
      if (state.revideGuardado === player.id) { delete state.revideGuardado; return false; }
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
    aoPassar(state, player) { if (state.revidePendente === player.id) delete state.revidePendente; },
    // Tela: recolher agora daria o Revide; se a vez extra de agora ainda vai gastar 1, precisa sobrar outro
    perguntasNoRecolher(state, player) {
      if (!state.escalada || player.escaped || !nivel(player, 'revide')) return [];
      return restantes(player, 'revide') - (state.revidePendente === player.id ? 1 : 0) > 0 ? [perguntaDeUso(player, 'revide')] : [];
    }
  }
};

/* ---- Andar 2 (Modo II em diante) ---- */
const TROCO = {
  id: 'troco',
  momentos: {
    /* Ao recolher (I: 1x, II: 2x, III: 3x por partida), quem jogou a carta de cima recebe 1 carta
       da sua mão (2 no III): as mais
       baixas (o 2, o 10 e o Coringa por último) entre as que você já tinha antes de recolher
       (a recolhida voltaria para ele e os dois ficariam num vaivém). Você fica sempre com 1.
       Com a mesa fria (estados.js: mesaEsfriou), não age: entre dois jogadores presos, as cartas
       só trocariam de mão para sempre (fuzz, 2026-12-06). */
    aoRecolher(state, player, count, E, marcas) {
      const n = nivel(player, 'troco');
      const alvo = marcas.topoDe;
      if (!n || !alvo || alvo === player || alvo.escaped || mesaEsfriou(state) || !podeUsar(player, 'troco') || marcas.guardar.has('troco')) return;
      const dadas = [];
      for (let i = 0; i < (n === 3 ? 2 : 1) && player.hand.length > 1; i++) {
        const minhas = player.hand.filter(c => marcas.maoAntes.has(c.id));
        if (!minhas.length) break;
        const c = minhas.reduce((a, b) => (valorBaixo(b) < valorBaixo(a) ? b : a));
        player.hand.splice(player.hand.indexOf(c), 1);
        c.public = true;
        alvo.hand.push(c);
        dadas.push(c);
      }
      if (dadas.length) { usar(player, 'troco'); efeito(E, player, 'troco', { alvos: [alvo.id], cards: dadas }); }
    },
    // Tela: recolher agora daria o Troco (uso limitado): a pessoa escolhe usar ou guardar ("sempre há escolha")
    perguntasNoRecolher(state, player) {
      const grupos = state.discardPlayGroups || [];
      const ultimo = grupos[grupos.length - 1];
      const alvo = ultimo && state.players.find(p => p.id === ultimo.playerId);
      if (!nivel(player, 'troco') || !podeUsar(player, 'troco') || !player.hand.length) return [];
      if (!alvo || alvo === player || alvo.escaped || mesaEsfriou(state)) return [];
      return [perguntaDeUso(player, 'troco')];
    }
  }
};
// Fôlego Longo: vidas da run (vencer boss, escapar em 1º, vida máxima), em ../run.js
const FOLEGO_LONGO = { id: 'folego_longo', naRun: true };

/* ---- Lendário ---- */
// Coração de Pedra: nunca leva mais de 5 cartas ao recolher (mecanismo em ../recolher.js)
const CORACAO_DE_PEDRA = { id: 'coracao_de_pedra', mecanismo: 'recolher' };

export default [CORACAO_QUENTE, SEGURO_DE_MONTE, REDE_DE_SEGURANCA, REVIDE, TROCO, FOLEGO_LONGO, CORACAO_DE_PEDRA];
