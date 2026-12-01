// node tests/node/simular.mjs [runs=64] [limite=30] [processos=8]
// Runs inteiras do modo Escalada jogadas só por bots: "você" é um bot médio que escolhe as
// melhorias pela tabela de valor medido (V). Serve para balancear (curva, ofertas, poderes).
// Resultado: % de runs que chegam ao limite, vitórias por faixa de partidas e por boss, mortes.
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { carregarNucleo } from './comum.mjs';

const [NR = 64, CAP = 30, NP = 8] = process.argv.slice(2).map(Number);
const CASA = { decks: 1, jokers: 1, p2: true, draw2: 1, p7: true, p10: true, after10: 'next', pjoker: true,
  multijoker: 'once', p48: true, mode48: 'sequence', burn48: false, count48: 8, bigPile: null };
// Pontos de vitória a mais que a base, por melhoria e nível (medidos no diário, A5 e C1)
const V = { nove_ardente: [0.2, 2.8, 2.2], trinca_fatal: [1.7, 6.9, 6.0], ponta_de_faca: [-1.8, 0.3, 0.8],
  coracao_quente: [1.2, 3.0, 2.8], seguro_de_monte: [1.3, -1.1, 0.4], rede_de_seguranca: [4.2, 4.5, 4.2],
  bolso_fundo: [2.3, 2.6, 4.4], dois_na_manga: [10, 11.9, 18], olho_magico: [1.7, 3.8, 4.5],
  sete_afiado: [1.2, 1.6, 1.4], gelo_fino: [4.2, 5.8, 11.7], rasteira: [-1.0, -0.8, 0.9],
  eco: [7.0, 5.1, 10.1], xeque: [6.0, 9.5, 12.0], revide: [5.5, 8.0, 10.8] };
const ganho = (o) => (V[o.id] ? V[o.id][o.nivel - 1] : 0) - (o.evoluir && V[o.id] ? V[o.id][o.evoluir - 1] : 0);
const semente = k => { let h = (k * 2654435761) >>> 0; return Array.from({ length: 32 }, (_, i) => '0123456789abcdef'[((h = (Math.imul(h ^ (h >>> 15), 2246822519) + i) >>> 0) >>> 7) & 15]).join(''); };

if (process.env.SIM_TRABALHO) { // processo filho: joga as runs k ≡ w (mod NP)
  const { Core, AIEngine, Escalada } = await carregarNucleo();
  const [w] = process.env.SIM_TRABALHO.split(',').map(Number);
  const jogar = (m) => {
    const S = Core.deal(m).state;
    S.players.forEach((p, i) => AIEngine.performInitialSwap(S, i));
    Core.startIfReady(S);
    let g = 0; while (S.phase === 'SPEED_TIE' && g++ < 10) Core.speedWin(S, S.tieContext.candidates[0]);
    let a = 0;
    while (S.phase === 'PLAY' && a++ < 4000) { const ac = AIEngine.decideTurnAction(S, S.turnIdx); if (!ac || !Core.apply(S, S.players[S.turnIdx].id, ac).ok) return null; }
    return S.phase === 'GAMEOVER' ? S : null;
  };
  const res = { alcancada: [], porBoss: {}, porPartida: {}, erros: 0 };
  for (let k = w; k < NR; k += NP) {
    let r = Escalada.novaRun({ modo: 'trilha', estilo: 'casa', regras: CASA, semente: semente(k + 1001) });
    while (!r.fim && r.partida <= CAP) {
      const m = Escalada.montarPartida(r, { euComoBot: true, personaEu: 'medium' });
      const S = jogar(m); if (!S) { res.erros++; break; }
      const N = r.partida;
      r = Escalada.resultado(r, { escapeOrder: S.escapeOrder, loserId: S.loserId, limpa: !!(S.vitoriaLimpa && S.vitoriaLimpa.eu) });
      const v = r.historico[r.historico.length - 1].venceu;
      (res.porPartida[N] = res.porPartida[N] || [0, 0])[0]++; if (v) res.porPartida[N][1]++;
      if (m.boss) { (res.porBoss[m.boss.id] = res.porBoss[m.boss.id] || [0, 0])[0]++; if (v) res.porBoss[m.boss.id][1]++; }
      if (r.oferta) { const ops = r.oferta.opcoes.map((o, i) => ({ o, i })).sort((a, b) => ganho(b.o) - ganho(a.o)); r = Escalada.escolherMelhoria(r, ops.length && ganho(ops[0].o) > -0.5 ? ops[0].i : null); }
      if (r.ofertaReliquias) r = Escalada.escolherReliquia(r, r.ofertaReliquias.opcoes.length ? 0 : null);
    }
    res.alcancada.push(r.fim ? r.partida : CAP + 1);
  }
  process.send(res);
} else { // processo principal: reparte e junta
  const eu = fileURLToPath(import.meta.url);
  const partes = await Promise.all(Array.from({ length: NP }, (_, w) => new Promise((ok, erro) => {
    const f = fork(eu, process.argv.slice(2), { env: { ...process.env, SIM_TRABALHO: String(w) } });
    f.on('message', ok); f.on('error', erro);
  })));
  const al = partes.flatMap(p => p.alcancada).sort((a, b) => a - b);
  const soma = (campo) => { const o = {}; partes.forEach(p => Object.entries(p[campo]).forEach(([k, [t, v]]) => { o[k] = o[k] || [0, 0]; o[k][0] += t; o[k][1] += v; })); return o; };
  const pp = soma('porPartida'), pb = soma('porBoss');
  const faixa = (i, j) => { let t = 0, v = 0; for (let k = i; k <= j; k++) if (k % 5 && pp[k]) { t += pp[k][0]; v += pp[k][1]; } return t ? Math.round(100 * v / t) + '%' : '-'; };
  const mortes = {}; al.forEach(x => { if (x <= CAP) mortes[x] = (mortes[x] || 0) + 1; });
  console.log(JSON.stringify({
    runs: al.length, erros: partes.reduce((s, p) => s + p.erros, 0),
    noLimite: Math.round(100 * al.filter(x => x > CAP).length / al.length) + '%',
    comuns: { '1-9': faixa(1, 9), '11-19': faixa(11, 19), '21-29': faixa(21, 29) },
    bosses: Object.fromEntries(Object.entries(pb).map(([k, [t, v]]) => [k, Math.round(100 * v / t) + '%'])), mortes
  }, null, 1));
}
