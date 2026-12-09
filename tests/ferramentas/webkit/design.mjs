// tests/ferramentas/webkit/design.mjs · OS TESTES DE DESIGN, LOCAIS E COM SAÍDA CURTA
// Ferramenta de teste, fora do jogo. Roda dentro do container do Playwright (design.sh), sem
// abrir o navegador do painel: barato em tokens, porque só imprime as falhas e um resumo.
// Junta três conferências:
//   cenas      as cenas de tests/cenas.js (?cena=nome) em perfis de iPhone (window.CENA)
//   layout     tests/layout-test.js: __lobby() e __run() em vários tamanhos de tela
//   regressao  tests/regressao.js: Regressao.compare() nos tamanhos com referência gravada
// Capturas de tela vão para resultados/ (fora do git): só das falhas, ou das cenas pedidas em
// FOTOS=cena,cena (para olhar uma tela de propósito, abrindo só aquele arquivo).
// Uso: sh tests/ferramentas/webkit/design.sh [cenas|layout|regressao|tudo] (padrão: tudo)
//   CENAS=oferta-camadas,arvores   só essas cenas
//   PERFIS="iPhone 13"             perfis de iPhone das cenas (padrão: iPhone 13 e iPhone SE)
//   MOTOR=chromium                 outro motor (padrão: webkit, o do Safari)
//   VERBOSO=1                      uma linha por conferência, também as que passaram
import { webkit, chromium, devices } from 'playwright';
import { mkdirSync } from 'node:fs';

const BASE = process.env.BASE || 'http://localhost:8765/';
const MOTOR = process.env.MOTOR === 'chromium' ? chromium : webkit;
const PERFIS = (process.env.PERFIS || 'iPhone 13,iPhone SE (3rd gen)').split(',');
const CENAS = process.env.CENAS ? process.env.CENAS.split(',') : null;
const FOTOS = process.env.FOTOS ? process.env.FOTOS.split(',') : [];
const VERBOSO = process.env.VERBOSO === '1';
const QUAL = process.argv[2] || 'tudo';
const LIMITE_MS = 25000;
// Tamanhos do layout (os do redesenho) e os que têm referência da regressão
const TAMANHOS = [[320, 568], [375, 667], [390, 844], [430, 932], [768, 1024], [844, 390], [1024, 768], [1440, 900]];
const COM_REFERENCIA = [[390, 844], [844, 390]];
mkdirSync('resultados', { recursive: true });

const linhas = [];   // falhas (e, com VERBOSO, tudo)
const resumo = {};
const anota = (ok, txt) => { if (!ok || VERBOSO) linhas.push(`${ok ? '✔' : '✘'} ${txt}`); };
const nomeArq = (a, b) => `resultados/${a.replace(/[^\w]+/g, '-')}__${b.replace(/[^\w]+/g, '-')}.png`;

function vigiarErros(page) {
  const erros = [];
  page.on('pageerror', e => erros.push('erro: ' + (e.message || String(e))));
  page.on('console', m => { if (m.type() === 'error' && !/favicon/.test(m.text())) erros.push('console: ' + m.text()); });
  return erros;
}

async function cenas(browser) {
  const pag0 = await (await browser.newContext()).newPage();
  await pag0.goto(BASE + '?cena=troca-mao');
  await pag0.waitForFunction(() => window.Cenas, null, { timeout: LIMITE_MS });
  const todas = await pag0.evaluate(() => self.Cenas.lista().map(c => c.nome));
  const lista = CENAS ? todas.filter(n => CENAS.includes(n)) : todas;
  if (CENAS) CENAS.filter(n => !todas.includes(n)).forEach(n => anota(false, `cena desconhecida: ${n}`));
  let total = 0, falhas = 0;
  for (const perfil of PERFIS) {
    if (!devices[perfil]) { anota(false, `perfil desconhecido: ${perfil}`); falhas++; continue; }
    const ctx = await browser.newContext({ ...devices[perfil] });
    for (const cena of lista) {
      const page = await ctx.newPage();
      const erros = vigiarErros(page);
      let res;
      try {
        await page.goto(`${BASE}?cena=${cena}&t=${Date.now()}`);
        await page.waitForFunction(() => window.CENA, null, { timeout: LIMITE_MS });
        res = await page.evaluate(() => window.CENA);
      } catch (e) {
        res = { ok: false, resultados: [{ confere: 'abrir', ok: false, motivo: e.message.split('\n')[0] }] };
      }
      await page.waitForTimeout(200); // erros que chegam logo depois da conferência
      const motivos = (res.resultados || []).filter(x => !x.ok).map(x => `${x.confere}: ${x.motivo}`).concat(erros);
      const ok = !!res.ok && !erros.length;
      total++; if (!ok) falhas++;
      let foto = '';
      if (!ok || FOTOS.includes(cena)) {
        foto = nomeArq(perfil, cena);
        await page.evaluate(() => { const s = document.getElementById('cena-selo'); if (s) s.remove(); }).catch(() => {});
        // caret 'initial': sem isso o Playwright injeta um <style> que a CSP do jogo recusa
        await page.screenshot({ path: foto, caret: 'initial' }).catch(() => { foto = ''; });
      }
      anota(ok, `cena ${perfil} · ${cena}${ok ? '' : ' → ' + motivos.join(' | ').slice(0, 300)}${foto ? ` [${foto}]` : ''}`);
      await page.close();
    }
    await ctx.close();
  }
  resumo.cenas = { total, falhas };
}

