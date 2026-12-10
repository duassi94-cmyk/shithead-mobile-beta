// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+.

/* ==========================================================================
   PONTE: módulos ES → scripts clássicos do jogo (js/jogo/, js/escalada-ui/)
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
   Arquivo novo em js/jogo/ ou js/escalada-ui/: entra só na lista de js/arquivos.js, na ordem
   (a página, esta ponte e o sw.js leem dela).
   ========================================================================== */
import { AppConfig } from './config.js';
import { Store, LogDB } from './servicos/armazenamento.js';
import { AvatarModule } from './servicos/avatar.js';
import { NetLog } from './servicos/netlog.js';
import { LoggerModule } from './servicos/log.js';
import { SoundEngine } from './servicos/som.js';
import { Vibracao } from './servicos/vibracao.js';
import { Rng, stateDigest } from './nucleo/sorteio.js';
import { RulesEngine } from './nucleo/regras.js';
import { Core } from './nucleo/motor.js';
import { Mods } from './nucleo/modificadores.js';
import { Escalada } from './nucleo/escalada/run.js';
import { ganchosDe, ganchosDoJogador } from './nucleo/escalada/ganchos.js';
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
// Cenas de teste (tests/cenas.js, ?cena=nome): só fora da oficial. O painel tests/cenas.html
// abre cada cena numa moldura do próprio site; só essa moldura (mesma origem, com ?cena=) é aceita.
const CENA = AppConfig.ENV !== 'prod' && /[?&]cena=/.test(location.search);
const FRAMED = (() => {
  try { return window.top !== window.self && !(CENA && window.top.location.origin === location.origin); } catch (e) { return true; }
})();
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
  AppConfig, Store, LogDB, AvatarModule, NetLog, LoggerModule, SoundEngine, Vibracao,
  Rng, stateDigest, RulesEngine, Core, AIEngine, Mods, Escalada,
  Ganchos: { de: ganchosDe, doJogador: ganchosDoJogador }, // js/jogo/ pergunta as regras da pessoa por aqui, sem Mods
  Mesa, Aparencia, Retransmissao, Efeitos,
  PlayHistory: { MAX: HISTORY_MAX, before: historyBefore, add: addHistory, text: historyText }
}, Sanitizar);

// Registro do Service Worker (modo offline e atualização dos arquivos). No computador (local)
// e nas cenas, sem ele: cada recarga pega os arquivos novos, sem limpar cache (?sw=1 liga)
const SEM_SW = CENA || (AppConfig.ENV === 'local' && !/[?&]sw=1/.test(location.search));
if (SEM_SW && 'serviceWorker' in navigator) {
  navigator.serviceWorker.getRegistrations().then(rs => rs.forEach(r => r.unregister())).catch(() => {});
} else if ('serviceWorker' in navigator) {
  const register = () => navigator.serviceWorker.register('sw.js').catch(() => {});
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register);
}

// O jogo em si (js/jogo/ e js/escalada-ui/), na ordem da lista única js/arquivos.js
// (carregada pelo <script> do <head> do index.html, antes desta ponte; não reimportar aqui:
// seria um segundo download do mesmo arquivo, em outro modo de requisição)
const { JOGO } = self.ARQUIVOS;
// async = false: baixam em paralelo e executam na ordem da lista, depois desta ponte
if (!FRAMED) {
  for (const src of [...JOGO, ...(CENA ? ['tests/cenas.js'] : [])]) {
    const s = document.createElement('script');
    s.src = src;
    s.async = false;
    document.body.appendChild(s);
  }
  // Cena: sem som (sem gravar a preferência) e roda depois que o jogo terminou de carregar
  if (CENA) {
    SoundEngine.silenciar();
    window.addEventListener('load', () => { if (self.Cenas) self.Cenas.pelaUrl(); });
  }
}
