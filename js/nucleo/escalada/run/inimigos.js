// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

/* Modo Escalada · OS INIMIGOS DA RUN (spec 2 e 8.2)
   A curva (quantos bots, de que força e com quantos traços em cada partida), os bosses
   (ordem, compatibilidade com as regras, sorteio depois do 20) e a mesa dos bots: nomes,
   traços sorteados e as melhorias que eles copiam de você. Nunca há duelo 1 contra 1.
   Elite (B2, a porta 💀 da Encosta): o último bot da linha vira a elite da porta escolhida,
   com o nome dela, TRACOS_ELITE traços e a habilidade (poderes/elites.js); "você" é o alvo.
   Onde mexer: a curva e as constantes de balanceamento; traços de um modo novo em TRACOS
   (o perfil do modo escolhe a lista: run/modos.js, sistema "tracos"). */
import { Mods } from '../../modificadores.js';
import { MODOS } from './modos.js';
import { rngDe, ehBoss, pressao } from './base.js';

const BOSS_ORDEM = ['coveiro', 'rainha', 'barao', 'espelho'];
const BASICOS = ['acumulador', 'incendiario', 'trapaceiro', 'teimoso', 'sortudo'];
const TRACOS = { basicos: BASICOS, todos: [...BASICOS, 'gelido', 'sabotador'] }; // todos: Gélido e Sabotador (B2)
const ELITES = ['agiota', 'sentinela', 'piromante', 'ilusionista'];
const TRACOS_ELITE = 2;
const PERSONA_NOMES = { easy: 'Tio Barnabé', medium: 'Madame Lola', hard: 'Dr. Chaos' };

const COPIA_DESDE = 11;
const FRACAO_COPIA = 1.5;    // cada bot copia 2/3 das suas melhorias (1/FRACAO_COPIA), também no boss
const PRESSAO_POR_TRACO = 4; // o boss ganha +1 traço a cada PRESSAO_POR_TRACO pontos de pressão
const ADIANTO_TRACO = 5;     // os traços sobem de nível 5 partidas antes (II da 11, III da 21)

function bossesCompativeis(regras) {
  return BOSS_ORDEM.filter(id => Mods.compativel(Mods.porId(id), regras));
}

/* Os 4 primeiros bosses (partidas 5 a 20): a ordem da spec; um boss incompatível
   com o estilo dá lugar ao 1º compatível ainda não usado. Se sobrarem menos de 4
   compatíveis, eles se repetem em ciclo. */
function primeirosBosses(regras) {
  const comp = bossesCompativeis(regras);
  const seq = [];
  BOSS_ORDEM.forEach((fixo, k) => {
    if (comp.includes(fixo) && !seq.includes(fixo)) seq.push(fixo);
    else seq.push(comp.find(id => !seq.includes(id)) || comp[k % comp.length]);
  });
  return seq;
}

/* Qual boss na partida N: até a 20, a sequência acima. Da 25 em diante, sorteado
   entre os compatíveis, sem repetir o anterior. */
function bossDaPartida(run, partida) {
  const comp = bossesCompativeis(run.regras);
  if (!comp.length) return null;
  const k = partida / 5;
  if (k <= 4) return primeirosBosses(run.regras)[k - 1];
  const anterior = bossDaPartida(run, partida - 5);
  const opcoes = comp.length > 1 ? comp.filter(id => id !== anterior) : comp;
  return opcoes[rngDe(run, 'boss:' + partida).int(opcoes.length)];
}

/* Inimigos da partida N: [{ persona, tracos, boss? }]. Sempre 2 bots ou mais: nunca
   há duelo 1 contra 1. */