// Abre o jogo num tamanho e carrega os scripts de teste (mesma origem: a CSP deixa)
async function abrirComTestes(browser, w, h, scripts) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 900, isMobile: false });
  const page = await ctx.newPage();
  const erros = vigiarErros(page);
  await page.goto(`${BASE}?t=${Date.now()}`);
  await page.waitForFunction(() => typeof window.showView === 'function' && document.getElementById('btn-start-match'), null, { timeout: LIMITE_MS });
  for (const s of scripts) await page.addScriptTag({ url: BASE + s });
  await page.waitForFunction(() => typeof window.__start === 'function', null, { timeout: LIMITE_MS });
  return { ctx, page, erros };
}

async function layout(browser) {
  let total = 0, falhas = 0;
  for (const [w, h] of TAMANHOS) {
    const { ctx, page, erros } = await abrirComTestes(browser, w, h, ['tests/layout-test.js']);
    try {
      // __lobby() devolve um texto ("home: OK | invite: OK ..."); __run(), uma lista
      const emLista = (x) => (Array.isArray(x) ? x : String(x).split(' | '));
      const saidas = [...emLista(await page.evaluate(() => __lobby())), ...emLista(await page.evaluate(() => __run()))];
      for (const s of saidas) { const ok = /: OK$/.test(s); total++; if (!ok) falhas++; anota(ok, `layout ${w}x${h} · ${s}`); }
    } catch (e) { total++; falhas++; anota(false, `layout ${w}x${h} · não rodou: ${e.message.split('\n')[0]}`); }
    if (erros.length) { falhas++; anota(false, `layout ${w}x${h} · ${erros.slice(0, 3).join(' | ')}`); }
    await ctx.close();
  }
  resumo.layout = { total, falhas };
}

async function regressao(browser) {
  let total = 0, falhas = 0;
  for (const [w, h] of COM_REFERENCIA) {
    const { ctx, page, erros } = await abrirComTestes(browser, w, h, ['tests/layout-test.js', 'tests/regressao.js']);
    try {
      await page.waitForFunction(() => window.Regressao, null, { timeout: LIMITE_MS });
      const dif = await page.evaluate(() => Regressao.compare());
      total++; if (dif.length) falhas++;
      anota(!dif.length, `regressão ${w}x${h}${dif.length ? ' → ' + dif.slice(0, 6).join(' ; ') + (dif.length > 6 ? ` (+${dif.length - 6})` : '') : ''}`);
    } catch (e) { total++; falhas++; anota(false, `regressão ${w}x${h} · não rodou: ${e.message.split('\n')[0]}`); }
    if (erros.length) { falhas++; anota(false, `regressão ${w}x${h} · ${erros.slice(0, 3).join(' | ')}`); }
    await ctx.close();
  }
  resumo.regressao = { total, falhas };
}

const browser = await MOTOR.launch();
try {
  if (QUAL === 'cenas' || QUAL === 'tudo') await cenas(browser);
  if (QUAL === 'layout' || QUAL === 'tudo') await layout(browser);
  if (QUAL === 'regressao' || QUAL === 'tudo') await regressao(browser);
} finally {
  await browser.close();
}
linhas.forEach(l => console.log(l));
const ok = Object.values(resumo).every(r => !r.falhas);
console.log(JSON.stringify({ teste: 'design', motor: process.env.MOTOR || 'webkit', ok, ...resumo }));
process.exitCode = ok ? 0 : 1;
