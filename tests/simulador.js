// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map.

/* O SIMULADOR DO MODO ESCALADA (um só, para o navegador e o Node)
   Partidas e runs inteiras jogadas só por bots, com as peças de verdade do jogo (motor, IA,
   run). Serve para balancear (curva, ofertas, poderes) e para achar partida que trava.
   O sorteio dos bots (Math.random) recomeça com a semente de cada run: a mesma run, com o
   mesmo código, joga igual. Para provar que uma reorganização não mudou nada, use
   tests/node/digitais.mjs. A coleta de dados (um registro por partida): docs/simulacao/README.md.
     Node:       node tests/node/simular.mjs [runs] [limite]   (reparte as runs em processos)
     Navegador:  const Sim = await import('/tests/simulador.js');
                 Sim.resumir(Sim.simularRuns({ runs: 20 }))      // e Sim.balanco({ n: 200 })
   Onde mexer: a tabela de valor das melhorias (V) e as escolhas do "bot construtor". */
import { Core } from '../js/nucleo/motor.js';
import { AIEngine } from '../js/bots/ia.js';
import { Mods } from '../js/nucleo/modificadores.js';
import { Escalada } from '../js/nucleo/escalada/run.js';
import { aplicarBonusDeVida } from '../js/nucleo/escalada/run/build.js';

// Regras "Da casa" (as mesmas dos testes clássicos e do estilo pronto do jogo)
const CASA = Object.freeze({ decks: 1, jokers: 1, p2: true, draw2: 1, p7: true, p10: true, after10: 'next', pjoker: true,
  multijoker: 'once', p48: true, mode48: 'sequence', burn48: false, count48: 8, bigPile: null });

/* Uma partida só de bots, do jeito que o jogo faz: distribuir, trocas da IA, começar, empate
   de velocidade e jogadas até o fim (ou o limite). Uma jogada recusada conta e a partida segue;
   sem jogada nenhuma, para. */
function jogarSoBots(config, limite = 4000, antesDaVez = null, coletar = false) {
  const S = Core.deal(config).state;
  const cartas = coletar ? cartasDaMesa(S) : null; // o cenário: as cartas como foram distribuídas
  const din = coletar ? { recolheu: {}, cartasRecolhidas: {} } : null;
  S.players.forEach((p, i) => AIEngine.performInitialSwap(S, i));
  Core.startIfReady(S);
  let g = 0; while (S.phase === 'SPEED_TIE' && g++ < 10) Core.speedWin(S, S.tieContext.candidates[0]);
  let acoes = 0, recusas = 0;
  while (S.phase === 'PLAY' && acoes < limite) {
    if (antesDaVez) antesDaVez(S); // o bot construtor usa os truques dele (não gasta a vez)
    const ac = AIEngine.decideTurnAction(S, S.turnIdx);
    if (!ac) break;
    const quem = S.players[S.turnIdx].id, monte = S.discard.length;
    const ok = Core.apply(S, quem, ac).ok;
    if (!ok) recusas++;
    else if (din && ac.type === 'PICKUP_PILE') { din.recolheu[quem] = (din.recolheu[quem] || 0) + 1; din.cartasRecolhidas[quem] = (din.cartasRecolhidas[quem] || 0) + monte; }
    acoes++;
  }
  const out = { S, acoes, recusas, fim: S.phase === 'GAMEOVER' };
  if (coletar) out.coleta = { cartas, dinamica: { ...din, queimadas: S.burnedCount || 0, maiorTrava: S.stall ? S.stall.maxStreak : 0,
    truquesUsados: Object.fromEntries(S.players.filter(x => x.truquesUsados && x.truquesUsados.length).map(x => [x.id, x.truquesUsados.slice()])) } };
  return out;
}

/* ---- A coleta de dados (docs/simulacao/README.md) -------------------------------------
   Cada partida vira um registro que se explica sozinho: as regras, a mesa e os poderes com os
   valores explícitos, e as cartas como foram distribuídas. Assim o cenário se monta de novo em
   qualquer versão futura do jogo ou da IA. */
