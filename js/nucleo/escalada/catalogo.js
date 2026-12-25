// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

/* Modo Escalada · CATÁLOGO: os dados da spec (docs/modo-escalada-mvp.md, seções 3.2, 5, 6 e 8).
   Estados, melhorias, Duos, relíquias, Pactos, traços e bosses, cada um com o texto da spec.
   Onde mexer: nome, naipe, nível, texto da spec, peso no sorteio, regras exigidas (precisa).
   O teste tests/node/catalogo.mjs compara este registro com as tabelas da spec. */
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
// Pode ser um número (vale para os 3 níveis) ou [I, II, III] (um peso por nível).
// Regra (2026-12-09): peso = (teto da meta ÷ valor medido)², piso 0,25, só quando passa
// do teto (+5 no I, +8 no II, +12 no III); acima de 0,9 fica 1 (é ruído).
function m(id, naipe, andar, nome, niveis, etapa, precisa = null, peso = 1) {
  const x = {
    id, familia: andar === 3 ? 'lendario' : 'melhoria', naipe, andar, nome,
    niveis, raridade: andar === 3 ? 'lendario' : null, etapa, precisa, peso
  };
  if (REQUISITOS[id]) x.requisitos = REQUISITOS[id];
  return x;
}
/* ---- Pré-requisitos dos Lendários e dos Duos (spec 5 e 6), para o código ler --------
   Lista de grupos; o item serve quando TODOS os grupos são cumpridos, e um grupo é cumprido
   por QUALQUER uma das suas opções:
     'id'       ter a melhoria (qualquer nível);
     'id:2'     ter a melhoria no nível II ou mais;
     '♠'        ter qualquer melhoria (andar 1 ou 2) daquele naipe.
   O texto para quem joga continua o da spec (niveis do Lendário, precisaTexto do Duo).
   run/ofertas.js (requisitosCumpridos) lê esta tabela. */
