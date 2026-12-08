// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

/* Modo Escalada · PODERES DE ♣ PAUS (atrapalhar a mesa)
   Cada poder: { id, momentos } (os momentos estão em registro.js). Onde mexer: o que um
   poder de Paus faz. */
import { aplicarEstado, temEstado } from '../estados.js';
import { efeito, nivel, podeUsar, usar, tirarMenorCarta, variante } from '../jogador.js';
import { BOTOES } from '../textos.js';

// Sete Afiado: o seu 7 exige 4, 3 ou 3 ou menos, e no III o 2 não vale sobre ele (balanço B4, 2026-12-08: com 5/4/3 rendia pouco)
const limiteDoSete = (n) => (n === 1 ? 4 : 3);
const SETE_AFIADO = {
  id: 'sete_afiado',
  momentos: {
    // O seu 7 exige 4, 3 ou 3 ou menos (I, II, III)
    limite7(player) { const n = nivel(player, 'sete_afiado'); return n ? limiteDoSete(n) : null; },
    // III: o 2 não vale sobre o seu 7 (o mesmo efeito do Cetro de Gelo)
    seteSemFuga: (state, player) => nivel(player, 'sete_afiado') === 3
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
      aplicarEstado(state, prox, 'gelado', { por: player.id }, E);
      efeito(E, player, 'gelo_fino', { alvos: [prox.id] });
    }
  }
};

