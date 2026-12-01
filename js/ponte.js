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
   O game.js (tela, rede, fluxo da partida) ainda é um script clássico que usa esses
   nomes como globais. Esta ponte os entrega em window e só então carrega o game.js,
   na ordem certa em qualquer navegador. As ferramentas de teste (tests/) usam os
   mesmos nomes. Cada parte que sair do game.js para um módulo deixa de precisar daqui.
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

// Agora o game.js (async = false: executa assim que chegar, depois desta ponte)
if (!FRAMED) {
  const script = document.createElement('script');
  script.src = 'game.js';
  script.async = false;
  document.body.appendChild(script);
  // Telas do modo Escalada (só no beta): usam as funções do game.js, então vêm depois dele
  const esc = document.createElement('script');
  esc.src = 'js/escalada-tela.js';
  esc.async = false;
  document.body.appendChild(esc);
}
