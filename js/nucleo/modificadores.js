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
// peso: chance relativa de a melhoria ser sorteada dentro do naipe (1 = normal).
// Um poder forte demais fica mais raro em vez de mais fraco (balanceamento da A5).
function m(id, naipe, andar, nome, niveis, etapa, precisa = null, peso = 1) {
  return {
    id, familia: andar === 3 ? 'lendario' : 'melhoria', naipe, andar, nome,
    niveis, raridade: andar === 3 ? 'lendario' : null, etapa, precisa, peso
  };
}
const MELHORIAS = [
  // ♠ Espadas: queimar e correr
  m('nove_ardente', '♠', 1, 'Nove Ardente', ['Seu 9 queima o monte e você joga de novo, 1x por partida', '2x por partida', 'Sempre'], 'A2'),
  m('trinca_fatal', '♠', 1, 'Trinca Fatal', ['4 iguais de uma vez queimam e você joga de novo', '3 iguais de uma vez queimam e você joga de novo', '3 iguais queimam, você joga de novo e o próximo jogador fica 🎯 Marcado'], 'A2'),
  m('ponta_de_faca', '♠', 1, 'Ponta de Faca', ['Quando você queima o monte, o próximo jogador fica 🎯 Marcado', 'Marca o próximo e o anterior', 'Marca todos os bots'], 'A2'),
  m('mao_enxuta', '♠', 2, 'Mão Enxuta', ['**Seu T −1.** Quando sua mão esvazia com uma jogada, o monte queima (1x por partida)', '2x por partida', 'Sempre'], 'B1'),
  m('cinzas', '♠', 2, 'Cinzas', ['Quando o monte é queimado, **por qualquer um**, você queima 1 carta sua de valor até 5', 'Até 8', 'Qualquer valor'], 'B1'),
  m('atalho', '♠', 3, 'Atalho', ['Com a **mão vazia e ainda havendo baralho**, você pode jogar suas cartas abertas da mesa antes de comprar. *Precisa de Mão Enxuta + Nove Ardente ou Trinca Fatal.*'], 'B1'),
  // ♥ Copas: aguentar o tranco
  m('coracao_quente', '♥', 1, 'Coração Quente', ['Começa a partida com 2 🛡️', '3 🛡️', '3 🛡️, e gastar um Escudo também tira seus estados'], 'A2'),
  m('seguro_de_monte', '♥', 1, 'Seguro de Monte', ['2x por partida: ao recolher, leva só a metade de cima', '3x', '4x'], 'A2'),
  m('rede_de_seguranca', '♥', 1, 'Rede de Segurança', ['1x por partida: se a carta fechada não servir, ela volta e você escolhe outra', '2x', '2x, e você espia 1 fechada no começo'], 'A2'),
  m('revide', '♥', 1, 'Revide', ['1x por partida: depois de recolher o monte, você joga em seguida', '2x por partida', '3x por partida'], 'C1'),
  m('troco', '♥', 2, 'Troco', ['Quando você recolhe o monte, quem jogou a carta de cima recebe 1 carta da sua mão, à sua escolha', '2 cartas', '3 cartas'], 'B1'),
  m('folego_longo', '♥', 2, 'Fôlego Longo', ['Vencer um boss recupera +1 vida extra', 'E escapar em 1º tem 25% de chance de recuperar 1 vida', 'E +1 vida máxima'], 'B1'),
  m('coracao_de_pedra', '♥', 3, 'Coração de Pedra', ['Você **nunca recolhe mais de 5 cartas**: as que passarem disso são queimadas. *Precisa de Seguro de Monte + Troco.*'], 'B1'),
  // ♦ Ouros: mão cheia
  m('bolso_fundo', '♦', 1, 'Bolso Fundo', ['Começa a partida com T+1 cartas na mão', '**Seu T +1**', '**Seu T +2**'], 'A2'),
  m('dois_na_manga', '♦', 1, 'Dois na Manga', ['Começa com um 2 extra na mão', 'Um 2 e um 10 extras', 'Dois 2 e um 10 extras'], 'A2', { p2: true }, 0.3), // peso 0,3: vale +10 a +18 pontos, então fica mais rara (A5)
  m('eco', '♦', 1, 'Eco', ['Jogar o mesmo valor da carta do topo deixa você jogar de novo', 'E a jogada extra é livre (qualquer carta, como depois do 2)', 'Livre, e o próximo jogador fica 🎯 Marcado'], 'C1'),
  m('olho_magico', '♦', 1, 'Olho Mágico', ['Na preparação, espia 1 carta fechada', 'Espia 2', 'Espia as 3'], 'A2'),
  m('troca_ousada', '♦', 2, 'Troca Ousada', ['Na preparação, troca 1 carta fechada com uma da mão', '2 trocas', '3 trocas'], 'B1'),
  m('avalanche', '♦', 2, 'Avalanche', ['Jogar 2 iguais ou mais deixa o próximo ⚓ Sobrecarregado', 'Sobrecarregado com +2', 'Todos os bots ficam Sobrecarregados'], 'B1'),
  m('fortuna', '♦', 3, 'Fortuna', ['Com **5 cartas ou mais na mão** no início da sua vez, você pode fazer **duas jogadas seguidas**: a segunda de outro valor, igual ou maior que a primeira. *Precisa de Bolso Fundo nível II ou mais + Avalanche.*'], 'B1'),
  // ♣ Paus: atrapalhar a mesa
  m('sete_afiado', '♣', 1, 'Sete Afiado', ['Seu 7 exige 5 ou menos', '4 ou menos', '3 ou menos'], 'A2', { p7: true }),
  m('gelo_fino', '♣', 1, 'Gelo Fino', ['Seu 7 deixa o próximo ❄️ Gelado', 'Seus 7 e 8 gelam', 'Qualquer especial seu (2, 7, 10, Coringa) gela'], 'A2'),
  m('rasteira', '♣', 1, 'Rasteira', ['Se o próximo jogador recolhe o monte logo depois da sua jogada, fica ✂️ Desfalcado por 3 vezes', 'Desfalcado até o baralho acabar', 'Desfalcado até o baralho acabar e ❄️ Gelado'], 'A2'),
  m('xeque', '♣', 1, 'Xeque', ['Se o próximo jogador recolhe um monte de 5 cartas ou mais logo depois da sua jogada, você queima sua menor carta', 'Qualquer monte', 'Qualquer monte, e queima 2 se o monte tinha 8 cartas ou mais'], 'C1'),
  m('mao_do_ladrao', '♣', 2, 'Mão do Ladrão', ['1x por partida: troca uma carta da sua mão por uma carta aberta de um bot', '2x', '2x, ou troca às cegas com uma carta da mão do bot'], 'B1'),
  m('interrogatorio', '♣', 2, 'Interrogatório', ['Bots ❄️ ou ✂️ mostram 1 carta da mão para você', '2 cartas', 'A mão inteira'], 'B1'),
  m('inverno', '♣', 3, 'Inverno', ['Todos os bots começam a partida ❄️ Gelados, e o 7 **de qualquer um** obedece ao seu Sete Afiado. *Precisa de Sete Afiado + Gelo Fino.*'], 'B1')
];

