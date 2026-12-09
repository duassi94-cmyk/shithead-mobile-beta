// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

/* Modo Escalada · A OFERTA DE MELHORIAS DEPOIS DE UMA PARTIDA COMUM (spec 4.2)
   1 entre 3 (ou pular): raridade pela tabela do ciclo e pela pressão, naipes sorteados (ou um
   naipe só: a mesa de um naipe, B2), peso de cada melhoria e os bônus de 1º lugar e de vitória
   limpa. O perfil do modo diz o que entra (run/modos.js):
     andares   o andar 2 só com uma melhoria do andar 1 do mesmo naipe (arvores.js);
     lendarios o Lendário do naipe, com os pré-requisitos, em 20% das ofertas daquele naipe;
     duos      um Duo do naipe, com os pré-requisitos, em 25% delas;
     afinidade a de ♦ com 2 dá 4 opções nas ofertas de ♦.
   Proteção contra azar: Lendário ou Duo disponível que não aparece em 4 ofertas seguidas do
   naipe dele vem garantido na próxima (a contagem fica em run.azar).
   Das portas (B2, run/portas.js): a oferta de um naipe (naipe), a da Elite (mais: +1 raridade
   em cada opção) e a do Cálice (ofertaCalice: +1 nível numa melhoria que você já tem).
   Onde mexer: TABELA_RARIDADE, CHANCE_ESPECIAL, AZAR_MAX, o peso de uma melhoria (catalogo.js). */
import { Mods } from '../../modificadores.js';
import { NAIPES, requisitosCumpridos, modsDeAfinidade, contarNaipes, nivelAfinidade } from '../arvores.js';
import { MODOS } from './modos.js';
import { rngDe, ciclo, pressao, clonar } from './base.js';
import { aplicarBonusDeVida } from './build.js';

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

// Melhorias que o perfil do modo permite, que servem para as regras da run e cujo andar está aberto
function elegiveis(run) {
  const perfil = MODOS[run.modo];
  return Mods.REGISTRO.filter(x => x.familia === 'melhoria' && perfil.andares.includes(x.andar) && Mods.compativel(x, run.regras)
    && (x.andar === 1 || requisitosCumpridos(x, run.build, run.regras)));
}

/* ---- Lendários e Duos (spec 4.2, itens 3, 4 e 6) ------------------------------------ */
const CHANCE_ESPECIAL = { lendario: 0.2, duo: 0.25 };
const AZAR_MAX = 4; // ofertas seguidas do naipe sem aparecer: a próxima traz garantido
const naipesDe = (x) => (x.familia === 'duo' ? x.naipesLista : [x.naipe]);
// Lendários e Duos que você ainda não tem, que o perfil permite e cujos pré-requisitos você cumpre
function especiaisDisponiveis(run) {
  const perfil = MODOS[run.modo];
  return Mods.REGISTRO.filter(x => ((x.familia === 'lendario' && perfil.lendarios) || (x.familia === 'duo' && perfil.duos))
    && !run.build[x.id] && Mods.compativel(x, run.regras) && requisitosCumpridos(x, run.build, run.regras));
}
/* Põe Lendários e Duos na oferta (troca opções comuns, nunca outra especial). naipes: os naipes da
   oferta. Devolve a contagem de azar nova ({ id: ofertas seguidas sem aparecer }). */
