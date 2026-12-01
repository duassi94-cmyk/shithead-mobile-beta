// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

import { Rng } from '../sorteio.js';
import { Mods } from '../modificadores.js';

/* ==========================================================================
   A RUN DO MODO ESCALADA (pura, sem tela)
   Spec: docs/modo-escalada-mvp.md, seções 0, 1, 2, 4.0, 4.2, 4.3 e 8.1.
   Etapa A4: o Modo I (Trilha). Recebe o estado da run e devolve o próximo:
   - curva dos inimigos e montagem de cada partida (lugares + config do motor);
   - resultado da partida (vidas, pontos, boss vencido ou repetido);
   - oferta de melhorias (1 entre 3, ou pular) e de relíquias depois do boss;
   - recorde por modo e estilo e modos liberados.
   Toda escolha sorteada usa uma sub-semente da run: a mesma semente e as mesmas
   escolhas dão a mesma run inteira.
   ========================================================================== */

const VERSAO = 1;
const VIDAS = 3;

/* ---- Perfis dos três modos (spec 0.4): um código, três conjuntos de sistemas ---- */
const MODOS = Object.freeze({
  trilha: Object.freeze({
    id: 'trilha', nome: 'Trilha', escolhaDeMesa: 'nenhuma', andares: [1], duos: false, lendarios: false,
    afinidade: false, apostadores: false, intencao: false, faseDois: false, pactos: false, elites: false,
    truques: false, economia: false, baralhoDaRun: false, eventos: false, fantasmas: false, ascensoes: false,
    tracos: 'basicos', vulneravel: false
  }),
  encosta: Object.freeze({ id: 'encosta', nome: 'Encosta', escolhaDeMesa: 'portas', andares: [1, 2], duos: true, lendarios: true, implementado: false }),
  cume: Object.freeze({ id: 'cume', nome: 'Cume', escolhaDeMesa: 'mapa', implementado: false })
});
const ORDEM_MODOS = ['trilha', 'encosta', 'cume'];

/* ---- Sub-sementes -------------------------------------------------------------
   semente da run (32 hex) + etiqueta → semente nova de 32 hex (FNV-1a com 4 sais). */
