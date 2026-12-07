// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

/* Modo Escalada · OS MODOS COMO PERFIS DE SISTEMAS SOBRE A MESMA BASE
   A tabela "Sistema × modo" da spec (docs/modo-escalada-mvp.md, seções 0.2 e 0.4) mora aqui e
   só aqui: cada modo é um perfil que diz o valor de cada sistema, e o mesmo código da run, do
   motor e da tela serve aos três. Um modo fica jogável sozinho (implementado) quando todo
   valor que o perfil pede já existe no código (lista "feitos" de cada sistema).
   Onde mexer:
   - um sistema novo pronto (ex.: as portas na B2): ponha o valor em "feitos" do sistema e diga em
     "onde" o arquivo que o lê. Quando o último sistema da Encosta ficar pronto, ela abre;
   - um sistema que ainda não existe na tabela: uma linha em SISTEMAS e o valor em cada perfil.
   tests/node/modos.mjs confere que os perfis estão completos, que os valores existem e que
   nenhum outro arquivo decide pelo nome do modo. */

/* Cada sistema: o que é, a seção da spec, os valores possíveis, os já feitos e quem lê.
   Valor de lista (andares): cada item precisa estar em "feitos". */
const SISTEMAS = Object.freeze({
  escolhaDeMesa: { nome: 'Caminho: em sequência, portas ou mapa', secao: '4.0 e 4.1', valores: ['nenhuma', 'portas', 'mapa'], feitos: ['nenhuma', 'portas'], onde: 'run/portas.js (e run.js: resultado)' },
  andares: { nome: 'Andares de melhorias', secao: '5', valores: [1, 2], feitos: [1, 2], onde: 'run/ofertas.js (elegiveis)' },
  lendarios: { nome: 'Lendários', secao: '5', valores: [false, true], feitos: [false, true], onde: 'run/ofertas.js' },
  duos: { nome: 'Duos', secao: '6', valores: [false, true], feitos: [false, true], onde: 'run/ofertas.js' },
  vulneravel: { nome: 'Vulnerável (2 estados ou mais)', secao: '3.2', valores: [false, true], feitos: [false, true], onde: 'run.js (montarPartida)' },
  afinidade: { nome: 'Afinidade', secao: '3.4', valores: [false, true], feitos: [false, true], onde: 'run/build.js' },
  apostadores: { nome: 'Apostadores', secao: '7', valores: [false, true], feitos: [false, true], onde: 'run/apostadores.js (e run.js: novaRun); poderes/apostadores.js' },
  intencao: { nome: 'Bosses: intenção com contagem', secao: '8.3', valores: [false, true], feitos: [false, true], onde: 'run.js (montarPartida); poderes/intencoes.js e regras-bosses.js' },
  faseDois: { nome: 'Bosses: 2ª fase e máscaras', secao: '8.3', valores: [false, true], feitos: [false], onde: 'bosses.js' },
  pactos: { nome: 'Pactos', secao: '8.1', valores: [false, true], feitos: [false, true], onde: 'run/pos-boss.js (e bosses.js, run/build.js)' },
  tracos: { nome: 'Traços dos bots', secao: '8.2', valores: ['basicos', 'todos'], feitos: ['basicos', 'todos'], onde: 'run/inimigos.js (TRACOS)' },
  elites: { nome: 'Elites', secao: '8.4', valores: [false, 'mesa', 'mapa'], feitos: [false, 'mesa'], onde: 'run/portas.js e run/inimigos.js; poderes/elites.js' },
  truques: { nome: 'Truques', secao: '9.3', valores: [false, true], feitos: [false, true], onde: 'run/truques.js (e run.js: resultado); poderes/truques.js' },
  economia: { nome: 'Fichas, Bodega e Fogueira', secao: '9.1 e 9.2', valores: [false, true], feitos: [false], onde: 'run.js (resultado)' },
  reliquiasMenores: { nome: 'Relíquias menores', secao: '4.1.1', valores: [false, true], feitos: [false], onde: 'run/pos-boss.js' },
  baralhoDaRun: { nome: 'Baralho da run, sigilos e totem', secao: '9.4', valores: [false, true], feitos: [false], onde: 'run.js (montarPartida)' },
  eventos: { nome: 'Eventos e o Crupiê', secao: '9.5', valores: [false, true], feitos: [false], onde: 'run.js' },
  maldicoes: { nome: 'Maldições', secao: '9.6', valores: [false, true], feitos: [false], onde: 'efeitos.js' },
  bencao: { nome: 'Bênção da Taverna', secao: '9.7', valores: [false, true], feitos: [false], onde: 'run.js' },
  fantasmas: { nome: 'Fantasmas', secao: '9.8', valores: [false, true], feitos: [false], onde: 'run/recorde.js' },
  ascensoes: { nome: 'Ascensões', secao: '9.9', valores: [false, true], feitos: [false], onde: 'run/recorde.js' }
});

