// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

/* ==========================================================================
   A RUN DO MODO ESCALADA (pura, sem tela)
   Spec: docs/modo-escalada-mvp.md, seções 0, 1, 2, 4.0, 4.2, 4.3 e 8.1.
   Este arquivo é o roteiro da run: começar, montar a partida, aplicar o resultado.
   Cada sistema mora no seu arquivo em run/, e o perfil do modo diz quais valem:
     run/modos.js     os modos como perfis de sistemas (a tabela "Sistema × modo")
     run/base.js      sub-sementes, calendário (boss, ciclo), poder e pressão
     run/build.js     o que a build dá: poderes da partida (com a afinidade) e vidas a mais
     run/inimigos.js  curva, bosses e a mesa dos bots
     run/ofertas.js   a oferta de melhorias (1 entre 3)
     run/portas.js    a escolha da próxima mesa (Modo II: as portas)
     run/truques.js   os truques guardados, os que caem e os gastos
     run/apostadores.js o Apostador da run (Modo II em diante)
     run/pos-boss.js  as relíquias depois do boss
     run/recorde.js   recorde, modos liberados e a run salva
   Toda escolha sorteada usa uma sub-semente da run: a mesma semente e as mesmas
   escolhas dão a mesma run inteira.
   Onde mexer: pontos e vidas de cada resultado (resultado) e os baralhos (regrasDaPartida).
   Um modo novo: guias/nova-subida-escalada.md.
   ========================================================================== */

import { Rng } from '../sorteio.js';
import { Mods } from '../modificadores.js';
import { MODOS, ORDEM_MODOS, SISTEMAS, faltando, perfilJogavel } from './run/modos.js';
import { VERSAO, VIDAS, subSemente, rngDe, ehBoss, ciclo, PODER_LIVRE, poder, pressao, clonar } from './run/base.js';
import { BOSS_ORDEM, COPIA_DESDE, bossesCompativeis, primeirosBosses, bossDaPartida, curva, montarInimigos } from './run/inimigos.js';
import { TABELA_RARIDADE, elegiveis, sortearOferta, ofertaCalice, juntoDoCalice, escolherMelhoria, selosDaOferta, faltamParaObjetivo, ajudaObjetivo } from './run/ofertas.js';
import { sortearPortas, situacaoDaPorta, escolherPorta } from './run/portas.js';
import { ganharTruque, gastarTruques } from './run/truques.js';
import { melhoriasIniciais, apostadoresLiberados, aplicarApostador } from './run/apostadores.js';
import { sortearReliquias, escolherReliquia } from './run/pos-boss.js';
import { metaVazia, registrarFim, modosLiberados, chaveRun, CHAVE_META, validarRun } from './run/recorde.js';
import { modsDaPartida, tDaRun, raridadeAMais } from './run/build.js';

const BONUS_LIMPA = 2;

/* ---- Run ---------------------------------------------------------------------- */
// apostador, melhoriaInicial: a escolha da nova run nos modos com Apostadores (sem escolha, a semente decide)
function novaRun({ modo = ORDEM_MODOS[0], estilo, regras, semente, nome = 'Você', agora = 0, apostador = null, melhoriaInicial = null }) {
  perfilJogavel(modo);
  const r = {
    versao: VERSAO, modo, estilo: estilo || 'personalizado', regras: { ...regras },
    semente: Rng.isSeed(semente) ? semente : Rng.newSeed(), nome,
    partida: 1, tentativa: 1, vidas: VIDAS, vidasMax: VIDAS, pontos: 0,
    build: {}, reliquias: [], bossesVencidos: 0, bossMaisAlto: 0,
    oferta: null, ofertaReliquias: null, fim: false, iniciadaEm: agora, historico: []
  };
  return aplicarApostador(r, { apostador, melhoriaInicial });
}

/* Partida atual montada para o motor: lugares (você + bots) e a config da Escalada.
   euId: o id do seu lugar na mesa (no jogo, o do aparelho; nos testes, 'eu').
   euComoBot: nas simulações, "você" também é um bot (o "bot construtor"). */
