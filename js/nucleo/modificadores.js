// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

/* ==========================================================================
   MODIFICADORES DO MODO ESCALADA (registro + ajudantes puros)
   O registro de tudo o que a run pode dar (estados, melhorias, Duos, Lendários)
   e os ajudantes que o motor usa: tamanho da mão (T) e estados (etapa A1) e os
   efeitos das 12 melhorias do andar 1 (etapa A2). As do andar 2, os Lendários
   e os Duos entram na B1: até lá são só dados (nome, naipe, andar e textos).

   Sem modo Escalada nada disto muda a partida: o motor só cria T, estados e
   mods nos jogadores quando a distribuição recebe a configuração da Escalada.
   Os ajudantes leem com padrão (T = 3, sem estados), então uma mesa comum
   passa por eles sem mudar nada.

   Os textos são os da spec (docs/modo-escalada-mvp.md, seções 3.2, 5 e 6).
   tests/escalada-catalogo.js compara este registro com as tabelas da spec.
   Emoji nos textos são abreviação da spec: a tela troca cada um pelo ícone
   do sprite (spec, seção 10.5.1).
   ========================================================================== */

const T_PADRAO = 3;
const T_MIN = 1;
const T_MAX = 6;

/* ---- Estados (spec 3.2) --------------------------------------------------
   duracao: 'vezes' = conta as vezes da pessoa (desconta quando a vez dela acaba);
            'marcado' / 'sobrecarregado' = regra própria, cuidada pelo motor. */
const ESTADOS = [
  {
    id: 'marcado', familia: 'estado', nome: 'Marcado', icone: 'i-target', naipe: '♠',
    efeito: 'Se recolher o monte enquanto marcado, **quem marcou** queima a menor carta da própria mão',
    duracaoTexto: 'Até recolher ou até o monte ser queimado 2 vezes',
    duracao: 'marcado', queimas: 2
  },
  {
    id: 'gelado', familia: 'estado', nome: 'Gelado', icone: 'i-frost', naipe: '♣',
    efeito: 'Na próxima vez, só joga **1 carta** (sem grupos de iguais) e **não pode usar 2 nem 10**',
    duracaoTexto: '1 vez da pessoa',
    duracao: 'vezes', vezes: 1
  },
  {
    id: 'desfalcado', familia: 'estado', nome: 'Desfalcado', icone: 'i-cut', naipe: '♣',
    efeito: 'T −1',
    duracaoTexto: '2 vezes da pessoa ⚖️',
    duracao: 'vezes', vezes: 2
  },
  {
    id: 'sobrecarregado', familia: 'estado', nome: 'Sobrecarregado', icone: 'i-anchor', naipe: '♦',
    efeito: 'T +1, ou seja, mais cartas para eliminar',
    duracaoTexto: 'Até a pessoa queimar o monte ou o baralho acabar',
    duracao: 'sobrecarregado'
  }
];

/* ---- Melhorias das árvores (spec 5) ---------------------------------------
   andar 1 e 2: níveis I/II/III (raridade Comum/Incomum/Raro conforme o nível).
   andar 3: Lendário, sem nível. etapa = onde o efeito é implementado. */