function subSemente(semente, etiqueta) {
  const txt = semente + '|' + etiqueta;
  let out = '';
  for (let k = 0; k < 4; k++) {
    let h = (0x811c9dc5 ^ Math.imul(k + 1, 0x9e3779b1)) >>> 0;
    for (let i = 0; i < txt.length; i++) {
      h ^= txt.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    out += h.toString(16).padStart(8, '0');
  }
  return out;
}
const rngDe = (run, etiqueta) => Rng.create(subSemente(run.semente, etiqueta));

/* ---- Curva dos inimigos (spec 2) ---------------------------------------------- */
const BOSS_ORDEM = ['coveiro', 'rainha', 'barao', 'espelho'];
const TRACOS_BASICOS = ['acumulador', 'incendiario', 'trapaceiro', 'teimoso', 'sortudo'];

const ehBoss = (partida) => partida % 5 === 0;
const ciclo = (partida) => Math.ceil(partida / 5);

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

/* ---- Run ---------------------------------------------------------------------- */
function novaRun({ modo = 'trilha', estilo, regras, semente, nome = 'Você', agora = 0 }) {
  if (!MODOS[modo]) throw new Error('modo desconhecido: ' + modo);
  return {
    versao: VERSAO, modo, estilo: estilo || 'personalizado', regras: { ...regras },
    semente: Rng.isSeed(semente) ? semente : Rng.newSeed(), nome,
    partida: 1, tentativa: 1, vidas: VIDAS, vidasMax: VIDAS, pontos: 0,
    build: {}, reliquias: [], bossesVencidos: 0, bossMaisAlto: 0,
    oferta: null, ofertaReliquias: null, fim: false, iniciadaEm: agora, historico: []
  };
}

/* Partida atual montada para o motor: lugares (você + bots) e a config da Escalada.
   euId: o id do seu lugar na mesa (no jogo, o do aparelho; nos testes, 'eu').
   euComoBot: nas simulações, "você" também é um bot (o "bot construtor"). */
function montarPartida(run, { euId = 'eu', euComoBot = false, personaEu = 'hard', avatarEu = null } = {}) {
  const N = run.partida;
  const inimigos = curva(run, N);
  const rng = rngDe(run, `partida:${N}:${run.tentativa}`);
  const usados = {};
  const slots = [{ id: euId, name: run.nome, type: euComoBot ? 'bot' : 'human', persona: euComoBot ? personaEu : null, avatar: avatarEu }];
  const jogadores = { [euId]: { mods: Mods.nivelEfetivo(run.build, run.reliquias) } };
  let boss = null;
  inimigos.forEach((b, i) => {
    const id = 'b' + (i + 1);
    let name;
    if (b.boss) name = Mods.porId(b.boss).nome;
    else {
      const base = PERSONA_NOMES[b.persona];
      usados[base] = (usados[base] || 0) + 1;
      name = usados[base] > 1 ? `${base} ${usados[base]}` : base;
    }
    slots.push({ id, name, type: 'bot', persona: b.persona });
    const tracos = [];
    const pool = TRACOS_BASICOS.slice();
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
    jogadores[id] = { mods, tracos, copiadas };
    if (b.boss) boss = { id: b.boss, bossId: id, alvo: euId };
  });
  return {
    rules: regrasDaPartida(run, N), slots, seed: subSemente(run.semente, `mesa:${N}:${run.tentativa}`),
    mode: 'escalada', escalada: { jogadores, boss }, boss, partida: N
  };
}
/* Baralhos (teste jogado, 2026-12-01): partidas comuns com 1 baralho e boss com 2, seja
   qual for o estilo da run. Os coringas acompanham (o mesmo número por baralho, no máximo
   2 por baralho), e o limite de "monte grande" da reação também. */
function regrasDaPartida(run, N = run.partida) {
  const r = run.regras || {};
  const de = r.decks === 2 ? 2 : 1;
  const para = ehBoss(N) ? 2 : 1;
  if (de === para) return { ...r, decks: para };
  const porBaralho = (r.jokers || 0) / de;
  return {
    ...r, decks: para,
    jokers: r.pjoker ? Math.min(para * 2, Math.round(porBaralho * para)) : 0,
    bigPile: r.bigPile ? Math.round(r.bigPile / de * para) : r.bigPile
  };
}
const PERSONA_NOMES = { easy: 'Tio Barnabé', medium: 'Madame Lola', hard: 'Dr. Chaos' };

/* Resultado da partida (a partir do estado final do motor: escapeOrder e loserId).
   - Partida comum: ser o último custa 1 vida; senão, +1 ponto (+1 se escapou em 1º)
     e uma oferta de melhoria. A run segue para a próxima partida.
   - Boss: vence quem escapa antes do boss (+3 pontos, recupera 1 vida, oferta de
     relíquias). Se o boss escapar antes, perde 1 vida e enfrenta o mesmo boss de novo.
   - Sem vidas, a run acaba. */
// limpa: vitória limpa (você escapou sem que ninguém mais tenha tirado uma carta da própria
// mesa; o motor marca em state.vitoriaLimpa[id]). Dá +2 pontos e recompensa melhor.
function resultado(run, { escapeOrder = [], loserId = null, limpa = false }, euId = 'eu') {
  const r = clonar(run);
  const N = r.partida;
  const posEu = escapeOrder.indexOf(euId);
  const primeiro = escapeOrder[0] === euId;
  limpa = !!limpa && primeiro;
  const registro = { partida: N, tentativa: r.tentativa, posicao: posEu === -1 ? null : posEu + 1, ultimo: loserId === euId, limpa };
  if (ehBoss(N)) {
    const m = montarPartida(run, { euId });
    const posBoss = escapeOrder.indexOf(m.boss ? m.boss.bossId : '');
    const venceu = loserId !== euId && posEu !== -1 && (posBoss === -1 || posEu < posBoss);
    registro.boss = m.boss ? m.boss.id : null;
    registro.venceu = venceu;
    if (venceu) {
      r.pontos += 3 + (limpa ? BONUS_LIMPA : 0);
      r.bossesVencidos += 1;
      r.bossMaisAlto = Math.max(r.bossMaisAlto, N / 5);
      r.vidas = Math.min(r.vidasMax, r.vidas + 1);
      r.ofertaReliquias = sortearReliquias(r, N, { limpa });
      r.tentativa = 1;
    } else {
      r.vidas -= 1;
      r.tentativa += 1;
    }
  } else {
    registro.venceu = loserId !== euId;
    if (loserId === euId) r.vidas -= 1;
    else {
      r.pontos += 1 + (primeiro ? 1 : 0) + (limpa ? BONUS_LIMPA : 0);
      r.oferta = sortearOferta(r, { primeiro, limpa });
    }
    r.partida += 1;
    r.tentativa = 1;
  }
  r.historico.push(registro);
  if (r.vidas <= 0) {
    r.vidas = 0;
    r.fim = true;
    r.oferta = null;
    r.ofertaReliquias = null;
  }
  return r;
}

/* ---- Oferta de melhorias (spec 4.2; Modo I: sem Lendário, Duo e proteção) ------- */
const TABELA_RARIDADE = [
  [65, 28, 7], // ciclo 1
  [60, 30, 10],
  [55, 32, 13],
  [50, 34, 16] // ciclo 4 em diante
];
const RARIDADE_DO_NIVEL = { 1: 'comum', 2: 'incomum', 3: 'raro' };

/* Poder da build: soma dos níveis das melhorias + 2 por relíquia.
   Pressão: só depois do boss 10, o que passar de 10 pontos de poder. Ela deixa o boss
   mais forte (curva) e as ofertas mais raras, aos poucos (balanceamento da A5). */
const COPIA_DESDE = 11;
const FRACAO_COPIA = 1.5;    // cada bot copia 2/3 das suas melhorias (1/FRACAO_COPIA), também no boss
const PRESSAO_POR_TRACO = 4; // o boss ganha +1 traço a cada PRESSAO_POR_TRACO pontos de pressão
const ADIANTO_TRACO = 5;     // os traços sobem de nível 5 partidas antes (II da 11, III da 21)
const PODER_LIVRE = 10;
function poder(run) {
  return Object.values(run.build || {}).reduce((a, n) => a + n, 0) + 2 * (run.reliquias || []).length;
}
function pressao(run, partida = run.partida) {
  return partida > 10 ? Math.max(0, poder(run) - PODER_LIVRE) : 0;
}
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
const BONUS_LIMPA = 2;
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

/* ---- Relíquias depois do boss (spec 8.1; Modo I: sem Pactos) ------------------
   3 opções: 1 do conjunto do boss e 2 gerais. Épico 75%, Mítico 25%; os bosses
   20, 40, 60... garantem pelo menos 1 Mítico. Sem repetir relíquia que você já tem
   e só as que servem para as regras. */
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
  return { partida, boss: bossId, opcoes: escolhidas.map(x => ({ id: x.id, raridade: x.raridade, boss: x.boss })) };
}

