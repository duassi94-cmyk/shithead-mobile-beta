// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

/* ==========================================================================
   SENSAÇÃO DE JOGO (fase 2 do redesenho, docs/redesenho-ui.md)
   Efeitos visuais e vibração de cada momento da partida, chamados pelo jogo (js/jogo/40-partida.js)
   no mesmo ponto em que ele já toca o som da jogada (triggerFlightVisual), então
   valem igual para o host e para os convidados.
   - Só mexe em transform e opacity (meta: 60 qps no Android de referência).
   - "Reduzir movimento": sem tremor, balanço nem giro; os avisos só aparecem e somem.
   - Vibração pelo mapa de js/servicos/sensacoes.js (o som continua no jogo).
   - Tudo o que é criado aqui some sozinho, mesmo com a aba em segundo plano.
   ========================================================================== */
import { SENSACOES } from '../servicos/sensacoes.js';
import { Vibracao } from '../servicos/vibracao.js';

const reduced = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
const $ = (id) => document.getElementById(id);

// Vibra pelo mapa (pela porta única: a opção de Ajustes e o primeiro toque)
function vibrar(evento) {
  const linha = SENSACOES[evento];
  if (linha) Vibracao.vibrar(linha.vibra);
}

// Reinicia uma classe de animação no elemento (remove, força o desenho, põe de novo)
function pulsar(el, cls, ms) {
  if (!el) return;
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
  clearTimeout(el['__fx_' + cls]);
  el['__fx_' + cls] = setTimeout(() => el.classList.remove(cls), ms);
}

// Aviso grande que salta no meio do feltro ("10!", "De novo!", "×3"...)
function aviso(texto, tipo, ms = 1300) {
  const felt = $('center-drop-zone');
  if (!felt) return;
  const el = document.createElement('div');
  el.className = 'fx-pop fx-pop-' + tipo;
  el.textContent = texto;
  el.setAttribute('aria-hidden', 'true');
  felt.appendChild(el);
  setTimeout(() => el.remove(), ms + 100);
}

// Chamas no meio do feltro (queima que não é de um 10: 9 do Nove Ardente, Trinca Fatal,
// 4 iguais que queimam, Escudo de Monte). Ícone do sprite (#i-fire), sem texto.
function chamas(ms = 1400) {
  const felt = $('center-drop-zone');
  if (!felt) return;
  const el = document.createElement('div');
  el.className = 'fx-pop fx-pop-fire fx-chamas';
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = [0, 1, 2].map(i => `<svg class="fx-chama fx-chama-${i}" viewBox="0 0 24 24"><use href="#i-fire"/></svg>`).join('');
  felt.appendChild(el);
  setTimeout(() => el.remove(), ms + 100);
}

// Cartas avulsas queimadas por um poder (Escudo, Herança, Xeque, Marcado, Pá do Coveiro):
// labareda pequena sobre a pilha "Fora", sem mexer no monte
function chamaNoFora(ms = 1100) {
  const fora = $('burned-pile-visual');
  if (!fora) return;
  const el = document.createElement('div');
  el.className = 'fx-pop fx-pop-fire fx-chamas fx-chamas-fora';
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = [0, 1, 2].map(i => `<svg class="fx-chama fx-chama-${i}" viewBox="0 0 24 24"><use href="#i-fire"/></svg>`).join('');
  fora.appendChild(el);
  pulsar(fora, 'burn-flash', 650);
  setTimeout(() => el.remove(), ms + 100);
}

// Tremor leve da mesa (nunca com "reduzir movimento")
function tremer(forte = false) {
  if (reduced()) return;
  pulsar($('table-area'), forte ? 'fx-shake-strong' : 'fx-shake', forte ? 520 : 420);
}

const Efeitos = {
  // Carta(s) pousando no monte: batida no monte e, com várias iguais, o contador "×N"
  pousar(n) {
    pulsar($('discard-pile-visual'), 'fx-thump', 360);
    if (n > 1) aviso('×' + n, 'mult', 900);
  },
  /* A vibração de uma jogada, no mesmo instante do som (o jogo chama ao tocar o som, antes do
     voo; na batida no monte, 0,3 s depois, ela chegava atrasada). A carta especial vibra para
     qualquer jogador; a jogada comum, só a sua. */
  vibrarJogada(tag, n, minha) {
    const especial = { BURN10: 'queima_10', POWER2: 'poder_2', POWER7: 'poder_7', JOKER: 'coringa', REVERSE: 'inverter' }[tag];
    if (especial) vibrar(especial);
    else if (minha) vibrar(n > 1 ? 'jogar_varias' : 'jogar');
  },
  // Queima: o monte some em brasa e a mesa treme de leve. Com um 10, salta "10!";
  // nas outras queimas (9, Trinca, iguais, Escudo), chamas no lugar do texto
  queimar(dez = true) {
    pulsar($('center-drop-zone'), 'fx-burn', 1500);
    if (dez) aviso('10!', 'fire', 1400); else chamas(1400);
    tremer();
  },
  // Cartas avulsas queimadas por um poder (o voo até o "Fora" é do jogo (js/jogo/00-estado.js))
  queimarCartas(minha) {
    chamaNoFora();
    if (minha) vibrar('queima_10');
  },
  // 2: brilho e "de novo!"
  dois() {
    pulsar($('discard-pile-visual'), 'fx-glow', 900);
    aviso('De novo!', 'again', 1100);
  },
  // 7: o monte fica azul-frio por um instante (a faixa "Só 7 ou menos" já fica na mesa).
  // lim: o limite de verdade (Sete Afiado e Rainha do Gelo baixam para 6, 5, 4 ou 3)
  sete(lim = 7) {
    pulsar($('center-drop-zone'), 'fx-cold', 1400);
    pulsar($('lbl-rule-flag'), 'fx-flag', 700);
    aviso(`${lim} ou menos`, 'cold', 1100);
  },
  // Coringa: as mãos giram pela mesa (os adversários deslizam em roda)
  coringa(sentido = 1) {
    const row = $('opponents-area');
    if (row && !reduced()) pulsar(row, sentido === 1 ? 'fx-rotate' : 'fx-rotate-back', 900);
    pulsar($('player-zone'), 'fx-swap', 900);
    aviso('Coringa!', 'joker', 1300);
    tremer();
  },
  // 4 iguais: a seta do sentido gira com impacto
  inverter() {
    pulsar($('lbl-direction'), reduced() ? 'fx-flag' : 'fx-spin', 800);
    aviso('Inverteu!', 'reverse', 1100);
    tremer(true);
  },
  // Recolher o monte: as cartas descem em cascata (o voo é do jogo (js/jogo/00-estado.js)) e "+N" salta
  recolher(n, minha) {
    pulsar($('discard-pile-visual'), 'fx-thump', 360);
    if (n > 0) aviso('+' + n, 'pick', 1000);
    if (minha) { pulsar($('player-zone'), 'fx-catch', 700); vibrar('pegar_monte'); }
  },
  // Começo da sua vez: o painel acende e a mão dá uma leve sacudida
  suaVez() {
    pulsar(document.querySelector('#screen-game .hud'), 'fx-turn', 900);
    vibrar('sua_vez');
  },
  // Inclinação da carta arrastada seguindo o dedo (graus, já suavizados pelo jogo (js/jogo/50-toque.js))
  inclinar(el, graus) {
    if (!el || reduced()) return;
    el.style.setProperty('--tilt', Math.max(-18, Math.min(18, graus)).toFixed(1) + 'deg');
  },
  vibrar
};

export { Efeitos };
