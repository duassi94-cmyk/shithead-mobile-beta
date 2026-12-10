// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

/* Modo Escalada · OS TRUQUES NA PARTIDA (spec 9.3, B3; as poções de Slay the Spire)
   Uso único, na sua vez, antes de jogar. Usar não gasta a vez (a vez continua). Os truques que
   você leva para a partida ficam em player.truques (vêm da run, run/truques.js); os usados vão
   para player.truquesUsados, e a run os tira ao aplicar o resultado.
   Cada truque é um poder com a ação USE_TRICK { truque, ...campos } (momento acao) e o botão no
   botões acima da mão (momento botoesNaVez, com os passos de escolha da Lixa e da Isca). É sempre a pessoa
   que decide usar (regra "sempre há escolha"). Os bots não usam truques.
   Onde mexer: o que cada truque faz e quando o botão aparece. */
import { POR_ID } from '../catalogo.js';
import { aplicarEstado, aoQueimar, tamanhoMao } from '../estados.js';
import { efeito } from '../jogador.js';
import { BOTOES, nomeCarta } from '../textos.js';
import { proximoDe } from './intencoes.js';

const T_MIN_TRUQUE = 1, T_MAX_TRUQUE = 6;
const naVez = (state, p) => state.phase === 'PLAY' && state.players[state.turnIdx] === p && !p.escaped;
const tem = (p, id) => !!(p.truques && p.truques.includes(id));
/* Antes do lance de abertura, quem abre tem de jogar a carta de abertura (openingVal): a Lixa
   e a Isca, que tiram cartas da mão, esperam esse lance (senão a partida trava; como a Mão do
   Ladrão). Achado com o bot construtor no simulador (B4, 2026-12-07). */
const depoisDaAbertura = (state) => state.openingVal == null;

/* Um truque: pode(state, p) → o botão aparece; passos(state, p) → os passos de escolha (ou nada);
   fazer(state, p, action, E) → true se agiu (false recusa a ação). */
function criarTruque(id, { pode = () => true, passos = null, fazer, momentos = {} }) {
  return {
    id,
    momentos: {
      ...momentos,
      acao(state, p, action, E) {
        if (action.type !== 'USE_TRICK' || action.truque !== id) return null;
        if (!naVez(state, p) || !tem(p, id) || !pode(state, p) || !fazer(state, p, action, E)) return { ok: false, events: E };
        p.truques.splice(p.truques.indexOf(id), 1);
        (p.truquesUsados || (p.truquesUsados = [])).push(id);
        const nome = POR_ID.get(id).nome;
        E.push({ type: 'turnLog', entry: { player: p.name, persona: p.persona || 'human', action: 'USE_TRICK', truque: id } });
        efeito(E, p, id, { nivel: 1 });
        state.bannerText = `${p.name} usou o truque ${nome}.`;
        E.push({ type: 'turnAdvanced', fx: null }); // a vez continua: redesenha
        return { ok: true, events: E };
      },
      botoesNaVez(state, p) {
        if (!tem(p, id) || !naVez(state, p) || !pode(state, p)) return [];
        const ps = passos ? passos(state, p) : null;
        return [{ id, txt: BOTOES.truque(POR_ID.get(id).nome), icone: 'i-flask', aviso: 'truques', acao: { type: 'USE_TRICK', truque: id }, ...(ps ? { passos: ps } : {}) }];
      }
    }
  };
}

// Fósforo (raro): queima o monte agora
const FOSFORO = criarTruque('fosforo', {
  pode: (state) => state.discard.length > 0,
  fazer(state, p, action, E) {
    const cartas = state.discard.slice();
    state.burnedCount = (state.burnedCount || 0) + cartas.length;
    state.discard = [];
    state.discardPlayGroups = [];
    state.constraint7 = false;
    state.freePlayAfterJoker = false;
    state.freePlayAfter2 = false;
    state.rasteira = null;
    E.push({ type: 'efeito', playerId: p.id, id: 'fosforo', nivel: 1, cards: cartas, queima: 'monte' });
    aoQueimar(state, p, E);
    return true;
  }
});