const FORMATO_COLETA = 1;
const nomeDaCarta = (c) => (c.isJoker ? 'JK' : c.label + c.suit);
function cartasDaMesa(S) {
  const jog = {};
  S.players.forEach(p => { jog[p.id] = { mao: p.hand.map(nomeDaCarta), abertas: p.open.map(nomeDaCarta), fechadas: p.closed.map(nomeDaCarta) }; });
  return { jogadores: jog, baralho: S.deck.map(nomeDaCarta) };
}
// Um resumo curto (FNV-1a) de um texto: a "assinatura"
function assinatura(txt) {
  let h = 0x811c9dc5;
  for (let i = 0; i < txt.length; i++) h = Math.imul(h ^ txt.charCodeAt(i), 16777619) >>> 0;
  return h.toString(16).padStart(8, '0');
}
// A assinatura de um poder: os números, os textos e o código dos efeitos dele no registro
const _assinaturas = new Map();
function assinaturaDoPoder(id) {
  if (!_assinaturas.has(id)) {
    const x = Mods.porId(id);
    _assinaturas.set(id, x ? assinatura(JSON.stringify(x, (k, v) => (typeof v === 'function' ? v.toString() : v))) : null);
  }
  return _assinaturas.get(id);
}
// Os ids de poderes de uma partida (melhorias, relíquias, traços, truques, boss e elite)
function poderesDaPartida(m) {
  const ids = new Set();
  Object.values(m.escalada.jogadores).forEach(j => { Object.keys(j.mods || {}).forEach(id => ids.add(id)); (j.truques || []).forEach(id => ids.add(id)); (j.tracos || []).forEach(t => ids.add(typeof t === 'string' ? t : t.id)); });
  if (m.boss) ids.add(m.boss.id);
  if (m.elite) ids.add(m.elite.id);
  return Object.fromEntries([...ids].filter(id => Mods.porId(id)).sort().map(id => [id, assinaturaDoPoder(id)]));
}
function registroDaPartida({ origem, m, r, p }) {
  const ordem = p.S.escapeOrder || [];
  return {
    formato: FORMATO_COLETA,
    origem: { ...origem, partida: m.partida },
    regras: m.rules,
    mesa: {
      jogadores: m.slots.map(s => ({ id: s.id, papel: s.id === 'eu' ? 'voce' : (m.boss && m.boss.bossId === s.id ? 'boss' : (m.elite && m.elite.eliteId === s.id ? 'elite' : 'bot')), persona: s.persona || null, ...m.escalada.jogadores[s.id] })),
      boss: m.boss ? m.boss.id : null, elite: m.elite ? m.elite.id : null,
      intencao: !!m.escalada.intencao, vulneravel: !!m.escalada.vulneravel
    },
    run: { apostador: r.apostador || null, vidas: r.vidas, vidasMax: r.vidasMax, porta: r.porta || null, truques: r.truques || [] },
    poderes: poderesDaPartida(m),
    cartas: p.coleta.cartas,
    resultado: { fim: p.fim, recusas: p.recusas, acoes: p.acoes, ordem, ultimo: p.S.loserId || null, venceu: p.fim ? p.S.loserId !== 'eu' : null, limpa: !!(p.S.vitoriaLimpa && p.S.vitoriaLimpa.eu) },
    dinamica: p.coleta.dinamica
  };
}
// O sorteio dos bots com semente: a mesma run joga igual, em qualquer processo e ordem
function sorteioComSemente(semente) {
  let x = semente >>> 0;
  return () => { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; return x / 4294967296; };
}
const sementeDoSorteio = (k) => (Math.imul(k + 1001, 2654435761) ^ 0x5eed) >>> 0;