function escolherReliquia(run, idx) {
  if (!run.ofertaReliquias) return run;
  const r = clonar(run);
  const o = idx == null ? null : r.ofertaReliquias.opcoes[idx];
  if (o) {
    r.reliquias.push(o.id);
    if (o.id === 'coracao_extra') { r.vidasMax += 1; r.vidas += 1; }
  }
  r.historico.push({ reliquia: o ? o.id : 'pulou', partida: r.ofertaReliquias.partida });
  r.ofertaReliquias = null;
  r.partida += 1;
  return r;
}

/* ---- Recorde e modos liberados (spec 0.3 e 1) ---------------------------------
   meta = { recordes: { 'trilha|casa': { pontos, bossMaisAlto, build, reliquias, semente } },
            liberados: { encosta: bool, cume: bool } } */
function metaVazia() {
  return { versao: VERSAO, recordes: {}, liberados: { encosta: false, cume: false } };
}
function registrarFim(meta, run) {
  const m = clonar(meta || metaVazia());
  const chave = `${run.modo}|${run.estilo}`;
  const atual = m.recordes[chave];
  if (!atual || run.pontos > atual.pontos || (run.pontos === atual.pontos && run.bossMaisAlto > atual.bossMaisAlto)) {
    m.recordes[chave] = { pontos: run.pontos, bossMaisAlto: run.bossMaisAlto, partida: run.partida, build: { ...run.build }, reliquias: run.reliquias.slice(), semente: run.semente };
  }
  // Vencer o boss 10 (2º boss) no Modo I libera o II; no II, libera o III
  if (run.bossMaisAlto >= 2) {
    if (run.modo === 'trilha') m.liberados.encosta = true;
    if (run.modo === 'encosta') m.liberados.cume = true;
  }
  return m;
}
// No beta e no computador local, os três vêm liberados
function modosLiberados(meta, env) {
  const m = meta || metaVazia();
  if (env !== 'prod') return ORDEM_MODOS.slice();
  return ORDEM_MODOS.filter(id => id === 'trilha' || m.liberados[id]);
}

/* ---- Salvar e carregar ------------------------------------------------------------
   Uma run salva por modo (chave escalada_run_v1_<modo>). validarRun recusa o que não
   parece uma run desta versão (armazenamento corrompido ou de outra versão). */
const chaveRun = (modo) => `escalada_run_v1_${modo}`;
const CHAVE_META = 'escalada_meta_v1';
function validarRun(x) {
  return !!(x && x.versao === VERSAO && MODOS[x.modo] && Rng.isSeed(x.semente) && x.regras && typeof x.partida === 'number'
    && x.partida >= 1 && typeof x.vidas === 'number' && x.build && typeof x.build === 'object' && Array.isArray(x.reliquias));
}

const clonar = (x) => JSON.parse(JSON.stringify(x));

const Escalada = {
  VERSAO, VIDAS, MODOS, ORDEM_MODOS, BOSS_ORDEM, TABELA_RARIDADE, COPIA_DESDE, PODER_LIVRE, poder, pressao,
  subSemente, ehBoss, ciclo, curva, bossDaPartida, bossesCompativeis, primeirosBosses,
  novaRun, montarPartida, regrasDaPartida, resultado, sortearOferta, escolherMelhoria, sortearReliquias, escolherReliquia,
  elegiveis, metaVazia, registrarFim, modosLiberados, chaveRun, CHAVE_META, validarRun
};

export { Escalada };
