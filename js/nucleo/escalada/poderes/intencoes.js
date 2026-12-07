// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

/* Modo Escalada · A INTENÇÃO: UMA HABILIDADE COM CONTAGEM REGRESSIVA À VISTA (spec 8.3 e 8.4)
   Elites (B2) e bosses (B3) avisam o que vem: "⏳3 Juros". A contagem fica em
   state.intencoes[id do dono] = { id, faltam, cada }. Ela desconta no fim de cada vez do dono,
   inclusive na vez que ele perde (momento aoFimDaVez). No zero, a habilidade acontece e a
   contagem recomeça; com "vezes" no catálogo (ex.: a Cova, 1), depois de tantas vezes a
   intenção some da partida. A tela mostra a contagem no assento (escalada-ui/mesa.js) e na aba Poderes.
   O texto (nome, a cada quantas vezes, o que faz) fica no catálogo, em "contagem".
   Onde mexer: como a contagem anda. O que cada habilidade faz mora no arquivo do dono
   (elites.js, regras-bosses.js). */
import { POR_ID } from '../catalogo.js';
import { vizinho } from '../jogador.js';

/* Os momentos da intenção de um poder (id), para juntar aos momentos dele.
   dono(state, p) → true quando p é quem tem a intenção nesta partida;
   disparar(state, dono, E): a habilidade (no zero da contagem);
   aoDistribuir(state, p): o que o poder já fazia na distribuição (é chamado também). */
function momentosDeIntencao(id, { dono, disparar, aoDistribuir = null }) {
  const { cada, vezes = 0 } = POR_ID.get(id).contagem; // vezes 0: sem limite
  return {
    aoDistribuir(state, p) {
      if (aoDistribuir) aoDistribuir(state, p);
      if (dono(state, p)) (state.intencoes || (state.intencoes = {}))[p.id] = { id, faltam: cada, cada, ...(vezes ? { restam: vezes } : {}) };
    },
    aoFimDaVez(state, p, E) {
      const it = state.intencoes && state.intencoes[p.id];
      if (!it || it.id !== id || p.escaped) return;
      it.faltam -= 1;
      if (it.faltam > 0) return;
      it.faltam = it.cada;
      if (it.restam && --it.restam === 0) delete state.intencoes[p.id]; // a última vez: a intenção some
      disparar(state, p, E);
    }
  };
}

// O próximo jogador ainda na partida (ou null se só sobrou quem pergunta)
function proximoDe(state, p) {
  const prox = state.players[vizinho(state, state.players.indexOf(p), 1)];
  return prox && prox !== p ? prox : null;
}
/* Quem a intenção atinge: "você" (alvoId); se você já escapou, o próximo jogador do dono */
function alvoOuProximo(state, dono, alvoId) {
  const alvo = alvoId && state.players.find(p => p.id === alvoId);
  if (alvo && !alvo.escaped && alvo !== dono) return alvo;
  return proximoDe(state, dono);
}

export { momentosDeIntencao, proximoDe, alvoOuProximo };
