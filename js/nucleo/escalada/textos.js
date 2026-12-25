// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

/* Modo Escalada · TEXTOS para quem joga: explicação de cada poder (AJUDA), o texto completo de
   cada nível, o que muda ao evoluir (MUDA) e o aviso do Xeque. Só texto: nada aqui muda regra.
   Onde mexer: o texto de cada poder (explicação, níveis, o que muda), os botões da mesa e as dicas.
   As frases das telas (títulos, avisos, rótulos) ficam em textos-tela.js.
   Uma fonte só por texto: o catálogo (catalogo.js) guarda o texto da spec; a tela usa o daqui
   quando existe (explicacao, textoNivel) e só cai no do catálogo quando não há. Melhorias,
   truques e afinidades têm de ter texto aqui (tests/node/textos.mjs). Revisar tudo de uma vez:
   node docs/ferramentas/textos.mjs (gera docs/escalada-textos.md). */
import { POR_ID } from './catalogo.js';

/* ---- Textos para quem joga (teste jogado, 2026-12-01: "explicar melhor os poderes") ----
   explica: para que serve, em uma frase. niveis: o texto completo de cada nível, sem
   abreviação ("2x", "Sempre") e sem a sigla T. O registro acima continua igual à spec. */
const AJUDA = {
  nove_ardente: {
    explica: 'Transforma o 9 numa carta que limpa a mesa: o monte é queimado e você joga de novo.',
    niveis: ['1 vez por partida, jogar um 9 queima o monte e você joga de novo.', '2 vezes por partida, jogar um 9 queima o monte e você joga de novo.', 'Todo 9 e todo 8 que você joga queimam o monte, e você joga de novo.']
  },
  trinca_fatal: {
    explica: 'Jogar várias cartas iguais de uma vez vira uma queima: o monte some e você joga de novo.',
    niveis: ['Jogar 4 cartas iguais de uma vez queima o monte e você joga de novo.', 'Jogar 3 ou mais cartas iguais de uma vez queima o monte e você joga de novo.', 'Jogar 3 ou mais cartas iguais de uma vez queima o monte, você joga de novo e o próximo jogador fica Marcado.']
  },
  ponta_de_faca: {
    explica: 'Cada queima sua deixa adversários Marcados: se um Marcado recolher o monte, você queima a carta mais baixa da sua mão.',
    niveis: ['Quando você queima o monte, o próximo jogador fica Marcado.', 'Quando você queima o monte, o próximo e o anterior ficam Marcados.', 'Quando você queima o monte, todos os adversários ficam Marcados, e quando um deles recolhe você queima 2 cartas.']
  },
  coracao_quente: {
    explica: 'Escudos protegem quando você recolhe o monte: gastando 1, todas as cartas dos 2 menores valores recolhidos são queimadas (por exemplo, todos os 3 e todos os 4).',
    niveis: ['Você começa cada partida com 1 escudo.', 'Você começa cada partida com 2 escudos.', 'Você começa com 3 escudos (o máximo), e gastar um escudo também tira os seus estados (Gelado, Marcado, Desfalcado e Sobrecarregado).']
  },
  seguro_de_monte: {
    explica: 'Recolher pesa menos: você leva só a metade de cima do monte, e a metade de baixo vai para a mão de quem jogou a carta de cima (se foi você, ela fica na mesa). Ao recolher, você escolhe usar ou guardar.',
    niveis: ['1 vez por partida: ao recolher, você leva só a metade de cima do monte; a de baixo vai para quem jogou a carta de cima.', '2 vezes por partida: ao recolher, você leva só a metade de cima do monte; a de baixo vai para quem jogou a carta de cima.', '3 vezes por partida: ao recolher, você leva só a metade de cima do monte; a de baixo vai para quem jogou a carta de cima.']
  },
  rede_de_seguranca: {
    explica: 'Protege a jogada às cegas: se a carta fechada que você virou não servir, ela volta para a mesa (agora você sabe qual é) e você escolhe outra.',
    niveis: ['1 vez por partida, a carta fechada que não serve volta e você escolhe outra.', '2 vezes por partida, a carta fechada que não serve volta e você escolhe outra.', '2 vezes por partida, a carta fechada que não serve volta e você escolhe outra; você já começa vendo 1 das suas fechadas; e a última fechada, se não servir, vai para a mão sem você recolher o monte.']
  },
  bolso_fundo: {
    explica: 'Mais cartas na mão enquanto há baralho. Quando ele acaba, o bolso esvazia: as suas cartas mais baixas são queimadas.',
    niveis: ['Você começa a partida com 1 carta a mais na mão. Quando o baralho acaba, a carta mais baixa da sua mão é queimada.', 'Enquanto houver baralho, você completa a mão até 4 cartas, em vez de 3. Quando ele acaba, as 2 cartas mais baixas da sua mão são queimadas.', 'Enquanto houver baralho, você completa a mão até 5 cartas, em vez de 3. Quando ele acaba, as 3 cartas mais baixas da sua mão são queimadas.']
  },
  dois_na_manga: {
    explica: 'Cartas especiais garantidas desde o começo: o 2 vai em cima de qualquer carta, e o 10 queima o monte. É um poder raro: aparece menos nas ofertas.',
    niveis: ['Você começa cada partida com um 2 a mais na mão.', 'Você começa cada partida com um 2 e um 10 a mais na mão.', 'Você começa cada partida com dois 2 e um 10 a mais na mão.']
  },
  olho_magico: {
    explica: 'Você conhece cartas fechadas antes de virar: elas ficam de frente, com a borda tracejada.',
    niveis: ['Você vê 1 das suas cartas fechadas.', 'Você vê 2 das suas cartas fechadas.', 'Você vê as 3 cartas fechadas. Se jogar uma fechada que não serve, ela vai para a mão e a vez passa, sem recolher o monte.']
  },
  sete_afiado: {
    explica: 'Seu 7 fica mais difícil de responder: o próximo precisa de uma carta ainda mais baixa (o 2 continua servindo, menos no nível III).',
    niveis: ['Depois do seu 7, o próximo só pode jogar 4 ou menos (em vez de 7 ou menos).', 'Depois do seu 7, o próximo só pode jogar 3 ou menos.', 'Depois do seu 7, o próximo só pode jogar 3 ou menos, e nem o 2 vale sobre ele.']
  },
  gelo_fino: {
    explica: 'Deixa o próximo jogador Gelado: na vez seguinte dele, ele só pode jogar 1 carta e não pode usar 2 nem 10.',
    niveis: ['Seu 7 deixa o próximo jogador Gelado.', 'Seus 7 e 8 deixam o próximo jogador Gelado.', 'Seus 7 e 8 e qualquer outra carta especial sua (2, 10 ou Coringa) deixam o próximo jogador Gelado.']
  },
  rasteira: {
    explica: 'Pune quem não consegue responder à sua jogada: ele recolhe o monte e ainda perde a vez seguinte, sem chance de se livrar das cartas logo.',
    niveis: ['Se o próximo jogador recolher o monte logo depois da sua jogada, ele perde a próxima vez.', 'Se o próximo jogador recolher o monte logo depois da sua jogada, ele perde a próxima vez, e fica Marcado se o monte tinha 6 cartas ou mais.', 'Se o próximo jogador recolher o monte logo depois da sua jogada, ele perde a próxima vez e fica Marcado.']
  },
  eco: {
    explica: 'Cobrir o topo com o mesmo valor dá outra jogada na mesma vez: você se livra de mais cartas. A jogada extra é opcional (sem carta escolhida, Jogar vira Passar a vez). Nas fechadas, se a da jogada extra não servir, ela vai para a mão sem você recolher o monte.',
    niveis: ['Quando você joga o mesmo valor da carta do topo, joga de novo (a carta seguinte precisa servir no monte).', 'Quando você joga o mesmo valor da carta do topo, joga de novo, e essa jogada extra é livre: qualquer carta serve, como depois do 2.', 'Quando você joga o mesmo valor da carta do topo, joga de novo com jogada livre, e o próximo jogador fica Marcado.']
  },
  xeque: {
    explica: 'Premia a carta que o próximo não consegue responder: quando ele recolhe, você se livra de uma carta. O 2, o 10 e o Coringa são guardados, e a sua última carta nunca é queimada.',
    niveis: ['Se o próximo jogador recolher um monte de 6 cartas ou mais logo depois da sua jogada, você queima a sua menor carta.', 'Se o próximo jogador recolher um monte de 3 cartas ou mais logo depois da sua jogada, você queima a sua menor carta.', 'Se o próximo jogador recolher o monte logo depois da sua jogada, você queima a sua menor carta, ou as 2 menores se o monte tinha 8 cartas ou mais.']
  },
  revide: {
    explica: 'Depois de recolher, você não espera a volta: joga logo em seguida, com o monte vazio, e já se livra do que pegou. Ao recolher, você escolhe usar ou guardar.',
    niveis: ['1 vez por partida: depois de recolher o monte, você joga em seguida.', '2 vezes por partida: depois de recolher o monte, você joga em seguida.', '3 vezes por partida: depois de recolher o monte, você joga em seguida.']
  },
  // Andar 2 (Modo II em diante)
  mao_enxuta: {
    explica: 'A saída para a mão cheia: com 6 cartas ou mais, jogar cartas iguais juntas passa o monte inteiro para a mão do próximo jogador. Na jogada, você escolhe usar ou guardar. Se a jogada queimar o monte, nada passa.',
    niveis: ['1 vez por partida: com 6 cartas ou mais na mão, jogar 2 cartas iguais ou mais passa o monte para a mão do próximo jogador.', '2 vezes por partida: com 6 cartas ou mais na mão, jogar 2 cartas iguais ou mais passa o monte para a mão do próximo jogador.', '3 vezes por partida: com 6 cartas ou mais na mão, jogar 2 cartas iguais ou mais passa o monte para a mão do próximo jogador.']
  },
  cinzas: {
    explica: 'Toda queima do monte, de qualquer jogador, leva junto uma carta baixa da sua mão.',
    niveis: ['Quando o monte é queimado, por qualquer um, você queima 1 carta sua de valor até 5.', 'Quando o monte é queimado, por qualquer um, você queima 1 carta sua de valor até 8.', 'Quando o monte é queimado, por qualquer um, você queima a sua carta mais baixa (de qualquer valor); e, quando o baralho acabou, também a aberta mais baixa da sua mesa.']
  },
  troco: {
    explica: 'Quem faz você recolher leva o troco: ao recolher o monte, você dá as cartas mais baixas da sua mão para quem jogou a carta de cima (das que você já tinha, nunca as recolhidas). Ao recolher, você escolhe usar ou guardar.',
    niveis: ['1 vez por partida: ao recolher o monte, você dá a sua carta mais baixa para quem jogou a carta de cima.', '2 vezes por partida: ao recolher o monte, você dá a sua carta mais baixa para quem jogou a carta de cima.', '3 vezes por partida: ao recolher o monte, você dá as suas 2 cartas mais baixas para quem jogou a carta de cima.']
  },
  folego_longo: {
    explica: 'Mais vidas ao longo da run.',
    niveis: ['Vencer um boss de primeira (sem perder vida nele) recupera 1 vida a mais.', 'Vencer um boss de primeira recupera 1 vida a mais, e escapar em 1º tem 25% de chance de recuperar 1 vida.', 'Vencer um boss de primeira recupera 1 vida a mais, escapar em 1º tem 25% de chance de recuperar 1 vida, e você ganha +1 vida máxima.']
  },
  troca_ousada: {
    explica: 'Na preparação, você pega uma carta aberta de um adversário para uma das suas fechadas (agora você sabe qual é), e a sua fechada vai, aberta, para o lugar dela.',
    niveis: ['Na preparação, troca 1 fechada sua por uma aberta de um adversário.', 'Na preparação, troca até 2 fechadas suas por abertas de adversários.', 'Na preparação, troca até 3 fechadas suas por abertas de adversários.']
  },
  avalanche: {
    explica: 'Jogar cartas iguais juntas manda um presente: a sua carta mais baixa da mão vai para o próximo jogador. Na jogada, você escolhe usar ou guardar.',
    niveis: ['2 vezes por partida: jogar 2 cartas iguais ou mais entrega a sua carta mais baixa da mão ao próximo jogador.', '3 vezes por partida: jogar 2 cartas iguais ou mais entrega a sua carta mais baixa da mão ao próximo jogador.', '4 vezes por partida: jogar 2 cartas iguais ou mais entrega a sua carta mais baixa da mão ao próximo jogador.']
  },
  mao_do_ladrao: {
    explica: 'Na sua vez, sem gastar a vez: troque uma carta da sua mão por uma carta aberta da mesa de um adversário.',
    niveis: ['1 vez por partida, troca uma carta da sua mão por uma aberta de um adversário.', '2 vezes por partida, troca uma carta da sua mão por uma aberta de um adversário.', '3 vezes por partida, troca uma carta da sua mão por uma aberta de um adversário, ou às cegas com uma carta da mão dele.']
  },
  interrogatorio: {
    explica: 'A partida começa com adversários Marcados por você, e a marca volta quando um deles recolhe o monte. Adversários Gelados, Desfalcados ou Marcados mostram cartas da mão para você.',
    niveis: ['O próximo adversário começa Marcado. Quem você Marcou e recolheu o monte fica Marcado de novo. Adversários Gelados, Desfalcados ou Marcados mostram 1 carta da mão para você.', 'Os dois vizinhos começam Marcados. Quem você Marcou e recolheu o monte fica Marcado de novo. Adversários Gelados, Desfalcados ou Marcados mostram 2 cartas da mão para você.', 'Os dois vizinhos começam Marcados. Quem você Marcou e recolheu o monte fica Marcado de novo, e as suas marcas duram 1 queima a mais. Adversários Gelados, Desfalcados ou Marcados mostram a mão inteira para você.']
  },
  // Lendários (sem nível): o efeito vem do catálogo; aqui, para que serve e como usar
  atalho: { explica: 'Mão pequena vira saída rápida: com 1 carta ou menos, você só compra quando quiser e, de mão vazia, joga as abertas da mesa.' },
  coracao_de_pedra: { explica: 'Recolher deixa de ser um desastre: nenhum monte enche a sua mão.' },
  fortuna: { explica: 'Mão cheia vira velocidade: duas jogadas numa vez só. A segunda é opcional (Passar a vez).' },
  inverno: { explica: 'A mesa inteira presa: os adversários começam só com 1 carta por jogada, e todo 7 fica mais difícil de responder.' },
  // Duos (sem nível): o efeito vem do catálogo; aqui, para que serve
  fornalha: { explica: 'Cada queima também esvazia a sua mão: as mais baixas vão embora.',
    niveis: ['Quando você queima o monte, a carta mais baixa da sua mão também é queimada (as 2 mais baixas se a mão tiver 5 ou mais).'] }, // a escolha é automática (B1)
  brasa_protetora: { explica: 'Quem queima muito nunca fica sem escudo para o próximo monte.' },
  choque_termico: { explica: 'Premia empilhar estados num adversário: quando ele recolhe, você se livra de cartas.' },
  cofre: { explica: 'Os montes grandes perdem as cartas baixas: você leva só o que presta.' },
  vinganca: { explica: 'Quem faz você recolher paga com a próxima vez dele.' },
  pagar_em_dobro: { explica: 'Cobrança: quem perde a vez pela sua Rasteira ainda recebe a sua carta mais baixa da mão.' },
  // Truques (B3): uso único, na sua vez, antes de jogar (botão acima da mão); o nível I é o texto do botão
  // e da oferta (o registro tem a sigla T, que a tela não explica: relato de 2026-12-09, Jejum)
  fosforo: { explica: 'Limpa a mesa na hora: o monte é queimado.', niveis: ['Queima o monte agora.'] },
  lixa: { explica: 'Some com uma carta ruim: você escolhe 1 carta da sua mão e ela é queimada.', niveis: ['Queima 1 carta da sua mão, à sua escolha.'] },
  espelhinho: { explica: 'Espia o próximo jogador: você vê a mão dele durante esta vez.', niveis: ['Mostra a mão do próximo jogador nesta vez.'] },
  pinga: { explica: 'Mais opções: até o fim da partida, você completa a mão até 4 cartas, em vez de 3.', niveis: ['Até o fim da partida, você completa a mão com 1 carta a mais.'] },
  jejum: { explica: 'Mão mais leve: até o fim da partida, você completa a mão só até 2 cartas, em vez de 3. Ajuda os poderes de mão pequena, como o Atalho.', niveis: ['Até o fim da partida, você completa a mão com 1 carta a menos.'] },
  bola_de_neve: { explica: 'O próximo jogador fica Gelado: na vez dele, só 1 carta e sem 2 nem 10.', niveis: ['O próximo jogador fica Gelado.'] },
  meia_volta: { explica: 'Inverte o sentido do jogo: quem era o anterior passa a jogar depois de você.', niveis: ['Inverte o sentido do jogo.'] },
  isca: { explica: 'Troca uma das suas abertas da mesa por uma carta da sua mão, no meio da partida.', niveis: ['Troca uma das suas abertas por uma carta da sua mão.'] },
  // Afinidades: o que vale com 2 e com 4 melhorias do naipe
  afinidade_espadas: { explica: 'Com 2 ou 4 melhorias de Espadas.', niveis: ['Seus 10 deixam o próximo jogador Marcado.', 'Seus poderes de Espadas que valem 1 vez por partida ganham +1 uso.'] },
  afinidade_copas: { explica: 'Com 2 ou 4 melhorias de Copas.', niveis: ['Você começa cada partida com 1 escudo.', '+1 vida máxima (uma vez por run).'] },
  afinidade_ouros: { explica: 'Com 2 ou 4 melhorias de Ouros.', niveis: ['As recompensas de Ouros mostram 4 opções, em vez de 3.', 'Você completa a mão até 4 cartas, em vez de 3.'] },
  afinidade_paus: { explica: 'Com 2 ou 4 melhorias de Paus.', niveis: ['Os estados que você aplica duram 1 vez a mais.', 'Todo boss começa a partida Gelado.'] },
  // Estados e escudo
  vulneravel: { explica: 'Com 2 estados ou mais ao mesmo tempo, o jogador fica Vulnerável: alguns Duos e Lendários só agem contra Vulneráveis.' },
  // Elites (B2): a habilidade inteira, sem abreviação (a porta da Elite e a aba Poderes)
  agiota: { explica: 'A cada 3 vezes dele, cobra Juros: você fica Sobrecarregado +1 (a sua mão cresce). Pune quem joga devagar.' },
  sentinela: { explica: 'Começa com 2 escudos e, a cada 4 vezes dela, ganha mais 1 (até 3): recolher o monte quase não a atrapalha.' },
  piromante: { explica: 'Os 8 e 9 dele queimam o monte, e a cada 3 vezes dele a Labareda deixa o próximo jogador Marcado.' },
  ilusionista: { explica: 'A cada 5 vezes dele, troca a mão dele com a sua. Encher a mão vira um risco.' },
  marcado: { explica: 'Se recolher o monte enquanto Marcado, quem marcou queima a carta mais baixa da própria mão. Dura até recolher ou até o monte ser queimado 2 vezes.' },
  gelado: { explica: 'Na próxima vez, só pode jogar 1 carta (sem grupos de iguais) e não pode usar 2 nem 10.' },
  desfalcado: { explica: 'Completa a mão com 1 carta a menos enquanto durar.' },
  sobrecarregado: { explica: 'Completa a mão com 1 carta a mais: mais cartas para se livrar. Dura até queimar o monte ou o baralho acabar.' },
  queima: { explica: 'A carta ou o monte sai do jogo de vez (vai para as queimadas). Queimar o monte limpa o centro da mesa.' },
  escudo: { explica: 'Ao recolher o monte, gaste 1 escudo para queimar todas as cartas dos 2 menores valores recolhidos (por exemplo, todos os 3 e todos os 4). Máximo de 3.' }
};
/* O que muda ao evoluir uma melhoria (oferta "Evoluir"), por salto de nível: '12' (I → II),
   '23' (II → III) e '13' (I → III, quando a oferta vem rara). Pedido do Eduardo: deixar claro
   o que está sendo adicionado. */
