// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

/* Modo Escalada · REGISTRO DOS PODERES E DOS MOMENTOS DA PARTIDA
   Cada poder (melhoria, relíquia) e cada regra de boss é um objeto que diz em quais
   momentos da partida age: { id, momentos: { nomeDoMomento: fn }, ordem?: { momento: n } }.
   O poder mora no arquivo do naipe dele (espadas.js, copas.js, ouros.js, paus.js), as
   relíquias em reliquias.js e as regras dos bosses em bosses.js. Os ganchos da Escalada
   (../ganchos.js) só percorrem os momentos: um poder novo não mexe no motor nem nos ganchos.
   Onde mexer: a lista MOMENTOS (um momento novo = uma linha aqui + quem o percorre).
   Ordem: a de index.js (espadas, copas, ouros, paus, bosses, relíquias) e, dentro do
   arquivo, a da lista. "ordem" (número, padrão 0; menor primeiro) só quando um efeito
   precisa vir antes de outro (ex.: Eco antes da Rede de Segurança na fechada). */

/* Os momentos, o que recebem e como se juntam (para quem cria um poder):
   todos = todos rodam; soma = soma das respostas; algum = o primeiro "sim" vale;
   lista = junta as listas de todos, na ordem do registro. */
const MOMENTOS = Object.freeze({
  // Distribuição
  reservar: 'todos',         // (p, pegar, regras): separar cartas extras do baralho; p = { mods }; pegar(teste)
  maoInicialExtra: 'soma',   // (p) → cartas a mais na mão ao distribuir (além do T)
  tamanhoExtra: 'soma',      // (p) → somado ao T da mão durante a partida
  aoDistribuir: 'todos',     // (state, p): depois de distribuir, para cada jogador
  quantasEspiar: 'soma',     // (p) → fechadas que a pessoa conhece desde o início (Infinity = todas)
  // Jogar
  queimaAoJogar: 'todos',    // (state, player, sample, count, E) → { queima, deNovo } ou null
  limite7: 'menor',          // (player) → o maior valor que vale sobre o 7 desta pessoa (padrão 7)
  limite7Mesa: 'menor',      // (state, player, limite) → limite do 7 na mesa (regras de boss)
  seteSemFuga: 'algum',      // (state, player) → true = sobre o 7 desta pessoa não dá para fugir com o 2
  cobrirTopo: 'algum',       // (state, player, sample, topoAntes, E) → true = joga de novo (Eco)
  aposJogada: 'todos',       // (state, player, sample, burned, playAgain, E, prox)
  usarCoroa: 'algum',        // (state, player) → true = o pedido da jogada foi aceito
  dezSemPoder: 'algum',      // (state, player) → true = o 10 desta pessoa não queima
  // Recolher e carta fechada
  recolherNoLugar: 'algum',  // (state, E, player, action, M) → resultado da ação, ou null
  aoRecolher: 'todos',       // (state, player, count, E, marcas): marcas = { rasteira, xeque } da jogada anterior
  aoUsarEscudo: 'todos',     // (state, player, E): gastou um escudo
  jogaAposRecolher: 'algum', // (state, player, E) → true = quem recolheu joga em seguida (Revide)
  fechadaInvalida: 'algum',  // (state, E, player, chosen, cIdx, M) → true = resolveu
  // IA (a preferência do bot pelo poder fica junto do poder)
  queimaComoDez: 'algum',    // (p, card) → true = esta carta queima como um 10 nas mãos dela (IA e ícone da carta)
  iaEco: 'algum',            // (bot, topo, sample) → true = cobrir o topo dá a vez extra
  iaOpcoesJogada: 'junta',   // (state, bot, next, totalCards) → { campo: valor } pedidos para a jogada
  // Tela (o botão do poder fica junto do poder; o texto, em ../textos.js)
  opcoesRecolher: 'lista',   // (state, player) → [{ txt, acao }]: botões da escolha "Pegar o monte"
  pedidosNoMenu: 'lista'     // (player) → [{ id, txt, icone, pedido, pode, aoArmar, aoGuardar }]: botão do menu ⋯ que arma um pedido para a próxima jogada
});

function criarRegistro(defs) {
  const porId = new Map();
  defs.forEach((d, i) => {
    if (porId.has(d.id)) throw new Error(`poder repetido no registro: ${d.id}`);
    for (const m of Object.keys(d.momentos || {})) if (!MOMENTOS[m]) throw new Error(`${d.id}: momento desconhecido "${m}"`);
    porId.set(d.id, { ...d, posicao: i });
  });
  const cache = new Map();
  // Funções de um momento, na ordem: "ordem" do poder (padrão 0), depois a posição no registro
  function de(momento) {
    if (!cache.has(momento)) {
      cache.set(momento, [...porId.values()].filter(d => d.momentos && d.momentos[momento])
        .sort((a, b) => ((a.ordem && a.ordem[momento]) || 0) - ((b.ordem && b.ordem[momento]) || 0) || a.posicao - b.posicao)
        .map(d => d.momentos[momento]));
    }
    return cache.get(momento);
  }
  return {
    MOMENTOS, porId,
    ids: () => [...porId.keys()],
    todos(momento, ...a) { for (const f of de(momento)) f(...a); },
    soma(momento, ...a) { let t = 0; for (const f of de(momento)) t += f(...a) || 0; return t; },
    algum(momento, ...a) { for (const f of de(momento)) { const r = f(...a); if (r) return r; } return null; },
    menor(momento, inicial, ...a) { let v = inicial; for (const f of de(momento)) { const r = f(...a, v); if (r != null) v = Math.min(v, r); } return v; },
    junta(momento, ...a) { const o = {}; for (const f of de(momento)) Object.assign(o, f(...a) || {}); return o; },
    lista(momento, ...a) { const o = []; for (const f of de(momento)) o.push(...(f(...a) || [])); return o; },
    // queimaAoJogar: junta as respostas ({ queima, deNovo } de cada um)
    queimas(...a) {
      let queima = false, deNovo = false;
      for (const f of de('queimaAoJogar')) { const r = f(...a); if (r) { queima = queima || !!r.queima; deNovo = deNovo || !!r.deNovo; } }
      return queima ? { queima, deNovo } : null;
    }
  };
}

export { MOMENTOS, criarRegistro };