/* ---- Textos para quem joga (teste jogado, 2026-12-01: "explicar melhor os poderes") ----
   explica: para que serve, em uma frase. niveis: o texto completo de cada nível, sem
   abreviação ("2x", "Sempre") e sem a sigla T. O registro acima continua igual à spec. */
const AJUDA = {
  nove_ardente: {
    explica: 'Transforma o 9 numa carta que limpa a mesa: o monte é queimado e você joga de novo.',
    niveis: ['1 vez por partida, jogar um 9 queima o monte e você joga de novo.', '2 vezes por partida, jogar um 9 queima o monte e você joga de novo.', 'Todo 9 que você joga queima o monte e você joga de novo.']
  },
  trinca_fatal: {
    explica: 'Jogar várias cartas iguais de uma vez vira uma queima: o monte some e você joga de novo.',
    niveis: ['Jogar 4 cartas iguais de uma vez queima o monte e você joga de novo.', 'Jogar 3 ou mais cartas iguais de uma vez queima o monte e você joga de novo.', 'Jogar 3 ou mais cartas iguais de uma vez queima o monte, você joga de novo e o próximo jogador fica Marcado.']
  },
  ponta_de_faca: {
    explica: 'Cada queima sua deixa adversários Marcados: se um Marcado recolher o monte, você queima a carta mais baixa da sua mão.',
    niveis: ['Quando você queima o monte, o próximo jogador fica Marcado.', 'Quando você queima o monte, o próximo e o anterior ficam Marcados.', 'Quando você queima o monte, todos os adversários ficam Marcados.']
  },
  coracao_quente: {
    explica: 'Escudos protegem quando você recolhe o monte: gastando 1, todas as cartas dos 2 menores valores recolhidos são queimadas (por exemplo, todos os 3 e todos os 4).',
    niveis: ['Você começa cada partida com 2 escudos.', 'Você começa cada partida com 3 escudos (o máximo).', 'Você começa com 3 escudos, e gastar um escudo também tira os seus estados (Gelado, Marcado, Desfalcado e Sobrecarregado).']
  },
  seguro_de_monte: {
    explica: 'Ao recolher o monte, você pode levar só a metade de cima. A metade de baixo fica na mesa para o próximo jogador.',
    niveis: ['2 vezes por partida, ao recolher o monte, você leva só a metade de cima.', '3 vezes por partida, ao recolher o monte, você leva só a metade de cima.', '4 vezes por partida, ao recolher o monte, você leva só a metade de cima.']
  },
  rede_de_seguranca: {
    explica: 'Protege a jogada às cegas: se a carta fechada que você virou não servir, ela volta para a mesa (agora você sabe qual é) e você escolhe outra.',
    niveis: ['1 vez por partida, a carta fechada que não serve volta e você escolhe outra.', '2 vezes por partida, a carta fechada que não serve volta e você escolhe outra.', '2 vezes por partida, a carta fechada que não serve volta e você escolhe outra; e você já começa vendo 1 das suas fechadas.']
  },
  bolso_fundo: {
    explica: 'Mais cartas na mão: mais opções de jogada e mais chance de ter a carta certa na hora.',
    niveis: ['Você começa a partida com 1 carta a mais na mão.', 'Enquanto houver baralho, você completa a mão até 4 cartas, em vez de 3.', 'Enquanto houver baralho, você completa a mão até 5 cartas, em vez de 3.']
  },
  dois_na_manga: {
    explica: 'Cartas especiais garantidas desde o começo: o 2 vai em cima de qualquer carta, e o 10 queima o monte. É um poder raro: aparece menos nas ofertas.',
    niveis: ['Você começa cada partida com um 2 a mais na mão.', 'Você começa cada partida com um 2 e um 10 a mais na mão.', 'Você começa cada partida com dois 2 e um 10 a mais na mão.']
  },
  olho_magico: {
    explica: 'Você conhece cartas fechadas antes de virar: elas ficam de frente, com a borda tracejada.',
    niveis: ['Você vê 1 das suas cartas fechadas.', 'Você vê 2 das suas cartas fechadas.', 'Você vê as 3 cartas fechadas.']
  },
  sete_afiado: {
    explica: 'Seu 7 fica mais difícil de responder: o próximo precisa de uma carta ainda mais baixa (o 2 continua servindo).',
    niveis: ['Depois do seu 7, o próximo só pode jogar 5 ou menos (em vez de 7 ou menos).', 'Depois do seu 7, o próximo só pode jogar 4 ou menos.', 'Depois do seu 7, o próximo só pode jogar 3 ou menos.']
  },
  gelo_fino: {
    explica: 'Deixa o próximo jogador Gelado: na vez seguinte dele, ele só pode jogar 1 carta e não pode usar 2 nem 10.',
    niveis: ['Seu 7 deixa o próximo jogador Gelado.', 'Seus 7 e 8 deixam o próximo jogador Gelado.', 'Seus 7 e 8 e qualquer outra carta especial sua (2, 10 ou Coringa) deixam o próximo jogador Gelado.']
  },
  rasteira: {
    explica: 'Pune quem não consegue responder à sua jogada: Desfalcado completa a mão com 1 carta a menos (menos opções).',
    niveis: ['Se o próximo jogador recolher o monte logo depois da sua jogada, ele fica Desfalcado por 3 vezes.', 'Se o próximo jogador recolher o monte logo depois da sua jogada, ele fica Desfalcado até o baralho acabar.', 'Se o próximo jogador recolher o monte logo depois da sua jogada, ele fica Desfalcado até o baralho acabar e também Gelado.']
  },
  eco: {
    explica: 'Premia cobrir o topo com o mesmo valor (acontece em cerca de 1 a cada 8 jogadas): você se livra de mais cartas na mesma vez. A jogada extra é opcional: sem carta escolhida, o botão Jogar vira Passar a vez. Jogando as fechadas, se a fechada virada na jogada extra não servir, ela vai para a sua mão e a vez passa, sem recolher o monte (se você já conhecia a carta, vale a regra normal).',
    niveis: ['Quando você joga o mesmo valor da carta do topo, joga de novo (a carta seguinte precisa servir no monte).', 'Quando você joga o mesmo valor da carta do topo, joga de novo, e essa jogada extra é livre: qualquer carta serve, como depois do 2.', 'Quando você joga o mesmo valor da carta do topo, joga de novo com jogada livre, e o próximo jogador fica Marcado.']
  },
  xeque: {
    explica: 'Premia a carta que o próximo não consegue responder: quando ele recolhe, você se livra de uma carta. O 2, o 10 e o Coringa são guardados, e a sua última carta nunca é queimada.',
    niveis: ['Se o próximo jogador recolher um monte de 5 cartas ou mais logo depois da sua jogada, você queima a sua menor carta.', 'Se o próximo jogador recolher o monte logo depois da sua jogada, você queima a sua menor carta.', 'Se o próximo jogador recolher o monte logo depois da sua jogada, você queima a sua menor carta, ou as 2 menores se o monte tinha 8 cartas ou mais.']
  },
  revide: {
    explica: 'Depois de recolher, você não espera a volta: joga logo em seguida, com o monte vazio, e pode se livrar do que acabou de pegar.',
    niveis: ['1 vez por partida: depois de recolher o monte, você joga em seguida.', '2 vezes por partida: depois de recolher o monte, você joga em seguida.', '3 vezes por partida: depois de recolher o monte, você joga em seguida.']
  },
  // Estados e escudo
  marcado: { explica: 'Se recolher o monte enquanto Marcado, quem marcou queima a carta mais baixa da própria mão. Dura até recolher ou até o monte ser queimado 2 vezes.' },
  gelado: { explica: 'Na próxima vez, só pode jogar 1 carta (sem grupos de iguais) e não pode usar 2 nem 10.' },
  desfalcado: { explica: 'Completa a mão com 1 carta a menos enquanto durar.' },
  sobrecarregado: { explica: 'Completa a mão com 1 carta a mais: mais cartas para se livrar. Dura até queimar o monte ou o baralho acabar.' },
  escudo: { explica: 'Ao recolher o monte, gaste 1 escudo para queimar todas as cartas dos 2 menores valores recolhidos (por exemplo, todos os 3 e todos os 4). Máximo de 3.' }
};
/* O que muda ao evoluir uma melhoria (oferta "Evoluir"), por salto de nível: '12' (I → II),
   '23' (II → III) e '13' (I → III, quando a oferta vem rara). Pedido do Eduardo: deixar claro
   o que está sendo adicionado. */