const REQUISITOS = {
  atalho: [['mao_enxuta'], ['nove_ardente', 'trinca_fatal']],
  coracao_de_pedra: [['seguro_de_monte'], ['troco']],
  fortuna: [['bolso_fundo:2'], ['avalanche']],
  inverno: [['sete_afiado'], ['gelo_fino']],
  fornalha: [['trinca_fatal', 'nove_ardente'], ['bolso_fundo']],
  brasa_protetora: [['♠'], ['coracao_quente']],
  choque_termico: [['ponta_de_faca'], ['gelo_fino']],
  cofre: [['♥'], ['♦']],
  vinganca: [['troco', 'seguro_de_monte'], ['♣']],
  pagar_em_dobro: [['avalanche'], ['rasteira']]
};
const MELHORIAS = [
  // ♠ Espadas: queimar e correr
  m('nove_ardente', '♠', 1, 'Nove Ardente', ['Seu 9 queima o monte e você joga de novo, 1x por partida', '2x por partida', 'Sempre, e o 8 também'], 'A2'),
  m('trinca_fatal', '♠', 1, 'Trinca Fatal', ['4 iguais de uma vez queimam e você joga de novo', '3 iguais de uma vez queimam e você joga de novo', '3 iguais queimam, você joga de novo e o próximo jogador fica 🎯 Marcado'], 'A2'),
  m('ponta_de_faca', '♠', 1, 'Ponta de Faca', ['Quando você queima o monte, o próximo jogador fica 🎯 Marcado', 'Marca o próximo e o anterior', 'Marca todos os bots, e você queima 2 cartas'], 'A2'),
  m('mao_enxuta', '♠', 2, 'Mão Enxuta', ['1x por partida: com 6 cartas ou mais na mão, jogar 2 iguais ou mais passa o monte para a mão do próximo jogador', '2x', '3x'], 'B1'),
  m('cinzas', '♠', 2, 'Cinzas', ['Quando o monte é queimado, **por qualquer um**, você queima 1 carta sua de valor até 5', 'Até 8', 'Qualquer valor, e sem baralho também 1 aberta'], 'B1'),
  m('atalho', '♠', 3, 'Atalho', ['Com **1 carta ou menos na mão** e ainda havendo baralho, você só compra quando quiser (botão Comprar) e, de mão vazia, pode jogar suas cartas abertas da mesa. *Precisa de Mão Enxuta + Nove Ardente ou Trinca Fatal.*'], 'B1'),
  // ♥ Copas: aguentar o tranco
  m('coracao_quente', '♥', 1, 'Coração Quente', ['Começa a partida com 1 🛡️', '2 🛡️', '3 🛡️, e gastar um Escudo também tira seus estados'], 'A2'),
  m('seguro_de_monte', '♥', 1, 'Seguro de Monte', ['1x por partida: ao recolher, leva só a metade de cima; a de baixo vai para quem jogou a carta de cima', '2x', '3x'], 'A2'),
  m('rede_de_seguranca', '♥', 1, 'Rede de Segurança', ['1x por partida: se a carta fechada não servir, ela volta e você escolhe outra', '2x', '2x, espia 1 fechada no começo, e a última fechada que não serve vai para a mão'], 'A2'),
  m('revide', '♥', 1, 'Revide', ['1x por partida: depois de recolher o monte, você joga em seguida', '2x por partida', '3x por partida'], 'C1'),
  m('troco', '♥', 2, 'Troco', ['1x por partida: quando você recolhe o monte, quem jogou a carta de cima recebe 1 carta da sua mão, à sua escolha', '2x por partida', '3x por partida, 2 cartas'], 'B1'),
  m('folego_longo', '♥', 2, 'Fôlego Longo', ['Vencer um boss de primeira recupera +1 vida extra', 'E escapar em 1º tem 25% de chance de recuperar 1 vida', 'E +1 vida máxima'], 'B1'),
  m('coracao_de_pedra', '♥', 3, 'Coração de Pedra', ['Você **nunca recolhe mais de 5 cartas**: as que passarem disso são queimadas. *Precisa de Seguro de Monte + Troco.*'], 'B1'),
  // ♦ Ouros: mão cheia
  m('bolso_fundo', '♦', 1, 'Bolso Fundo', ['Começa a partida com T+1 cartas na mão. Quando o baralho acaba, queima a menor carta da sua mão', '**Seu T +1**, e queima as 2 menores', '**Seu T +2**, e queima as 3 menores'], 'A2'),
  m('dois_na_manga', '♦', 1, 'Dois na Manga', ['Começa com um 2 extra na mão', 'Um 2 e um 10 extras', 'Dois 2 e um 10 extras'], 'A2', { p2: true }, [0.25, 0.3, 0.3]), // vale +10,5/+9,3/+14,7: rara em todos os níveis
  m('eco', '♦', 1, 'Eco', ['Jogar o mesmo valor da carta do topo deixa você jogar de novo', 'E a jogada extra é livre (qualquer carta, como depois do 2)', 'Livre, e o próximo jogador fica 🎯 Marcado'], 'C1'),
  m('olho_magico', '♦', 1, 'Olho Mágico', ['Na preparação, espia 1 carta fechada', 'Espia 2', 'Espia as 3, e uma fechada espiada que não serve vai para a mão'], 'A2'),
  m('troca_ousada', '♦', 2, 'Troca Ousada', ['Na preparação, troca 1 fechada sua por uma aberta de um bot', '2 trocas', '3 trocas'], 'B1', null, [1, 0.5, 0.75]), // +4,2/+11,3/+14: rara no II e no III
  m('avalanche', '♦', 2, 'Avalanche', ['2x por partida: jogar 2 iguais ou mais entrega a sua menor carta ao próximo jogador', '3x', '4x'], 'B1'),
  m('fortuna', '♦', 3, 'Fortuna', ['Com **5 cartas ou mais na mão** no início da sua vez, você pode fazer **duas jogadas seguidas**: a segunda de outro valor, igual ou maior que a primeira. *Precisa de Bolso Fundo nível II ou mais + Avalanche.*'], 'B1'),
  // ♣ Paus: atrapalhar a mesa
  m('sete_afiado', '♣', 1, 'Sete Afiado', ['Seu 7 exige 4 ou menos', '3 ou menos', '3 ou menos, e o 2 não vale sobre ele'], 'A2', { p7: true }),
  m('gelo_fino', '♣', 1, 'Gelo Fino', ['Seu 7 deixa o próximo ❄️ Gelado', 'Seus 7 e 8 gelam', 'Qualquer especial seu (2, 7, 10, Coringa) gela'], 'A2'),
  m('rasteira', '♣', 1, 'Rasteira', ['Se o próximo jogador recolhe o monte logo depois da sua jogada, perde a próxima vez', 'E fica 🎯 Marcado se o monte tinha 6 cartas ou mais', 'E fica 🎯 Marcado sempre'], 'A2'),
  m('xeque', '♣', 1, 'Xeque', ['Se o próximo jogador recolhe um monte de 6 cartas ou mais logo depois da sua jogada, você queima sua menor carta', 'Monte de 3 cartas ou mais', 'Qualquer monte, e queima 2 se o monte tinha 8 cartas ou mais'], 'C1', null, [0.5, 1, 1]), // +7/+8,4/+10,8 (3 medições): o I é raro
  m('mao_do_ladrao', '♣', 2, 'Mão do Ladrão', ['1x por partida: troca uma carta da sua mão por uma carta aberta de um bot', '2x', '3x, ou troca às cegas com uma carta da mão do bot'], 'B1'),
  m('interrogatorio', '♣', 2, 'Interrogatório', ['O próximo bot começa 🎯 Marcado, e quem você Marcou fica Marcado de novo ao recolher; bots ❄️, ✂️ ou 🎯 mostram 1 carta da mão para você', 'Os dois vizinhos começam Marcados, e mostram 2 cartas', 'A mão inteira, e as suas marcas duram 1 queima a mais'], 'B1'),
  m('inverno', '♣', 3, 'Inverno', ['Todos os bots começam a partida ❄️ Gelados, e o 7 **de qualquer um** obedece ao seu Sete Afiado. *Precisa de Sete Afiado + Gelo Fino.*'], 'B1')
];