// Lixa: queima 1 carta da sua mão (nunca a última: escapar fica para uma jogada; só depois da abertura)
const LIXA = criarTruque('lixa', {
  pode: (state, p) => p.hand.length >= 2 && depoisDaAbertura(state),
  passos: (state, p) => [{ titulo: BOTOES.lixaQual, opcoes: p.hand.map(c => ({ txt: nomeCarta(c), campos: { cartaId: c.id } })) }],
  fazer(state, p, action, E) {
    const i = p.hand.findIndex(c => c.id === action.cartaId);
    if (i === -1) return false;
    const carta = p.hand.splice(i, 1)[0];
    state.burnedCount = (state.burnedCount || 0) + 1;
    E.push({ type: 'efeito', playerId: p.id, id: 'lixa', nivel: 1, card: carta, queima: 'mao' });
    return true;
  }
});

// Espelhinho: você vê a mão do próximo jogador até o fim desta vez
const ESPELHINHO = criarTruque('espelhinho', {
  pode: (state, p) => !!proximoDe(state, p),
  fazer(state, p) {
    state.espelhinho = { de: p.id, alvo: proximoDe(state, p).id };
    return true;
  },
  momentos: {
    cartasMostradas: (state, quemVe, alvo) => (state.espelhinho && state.espelhinho.de === quemVe.id && state.espelhinho.alvo === alvo.id ? Infinity : 0),
    aoFimDaVez(state, p) { if (state.espelhinho && state.espelhinho.de === p.id) delete state.espelhinho; }
  }
});

// Pinga e Jejum: o T muda até o fim da partida (a Pinga já completa a mão, se há baralho)
function mudaT(delta) {
  return (state, p, action, E) => {
    p.T = Math.max(T_MIN_TRUQUE, Math.min(T_MAX_TRUQUE, (p.T == null ? 3 : p.T) + delta));
    const falta = Math.min(tamanhoMao(p) - p.hand.length, state.deck.length);
    if (delta > 0 && falta > 0) {
      p.hand.push(...state.deck.splice(0, falta));
      E.push({ type: 'flight', fx: { kind: 'DRAW', actorId: p.id, count: falta } });
    }
    return true;
  };
}
const PINGA = criarTruque('pinga', { fazer: mudaT(1) });
const JEJUM = criarTruque('jejum', { fazer: mudaT(-1) });

// Bola de Neve: o próximo jogador fica Gelado
const BOLA_DE_NEVE = criarTruque('bola_de_neve', {
  pode: (state, p) => !!proximoDe(state, p),
  fazer: (state, p, action, E) => { aplicarEstado(state, proximoDe(state, p), 'gelado', { por: p.id }, E); return true; }
});

// Meia-volta: inverte o sentido do jogo
const MEIA_VOLTA = criarTruque('meia_volta', {
  fazer(state) { state.direction *= -1; return true; }
});

// Isca: troca uma das suas abertas por uma carta da sua mão (só depois da abertura)
const ISCA = criarTruque('isca', {
  pode: (state, p) => p.open.length > 0 && p.hand.length > 0 && depoisDaAbertura(state),
  passos: (state, p) => [
    { titulo: BOTOES.iscaAberta, opcoes: p.open.map(c => ({ txt: BOTOES.aberta(c), campos: { abertaId: c.id } })) },
    { titulo: BOTOES.iscaMao, opcoes: p.hand.map(c => ({ txt: nomeCarta(c), campos: { maoId: c.id } })) }
  ],
  fazer(state, p, action) {
    const a = p.open.findIndex(c => c.id === action.abertaId);
    const m = p.hand.findIndex(c => c.id === action.maoId);
    if (a === -1 || m === -1) return false;
    [p.open[a], p.hand[m]] = [p.hand[m], p.open[a]];
    p.open[a].public = true;
    return true;
  }
});

export default [FOSFORO, LIXA, ESPELHINHO, PINGA, JEJUM, BOLA_DE_NEVE, MEIA_VOLTA, ISCA];