const MUDA = {
  nove_ardente: { 12: '+1 uso: 2 vezes por partida', 23: 'Sem limite: todo 9 queima', 13: 'Sem limite: todo 9 queima' },
  trinca_fatal: { 12: 'Basta 3 iguais de uma vez (antes, 4)', 23: 'E o próximo jogador fica Marcado', 13: 'Basta 3 iguais (antes, 4), e o próximo fica Marcado' },
  ponta_de_faca: { 12: 'Marca também o jogador anterior', 23: 'Marca todos os adversários', 13: 'Marca todos os adversários' },
  coracao_quente: { 12: '+1 escudo: começa com 3', 23: 'Gastar um escudo também tira os seus estados', 13: '+1 escudo (começa com 3), e gastar um tira os seus estados' },
  seguro_de_monte: { 12: '+1 uso: 3 vezes por partida', 23: '+1 uso: 4 vezes por partida', 13: '+2 usos: 4 vezes por partida' },
  rede_de_seguranca: { 12: '+1 uso: 2 vezes por partida', 23: 'E você já começa vendo 1 das suas fechadas', 13: '+1 uso (2 por partida), e começa vendo 1 fechada' },
  revide: { 12: '+1 uso: 2 vezes por partida', 23: '+1 uso: 3 vezes por partida', 13: '+2 usos: 3 vezes por partida' },
  bolso_fundo: { 12: 'Vale a partida toda: mão de 4 enquanto houver baralho', 23: 'Mão de 5 enquanto houver baralho', 13: 'Vale a partida toda: mão de 5 enquanto houver baralho' },
  dois_na_manga: { 12: '+ um 10 extra', 23: '+ outro 2 extra', 13: '+ outro 2 e um 10 extras' },
  olho_magico: { 12: 'Vê +1 fechada (2 no total)', 23: 'Vê as 3 fechadas', 13: 'Vê as 3 fechadas' },
  eco: { 12: 'A jogada extra fica livre: qualquer carta serve', 23: 'E o próximo jogador fica Marcado', 13: 'Jogada extra livre, e o próximo fica Marcado' },
  sete_afiado: { 12: 'O próximo só pode jogar 4 ou menos (antes, 5)', 23: 'O próximo só pode jogar 3 ou menos (antes, 4)', 13: 'O próximo só pode jogar 3 ou menos (antes, 5)' },
  gelo_fino: { 12: 'Seu 8 também gela', 23: 'Também gelam o 2, o 10 e o Coringa', 13: 'Também gelam o 8, o 2, o 10 e o Coringa' },
  rasteira: { 12: 'Desfalcado até o baralho acabar (antes, 3 vezes)', 23: 'E também fica Gelado', 13: 'Desfalcado até o baralho acabar e também Gelado' },
  xeque: { 12: 'Vale com qualquer monte (antes, só com 5 ou mais)', 23: 'Queima 2 cartas se o monte tinha 8 ou mais', 13: 'Vale com qualquer monte, e queima 2 se tinha 8 ou mais' }
};
const textoMuda = (id, de, para) => (MUDA[id] && MUDA[id][`${de}${para}`]) || '';

