// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

/* Modo Escalada · O APOSTADOR DA RUN (spec 7, B3)
   Nos modos com "apostadores" no perfil, a run começa com um Apostador: a passiva (vale a run
   inteira), o naipe favorito (×1,5 nas portas, run/portas.js) e a melhoria inicial (uma do andar
   1 do naipe favorito, à sua escolha, no nível I).
   Desbloqueio (meta.apostadores): Dona Brasa e Nhô Moeda vêm liberados; vencer o boss 10 com
   Dona Brasa libera Seu Amparo, e com Nhô Moeda libera A Rasteira. No beta e no computador
   local, todos vêm liberados (spec 0.3).
   Onde mexer: quem vem liberado e o que libera (catálogo: livre, liberadoPor), as vidas iniciais. */
import { Mods } from '../../modificadores.js';
import { MODOS } from './modos.js';
import { rngDe } from './base.js';

// Seu Amparo: começa com 4 vidas, mas o máximo é 3: a vida extra, perdida, não volta
// (aproximar os Apostadores, 2026-12-09: com máximo 4, chegava à 30 em 69% contra 47–61% dos outros)
const VIDAS_AMPARO = 4;
const BOSS_PARA_LIBERAR = 2; // o boss 10

const todos = () => Mods.REGISTRO.filter(x => x.familia === 'apostador');
// As melhorias iniciais possíveis: do andar 1 do naipe favorito, que servem para as regras
function melhoriasIniciais(apostadorId, regras) {
  const a = Mods.porId(apostadorId);
  return Mods.REGISTRO.filter(x => x.familia === 'melhoria' && x.andar === 1 && x.naipe === a.naipe && Mods.compativel(x, regras)).map(x => x.id);
}
// Os Apostadores liberados (no beta e no computador, todos)
function apostadoresLiberados(meta, env) {
  if (env !== 'prod') return todos().map(x => x.id);
  const lib = (meta && meta.apostadores) || {};
  return todos().filter(x => x.livre || lib[x.id]).map(x => x.id);
}
/* Começo da run (muda r): o Apostador, as vidas (Seu Amparo) e a melhoria inicial. Sem escolha
   (testes, simulação), a semente escolhe entre os livres e entre as melhorias iniciais. */
function aplicarApostador(r, { apostador = null, melhoriaInicial = null } = {}) {
  if (!MODOS[r.modo].apostadores) return r;
  const rng = rngDe(r, 'apostador');
  const livres = todos().filter(x => x.livre).map(x => x.id);
  const id = apostador && Mods.porId(apostador) && Mods.porId(apostador).familia === 'apostador' ? apostador : livres[rng.int(livres.length)];
  r.apostador = id;
  if (id === 'seu_amparo') r.vidas = VIDAS_AMPARO;
  const ops = melhoriasIniciais(id, r.regras);
  const m = ops.includes(melhoriaInicial) ? melhoriaInicial : ops[rng.int(ops.length)];
  if (m) r.build = { ...r.build, [m]: 1 };
  return r;
}
// Meta: vencer o boss 10 com um Apostador libera quem ele libera (muda m)
function liberarApostadores(m, run) {
  if (!run.apostador || run.bossMaisAlto < BOSS_PARA_LIBERAR) return;
  todos().filter(x => x.liberadoPor === run.apostador).forEach(x => { (m.apostadores || (m.apostadores = {}))[x.id] = true; });
}

export { melhoriasIniciais, apostadoresLiberados, aplicarApostador, liberarApostadores };