const MUDA = {
  nove_ardente: { 12: '+1 uso: 2 vezes por partida', 23: 'Sem limite: todo 9 queima, e o 8 também', 13: 'Sem limite: todo 9 queima, e o 8 também' },
  trinca_fatal: { 12: 'Basta 3 iguais de uma vez (antes, 4)', 23: 'E o próximo jogador fica Marcado', 13: 'Basta 3 iguais (antes, 4), e o próximo fica Marcado' },
  ponta_de_faca: { 12: 'Marca também o jogador anterior', 23: 'Marca todos os adversários, e você queima 2 cartas (antes, 1)', 13: 'Marca todos os adversários, e você queima 2 cartas' },
  coracao_quente: { 12: '+1 escudo: começa com 2', 23: '+1 escudo (começa com 3), e gastar um tira os seus estados', 13: '+2 escudos (começa com 3), e gastar um tira os seus estados' },
  seguro_de_monte: { 12: '+1 uso: 2 vezes por partida', 23: '+1 uso: 3 vezes por partida', 13: '+2 usos: 3 vezes por partida' },
  rede_de_seguranca: { 12: '+1 uso: 2 vezes por partida', 23: 'Começa vendo 1 fechada, e a última fechada que não serve vai para a mão', 13: '+1 uso (2 por partida), começa vendo 1 fechada, e a última que não serve vai para a mão' },
  revide: { 12: '+1 uso: 2 vezes por partida', 23: '+1 uso: 3 vezes por partida', 13: '+2 usos: 3 vezes por partida' },
  bolso_fundo: { 12: 'Vale a partida toda: mão de 4 enquanto houver baralho, e queima 2 cartas no fim dele (antes, 1)', 23: 'Mão de 5 enquanto houver baralho, e queima 3 cartas no fim dele (antes, 2)', 13: 'Vale a partida toda: mão de 5 enquanto houver baralho, e queima 3 cartas no fim dele (antes, 1)' },
  dois_na_manga: { 12: '+ um 10 extra', 23: '+ outro 2 extra', 13: '+ outro 2 e um 10 extras' },
  olho_magico: { 12: 'Vê +1 fechada (2 no total)', 23: 'Vê as 3 fechadas, e uma fechada que não serve vai para a mão sem recolher o monte', 13: 'Vê as 3 fechadas, e uma fechada que não serve vai para a mão sem recolher o monte' },
  eco: { 12: 'A jogada extra fica livre: qualquer carta serve', 23: 'E o próximo jogador fica Marcado', 13: 'Jogada extra livre, e o próximo fica Marcado' },
  sete_afiado: { 12: 'O próximo só pode jogar 3 ou menos (antes, 4)', 23: 'E o 2 não vale sobre o seu 7', 13: 'O próximo só pode jogar 3 ou menos (antes, 4), e o 2 não vale sobre o seu 7' },
  gelo_fino: { 12: 'Seu 8 também gela', 23: 'Também gelam o 2, o 10 e o Coringa', 13: 'Também gelam o 8, o 2, o 10 e o Coringa' },
  rasteira: { 12: 'E fica Marcado se o monte tinha 6 cartas ou mais', 23: 'Fica Marcado sempre', 13: 'E fica Marcado sempre' },
  xeque: { 12: 'Vale com monte de 3 ou mais (antes, só com 6 ou mais)', 23: 'Vale com qualquer monte, e queima 2 cartas se o monte tinha 8 ou mais', 13: 'Vale com qualquer monte, e queima 2 se tinha 8 ou mais' },
  mao_enxuta: { 12: '+1 uso: 2 vezes por partida', 23: '+1 uso: 3 vezes por partida', 13: '+2 usos: 3 vezes por partida' },
  cinzas: { 12: 'Queima carta de valor até 8 (antes, 5)', 23: 'Queima a mais baixa, de qualquer valor, e sem baralho também 1 aberta', 13: 'Queima a mais baixa, de qualquer valor, e sem baralho também 1 aberta' },
  troco: { 12: '+1 uso: 2 vezes por partida', 23: '+1 uso (3 por partida), e entrega 2 cartas', 13: '+2 usos (3 por partida), e entrega 2 cartas' },
  folego_longo: { 12: 'E escapar em 1º tem 25% de chance de recuperar 1 vida', 23: 'E +1 vida máxima', 13: '25% de recuperar 1 vida ao escapar em 1º, e +1 vida máxima' },
  troca_ousada: { 12: '+1 troca: 2 na preparação', 23: '+1 troca: 3 na preparação', 13: '+2 trocas: 3 na preparação' },
  avalanche: { 12: '+1 uso: 3 vezes por partida', 23: '+1 uso: 4 vezes por partida', 13: '+2 usos: 4 vezes por partida' },
  mao_do_ladrao: { 12: '+1 uso: 2 vezes por partida', 23: '+1 uso (3 por partida), e pode trocar às cegas com a mão do adversário', 13: '+2 usos (3 por partida), e pode trocar às cegas' },
  interrogatorio: { 12: 'Os dois vizinhos começam Marcados, e mostram 2 cartas (antes, 1)', 23: 'Mostram a mão inteira, e as suas marcas duram 1 queima a mais', 13: 'Os dois vizinhos começam Marcados e mostram a mão inteira, e as suas marcas duram 1 queima a mais' }
};
const textoMuda = (id, de, para) => (MUDA[id] && MUDA[id][`${de}${para}`]) || '';

