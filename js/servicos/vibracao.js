// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

/* ==========================================================================
   VIBRAÇÃO: a única porta para o jogo vibrar (Vibracao.vibrar)
   - Respeita a escolha de Ajustes → Som e vibração (sh_vibrar; ligada por padrão).
   - Só depois do primeiro toque na página (antes disso o navegador bloqueia e reclama).
   - Quem vibra: o Chrome do Android (e outros com navigator.vibrate). O Safari não tem a
     vibração para sites, e o Firefox do Android a desligou (bugs 1653318 e 1900037 da
     Mozilla): nesses, a opção fica em Ajustes com um aviso, e vibrar não faz nada.
   Onde mexer: o padrão de cada momento fica no mapa de js/servicos/sensacoes.js.
   ========================================================================== */
import { Store } from './armazenamento.js';

const Vibracao = (() => {
  let ligada = Store.get('sh_vibrar') !== 'false';
  const suporta = () => typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
  const firefoxAndroid = () => typeof navigator !== 'undefined' && /Android/.test(navigator.userAgent) && /Firefox\//.test(navigator.userAgent);

  function vibrar(padrao) {
    if (!ligada || padrao == null || !suporta()) return;
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
    try { navigator.vibrate(padrao); } catch (e) {}
  }
  function definir(sim) {
    ligada = !!sim;
    Store.set('sh_vibrar', String(ligada));
    if (ligada) vibrar(30); // sente na hora que ligou
  }
  // Aviso para Ajustes quando o navegador não vibra (texto vazio: vibra)
  function aviso() {
    if (!suporta()) return 'Este navegador não deixa sites vibrarem (o Safari e o Firefox, por exemplo).';
    if (firefoxAndroid()) return 'O Firefox do Android não vibra para sites, mesmo com a vibração ligada. No Chrome, vibra.';
    return '';
  }
  return { vibrar, definir, aviso, suporta, ligada: () => ligada };
})();

export { Vibracao };