// Texto completo do nível n (1 a 3) de uma melhoria; para os outros itens, o efeito do registro
function textoNivel(id, n) {
  const a = AJUDA[id];
  if (a && a.niveis && a.niveis[n - 1]) return a.niveis[n - 1];
  const x = POR_ID.get(id);
  return x ? (x.niveis ? x.niveis[Math.max(0, n - 1)] : x.efeito || '') : '';
}
const explicacao = (id) => (AJUDA[id] && AJUDA[id].explica) || '';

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

/* ---- Relíquias de boss (spec 8.1) -------------------------------------------
   raridade: 'epico' | 'mitico'; boss: de qual boss é o conjunto próprio (null = geral).
   etapa: onde o efeito é implementado (A3: partida; A4: run, como vidas e níveis). */
function rel(id, nome, raridade, efeito, boss = null, etapa = 'A3', precisa = null) {
  return { id, familia: 'reliquia', nome, raridade, efeito, boss, etapa, precisa };
}
const TALISMA = '+1 nível em todas as suas melhorias daquele naipe (até III) e +1 na afinidade dele';
const RELIQUIAS = [
  rel('talisma_espadas', 'Talismã de Espadas', 'epico', TALISMA, null, 'A3'),
  rel('talisma_copas', 'Talismã de Copas', 'epico', TALISMA, null, 'A3'),
  rel('talisma_ouros', 'Talismã de Ouros', 'epico', TALISMA, null, 'A3'),
  rel('talisma_paus', 'Talismã de Paus', 'epico', TALISMA, null, 'A3'),
  rel('coracao_extra', 'Coração Extra', 'epico', '+1 vida máxima e recupera 1 vida', null, 'A4'),
  rel('coringa_particular', 'Coringa Particular', 'epico', 'Começa cada partida com um Coringa na mão (precisa de Coringa nas regras)', null, 'A3', { pjoker: true }),
  rel('catalisador', 'Catalisador', 'mitico', 'Melhorias no nível I contam como II, e todos os efeitos "1x por partida" ganham +1 uso'),
  rel('escudo_de_monte', 'Escudo de Monte', 'mitico', '1x por partida: em vez de recolher o monte, ele é queimado'),
  rel('pa_do_coveiro', 'Pá do Coveiro', 'epico', 'seus 10 queimam e você joga de novo (se as regras já fazem isso, também queimam sua menor carta)', 'coveiro', 'A3', { p10: true }),
  rel('lapide', 'Lápide', 'mitico', 'quando você queima o monte, o próximo jogador compra 1 carta', 'coveiro'),
  rel('cetro_de_gelo', 'Cetro de Gelo', 'epico', 'eleva Sete Afiado e Gelo Fino para III (se você as tiver) e o seu 7 não deixa fugir com o 2', 'rainha', 'A3', { p7: true }),
  rel('coroa_gelada', 'Coroa Gelada', 'mitico', '1x por partida, o próximo jogador perde a vez', 'rainha'),
  rel('bolsa_do_barao', 'Bolsa do Barão', 'epico', 'quando você recolhe o monte, o próximo jogador fica ⚓ +2', 'barao'),
  rel('heranca', 'Herança', 'mitico', 'ao recolher, você escolhe até 3 cartas recolhidas para queimar', 'barao'),
  rel('caco_de_espelho', 'Caco de Espelho', 'epico', 'você vê todas as suas fechadas e eleva Olho Mágico para III (se você a tiver)', 'espelho'),
  rel('reflexo', 'Reflexo', 'mitico', '1x por partida, quando você teria que recolher o monte, quem recolhe é o jogador anterior', 'espelho')
];

/* ---- Pactos (spec 8.1; Modo II, etapa B3: por enquanto só dados) ---- */
function pacto(id, nome, ganho, preco) {
  return { id, familia: 'pacto', nome, ganho, preco, raridade: 'pacto', etapa: 'B3' };
}
const PACTOS = [
  pacto('pacto_do_coringa', 'Pacto do Coringa', 'Todas as suas melhorias +1 nível (até III)', 'Seu T −1 para sempre'),
  pacto('pacto_de_sangue', 'Pacto de Sangue', 'Toda melhoria nova chega com +1 raridade', '−1 vida máxima'),
  pacto('pacto_do_mercador', 'Pacto do Mercador', 'Ofertas mostram 4 opções, e a Bodega tem 1 produto a mais', 'Você recebe 1 maldição a cada boss vencido'),
  pacto('pacto_do_fogo', 'Pacto do Fogo', 'Todas as suas queimas também queimam a menor carta da sua mão', 'A Fogueira não cura mais')
];

/* ---- Traços dos bots (spec 8.2): reaproveitam o efeito de uma melhoria ----
   Os 5 primeiros são os básicos do Modo I; Gélido e Sabotador entram no Modo II. */