/* ---- Como "você" escolhe (o bot construtor) ------------------------------------------ */
// Pontos de vitória a mais que a base, por melhoria e nível. Medidos na Encosta, partida 7,
// 1.500 partidas pareadas por condição (node tests/node/balanco.mjs; tabelas em
// docs/simulacao/balanco/). Média de 3 medições com sementes diferentes (2026-12-24 e 25);
// Bolso Fundo e Interrogatório só da última, porque mudaram. Fôlego Longo dá 0 aqui porque
// age na run (vidas), não na partida.
const V = {
  nove_ardente: [3.4, 5.3, 9.8], trinca_fatal: [4.2, 8.5, 10.6], ponta_de_faca: [3.0, 4.2, 6.6],
  mao_enxuta: [2.8, 5.7, 7.7], cinzas: [3.2, 3.8, 10.2], coracao_quente: [4.0, 7.5, 9.2],
  seguro_de_monte: [2.5, 5.8, 8.2], rede_de_seguranca: [2.7, 3.5, 6.4], revide: [3.2, 5.2, 7.9],
  troco: [3.3, 6.2, 7.8], folego_longo: [0.0, 0.0, 0.0], bolso_fundo: [4.1, 5.1, 6.5],
  dois_na_manga: [10.9, 9.7, 16.5], eco: [3.8, 6.9, 9.7], olho_magico: [2.2, 3.7, 7.6],
  troca_ousada: [5.2, 11.6, 15.3], avalanche: [5.5, 8.9, 12.6], sete_afiado: [2.6, 3.8, 6.0],
  gelo_fino: [3.8, 6.0, 8.2], rasteira: [4.9, 7.0, 8.4], xeque: [7.0, 8.4, 10.8],
  mao_do_ladrao: [2.5, 7.0, 8.8], interrogatorio: [4.6, 5.9, 7.6] };
const ganho = (o) => (V[o.id] ? V[o.id][o.nivel - 1] : 0) - (o.evoluir && V[o.id] ? V[o.id][o.evoluir - 1] : 0);
const ESCOLHAS = {
  // pela tabela V: a de maior ganho, ou pula se nenhuma ajuda
  valor: (opcoes) => { const ops = opcoes.map((o, i) => ({ o, i })).sort((a, b) => ganho(b.o) - ganho(a.o)); return ops.length && ganho(ops[0].o) > -0.5 ? ops[0].i : null; },
  // sempre a 1ª opção (o construtor mais simples)
  primeira: (opcoes) => (opcoes.length ? 0 : null)
};

/* As portas (Modo II): Fôlego se faltar vida; senão o naipe favorito do Apostador; depois o
   Cálice; depois outro naipe; a Elite só com as vidas cheias (e por último). */
function escolherPortaBot(r) {
  const ops = r.portas.opcoes;
  const favorito = r.apostador ? Mods.porId(r.apostador).naipe : null;
  const nota = (p) => {
    if (p.tipo === 'folego') return 5;
    if (p.tipo === 'naipe') return p.naipe === favorito ? 4 : 2;
    if (p.tipo === 'calice') return 3;
    if (p.tipo === 'elite') return r.vidas >= r.vidasMax ? 1 : -1;
    return 0;
  };
  let melhor = 0;
  ops.forEach((p, i) => { if (nota(p) > nota(ops[melhor])) melhor = i; });
  return melhor;
}

/* Os truques: antes de cada vez de "você" (bot construtor), usa o que a regra mandar.
     Fósforo: com o monte grande (8 cartas ou mais)
     Lixa: com 4 cartas ou mais na mão, queima a menor que não seja especial (2, 10, Coringa)
     Pinga, Jejum, Bola de Neve, Meia-volta (sem escolha): na 1ª vez dele
     Espelhinho e Isca: sem uso.
   Um truque que o motor recusa (ex.: sem próximo jogador) fica guardado. */
const MONTE_GRANDE = 8, MAO_GRANDE = 4;
const SEM_ESCOLHA = ['pinga', 'jejum', 'bola_de_neve', 'meia_volta'];
function usarTruquesBot(euId) {
  let primeira = true;
  return (S) => {
    const p = S.players[S.turnIdx];
    if (p.id !== euId || !p.truques || !p.truques.length) return;
    const usar = (acao) => p.truques.includes(acao.truque) && Core.apply(S, p.id, { type: 'USE_TRICK', ...acao }).ok;
    if (primeira) SEM_ESCOLHA.forEach(id => usar({ truque: id }));
    primeira = false;
    if (S.discard.length >= MONTE_GRANDE) usar({ truque: 'fosforo' });
    if (p.hand.length >= MAO_GRANDE && p.truques.includes('lixa')) {
      const r = S.rules;
      const especial = (c) => (c.isJoker && r.pjoker) || (c.val === 15 && r.p2) || (c.val === 10 && r.p10);
      const menor = p.hand.filter(c => !c.isJoker && !especial(c)).sort((a, b) => a.val - b.val)[0];
      if (menor) usar({ truque: 'lixa', cartaId: menor.id });
    }
  };
}

