// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

/* Modo Escalada · AS ELITES NA PARTIDA (spec 8.4, B2)
   A elite é um bot com 2 traços e uma habilidade com intenção: uma contagem regressiva
   visível sobre o assento ("⏳3"), que desconta no fim de cada vez dela e dispara no zero
   (depois recomeça). A contagem fica em state.intencoes[id da elite] = { id, faltam, cada }.
   A elite tem o próprio id nos mods (mods.agiota = 1), e "você" é state.elite.alvo.
   O texto (nome, habilidade, intenção) está no catálogo; quem monta a elite é run/inimigos.js.
   Onde mexer: o que cada habilidade faz. */
import { POR_ID } from '../catalogo.js';
import { aplicarEstado, temEstado } from '../estados.js';
import { efeito, nivel, vizinho } from '../jogador.js';

const ESCUDOS_MAX = 3;

// Quem a intenção atinge: "você" (o alvo da elite); se você já escapou, o próximo jogador dela
function alvoDe(state, elite) {
  const alvo = state.elite && state.players.find(p => p.id === state.elite.alvo);
  if (alvo && !alvo.escaped && alvo !== elite) return alvo;
  const prox = state.players[vizinho(state, state.players.indexOf(elite), 1)];
  return prox && prox !== elite ? prox : null;
}
const proximoDe = (state, elite) => {
  const prox = state.players[vizinho(state, state.players.indexOf(elite), 1)];
  return prox && prox !== elite ? prox : null;
};

/* Uma elite: o id dela, o efeito da intenção (disparar) e o que ela faz de fixo (momentos a mais).
   disparar(state, elite, E) → true se a intenção agiu (para o aviso na tela). */
function criarElite(id, disparar, momentos = {}) {
  const cada = POR_ID.get(id).intencao.cada;
  return {
    id,
    momentos: {
      ...momentos,
      // Começa a contagem (e o que a elite tem desde o início)
      aoDistribuir(state, p) {
        if (!nivel(p, id)) return;
        (state.intencoes || (state.intencoes = {}))[p.id] = { id, faltam: cada, cada };
        if (momentos.aoDistribuir) momentos.aoDistribuir(state, p);
      },
      // Fim de uma vez dela: desconta; no zero, a intenção acontece e a contagem recomeça
      aoFimDaVez(state, p, E) {
        const it = state.intencoes && state.intencoes[p.id];
        if (!it || it.id !== id || p.escaped) return;
        it.faltam -= 1;
        if (it.faltam > 0) return;
        it.faltam = it.cada;
        disparar(state, p, E);
      }
    }
  };
}

// O Agiota · ⏳3 Juros: você fica Sobrecarregado +1 (somando até 3)
const AGIOTA = criarElite('agiota', (state, elite, E) => {
  const alvo = alvoDe(state, elite);
  if (!alvo) return;
  const antes = temEstado(alvo, 'sobrecarregado') ? (alvo.estados.sobrecarregado.mais || 1) : 0;
  if (aplicarEstado(state, alvo, 'sobrecarregado', { mais: Math.min(3, antes + 1), por: elite.id }, E)) efeito(E, elite, 'agiota', { alvos: [alvo.id], intencao: true });
});

// A Sentinela: começa com 2 escudos; ⏳4 Reforço: ganha mais 1 (até 3)
const SENTINELA = criarElite('sentinela', (state, elite, E) => {
  if ((elite.escudos || 0) >= ESCUDOS_MAX) return;
  elite.escudos = (elite.escudos || 0) + 1;
  efeito(E, elite, 'sentinela', { intencao: true });
}, {
  aoDistribuir(state, p) { p.escudos = Math.min(ESCUDOS_MAX, (p.escudos || 0) + 2); }
});

// O Piromante: os 8 e 9 dele queimam o monte (e ele joga de novo, como no 10); ⏳3 Labareda: o próximo fica Marcado
const queimaDoPiromante = (p, card) => !card.isJoker && (card.val === 8 || card.val === 9) && !!nivel(p, 'piromante');
const PIROMANTE = criarElite('piromante', (state, elite, E) => {
  const prox = proximoDe(state, elite);
  if (prox && aplicarEstado(state, prox, 'marcado', { por: elite.id }, E)) efeito(E, elite, 'piromante', { alvos: [prox.id], intencao: true });
}, {
  queimaAoJogar(state, player, sample, count, E) {
    if (!state.escalada || !queimaDoPiromante(player, sample)) return null;
    efeito(E, player, 'piromante');
    return { queima: true, deNovo: true };
  },
  queimaComoDez: queimaDoPiromante
});

// O Ilusionista · ⏳5 Truque de Mão: troca a mão dele com a sua (como o Coringa). Só com as duas
// mãos com cartas: trocar por uma mão vazia deixaria alguém sem carta nenhuma e sem ter escapado
const ILUSIONISTA = criarElite('ilusionista', (state, elite, E) => {
  const alvo = alvoDe(state, elite);
  if (!alvo || !alvo.hand.length || !elite.hand.length) return;
  [alvo.hand, elite.hand] = [elite.hand, alvo.hand];
  efeito(E, elite, 'ilusionista', { alvos: [alvo.id], intencao: true });
});

export default [AGIOTA, SENTINELA, PIROMANTE, ILUSIONISTA];
