// Consumo de uma partida: quanto trabalho o celular faz por segundo enquanto os bots jogam.
// Uso (no container do Playwright, como o design.sh): sh tests/ferramentas/webkit/consumo.sh
//   SEGUNDOS=30 (padrão)  LENTIDAO=4 (processador 4× mais lento, como um celular)
// Mede no Chromium (as métricas do DevTools): tempo de script, de estilo, de layout e total
// de tarefas por segundo, quadros desenhados e as animações rodando a cada segundo (quais).
// Sem som (SoundEngine.silenciar). Para comparar antes e depois de um corte.
import { chromium, devices } from 'playwright';

const BASE = process.env.BASE || 'http://localhost:8765/';
const SEG = +(process.env.SEGUNDOS || 30);
const LENTIDAO = +(process.env.LENTIDAO || 4);

const nav = await chromium.launch();
const ctx = await nav.newContext({ ...devices['Pixel 7'] });
const page = await ctx.newPage();
await page.goto(BASE, { waitUntil: 'load' });
await page.waitForFunction(() => window.SoundEngine && document.getElementById('btn-start-match'));
// Só bots (você assiste), 4 lugares, sorteio fixo: o mesmo jogo a cada medida
const comecar = () => page.evaluate(() => {
  SoundEngine.silenciar();
  garantirModoLocal();
  while (lobbySlots.length < 4) lobbySlots.push({ id: 'bot_c' + lobbySlots.length, name: 'Bot', type: 'bot', persona: 'normal' });
  startNewMatch(false, 'sim', { seed: 12345 });
});
await comecar();
await page.waitForFunction(() => typeof G !== 'undefined' && G && G.phase === 'PLAY', null, { timeout: 20000 });
await page.waitForTimeout(1500);

const cdp = await ctx.newCDPSession(page);
await cdp.send('Performance.enable');
await cdp.send('Emulation.setCPUThrottlingRate', { rate: LENTIDAO });
const ler = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m => [m.name, m.value]));
// quadros: conta os rAF (um por quadro desenhado)
await page.evaluate(() => { window.__q = 0; const f = () => { window.__q++; requestAnimationFrame(f); }; requestAnimationFrame(f); });
const a = await ler();
const anims = {};
let partidas = 0;
for (let s = 0; s < SEG; s++) {
  await page.waitForTimeout(1000);
  const v = await page.evaluate(() => document.getAnimations().filter(x => x.playState === 'running').map(x => x.animationName || x.constructor.name));
  v.forEach(n => { anims[n] = (anims[n] || 0) + 1; });
  // partida acabou: começa outra igual
  if (await page.evaluate(() => !G || (G.phase !== 'PLAY' && G.phase !== 'SWAP'))) { partidas++; await comecar(); }
}
const b = await ler();
const quadros = await page.evaluate(() => window.__q);
const ms = (k) => +(((b[k] - a[k]) * 1000) / SEG).toFixed(1);
const res = {
  segundos: SEG, lentidao: LENTIDAO,
  porSegundo_ms: { tarefas: ms('TaskDuration'), script: ms('ScriptDuration'), estilo: ms('RecalcStyleDuration'), layout: ms('LayoutDuration') },
  ocupado_pct: +(((b.TaskDuration - a.TaskDuration) / SEG) * 100).toFixed(1),
  quadrosPorSegundo: +(quadros / SEG).toFixed(1),
  layoutsPorSegundo: +((b.LayoutCount - a.LayoutCount) / SEG).toFixed(1),
  estilosPorSegundo: +((b.RecalcStyleCount - a.RecalcStyleCount) / SEG).toFixed(1),
  animacoes: Object.fromEntries(Object.entries(anims).sort((x, y) => y[1] - x[1]).map(([k, n]) => [k, +(n / SEG).toFixed(2)])),
  partidasNovas: partidas
};
console.log(JSON.stringify(res, null, 1));
await nav.close();
