// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

/* Modo Escalada · REGRAS FIXAS DOS BOSSES NA PARTIDA (spec 8.3)
   Cada boss: { id, momentos } (os momentos estão em registro.js); vale contra "você"
   (state.boss.alvo). Quem é o boss da partida, os traços e os níveis efetivos ficam em
   ../bosses.js. Onde mexer: o que a regra de um boss faz na partida. */
import { bossAtivo, ehAlvo, dezSemPoder } from '../bosses.js';
import { aplicarEstado } from '../estados.js';
import { valorBaixo } from '../jogador.js';
import { momentosDeIntencao, alvoOuProximo } from './intencoes.js';
import { maisSobrecarga } from './elites.js';

/* A intenção do boss (Modo II em diante: state.intencaoBoss, que vem do perfil do modo). O dono
   é o boss da partida; o alvo é "você" (state.boss.alvo; se você escapou, o próximo dele). */
const efeitoBoss = (E, boss, id, alvo) => { if (E) E.push({ type: 'efeito', playerId: boss.id, id, nivel: 1, intencao: true, alvos: alvo ? [alvo.id] : [] }); };
function intencaoDoBoss(id, disparar, aoDistribuir = null) {
  return momentosDeIntencao(id, {
    dono: (state, p) => !!state.intencaoBoss && bossAtivo(state, id) && state.boss.bossId === p.id,
    disparar: (state, boss, E) => disparar(state, boss, alvoOuProximo(state, boss, state.boss.alvo), E),
    aoDistribuir
  });
}

const COVEIRO = {
  id: 'coveiro',
  momentos: {
    // O seu 10 não queima: vale como um 10 comum
    dezSemPoder: (state, player) => dezSemPoder(state, player),
    // ⏳4 Cova (uma vez por partida, B4): a carta do topo do monte vai para as suas fechadas (você a viu: fica conhecida)
    ...intencaoDoBoss('coveiro', (state, boss, alvo, E) => {
      if (!alvo || !state.discard.length) return;
      const carta = state.discard.pop();
      const grupo = state.discardPlayGroups[state.discardPlayGroups.length - 1];
      if (grupo) { grupo.cards = grupo.cards.filter(c => c.id !== carta.id); if (!grupo.cards.length) state.discardPlayGroups.pop(); }
      carta.espiada = true;
      alvo.closed.push(carta);
      /* A regra da carta sai com ela (o 7 que pedia 7 ou menos, a jogada livre do Coringa ou do 2):
         antes ficava, e com o monte vazio e a marca do 7, quem só tinha cartas altas não podia jogar
         nem recolher (bot travado; achado no fuzz, 2026-12-08). */
      state.constraint7 = false;
      state.freePlayAfterJoker = false;
      state.freePlayAfter2 = false;
      efeitoBoss(E, boss, 'coveiro', alvo);
    })
  }
};

const RAINHA = {
  id: 'rainha',
  momentos: {
    // Rainha do Gelo: todo 7 exige 5 ou menos
    limite7Mesa: (state, player, limite) => (bossAtivo(state, 'rainha') ? Math.min(limite, 5) : null),
    // ⏳3 Nevasca: você fica Gelado
    ...intencaoDoBoss('rainha', (state, boss, alvo, E) => {
      if (alvo && aplicarEstado(state, alvo, 'gelado', { por: boss.id }, E)) efeitoBoss(E, boss, 'rainha', alvo);
    })
  }
};

const BARAO = {
  id: 'barao',
  momentos: {
    // Barão do Monte: quem está na run e recolhe compra 2 do baralho
    aoRecolher(state, player, count, E) {
      if (!bossAtivo(state, 'barao') || !ehAlvo(state, player) || state.deck.length === 0) return;
      const n = Math.min(2, state.deck.length);
      player.hand.push(...state.deck.splice(0, n));
      E && E.push({ type: 'flight', fx: { kind: 'DRAW', actorId: player.id, count: n } });
      E && E.push({ type: 'efeito', playerId: state.boss.bossId, id: 'barao', alvos: [player.id] });
    },
    // ⏳4 Cobrança: você fica Sobrecarregado +1 (somando até 3)
    ...intencaoDoBoss('barao', (state, boss, alvo, E) => {
      if (alvo && maisSobrecarga(state, alvo, boss.id, E)) efeitoBoss(E, boss, 'barao', alvo);
    })
  }
};

/* ⏳3 Miragem: a aberta mais baixa dele troca de lugar com a sua melhor carta: a sua aberta mais
   alta ou, sem abertas (a regra dele as vira), a mais alta da sua mão. O 2, o 10 e o Coringa
   contam como os mais altos. Sem aberta dele, ou sem carta sua, nada acontece. */
const maisBaixa = (cs) => cs.reduce((m, c) => (!m || valorBaixo(c) < valorBaixo(m) ? c : m), null);
const maisAlta = (cs) => cs.reduce((m, c) => (!m || valorBaixo(c) > valorBaixo(m) ? c : m), null);
const ESPELHO = {
  id: 'espelho',
  momentos: {
    ...intencaoDoBoss('espelho', (state, boss, alvo, E) => {
      const dele = maisBaixa(boss.open);
      const deOnde = alvo && alvo.open.length ? alvo.open : alvo ? alvo.hand : [];
      const sua = maisAlta(deOnde);
      if (!dele || !sua) return;
      boss.open[boss.open.indexOf(dele)] = sua;
      deOnde[deOnde.indexOf(sua)] = dele;
      sua.public = true;
      efeitoBoss(E, boss, 'espelho', alvo);
    }, (state, p) => {
      // O Espelho: as abertas de quem está na run começam viradas (6 fechadas, nenhuma aberta)
      if (!bossAtivo(state, 'espelho') || !ehAlvo(state, p)) return;
      p.closed.push(...p.open);
      p.open = [];
    })
  }
};

export default [COVEIRO, RAINHA, BARAO, ESPELHO];