/* ---- Duos (spec 6) --------------------------------------------------------- */
// naipesLista: os 2 naipes, para o código (afinidade, ofertas, árvores); naipes: o texto da spec
function duo(id, nome, naipes, precisaTexto, efeito) {
  return { id, familia: 'duo', nome, naipes, naipesLista: naipes.split(' + '), precisaTexto, efeito, raridade: 'duo', etapa: 'B1', requisitos: REQUISITOS[id] };
}
const DUOS = [
  duo('fornalha', 'Fornalha', '♠ + ♦', 'Trinca Fatal ou Nove Ardente + Bolso Fundo', 'Quando você queima o monte, queima junto 1 carta da mão à sua escolha (2 cartas se a mão tiver 5 ou mais)'),
  duo('brasa_protetora', 'Brasa Protetora', '♠ + ♥', 'qualquer ♠ + Coração Quente', 'Cada queima sua dá 1 🛡️ (até 3)'),
  duo('choque_termico', 'Choque Térmico', '♠ + ♣', 'Ponta de Faca + Gelo Fino', 'Quando um bot **Vulnerável** (2 estados ou mais) recolhe o monte, você queima 2 cartas da sua mão'),
  duo('cofre', 'Cofre', '♥ + ♦', 'qualquer ♥ + qualquer ♦', 'Quando você recolhe 8 cartas ou mais, as recolhidas abaixo de 7 são queimadas'),
  duo('vinganca', 'Vingança', '♥ + ♣', 'Troco ou Seguro de Monte + qualquer ♣', 'Quando você recolhe o monte, quem jogou a carta de cima fica ❄️ Gelado e ✂️ Desfalcado'),
  duo('pagar_em_dobro', 'Pagar em Dobro', '♦ + ♣', 'Avalanche + Rasteira', 'Quem perde a vez pela sua Rasteira também recebe a sua menor carta da mão')
];

/* ---- Afinidade (spec 3.4): bônus por juntar melhorias de um naipe ------------------
   A run conta as melhorias de cada naipe (um Duo conta para os 2 naipes dele; o Talismã do
   naipe soma +1) e passa para a partida como um poder a mais: afinidade_<naipe> no nível 1
   (com 2) ou 2 (com 4). Só nos modos com afinidade (run/modos.js). O que cada uma faz:
   poderes/afinidade.js; a vida máxima do ♥ com 4, na run (run.js). */
function afinidade(id, naipe, com2, com4) {
  return { id, familia: 'afinidade', naipe, nome: `Afinidade de ${NOMES_NAIPE[naipe]}`, niveis: [com2, com4], etapa: 'B1' };
}
const NOMES_NAIPE = { '♠': 'Espadas', '♥': 'Copas', '♦': 'Ouros', '♣': 'Paus' };
const AFINIDADES = [
  afinidade('afinidade_espadas', '♠', 'Seus 10 deixam o próximo jogador 🎯 Marcado', 'Efeitos ♠ de "1x por partida" ganham +1 uso'),
  afinidade('afinidade_copas', '♥', 'Começa cada partida com 1 🛡️', '+1 vida máxima (uma vez por run)'),
  afinidade('afinidade_ouros', '♦', 'Ofertas de recompensa ♦ mostram 4 opções', 'T +1'),
  afinidade('afinidade_paus', '♣', 'Estados que você aplica duram +1 vez', 'Cada boss começa a partida ❄️ Gelado')
];
const AFINIDADE_DO_NAIPE = Object.fromEntries(AFINIDADES.map(a => [a.naipe, a.id]));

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
/* precisaSistemas: os sistemas do perfil do modo em que o preço existe (sem eles, o Pacto não
   entra no sorteio: um Pacto sem preço seria só ganho; regra da spec 8.5 aplicada aos sistemas) */
