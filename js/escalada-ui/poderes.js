'use strict';
/* js/escalada-ui/poderes.js · PODERES EXPLICADOS
   "Seus poderes" (por naipe ou por força), relíquias, "Nesta mesa" (escudos, estados, boss,
   o que cada bot copiou) e o glossário dos estados. Aparece na tela da run ("Como funciona
   cada poder") e na aba Poderes da partida. Onde mexer: como os poderes são listados. */
(() => {
  const { ROMANO, limpo, el, anexar, maiuscula } = window.EscUI;
  /* ---- Poderes explicados: na tela da run ("Como funciona cada poder") e na aba Poderes
     da mesa. Cada um com o texto completo do nível atual e para que serve. ------------- */
  function itemPoder(titulo, texto, explica, cls = '') {
    return el('li', { class: 'esc-poder ' + cls }, el('b', {}, titulo), texto ? el('span', {}, limpo(texto)) : null, explica ? el('small', {}, limpo(explica)) : null);
  }
  /* "Seus poderes" com chave de ordem (pedido do Eduardo, 2026-12-01):
     - por naipe: um grupo por naipe (com o tema), relíquias à parte;
     - por força: relíquias míticas, épicas, depois melhorias do nível III ao I.
     A escolha fica no aparelho (só conveniência: sem armazenamento, volta a "naipe"). */
  const NAIPES = [
    ['♠', 'Espadas', 'queimar o monte', 'talisma_espadas'], ['♥', 'Copas', 'aguentar o tranco', 'talisma_copas'],
    ['♦', 'Ouros', 'mão cheia', 'talisma_ouros'], ['♣', 'Paus', 'atrapalhar os bots', 'talisma_paus']
  ];
  const CHAVE_ORDEM = 'esc_poderes_ordem';
  const lerOrdem = () => { try { return localStorage.getItem(CHAVE_ORDEM) === 'forca' ? 'forca' : 'naipe'; } catch (e) { return 'naipe'; } };
  const gravarOrdem = (v) => { try { localStorage.setItem(CHAVE_ORDEM, v); } catch (e) {} };
  function itensDaBuild(r) {
    const efetivo = Mods.nivelEfetivo(r.build, r.reliquias); // Catalisador e Talismãs sobem níveis
    const mel = Object.keys(r.build).map(id => {
      const d = Mods.porId(id);
      const n = Math.min(3, efetivo[id] || r.build[id]);
      // Catalisador: os efeitos "X vezes por partida" ganham +1 uso (Nove Ardente III já é sempre)
      const usoExtra = r.reliquias.includes('catalisador') && (id === 'seguro_de_monte' || id === 'rede_de_seguranca' || id === 'revide' || (id === 'nove_ardente' && n < 3));
      return { id, naipe: d.naipe, n, nome: d.nome,
        li: itemPoder(`${d.naipe} ${d.nome} ${ROMANO[n]}` + (n > r.build[id] ? ' (elevada por relíquia)' : ''), Mods.textoNivel(id, n) + (usoExtra ? ' O Catalisador dá +1 uso.' : ''), Mods.explicacao(id), 'rar-' + ['', 'comum', 'incomum', 'raro'][n]) };
    });
    const rel = r.reliquias.map(id => {
      const d = Mods.porId(id);
      return { id, mitico: d.raridade === 'mitico', nome: d.nome,
        li: itemPoder(d.nome, maiuscula(limpo(d.efeito)), d.raridade === 'mitico' ? 'Relíquia mítica' : 'Relíquia épica', 'rar-' + d.raridade) };
    });
    return { mel, rel };
  }
  function grupoPoderes(titulo, nota, itens) {
    return el('div', { class: 'esc-grupo' },
      el('div', { class: 'esc-grupo-cab' }, el('span', {}, titulo), nota ? el('small', {}, nota) : null),
      el('ul', { class: 'esc-poderes-lista' }, ...itens.map(x => x.li)));
  }
  function seusPoderes(r) {
    const sec = el('div', { class: 'esc-seus' });
    const lista = el('div', { class: 'esc-grupos' });
    const total = Object.keys(r.build).length + r.reliquias.length;
    const desenhar = (ordem) => {
      const { mel, rel } = itensDaBuild(r);
      const nomeOrd = (a, b) => a.nome.localeCompare(b.nome, 'pt');
      const grupos = [];
      if (ordem === 'forca') {
        const mit = rel.filter(x => x.mitico).sort(nomeOrd), epi = rel.filter(x => !x.mitico).sort(nomeOrd);
        if (mit.length) grupos.push(grupoPoderes('Relíquias míticas', null, mit));
        if (epi.length) grupos.push(grupoPoderes('Relíquias épicas', null, epi));
        const ordNaipe = (x) => NAIPES.findIndex(nn => nn[0] === x.naipe);
        [3, 2, 1].forEach(n => {
          const it = mel.filter(x => x.n === n).sort((a, b) => ordNaipe(a) - ordNaipe(b) || nomeOrd(a, b));
          if (it.length) grupos.push(grupoPoderes(`Nível ${ROMANO[n]}`, it.length === 1 ? '1 melhoria' : `${it.length} melhorias`, it));
        });
      } else {
        NAIPES.forEach(([nn, nome, tema, talisma]) => {
          const it = mel.filter(x => x.naipe === nn).sort((a, b) => b.n - a.n || nomeOrd(a, b));
          if (!it.length) return;
          grupos.push(grupoPoderes(`${nn} ${nome} · ${tema}`, r.reliquias.includes(talisma) ? 'Talismã: +1 nível' : null, it));
        });
        if (rel.length) grupos.push(grupoPoderes('Relíquias', null, rel.sort((a, b) => (b.mitico - a.mitico) || nomeOrd(a, b))));
      }
      lista.replaceChildren(...grupos);
      botoes.forEach(([v, b]) => b.setAttribute('aria-pressed', String(v === ordem)));
    };
    const botoes = [['naipe', 'Por naipe'], ['forca', 'Por força']].map(([v, txt]) => [v,
      el('button', { type: 'button', class: 'esc-seg-btn', 'aria-pressed': 'false', on: { click: () => { gravarOrdem(v); desenhar(v); } } }, txt)]);
    anexar(sec, el('div', { class: 'esc-seus-cab' },
      el('h4', { class: 'esc-sub' }, 'Seus poderes', total ? el('span', { class: 'esc-conta' }, ` · ${total}`) : null),
      total > 1 ? el('div', { class: 'esc-seg', role: 'group', 'aria-label': 'Ordenar os poderes' }, ...botoes.map(x => x[1])) : null));
    if (!total) { anexar(sec, el('p', { class: 'esc-nota' }, 'Nenhum poder ainda. Vença uma partida para escolher o primeiro.')); return sec; }
    anexar(sec, lista);
    desenhar(lerOrdem());
    return sec;
  }
  function listaPoderes(r, { me = null, G = null } = {}) {
    const box = el('div', { class: 'esc-poderes' });
    anexar(box, seusPoderes(r));
    if (G && me) {
      const agora = el('ul', { class: 'esc-poderes-lista' });
      if (me.escudos) anexar(agora, itemPoder(`Escudos: ${me.escudos}`, Mods.explicacao('escudo')));
      Object.keys(me.estados || {}).forEach(id => { const d = Mods.porId(id); if (d) anexar(agora, itemPoder(`Você está ${d.nome}`, Mods.explicacao(id))); });
      if (G.boss) { const b = Mods.porId(G.boss.id); anexar(agora, itemPoder(`Boss: ${b.nome}`, b.regra, 'Para vencer, escape antes dele.')); }
      const m = Escalada.montarPartida(r, { euId: myPlayerId });
      m.slots.filter(sl => sl.type === 'bot').forEach(sl => {
        const j = m.escalada.jogadores[sl.id] || {};
        const cop = (j.copiadas || []).map(id => `${Mods.porId(id).nome} ${ROMANO[r.build[id]] || ''}`.trim());
        const tr = (j.tracos || []).map(id => `${Mods.porId(id).nome} (${Mods.porId(id).igualA})`);
        if (cop.length || tr.length) anexar(agora, itemPoder(sl.name, [cop.length ? 'Copiou de você: ' + cop.join(', ') : '', tr.length ? 'Traços: ' + tr.join(', ') : ''].filter(Boolean).join('. ') + '.'));
      });
      if (agora.children.length) anexar(box, el('h4', { class: 'esc-sub' }, 'Nesta mesa'), agora);
    }
    const estados = el('ul', { class: 'esc-poderes-lista' }, ...['gelado', 'marcado', 'desfalcado', 'sobrecarregado'].map(id => itemPoder(Mods.porId(id).nome, Mods.explicacao(id))), itemPoder('Escudo', Mods.explicacao('escudo')));
    anexar(box, el('details', { class: 'esc-detalhes' }, el('summary', {}, 'O que são os estados e o escudo'), estados));
    return box;
  }
  // Aba Poderes do painel da mesa (o jogo chama ao abrir a aba: js/jogo/81-regras-ui.js)
  // run: a run atual (quem chama é telas.js, a dona dela)
  function renderPoderes(alvo, run) {
    if (!alvo) return;
    const me = G && G.players ? G.players.find(p => p.id === myPlayerId) : null;
    alvo.replaceChildren(run ? listaPoderes(run, { me, G }) : el('p', { class: 'esc-nota' }, 'Sem run em andamento.'));
  }

  Object.assign(window.EscUI, { itemPoder, listaPoderes, renderPoderes });
})();