function traco(id, nome, igualA, melhoria, etapa) {
  return { id, familia: 'traco', nome, igualA, melhoria, etapa };
}
const TRACOS = [
  traco('acumulador', 'Acumulador', 'Bolso Fundo', 'bolso_fundo', 'A3'),
  traco('incendiario', 'Incendiário', 'Nove Ardente', 'nove_ardente', 'A3'),
  traco('trapaceiro', 'Trapaceiro', 'Dois na Manga', 'dois_na_manga', 'A3'),
  traco('teimoso', 'Teimoso', 'Seguro de Monte', 'seguro_de_monte', 'A3'),
  traco('sortudo', 'Sortudo', 'Rede de Segurança', 'rede_de_seguranca', 'A3'),
  traco('gelido', 'Gélido', 'Gelo Fino (aplica ❄️ em você)', 'gelo_fino', 'B2'),
  traco('sabotador', 'Sabotador', 'Rasteira (aplica ✂️ em você)', 'rasteira', 'B2')
];

/* ---- Bosses (spec 8.3). Modo I: só a regra fixa (A3). Intenção no Modo II (B3),
   2ª fase no Modo III (C3): por enquanto só o texto. ---- */
function boss(id, ordem, nome, regra, intencao, faseDois, precisaTexto, precisa = null) {
  return { id, familia: 'boss', ordem, nome, regra, intencao, faseDois, precisaTexto, precisa, etapa: 'A3' };
}
const BOSSES = [
  boss('coveiro', 5, 'O Coveiro', 'O **seu 10 não queima**: vale como um 10 comum',
    '⏳4 **Cova:** enterra a carta do topo do monte como uma das suas fechadas', 'Seus 9 também não queimam (se queimavam)', '10 queimando', { p10: true }),
  boss('rainha', 10, 'Rainha do Gelo', 'Os 7 de todos exigem **5 ou menos**',
    '⏳3 **Nevasca:** deixa você ❄️ Gelado', 'O 2 não pode ser jogado sobre o 7 dela', '7 ligado', { p7: true }),
  boss('barao', 15, 'Barão do Monte', 'Sempre que você recolhe o monte, também compra **2 cartas** do baralho',
    '⏳4 **Cobrança:** você fica ⚓ Sobrecarregado +1', 'A compra extra sobe para 3, ou 2 do monte de queimadas se o baralho acabou', '—'),
  boss('espelho', 20, 'O Espelho', 'Suas abertas começam **viradas para baixo**: 6 fechadas, nenhuma aberta e nenhuma troca na preparação',
    '⏳3 **Reflexo:** troca uma carta aberta dele com uma das suas',
    '**Máscaras:** a cada 3 vezes dele, alterna a regra do Coveiro, da Rainha e do Barão, e a intenção mostra a próxima máscara (como Leshy em Inscryption)', '—')
];

const REGISTRO = Object.freeze([...ESTADOS, ...MELHORIAS, ...DUOS, ...RELIQUIAS, ...PACTOS, ...TRACOS, ...BOSSES].map(Object.freeze));

/* ---- Experimentais: em teste, fora do sorteio e da spec (hoje nenhuma) ------------
   Eco, Xeque e Revide passaram por aqui (C1) e entraram no andar 1 em 2026-12-01. */
const EXPERIMENTAIS = Object.freeze([]);
const POR_ID = new Map([...REGISTRO, ...EXPERIMENTAIS].map(x => [x.id, x]));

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
  return (card.val === 10 && r.p10 && !dezSemPoder(state, player)) || (card.val === 15 && r.p2);
}

/* Aplica um estado (substitui o que houver do mesmo tipo).
   opcoes: { por } para Marcado; { mais } para Sobrecarregado com +2. */
/* A mesa esfria: com o baralho vazio e muitas vezes sem ninguém se livrar de cartas
   (o mesmo critério da IA para "travada", 12 vezes por jogador), nenhum estado novo é
   aplicado. Sem isso, Gelo Fino e Rasteira podem congelar dois jogadores num ciclo sem fim. */