function pacto(id, nome, ganho, preco, precisaSistemas = []) {
  return { id, familia: 'pacto', nome, ganho, preco, raridade: 'pacto', precisaSistemas, etapa: 'B3' };
}
const PACTOS = [
  pacto('pacto_do_coringa', 'Pacto do Coringa', 'Todas as suas melhorias +1 nível (até III)', 'Seu T −1 para sempre'),
  pacto('pacto_de_sangue', 'Pacto de Sangue', 'Toda melhoria nova chega com +1 raridade', '−1 vida máxima'),
  pacto('pacto_do_mercador', 'Pacto do Mercador', 'Ofertas mostram 4 opções, e a Bodega tem 1 produto a mais', 'Você recebe 1 maldição a cada boss vencido', ['maldicoes', 'economia']),
  pacto('pacto_do_fogo', 'Pacto do Fogo', 'Todas as suas queimas também queimam a menor carta da sua mão', 'A Fogueira não cura mais', ['economia'])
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
  traco('sabotador', 'Sabotador', 'Rasteira (você perde a vez)', 'rasteira', 'B2')
];

/* ---- Bosses (spec 8.3). Modo I: só a regra fixa (A3). Intenção no Modo II (B3): intencao é o
   texto da spec, contagem os dados ({ cada, nome, texto }, poderes/intencoes.js). 2ª fase no
   Modo III (C3): por enquanto só o texto. ---- */
function boss(id, ordem, nome, regra, intencao, faseDois, precisaTexto, precisa = null, contagem = null) {
  return { id, familia: 'boss', ordem, nome, regra, intencao, faseDois, precisaTexto, precisa, contagem, etapa: 'A3' };
}
const BOSSES = [
  boss('coveiro', 5, 'O Coveiro', 'O **seu 10 não queima**: vale como um 10 comum',
    '⏳4 **Cova** (uma vez por partida): enterra a carta do topo do monte como uma das suas fechadas', 'Quando um adversário queima o monte, a menor carta dele volta para a sua mão', '10 queimando', { p10: true },
    { cada: 4, vezes: 1, nome: 'Cova', texto: 'a carta do topo do monte vai para as suas fechadas (uma vez por partida)' }),
  boss('rainha', 10, 'Rainha do Gelo', 'Os 7 de todos exigem **5 ou menos**',
    '⏳3 **Nevasca:** deixa você ❄️ Gelado', 'A Nevasca passa a vir a cada 2 vezes dela', '7 ligado', { p7: true },
    { cada: 3, nome: 'Nevasca', texto: 'você fica Gelado' }),
  boss('barao', 15, 'Barão do Monte', 'Sempre que você recolhe o monte, também compra **2 cartas** do baralho',
    '⏳4 **Cobrança:** você fica ⚓ Sobrecarregado +1', 'Na hora, entrega a você as 3 menores cartas dele', '—', null,
    { cada: 4, nome: 'Cobrança', texto: 'você fica Sobrecarregado +1' }),
  boss('espelho', 20, 'O Espelho', 'Suas abertas começam **viradas para baixo**: 6 fechadas, nenhuma aberta e nenhuma troca na preparação',
    '⏳3 **Miragem:** troca uma carta aberta dele com uma das suas',
    '**Máscaras:** a cada 3 vezes dele, alterna a regra do Coveiro (com a 2ª fase dele), da Rainha e do Barão (quando você recolhe, o Espelho queima a menor carta dele), e a intenção mostra a próxima máscara (como Leshy em Inscryption)', '—', null,
    { cada: 3, nome: 'Miragem', texto: 'ele troca a aberta mais baixa dele pela sua melhor carta' })
];

/* ---- Elites (spec 8.4, B2): um bot com 2 traços e uma habilidade com intenção visível
   (contagem regressiva sobre o assento). habilidade e destaque: o texto da tabela da spec;
   contagem: { cada: N vezes dele, nome, texto } (a intenção: poderes/intencoes.js; o efeito: poderes/elites.js). ---- */