function montarPartida(run, { euId = 'eu', euComoBot = false, personaEu = 'hard', avatarEu = null } = {}) {
  const N = run.partida;
  const rng = rngDe(run, `partida:${N}:${run.tentativa}`);
  const eu = { id: euId, name: run.nome, type: euComoBot ? 'bot' : 'human', persona: euComoBot ? personaEu : null, avatar: avatarEu };
  const bots = montarInimigos(run, rng, euId);
  return {
    rules: regrasDaPartida(run, N), slots: [eu, ...bots.slots], seed: subSemente(run.semente, `mesa:${N}:${run.tentativa}`),
    mode: 'escalada',
    escalada: { jogadores: { [euId]: { mods: modsDaPartida(run), ...(tDaRun(run) ? { T: tDaRun(run) } : {}), ...(run.truques && run.truques.length ? { truques: run.truques.slice() } : {}) }, ...bots.jogadores }, boss: bots.boss, ...(bots.elite ? { elite: bots.elite } : {}), ...(MODOS[run.modo].vulneravel ? { vulneravel: true } : {}), ...(MODOS[run.modo].intencao ? { intencao: true } : {}) },
    boss: bots.boss, ...(bots.elite ? { elite: bots.elite } : {}), partida: N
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

// Recupera n vidas até o máximo; acima do máximo (a vida extra do Seu Amparo), nunca tira
const curar = (r, n) => Math.max(r.vidas, Math.min(r.vidasMax, r.vidas + n));

/* A recompensa de uma partida comum vencida: a da porta escolhida para ela (Modo II) ou, sem
   porta, a oferta aberta. Muda r; devolve o que anotar no histórico. */
function recompensa(r, porta, bonus) {
  if (porta && porta.tipo === 'folego') { r.vidas = curar(r, 1); return { mesaDoFolego: true }; }
  if (porta && porta.tipo === 'calice') r.oferta = ofertaCalice(r, bonus);
  else {
    const naipe = porta && porta.tipo === 'naipe' ? porta.naipe : null;
    const como = { ...bonus, mais: (porta && porta.tipo === 'elite' ? 1 : 0) + raridadeAMais(r), tipo: porta && porta.tipo === 'elite' ? 'elite' : null };
    r.oferta = sortearOferta(r, { ...como, naipe });
    // A mesa de um naipe já todo no III (a recompensa anterior levou a última): qualquer naipe
    if (naipe && !r.oferta.opcoes.length) r.oferta = { ...sortearOferta(r, como), semDoNaipe: naipe };
  }
  return {};
}

/* Resultado da partida (a partir do estado final do motor: escapeOrder e loserId).
   - Partida comum: ser o último custa 1 vida; senão, +1 ponto (+1 se escapou em 1º)
     e a recompensa (a da porta, no Modo II; senão uma oferta de melhoria). A run segue para
     a próxima partida; no Modo II, depois de vencer, vêm as portas da próxima (se for comum).
   - Boss: vence quem escapa antes do boss (+3 pontos, recupera 1 vida, oferta de
     relíquias). Se o boss escapar antes, perde 1 vida e enfrenta o mesmo boss de novo.
   - Sem vidas, a run acaba. */
// limpa: vitória limpa (você escapou sem que ninguém mais tenha tirado uma carta da própria
// mesa; o motor marca em state.vitoriaLimpa[id]). Dá +2 pontos e recompensa melhor.
// truquesUsados: os truques que você usou na partida (saem da run)
function resultado(run, { escapeOrder = [], loserId = null, limpa = false, truquesUsados = [] }, euId = 'eu') {
  const r = clonar(run);
  const N = r.partida;
  gastarTruques(r, truquesUsados);
  const posEu = escapeOrder.indexOf(euId);
  const primeiro = escapeOrder[0] === euId;
  limpa = !!limpa && primeiro;
  const registro = { partida: N, tentativa: r.tentativa, posicao: posEu === -1 ? null : posEu + 1, ultimo: loserId === euId, limpa };
  const porta = r.porta || null; // a porta escolhida para esta partida (Modo II)
  delete r.porta;
  if (porta) registro.porta = porta;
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
      // Fôlego Longo: vencer o boss de primeira (sem ter perdido vida nele) recupera +1 vida a mais
      const extra = modsDaPartida(r).folego_longo && r.tentativa === 1 ? 1 : 0;
      r.vidas = curar(r, 1 + extra);
      r.ofertaReliquias = sortearReliquias(r, N, { limpa });
      r.tentativa = 1;
      const truque = ganharTruque(r, N);
      if (truque) registro.truque = truque;
    } else {
      r.vidas -= 1;
      r.tentativa += 1;
    }
  } else {
    registro.venceu = loserId !== euId;
    if (loserId === euId) r.vidas -= 1;
    else {
      r.pontos += 1 + (primeiro ? 1 : 0) + (limpa ? BONUS_LIMPA : 0);
      // Fôlego Longo II e III: escapar em 1º tem 25% de chance de recuperar 1 vida
      if (primeiro && (modsDaPartida(r).folego_longo || 0) >= 2 && r.vidas < r.vidasMax && rngDe(r, `folego:${N}`).next() < 0.25) {
        r.vidas += 1;
        registro.folego = true;
      }
      Object.assign(registro, recompensa(r, porta, { primeiro, limpa }));
      const truque = ganharTruque(r, N, { garantido: !!(porta && porta.tipo === 'elite') }); // a Elite garante um
      if (truque) registro.truque = truque;
    }
    r.partida += 1;
    r.tentativa = 1;
    // Modo II: venceu → as mesas da próxima partida (a partida de boss não tem porta)
    if (registro.venceu && MODOS[r.modo].escolhaDeMesa === 'portas' && !ehBoss(r.partida)) {
      const portas = sortearPortas(r, r.partida, porta);
      if (portas) r.portas = portas;
    }
  }
  r.historico.push(registro);
  if (r.vidas <= 0) {
    r.vidas = 0;
    r.fim = true;
    r.oferta = null;
    r.ofertaReliquias = null;
    delete r.portas;
  }
  return r;
}

const Escalada = {
  VERSAO, VIDAS, MODOS, ORDEM_MODOS, SISTEMAS, faltando, BOSS_ORDEM, TABELA_RARIDADE, COPIA_DESDE, PODER_LIVRE, poder, pressao,
  subSemente, ehBoss, ciclo, curva, bossDaPartida, bossesCompativeis, primeirosBosses,
  novaRun, montarPartida, modsDaPartida, regrasDaPartida, resultado, sortearOferta, ofertaCalice, juntoDoCalice, selosDaOferta, faltamParaObjetivo, ajudaObjetivo, escolherMelhoria, sortearReliquias, escolherReliquia,
  sortearPortas, situacaoDaPorta, escolherPorta, melhoriasIniciais, apostadoresLiberados, aplicarApostador,
  elegiveis, metaVazia, registrarFim, modosLiberados, chaveRun, CHAVE_META, validarRun
};

export { Escalada };