function mesaEsfriou(state) {
  if (!state || !state.stall || (state.deck && state.deck.length > 0)) return false;
  const ativos = state.players.filter(p => !p.escaped).length;
  return state.stall.sinceProgress >= 12 * ativos;
}
function aplicarEstado(state, player, id, opcoes = {}, E = null) {
  const def = POR_ID.get(id);
  if (!def || def.familia !== 'estado' || !player || player.escaped) return false;
  if (mesaEsfriou(state)) return false;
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

/* A menor carta de alguém, para um poder queimar (Marcado, Xeque): da mão; com a mão
   vazia, das abertas da mesa; sem abertas, das fechadas. O 2, o 10 e o Coringa contam
   como as maiores (ninguém quer perdê-los). Nunca a última carta: escapar fica para
   uma jogada. Tira a carta do lugar e devolve (ou null). */
function tirarMenorCarta(state, quem) {
  const sobra = quem.hand.length + quem.open.length + quem.closed.length + state.deck.length - 1;
  if (sobra <= 0) return null;
  const zona = quem.hand.length ? quem.hand : quem.open.length ? quem.open : quem.closed;
  if (!zona.length) return null;
  let k = 0;
  zona.forEach((c, j) => { if (valorBaixo(c) < valorBaixo(zona[k])) k = j; });
  return zona.splice(k, 1)[0];
}

/* Alguém recolheu o monte estando Marcado: quem marcou queima a sua menor carta
   (da mão, ou da mesa quando a mão está vazia; teste jogado, 2026-12-01). */
function aoRecolher(state, player, E = null) {
  if (!state.escalada || !temEstado(player, 'marcado')) return;
  const porId = player.estados.marcado.por;
  removerEstado(player, 'marcado', E, 'disparou');
  const quem = state.players.find(p => p.id === porId);
  if (!quem || quem.escaped || quem === player) return;
  const carta = tirarMenorCarta(state, quem);
  if (!carta) return;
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
  if (p.mesaInicial != null) o.mesaInicial = p.mesaInicial;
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
  nove_ardente: (n) => (n === 3 ? Infinity : n),
  // nunca sem limite: dois jogadores com Seguro sempre recolheriam metades para sempre
  seguro_de_monte: (n) => n + 1,
  rede_de_seguranca: (n) => (n === 1 ? 1 : 2),
  revide: (n) => n,
  escudo_de_monte: () => 1,
  coroa_gelada: () => 1,
  reflexo: () => 1
};
function usos(player, id) {
  return (player && player.usedOnce && player.usedOnce[id]) || 0;
}
function podeUsar(player, id) {
  const n = nivel(player, id);
  if (!n) return false;
  // Catalisador: todo efeito com limite por partida ganha +1 uso
  const lim = LIMITE_USOS[id] ? LIMITE_USOS[id](n) + (nivel(player, 'catalisador') ? 1 : 0) : Infinity;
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

/* Antes de distribuir: separa do baralho embaralhado as cartas extras de cada lugar,
   para elas virem sempre (se o baralho as tiver: nenhuma carta é criada):
   - Dois na Manga: o 2 (e o 10);
   - Coringa Particular: um Coringa (se houver Coringa nas regras).
   Na ordem dos lugares: a mesma semente dá o mesmo resultado.
   Devolve { [id do lugar]: [cartas] }. */
function reservarExtras(deck, slots, cfgDe, rules) {
  const reservas = {};
  slots.forEach(slot => {
    const p = { mods: (cfgDe(slot) || {}).mods };
    const pegar = (pred) => { const i = deck.findIndex(pred); if (i !== -1) (reservas[slot.id] = reservas[slot.id] || []).push(deck.splice(i, 1)[0]); };
    for (const val of DOIS_NA_MANGA[nivel(p, 'dois_na_manga')] || []) pegar(c => !c.isJoker && c.val === val);
    if (nivel(p, 'coringa_particular') && rules.pjoker) pegar(c => c.isJoker);
  });
  return reservas;
}

/* Depois de distribuir:
   - Coração Quente: escudos iniciais (máximo 3);
   - O Espelho: as abertas de quem está na run viram fechadas;
   - Olho Mágico, Rede de Segurança III e Caco de Espelho: fechadas espiadas (card.espiada). */
function aposDistribuir(state) {
  state.players.forEach(p => {
    // O Espelho: as abertas de quem está na run começam viradas (6 fechadas, nenhuma aberta)
    if (bossAtivo(state, 'espelho') && ehAlvo(state, p)) {
      p.closed.push(...p.open);
      p.open = [];
    }
    p.mesaInicial = p.open.length + p.closed.length; // para a vitória limpa
    const cq = nivel(p, 'coracao_quente');
    if (cq) p.escudos = Math.min(3, (p.escudos || 0) + (cq === 1 ? 2 : 3));
    const espiar = nivel(p, 'caco_de_espelho') ? p.closed.length // Caco de Espelho: vê todas
      : Math.min(p.closed.length, nivel(p, 'olho_magico') + (nivel(p, 'rede_de_seguranca') === 3 ? 1 : 0));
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
    if (n < 3) usar(player, 'nove_ardente');
    queima = true;
    deNovo = true;
    efeito(E, player, 'nove_ardente');
  }
  // Pá do Coveiro: o 10 queima e você joga de novo; se a regra já dá jogar de novo,
  // queima também a sua menor carta da mão
  if (sample.val === 10 && state.rules.p10 && nivel(player, 'pa_do_coveiro') && !dezSemPoder(state, player)) {
    queima = true;
    deNovo = true;
    if (state.rules.after10 === 'again' && player.hand.length > 0) {
      let i = 0;
      player.hand.forEach((c, k) => { if (c.val < player.hand[i].val) i = k; });
      const c = player.hand.splice(i, 1)[0];
      state.burnedCount = (state.burnedCount || 0) + 1;
      efeito(E, player, 'pa_do_coveiro', { card: c });
    } else efeito(E, player, 'pa_do_coveiro');
  }
  const tf = nivel(player, 'trinca_fatal');
  if (tf && count >= (tf === 1 ? 4 : 3)) {
    queima = true;
    deNovo = true;
    efeito(E, player, 'trinca_fatal');
    if (tf === 3) { // Trinca Fatal III: o próximo jogador fica Marcado
      const prox = state.players[vizinho(state, state.players.indexOf(player), 1)];
      if (prox && prox !== player && !prox.escaped) aplicarEstado(state, prox, 'marcado', { por: player.id }, E);
    }
  }
  return queima ? { queima, deNovo } : null;
}

// Sete Afiado: o 7 de quem tem exige 6, 5 ou 4 ou menos
function limiteDo7(player) {
  const n = nivel(player, 'sete_afiado');
  return n ? 6 - n : 7;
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
  state.xeque = (!playAgain && prox && prox !== player && nivel(player, 'xeque'))
    ? { de: player.id, alvo: prox.id } : null;
  // Lápide: quando você queima, o próximo compra 1 carta
  if (burned && nivel(player, 'lapide') && prox && prox !== player && state.deck.length > 0) {
    prox.hand.push(state.deck.shift());
    E && E.push({ type: 'flight', fx: { kind: 'DRAW', actorId: prox.id, count: 1 } });
    efeito(E, player, 'lapide', { alvos: [prox.id] });
  }
  // Coroa Gelada (pedida na jogada): o próximo perde a vez
  if (state.coroaPendente === player.id) {
    state.coroaPendente = null;
    if (prox && prox !== player) {
      state.pularVez = prox.id;
      efeito(E, player, 'coroa_gelada', { alvos: [prox.id] });
    }
  }
}

/* ---- Recolher ----------------------------------------------------------------
   Plano de quem recolhe, a partir da ação { seguro, escudo, herancaIds }:
   - Seguro de Monte: leva só a metade de cima (arredondada para cima; o monte
     precisa ter 2 cartas ou mais);
   - Escudo: gasta 1 para queimar TODAS as cartas dos 2 menores valores entre as que
     vai levar (Coringa fora). Ex.: três 3, dois 4 e dois 5 → queima os 3 e os 4.
     Com Coração Quente III, gastar tira os seus estados;
   - Herança: até 3 cartas à escolha entre as que vai levar (fora as do Escudo).
   estrito (PICKUP_PILE): opção que não vale recusa a ação, sem mexer na mesa.
   tolerante (carta fechada que não serviu): opção que não vale é ignorada. */
// Escudo: todas as cartas dos 2 menores valores (o Coringa não conta)
function cartasDoEscudo(cartas) {
  const valores = [...new Set(cartas.filter(c => !c.isJoker).map(c => c.val))].sort((a, b) => a - b).slice(0, 2);
  return cartas.filter(c => !c.isJoker && valores.includes(c.val));
}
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
  if (action.escudo) {
    const cartas = cartasDoEscudo(levar);
    if ((player.escudos || 0) > 0 && cartas.length) escudo = cartas;
    else if (!tolerante) return { ok: false };
  }
  // Herança: até 3 cartas das que vai levar, queimadas sem custo (fora as do Escudo)
  let heranca = [];
  const hIds = Array.isArray(action.herancaIds) ? action.herancaIds : [];
  if (hIds.length) {
    const unicos = new Set(hIds);
    const noEscudo = new Set(escudo.map(c => c.id));
    const cartas = levar.filter(c => unicos.has(c.id) && !noEscudo.has(c.id));
    const valido = nivel(player, 'heranca') > 0 && unicos.size === hIds.length && hIds.length <= 3 && cartas.length === hIds.length;
    if (valido) heranca = cartas;
    else if (!tolerante) return { ok: false };
  }
  return {
    ok: true, seguro, levar, ficar, escudo, heranca,
    levados: levar.length - escudo.length - heranca.length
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
  const fora = new Set([...plano.escudo, ...(plano.heranca || [])].map(c => c.id));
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
  if (plano.heranca && plano.heranca.length) {
    state.burnedCount = (state.burnedCount || 0) + plano.heranca.length;
    efeito(E, player, 'heranca', { cards: plano.heranca.slice() });
  }
  if (plano.seguro) {
    usar(player, 'seguro_de_monte');
    efeito(E, player, 'seguro_de_monte', { ficaram: plano.ficar.length });
  }
  if (!plano.ficar.length) {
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
  const opc = n >= 2 ? { vezes: 999, ateBaralho: true } : { vezes: 3 + 1 };
  aplicarEstado(state, player, 'desfalcado', opc, E);
  if (n === 3) aplicarEstado(state, player, 'gelado', { vezes: 1 + 1 }, E); // Rasteira III: e Gelado
  efeito(E, de, 'rasteira', { alvos: [player.id] });
}

/* ---- Experimentais (C1) ------------------------------------------------------------ */
// Eco: a carta jogada tem o mesmo valor da carta de cima (antes da jogada) → joga de novo
function ecoAplica(state, player, sample, topoAntes, E = null) {
  if (!state.escalada || !nivel(player, 'eco') || sample.isJoker || !topoAntes || topoAntes.isJoker) return false;
  if (sample.val !== topoAntes.val || sample.val === 15) return false; // o 2 já joga de novo
  if (!podeUsar(player, 'eco')) return false;
  usar(player, 'eco');
  const n = nivel(player, 'eco');
  if (n >= 2) state.ecoLivre = true; // o motor libera a próxima jogada (como depois do 2)
  if (n === 3) {
    const prox = state.players[vizinho(state, state.players.indexOf(player), 1)];
    if (prox && prox !== player && !prox.escaped) aplicarEstado(state, prox, 'marcado', { por: player.id }, E);
  }
  efeito(E, player, 'eco');
  return true;
}
// Xeque: quem recolheu logo depois da sua jogada → você queima a(s) menor(es) carta(s)
// (da mão; sem mão, das abertas). Nunca a última carta: escapar fica para uma jogada.
function aoRecolherXeque(state, player, count, E = null) {
  const r = state.xeque;
  state.xeque = null;
  if (!r || r.alvo !== player.id) return;
  const de = state.players.find(p => p.id === r.de);
  const n = nivel(de, 'xeque');
  if (!n || de.escaped) return;
  if (n === 1 && count < 5) return;
  const qtd = n === 3 && count >= 8 ? 2 : 1;
  const queimadas = [];
  for (let i = 0; i < qtd; i++) {
    const c = tirarMenorCarta(state, de);
    if (!c) break;
    queimadas.push(c);
  }
  if (!queimadas.length) return;
  state.burnedCount = (state.burnedCount || 0) + queimadas.length;
  efeito(E, de, 'xeque', { alvos: [player.id], cards: queimadas });
}
// Texto para o banner depois de recolher: o Xeque de quem jogou antes (lido dos eventos)
function textoAposRecolher(state, player, E) {
  const xq = (E || []).find(e => e.type === 'efeito' && e.id === 'xeque' && e.alvos && e.alvos[0] === player.id);
  if (!xq) return '';
  const de = state.players.find(p => p.id === xq.playerId);
  const n = xq.cards.length;
  return ` Xeque: ${de ? de.name : '?'} queimou ${n === 1 ? 'a menor carta' : `as ${n} menores cartas`}.`;
}
// "Menor" para queimar: o 2 e o Coringa valem como as maiores (ninguém quer perdê-los)
const valorBaixo = (c) => (c.isJoker ? 99 : c.val === 15 ? 98 : c.val === 10 ? 97 : c.val);
// Revide: depois de recolher, a vez continua com você
function revideAplica(state, player, E = null) {
  if (!state.escalada || !podeUsar(player, 'revide') || player.escaped) return false;
  usar(player, 'revide');
  efeito(E, player, 'revide');
  return true;
}

/* ---- Carta fechada ---------------------------------------------------------------
   Rede de Segurança: a carta virada não serviu; ela volta (agora conhecida) e a
   pessoa escolhe outra. Só vale para carta que ela ainda não conhecia e quando há
   outra fechada para escolher. */
function redeSalva(state, player, carta) {
  return !!state.escalada && !carta.espiada && player.closed.length > 0 && podeUsar(player, 'rede_de_seguranca');
}

/* ==========================================================================
   Etapa A3: níveis efetivos, traços, regras fixas dos bosses e relíquias de boss
   ========================================================================== */
const NAIPE_DO_TALISMA = { talisma_espadas: '♠', talisma_copas: '♥', talisma_ouros: '♦', talisma_paus: '♣' };

/* Níveis efetivos de uma partida (spec 10.2: calculados no início da partida), a
   partir da build ({ id: nível }) e das relíquias ([ids]):
   Catalisador (I conta como II) → Talismãs (+1 no naipe) → Cetro de Gelo e Caco de
   Espelho (elevam para III), sempre até III. As relíquias entram com nível 1. */
function nivelEfetivo(build = {}, reliquias = []) {
  const tem = new Set(reliquias);
  const mods = {};
  for (const [id, n] of Object.entries(build)) mods[id] = n;
  const melhoria = (id) => { const d = POR_ID.get(id); return d && d.familia === 'melhoria'; };
  const naipeDe = (id) => POR_ID.get(id).naipe;
  for (const id of Object.keys(mods)) {
    if (!melhoria(id)) continue;
    if (tem.has('catalisador') && mods[id] === 1) mods[id] = 2;
    for (const [t, naipe] of Object.entries(NAIPE_DO_TALISMA)) {
      if (tem.has(t) && naipeDe(id) === naipe) mods[id] = Math.min(3, mods[id] + 1);
    }
  }
  if (tem.has('cetro_de_gelo')) ['sete_afiado', 'gelo_fino'].forEach(id => { if (mods[id]) mods[id] = 3; });
  if (tem.has('caco_de_espelho') && mods.olho_magico) mods.olho_magico = 3;
  for (const id of tem) mods[id] = 1;
  return mods;
}

// Traços de um bot → mods. Nível I até a partida 20, II até a 35, III depois (spec 8.2 ⚖️)
function nivelDoTraco(partida) {
  return partida <= 15 ? 1 : partida <= 25 ? 2 : 3;
}
function modsDeTracos(tracos = [], partida = 1) {
  const mods = {};
  tracos.forEach(id => { const t = POR_ID.get(id); if (t && t.familia === 'traco') mods[t.melhoria] = nivelDoTraco(partida); });
  return mods;
}

/* ---- Bosses: a regra fixa vale contra "você" (state.boss.alvo) ----
   state.boss = { id, bossId (o jogador boss), alvo (o jogador da run) } */
const bossAtivo = (state, id) => !!(state.boss && state.boss.id === id);
const ehAlvo = (state, player) => !!(state.boss && player && state.boss.alvo === player.id);

// O Coveiro: o 10 de quem está na run não queima e vale como um 10 comum
function dezSemPoder(state, player) {
  return bossAtivo(state, 'coveiro') && ehAlvo(state, player);
}
// Limite do 7 jogado agora: Sete Afiado de quem jogou e a Rainha do Gelo (5 ou menos para todos)
function limiteDo7Mesa(state, player) {
  const lim = limiteDo7(player);
  return bossAtivo(state, 'rainha') ? Math.min(lim, 5) : lim;
}

/* Recolher, efeitos extras: o Barão do Monte faz você comprar 2 do baralho; a
   Bolsa do Barão deixa o próximo Sobrecarregado +2. */
function aoRecolherBoss(state, player, E = null) {
  if (bossAtivo(state, 'barao') && ehAlvo(state, player) && state.deck.length > 0) {
    const n = Math.min(2, state.deck.length);
    player.hand.push(...state.deck.splice(0, n));
    E && E.push({ type: 'flight', fx: { kind: 'DRAW', actorId: player.id, count: n } });
    E && E.push({ type: 'efeito', playerId: state.boss.bossId, id: 'barao', alvos: [player.id] });
  }
  if (nivel(player, 'bolsa_do_barao')) {
    const prox = state.players[vizinho(state, state.players.indexOf(player), 1)];
    if (prox && prox !== player && aplicarEstado(state, prox, 'sobrecarregado', { mais: 2 }, E)) efeito(E, player, 'bolsa_do_barao', { alvos: [prox.id] });
  }
}

const Mods = {
  T_PADRAO, T_MIN, T_MAX,
  REGISTRO, EXPERIMENTAIS, porId: (id) => POR_ID.get(id) || null, compativel,
  nivel, temEstado, contarEstados, vulneravel, tamanhoMao, so1Carta, cartaBloqueadaPorEstado,
  aplicarEstado, removerEstado, tickEstados, aoQueimar, aoBaralhoAcabar, aoRecolher,
  copiarCampos, prepararJogador,
  // A2: efeitos do andar 1
  usos, podeUsar, usar, maoInicial, reservarExtras, aposDistribuir, queimaExtra, limiteDo7, geloFinoAplica,
  aposJogada, cartasDoEscudo, planoRecolher, executarRecolher, aoRecolherRasteira, redeSalva,
  ecoAplica, aoRecolherXeque, revideAplica, textoAposRecolher, // C1: Eco, Xeque e Revide
  textoNivel, explicacao, textoMuda, mesaEsfriou, // textos para quem joga; trava contra ciclo sem fim
  // A3: níveis efetivos, traços, bosses e relíquias
  vizinho, nivelEfetivo, nivelDoTraco, modsDeTracos, bossAtivo, ehAlvo, dezSemPoder, limiteDo7Mesa, aoRecolherBoss
};

export { Mods };
