// Service Worker do Shithead! Mobile
// Estratégia "rede primeiro": sempre tenta baixar a versão mais nova do GitHub Pages
// e só usa o cache quando estiver offline. Assim, cada atualização publicada
// aparece para os jogadores sem precisar limpar o cache do navegador.
//
// O jogo oficial (/shithead-mobile/) e o beta (/shithead-mobile-beta/) ficam no mesmo
// endereço do GitHub (duassi94-cmyk.github.io): cada um usa caches com o próprio
// prefixo e só apaga os seus, para um não derrubar os arquivos do outro.
const ENV = /-beta\//.test(self.location.pathname) ? 'beta'
  : (['localhost', '127.0.0.1', '[::1]'].includes(self.location.hostname) ? 'local' : 'prod');
const CACHE_PREFIX = 'shithead-' + ENV + '-';
const CACHE_NAME = CACHE_PREFIX + 'b52';
// Caches de versões antigas (antes do prefixo por ambiente) pertencem ao jogo oficial
const LEGACY_PREFIX = 'shithead-mobile-v5';
// Os scripts clássicos do jogo vêm da lista única js/arquivos.js
importScripts('js/arquivos.js');
const ASSETS = [
  './js/arquivos.js',
  ...self.ARQUIVOS.JOGO.map(p => './' + p),
  './',
  './index.html',
  './css/base.css',
  './css/telas.css',
  './css/cartas.css',
  './css/ajustes.css',
  './css/mesa.css',
  './css/taverna.css',
  './vendor/fontes/big-shoulders-display-900.woff2',
  './vendor/fontes/barlow-600.woff2',
  './icons/verso-marca.svg',
  './icons/coringa.svg',
  './js/ponte.js',
  './js/ambiente.js',
  './js/config.js',
  './js/servicos/armazenamento.js',
  './js/servicos/avatar.js',
  './js/servicos/log.js',
  './js/servicos/netlog.js',
  './js/servicos/som.js',
  './js/servicos/vibracao.js',
  './js/nucleo/sorteio.js',
  './js/nucleo/regras.js',
  './js/nucleo/modificadores.js',
  './js/nucleo/escalada/catalogo.js',
  './js/nucleo/escalada/textos.js',
  './js/nucleo/escalada/textos-tela.js',
  './js/nucleo/escalada/jogador.js',
  './js/nucleo/escalada/estados.js',
  './js/nucleo/escalada/bosses.js',
  './js/nucleo/escalada/efeitos.js',
  './js/nucleo/escalada/ganchos.js',
  './js/nucleo/escalada/recolher.js',
  './js/nucleo/escalada/arvores.js',
  './js/nucleo/escalada/poderes/registro.js',
  './js/nucleo/escalada/poderes/index.js',
  './js/nucleo/escalada/poderes/espadas.js',
  './js/nucleo/escalada/poderes/copas.js',
  './js/nucleo/escalada/poderes/ouros.js',
  './js/nucleo/escalada/poderes/paus.js',
  './js/nucleo/escalada/poderes/duos.js',
  './js/nucleo/escalada/poderes/afinidade.js',
  './js/nucleo/escalada/poderes/elites.js',
  './js/nucleo/escalada/poderes/intencoes.js',
  './js/nucleo/escalada/poderes/truques.js',
  './js/nucleo/escalada/poderes/apostadores.js',
  './js/nucleo/escalada/poderes/regras-bosses.js',
  './js/nucleo/escalada/poderes/reliquias.js',
  './js/nucleo/escalada/run/modos.js',
  './js/nucleo/escalada/run/base.js',
  './js/nucleo/escalada/run/build.js',
  './js/nucleo/escalada/run/inimigos.js',
  './js/nucleo/escalada/run/ofertas.js',
  './js/nucleo/escalada/run/portas.js',
  './js/nucleo/escalada/run/truques.js',
  './js/nucleo/escalada/run/apostadores.js',
  './js/nucleo/escalada/run/pos-boss.js',
  './js/nucleo/escalada/run/recorde.js',
  './js/nucleo/escalada/run.js',
  './css/escalada.css',
  './js/nucleo/motor.js',
  './js/nucleo/historico.js',
  './js/mesa/componentes.js',
  './js/mesa/efeitos.js',
  './js/servicos/sensacoes.js',
  './js/servicos/aparencia.js',
  './vendor/preact-htm.module.js',
  './js/bots/ia.js',
  './js/rede/sanitizar.js',
  './js/rede/retransmissao.js',
  './manifest.json',
  './icons/icon.svg',
  './icons/home-fan.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  './vendor/peerjs.min.js',
  './vendor/qrcode.min.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => Promise.all(ASSETS.map((url) => cache.add(url).catch(() => {}))))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys
        .filter((key) => key !== CACHE_NAME &&
          (key.startsWith(CACHE_PREFIX) || (ENV === 'prod' && key.startsWith(LEGACY_PREFIX))))
        .map((key) => caches.delete(key)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Outros sites (servidor de salas etc.): não passa pelo cache
  if (url.origin !== self.location.origin) return;
  // Arquivos do jogo: rede primeiro, cache como reserva offline
  // cache: 'no-cache' = sempre confere no servidor se há versão nova (evita misturar
  // index.html novo com scripts antigos depois de uma atualização)
  event.respondWith(
    fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' })
      .then((resp) => {
        if (resp && resp.ok) {
          const copy = resp.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        }
        return resp;
      })
      .catch(() =>
        caches.open(CACHE_NAME).then((cache) =>
          cache.match(req, { ignoreSearch: true })
            .then((cached) => cached || (req.mode === 'navigate' ? cache.match('./index.html') : undefined)))
      )
  );
});
