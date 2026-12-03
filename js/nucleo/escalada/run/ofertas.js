// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

/* Modo Escalada · A OFERTA DE MELHORIAS DEPOIS DE UMA PARTIDA COMUM (spec 4.2)
   1 entre 3 (ou pular): raridade pela tabela do ciclo e pela pressão, naipes sorteados,
   peso de cada melhoria e os bônus de 1º lugar e de vitória limpa. O perfil do modo diz
   quais melhorias entram (run/modos.js: andares; Lendários e Duos chegam na B1).
   Onde mexer: TABELA_RARIDADE, o peso de uma melhoria (catalogo.js) e os bônus. */
import { Mods } from '../../modificadores.js';
import { MODOS } from './modos.js';
import { rngDe, ciclo, pressao, clonar } from './base.js';

const TABELA_RARIDADE = [
  [65, 28, 7], // ciclo 1
  [60, 30, 10],
  [55, 32, 13],
  [50, 34, 16] // ciclo 4 em diante
];
const RARIDADE_DO_NIVEL = { 1: 'comum', 2: 'incomum', 3: 'raro' };

function sortearRaridade(rng, partida, run = null) {
  let t = TABELA_RARIDADE[Math.min(3, ciclo(partida) - 1)];
  if (run) { // cada ponto de pressão tira 1 de Comum (até 30): 60% vai para Incomum, 40% para Raro
    const b = Math.min(30, pressao(run, partida));
    t = [t[0] - b, t[1] + b * 0.6, t[2] + b * 0.4];
  }
  const x = rng.next() * 100;
  return x < t[0] ? 1 : x < t[0] + t[1] ? 2 : 3;
}

// Melhorias que o perfil do modo permite e que servem para as regras da run
function elegiveis(run) {
  const perfil = MODOS[run.modo];
  return Mods.REGISTRO.filter(x => x.familia === 'melhoria' && perfil.andares.includes(x.andar) && Mods.compativel(x, run.regras));
}

/* 3 opções diferentes, de naipes sorteados. Cada uma:
   { id, naipe, nivel, raridade, evoluir: nivel atual ou 0 }.
   - Sorteia a raridade R; uma melhoria nova chega no nível R;
   - uma que você já tem no nível L só aparece como "Evoluir para L+1", se R ≥ L+1;
   - no nível III ela não aparece mais;
   - bônus de 1º lugar: uma das opções sobe um nível (até III). */
// Peso de cada melhoria (1 = normal; menor = mais rara). Dentro do naipe, a escolha é
// proporcional ao peso, e o naipe continua com a mesma chance. Se a única do naipe tem
// peso menor que 1, ela só fica com chance igual ao peso; senão, outro naipe é sorteado.
// Com todos os pesos 1, nada muda (mesma semente, mesma oferta).
const pesoDe = (o) => { const x = Mods.porId(o.id); return x && x.peso != null ? x.peso : 1; };
function sortearComPeso(rng, lista) {
  const pesos = lista.map(pesoDe);
  if (pesos.every(p => p === pesos[0])) return lista[rng.int(lista.length)];
  let alvo = rng.next() * pesos.reduce((a, b) => a + b, 0);
  for (let i = 0; i < lista.length; i++) { alvo -= pesos[i]; if (alvo < 0) return lista[i]; }
  return lista[lista.length - 1];
}
function sortearOferta(run, { primeiro = false, limpa = false } = {}) {
  const rng = rngDe(run, `oferta:${run.partida}`);
  const todas = elegiveis(run);
  const opcoes = [];
  for (let k = 0; k < 3; k++) {
    const R = sortearRaridade(rng, run.partida, run);
    const candidatas = (alvo) => todas.filter(x => !opcoes.some(o => o.id === x.id)).map(x => {
      const L = run.build[x.id] || 0;
      if (L >= 3) return null;
      if (L === 0) return { id: x.id, naipe: x.naipe, nivel: alvo, evoluir: 0 };
      return alvo >= L + 1 ? { id: x.id, naipe: x.naipe, nivel: L + 1, evoluir: L } : null;
    }).filter(Boolean);
    // Raridade sorteada sem candidata (tudo já evoluído): desce até achar
    let c = [];
    for (let alvo = R; alvo >= 1 && !c.length; alvo--) c = candidatas(alvo);
    if (!c.length) break;
    let escolhida = null;
    for (let t = 0; t < 8 && !escolhida; t++) {
      const naipes = [...new Set(c.map(o => o.naipe))];
      const naipe = naipes[rng.int(naipes.length)];
      const doNaipe = c.filter(o => o.naipe === naipe);
      const o = sortearComPeso(rng, doNaipe);
      if (doNaipe.length > 1 || pesoDe(o) >= 1 || rng.next() < pesoDe(o)) escolhida = o;
    }
    if (!escolhida) break;
    opcoes.push(escolhida);
  }
  if (limpa) { // vitória limpa: as 3 opções sobem um nível (até III)
    opcoes.forEach(o => { if (o.nivel < 3) { o.nivel += 1; o.bonusLimpa = true; } });
  } else if (primeiro && opcoes.length) {
    const sobe = opcoes.filter(o => o.nivel < 3);
    if (sobe.length) {
      const o = sobe[rng.int(sobe.length)];
      o.nivel += 1;
      o.bonusPrimeiro = true;
    }
  }
  opcoes.forEach(o => { o.raridade = RARIDADE_DO_NIVEL[o.nivel]; });
  return { partida: run.partida, opcoes };
}

// idx = índice da opção escolhida, ou null para Pular
function escolherMelhoria(run, idx) {
  if (!run.oferta) return run;
  const r = clonar(run);
  const o = idx == null ? null : r.oferta.opcoes[idx];
  if (o) r.build[o.id] = Math.max(r.build[o.id] || 0, o.nivel);
  r.historico.push({ escolha: o ? { id: o.id, nivel: o.nivel } : 'pulou', partida: r.oferta.partida });
  r.oferta = null;
  return r;
}

export { TABELA_RARIDADE, elegiveis, sortearOferta, escolherMelhoria };
