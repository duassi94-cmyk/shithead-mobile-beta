// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

/* Modo Escalada · AS PORTAS: A ESCOLHA DA PRÓXIMA MESA (spec 4.0, Modo II; as portas de Hades)
   Depois de cada partida comum vencida, aparecem 2 mesas para a próxima partida (3 quando a
   próxima é a última antes do boss). Cada mesa mostra a recompensa que dá se você vencer:
     naipe   1 melhoria daquele naipe, entre 3 (a oferta de um naipe só, run/ofertas.js)
     calice  +1 nível numa melhoria sua, entre 3 (só se alguma estiver abaixo do III)
     folego  recupera 1 vida (só se faltarem vidas)
     elite   a partida tem uma elite; vencer dá 1 melhoria com +1 raridade (a partir da partida 6,
             nunca duas seguidas; o truque garantido entra com os truques, na B3)
   As mesas oferecidas de uma vez nunca são iguais. Uma partida sem porta (a 1ª, depois de perder
   ou depois do boss) dá a oferta aberta, como na Trilha.
   Na run: run.portas = { partida, opcoes } (a escolher) e run.porta = a escolhida para a partida
   atual (run/inimigos.js põe a elite; run.js dá a recompensa).
   Onde mexer: PESO_PORTA, ELITE_DESDE, quantas portas (quantasPortas). */
import { Mods } from '../../modificadores.js';
import { MODOS } from './modos.js';
import { rngDe, ehBoss, clonar } from './base.js';
import { elegiveis, abaixoDoIII } from './ofertas.js';
import { ELITES } from './inimigos.js';

const NAIPES = ['♠', '♥', '♦', '♣'];
// Peso no sorteio: naipe alto, Cálice médio, Fôlego e Elite baixos (spec 4.0) ⚖️
const PESO_PORTA = { naipe: 3, calice: 2, folego: 1, elite: 1 };
const FAVORITO = 1.5; // o naipe favorito do Apostador (spec 4.0 e 7) ⚖️
const pesoDa = (run, p) => PESO_PORTA[p.tipo] * (p.tipo === 'naipe' && run.apostador && Mods.porId(run.apostador).naipe === p.naipe ? FAVORITO : 1);
const ELITE_DESDE = 6;
// 3 mesas quando a próxima partida é a última antes do boss; senão 2
const quantasPortas = (partida) => (ehBoss(partida + 1) ? 3 : 2);

const temAbaixoDoIII = (run) => abaixoDoIII(run).length > 0;
const naipeEsgotado = (run, naipe) => !elegiveis(run).some(x => x.naipe === naipe && (run.build[x.id] || 0) < 3);

/* As mesas que podem aparecer para a partida M. anterior: a porta da partida que acabou
   (a Elite nunca vem duas vezes seguidas). */
function candidatas(run, M, anterior, rng) {
  const perfil = MODOS[run.modo];
  const el = elegiveis(run);
  const out = NAIPES.filter(s => el.some(x => x.naipe === s && (run.build[x.id] || 0) < 3)).map(naipe => ({ tipo: 'naipe', naipe }));
  if (temAbaixoDoIII(run)) out.push({ tipo: 'calice' });
  if (run.vidas < run.vidasMax) out.push({ tipo: 'folego' });
  if (perfil.elites === 'mesa' && M >= ELITE_DESDE && !(anterior && anterior.tipo === 'elite')) out.push({ tipo: 'elite', elite: ELITES[rng.int(ELITES.length)] });
  return out;
}

// As portas da partida M (sorteio com peso, sem repetir), ou null se não houver nenhuma
function sortearPortas(run, M = run.partida, anterior = null) {
  const rng = rngDe(run, `portas:${M}`);
  const pool = candidatas(run, M, anterior, rng);
  const opcoes = [];
  for (let k = 0; k < quantasPortas(M) && pool.length; k++) {
    let alvo = rng.next() * pool.reduce((t, p) => t + pesoDa(run, p), 0);
    let i = 0;
    while (i < pool.length - 1 && (alvo -= pesoDa(run, pool[i])) >= 0) i++;
    opcoes.push(pool.splice(i, 1)[0]);
  }
  return opcoes.length ? { partida: M, opcoes } : null;
}

/* O que a mesa dá de fato com a build de agora (a tela avisa; relato de 2026-12-08). As mesas
   são sorteadas junto com o resultado, antes de você escolher a recompensa da partida que acabou;
   essa recompensa pode levar ao III o que a mesa subiria. A recompensa se ajusta (run.js):
     calice  { sobem: ids abaixo do III }: com nenhuma, dá 1 melhoria nova; com 1, só ela sobe
     naipe   { esgotado }: todas daquele naipe no III → dá 1 melhoria de qualquer naipe
     outras  {} */
function situacaoDaPorta(run, p) {
  if (!p) return {};
  if (p.tipo === 'calice') return { sobem: abaixoDoIII(run) };
  if (p.tipo === 'naipe') return { esgotado: naipeEsgotado(run, p.naipe) };
  return {};
}

// Escolher a porta idx: vira a porta da próxima partida
function escolherPorta(run, idx) {
  if (!run.portas || !run.portas.opcoes[idx]) return run;
  const r = clonar(run);
  r.porta = r.portas.opcoes[idx];
  r.historico.push({ porta: { ...r.porta }, partida: r.portas.partida });
  r.portas = null;
  return r;
}

export { PESO_PORTA, ELITE_DESDE, quantasPortas, sortearPortas, situacaoDaPorta, escolherPorta };