// precisa: o que a melhoria exige das regras da run (spec 8.5); sem isso, fica fora dos sorteios
function m(id, naipe, andar, nome, niveis, etapa, precisa = null) {
  return {
    id, familia: andar === 3 ? 'lendario' : 'melhoria', naipe, andar, nome,
    niveis, raridade: andar === 3 ? 'lendario' : null, etapa, precisa
  };
}
const MELHORIAS = [
  // ♠ Espadas: queimar e correr
  m('nove_ardente', '♠', 1, 'Nove Ardente', ['Seu 9 queima o monte, 1x por partida', 'Seus 9 sempre queimam', 'Seus 9 queimam e você joga de novo'], 'A2'),
  m('trinca_fatal', '♠', 1, 'Trinca Fatal', ['4 iguais de uma vez queimam', '3 iguais de uma vez queimam', '3 iguais queimam e você joga de novo'], 'A2'),
  m('ponta_de_faca', '♠', 1, 'Ponta de Faca', ['Quando você queima o monte, o próximo jogador fica 🎯 Marcado', 'Marca o próximo e o anterior', 'Marca todos os bots'], 'A2'),
  m('mao_enxuta', '♠', 2, 'Mão Enxuta', ['**Seu T −1.** Quando sua mão esvazia com uma jogada, o monte queima (1x por partida)', '2x por partida', 'Sempre'], 'B1'),
  m('cinzas', '♠', 2, 'Cinzas', ['Quando o monte é queimado, **por qualquer um**, você queima 1 carta sua de valor até 5', 'Até 8', 'Qualquer valor'], 'B1'),
  m('atalho', '♠', 3, 'Atalho', ['Com a **mão vazia e ainda havendo baralho**, você pode jogar suas cartas abertas da mesa antes de comprar. *Precisa de Mão Enxuta + Nove Ardente ou Trinca Fatal.*'], 'B1'),
  // ♥ Copas: aguentar o tranco
  m('coracao_quente', '♥', 1, 'Coração Quente', ['Começa a partida com 1 🛡️', '2 🛡️', '2 🛡️, e gastar um Escudo também tira seus estados'], 'A2'),
  m('seguro_de_monte', '♥', 1, 'Seguro de Monte', ['1x por partida: ao recolher, leva só a metade de cima', '2x', '2x, e a metade que fica é queimada'], 'A2'),
  m('rede_de_seguranca', '♥', 1, 'Rede de Segurança', ['1x por partida: se a carta fechada não servir, ela volta e você escolhe outra', '2x', '2x, e você espia 1 fechada no começo'], 'A2'),
  m('troco', '♥', 2, 'Troco', ['Quando você recolhe o monte, quem jogou a carta de cima recebe 1 carta da sua mão, à sua escolha', '2 cartas', '3 cartas'], 'B1'),
  m('folego_longo', '♥', 2, 'Fôlego Longo', ['Vencer um boss recupera +1 vida extra', 'E escapar em 1º tem 25% de chance de recuperar 1 vida', 'E +1 vida máxima'], 'B1'),
  m('coracao_de_pedra', '♥', 3, 'Coração de Pedra', ['Você **nunca recolhe mais de 5 cartas**: as que passarem disso são queimadas. *Precisa de Seguro de Monte + Troco.*'], 'B1'),
  // ♦ Ouros: mão cheia
  m('bolso_fundo', '♦', 1, 'Bolso Fundo', ['Começa a partida com T+1 cartas na mão', '**Seu T +1**', '**Seu T +2**'], 'A2'),
  m('dois_na_manga', '♦', 1, 'Dois na Manga', ['Começa com um 2 extra na mão', 'Um 2 e um 10 extras', 'Dois 2 e um 10 extras'], 'A2', { p2: true }),
  m('olho_magico', '♦', 1, 'Olho Mágico', ['Na preparação, espia 1 carta fechada', 'Espia 2', 'Espia as 3'], 'A2'),
  m('troca_ousada', '♦', 2, 'Troca Ousada', ['Na preparação, troca 1 carta fechada com uma da mão', '2 trocas', '3 trocas'], 'B1'),
  m('avalanche', '♦', 2, 'Avalanche', ['Jogar 2 iguais ou mais deixa o próximo ⚓ Sobrecarregado', 'Sobrecarregado com +2', 'Todos os bots ficam Sobrecarregados'], 'B1'),
  m('fortuna', '♦', 3, 'Fortuna', ['Com **5 cartas ou mais na mão** no início da sua vez, você pode fazer **duas jogadas seguidas**: a segunda de outro valor, igual ou maior que a primeira. *Precisa de Bolso Fundo nível II ou mais + Avalanche.*'], 'B1'),
  // ♣ Paus: atrapalhar a mesa
  m('sete_afiado', '♣', 1, 'Sete Afiado', ['Seu 7 exige 6 ou menos', '5 ou menos', '4 ou menos'], 'A2', { p7: true }),
  m('gelo_fino', '♣', 1, 'Gelo Fino', ['Seu 7 deixa o próximo ❄️ Gelado', 'Seus 7 e 8 gelam', 'Qualquer especial seu (2, 7, 10, Coringa) gela'], 'A2'),
  m('rasteira', '♣', 1, 'Rasteira', ['Se o próximo jogador recolhe o monte logo depois da sua jogada, fica ✂️ Desfalcado', 'Desfalcado por 3 vezes', 'Desfalcado até o baralho acabar'], 'A2'),
  m('mao_do_ladrao', '♣', 2, 'Mão do Ladrão', ['1x por partida: troca uma carta da sua mão por uma carta aberta de um bot', '2x', '2x, ou troca às cegas com uma carta da mão do bot'], 'B1'),
  m('interrogatorio', '♣', 2, 'Interrogatório', ['Bots ❄️ ou ✂️ mostram 1 carta da mão para você', '2 cartas', 'A mão inteira'], 'B1'),
  m('inverno', '♣', 3, 'Inverno', ['Todos os bots começam a partida ❄️ Gelados, e o 7 **de qualquer um** obedece ao seu Sete Afiado. *Precisa de Sete Afiado + Gelo Fino.*'], 'B1')
];

