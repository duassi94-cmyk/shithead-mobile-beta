// LISTA ÚNICA dos scripts clássicos do jogo, na ordem em que executam. Lida por:
//   - index.html (<script> no <head>): já pede o pré-carregamento de todos, cedo;
//   - js/ponte.js: põe cada um na página, nesta ordem, depois dos módulos ES;
//   - sw.js (importScripts): guarda todos no cache do modo offline.
// Arquivo novo em js/jogo/ ou js/escalada-ui/: só entra aqui, na posição certa (cada arquivo
// pode usar, ao carregar, o que os anteriores definiram). tests/node/carga.mjs confere a ordem.
// Sem import/export: funciona como script clássico e no Service Worker.
// Ao publicar uma mudança nesta lista, suba também o CACHE_NAME do sw.js: alguns navegadores
// (Safari) só reinstalam o Service Worker quando o próprio sw.js muda.
self.ARQUIVOS = self.ARQUIVOS || (() => {
  const JOGO = [
    'js/jogo/00-estado.js',
    'js/jogo/05-sessao.js',
    'js/jogo/08-foco.js',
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
    // Escalada (usa funções do jogo): ajudantes → poderes → peças da mesa → telas da run
    'js/escalada-ui/base.js',
    'js/escalada-ui/poderes.js',
    'js/escalada-ui/arvores.js',
    'js/escalada-ui/portas.js',
    'js/escalada-ui/mapa.js',
    'js/escalada-ui/mesa.js',
    'js/escalada-ui/telas.js'
  ];
  // Na página (não no Service Worker): baixa todos já, em paralelo com os módulos ES.
  // Dentro de um iframe de outro site o jogo não roda (js/ponte.js), então nem baixa.
  const emMoldura = (() => { try { return self.top !== self.self; } catch (e) { return true; } })();
  if (typeof document !== 'undefined' && document.head && !emMoldura) {
    for (const href of JOGO) {
      const l = document.createElement('link');
      l.rel = 'preload'; l.as = 'script'; l.href = href;
      document.head.appendChild(l);
    }
  }
  return Object.freeze({ JOGO: Object.freeze(JOGO) });
})();
