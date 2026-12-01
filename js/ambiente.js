// Script clássico e mínimo, carregado no <head> antes da primeira pintura: marca o ambiente
// em <html data-env="prod|beta|local">, para o CSS já mostrar o selo BETA/LOCAL e o botão do
// Escalada sem empurrar a tela depois (layout shift relatado no beta, 2026-12-01).
// A regra é a mesma de AppConfig.ENV (js/config.js): mantenha as duas iguais.
(function () {
  var h = location.hostname, env = 'prod';
  if (/-beta(\/|$)/.test(location.pathname)) env = 'beta';
  else if (h === 'localhost' || h === '127.0.0.1' || h === '[::1]' || /\.localhost$/.test(h)) env = 'local';
  document.documentElement.setAttribute('data-env', env);
})();
