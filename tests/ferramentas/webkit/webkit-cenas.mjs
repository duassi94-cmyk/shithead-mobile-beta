// tests/ferramentas/webkit/webkit-cenas.mjs · AS CENAS NO WEBKIT (o motor do Safari), COM PERFIS DE IPHONE
// Ferramenta de teste, fora do jogo. Roda dentro do container oficial do Playwright (webkit-cenas.sh),
// que traz o WebKit com as bibliotecas certas; não precisa de iPhone nem de Mac.
// Para cada perfil de iPhone (tamanho visível já sem as barras do Safari, densidade de pixels, toque,
// user agent do iOS) abre cada cena de tests/cenas.js (?cena=nome), espera o resultado (window.CENA)
// e anota os erros de JavaScript. Grava capturas em resultados/ (fora do git).
// O que pega: diferenças de layout, CSS e JavaScript do motor do Safari. O que não pega: as barras do
// Safari mudando de tamanho, o áudio do iOS e o que só acontece no aparelho.
// Uso: sh tests/ferramentas/webkit/webkit-cenas.sh [cena,cena...] (com o servidor local rodando)
import { webkit, devices } from 'playwright';
import { mkdirSync } from 'node:fs';

const BASE = process.env.BASE || 'http://localhost:8765/';
const PERFIS = (process.env.PERFIS || 'iPhone SE (3rd gen),iPhone 13,iPhone 15 Pro Max,iPhone 13 landscape').split(',');
const pedidas = process.argv[2] ? process.argv[2].split(',') : null;
const LIMITE_MS = 25000;
mkdirSync('resultados', { recursive: true });

const browser = await webkit.launch();
const resultados = [];
try {
  // A lista de cenas vem da própria página
  const pag0 = await (await browser.newContext()).newPage();
  await pag0.goto(BASE + '?cena=troca-mao');
  await pag0.waitForFunction(() => window.Cenas, null, { timeout: LIMITE_MS });
  const todas = await pag0.evaluate(() => self.Cenas.lista().map(c => c.nome));
  const cenas = pedidas ? todas.filter(n => pedidas.includes(n)) : todas;

  for (const perfil of PERFIS) {
    if (!devices[perfil]) { resultados.push({ perfil, cena: '-', ok: false, motivos: [`perfil desconhecido: ${perfil}`] }); continue; }
    const ctx = await browser.newContext({ ...devices[perfil] });
    for (const cena of cenas) {
      const page = await ctx.newPage();
      const erros = [];
      page.on('pageerror', e => erros.push('erro: ' + (e.message || String(e)) + (e.stack ? ' @ ' + e.stack.split('\n').slice(0, 2).join(' ') : '')));
      page.on('console', m => { if (m.type() === 'error' && !/favicon/.test(m.text())) erros.push('console: ' + m.text() + ' @ ' + JSON.stringify(m.location())); });
      let res;
      try {
        await page.goto(`${BASE}?cena=${cena}&t=${Date.now()}`);
        await page.waitForFunction(() => window.CENA, null, { timeout: LIMITE_MS });
        res = await page.evaluate(() => window.CENA);
      } catch (e) {
        res = { cena, ok: false, resultados: [{ confere: 'abrir', ok: false, motivo: e.message.split('\n')[0] }] };
      }
      const nomeArq = `resultados/${perfil.replace(/[^\w]+/g, '-')}__${cena}.png`;
      await page.waitForTimeout(300); // erros que chegam logo depois da conferência
      const errosDaCena = erros.slice();
      await page.evaluate(() => { const s = document.getElementById('cena-selo'); if (s) s.remove(); }).catch(() => {}); // o resultado já está na tabela
      // caret 'initial': sem isso o Playwright injeta um <style> para esconder o cursor, e a CSP do
      // jogo (style-src 'self') recusa e anota um erro que não é do jogo
      await page.screenshot({ path: nomeArq, caret: 'initial' }).catch(() => {});
      resultados.push({ perfil, cena, res, erros: errosDaCena, captura: nomeArq });
      await page.close();
    }
    await ctx.close();
  }
} finally {
  await browser.close();
}

// Resultado de cada cena: as conferências que falharam e todo erro de JavaScript da página
for (const r of resultados) {
  r.motivos = (r.res.resultados || []).filter(x => !x.ok).map(x => `${x.confere}: ${x.motivo}`).concat(r.erros);
  r.ok = !!r.res.ok && !r.erros.length;
}
const falhas = resultados.filter(r => !r.ok);
for (const r of resultados) console.log(`${r.ok ? '✔' : '✘'} ${r.perfil.padEnd(22)} ${r.cena.padEnd(22)} ${r.ok ? '' : r.motivos.join(' | ').slice(0, 300)}`);
console.log(JSON.stringify({ teste: 'webkit-cenas', ok: !falhas.length, total: resultados.length, falhas: falhas.length }));
process.exitCode = falhas.length ? 1 : 0;
