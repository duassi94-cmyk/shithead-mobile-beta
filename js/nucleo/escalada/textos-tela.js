// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

/* Modo Escalada · TEXTOS DAS TELAS: toda frase que quem joga lê nas telas da Escalada (portas,
   oferta, run, árvores, aba Poderes, mesa), num lugar só (pedido do Eduardo, 2026-12-09: "uma
   alteração altera todos"). As telas (js/escalada-ui/) só chamam pelo nome: Mods.TELA.grupo.chave,
   texto fixo ou função com os valores da hora. O teste tests/node/frases-soltas.mjs falha se uma
   frase for escrita direto numa tela.
   Os textos de cada poder (explicação, níveis, o que muda) ficam em textos.js.
   Onde mexer: qualquer frase das telas da Escalada. Revisar tudo de uma vez:
   node docs/ferramentas/textos.mjs (gera docs/escalada-textos.md). */

const TELA = {
  // Os naipes: cada um é uma escola com o seu tema
  naipes: {
    '♠': { nome: 'Espadas', tema: 'queimar o monte' },
    '♥': { nome: 'Copas', tema: 'aguentar o tranco' },
    '♦': { nome: 'Ouros', tema: 'mão cheia' },
    '♣': { nome: 'Paus', tema: 'atrapalhar os bots' }
  },

  // Afinidade (balão ao tocar em "Afinidade q/2")
  afinidade: {
    titulo: (nome, q) => `Afinidade de ${nome}: ${q} ${q === 1 ? 'melhoria' : 'melhorias'}`,
    com: (k, texto) => `Com ${k}: ${texto}`,
    contam: (naipe, nome) => `Contam as melhorias de ${naipe}, os Duos com ${naipe} e o Talismã de ${nome}.`,
    rotulo: (q) => `Afinidade ${q >= 4 ? '4/4' : `${q}/${q >= 2 ? 4 : 2}`}`,
    rotuloNaipe: (naipe, q) => `Afinidade ${naipe} ${q >= 4 ? '4/4' : `${q}/${q >= 2 ? 4 : 2}`}`,
    verOQueDa: (nome, q) => `Afinidade de ${nome}: ${q}. Ver o que ela dá`
  },

  // A sigla T dos textos do registro (pactos, Apostadores) vira "mão" na tela (base.js, limpo)
  sigla: { seuT: 'Sua mão', t: 'Mão' },

  // Mesa de jogo: seus efeitos junto da mão, pastilhas dos assentos, escolhas e avisos
  mesa: {
    intencao: (nome, n, texto) => `${nome} daqui a ${n} ${n === 1 ? 'vez' : 'vezes'}: ${texto}`,
    vulneravel: 'Vulnerável',
    vulneravelTitulo: (exp) => `Vulnerável: ${exp}`,
    escudos: (n) => `${n} ${n === 1 ? 'escudo' : 'escudos'}`,
    mostra: 'mostra da mão', nomeEscudos: 'Escudos', // nos estados lidos do assento
    naMao: (cartas) => `Na mão: ${cartas}`,
    // o detalhe curto de cada estado (com 1 estado só, na pastilha)
    detalhe: { marcado: 'evite recolher', gelado: '1 carta, sem 2 e 10', mao: (t) => `mão de ${t}` },
    truque: (nome, exp) => `Truque ${nome}: ${exp}`,
    agoraNao: ' (agora não)',
    voceTem: (txt, exp) => `Você tem ${txt}. ${exp}`,
    voceEsta: (nome, exp) => `Você está ${nome}. ${exp}`,
    seusEfeitos: 'Seus efeitos',
    maoAte: (t) => `Você completa a mão até ${t} cartas`,
    mao: (t) => `Mão ${t}`,
    chip: (vidas, partida, nomes, t) => `${vidas} vidas, partida ${partida}` + (nomes ? `; ${nomes}` : '') + (t !== 3 ? `; mão de ${t}` : ''),
    avisoBotao: (txt) => `${txt}: toque no botão acima da sua mão para usar.`,
    pegarMonte: 'Pegar o monte',
    recolherTudo: 'Recolher tudo',
    seFechadaNaoServir: 'Se a fechada não servir'
  },

  // Aba Poderes (na mesa e na run)
  poderes: {
    elevada: ' (elevada por relíquia)',
    pacto: (preco) => `Pacto. Preço: ${preco}.`,
    reliquia: { mitico: 'Relíquia mítica', epico: 'Relíquia épica' },
    reliquias: { mitico: 'Relíquias míticas', epico: 'Relíquias épicas' },
    especiais: 'Lendários e Duos',
    nivel: (r) => `Nível ${r}`,
    melhorias: (n) => (n === 1 ? '1 melhoria' : `${n} melhorias`),
    grupoNaipe: (naipe, nome, tema) => `${naipe} ${nome} · ${tema}`,
    talisma: 'Talismã: +1 nível',
    duos: 'Duos · dois naipes',
    porNaipe: 'Por naipe',
    porForca: 'Por força',
    seus: 'Seus poderes',
    ordenar: 'Ordenar os poderes',
    nenhum: 'Nenhum poder ainda. Vença uma partida para escolher o primeiro.',
    escudos: (n) => `Escudos: ${n}`,
    voceEsta: (nome) => `Você está ${nome}`,
    proxima: (nome, texto, n) => `Próxima: ${nome} (${texto}), daqui a ${n} ${n === 1 ? 'vez' : 'vezes'}.`,
    boss: (nome) => `Boss: ${nome}`,
    bossVencer: 'Para vencer, escape antes dele.',
    truques: (nomes) => `Truques: ${nomes}`,
    truquesComo: 'Uso único, na sua vez, antes de jogar: toque no botão do truque, acima da sua mão. Usar não gasta a vez.',
    elite: (nome) => `Elite: ${nome}`,
    copiou: (lista) => `Copiou de você: ${lista}`,
    tracos: (lista) => `Traços: ${lista}`,
    nestaMesa: 'Nesta mesa',
    palavras: 'Palavras-chave: estados, escudo e queima',
    semRun: 'Sem run em andamento.'
  },

  // Árvores de poderes (folha aberta da run e da oferta) e o convite do início da run
  arvores: {
    titulo: 'Árvores de poderes',
    intro: 'Cada naipe é uma escola. Depois de cada partida vencida você escolhe 1 melhoria entre 3; escolher uma que já tem a evolui (I → II → III).',
    vazio: 'Nada aqui ainda: vença uma partida para escolher a primeira melhoria.',
    palavras: 'Palavras-chave (toque numa para ver)',
    filtros: { minhas: 'Minhas', posso: 'Posso pegar', todas: 'Todas' },
    qualquerDe: (naipe) => `qualquer melhoria de ${naipe}`,
    irAte: (nome, nivel, tem) => `${nome}${nivel ? ` nível ${nivel}` : ''}${tem ? ' (já tem)' : ''}: ir até ela`,
    precisaDe: 'Precisa de',
    nivel: (r) => `nível ${r}`,
    naoTem: 'ainda não tem',
    abreCom: (naipe) => `Abre com uma melhoria do andar 1 de ${naipe}.`,
    comoFunciona: (nome) => `Como funciona ${nome}`,
    fora: 'Não aparece com as regras desta run.',
    fixado: 'Objetivo fixado (tocar desfaz)',
    fixar: 'Fixar como objetivo',
    duos: 'Duos',
    duosSub: 'dois naipes juntos',
    afinidadeTrancada: 'Afinidade (bônus por juntar melhorias de um naipe)',
    antesDeComecar: 'Antes de começar',
    verArvores: 'Ver as árvores de poderes',
    dicas: 'Dicas da run'
  },

  // Início da Escalada: o modo, o estilo de regras, o Apostador e a melhoria inicial
  inicio: {
    intro: 'Partidas seguidas contra bots cada vez mais fortes. Ficar por último custa 1 das 3 vidas. A cada 5 partidas vem um boss, e é preciso escapar antes dele. Cada vitória dá uma melhoria, e cada boss vencido, uma relíquia.',
    modos: {
      trilha: 'Partidas em sequência: uma melhoria a cada vitória e uma relíquia a cada boss.',
      encosta: 'Você escolhe a mesa de cada partida. Elites, intenções dos bosses, Pactos, truques e um Apostador.',
      cume: 'O mapa do ciclo, com paradas, economia e eventos.'
    },
    modo: (r, nome) => `Modo ${r} · ${nome}`,
    recorde: (pontos, bosses) => `Recorde: ${pontos} pontos, ${bosses} ${bosses === 1 ? 'boss' : 'bosses'}`,
    semRecorde: 'Sem recorde ainda',
    trancado: 'Vença o boss 10 no modo anterior',
    emConstrucao: 'Em construção',
    emAndamento: 'Run em andamento',
    resumoRun: (partida, pontos, estilo) => ` Partida ${partida} · ${pontos} ${pontos === 1 ? 'ponto' : 'pontos'} · ${estilo}`,
    regraPropria: 'Regra própria',
    estilo: 'Estilo de regras',
    estiloNota: 'O estilo fica fixo até o fim da run. O recorde é separado por estilo.',
    comecar: 'Começar run',
    comecarOutra: 'Começar outra run',
    apostadorTrancado: (nome) => `Vença o boss 10 com ${nome}`,
    naipeFavorito: (naipe) => `Naipe favorito: ${naipe}.`,
    melhoriaInicial: 'Melhoria inicial',
    confirmarOutra: 'Começar outra run? A run em andamento será perdida.',
    confirmarAbandonar: 'Abandonar a run? O progresso dela será perdido (o recorde continua).'
  },

  // Tela da run: vidas, próxima partida, boss, a sua build
  run: {
    vidas: (v, max) => (v > max ? `${v} vidas (a ${v}ª não volta)` : `${v} de ${max} vidas`),
    partida: (n, boss) => (boss ? `Partida ${n} · boss` : `Partida ${n}`),
    bossNa: (n) => `na partida ${n}`,
    bossVencer: 'Para vencer, escape antes do boss.',
    pressao: (p, extra) => `Sua build está forte (pressão ${p}): ${extra ? `o boss ganha +${extra} ${extra === 1 ? 'traço' : 'traços'}, e ` : ''}as recompensas vêm mais raras.`,
    semMelhoria: 'Nenhuma melhoria ainda. Vença uma partida para escolher a primeira.',
    verPeca: (nome, nivel) => `${nome}${nivel ? `, nível ${nivel}` : ''}: ver o que faz`,
    apostador: (nome) => `${nome} (Apostador)`,
    truque: (nome) => `${nome} (truque)`,
    truqueComo: 'Use na sua vez, pelo botão do truque acima da sua mão.',
    copia: (n) => `A mesa aprendeu seus truques: nesta partida, cada bot copia ${n} das suas melhorias.`,
    objetivoCumprido: 'pré-requisitos cumpridos: já pode aparecer nas ofertas',
    objetivoFalta: (n, lista) => `falta${n === 1 ? '' : 'm'} ${n} ${n === 1 ? 'pré-requisito' : 'pré-requisitos'} (${lista})`,
    suaBuild: 'Sua build',
    verArvores: 'Ver as árvores de poderes',
    comoCadaPoder: 'Como funciona cada poder',
    enfrentar: (nome) => `Enfrentar ${nome}`,
    jogar: (n) => `Jogar partida ${n}`,
    abandonar: 'Abandonar run'
  },

  // Oferta: a escolha de melhoria ou relíquia depois de vencer
  oferta: {
    preco: (ganho, preco) => `${ganho}. Preço: ${preco}.`,
    sobe: (de, para) => `Sobe ${de} → ${para}`,
    afinidade: (naipe, q, alvo) => `Afinidade ${naipe} ${q}/${alvo}`,
    abre: (nome) => `Abre ${nome}`,
    andar2: (naipe) => `Abre o andar 2 de ${naipe}`,
    rumo: (nome, n) => `Rumo a ${nome} · falta ${n}`,
    // O balão dos selos (tocar no selo): o que ele quer dizer, o que o poder faz e o que ele pede
    explicaAbre: (nome) => `Com esta escolha, ${nome} passa a poder aparecer nas ofertas.`,
    explicaRumo: (n) => `Esta escolha cumpre um pré-requisito. Depois dela, falta${n === 1 ? '' : 'm'} ${n}.`,
    explicaAndar2Titulo: (naipe) => `Andar 2 de ${naipe}`,
    explicaAndar2: (naipe) => `É a sua 1ª melhoria do andar 1 de ${naipe}: com ela, as melhorias do andar 2 de ${naipe} passam a poder aparecer nas ofertas.`,
    explicaTipo: { lendario: 'Lendário', duo: 'Duo' },
    bonus: { limpa: 'bônus de vitória limpa', primeiro: 'bônus de 1º lugar', elite: 'bônus da elite', sangue: 'Pacto de Sangue' },
    junta: (naipes) => `Junta ${naipes}`,
    topo: (nome) => `Topo da árvore de ${nome}`,
    pactoSub: 'Vale até o fim da run, com o preço',
    doBoss: (nome) => `Do ${nome}`,
    geral: 'Geral',
    com: (r) => `Com ${r}: `,
    agora: (r) => `Agora (${r}): `,
    cumpriu: 'Você cumpriu:',
    evoluirAria: (nome, de, para, muda, texto) => `${nome}, evoluir do nível ${de} para ${para}. ${muda}. Com ${para}: ${texto}`,
    novaAria: (nome, nova, r, texto) => `${nome}, ${nova ? 'nova, ' : ''}nível ${r}. ${texto}`,
    toqueEntra: 'Toque numa melhoria para ver qual entra junto.',
    toqueSobe: 'Toque numa melhoria para ver qual sobe junto.',
    escolha: 'Escolha uma opção',
    confirmar: (nome) => `Confirmar: ${nome}`,
    grupoMelhorias: 'Melhorias oferecidas',
    grupoReliquias: 'Relíquias oferecidas',
    entraJunto: (nome) => `Entra junto: ${nome}`,
    sobeJunto: (nome, de, para) => `Sobe junto: ${nome} ${de} → ${para}`,
    comoFuncionam: 'Como funcionam',
    esconder: 'Esconder detalhes',
    ativas: 'Suas melhorias ativas',
    bossVencido: (nome) => `${nome || 'O boss'} foi vencido!`,
    reliquiaIntro: 'Escolha 1 relíquia. Elas são mais fortes que as melhorias e valem até o fim da run.',
    titulo: { calice: 'Mesa do Cálice', elite: 'Você venceu a elite!', escapou: 'Você escapou!' },
    intro: {
      vazia: 'Todas as melhorias já estão no nível III.',
      novas: 'Suas melhorias já estão todas no nível III. Escolha 1 entre estas outras; a de nível mais baixo entre as demais entra junto.',
      semDoNaipe: (nome) => `Suas melhorias de ${nome} já estão todas no III: escolha 1 melhoria de qualquer naipe.`,
      calice: (n) => 'Escolha 1 melhoria sua para subir um nível.' + (n > 2 ? ' A de nível mais baixo entre as outras duas sobe junto.' : n === 2 ? ' A outra sobe junto.' : ''),
      elite: 'Escolha 1 melhoria. Cada opção vem com +1 raridade.',
      naipe: (nome) => `Escolha 1 melhoria de ${nome}.`,
      qualquer: 'Escolha 1 melhoria.'
    }
  },

  // Fim da run
  fim: {
    titulo: 'Fim da run',
    resumo: (partida, pontos, bosses) => `Você chegou à partida ${partida} com ${pontos} ${pontos === 1 ? 'ponto' : 'pontos'} e venceu ${bosses} ${bosses === 1 ? 'boss' : 'bosses'}.`,
    recorde: (estilo) => ` Novo recorde no estilo ${estilo}!`,
    build: 'Build final',
    nova: 'Nova run'
  },

  // O resultado de uma partida (faixa da tela da run)
  resultado: {
    semVidas: 'Sem vidas: a run acabou.',
    limpa: 'Vitória limpa! Ninguém tirou uma carta da mesa: +2 pontos e ',
    limpaFolego: 'Vitória limpa! Ninguém tirou uma carta da mesa: +2 pontos. ',
    truque: (nome) => ` Caiu um truque: ${nome}.`,
    bossLimpa: 'uma relíquia Mítica garantida. Recupera 1 vida.',
    bossVenceu: 'Você escapou antes do boss! Recupera 1 vida e escolhe uma relíquia.',
    bossPerdeu: 'O boss escapou antes de você: perdeu 1 vida. Ele espera você de novo.',
    folego: ' O Fôlego Longo devolveu 1 vida.',
    ultimo: 'Você ficou por último e perdeu 1 vida.',
    escapou: 'Você escapou! ',
    mesaFolego: 'A Mesa do Fôlego devolveu 1 vida.',
    novasLimpa: 'o Cálice oferece outras melhorias (as suas já estão no III).',
    novas: 'Você escapou! Suas melhorias já estão no III: escolha uma entre outras; mais uma entra junto.',
    caliceLimpa: 'a evolução sobe mais um nível.',
    calice: 'Você escapou! Escolha uma melhoria para subir de nível; outra sobe junto.',
    eliteLimpa: 'as melhorias sobem ainda mais.',
    elite: 'Você venceu a elite! Escolha uma melhoria com +1 raridade.',
    naipeLimpa: 'as 3 melhorias sobem um nível.',
    naipe: (nome) => `Você escapou! Escolha uma melhoria de ${nome}.`,
    qualquer: 'Você escapou! Escolha uma melhoria.'
  },

  // Portas: a escolha da próxima mesa (Encosta)
  portas: {
    titulo: (n) => `Partida ${n}: escolha a mesa`,
    intro: 'Cada mesa mostra o que você ganha se vencer nela.',
    grupo: 'Mesas para a próxima partida',
    escolha: 'Escolha uma mesa',
    irPara: (titulo) => `Ir para: ${titulo}`,
    proxima: 'Próxima mesa',
    mesaNaipe: (nome) => `Mesa de ${nome}`,
    naipe: (nome) => `Vença para escolher 1 melhoria de ${nome}, entre 3.`,
    naipeEsgotado: (nome) => `Suas melhorias de ${nome} já estão todas no III: vença para escolher 1 melhoria de qualquer naipe, entre 3.`,
    tema: (t) => `Tema: ${t}`,
    podeSair: 'Pode sair:',
    calice: 'Mesa do Cálice',
    caliceTexto: 'Vença para subir uma melhoria sua um nível (escolha entre 3); a mais baixa das outras sobe junto.',
    caliceTudoIII: 'Suas melhorias já estão todas no III: vença para escolher 1 entre 3 outras melhorias; a mais baixa das outras entra junto.',
    caliceSoUma: (nome) => `Só ${nome} ainda sobe: vença para subir ela um nível (nenhuma sobe junto).`,
    folego: 'Mesa do Fôlego',
    folegoTexto: 'Vença para recuperar 1 vida.',
    elite: (nome) => `Elite: ${nome}`,
    eliteTexto: (habilidade) => `${habilidade} Vença (sem ficar por último) para escolher 1 melhoria com +1 raridade.`
  },

  // O mapa do ciclo (Modo III, Cume). Por enquanto só na cena mapa-cume.
  mapa: {
    ciclo: (n) => `Ciclo ${n}`,
    fichas: (n) => `${n} ${n === 1 ? 'ficha' : 'fichas'}`,
    grupo: 'Mapa do ciclo, do boss até a primeira partida',
    titulo: 'Escolha o caminho',
    intro: 'Toque num ponto para ver o que ele dá.',
    escolha: 'Escolha um ponto',
    parada: 'Parada',
    pode: 'Dá para ir agora',
    depois: 'Ainda não dá para ir',
    fora: 'Fora do seu caminho',
    feito: 'Você já passou aqui',
    naipe: (nome) => `Vença para escolher 1 melhoria de ${nome}, entre 3, e ganhar 10 fichas.`,
    elite: 'Elite',
    eliteTexto: (habilidade) => `${habilidade} Vença para escolher 1 melhoria com +1 raridade e ganhar 1 relíquia menor e 25 fichas.`,
    bodega: 'Bodega',
    bodegaTexto: 'Gaste fichas em melhorias, truques e relíquias menores.',
    fogueira: 'Fogueira',
    fogueiraTexto: (preco) => `Escolha um: descansar (1 vida, por ${preco} fichas), forjar (+1 nível numa melhoria) ou fogo alto (+1 nível em duas, com o risco de perder uma).`,
    bossTexto: (regra) => `${regra}. Vença para escolher 1 relíquia e ganhar 30 fichas.`
  }
};

export { TELA };