// Semente de cada run, a partir do número dela (a mesma lista no navegador e no Node)
const sementeDaRun = (k) => { let h = (k * 2654435761) >>> 0; return Array.from({ length: 32 }, (_, i) => '0123456789abcdef'[((h = (Math.imul(h ^ (h >>> 15), 2246822519) + i) >>> 0) >>> 7) & 15]).join(''); };

/* Runs inteiras. quais(k): quais das runs 0..runs-1 jogar (o Node reparte entre processos).
   modo: o perfil da run (um modo ainda em construção também serve aqui, para testar o que já existe).
   construtor: 'regra' (portas e truques pela regra acima), 'simples' (sempre a 1ª mesa, sem truques),
   'portas' (só as portas pela regra) ou 'truques' (só os truques pela regra).
   apostador: o Apostador de todas as runs (null: sorteado entre os liberados, como no jogo).
   semear: o sorteio dos bots (Math.random) recomeça com a semente de cada run (padrão: sim).
   coletar: guarda um registro por partida em res.registros (origem: campos a mais do registro,
   por exemplo a etiqueta e o commit).
   Devolve os números crus (juntar() soma partes; resumir() faz as porcentagens). */
function simularRuns({ runs = 64, limite = 30, persona = 'medium', escolha = 'valor', regras = CASA, quais = () => true, maxAcoes = 4000, modo = 'trilha', construtor = 'regra', semear = true, coletar = false, origem = {}, buildInicial = null, apostador = null } = {}) {
  const escolher = ESCOLHAS[escolha];
  const portasPelaRegra = construtor === 'regra' || construtor === 'portas';
  const truquesPelaRegra = construtor === 'regra' || construtor === 'truques';
  const res = { runs: 0, alcancada: [], porBoss: {}, porPartida: {}, erros: 0, ...(coletar ? { registros: [] } : {}) };
  const random = Math.random;
  for (let k = 0; k < runs; k++) {
    if (!quais(k)) continue;
    if (semear) Math.random = sorteioComSemente(sementeDoSorteio(k));
    // modo pronto: a run de verdade (com o Apostador sorteado pela semente); em construção: o perfil por cima da Trilha
    let r = Escalada.MODOS[modo].implementado
      ? Escalada.novaRun({ modo, estilo: 'casa', regras, semente: sementeDaRun(k + 1001), apostador })
      : { ...Escalada.novaRun({ estilo: 'casa', regras, semente: sementeDaRun(k + 1001) }), modo };
    // buildInicial { id: nível }: a run já começa com essas melhorias (medir pela run o que age
    // fora da partida, como o Fôlego Longo; as mesmas sementes, então compare com a run sem ela)
    if (buildInicial) r = aplicarBonusDeVida({ ...r, build: { ...r.build, ...buildInicial } });
    while (!r.fim && r.partida <= limite) {
      const m = Escalada.montarPartida(r, { euComoBot: true, personaEu: persona });
      const p = jogarSoBots(m, maxAcoes, truquesPelaRegra ? usarTruquesBot('eu') : null, coletar);
      if (coletar) res.registros.push(registroDaPartida({ origem: { ...origem, modo, construtor, persona, run: k, sementeRun: r.semente, sementeSorteio: semear ? sementeDoSorteio(k) : null }, m, r, p }));
      if (!p.fim || p.recusas) { res.erros++; break; }
      const N = r.partida;
      r = Escalada.resultado(r, { escapeOrder: p.S.escapeOrder, loserId: p.S.loserId, limpa: !!(p.S.vitoriaLimpa && p.S.vitoriaLimpa.eu), truquesUsados: (p.S.players.find(x => x.id === 'eu').truquesUsados || []).slice() });
      const v = r.historico[r.historico.length - 1].venceu;
      (res.porPartida[N] = res.porPartida[N] || [0, 0])[0]++; if (v) res.porPartida[N][1]++;
      if (m.boss) { (res.porBoss[m.boss.id] = res.porBoss[m.boss.id] || [0, 0])[0]++; if (v) res.porBoss[m.boss.id][1]++; }
      if (r.oferta) r = Escalada.escolherMelhoria(r, escolher(r.oferta.opcoes));
      if (r.ofertaReliquias) r = Escalada.escolherReliquia(r, r.ofertaReliquias.opcoes.length ? 0 : null);
      if (r.portas) r = Escalada.escolherPorta(r, portasPelaRegra ? escolherPortaBot(r) : 0);
    }
    res.runs++;
    res.alcancada.push(r.fim ? r.partida : limite + 1);
  }
  Math.random = random;
  return res;
}
// Junta os resultados de várias partes (processos)
function juntar(partes) {
  const soma = (campo) => { const o = {}; partes.forEach(p => Object.entries(p[campo]).forEach(([k, [t, v]]) => { o[k] = o[k] || [0, 0]; o[k][0] += t; o[k][1] += v; })); return o; };
  const registros = partes.some(p => p.registros) ? { registros: partes.flatMap(p => p.registros || []).sort((a, b) => a.origem.run - b.origem.run || a.origem.partida - b.origem.partida) } : {};
  return { runs: partes.reduce((s, p) => s + p.runs, 0), alcancada: partes.flatMap(p => p.alcancada), porBoss: soma('porBoss'), porPartida: soma('porPartida'), erros: partes.reduce((s, p) => s + p.erros, 0), ...registros };
}
// % de runs que chegam ao limite, vitórias por faixa de partidas e por boss, onde as runs morrem
function resumir(res, limite = 30) {
  const al = res.alcancada.slice().sort((a, b) => a - b);
  const pp = res.porPartida;
  const faixa = (i, j) => { let t = 0, v = 0; for (let k = i; k <= j; k++) if (k % 5 && pp[k]) { t += pp[k][0]; v += pp[k][1]; } return t ? Math.round(100 * v / t) + '%' : '-'; };
  const mortes = {}; al.forEach(x => { if (x <= limite) mortes[x] = (mortes[x] || 0) + 1; });
  return {
    runs: al.length, erros: res.erros,
    noLimite: Math.round(100 * al.filter(x => x > limite).length / (al.length || 1)) + '%',
    comuns: { '1-9': faixa(1, 9), '11-19': faixa(11, 19), '21-29': faixa(21, 29) },
    bosses: Object.fromEntries(Object.entries(res.porBoss).map(([k, [t, v]]) => [k, Math.round(100 * v / t) + '%'])), mortes
  };
}