// Texto completo do nível n (1 a 3) de uma melhoria; para os outros itens, o efeito do registro
// (do Lendário sai o "Precisa de...", que fica em textoRequisitos)
const PRECISA_NO_TEXTO = /\s*\*?Precisa de [^*]*\*?\s*$/;
function textoNivel(id, n) {
  const a = AJUDA[id];
  if (a && a.niveis && a.niveis[n - 1]) return a.niveis[n - 1];
  const x = POR_ID.get(id);
  if (!x) return '';
  if (x.familia === 'lendario') return x.niveis[0].replace(PRECISA_NO_TEXTO, '');
  return x.niveis ? x.niveis[Math.max(0, n - 1)] : x.efeito || '';
}
// O que um Lendário ou Duo pede, como a spec escreve ("Precisa de Mão Enxuta + ..."); '' para os outros
function textoRequisitos(id) {
  const x = POR_ID.get(id);
  if (!x) return '';
  if (x.familia === 'duo') return `Precisa de ${x.precisaTexto}.`;
  const m = x.familia === 'lendario' && x.niveis[0].match(/Precisa de [^*]*/);
  return m ? m[0].trim() : '';
}
const explicacao = (id) => (AJUDA[id] && AJUDA[id].explica) || '';


// Texto para o banner depois de recolher: o Xeque de quem jogou antes (lido dos eventos)
function textoAposRecolher(state, player, E) {
  let txt = '';
  // Escudo: o que queimou (relato de 2026-12-08: a faixa só dizia "recolheu tudo")
  const esc = (E || []).find(e => e.type === 'efeito' && e.id === 'escudo' && e.playerId === player.id && e.cards);
  if (esc) txt += ` O Escudo queimou ${esc.cards.map(nomeCarta).join(', ')}.`;
  const xq = (E || []).find(e => e.type === 'efeito' && e.id === 'xeque' && e.alvos && e.alvos[0] === player.id);
  if (!xq) return txt;
  const de = state.players.find(p => p.id === xq.playerId);
  const n = xq.cards.length;
  return txt + ` Xeque: ${de ? de.name : '?'} queimou ${n === 1 ? 'a menor carta' : `as ${n} menores cartas`}.`;
}