const RASTEIRA = {
  id: 'rasteira',
  momentos: {
    // Guarda quem é o próximo: se ele recolher logo em seguida, fica Gelado
    aposJogada(state, player, sample, burned, playAgain, E, prox) {
      if (!playAgain && prox && prox !== player && nivel(player, 'rasteira')) state.rasteira = { de: player.id, alvo: prox.id };
    },
    /* Quem recolheu logo depois da sua jogada fica ❄️ Gelado (I: 1 vez; II: 2 vezes; III: 2 vezes
       e 🎯 Marcado). Antes ficava Desfalcado, que quase não pesava. Redesenho B4, 2ª rodada (2026-12-08; docs/simulacao/plano-redesenho-t.md).
       A vez de quem recolhe acaba agora e já desconta 1: +1. */
    aoRecolher(state, player, count, E, marcas) {
      const r = marcas.rasteira;
      if (!r || r.alvo !== player.id) return;
      const de = state.players.find(p => p.id === r.de);
      const n = nivel(de, 'rasteira');
      if (!n) return;
      // EXPERIMENTO (3ª rodada, R4): em vez de Gelado, perde a próxima vez (III: e fica Marcado)
      if (variante('rasteira') === 'R4') {
        state.pularVez = player.id;
        if (n === 3) aplicarEstado(state, player, 'marcado', { por: de.id }, E);
        efeito(E, de, 'rasteira', { alvos: [player.id] });
        return;
      }
      aplicarEstado(state, player, 'gelado', { vezes: (n === 1 ? 1 : 2) + 1, por: de.id }, E);
      if (n === 3) aplicarEstado(state, player, 'marcado', { por: de.id }, E);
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

/* ---- Andar 2 (Modo II em diante) ---- */
const outros = (state, p) => state.players.filter(o => o !== p && !o.escaped);
const podeRoubar = (state, p) => state.phase === 'PLAY' && state.players[state.turnIdx] === p && state.openingVal == null && podeUsar(p, 'mao_do_ladrao');
const MAO_DO_LADRAO = {
  id: 'mao_do_ladrao',
  momentos: {
    /* Ação THIEF_SWAP { handId, alvoId, openId } na sua vez (não gasta a vez): uma carta da sua
       mão troca de lugar com uma aberta da mesa de outro jogador. III: ou às cegas, com uma
       carta da mão dele ({ cego: true, maoIdx }). I: 1x por partida; II e III: 2x.
       Não vale no 1º lance da partida (quem abre tem de abrir com a menor carta, que poderia sair). */
    acao(state, p, action, E) {
      if (action.type !== 'THIEF_SWAP') return null;
      const nao = { ok: false, events: E };
      if (!podeRoubar(state, p)) return nao;
      const alvo = outros(state, p).find(o => o.id === action.alvoId);
      const h = p.hand.findIndex(c => c.id === action.handId);
      if (!alvo || h === -1) return nao;
      let zona, k;
      if (action.cego) {
        if (nivel(p, 'mao_do_ladrao') < 3 || !Number.isInteger(action.maoIdx) || action.maoIdx < 0 || action.maoIdx >= alvo.hand.length) return nao;
        zona = alvo.hand; k = action.maoIdx;
      } else {
        zona = alvo.open; k = alvo.open.findIndex(c => c.id === action.openId);
        if (k === -1) return nao;
      }
      const minha = p.hand[h];
      p.hand[h] = zona[k];
      zona[k] = minha;
      minha.public = !action.cego;
      usar(p, 'mao_do_ladrao');
      E.push({ type: 'turnLog', entry: { player: p.name, persona: p.persona || 'human', action: 'THIEF_SWAP', alvo: alvo.name, cego: !!action.cego } });
      efeito(E, p, 'mao_do_ladrao', { alvos: [alvo.id], cego: !!action.cego });
      state.bannerText = action.cego
        ? `${p.name} usou a Mão do Ladrão: trocou uma carta com a mão de ${alvo.name}, às cegas.`
        : `${p.name} usou a Mão do Ladrão: pegou ${p.hand[h].label}${p.hand[h].isJoker ? '' : p.hand[h].suit} da mesa de ${alvo.name}.`;
      E.push({ type: 'turnAdvanced', fx: null }); // a vez continua: redesenha e chama o bot de novo
      return { ok: true, events: E };
    },
    // IA: troca a pior carta da mão pela melhor aberta de outro jogador, quando a diferença é grande (um 10, um 2)
    iaAntesDeJogar(state, bot, peso) {
      if (!podeRoubar(state, bot) || !bot.hand.length) return null;
      const r = state.rules;
      const pior = bot.hand.reduce((a, b) => (peso(b, r, bot, state) < peso(a, r, bot, state) ? b : a));
      let melhor = null;
      for (const o of outros(state, bot)) for (const c of o.open) {
        if (!melhor || peso(c, r, bot, state) > peso(melhor.c, r, bot, state)) melhor = { o, c };
      }
      if (!melhor || peso(melhor.c, r, bot, state) - peso(pior, r, bot, state) < 40) return null;
      return { type: 'THIEF_SWAP', handId: pior.id, alvoId: melhor.o.id, openId: melhor.c.id };
    },
    // Tela: o botão na sua vez, com os 2 passos (pegar qual carta, dar qual carta)
    botoesNaVez(state, p) {
      if (!podeRoubar(state, p) || !p.hand.length) return [];
      const cego = nivel(p, 'mao_do_ladrao') === 3;
      const pegar = [];
      outros(state, p).forEach(o => {
        o.open.forEach(c => pegar.push({ txt: BOTOES.ladraoDaMesa(c, o), campos: { alvoId: o.id, openId: c.id } }));
        // às cegas: a posição é sorteada aqui, na tela (a ação leva a posição; o motor não sorteia)
        if (cego && o.hand.length) pegar.push({ txt: BOTOES.ladraoCego(o), campos: { alvoId: o.id, cego: true, maoIdx: Math.floor(Math.random() * o.hand.length) } });
      });
      if (!pegar.length) return [];
      const dar = p.hand.slice().sort((a, b) => a.val - b.val).map(c => ({ txt: BOTOES.cartaDaMao(c), campos: { handId: c.id } }));
      return [{ id: 'mao_do_ladrao', txt: BOTOES.maoDoLadrao, acao: { type: 'THIEF_SWAP' },
        passos: [{ titulo: BOTOES.ladraoPegar, opcoes: pegar }, { titulo: BOTOES.ladraoDar, opcoes: dar }] }];
    }
  }
};

// Interrogatório: quantas cartas da mão de um adversário Gelado ou Desfalcado você vê (I: 1, II: 2, III: todas)
const MOSTRA = [0, 1, 2, Infinity];
const INTERROGATORIO = {
  id: 'interrogatorio',
  momentos: {
    cartasMostradas(state, quemVe, alvo) {
      const n = nivel(quemVe, 'interrogatorio');
      if (!n || alvo === quemVe || !(temEstado(alvo, 'gelado') || temEstado(alvo, 'desfalcado'))) return 0;
      return MOSTRA[n];
    }
  }
};

/* ---- Lendário ---- */
const INVERNO = {
  id: 'inverno',
  momentos: {
    // Todos os adversários começam a partida Gelados
    aoDistribuir(state, p) {
      if (!nivel(p, 'inverno')) return;
      outros(state, p).forEach(o => aplicarEstado(state, o, 'gelado', { por: p.id }));
    },
    // O 7 de qualquer um obedece ao Sete Afiado de quem tem o Inverno
    limite7Mesa(state, player, limite) {
      const dono = state.players.find(o => nivel(o, 'inverno') && nivel(o, 'sete_afiado'));
      return dono ? limiteDoSete(nivel(dono, 'sete_afiado')) : null;
    }
  }
};

export default [SETE_AFIADO, GELO_FINO, RASTEIRA, XEQUE, MAO_DO_LADRAO, INTERROGATORIO, INVERNO];
export { geloFinoAplica };
