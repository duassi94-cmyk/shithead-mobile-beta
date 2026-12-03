'use strict';
/* tests/cenas-painel.js · roda as cenas de tests/cenas.js em molduras de vários tamanhos.
   Uma cena por vez (cada moldura carrega o jogo com ?cena=nome e avisa o resultado por
   postMessage). Onde mexer: TELAS (os tamanhos) e o tempo limite. */
(() => {
  /* iPhone em pé (2), com as barras do Safari (o navegador come ~180 px da altura), iPhone SE
     com as barras, Android com as barras do Chrome, celular deitado e tablet */
  const TELAS = ['320x568', '360x640', '384x740', '390x844', '390x664', '375x553', '412x732', '844x390', '768x1024'];
  const LIMITE_MS = 20000;
  const q = new URLSearchParams(location.search);
  const telas = (q.get('telas') || TELAS.join(',')).split(',').map(t => t.trim()).filter(Boolean);
  const todas = self.Cenas.lista();
  const pedidas = q.get('cenas') ? q.get('cenas').split(',').map(s => s.trim()) : null;
  const cenas = pedidas ? todas.filter(c => pedidas.includes(c.nome)) : todas;
  const $ = (id) => document.getElementById(id);

  function tabela() {
    const cab = document.createElement('tr');
    ['Cena', ...telas].forEach(t => { const th = document.createElement('th'); th.textContent = t; cab.append(th); });
    $('cab').replaceChildren(cab);
    $('linhas').replaceChildren(...cenas.map(c => {
      const tr = document.createElement('tr');
      const nome = document.createElement('td');
      nome.textContent = c.nome;
      const desc = document.createElement('small'); desc.textContent = c.descricao; nome.append(desc);
      tr.append(nome, ...telas.map(t => { const td = document.createElement('td'); td.id = `r-${c.nome}-${t}`; td.textContent = '…'; return td; }));
      return tr;
    }));
  }
  function uma(cena, tela) {
    const [w, h] = tela.split('x').map(Number);
    return new Promise((resolve) => {
      const f = document.createElement('iframe');
      f.width = w; f.height = h;
      const fim = (res) => { clearTimeout(t); window.removeEventListener('message', ouvir); f.remove(); resolve(res); };
      const ouvir = (e) => { if (e.source === f.contentWindow && e.data && e.data.tipo === 'cena') fim(e.data); };
      const t = setTimeout(() => fim({ cena, ok: false, resultados: [{ confere: 'tempo', ok: false, motivo: `sem resposta em ${LIMITE_MS / 1000} s` }] }), LIMITE_MS);
      window.addEventListener('message', ouvir);
      f.src = `../?cena=${encodeURIComponent(cena)}&t=${Date.now()}`;
      $('palco').append(f);
    });
  }
  async function rodar() {
    tabela();
    const res = [];
    $('resumo').textContent = `Rodando ${cenas.length} cenas em ${telas.length} tamanhos…`;
    for (const c of cenas) {
      for (const tela of telas) {
        const td = $(`r-${c.nome}-${tela}`);
        td.className = 'rodando'; td.textContent = 'rodando…';
        const r = await uma(c.nome, tela);
        res.push({ ...r, tela });
        td.className = r.ok ? 'ok' : 'falha';
        td.textContent = r.ok ? '✔' : '✘';
        const falhas = (r.resultados || []).filter(x => !x.ok).map(x => `${x.confere}: ${x.motivo}`);
        if (falhas.length) { const s = document.createElement('small'); s.textContent = falhas.join(' · '); td.append(s); }
      }
    }
    const falhas = res.filter(r => !r.ok);
    $('resumo').textContent = falhas.length ? `✘ ${falhas.length} de ${res.length} falharam` : `✔ todas as ${res.length} passaram`;
    window.PAINEL = { ok: !falhas.length, total: res.length, falhas: falhas.map(r => ({ cena: r.cena, tela: r.tela, motivos: (r.resultados || []).filter(x => !x.ok).map(x => `${x.confere}: ${x.motivo}`) })) };
  }
  $('rodar').addEventListener('click', rodar);
  rodar();
})();