/* ---- Duos (spec 6) --------------------------------------------------------- */
function duo(id, nome, naipes, precisaTexto, efeito) {
  return { id, familia: 'duo', nome, naipes, precisaTexto, efeito, raridade: 'duo', etapa: 'B1' };
}
const DUOS = [
  duo('fornalha', 'Fornalha', '♠ + ♦', 'Trinca Fatal ou Nove Ardente + Bolso Fundo', 'Quando você queima o monte, queima junto 1 carta da mão à sua escolha (2 cartas se a mão tiver 5 ou mais)'),
  duo('brasa_protetora', 'Brasa Protetora', '♠ + ♥', 'qualquer ♠ + Coração Quente', 'Cada queima sua dá 1 🛡️ (até 3)'),
  duo('choque_termico', 'Choque Térmico', '♠ + ♣', 'Ponta de Faca + Gelo Fino', 'Quando um bot **Vulnerável** (2 estados ou mais) recolhe o monte, você queima 2 cartas da sua mão'),
  duo('cofre', 'Cofre', '♥ + ♦', 'qualquer ♥ + qualquer ♦', 'Quando você recolhe 8 cartas ou mais, as recolhidas abaixo de 7 são queimadas'),
  duo('vinganca', 'Vingança', '♥ + ♣', 'Troco ou Seguro de Monte + qualquer ♣', 'Quando você recolhe o monte, quem jogou a carta de cima fica ❄️ Gelado e ✂️ Desfalcado'),
  duo('pagar_em_dobro', 'Pagar em Dobro', '♦ + ♣', 'Avalanche + Rasteira', 'Quando você está com 5 cartas ou mais, cada jogada sua deixa o próximo ⚓ +1 (até +3), e bots Sobrecarregados e Desfalcados ao mesmo tempo perdem a próxima vez')
];

// O item serve para estas regras? (spec 8.5: incompatíveis não entram nos sorteios)
function compativel(item, rules) {
  if (!item || !item.precisa) return true;
  return Object.keys(item.precisa).every(k => !!rules[k] === !!item.precisa[k]);
}

const REGISTRO = Object.freeze([...ESTADOS, ...MELHORIAS, ...DUOS].map(Object.freeze));
const POR_ID = new Map(REGISTRO.map(x => [x.id, x]));

/* ==========================================================================
   Ajudantes puros (o motor chama; nenhum toca em tela, som ou rede)
   ========================================================================== */
const clampT = (t) => Math.max(T_MIN, Math.min(T_MAX, t));

// Nível efetivo de uma melhoria no jogador (0 = não tem)
function nivel(player, id) {
  return (player && player.mods && player.mods[id]) || 0;
}

function temEstado(player, id) {
  return !!(player && player.estados && player.estados[id]);
}

// Quantos estados o jogador tem (2 ou mais = Vulnerável, a partir do Modo II)
function contarEstados(player) {
  return player && player.estados ? Object.keys(player.estados).length : 0;
}
function vulneravel(player) {
  return contarEstados(player) >= 2;
}

// Tamanho da mão: o T do jogador (padrão 3), com Bolso Fundo II/III (+1/+2),
// Desfalcado (−1) e Sobrecarregado (+1 ou mais), sempre entre 1 e 6
function tamanhoMao(player) {
  if (!player || (player.T == null && !player.estados && !player.mods)) return T_PADRAO;
  let t = player.T == null ? T_PADRAO : player.T;
  const bolso = nivel(player, 'bolso_fundo');
  if (bolso >= 2) t += bolso - 1;
  if (temEstado(player, 'desfalcado')) t -= 1;
  if (temEstado(player, 'sobrecarregado')) t += (player.estados.sobrecarregado.mais || 1);
  return clampT(t);
}

// Gelado: só 1 carta por jogada
function so1Carta(player) {
  return temEstado(player, 'gelado');
}