function porEspeciais(run, rng, opcoes, naipes) {
  const azar = { ...(run.azar || {}) };
  const disp = especiaisDisponiveis(run).filter(x => naipesDe(x).some(s => naipes.includes(s)));
  for (const familia of ['lendario', 'duo']) {
    const daFamilia = disp.filter(x => x.familia === familia);
    if (!daFamilia.length) continue;
    const garantido = daFamilia.find(x => (azar[x.id] || 0) >= AZAR_MAX);
    const sorteio = rng.next() < CHANCE_ESPECIAL[familia];
    const x = garantido || (sorteio ? daFamilia[rng.int(daFamilia.length)] : null);
    const livres = opcoes.map((o, i) => (o.especial ? -1 : i)).filter(i => i >= 0);
    if (x && livres.length) {
      const naipe = naipesDe(x).find(s => naipes.includes(s));
      opcoes[livres[rng.int(livres.length)]] = { id: x.id, naipe, nivel: 1, evoluir: 0, especial: true, raridade: familia };
    }
    daFamilia.forEach(d => { if (opcoes.some(o => o.id === d.id)) delete azar[d.id]; else azar[d.id] = (azar[d.id] || 0) + 1; });
  }
  return azar;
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
// O peso pode ser um por nível ([I, II, III]); vale o do nível que a opção oferece.
const pesoDe = (o) => {
  const x = Mods.porId(o.id);
  const p = x && x.peso != null ? x.peso : 1;
  return Array.isArray(p) ? p[o.nivel - 1] : p;
};
function sortearComPeso(rng, lista) {
  const pesos = lista.map(pesoDe);
  if (pesos.every(p => p === pesos[0])) return lista[rng.int(lista.length)];
  let alvo = rng.next() * pesos.reduce((a, b) => a + b, 0);
  for (let i = 0; i < lista.length; i++) { alvo -= pesos[i]; if (alvo < 0) return lista[i]; }
  return lista[lista.length - 1];
}
/* Bônus de vitória limpa (todas as opções sobem um nível) ou de 1º lugar (uma delas), até III.
   Lendário e Duo não têm nível. */
function aplicarBonus(rng, opcoes, { primeiro = false, limpa = false } = {}) {
  if (limpa) {
    opcoes.forEach(o => { if (!o.especial && o.nivel < 3) { o.nivel += 1; o.bonusLimpa = true; } });
  } else if (primeiro && opcoes.length) {
    const sobe = opcoes.filter(o => !o.especial && o.nivel < 3);
    if (sobe.length) {
      const o = sobe[rng.int(sobe.length)];
      o.nivel += 1;
      o.bonusPrimeiro = true;
    }
  }
  opcoes.forEach(o => { if (!o.especial) o.raridade = RARIDADE_DO_NIVEL[o.nivel]; });
}

// naipe: a oferta é só daquele naipe (a mesa de um naipe, B2); null = naipes sorteados (a Trilha)
// mais: raridade a mais em cada opção (a recompensa da Elite: +1; o Pacto de Sangue: +1)
// tipo: 'elite' quando a oferta é a recompensa da Elite (a tela muda o título)
function sortearOferta(run, { primeiro = false, limpa = false, naipe = null, mais = 0, tipo = null } = {}) {
  const perfil = MODOS[run.modo];
  const rng = rngDe(run, `oferta:${run.partida}`);
  const todas = elegiveis(run).filter(x => !naipe || x.naipe === naipe);
  const opcoes = [];
  // Afinidade de ♦ com 2: as ofertas de ♦ mostram 4 opções
  const quantas = naipe === '♦' && perfil.afinidade && modsDeAfinidade(run.build, run.reliquias).afinidade_ouros ? 4 : 3;
  for (let k = 0; k < quantas; k++) {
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
      // Com um naipe só (a mesa de um naipe), não há outro para sortear: a rara entra
      // (senão a oferta perderia uma opção)
      if (doNaipe.length > 1 || naipes.length === 1 || pesoDe(o) >= 1 || rng.next() < pesoDe(o)) escolhida = o;
    }
    if (!escolhida) break;
    opcoes.push(escolhida);
  }
  // Lendários e Duos (só nos modos que os têm: a Trilha não sorteia nada a mais aqui)
  let azar = null;
  if (perfil.lendarios || perfil.duos) azar = porEspeciais(run, rng, opcoes, naipe ? [naipe] : [...new Set(opcoes.map(o => o.naipe))]);
  const marca = tipo === 'elite' ? 'bonusElite' : 'bonusSangue';
  if (mais) opcoes.forEach(o => { if (!o.especial && o.nivel < 3) { o.nivel = Math.min(3, o.nivel + mais); o[marca] = true; } });
  aplicarBonus(rng, opcoes, { primeiro, limpa });
  const extra = tipo ? { tipo } : {};
  return azar ? { partida: run.partida, opcoes, naipe, azar, ...extra } : { partida: run.partida, opcoes, ...extra };
}

/* A oferta do Cálice: até 3 melhorias suas abaixo do III, sorteadas, cada uma "Evoluir L → L+1"
   (com os mesmos bônus de 1º lugar e de vitória limpa). */
