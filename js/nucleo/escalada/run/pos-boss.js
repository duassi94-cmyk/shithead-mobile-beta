// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

/* Modo Escalada · AS RELÍQUIAS DEPOIS DO BOSS (spec 8.1)
   3 opções: 1 do conjunto do boss e 2 gerais. Épico 75%, Mítico 25%; os bosses 20, 40,
   60... e a vitória limpa garantem pelo menos 1 Mítico. Sem repetir relíquia que você já
   tem e só as que servem para as regras. Os Pactos (Modo II) entram aqui, pelo perfil
   (run/modos.js, sistema "pactos").
   Pactos (B3): com o perfil pedindo, 40% de chance de uma das opções gerais virar um Pacto (o
   Mítico garantido continua). Só entram os Pactos cujo preço o modo tem (precisaSistemas). O
   Pacto fica em run.reliquias, como as relíquias; o efeito: nível (bosses.js), T e raridade
   (run/build.js) e a vida máxima (aqui, ao escolher).
   Onde mexer: as chances de raridade, o Mítico garantido e CHANCE_PACTO. */
import { Mods } from '../../modificadores.js';
import { rngDe, clonar } from './base.js';
import { bossDaPartida } from './inimigos.js';
import { aplicarBonusDeVida } from './build.js';
import { MODOS } from './modos.js';

const CHANCE_PACTO = 0.4; // ⚖️

function sortearReliquias(run, partida, { limpa = false } = {}) {
  const rng = rngDe(run, `reliquias:${partida}`);
  const bossId = bossDaPartida(run, partida);
  const tem = new Set(run.reliquias);
  const pool = Mods.REGISTRO.filter(x => x.familia === 'reliquia' && !tem.has(x.id) && Mods.compativel(x, run.regras));
  const escolhidas = [];
  const sortear = (cands, rar) => {
    const livres = cands.filter(x => !escolhidas.some(e => e.id === x.id));
    const daRar = livres.filter(x => x.raridade === rar);
    const lista = daRar.length ? daRar : livres;
    if (lista.length) escolhidas.push(lista[rng.int(lista.length)]);
  };
  const rar = () => (rng.next() < 0.25 ? 'mitico' : 'epico');
  sortear(pool.filter(x => x.boss === bossId), rar());
  sortear(pool.filter(x => !x.boss), rar());
  sortear(pool.filter(x => !x.boss), rar());
  if (((partida / 5) % 4 === 0 || limpa) && !escolhidas.some(x => x.raridade === 'mitico')) { // boss 20, 40... e vitória limpa: um Mítico garantido
    const miticos = pool.filter(x => x.raridade === 'mitico' && !escolhidas.includes(x));
    if (miticos.length && escolhidas.length) escolhidas[escolhidas.length - 1] = miticos[rng.int(miticos.length)];
  }
  const perfil = MODOS[run.modo];
  if (perfil.pactos && escolhidas.length) { // Pactos (B3): sorteio à parte, para não mexer no das relíquias
    const rp = rngDe(run, `pacto:${partida}`);
    const pactos = Mods.REGISTRO.filter(x => x.familia === 'pacto' && !tem.has(x.id) && (x.precisaSistemas || []).every(s => perfil[s]));
    if (pactos.length && rp.next() < CHANCE_PACTO) {
      // troca uma opção geral que não seja o Mítico garantido (ou a última)
      let i = escolhidas.length - 1;
      while (i > 0 && escolhidas[i].raridade === 'mitico') i--;
      escolhidas[Math.max(i, escolhidas.length > 1 ? 1 : 0)] = pactos[rp.int(pactos.length)];
    }
  }
  return { partida, boss: bossId, opcoes: escolhidas.map(x => ({ id: x.id, raridade: x.raridade, boss: x.boss })) };
}

function escolherReliquia(run, idx) {
  if (!run.ofertaReliquias) return run;
  const r = clonar(run);
  const o = idx == null ? null : r.ofertaReliquias.opcoes[idx];
  if (o) {
    r.reliquias.push(o.id);
    if (o.id === 'coracao_extra') { r.vidasMax += 1; r.vidas += 1; }
    if (o.id === 'pacto_de_sangue') { r.vidasMax = Math.max(1, r.vidasMax - 1); r.vidas = Math.min(r.vidas, r.vidasMax); } // o preço
  }
  r.historico.push({ reliquia: o ? o.id : 'pulou', partida: r.ofertaReliquias.partida });
  r.ofertaReliquias = null;
  r.partida += 1;
  return aplicarBonusDeVida(r); // o Talismã de Copas pode completar a afinidade de ♥
}

export { CHANCE_PACTO, sortearReliquias, escolherReliquia };
