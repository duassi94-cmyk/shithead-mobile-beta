// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

/* Modo Escalada · PODERES DE ♠ ESPADAS (queimar e correr)
   Cada poder: { id, momentos } (os momentos estão em registro.js). Dados e textos no
   catálogo (../catalogo.js, ../textos.js). Onde mexer: o que um poder de Espadas faz. */
import { aplicarEstado, tamanhoMao } from '../estados.js';
import { efeito, nivel, podeUsar, usar, vizinho, queimarDaMao, perguntaDeUso, variante, usoExp } from '../jogador.js';
import { BOTOES } from '../textos.js';

const NOVE_ARDENTE = {
  id: 'nove_ardente',
  momentos: {
    // O 9 queima o monte e você joga de novo (I: 1x, II: 2x por partida, III: sempre).
    // Com limite, a pessoa pode guardar o uso (action.guardar; regra "sempre há escolha")
    queimaAoJogar(state, player, sample, count, E, ctx) {
      if (!state.escalada || sample.isJoker || sample.val !== 9 || !podeUsar(player, 'nove_ardente')) return null;
      if (ctx && ctx.guardar && ctx.guardar.includes('nove_ardente')) return null;
      if (nivel(player, 'nove_ardente') < 3) usar(player, 'nove_ardente');
      efeito(E, player, 'nove_ardente');
      return { queima: true, deNovo: true };
    },
    // IA: um 9 que queima vale quase um 10
    queimaComoDez: (p, card) => card.val === 9 && podeUsar(p, 'nove_ardente'),
    // Tela: jogar um 9 com o Nove Ardente ainda limitado pergunta se usa ou guarda
    perguntasNaJogada(state, player, cartas) {
      if (!state.escalada || !cartas.length || cartas[0].isJoker || cartas[0].val !== 9) return [];
      if (!podeUsar(player, 'nove_ardente') || nivel(player, 'nove_ardente') >= 3) return [];
      return [perguntaDeUso(player, 'nove_ardente')];
    }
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

/* ---- Andar 2 (Modo II em diante) ---- */
// EXPERIMENTO (Mão Enxuta M4/M6): a exigência acaba na vez do alvo
function tirarAlvo(state, player) {
  const x = state.exigencia;
  if (!x) return;
  x.alvos = x.alvos.filter(id => id !== player.id);
  if (!x.alvos.length) delete state.exigencia;
}
const MAO_ENXUTA = {
  id: 'mao_enxuta',
  momentos: {
    /* A jogada que esvazia a mão (as cartas saíram da mão) deixa o próximo ❄️ Gelado na vez dele
       (I: 1x, II: 2x por partida, III: sempre). O 10 que já queima e o Coringa (que gira as mãos)
       não contam. Antes queimava o monte, o que tirava dos bots a chance de recolhê-lo. Redesenho B4, 2ª rodada (2026-12-08; docs/simulacao/plano-redesenho-t.md). */
    queimaAoJogar(state, player, sample, count, E, ctx) {
      if (!state.escalada || !ctx || !ctx.maoAntes || player.hand.length > 0 || sample.isJoker) return null;
      if (sample.val === 10 && state.rules.p10) return null;
      if (!podeUsar(player, 'mao_enxuta')) return null;
      if (ctx.guardar && ctx.guardar.includes('mao_enxuta')) return null; // a pessoa guardou o uso
      if (variante('mao_enxuta')) { state.maoEsvaziou = player.id; return null; } // EXPERIMENTO: age em aposJogada
      const prox = state.players[vizinho(state, state.players.indexOf(player), 1)];
      if (!prox || prox === player || !aplicarEstado(state, prox, 'gelado', { vezes: 1, por: player.id }, E)) return null;
      if (nivel(player, 'mao_enxuta') < 3) usar(player, 'mao_enxuta');
      efeito(E, player, 'mao_enxuta', { alvos: [prox.id] });
      return null;
    },
    /* EXPERIMENTO (3ª rodada, sem Gelado; variante()): a jogada que esvaziou a mão
       M2: o monte vai para a mão do próximo (I 1x, II 2x, III 3x por partida);
       M4: o próximo precisa jogar figura (J, Q, K, A) ou especial, senão recolhe (III: os dois próximos);
       M6: o próximo joga uma carta sorteada da mão; se não servir, recolhe (III: os dois próximos). */
    aposJogada(state, player, sample, burned, playAgain, E, prox, ctx) {
      /* EXPERIMENTO (4ª rodada, gatilho na mão cheia): a jogada feita com 6 cartas ou mais na mão
         E1: queima a sua menor carta da mão (I 2x, III 4x por partida);
         E3: com 2+ iguais, o monte vai para a mão do próximo (I 1x, III 3x);
         E4: o próximo fica 🎯 Marcado (III: todos os adversários). */
      const ve = variante('mao_enxuta');
      if (ve && ve[0] === 'E') {
        delete state.maoEsvaziou;
        const n = nivel(player, 'mao_enxuta');
        if (!n || !ctx || ctx.maoAntes < 6 || player.escaped) return;
        if (ve === 'E1') {
          if (!player.hand.length || !usoExp(player, 'mao_enxuta', n === 3 ? 4 : 2)) return;
          if (queimarDaMao(state, player, 1).length) efeito(E, player, 'mao_enxuta', { alvos: [] });
        } else if (ve === 'E3') {
          if (ctx.count < 2 || burned || !state.discard.length || !prox || prox === player || prox.escaped) return;
          if (!usoExp(player, 'mao_enxuta', n === 3 ? 3 : 1)) return;
          state.discard.forEach(c => { c.public = true; });
          prox.hand.push(...state.discard);
          state.discard = [];
          state.discardPlayGroups = [];
          state.constraint7 = false;
          state.freePlayAfterJoker = false;
          state.lastPickupBy = prox.id;
          efeito(E, player, 'mao_enxuta', { alvos: [prox.id] });
        } else if (ve === 'E4') {
          const alvos = (n === 3 ? state.players : [prox]).filter(p => p && p !== player && !p.escaped);
          const feitos = alvos.filter(a => aplicarEstado(state, a, 'marcado', { por: player.id }, E));
          if (feitos.length) efeito(E, player, 'mao_enxuta', { alvos: feitos.map(a => a.id) });
        }
        return;
      }
      if (state.maoEsvaziou !== player.id) return;
      delete state.maoEsvaziou;
      const v = variante('mao_enxuta');
      const n = nivel(player, 'mao_enxuta');
      if (!v || !prox || prox === player || prox.escaped) return;
      if (v === 'M2') {
        if (burned || !state.discard.length || !usoExp(player, 'mao_enxuta', n)) return;
        state.discard.forEach(c => { c.public = true; });
        prox.hand.push(...state.discard);
        state.discard = [];
        state.discardPlayGroups = [];
        state.constraint7 = false;
        state.freePlayAfterJoker = false;
        state.lastPickupBy = prox.id;
        efeito(E, player, 'mao_enxuta', { alvos: [prox.id] });
        return;
      }
      if (n < 3) usar(player, 'mao_enxuta');
      const alvos = [prox];
      if (n === 3) {
        const seg = state.players[vizinho(state, state.players.indexOf(prox), 1)];
        if (seg && seg !== player && seg !== prox) alvos.push(seg);
      }
      const cartas = {};
      if (v === 'M6') alvos.forEach(a => { if (a.hand.length) cartas[a.id] = a.hand[Math.floor(Math.random() * a.hand.length)].id; });
      state.exigencia = { tipo: v, alvos: alvos.map(a => a.id), cartas };
      efeito(E, player, 'mao_enxuta', { alvos: alvos.map(a => a.id) });
    },
    cartaBloqueada(state, card, player) {
      const x = state.exigencia;
      if (!x || !x.alvos.includes(player.id)) return false;
      const r = state.rules;
      if (x.tipo === 'M4') {
        if (!state.discard.length) return false;
        if (card.val >= 11 || (card.isJoker && r.pjoker) || (card.val === 10 && r.p10) || (card.val === 15 && r.p2)) return false;
        return 'Mão Enxuta: jogue uma figura (J, Q, K, A) ou uma especial.';
      }
      const sorteada = player.hand.find(c => c.id === x.cartas[player.id]);
      if (!sorteada || card.val === sorteada.val || !player.hand.includes(card)) return false; // iguais à sorteada vão juntas
      return 'Mão Enxuta: nesta vez, só a carta sorteada.';
    },
    aoFimDaVez(state, player) { tirarAlvo(state, player); },
    aoRecolher(state, player) { tirarAlvo(state, player); },
    // Tela: a jogada que esvazia a mão, com a Mão Enxuta ainda limitada, pergunta se usa ou guarda
    perguntasNaJogada(state, player, cartas, daMao) {
      if (!state.escalada || !daMao || !cartas.length || cartas.length !== player.hand.length || cartas[0].isJoker) return [];
      if (cartas[0].val === 10 && state.rules.p10) return [];
      if (!podeUsar(player, 'mao_enxuta') || nivel(player, 'mao_enxuta') >= 3) return [];
      return [perguntaDeUso(player, 'mao_enxuta')];
    }
  }
};

// Cinzas: o valor mais alto que pode queimar (I: até 5, II: até 8, III: qualquer)
const LIMITE_CINZAS = [0, 5, 8, Infinity];
const CINZAS = {
  id: 'cinzas',
  momentos: {
    // Toda queima do monte, de quem for: quem tem Cinzas queima 1 carta baixa da própria mão
    aoQueimarMonte(state, quem, E) {
      state.players.forEach(p => {
        const n = nivel(p, 'cinzas');
        if (!n || p.escaped) return;
        const lim = LIMITE_CINZAS[n];
        const fora = queimarDaMao(state, p, 1, c => n === 3 || (!c.isJoker && c.val <= lim));
        if (fora.length) efeito(E, p, 'cinzas', { cards: fora, queima: 'mao' });
      });
    }
  }
};

/* ---- Lendário ---- */
// Atalho: com a mão vazia e ainda havendo baralho, as abertas da mesa podem ser jogadas antes de comprar
const maoVaziaComBaralho = (state, p) => !!nivel(p, 'atalho') && p.hand.length === 0 && state.deck.length > 0;
const ATALHO = {
  id: 'atalho',
  momentos: {
    mesaCedo: (state, p) => maoVaziaComBaralho(state, p) && p.open.length > 0,
    // Não completa a mão sozinho enquanto houver abertas: quem joga decide (jogar a mesa ou comprar)
    adiarCompra: (state, p) => maoVaziaComBaralho(state, p) && p.open.length > 0,
    // Ação ATALHO_COMPRAR: completa a mão agora; a vez continua
    acao(state, p, action, E) {
      if (action.type !== 'ATALHO_COMPRAR') return null;
      if (state.phase !== 'PLAY' || state.players[state.turnIdx] !== p || !maoVaziaComBaralho(state, p)) return { ok: false, events: E };
      const n = Math.min(tamanhoMao(p), state.deck.length);
      p.hand.push(...state.deck.splice(0, n));
      E.push({ type: 'turnLog', entry: { player: p.name, persona: p.persona || 'human', action: 'ATALHO_DRAW', count: n, deckCount: state.deck.length } });
      E.push({ type: 'flight', fx: { kind: 'DRAW', actorId: p.id, count: n } });
      state.bannerText = `${p.name} comprou ${n} ${n === 1 ? 'carta' : 'cartas'}.`;
      E.push({ type: 'turnAdvanced', fx: null }); // a vez continua: redesenha e chama o bot de novo
      return { ok: true, events: E };
    },
    // IA: sem jogada na mesa, compra (em vez de recolher)
    iaSemJogada: (state, bot) => (maoVaziaComBaralho(state, bot) ? { type: 'ATALHO_COMPRAR' } : null),
    // Tela: o botão Comprar na sua vez, com a mão vazia
    botoesNaVez: (state, p) => (state.phase === 'PLAY' && maoVaziaComBaralho(state, p) ? [{ id: 'atalho', txt: BOTOES.atalhoComprar, acao: { type: 'ATALHO_COMPRAR' }, naMao: true }] : [])
  }
};

export default [NOVE_ARDENTE, TRINCA_FATAL, PONTA_DE_FACA, MAO_ENXUTA, CINZAS, ATALHO];
