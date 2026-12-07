// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

/* Modo Escalada · O QUE A BUILD DÁ NA RUN
   Os poderes da partida (níveis efetivos das melhorias e relíquias e, nos modos com afinidade,
   a afinidade de cada naipe) e as vidas que a build dá uma vez por run (Fôlego Longo III e a
   afinidade de ♥ com 4: +1 vida máxima). O perfil do modo diz o que vale (run/modos.js).
   Onde mexer: o que uma melhoria ou a afinidade dá fora da partida (vidas). */
import { Mods } from '../../modificadores.js';
import { modsDeAfinidade } from '../arvores.js';
import { MODOS } from './modos.js';
import { T_PADRAO } from '../catalogo.js';

// Os poderes de "você" numa partida: { id: nível } (melhorias, relíquias e afinidade)
function modsDaPartida(run) {
  const mods = Mods.nivelEfetivo(run.build, run.reliquias);
  if (run.apostador) mods[run.apostador] = 1; // a passiva do Apostador (B3)
  return MODOS[run.modo].afinidade ? { ...mods, ...modsDeAfinidade(run.build, run.reliquias) } : mods;
}

/* O T de "você" na partida (padrão 3; Pacto do Coringa: −1), ou null quando é o padrão (a
   config da partida só leva T quando muda: a Trilha fica igual). */
function tDaRun(run) {
  let t = T_PADRAO;
  if (run.apostador === 'nho_moeda') t += 1; // Nhô Moeda: o T começa em 4
  if ((run.reliquias || []).includes('pacto_do_coringa')) t -= 1;
  return t === T_PADRAO ? null : t;
}
// Raridade a mais em cada opção das ofertas de melhoria (Pacto de Sangue: +1)
const raridadeAMais = (run) => ((run.reliquias || []).includes('pacto_de_sangue') ? 1 : 0);

/* +1 vida máxima, uma vez por run, de cada fonte que a build alcançou. Chamada depois de toda
   escolha (melhoria ou relíquia). run.bonusVida guarda as fontes já dadas (só existe quando
   alguma foi dada: a run da Trilha não muda). Muda a run recebida. */
const FONTES_DE_VIDA = [
  ['folego_longo', (m) => (m.folego_longo || 0) >= 3],
  ['afinidade_copas', (m) => (m.afinidade_copas || 0) >= 2]
];
function aplicarBonusDeVida(r) {
  const m = modsDaPartida(r);
  for (const [fonte, alcancou] of FONTES_DE_VIDA) {
    if (!alcancou(m) || (r.bonusVida || []).includes(fonte)) continue;
    (r.bonusVida || (r.bonusVida = [])).push(fonte);
    r.vidasMax += 1;
  }
  return r;
}

export { modsDaPartida, aplicarBonusDeVida, tDaRun, raridadeAMais };
