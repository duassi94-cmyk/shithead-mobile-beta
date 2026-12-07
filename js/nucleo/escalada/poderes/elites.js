// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

/* Modo Escalada · AS ELITES NA PARTIDA (spec 8.4, B2)
   A elite é um bot com 2 traços e uma habilidade com intenção: a contagem regressiva sobre o
   assento ("⏳3"), que anda pelo ajudante de intencoes.js. A elite tem o próprio id nos mods
   (mods.agiota = 1), e "você" é state.elite.alvo.
   O texto (nome, habilidade, contagem) está no catálogo; quem monta a elite é run/inimigos.js.
   Onde mexer: o que cada habilidade faz. */
import { aplicarEstado, temEstado } from '../estados.js';
import { efeito, nivel } from '../jogador.js';
import { momentosDeIntencao, proximoDe, alvoOuProximo } from './intencoes.js';

const ESCUDOS_MAX = 3;
const alvoDe = (state, elite) => alvoOuProximo(state, elite, state.elite && state.elite.alvo);

/* Uma elite: o id dela, o efeito da intenção (disparar) e o que ela faz de fixo (momentos a mais,
   com aoDistribuir opcional). disparar(state, elite, E). */
function criarElite(id, disparar, momentos = {}) {
  const { aoDistribuir, ...resto } = momentos;
  return { id, momentos: { ...resto, ...momentosDeIntencao(id, { dono: (state, p) => !!nivel(p, id), disparar, aoDistribuir: aoDistribuir ? (state, p) => { if (nivel(p, id)) aoDistribuir(state, p); } : null }) } };
}

// Sobrecarregado +1, somando até +3 (Juros do Agiota, Cobrança do Barão)
function maisSobrecarga(state, alvo, porId, E) {
  const antes = temEstado(alvo, 'sobrecarregado') ? (alvo.estados.sobrecarregado.mais || 1) : 0;
  return aplicarEstado(state, alvo, 'sobrecarregado', { mais: Math.min(3, antes + 1), por: porId }, E);
}

// O Agiota · ⏳3 Juros: você fica Sobrecarregado +1 (somando até 3)
const AGIOTA = criarElite('agiota', (state, elite, E) => {
  const alvo = alvoDe(state, elite);
  if (alvo && maisSobrecarga(state, alvo, elite.id, E)) efeito(E, elite, 'agiota', { alvos: [alvo.id], intencao: true });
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
export { maisSobrecarga };
