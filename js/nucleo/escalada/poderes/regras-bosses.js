// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

/* Modo Escalada · REGRAS FIXAS DOS BOSSES NA PARTIDA (spec 8.3)
   Cada boss: { id, momentos } (os momentos estão em registro.js); vale contra "você"
   (state.boss.alvo). Quem é o boss da partida, os traços e os níveis efetivos ficam em
   ../bosses.js. Onde mexer: o que a regra de um boss faz na partida. */
import { bossAtivo, ehAlvo, dezSemPoder } from '../bosses.js';

const COVEIRO = {
  id: 'coveiro',
  momentos: {
    // O seu 10 não queima: vale como um 10 comum
    dezSemPoder: (state, player) => dezSemPoder(state, player)
  }
};

const RAINHA = {
  id: 'rainha',
  momentos: {
    // Rainha do Gelo: todo 7 exige 5 ou menos
    limite7Mesa: (state, player, limite) => (bossAtivo(state, 'rainha') ? Math.min(limite, 5) : null)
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
    }
  }
};

const ESPELHO = {
  id: 'espelho',
  momentos: {
    // O Espelho: as abertas de quem está na run começam viradas (6 fechadas, nenhuma aberta)
    aoDistribuir(state, p) {
      if (!bossAtivo(state, 'espelho') || !ehAlvo(state, p)) return;
      p.closed.push(...p.open);
      p.open = [];
    }
  }
};

export default [COVEIRO, RAINHA, BARAO, ESPELHO];
