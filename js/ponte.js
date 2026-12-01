// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+.

/* ==========================================================================
   PONTE DE TRANSIÇÃO: módulos ES → game.js
   O jogo está migrando por partes para módulos ES (js/):
     config.js            AppConfig (versão, build, ambiente, cartas, bots)
     servicos/            armazenamento (Store, LogDB), avatar, log de partidas,
                          log de conexão (+ captura de erros), som, aparência (Aparencia)
     nucleo/              sorteio (semente, impressão digital), regras, motor (Core),
                          histórico público de jogadas (PlayHistory), modificadores
                          do modo Escalada (Mods: T, estados, registro) e a run
                          do modo Escalada (Escalada: curva, ofertas, vidas)
     bots/ia.js           IA dos bots
     rede/sanitizar.js    limpeza de tudo que chega da rede, código da sala
     rede/retransmissao.js  servidores TURN (Metered) para as partidas online
     mesa/componentes.js  desenho da mesa em componentes (Preact + htm, vendor/)
     mesa/efeitos.js      sensação de jogo: efeitos e vibração de cada jogada (Efeitos)
   A tela, a rede e o fluxo da partida ficam em js/jogo/ (scripts clássicos que dividem o
   escopo global e usam esses nomes como globais). Esta ponte os entrega em window e só
   então carrega a lista JOGO, na ordem, em qualquer navegador; no fim dela, a tela do
   Escalada (js/escalada-ui/). As ferramentas de teste (tests/) usam os mesmos nomes.
   Arquivo novo em js/jogo/: entra na lista JOGO (na ordem) e no ASSETS do sw.js
   (tests/node/modulos.mjs confere).
   ========================================================================== */
import { AppConfig } from './config.js';
import { Store, LogDB } from './servicos/armazenamento.js';
import { AvatarModule } from './servicos/avatar.js';
import { NetLog } from './servicos/netlog.js';
import { LoggerModule } from './servicos/log.js';
import { SoundEngine } from './servicos/som.js';
import { Rng, stateDigest } from './nucleo/sorteio.js';
import { RulesEngine } from './nucleo/regras.js';
import { Core } from './nucleo/motor.js';
import { Mods } from './nucleo/modificadores.js';
import { Escalada } from './nucleo/escalada/run.js';
import { HISTORY_MAX, historyBefore, addHistory, historyText } from './nucleo/historico.js';
import { AIEngine } from './bots/ia.js';
import * as Sanitizar from './rede/sanitizar.js';
import { Retransmissao } from './rede/retransmissao.js';
import { Mesa } from './mesa/componentes.js';
import { Aparencia } from './servicos/aparencia.js';
import { Efeitos } from './mesa/efeitos.js';

// Dentro de uma moldura de outro site (iframe): o jogo não abre ali. Evita que uma página
// alheia "vista" o jogo e capture toques (o GitHub Pages não deixa mandar o cabeçalho
// que bloqueia isso no servidor). Mostra um link para abrir o jogo direto.
const FRAMED = (() => { try { return window.top !== window.self; } catch (e) { return true; } })();
if (FRAMED) {
  document.body.textContent = '';
  const a = document.createElement('a');
  a.href = location.href;
  a.target = '_top';
  a.rel = 'noopener';
  a.textContent = 'Abrir o Shithead! numa aba própria';
  a.className = 'framed-link';
  document.body.appendChild(a);
}

// Aparência escolhida neste aparelho (cores dos naipes, verso, feltro): antes de desenhar
Aparencia.apply();

Object.assign(window, {
  AppConfig, Store, LogDB, AvatarModule, NetLog, LoggerModule, SoundEngine,
  Rng, stateDigest, RulesEngine, Core, AIEngine, Mods, Escalada,
  Mesa, Aparencia, Retransmissao, Efeitos,
  PlayHistory: { MAX: HISTORY_MAX, before: historyBefore, add: addHistory, text: historyText }
}, Sanitizar);

// Registro do Service Worker (modo offline e atualização dos arquivos)
if ('serviceWorker' in navigator) {
  const register = () => navigator.serviceWorker.register('sw.js').catch(() => {});
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register);
}

// O jogo em si, na ordem: cada arquivo pode usar, ao carregar, o que os anteriores definiram.
// As telas do modo Escalada (só no beta) usam funções do jogo, então vêm depois.
const JOGO = [
  'js/jogo/00-estado.js',
  'js/jogo/10-reacoes.js',
  'js/jogo/15-limpeza-visual.js',
  'js/jogo/20-placar.js',
  'js/jogo/30-rede-conexao.js',
  'js/jogo/31-rede-host.js',
  'js/jogo/32-rede-sala.js',
  'js/jogo/40-partida.js',
  'js/jogo/50-toque.js',
  'js/jogo/60-desenho.js',
  'js/jogo/70-tutorial.js',
  'js/jogo/80-telas.js',
  'js/jogo/81-regras-ui.js',
  'js/jogo/82-paineis.js',
  'js/jogo/90-eventos.js',
  // Escalada: ajudantes → poderes → peças da mesa → telas da run (dona do estado da run)
  'js/escalada-ui/base.js',
  'js/escalada-ui/poderes.js',
  'js/escalada-ui/mesa.js',
  'js/escalada-ui/telas.js'
];
// async = false: baixam em paralelo e executam na ordem da lista, depois desta ponte
if (!FRAMED) {
  for (const src of JOGO) {
    const s = document.createElement('script');
    s.src = src;
    s.async = false;
    document.body.appendChild(s);
  }
}