// Gelado: o 2 e o 10 (quando a regra do poder está ligada) não podem ser usados.
// Com o monte vazio não vale: sem isso, uma mão só de 2 e 10 ficaria sem jogada
// e sem monte para recolher (a partida travaria).
function cartaBloqueadaPorEstado(state, card, player) {
  if (!so1Carta(player) || !state.discard || state.discard.length === 0) return false;
  const r = state.rules;
  return (card.val === 10 && r.p10) || (card.val === 15 && r.p2);
}

/* Aplica um estado (substitui o que houver do mesmo tipo).
   opcoes: { por } para Marcado; { mais } para Sobrecarregado com +2. */
function aplicarEstado(state, player, id, opcoes = {}, E = null) {
  const def = POR_ID.get(id);
  if (!def || def.familia !== 'estado' || !player || player.escaped) return false;
  if (!player.estados) player.estados = {};
  let valor;
  if (def.duracao === 'vezes') {
    valor = { vezes: opcoes.vezes || def.vezes };
    if (opcoes.ateBaralho) valor.ateBaralho = true; // Rasteira III: até o baralho acabar
  }
  else if (def.duracao === 'marcado') valor = { por: opcoes.por || null, queimas: def.queimas };
  else valor = { mais: opcoes.mais || 1 };
  player.estados[id] = valor;
  if (E) E.push({ type: 'estado', playerId: player.id, estado: id, acao: 'aplicado' });
  return true;
}

function removerEstado(player, id, E = null, motivo = 'acabou') {
  if (!temEstado(player, id)) return;
  delete player.estados[id];
  if (E) E.push({ type: 'estado', playerId: player.id, estado: id, acao: motivo });
}

// Fim de uma vez da pessoa: desconta os estados que duram "vezes"
function tickEstados(player, E = null) {
  if (!player || !player.estados) return;
  for (const id of Object.keys(player.estados)) {
    const def = POR_ID.get(id);
    if (!def || def.duracao !== 'vezes') continue;
    const st = player.estados[id];
    st.vezes -= 1;
    if (st.vezes <= 0) removerEstado(player, id, E);
  }
}

// O monte foi queimado: Marcado conta a queima; quem queimou sai de Sobrecarregado
function aoQueimar(state, quemQueimou, E = null) {
  if (!state.escalada) return;
  state.players.forEach(p => {
    if (!temEstado(p, 'marcado')) return;
    p.estados.marcado.queimas -= 1;
    if (p.estados.marcado.queimas <= 0) removerEstado(p, 'marcado', E);
  });
  if (quemQueimou) removerEstado(quemQueimou, 'sobrecarregado', E);
}

// O baralho acabou: Sobrecarregado (e o Desfalcado da Rasteira III) acabam para todos
function aoBaralhoAcabar(state, E = null) {
  if (!state.escalada || state.deck.length > 0) return;
  state.players.forEach(p => {
    removerEstado(p, 'sobrecarregado', E);
    if (temEstado(p, 'desfalcado') && p.estados.desfalcado.ateBaralho) removerEstado(p, 'desfalcado', E);
  });
}

/* Alguém recolheu o monte estando Marcado: quem marcou queima a menor carta da
   própria mão. Na A1 a queima nunca faz quem marcou escapar (só queima se ele
   continuar com alguma carta): escapar fora de uma jogada fica para quando o
   motor tiver esse caminho. */
function aoRecolher(state, player, E = null) {
  if (!state.escalada || !temEstado(player, 'marcado')) return;
  const porId = player.estados.marcado.por;
  removerEstado(player, 'marcado', E, 'disparou');
  const quem = state.players.find(p => p.id === porId);
  if (!quem || quem.escaped || quem === player || quem.hand.length === 0) return;
  const sobra = quem.hand.length - 1 + quem.open.length + quem.closed.length + state.deck.length;
  if (sobra <= 0) return;
  let idx = 0;
  quem.hand.forEach((c, i) => { if (c.val < quem.hand[idx].val) idx = i; });
  const carta = quem.hand.splice(idx, 1)[0];
  state.burnedCount = (state.burnedCount || 0) + 1;
  if (E) E.push({ type: 'estado', playerId: quem.id, estado: 'marcado', acao: 'queimou', alvoId: player.id, card: carta });
}

