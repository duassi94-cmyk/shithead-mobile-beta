'use strict';
/* js/escalada-ui/poderes.js · PODERES EXPLICADOS
   "Seus poderes" (por naipe ou por força), relíquias, "Nesta mesa" (escudos, estados, boss,
   o que cada bot copiou) e o glossário dos estados. Aparece na tela da run ("Como funciona
   cada poder") e na aba Poderes da partida. Onde mexer: como os poderes são listados. */
(() => {
  const { ROMANO, NAIPES, limpo, el, anexar, maiuscula, itemDaBuild } = window.EscUI;
  /* ---- Poderes explicados: na tela da run ("Como funciona cada poder") e na aba Poderes
     da mesa. Cada um com o texto completo do nível atual e para que serve. ------------- */
  function itemPoder(titulo, texto, explica, cls = '') {
    return el('li', { class: 'esc-poder ' + cls }, el('b', {}, titulo), texto ? el('span', {}, limpo(texto)) : null, explica ? el('small', {}, limpo(explica)) : null);
  }
  /* "Seus poderes" com chave de ordem (pedido do Eduardo, 2026-12-01):
     - por naipe: um grupo por naipe (com o tema), relíquias à parte;
     - por força: relíquias míticas, épicas, depois melhorias do nível III ao I.
     A escolha fica no aparelho (só conveniência: sem armazenamento, volta a "naipe"). */
  const CHAVE_ORDEM = 'esc_poderes_ordem';
  const lerOrdem = () => { try { return localStorage.getItem(CHAVE_ORDEM) === 'forca' ? 'forca' : 'naipe'; } catch (e) { return 'naipe'; } };
  const gravarOrdem = (v) => { try { localStorage.setItem(CHAVE_ORDEM, v); } catch (e) {} };
  function itensDaBuild(r) {
    const efetivo = Mods.nivelEfetivo(r.build, r.reliquias); // Catalisador e Talismãs sobem níveis
    const daPartida = Escalada.modsDaPartida(r); // com a afinidade, nos modos que a têm
    const mel = Object.keys(r.build).map(id => {
      const d = Mods.porId(id);
      const n = Math.min(3, efetivo[id] || r.build[id]);
      const it = itemDaBuild(id, n);
      // Lendário e Duo: sem nível (ficam no topo do "por força"); Duo no grupo próprio do "por naipe"
      if (d.familia === 'lendario' || d.familia === 'duo') {
        return { id, naipe: d.familia === 'duo' ? 'duo' : d.naipe, n: 4, nome: d.nome,
          li: itemPoder(`${it.naipe} ${d.nome} (${d.familia === 'duo' ? 'Duo' : 'Lendário'})`, it.texto, Mods.explicacao(id), 'rar-' + it.rar) };
      }
      // Catalisador e afinidade de ♠: os efeitos "X vezes por partida" ganham +1 uso cada (o que já é sempre não ganha)
      const fontes = Mods.ganhaUsoExtra(daPartida, id, n);
      const usoExtra = fontes.length ? ' ' + Mods.textoUsoExtra(fontes) : '';
      return { id, naipe: d.naipe, n, nome: d.nome,
        li: itemPoder(`${d.naipe} ${it.rotulo}` + (n > r.build[id] ? ' (elevada por relíquia)' : ''), it.texto + usoExtra, Mods.explicacao(id), 'rar-' + it.rar) };
    });
    const rel = r.reliquias.map(id => {
      const d = Mods.porId(id);
      return { id, mitico: d.raridade === 'mitico', nome: d.nome,
        li: d.familia === 'pacto'
          ? itemPoder(d.nome, `${maiuscula(limpo(d.ganho))}.`, `Pacto. Preço: ${limpo(d.preco)}.`, 'rar-pacto')
          : itemPoder(d.nome, maiuscula(limpo(d.efeito)), d.raridade === 'mitico' ? 'Relíquia mítica' : 'Relíquia épica', 'rar-' + d.raridade) };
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
        const esp = mel.filter(x => x.n === 4).sort(nomeOrd);
        if (esp.length) grupos.push(grupoPoderes('Lendários e Duos', null, esp));
        [3, 2, 1].forEach(n => {
          const it = mel.filter(x => x.n === n).sort((a, b) => ordNaipe(a) - ordNaipe(b) || nomeOrd(a, b));
          if (it.length) grupos.push(grupoPoderes(`Nível ${ROMANO[n]}`, it.length === 1 ? '1 melhoria' : `${it.length} melhorias`, it));
        });
      } else {
        NAIPES.forEach(([nn, nome, tema]) => {
          const it = mel.filter(x => x.naipe === nn).sort((a, b) => b.n - a.n || nomeOrd(a, b));
          if (!it.length) return;
          grupos.push(grupoPoderes(`${nn} ${nome} · ${tema}`, r.reliquias.includes(Mods.talismaDoNaipe(nn)) ? 'Talismã: +1 nível' : null, it));
        });
        const duos = mel.filter(x => x.naipe === 'duo').sort(nomeOrd);
        if (duos.length) grupos.push(grupoPoderes('Duos · dois naipes', null, duos));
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
      // quando vem a próxima intenção (do boss ou da elite)
      const proxima = (donoId) => {
        const it = G.intencoes && G.intencoes[donoId];
        if (!it) return null;
        const c = Mods.porId(it.id).contagem;
        return `Próxima: ${c.nome} (${c.texto}), daqui a ${it.faltam} ${it.faltam === 1 ? 'vez' : 'vezes'}.`;
      };
      if (G.boss) { const b = Mods.porId(G.boss.id); anexar(agora, itemPoder(`Boss: ${b.nome}`, b.regra, [proxima(G.boss.bossId), 'Para vencer, escape antes dele.'].filter(Boolean).join(' '))); }
      // os seus truques ainda não usados nesta partida (B3): estão no menu ⋯
      if (me.truques && me.truques.length) anexar(agora, itemPoder(`Truques: ${me.truques.map(id => Mods.porId(id).nome).join(', ')}`, 'Uso único, na sua vez, antes de jogar: toque em ⋯. Usar não gasta a vez.'));
      if (G.elite) { // a elite (B2)
        const d = Mods.porId(G.elite.id);
        anexar(agora, itemPoder(`Elite: ${d.nome}`, Mods.explicacao(d.id), proxima(G.elite.eliteId)));
      }
      G.players.forEach(p => { const v = window.EscUI.cartasQueVejo(p); if (v.length) anexar(agora, itemPoder(`${p.name} mostra`, v.map(c => Mods.nomeCarta(c)).join(', ') + '.')); });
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