function elite(id, nome, habilidade, destaque, contagem) {
  return { id, familia: 'elite', nome, habilidade, destaque, contagem, etapa: 'B2' };
}
const ELITES = [
  elite('agiota', 'O Agiota', '⏳3 **Juros:** você fica ⚓ Sobrecarregado +1', 'Pune quem joga devagar',
    { cada: 3, nome: 'Juros', texto: 'você fica Sobrecarregado +1' }),
  elite('sentinela', 'A Sentinela', 'Começa com 2 🛡️ e ⏳4 ganha mais 1', 'Recolher o monte quase não a atrapalha',
    { cada: 4, nome: 'Reforço', texto: 'ela ganha mais 1 escudo (até 3)' }),
  elite('piromante', 'O Piromante', 'Os 8 e 9 dele queimam, e ⏳3 **Labareda:** o próximo jogador fica 🎯 Marcado', 'Joga a sua estratégia de ♠ contra você',
    { cada: 3, nome: 'Labareda', texto: 'o próximo jogador fica Marcado' }),
  elite('ilusionista', 'O Ilusionista', '⏳5 **Truque de Mão:** troca a mão dele com a sua (como o Coringa)', 'Encher a mão vira um risco',
    { cada: 5, nome: 'Truque de Mão', texto: 'ele troca a mão dele com a sua' })
];

/* ---- Truques (spec 9.3, B3): uso único, na sua vez, antes de jogar; usar não gasta a vez.
   raro: aparece menos (peso no sorteio, run/truques.js). O efeito mora em poderes/truques.js. ---- */
function truque(id, nome, efeito, raro = false) {
  return { id, familia: 'truque', nome, efeito, raro, etapa: 'B3' };
}
const TRUQUES = [
  truque('fosforo', 'Fósforo', 'Queima o monte agora', true),
  truque('lixa', 'Lixa', 'Queima 1 carta da sua mão'),
  truque('espelhinho', 'Espelhinho', 'Mostra a mão do próximo jogador nesta vez'),
  truque('pinga', 'Pinga', 'T +1 até o fim da partida'),
  truque('jejum', 'Jejum', 'T −1 até o fim da partida (ativa as sinergias de mão pequena)'),
  truque('bola_de_neve', 'Bola de Neve', 'O próximo jogador fica ❄️ Gelado'),
  truque('meia_volta', 'Meia-volta', 'Inverte o sentido do jogo'),
  truque('isca', 'Isca', 'Troca uma das suas abertas por uma carta da sua mão no meio da partida')
];

/* ---- Apostadores (spec 7, B3): o personagem da run. naipe: o favorito (peso ×1,5 nas portas e
   a melhoria inicial); livre: vem liberado; liberadoPor: o Apostador com quem vencer o boss 10
   libera este. A passiva mora em poderes/apostadores.js (e as vidas e o T, em run/). ---- */
function apostador(id, nome, naipe, passiva, livre, liberadoPor = null) {
  return { id, familia: 'apostador', nome, naipe, passiva, livre, liberadoPor, etapa: 'B3' };
}
const APOSTADORES = [
  apostador('dona_brasa', 'Dona Brasa', '♠', 'Seus 10 e toda queima sua deixam o próximo 🎯 Marcado', true),
  apostador('seu_amparo', 'Seu Amparo', '♥', 'Começa a run com 4 vidas (a 4ª, perdida, não volta)', false, 'dona_brasa'),
  apostador('nho_moeda', 'Nhô Moeda', '♦', 'Seu T começa em 4', true),
  apostador('a_rasteira', 'A Rasteira', '♣', 'Estados que você aplica duram +1 vez', false, 'nho_moeda')
];

const REGISTRO = Object.freeze([...ESTADOS, ...MELHORIAS, ...DUOS, ...AFINIDADES, ...RELIQUIAS, ...PACTOS, ...TRACOS, ...BOSSES, ...ELITES, ...TRUQUES, ...APOSTADORES].map(Object.freeze));

/* ---- Experimentais: em teste, fora do sorteio e da spec (hoje nenhuma) ------------
   Eco, Xeque e Revide passaram por aqui (C1) e entraram no andar 1 em 2026-12-01. */
const EXPERIMENTAIS = Object.freeze([]);
const POR_ID = new Map([...REGISTRO, ...EXPERIMENTAIS].map(x => [x.id, x]));

const NAIPE_DO_TALISMA = { talisma_espadas: '♠', talisma_copas: '♥', talisma_ouros: '♦', talisma_paus: '♣' };

export { T_PADRAO, T_MIN, T_MAX, compativel, REGISTRO, EXPERIMENTAIS, POR_ID, NAIPE_DO_TALISMA, NOMES_NAIPE, AFINIDADE_DO_NAIPE };