/* Os perfis (a tabela da spec, coluna por coluna). A ordem de ORDEM_MODOS é a da escalada:
   vencer o boss 10 num modo libera o seguinte (run/recorde.js). */
const PERFIS = {
  trilha: {
    id: 'trilha', nome: 'Trilha', escolhaDeMesa: 'nenhuma', andares: [1], lendarios: false, duos: false,
    vulneravel: false, afinidade: false, apostadores: false, intencao: false, faseDois: false, pactos: false,
    tracos: 'basicos', elites: false, truques: false, economia: false, reliquiasMenores: false,
    baralhoDaRun: false, eventos: false, maldicoes: false, bencao: false, fantasmas: false, ascensoes: false
  },
  encosta: {
    id: 'encosta', nome: 'Encosta', escolhaDeMesa: 'portas', andares: [1, 2], lendarios: true, duos: true,
    vulneravel: true, afinidade: true, apostadores: true, intencao: true, faseDois: false, pactos: true,
    tracos: 'todos', elites: 'mesa', truques: true, economia: false, reliquiasMenores: false,
    baralhoDaRun: false, eventos: false, maldicoes: false, bencao: false, fantasmas: false, ascensoes: false
  },
  cume: {
    id: 'cume', nome: 'Cume', escolhaDeMesa: 'mapa', andares: [1, 2], lendarios: true, duos: true,
    vulneravel: true, afinidade: true, apostadores: true, intencao: true, faseDois: true, pactos: true,
    tracos: 'todos', elites: 'mapa', truques: true, economia: true, reliquiasMenores: true,
    baralhoDaRun: true, eventos: true, maldicoes: true, bencao: true, fantasmas: true, ascensoes: true
  }
};
const ORDEM_MODOS = ['trilha', 'encosta', 'cume'];

// Os sistemas que o perfil pede e o código ainda não tem ([] = o modo está pronto)
function faltando(perfil) {
  return Object.keys(SISTEMAS).filter(s => {
    const v = perfil[s];
    return [].concat(v).some(x => !SISTEMAS[s].feitos.includes(x));
  });
}

const MODOS = Object.freeze(Object.fromEntries(ORDEM_MODOS.map(id => {
  const p = PERFIS[id];
  return [id, Object.freeze({ ...p, andares: Object.freeze(p.andares.slice()), implementado: faltando(p).length === 0 })];
})));

// O perfil de um modo que dá para jogar; um modo desconhecido ou ainda em construção é erro
function perfilJogavel(id) {
  const p = MODOS[id];
  if (!p) throw new Error('modo desconhecido: ' + id);
  if (!p.implementado) throw new Error(`modo ainda em construção: ${id} (falta: ${faltando(p).join(', ')})`);
  return p;
}
// O modo seguinte na escalada (o que este libera), ou null
const proximoModo = (id) => ORDEM_MODOS[ORDEM_MODOS.indexOf(id) + 1] || null;

export { SISTEMAS, MODOS, ORDEM_MODOS, faltando, perfilJogavel, proximoModo };
