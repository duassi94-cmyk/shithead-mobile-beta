// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

/* ==========================================================================
   MODO ESCALADA · FACHADA (Mods)
   Junta numa API só o que o motor (js/nucleo/motor.js), a IA (js/bots/ia.js), as telas
   e os testes usam. Cada parte mora num arquivo próprio em js/nucleo/escalada/:
     catalogo.js  dados da spec: estados, melhorias, Duos, relíquias, Pactos, traços, bosses
     textos.js    o que quem joga lê: explicações, níveis, "o que muda", avisos
     jogador.js   nível, usos por partida, vizinhos, a menor carta para queimar
     estados.js   Marcado, Gelado, Desfalcado, Sobrecarregado e o tamanho da mão (T)
     bosses.js    níveis efetivos (relíquias), traços dos bots e regras fixas dos bosses
     efeitos.js   o que cada melhoria faz nos pontos de encaixe do motor
     arvores.js   contagem por naipe, afinidade e pré-requisitos (andar 2, Lendários, Duos)
     ganchos.js   a ÚNICA porta para o motor, as regras e a IA (eles não usam Mods)
   Sem modo Escalada nada disto muda a partida: o motor chama os ganchos, e fora da
   Escalada eles são neutros (o padrão da partida comum).
   Para acrescentar algo: dado → catalogo.js; texto → textos.js; efeito → efeitos.js,
   chamado por um gancho de ganchos.js. Exponha aqui só o que as telas e os testes usam.
   ========================================================================== */
import * as catalogo from './escalada/catalogo.js';
import * as textos from './escalada/textos.js';
import { TELA } from './escalada/textos-tela.js';
import * as jogador from './escalada/jogador.js';
import * as estados from './escalada/estados.js';
import * as bosses from './escalada/bosses.js';
import * as efeitos from './escalada/efeitos.js';
import * as arvores from './escalada/arvores.js';

const { T_PADRAO, T_MIN, T_MAX, REGISTRO, EXPERIMENTAIS, POR_ID, compativel } = catalogo;

const Mods = {
  T_PADRAO, T_MIN, T_MAX,
  REGISTRO, EXPERIMENTAIS, porId: (id) => POR_ID.get(id) || null, compativel,
  // jogador e estados
  nivel: jogador.nivel, usos: jogador.usos, podeUsar: jogador.podeUsar, usar: jogador.usar, vizinho: jogador.vizinho,
  ganhaUsoExtra: jogador.ganhaUsoExtra,
  talismaDoNaipe: (naipe) => Object.keys(catalogo.NAIPE_DO_TALISMA).find(id => catalogo.NAIPE_DO_TALISMA[id] === naipe) || null,
  temEstado: estados.temEstado, contarEstados: estados.contarEstados, vulneravel: estados.vulneravel,
  tamanhoMao: estados.tamanhoMao, so1Carta: estados.so1Carta, cartaBloqueadaPorEstado: estados.cartaBloqueadaPorEstado,
  aplicarEstado: estados.aplicarEstado, removerEstado: estados.removerEstado, tickEstados: estados.tickEstados,
  aoQueimar: estados.aoQueimar, aoBaralhoAcabar: estados.aoBaralhoAcabar, aoRecolher: estados.aoRecolher,
  copiarCampos: estados.copiarCampos, prepararJogador: estados.prepararJogador, mesaEsfriou: estados.mesaEsfriou,
  // efeitos das melhorias (pontos de encaixe do motor)
  maoInicial: efeitos.maoInicial, reservarExtras: efeitos.reservarExtras, aposDistribuir: efeitos.aposDistribuir,
  queimaExtra: efeitos.queimaExtra, limiteDo7: efeitos.limiteDo7, limiteDo7Mesa: efeitos.limiteDo7Mesa,
  aposJogada: efeitos.aposJogada, cartasDoEscudo: efeitos.cartasDoEscudo,
  planoRecolher: efeitos.planoRecolher, executarRecolher: efeitos.executarRecolher,
  ecoAplica: efeitos.ecoAplica, revideAplica: efeitos.revideAplica,
  // textos para quem joga
  textoNivel: textos.textoNivel, textoRequisitos: textos.textoRequisitos, textoUsoExtra: textos.textoUsoExtra, explicacao: textos.explicacao, textoMuda: textos.textoMuda,
  textoAposRecolher: textos.textoAposRecolher, nomeValor: textos.nomeValor, nomeCarta: textos.nomeCarta, DICAS: textos.DICAS, TELA,
  // tela da mesa: botões de quem recolhe e acima da mão (cada poder põe o seu)
  opcoesRecolher: efeitos.opcoesRecolher, opcoesFechada: efeitos.opcoesFechada,
  completarFechada: efeitos.completarFechada, naoUsarNaFechada: efeitos.naoUsarNaFechada, perguntasNaJogada: efeitos.perguntasNaJogada, perguntasNoRecolher: efeitos.perguntasNoRecolher,
  pedidosNoMenu: efeitos.pedidosNoMenu,
  botoesNaVez: efeitos.botoesNaVez, poderesComBotao: efeitos.poderesComBotao, cartasMostradas: efeitos.cartasMostradas, mesaCedo: efeitos.mesaCedo,
  // árvores da build: naipes, afinidade e pré-requisitos (tela das árvores e ofertas)
  NAIPES: arvores.NAIPES, contarNaipes: arvores.contarNaipes, nivelAfinidade: arvores.nivelAfinidade,
  modsDeAfinidade: arvores.modsDeAfinidade, requisitosCumpridos: arvores.requisitosCumpridos,
  // níveis efetivos, traços e bosses
  nivelEfetivo: bosses.nivelEfetivo, nivelDoTraco: bosses.nivelDoTraco, modsDeTracos: bosses.modsDeTracos,
  bossAtivo: bosses.bossAtivo, ehAlvo: bosses.ehAlvo, dezSemPoder: bosses.dezSemPoder
};

export { Mods };
