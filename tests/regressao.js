// Regressão visual da mesa (fase 5 do redesenho, docs/redesenho-ui.md).
// A mesa nova tem blocos de altura fixa: o lugar de cada bloco não depende das cartas
// sorteadas. Este teste mede esses lugares e compara com a referência gravada em
// tests/referencia-mesa.json (uma entrada por tamanho de tela, visual e nº de jogadores).
// Use numa aba de teste, com tests/layout-test.js carregado (usa __start):
//   const s = document.createElement('script'); s.src = 'tests/regressao.js'; document.head.appendChild(s);
//   await Regressao.compare()      // [] = igual à referência neste tamanho de tela
//   await Regressao.capture()      // medidas atuais (para atualizar a referência de propósito)
(() => {
  const BLOCOS = ['.hud', '#opponents-area', '#table-area', '#center-drop-zone', '.felt-rule', '.piles-row',
    '#discard-pile-visual', '.felt-toast', '#player-zone', '.action-bar', '#reaction-bar'];
  const wait = (ms) => new Promise(r => setTimeout(r, ms));
  const medir = () => Object.fromEntries(BLOCOS.map(s => {
    const e = document.querySelector(s);
    const r = e ? e.getBoundingClientRect() : null;
    return [s, r && r.width ? [r.left, r.top, r.width, r.height].map(Math.round) : null];
  }));
  async function capture(jogadores = [3, 4, 6]) {
    if (typeof __start !== 'function') throw new Error('carregue tests/layout-test.js antes');
    const out = {};
    for (const visual of ['taverna', 'classic']) {
      Aparencia.set('visual', visual);
      for (const n of jogadores) {
        await __start(n, '1');
        clearTimeout(aiTimeout);
        await wait(400);
        out[`${innerWidth}x${innerHeight} ${visual} ${n}j`] = medir();
      }
    }
    Aparencia.set('visual', 'taverna');
    return out;
  }
  async function compare(tol = 1) {
    const ref = await (await fetch('tests/referencia-mesa.json', { cache: 'no-cache' })).json();
    const agora = await capture();
    const dif = [];
    for (const [k, blocos] of Object.entries(agora)) {
      if (!ref[k]) { dif.push(k + ': sem referência para este tamanho'); continue; }
      for (const [s, r] of Object.entries(blocos)) {
        const a = ref[k][s];
        if (!a || !r) { if (a !== r) dif.push(`${k} ${s}: ${JSON.stringify(a)} → ${JSON.stringify(r)}`); continue; }
        if (r.some((v, i) => Math.abs(v - a[i]) > tol)) dif.push(`${k} ${s}: ${a.join(',')} → ${r.join(',')}`);
      }
    }
    return dif;
  }
  window.Regressao = { capture, compare, medir };
})();