// As suas melhorias que ainda sobem (abaixo do III): o que o Cálice pode oferecer
const abaixoDoIII = (run) => Object.keys(run.build).filter(id => Mods.porId(id).familia === 'melhoria' && run.build[id] < 3);

/* Sem nenhuma abaixo do III, o Cálice oferece 3 outras melhorias (as que você ainda não tem,
   sorteadas como na oferta aberta), com a regra do Cálice: a escolhida e, junto, a de nível mais
   baixo entre as outras (relato e pedido do Eduardo, 2026-12-08: as mesas são sorteadas antes de
   você escolher a recompensa da partida anterior, e ela pode levar ao III a última que subiria;
   antes, a oferta vinha vazia). novas: true. */
function ofertaCalice(run, { primeiro = false, limpa = false } = {}) {
  const pool = abaixoDoIII(run);
  if (!pool.length) return { ...sortearOferta(run, { primeiro, limpa }), tipo: 'calice', novas: true };
  const rng = rngDe(run, `calice:${run.partida}`);
  const opcoes = [];
  while (opcoes.length < 3 && pool.length) {
    const id = pool.splice(rng.int(pool.length), 1)[0];
    opcoes.push({ id, naipe: Mods.porId(id).naipe, nivel: run.build[id] + 1, evoluir: run.build[id] });
  }
  aplicarBonus(rng, opcoes, { primeiro, limpa });
  return { partida: run.partida, opcoes, tipo: 'calice' };
}

/* O Cálice sobe duas: a escolhida e, junto, a de menor nível entre as outras opções (empate: a
   primeira da lista). Com outras melhorias (novas), a de menor nível oferecido entra junto, nesse
   nível (Lendários e Duos não entram junto). A tela usa a mesma conta para avisar. null: nenhuma. */
const juntoDoCalice = (oferta, o) => {
  if (!o || !oferta || oferta.tipo !== 'calice') return null;
  const nivelDe = (x) => (oferta.novas ? x.nivel : x.evoluir);
  return oferta.opcoes.filter(x => x !== o && !x.especial).sort((a, b) => nivelDe(a) - nivelDe(b))[0] || null;
};
// O nível em que a que vem junto fica: a sua +1, ou o oferecido (com outras melhorias)
const nivelJunto = (oferta, junto, build) => Math.min(3, oferta.novas ? Math.max(build[junto.id] || 0, junto.nivel) : (build[junto.id] || 0) + 1);

// idx = índice da opção escolhida, ou null para Pular
function escolherMelhoria(run, idx) {
  if (!run.oferta) return run;
  const r = clonar(run);
  const o = idx == null ? null : r.oferta.opcoes[idx];
  if (o) r.build[o.id] = Math.max(r.build[o.id] || 0, o.nivel);
  /* Balanço B4 (2026-12-08): subir um nível vale cerca de +1,3 ponto, e uma melhoria nova, +3,3;
     com uma só, o Cálice rendia menos que uma mesa de naipe. */
  const junto = juntoDoCalice(r.oferta, o);
  if (junto) r.build[junto.id] = Math.max(r.build[junto.id] || 0, nivelJunto(r.oferta, junto, r.build));
  if (r.oferta.azar) { // proteção contra azar: a contagem desta oferta (zerada para quem foi escolhido)
    r.azar = { ...r.oferta.azar };
    if (o) delete r.azar[o.id];
  }
  r.historico.push({ escolha: o ? { id: o.id, nivel: o.nivel } : 'pulou', ...(junto ? { junto: { id: junto.id, nivel: r.build[junto.id] } } : {}), partida: r.oferta.partida });
  r.oferta = null;
  return aplicarBonusDeVida(r);
}

/* ---- Selos da oferta: o que a opção faz pela sua build (pesquisa de 2026-12-08, proposta 3) ----
   Puro, só para a tela. Devolve, em ordem de importância:
   { tipo: 'novo' } ou { tipo: 'sobe', de, para };
   { tipo: 'afinidade', naipe, qtd, nivel } quando a opção leva o naipe a 2 ou a 4 (modo com afinidade);
   { tipo: 'abre', id } para cada Lendário ou Duo que ela libera, e { tipo: 'andar2', naipe } quando
   abre o andar 2 do naipe (só nos modos que têm esses itens);
   { tipo: 'rumo', id, faltam } (no máximo 1): ela cumpre um grupo de um especial que ainda falta. */
