// Catálogo do modo Escalada: compara o registro de js/nucleo/modificadores.js com as
// tabelas da spec (docs/modo-escalada-mvp.md: estados 3.2, árvores 5, Duos 6,
// Apostadores 7, relíquias e Pactos 8.1, traços 8.2, bosses 8.3, elites 8.4 e truques 9.3).
// O registro é a fonte; a spec é a cópia legível (spec, seção 10.7). Qualquer
// diferença de nome, naipe, andar ou texto aparece aqui.
//
// A pasta docs/ é um repositório privado que fica só no computador de quem
// desenvolve: este teste roda no servidor local, não no beta.
//
//   const s = document.createElement('script'); s.src = 'tests/escalada-catalogo.js'; document.head.appendChild(s);
//   await EscaladaCatalogo.run()   -> { ok, conferidos, divergencias, soNaSpec, soNoRegistro, naoCobertas }
window.EscaladaCatalogo = (() => {
  const norm = (t) => String(t == null ? '' : t).replace(/\s+/g, ' ').trim();
  const celulas = (linha) => linha.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(norm);
  const nomeDe = (cel) => { const m = /\*\*(.+?)\*\*/.exec(cel); return m ? m[1] : null; };

  // Linhas de tabela de uma seção (do título até o próximo título do mesmo nível ou maior)
  function secao(md, titulo) {
    const linhas = md.split('\n');
    const i = linhas.findIndex(l => l.startsWith(titulo));
    if (i === -1) return null;
    const nivel = titulo.match(/^#+/)[0].length;
    const out = [];
    for (let k = i + 1; k < linhas.length; k++) {
      const h = /^(#+) /.exec(linhas[k]);
      if (h && h[1].length <= nivel) break;
      out.push(linhas[k]);
    }
    return out;
  }
  const linhasDeTabela = (ls) => ls.filter(l => l.startsWith('|') && !/^\|\s*-/.test(l));

  function daSpec(md) {
    const itens = [];
    // 3.2 Estados
    const est = secao(md, '### 3.2 Estados');
    if (est) linhasDeTabela(est).slice(1).forEach(l => {
      const c = celulas(l);
      const nome = nomeDe(c[0]);
      if (!nome) return;
      itens.push({ familia: 'estado', nome, naipe: c[1].charAt(0), efeito: c[2], duracaoTexto: c[3] });
    });
    // 5 Árvores (um ### por naipe)
    const arv = secao(md, '## 5. Árvores dos naipes');
    if (arv) {
      let naipe = null;
      arv.forEach(l => {
        const h = /^### ([♠♥♦♣])/.exec(l);
        if (h) { naipe = h[1]; return; }
        if (!l.startsWith('|') || /^\|\s*-/.test(l) || /Andar/.test(l)) return;
        const c = celulas(l);
        const nome = nomeDe(c[1]);
        if (!nome) return;
        const andar = c[0] === '★' ? 3 : Number(c[0]);
        const niveis = andar === 3 ? [c[2]] : [c[2], c[3], c[4]];
        itens.push({ familia: andar === 3 ? 'lendario' : 'melhoria', nome, naipe, andar, niveis });
      });
    }
    // 6 Duos (só a primeira tabela; a de builds vem depois de um ###)
    const duos = secao(md, '## 6. Duos');
    if (duos) {
      const ate = duos.findIndex(l => l.startsWith('### '));
      linhasDeTabela(ate === -1 ? duos : duos.slice(0, ate)).slice(1).forEach(l => {
        const c = celulas(l);
        const nome = nomeDe(c[0]);
        if (!nome) return;
        itens.push({ familia: 'duo', nome, naipes: c[1], precisaTexto: c[2], efeito: c[3] });
      });
    }
    // 8.1 Relíquias: três tabelas (gerais, Pactos e "por boss")
    const r81 = secao(md, '### 8.1 Relíquias de boss');
    if (r81) {
      const RAR = { 'Épico': 'epico', 'Mítico': 'mitico' };
      const BOSS = { 'O Coveiro': 'coveiro', 'Rainha do Gelo': 'rainha', 'Barão do Monte': 'barao', 'O Espelho': 'espelho' };
      let tabela = null;
      r81.forEach(l => {
        if (!l.startsWith('|') || /^\|\s*-/.test(l)) return;
        const c = celulas(l);
        if (c[0] === 'Relíquia' || c[0] === 'Pacto' || c[0] === 'Boss') { tabela = c[0]; return; }
        if (tabela === 'Relíquia') {
          const nome = nomeDe(c[0]);
          const tal = /^Talismã de (.+)$/.exec(nome || '');
          const nomes = tal ? tal[1].split(' / ').map(n => 'Talismã de ' + n) : [nome];
          nomes.forEach(n => itens.push({ familia: 'reliquia', nome: n, raridade: RAR[c[1]], efeito: c[2], boss: null }));
        } else if (tabela === 'Pacto') {
          itens.push({ familia: 'pacto', nome: nomeDe(c[0]), ganho: c[1], preco: c[2] });
        } else if (tabela === 'Boss') {
          [[c[1], 'epico'], [c[2], 'mitico']].forEach(([cel, rar]) => {
            const m = /^\*\*(.+?):\*\*\s*(.*)$/.exec(cel);
            if (m) itens.push({ familia: 'reliquia', nome: m[1], raridade: rar, efeito: m[2], boss: BOSS[c[0]] });
          });
        }
      });
    }
    // 8.2 Traços
    const r82 = secao(md, '### 8.2 Traços dos bots');
    if (r82) linhasDeTabela(r82).slice(1).forEach(l => {
      const c = celulas(l);
      const nome = nomeDe(c[0]);
      if (nome) itens.push({ familia: 'traco', nome, igualA: c[1] });
    });
    // 8.3 Bosses
    const r83 = secao(md, '### 8.3 Bosses');
    if (r83) linhasDeTabela(r83).slice(1).forEach(l => {
      const c = celulas(l);
      const nome = nomeDe(c[1]);
      if (nome) itens.push({ familia: 'boss', nome, ordem: Number(c[0]), regra: c[2], intencao: c[3], faseDois: c[4], precisaTexto: c[5] });
    });
    // 7 Apostadores (B3)
    const r7 = secao(md, '## 7. Apostadores');
    if (r7) linhasDeTabela(r7).slice(1).forEach(l => {
      const c = celulas(l);
      const nome = nomeDe(c[0]);
      if (nome) itens.push({ familia: 'apostador', nome, naipe: c[1], passiva: c[2] });
    });
    // 9.3 Truques (B3): "(raro)" depois do nome marca o raro
    const r93 = secao(md, '### 9.3 Truques');
    if (r93) linhasDeTabela(r93).slice(1).forEach(l => {
      const c = celulas(l);
      const nome = nomeDe(c[0]);
      if (nome) itens.push({ familia: 'truque', nome, efeito: c[1], raro: /\(raro\)/.test(c[0]) });
    });
    // 8.4 Elites (B2)
    const r84 = secao(md, '### 8.4 Elites');
    if (r84) linhasDeTabela(r84).slice(1).forEach(l => {
      const c = celulas(l);
      const nome = nomeDe(c[0]);
      if (nome) itens.push({ familia: 'elite', nome, habilidade: c[1], destaque: c[2] });
    });
    return itens;
  }

  const CAMPOS = {
    estado: ['naipe', 'efeito', 'duracaoTexto'],
    melhoria: ['naipe', 'andar', 'niveis'],
    lendario: ['naipe', 'andar', 'niveis'],
    duo: ['naipes', 'precisaTexto', 'efeito'],
    reliquia: ['raridade', 'efeito', 'boss'],
    pacto: ['ganho', 'preco'],
    traco: ['igualA'],
    boss: ['ordem', 'regra', 'intencao', 'faseDois', 'precisaTexto'],
    elite: ['habilidade', 'destaque'],
    truque: ['efeito', 'raro'],
    apostador: ['naipe', 'passiva']
  };
  const igual = (a, b) => {
    if (typeof a === 'number' || typeof b === 'number' || a === null || b === null) return a === b;
    return JSON.stringify(Array.isArray(a) ? a.map(norm) : norm(a)) === JSON.stringify(Array.isArray(b) ? b.map(norm) : norm(b));
  };

  function comparar(md) {
    const spec = daSpec(md);
    const reg = Mods.REGISTRO.filter(x => CAMPOS[x.familia]);
    const divergencias = [];
    const soNaSpec = [];
    let conferidos = 0;
    spec.forEach(s => {
      const r = reg.find(x => x.nome === s.nome && x.familia === s.familia);
      if (!r) { soNaSpec.push(`${s.familia}: ${s.nome}`); return; }
      conferidos++;
      CAMPOS[s.familia].forEach(k => {
        if (!igual(r[k], s[k])) divergencias.push({ nome: s.nome, campo: k, registro: r[k], spec: s[k] });
      });
    });
    const soNoRegistro = reg.filter(r => !spec.some(s => s.nome === r.nome && s.familia === r.familia)).map(r => `${r.familia}: ${r.nome}`);
    const ids = Mods.REGISTRO.map(x => x.id);
    const repetidos = ids.filter((id, i) => ids.indexOf(id) !== i);
    return {
      ok: divergencias.length === 0 && soNaSpec.length === 0 && soNoRegistro.length === 0 && repetidos.length === 0 && spec.length > 0,
      conferidos, divergencias, soNaSpec, soNoRegistro, idsRepetidos: repetidos,
      // Seções da spec que o registro ainda não tem (entram nas próximas etapas)
      naoCobertas: []
    };
  }

  async function run(url = 'docs/modo-escalada-mvp.md') {
    const resp = await fetch(url, { cache: 'no-cache' });
    if (!resp.ok) return { ok: false, erro: `spec não encontrada em ${url} (a pasta docs/ só existe no computador de quem desenvolve)` };
    return comparar(await resp.text());
  }

  return { run, comparar, daSpec };
})();