/* ---- Botões da mesa: as escolhas ao recolher e os botões acima da mão ------------------
   Quem monta cada botão é o dono do efeito (o poder em poderes/, o mecanismo em recolher.js);
   aqui fica só a frase. */
const nomeValor = (v) => ({ 11: 'J', 12: 'Q', 13: 'K', 14: 'A', 15: '2' }[v] || String(v));
// Aba Poderes: quem dá os usos a mais (fontes de ganhaUsoExtra, cada uma +1)
const NOME_FONTE_USO = { catalisador: 'o Catalisador', afinidade_espadas: 'a afinidade de ♠' };
function textoUsoExtra(fontes) {
  const quem = fontes.map(f => NOME_FONTE_USO[f]).join(' e ');
  return quem[0].toUpperCase() + quem.slice(1) + (fontes.length === 1 ? ' dá +1 uso.' : ` dão +${fontes.length} usos.`);
}
const nomeCarta = (c) => (c.isJoker ? 'Coringa' : nomeValor(c.val) + c.suit);
const valoresDoEscudo = (cartas) => [...new Set(cartas.map(c => nomeValor(c.val)))].map(v => 'os ' + v).join(' e ');
const BOTOES = {
  escudoDeMonte: 'Escudo de Monte: queimar o monte',
  reflexo: 'Reflexo: o anterior recolhe',
  seguro: (n) => `Seguro: levar só ${Math.ceil(n / 2)} de cima`,
  escudo: (cartas) => `Escudo: queimar ${valoresDoEscudo(cartas)} (${cartas.length} ${cartas.length === 1 ? 'carta' : 'cartas'})`,
  heranca: (n) => `Herança: queimar as ${Math.min(3, n)} mais baixas`,
  // Virar uma fechada: escolhidos antes de virar
  usarEscudo: (cartas, sobram, virada = false) => `Usar o Escudo: queimar ${valoresDoEscudo(cartas)}${virada ? ' e a carta virada' : ''} (fica ${sobram})`,
  usarSeguro: (n) => `Usar o Seguro: levar só ${Math.ceil(n / 2)} de cima`,
  usarOsDois: 'Usar os dois',
  // A Rede de Segurança (escolhida antes de virar, como o Escudo e o Seguro)
  usarRede: (resta) => `Usar a Rede de Segurança: a carta volta (${resta === 1 ? 'último uso' : `restam ${resta}`})`,
  semRede: 'Não usar: recolher tudo',
  // Poder de uso limitado que esta jogada dispararia (regra "sempre há escolha"): usar ou guardar
  perguntaUso: (nome) => `Usar ${nome} nesta jogada?`,
  usarPoder: (nome, resta) => `Usar ${nome} (${resta === 1 ? 'último uso' : `restam ${resta}`})`,
  guardarPoder: 'Guardar para depois',
  // Truques (B3): um botão por truque acima da mão, e os passos de escolha da Lixa e da Isca
  truque: (nome) => `Truque: ${nome}`,
  lixaQual: 'Lixa: queimar qual carta da mão?',
  iscaAberta: 'Isca: trocar qual das suas abertas?',
  iscaMao: 'Por qual carta da mão?',
  aberta: (c) => `${nomeCarta(c)} da sua mesa`,
  // Na sua vez ou na preparação (ações próprias de um poder: o botão e os passos de escolha)
  atalhoComprar: 'Comprar',
  atalhoNoLugar: 'Atalho: comprar em vez de recolher',
  maoDoLadrao: 'Mão do Ladrão',
  ladraoPegar: 'Mão do Ladrão: pegar qual carta?',
  ladraoDaMesa: (c, dono) => `${nomeCarta(c)} da mesa de ${dono.name}`,
  ladraoCego: (dono) => `Às cegas: uma carta da mão de ${dono.name}`,
  ladraoDar: 'Dar qual carta da sua mão?',
  trocaOusada: (resta) => `Troca Ousada (${resta} ${resta === 1 ? 'troca' : 'trocas'})`,
  trocaOusadaPegar: 'Troca Ousada: pegar qual aberta?',
  trocaOusadaFechada: 'No lugar de qual fechada sua?',
  fechadaN: (c, i) => (c.espiada ? `${nomeCarta(c)} (fechada ${i + 1}, você já conhece)` : `Fechada ${i + 1}`),
  cartaDaMao: (c) => nomeCarta(c),
  // Menu ⋯
  coroa: 'Coroa Gelada: o próximo perde a vez',
  coroaArmada: 'Coroa Gelada pronta: vale na sua próxima jogada.',
  coroaGuardada: 'Coroa Gelada guardada.'
};

/* ---- Dicas da run: no convite opcional do início de toda run (js/escalada-ui/arvores.js).
   Curtas e sobre o que vale em todo modo; confira os números com run/ (boss a cada 5, cópia da 11). */
const DICAS = Object.freeze([
  'Escape antes de ficar por último: o último perde 1 vida. Sem vidas, a run acaba.',
  'Venceu a partida? Escolha 1 melhoria entre 3. Escolher uma que você já tem a evolui (I → II → III).',
  'A cada 5 partidas vem um boss com uma regra fixa. Para vencer, escape antes dele. Vencendo, você recupera 1 vida e ganha uma relíquia.',
  'Os bots ficam mais fortes, e da partida 11 em diante copiam parte das suas melhorias.',
  'Na mesa, toque nos seus efeitos (junto da mão) e abra a aba Poderes para ver o que cada um faz.'
]);

export { textoMuda, textoNivel, textoRequisitos, textoUsoExtra, explicacao, textoAposRecolher, nomeValor, nomeCarta, BOTOES, DICAS };