function selosDaOferta(run, o) {
  if (!o || !run) return [];
  const perfil = MODOS[run.modo];
  const antes = run.build || {};
  const depois = { ...antes, [o.id]: Math.max(antes[o.id] || 0, o.nivel || 1) };
  const selos = [antes[o.id] ? { tipo: 'sobe', de: antes[o.id], para: depois[o.id] } : { tipo: 'novo' }];
  if (!antes[o.id] && perfil.afinidade) {
    const n0 = contarNaipes(antes, run.reliquias || []), n1 = contarNaipes(depois, run.reliquias || []);
    for (const s of NAIPES) {
      if (nivelAfinidade(n1[s]) > nivelAfinidade(n0[s])) selos.push({ tipo: 'afinidade', naipe: s, qtd: n1[s], nivel: nivelAfinidade(n1[s]) });
    }
  }
  // Subir de nível também pode abrir (ex.: Fortuna pede Bolso Fundo II)
  const regras = run.regras;
  const especiais = Mods.REGISTRO.filter(x => ((x.familia === 'lendario' && perfil.lendarios) || (x.familia === 'duo' && perfil.duos))
    && x.id !== o.id && !antes[x.id] && Mods.compativel(x, regras));
  let rumo = null;
  for (const x of especiais) {
    if (requisitosCumpridos(x, antes, regras)) continue;
    if (requisitosCumpridos(x, depois, regras)) { selos.push({ tipo: 'abre', id: x.id }); continue; }
    const grupos = x.requisitos || [];
    const cumpre = (b) => grupos.map(g => requisitosCumpridos({ requisitos: [g] }, b, regras));
    const g0 = cumpre(antes), g1 = cumpre(depois);
    if (!rumo && g1.some((ok, i) => ok && !g0[i])) rumo = { tipo: 'rumo', id: x.id, faltam: g1.filter(ok => !ok).length };
  }
  const x = Mods.porId(o.id);
  if (!antes[o.id] && perfil.andares.includes(2) && x && x.familia === 'melhoria' && x.andar === 1
    && !Object.keys(antes).some(id => { const y = Mods.porId(id); return y && y.familia === 'melhoria' && y.andar === 1 && y.naipe === x.naipe && antes[id]; })) {
    selos.push({ tipo: 'andar2', naipe: x.naipe });
  }
  if (rumo) selos.push(rumo);
  return selos;
}

/* O objetivo fixado (proposta 4 da pesquisa de 2026-12-08, ideia do Hades II): um Lendário ou
   Duo que você quer abrir, guardado em run.objetivo pela tela (as árvores). Só leitura aqui.
   faltamParaObjetivo: quantos grupos de pré-requisito ainda faltam (0 = já pode aparecer nas
   ofertas; null = sem objetivo). ajudaObjetivo: a opção cumpre um grupo que faltava, ou é ele. */
const gruposCumpridos = (x, build, regras) => (x.requisitos || []).map(g => requisitosCumpridos({ requisitos: [g] }, build, regras));
function faltamParaObjetivo(run, id = run && run.objetivo) {
  const x = id && Mods.porId(id);
  if (!x) return null;
  return gruposCumpridos(x, run.build || {}, run.regras).filter(ok => !ok).length;
}
function ajudaObjetivo(run, o, id = run && run.objetivo) {
  const x = id && Mods.porId(id);
  if (!x || !o) return false;
  if (o.id === id) return true;
  const antes = run.build || {};
  const depois = { ...antes, [o.id]: Math.max(antes[o.id] || 0, o.nivel || 1) };
  const g0 = gruposCumpridos(x, antes, run.regras), g1 = gruposCumpridos(x, depois, run.regras);
  return g1.some((ok, i) => ok && !g0[i]);
}

export { TABELA_RARIDADE, CHANCE_ESPECIAL, AZAR_MAX, elegiveis, especiaisDisponiveis, sortearOferta, abaixoDoIII, ofertaCalice, juntoDoCalice, escolherMelhoria, selosDaOferta, faltamParaObjetivo, ajudaObjetivo };