// Cópia dos campos da Escalada de um jogador (para cloneForSim): só os que existem
function copiarCampos(p) {
  const o = {};
  if (p.T != null) o.T = p.T;
  if (p.mods) o.mods = { ...p.mods };
  if (p.estados) o.estados = JSON.parse(JSON.stringify(p.estados));
  if (p.escudos != null) o.escudos = p.escudos;
  if (p.usedOnce) o.usedOnce = { ...p.usedOnce };
  return o;
}

// Configuração da Escalada para um lugar na distribuição: { T, mods, estados, escudos }
function prepararJogador(player, cfg) {
  player.T = clampT(cfg.T == null ? T_PADRAO : cfg.T);
  player.mods = { ...(cfg.mods || {}) };
  player.estados = cfg.estados ? JSON.parse(JSON.stringify(cfg.estados)) : {};
  player.escudos = cfg.escudos || 0;
  player.usedOnce = {};
}

/* ==========================================================================
   Efeitos do andar 1 (etapa A2). Cada função diz o que a melhoria muda; o
   motor chama nos pontos de encaixe (distribuir, jogar, recolher, carta fechada).
   "1x por partida" e "2x" contam em player.usedOnce.
   ========================================================================== */
const LIMITE_USOS = {
  nove_ardente: (n) => (n === 1 ? 1 : Infinity),
  seguro_de_monte: (n) => (n === 1 ? 1 : 2),
  rede_de_seguranca: (n) => (n === 1 ? 1 : 2)
};
function usos(player, id) {
  return (player && player.usedOnce && player.usedOnce[id]) || 0;
}
function podeUsar(player, id) {
  const n = nivel(player, id);
  if (!n) return false;
  const lim = LIMITE_USOS[id] ? LIMITE_USOS[id](n) : Infinity;
  return usos(player, id) < lim;
}
function usar(player, id) {
  if (!player.usedOnce) player.usedOnce = {};
  player.usedOnce[id] = usos(player, id) + 1;
}
const efeito = (E, player, id, extra = {}) => { if (E) E.push({ type: 'efeito', playerId: player.id, id, nivel: nivel(player, id), ...extra }); };

// Próximo e anterior jogador ainda na partida (sem importar as regras: evita ciclo)
function vizinho(state, fromIdx, passo) {
  const n = state.players.length;
  let k = fromIdx;
  for (let i = 0; i < n; i++) {
    k = (k + passo * state.direction + n * 2) % n;
    if (!state.players[k].escaped) return k;
  }
  return fromIdx;
}

/* ---- Distribuição ------------------------------------------------------------ */
// Cartas na mão ao distribuir: T efetivo, +1 com Bolso Fundo I
function maoInicial(cfg) {
  const p = { T: cfg.T, estados: cfg.estados, mods: cfg.mods };
  return tamanhoMao(p) + (nivel(p, 'bolso_fundo') === 1 ? 1 : 0);
}
const DOIS_NA_MANGA = [[], [15], [15, 10], [15, 15, 10]];

/* Depois de distribuir (na ordem dos lugares, com o baralho já embaralhado: a mesma
   semente dá o mesmo resultado):
   - Dois na Manga: tira do baralho o 1º 2 (e 10) que houver e põe na mão; se o
     baralho não tiver mais, a carta não vem (nenhuma carta é criada);
   - Coração Quente: escudos iniciais (máximo 3);
   - Olho Mágico e Rede de Segurança III: fechadas espiadas (card.espiada). */
function aposDistribuir(state) {
  state.players.forEach(p => {
    for (const val of DOIS_NA_MANGA[nivel(p, 'dois_na_manga')] || []) {
      const i = state.deck.findIndex(c => !c.isJoker && c.val === val);
      if (i !== -1) p.hand.push(state.deck.splice(i, 1)[0]);
    }
    const cq = nivel(p, 'coracao_quente');
    if (cq) p.escudos = Math.min(3, (p.escudos || 0) + (cq === 1 ? 1 : 2));
    const espiar = Math.min(p.closed.length, nivel(p, 'olho_magico') + (nivel(p, 'rede_de_seguranca') === 3 ? 1 : 0));
    for (let i = 0; i < espiar; i++) p.closed[i].espiada = true;
  });
}

/* ---- Jogar --------------------------------------------------------------------
   Queimas extras: Nove Ardente (9) e Trinca Fatal (4 ou 3 iguais de uma vez).
   Devolve { queima, deNovo } ou null. */
