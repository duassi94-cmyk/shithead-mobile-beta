// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

/* Modo Escalada · RECORDE, MODOS LIBERADOS E A RUN SALVA (spec 0.3 e 1)
   meta = { recordes: { 'trilha|casa': { pontos, bossMaisAlto, build, reliquias, semente } },
            liberados: { encosta: bool, cume: bool } }
   Vencer o boss 10 (2º boss) num modo libera o seguinte da ORDEM_MODOS (run/modos.js).
   Uma run salva por modo (chave escalada_run_v1_<modo>); validarRun recusa o que não parece
   uma run desta versão (armazenamento corrompido ou de outra versão).
   Onde mexer: a condição de liberar e o que o recorde guarda (Fantasmas e Ascensões, no Cume). */
import { Rng } from '../../sorteio.js';
import { MODOS, ORDEM_MODOS, proximoModo } from './modos.js';
import { VERSAO, clonar } from './base.js';
import { liberarApostadores } from './apostadores.js';

const BOSS_PARA_LIBERAR = 2;

function metaVazia() {
  return { versao: VERSAO, recordes: {}, liberados: Object.fromEntries(ORDEM_MODOS.slice(1).map(id => [id, false])) };
}
function registrarFim(meta, run) {
  const m = clonar(meta || metaVazia());
  const chave = `${run.modo}|${run.estilo}`;
  const atual = m.recordes[chave];
  if (!atual || run.pontos > atual.pontos || (run.pontos === atual.pontos && run.bossMaisAlto > atual.bossMaisAlto)) {
    m.recordes[chave] = { pontos: run.pontos, bossMaisAlto: run.bossMaisAlto, partida: run.partida, build: { ...run.build }, reliquias: run.reliquias.slice(), semente: run.semente };
  }
  const prox = proximoModo(run.modo);
  if (run.bossMaisAlto >= BOSS_PARA_LIBERAR && prox) m.liberados[prox] = true;
  liberarApostadores(m, run); // Apostadores (B3): meta.apostadores só existe depois do 1º desbloqueio
  return m;
}
// No beta e no computador local, os três vêm liberados; na oficial, o 1º e os liberados
function modosLiberados(meta, env) {
  const m = meta || metaVazia();
  if (env !== 'prod') return ORDEM_MODOS.slice();
  return ORDEM_MODOS.filter((id, i) => i === 0 || m.liberados[id]);
}

const chaveRun = (modo) => `escalada_run_v1_${modo}`;
const CHAVE_META = 'escalada_meta_v1';
function validarRun(x) {
  return !!(x && x.versao === VERSAO && MODOS[x.modo] && Rng.isSeed(x.semente) && x.regras && typeof x.partida === 'number'
    && x.partida >= 1 && typeof x.vidas === 'number' && x.build && typeof x.build === 'object' && Array.isArray(x.reliquias));
}

export { metaVazia, registrarFim, modosLiberados, chaveRun, CHAVE_META, validarRun };
