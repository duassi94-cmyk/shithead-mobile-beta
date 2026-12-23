// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

/* Modo Escalada · PODERES DE ♠ ESPADAS (queimar e correr)
   Cada poder: { id, momentos } (os momentos estão em registro.js). Dados e textos no
   catálogo (../catalogo.js, ../textos.js). Onde mexer: o que um poder de Espadas faz. */
import { aplicarEstado, tamanhoMao } from '../estados.js';
import { efeito, nivel, podeUsar, usar, vizinho, queimarDaMao, perguntaDeUso, valorBaixo } from '../jogador.js';
import { BOTOES } from '../textos.js';

const NOVE_ARDENTE = {
  id: 'nove_ardente',
  momentos: {
    // O 9 queima o monte e você joga de novo (I: 1x, II: 2x por partida, III: sempre, e o 8 também).
    // Com limite, a pessoa pode guardar o uso (action.guardar; regra "sempre há escolha")
    queimaAoJogar(state, player, sample, count, E, ctx) {
      const oitoArde = nivel(player, 'nove_ardente') === 3; // III: o 8 também arde (2ª rodada de ideias, 2026-12-09)
      if (!state.escalada || sample.isJoker || (sample.val !== 9 && !(oitoArde && sample.val === 8)) || !podeUsar(player, 'nove_ardente')) return null;
      if (ctx && ctx.guardar && ctx.guardar.includes('nove_ardente')) return null;
      if (nivel(player, 'nove_ardente') < 3) usar(player, 'nove_ardente');
      efeito(E, player, 'nove_ardente');
      return { queima: true, deNovo: true };
    },
    // IA: um 9 que queima vale quase um 10
    queimaComoDez: (p, card) => (card.val === 9 || (card.val === 8 && nivel(p, 'nove_ardente') === 3)) && podeUsar(p, 'nove_ardente'),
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
    // 4 iguais de uma vez (3 iguais no II e III) queimam
    queimaAoJogar(state, player, sample, count, E) {
      const tf = nivel(player, 'trinca_fatal');
      if (!state.escalada || sample.isJoker || !tf || count < (tf === 1 ? 4 : 3)) return null;
      efeito(E, player, 'trinca_fatal');
      return { queima: true, deNovo: true };
    },
    // III: a marca vem depois da contagem de queimas do Marcado (como na Ponta de Faca): a queima
    // que marca não gasta a marca nova (antes ela ficava com 1 queima em vez de 2; 2026-12-23)
    aposJogada(state, player, sample, burned, playAgain, E, prox, ctx) {
      if (!burned || nivel(player, 'trinca_fatal') !== 3 || sample.isJoker || !ctx || ctx.count < 3) return;
      if (prox && prox !== player && !prox.escaped) aplicarEstado(state, prox, 'marcado', { por: player.id }, E);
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
const MAO_ENXUTA = {
  id: 'mao_enxuta',
  momentos: {
    /* Com a mão cheia (6 cartas ou mais antes da jogada), jogar 2 iguais ou mais passa o monte
       inteiro, com as cartas que você acabou de jogar, para a mão do próximo jogador
       (I: 1x, II: 2x, III: 3x por partida). Queimar o monte não passa nada.
       Antes: T −1 e queimar o monte ao esvaziar a mão (−3 a −5 pontos); no redesenho, o gatilho
       "mão vazia" chegava quando você já ia escapar e não rendia. Redesenho B4, 4ª rodada
       (2026-12-08): I +2,9, III +7,0 (docs/simulacao/plano-redesenho-t.md). */
    aposJogada(state, player, sample, burned, playAgain, E, prox, ctx) {
      if (!state.escalada || !nivel(player, 'mao_enxuta') || !ctx || ctx.maoAntes < 6 || ctx.count < 2 || burned) return;
      if (player.escaped || !state.discard.length || !prox || prox === player || prox.escaped) return;
      if (!podeUsar(player, 'mao_enxuta') || (ctx.guardar && ctx.guardar.includes('mao_enxuta'))) return;
      usar(player, 'mao_enxuta');
      state.discard.forEach(c => { c.public = true; });
      prox.hand.push(...state.discard);
      state.discard = [];
      state.discardPlayGroups = [];
      state.constraint7 = false;
      state.freePlayAfterJoker = false;
      state.lastPickupBy = prox.id;
      efeito(E, player, 'mao_enxuta', { alvos: [prox.id] });
    },
    // Tela: a jogada de 2 iguais ou mais com a mão cheia pergunta se usa ou guarda
    perguntasNaJogada(state, player, cartas, daMao) {
      if (!state.escalada || !daMao || cartas.length < 2 || player.hand.length < 6 || !podeUsar(player, 'mao_enxuta')) return [];
      if (cartas[0].val === 10 && state.rules.p10) return []; // o 10 queima: nada passa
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
        // III: sem baralho, queima também a aberta mais baixa da sua mesa (2ª rodada de ideias, 2026-12-09)
        // (nunca a última carta, como na mão: a queima da mesa travada e a do Fósforo não conferem quem
        // escapou, e a pessoa ficava com a vez e sem carta nenhuma; 2026-12-23)
        if (n === 3 && !state.deck.length && p.open.length && p.hand.length + p.open.length + p.closed.length > 1) {
          let k = 0; p.open.forEach((c, i) => { if (valorBaixo(c) < valorBaixo(p.open[k])) k = i; });
          const aberta = p.open.splice(k, 1)[0]; state.burnedCount = (state.burnedCount || 0) + 1;
          efeito(E, p, 'cinzas', { cards: [aberta], queima: 'mesa' });
        }
      });
    }
  }
};

/* ---- Lendário ---- */
/* Atalho: com 1 carta ou menos na mão e ainda havendo baralho, a mão não se completa sozinha (o botão
   Comprar completa quando quiser) e, com a mão vazia, as abertas da mesa podem ser jogadas antes de comprar.
   Com baralho, a carta da mão que sai volta pela compra e a aberta não: jogar a mesa é avanço de verdade.
   Antes: só com a mão vazia (somava +1 a +1,6 ao par de pré-requisitos; disparava 0,2–0,3 vez por partida).
   Redesenho B4 (2026-12-08), variante L1: +4 a +6 no I e +3,5 no III, ~1,4 vez por partida (diário). */
/* Só com o que comprar (a mão abaixo do tamanho da mão): com T 1 e 1 carta, a mão já está cheia e
   "Comprar" não compraria nada, com a vez continuando; o bot sem jogada repetia para sempre (ciclo
   sem fim achado no fuzz, 2026-12-08). */
const maoCurtaComBaralho = (state, p) => !!nivel(p, 'atalho') && p.hand.length <= 1 && p.hand.length < tamanhoMao(p) && state.deck.length > 0;
const ATALHO = {
  id: 'atalho',
  momentos: {
    mesaCedo: (state, p) => maoCurtaComBaralho(state, p) && p.hand.length === 0 && p.open.length > 0,
    // Não completa a mão sozinho enquanto houver abertas: quem joga decide (jogar a mesa ou comprar)
    adiarCompra: (state, p) => maoCurtaComBaralho(state, p) && p.open.length > 0,
    // Ação ATALHO_COMPRAR: completa a mão agora; a vez continua
    acao(state, p, action, E) {
      if (action.type !== 'ATALHO_COMPRAR') return null;
      if (state.phase !== 'PLAY' || state.players[state.turnIdx] !== p || !maoCurtaComBaralho(state, p)) return { ok: false, events: E };
      const n = Math.min(tamanhoMao(p) - p.hand.length, state.deck.length);
      p.hand.push(...state.deck.splice(0, n));
      E.push({ type: 'turnLog', entry: { player: p.name, persona: p.persona || 'human', action: 'ATALHO_DRAW', count: n, deckCount: state.deck.length } });
      E.push({ type: 'flight', fx: { kind: 'DRAW', actorId: p.id, count: n } });
      state.bannerText = `${p.name} comprou ${n} ${n === 1 ? 'carta' : 'cartas'}.`;
      E.push({ type: 'turnAdvanced', fx: null }); // a vez continua: redesenha e chama o bot de novo
      return { ok: true, events: E };
    },
    // Tela: "Pegar o monte" oferece comprar no lugar (com 1 carta na mão, o botão não cabe no lugar da mão)
    opcoesRecolher: (state, p) => (maoCurtaComBaralho(state, p) && state.players[state.turnIdx] === p ? [{ txt: BOTOES.atalhoNoLugar, acao: { atalhoComprar: true, noLugar: true } }] : []),
    recolherNoLugar: (state, E, p, action) => (action.atalhoComprar ? ATALHO.momentos.acao(state, p, { type: 'ATALHO_COMPRAR' }, E) : null),
    // IA: sem jogada na mesa, compra (em vez de recolher)
    iaSemJogada: (state, bot) => (maoCurtaComBaralho(state, bot) ? { type: 'ATALHO_COMPRAR' } : null),
    // Tela: o botão Comprar na sua vez, com 1 carta ou menos na mão
    botoesNaVez: (state, p) => (state.phase === 'PLAY' && maoCurtaComBaralho(state, p) ? [{ id: 'atalho', txt: BOTOES.atalhoComprar, acao: { type: 'ATALHO_COMPRAR' }, naMao: true }] : [])
  }
};

export default [NOVE_ARDENTE, TRINCA_FATAL, PONTA_DE_FACA, MAO_ENXUTA, CINZAS, ATALHO];