function queimaExtra(state, player, sample, count, E = null) {
  if (!state.escalada || sample.isJoker) return null;
  let queima = false;
  let deNovo = false;
  if (sample.val === 9 && podeUsar(player, 'nove_ardente')) {
    const n = nivel(player, 'nove_ardente');
    if (n === 1) usar(player, 'nove_ardente');
    queima = true;
    if (n === 3) deNovo = true;
    efeito(E, player, 'nove_ardente');
  }
  const tf = nivel(player, 'trinca_fatal');
  if (tf && count >= (tf === 1 ? 4 : 3)) {
    queima = true;
    if (tf === 3) deNovo = true;
    efeito(E, player, 'trinca_fatal');
  }
  return queima ? { queima, deNovo } : null;
}

// Sete Afiado: o 7 de quem tem exige 6, 5 ou 4 ou menos
function limiteDo7(player) {
  return 7 - nivel(player, 'sete_afiado');
}

// Gelo Fino: esta carta deixa o próximo Gelado?
function geloFinoAplica(player, sample, rules) {
  const n = nivel(player, 'gelo_fino');
  if (!n) return false;
  const v = sample.val;
  if (!sample.isJoker && v === 7) return true;
  if (n >= 2 && !sample.isJoker && v === 8) return true;
  if (n === 3) return (v === 10 && rules.p10) || (v === 15 && rules.p2) || (sample.isJoker && rules.pjoker);
  return false;
}

/* Depois de uma jogada que não terminou a partida:
   - Ponta de Faca (se queimou): Marca o próximo (I), o próximo e o anterior (II)
     ou todos os outros (III). Vem depois da contagem de queimas do Marcado, então
     a queima que marca não gasta a marca nova;
   - Gelo Fino: o próximo fica Gelado;
   - Rasteira: guarda quem é o próximo; se ele recolher logo em seguida, fica Desfalcado. */
function aposJogada(state, player, sample, burned, playAgain, E = null) {
  if (!state.escalada) return;
  const idx = state.players.indexOf(player);
  const prox = state.players[vizinho(state, idx, 1)];
  const pf = nivel(player, 'ponta_de_faca');
  if (burned && pf) {
    let alvos = [prox];
    if (pf === 2) alvos.push(state.players[vizinho(state, idx, -1)]);
    if (pf === 3) alvos = state.players.filter(p => p !== player && !p.escaped);
    alvos = alvos.filter((p, i) => p && p !== player && !p.escaped && alvos.indexOf(p) === i);
    if (alvos.length) {
      alvos.forEach(a => aplicarEstado(state, a, 'marcado', { por: player.id }, E));
      efeito(E, player, 'ponta_de_faca', { alvos: alvos.map(a => a.id) });
    }
  }
  if (prox && prox !== player && geloFinoAplica(player, sample, state.rules)) {
    aplicarEstado(state, prox, 'gelado', {}, E);
    efeito(E, player, 'gelo_fino', { alvos: [prox.id] });
  }
  state.rasteira = (!playAgain && prox && prox !== player && nivel(player, 'rasteira'))
    ? { de: player.id, alvo: prox.id } : null;
}

/* ---- Recolher ----------------------------------------------------------------
   Plano de quem recolhe, a partir da ação { seguro, escudoIds }:
   - Seguro de Monte: leva só a metade de cima (arredondada para cima; o monte
     precisa ter 2 cartas ou mais). No nível III a metade que fica é queimada;
   - Escudo: gasta 1 para queimar 2 cartas à escolha entre as que vai levar
     (ou 1, se levar só 1). Com Coração Quente III, gastar tira os seus estados.
   estrito (PICKUP_PILE): opção que não vale recusa a ação, sem mexer na mesa.
   tolerante (carta fechada que não serviu): opção que não vale é ignorada. */
