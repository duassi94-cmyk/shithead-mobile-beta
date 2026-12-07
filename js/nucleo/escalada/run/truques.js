// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

/* Modo Escalada · OS TRUQUES DA RUN (spec 9.3, B3)
   Até ESPACOS truques guardados (run.truques). Depois de cada partida vencida, há
   CHANCE_TRUQUE de cair um (o Fósforo, raro, com peso menor); a vitória sobre a Elite garante um.
   Com os espaços cheios, nada cai. Os usados numa partida (player.truquesUsados) saem da run
   no resultado. O que cada truque faz na partida: poderes/truques.js.
   Onde mexer: ESPACOS, CHANCE_TRUQUE, PESO_RARO (o Cinto de Truques e a Bodega entram na C1). */
import { Mods } from '../../modificadores.js';
import { MODOS } from './modos.js';
import { rngDe } from './base.js';

const ESPACOS = 3;
const CHANCE_TRUQUE = 0.35; // ⚖️
const PESO_RARO = 0.4;      // ⚖️

/* Ganhar um truque depois da partida N (muda r). garantido: a vitória sobre a Elite.
   Devolve o id do truque que caiu, ou null. Só nos modos com truques. */
function ganharTruque(r, N, { garantido = false } = {}) {
  if (!MODOS[r.modo].truques) return null;
  const guardados = r.truques || [];
  if (guardados.length >= ESPACOS) return null;
  const rng = rngDe(r, `truque:${N}`);
  if (!garantido && rng.next() >= CHANCE_TRUQUE) return null;
  const lista = Mods.REGISTRO.filter(x => x.familia === 'truque');
  let alvo = rng.next() * lista.reduce((t, x) => t + (x.raro ? PESO_RARO : 1), 0);
  let escolhido = lista[lista.length - 1];
  for (const x of lista) { alvo -= x.raro ? PESO_RARO : 1; if (alvo < 0) { escolhido = x; break; } }
  r.truques = [...guardados, escolhido.id];
  return escolhido.id;
}

// Tira da run os truques usados na partida (cada um uma vez; muda r)
function gastarTruques(r, usados = []) {
  if (!usados.length || !r.truques) return;
  const resto = r.truques.slice();
  usados.forEach(id => { const i = resto.indexOf(id); if (i !== -1) resto.splice(i, 1); });
  r.truques = resto;
}

export { ESPACOS, CHANCE_TRUQUE, ganharTruque, gastarTruques };