/* ---- Balanceamento de um item (spec, seção 12) --------------------------------------------
   Taxa de "não ser o último" de "você" (bot do nível persona) na partida `partida` da curva,
   sem nada e com cada melhoria do andar 1 em cada nível (ou cada relíquia, com
   familia: 'reliquia'). As mesmas n sementes valem para todas as condições: a diferença para
   a linha "base" mede o efeito do item, não a sorte. */
/* O valor de cada melhoria e nível (ou de cada relíquia): a taxa de "não ser o último" na
   partida N, com e sem ela, contra 2 bots daquela partida. Cada condição joga as mesmas n
   partidas (k = 0..n-1): as mesmas cartas e o mesmo sorteio dos bots, então a diferença
   (delta, em pontos percentuais) vem da melhoria, não da sorte.
   modo: as melhorias que o modo sorteia (a Encosta inclui o andar 2). Sem Apostador nem truques,
   para isolar a melhoria. quais(i): quais condições jogar (o Node reparte entre processos).
   coletar: um registro por partida em registros (veja a coleta, acima).
   semente0: a 1ª semente; outro número dá outras partidas (confirmação independente). */
function condicoesDoBalanco({ familia = 'melhoria', ids = null, regras = CASA, modo = 'trilha', variantes = null, niveis = [1, 2, 3] } = {}) {
  const andares = Escalada.MODOS[modo].andares;
  const conds = [{ id: 'base', build: {}, rel: [] }];
  // EXPERIMENTO (redesenho do T): variantes = ['avalanche@A4', ...] → condição 'avalanche@A4:1' com a chave EXPERIMENTO_T
  if (variantes) {
    variantes.forEach(v => { const [id, va] = v.split('@'); const ids = id.split('+'); // 'a+b@x': combinação de poderes, todos no nível L
      niveis.forEach(L => conds.push({ id: v + ':' + L, build: Object.fromEntries(ids.map(i => [i, L])), rel: [], exp: va ? Object.fromEntries(ids.map(i => [i, va])) : null })); });
    return conds;
  }
  Mods.REGISTRO.filter(x => x.familia === familia && (familia !== 'melhoria' || andares.includes(x.andar))
    && Mods.compativel(x, regras) && (!ids || ids.includes(x.id))).forEach(x => {
    if (familia === 'melhoria') [1, 2, 3].forEach(L => conds.push({ id: x.id + ':' + L, build: { [x.id]: L }, rel: [] }));
    else conds.push({ id: x.id, build: {}, rel: [x.id] });
  });
  return conds;
}
function balanco({ partida = 7, persona = 'medium', n = 200, familia = 'melhoria', ids = null, regras = CASA, modo = 'trilha', semear = true, quais = () => true, coletar = false, origem = {}, variantes = null, niveis = [1, 2, 3], semente0 = 9001 } = {}) {
  const conds = condicoesDoBalanco({ familia, ids, regras, modo, variantes, niveis });
  const random = Math.random;
  const registros = [];
  const linhas = conds.map((c, i) => {
    if (!quais(i)) return null;
    globalThis.EXPERIMENTO_T = c.exp || null;
    globalThis.CONTA_EXP = 0; // disparos do poder em experimento
    let n2 = 0, venceu = 0, primeiro = 0, cada = ''; // cada: o resultado da partida k (1 venceu, 0 perdeu, - erro)
    for (let k = 0; k < n; k++) {
      if (semear) Math.random = sorteioComSemente(sementeDoSorteio(k + semente0));
      const r0 = Escalada.novaRun({ modo, estilo: 'casa', regras, semente: sementeDaRun(k + semente0) });
      const r = { ...r0, partida, build: c.build, reliquias: c.rel, apostador: null, truques: [], porta: null };
      const m = Escalada.montarPartida(r, { euComoBot: true, personaEu: persona });
      const p = jogarSoBots(m, 4000, null, coletar);
      if (coletar) registros.push(registroDaPartida({ origem: { ...origem, tipo: 'balanco', condicao: c.id, modo, persona, run: k, sementeRun: r.semente, sementeSorteio: semear ? sementeDoSorteio(k + semente0) : null }, m, r, p }));
      if (p.recusas || !p.fim) { cada += '-'; continue; }
      n2++;
      if (p.S.loserId !== 'eu') venceu++;
      cada += p.S.loserId !== 'eu' ? '1' : '0';
      if (p.S.escapeOrder[0] === 'eu') primeiro++;
    }
    return { id: c.id, n: n2, venceu: +(100 * venceu / n2).toFixed(1), primeiro: +(100 * primeiro / n2).toFixed(1), cada, ...(c.exp ? { disparos: +((globalThis.CONTA_EXP || 0) / n).toFixed(2) } : {}) };
  });
  Math.random = random;
  globalThis.EXPERIMENTO_T = null;
  const feitas = linhas.filter(Boolean);
  const base = feitas.find(l => l.id === 'base');
  if (base) feitas.forEach(l => { l.delta = +(l.venceu - base.venceu).toFixed(1); });
  return coletar ? { linhas: feitas, registros } : feitas;
}

export { CASA, V, ESCOLHAS, jogarSoBots, sementeDaRun, simularRuns, juntar, resumir, balanco, condicoesDoBalanco, assinatura, FORMATO_COLETA };