function planoRecolher(state, player, action = {}, tolerante = false) {
  const n = state.discard.length;
  let seguro = !!action.seguro;
  if (seguro && !(podeUsar(player, 'seguro_de_monte') && n >= 2)) {
    if (!tolerante) return { ok: false };
    seguro = false;
  }
  const k = seguro ? Math.ceil(n / 2) : n;
  const levar = state.discard.slice(n - k);
  const ficar = state.discard.slice(0, n - k);
  let escudo = [];
  const ids = Array.isArray(action.escudoIds) ? action.escudoIds : [];
  if (ids.length) {
    const unicos = new Set(ids);
    const cartas = levar.filter(c => unicos.has(c.id));
    const valido = (player.escudos || 0) > 0 && unicos.size === ids.length
      && cartas.length === ids.length && ids.length === Math.min(2, levar.length);
    if (valido) escudo = cartas;
    else if (!tolerante) return { ok: false };
  }
  return {
    ok: true, seguro, levar, ficar, escudo,
    queimarFicar: seguro && nivel(player, 'seguro_de_monte') === 3,
    levados: levar.length - escudo.length
  };
}

// Grupos do monte (quem jogou o quê) depois de levar as cartas de cima: ficam as k de baixo
function gruposDeBaixo(grupos, k) {
  const out = [];
  let resta = k;
  for (const g of grupos) {
    if (resta <= 0) break;
    const cards = g.cards.slice(0, resta);
    resta -= cards.length;
    out.push({ ...g, cards });
  }
  return out;
}

// Executa o plano (o motor já zerou as regras ativas do monte). Devolve quantas cartas
// foram para a mão.
function executarRecolher(state, player, plano, E = null) {
  const fora = new Set(plano.escudo.map(c => c.id));
  plano.levar.forEach(c => { c.public = true; });
  player.hand.push(...plano.levar.filter(c => !fora.has(c.id)));
  if (plano.escudo.length) {
    player.escudos -= 1;
    state.burnedCount = (state.burnedCount || 0) + plano.escudo.length;
    E && E.push({ type: 'efeito', playerId: player.id, id: 'escudo', cards: plano.escudo.slice() });
    if (nivel(player, 'coracao_quente') === 3 && player.estados) {
      Object.keys(player.estados).forEach(id => removerEstado(player, id, E, 'escudo'));
    }
  }
  if (plano.seguro) {
    usar(player, 'seguro_de_monte');
    efeito(E, player, 'seguro_de_monte', { ficaram: plano.ficar.length, queimadas: plano.queimarFicar });
  }
  if (plano.queimarFicar || !plano.ficar.length) {
    state.burnedCount = (state.burnedCount || 0) + (plano.queimarFicar ? plano.ficar.length : 0);
    state.discard = [];
    state.discardPlayGroups = [];
  } else {
    state.discardPlayGroups = gruposDeBaixo(state.discardPlayGroups || [], plano.ficar.length);
    state.discard = plano.ficar;
  }
  return plano.levados;
}

/* Rasteira: quem recolheu logo depois da jogada de quem tem a melhoria fica
   Desfalcado. A vez de quem recolhe acaba agora e já desconta 1, por isso +1. */
function aoRecolherRasteira(state, player, E = null) {
  const r = state.rasteira;
  state.rasteira = null;
  if (!r || r.alvo !== player.id) return;
  const de = state.players.find(p => p.id === r.de);
  const n = nivel(de, 'rasteira');
  if (!n) return;
  const opc = n === 3 ? { vezes: 999, ateBaralho: true } : { vezes: (n === 1 ? 2 : 3) + 1 };
  aplicarEstado(state, player, 'desfalcado', opc, E);
  efeito(E, de, 'rasteira', { alvos: [player.id] });
}

/* ---- Carta fechada ---------------------------------------------------------------
   Rede de Segurança: a carta virada não serviu; ela volta (agora conhecida) e a
   pessoa escolhe outra. Só vale para carta que ela ainda não conhecia e quando há
   outra fechada para escolher. */
function redeSalva(state, player, carta) {
  return !!state.escalada && !carta.espiada && player.closed.length > 0 && podeUsar(player, 'rede_de_seguranca');
}

const Mods = {
  T_PADRAO, T_MIN, T_MAX,
  REGISTRO, porId: (id) => POR_ID.get(id) || null, compativel,
  nivel, temEstado, contarEstados, vulneravel, tamanhoMao, so1Carta, cartaBloqueadaPorEstado,
  aplicarEstado, removerEstado, tickEstados, aoQueimar, aoBaralhoAcabar, aoRecolher,
  copiarCampos, prepararJogador,
  // A2: efeitos do andar 1
  usos, podeUsar, usar, maoInicial, aposDistribuir, queimaExtra, limiteDo7, geloFinoAplica,
  aposJogada, planoRecolher, executarRecolher, aoRecolherRasteira, redeSalva
};

export { Mods };