function curva(run, partida) {
  const bots = (personas, nTracos = 0) => personas.map(persona => ({ persona, nTracos }));
  if (ehBoss(partida)) {
    const id = bossDaPartida(run, partida);
    const P = pressao(run, partida);
    const bossP = partida === 5 || partida === 10 ? 'medium' : 'hard';
    const capangas = partida === 5 ? ['easy'] : partida === 10 ? ['medium'] : partida === 15 ? ['medium', 'medium'] : ['hard', 'hard'];
    // Boss: traços a partir do 15 (2 no 15, 3 no 20, 4 no 25...), mais 1 a cada 4 pontos
    // de pressão da sua build; com 10 de pressão, os traços dele sobem 1 nível
    // (curva v9, 2026-12-01: o fim da run estava fácil demais)
    const nTracosBoss = Math.min(5, (partida >= 15 ? Math.floor((partida - 5) / 5) : 0) + Math.floor(P / PRESSAO_POR_TRACO));
    return [{ persona: bossP, nTracos: nTracosBoss, boss: id, nivelExtra: P >= 10 ? 1 : 0 }, ...bots(capangas)];
  }
  if (partida <= 2) return bots(['easy', 'easy']);
  if (partida <= 4) return bots(['easy', 'medium']);
  if (partida <= 7) return bots(['medium', 'medium']);
  if (partida <= 9) return bots(['medium', 'medium'], 1);
  if (partida <= 14) return bots(['medium', 'medium', 'hard'], 3);
  if (partida <= 19) return bots(['hard', 'hard', 'hard'], 4);
  return bots(['hard', 'hard', 'hard'], 5);
}

/* Os bots da partida atual, montados para o motor: lugares, mods (traços + o que copiam
   de você) e o boss. rng: o sorteio da mesa desta partida (o mesmo que run.js usa). */
function montarInimigos(run, rng, euId) {
  const N = run.partida;
  const pool0 = TRACOS[MODOS[run.modo].tracos];
  const usados = {};
  const slots = [];
  const jogadores = {};
  let boss = null;
  let elite = null;
  const linha = curva(run, N);
  // A porta da Elite (só em partida comum): o último bot da linha vira a elite
  const eliteId = run.porta && run.porta.tipo === 'elite' && !ehBoss(N) ? run.porta.elite : null;
  if (eliteId) linha[linha.length - 1] = { ...linha[linha.length - 1], elite: eliteId, nTracos: TRACOS_ELITE };
  linha.forEach((b, i) => {
    const id = 'b' + (i + 1);
    let name;
    if (b.boss) name = Mods.porId(b.boss).nome;
    else if (b.elite) name = Mods.porId(b.elite).nome;
    else {
      const base = PERSONA_NOMES[b.persona];
      usados[base] = (usados[base] || 0) + 1;
      name = usados[base] > 1 ? `${base} ${usados[base]}` : base;
    }
    slots.push({ id, name, type: 'bot', persona: b.persona });
    const tracos = [];
    const pool = pool0.slice();
    for (let t = 0; t < Math.min(b.nTracos, pool.length); t++) tracos.push(pool.splice(rng.int(pool.length), 1)[0]);
    const mods = Mods.modsDeTracos(tracos, N + ADIANTO_TRACO + (b.nivelExtra ? 10 : 0));
    // Da partida 11 em diante (boss incluído): cada bot copia 2/3 das suas melhorias, no
    // seu nível ("a mesa aprende os seus truques"), para a build não virar bola de neve
    const copiadas = [];
    if (N >= COPIA_DESDE) {
      const minhas = Object.keys(run.build).filter(x => run.build[x] > 0);
      const k = Math.floor(minhas.length / FRACAO_COPIA);
      for (let t = 0; t < k; t++) {
        const x = minhas.splice(rng.int(minhas.length), 1)[0];
        mods[x] = Math.max(mods[x] || 0, run.build[x]);
        copiadas.push(x);
      }
    }
    if (b.elite) mods[b.elite] = 1; // a habilidade da elite (poderes/elites.js)
    jogadores[id] = { mods, tracos, copiadas };
    if (b.boss) boss = { id: b.boss, bossId: id, alvo: euId };
    if (b.elite) elite = { id: b.elite, eliteId: id, alvo: euId };
  });
  return { slots, jogadores, boss, elite };
}

export { BOSS_ORDEM, TRACOS, ELITES, COPIA_DESDE, bossesCompativeis, primeirosBosses, bossDaPartida, curva, montarInimigos };
