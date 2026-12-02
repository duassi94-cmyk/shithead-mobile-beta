// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

import { Store } from './armazenamento.js';
import { NetLog } from './netlog.js';

/* ==========================================================================
   4. MOTOR DE EFEITOS SONOROS WEB AUDIO (SoundEngine)
   Sons sintetizados na hora (Web Audio, sem arquivos), desbloqueados no 1º toque, com
   botão de silenciar (sh_sound). Onde mexer: o som de cada momento (select, power2...,
   playByTag) e o volume de cada um.
   ========================================================================== */
const SoundEngine = (() => {
  let ctx = null;
  let muted = Store.get('sh_muted') === 'true';

  /* iPhone (Safari 16.4+): a sessão de áudio fica fixa em "ambient", a dos efeitos de jogo.
     No padrão ("auto"), o iOS escolhe sozinho entre misturar com outros sons e tocar como
     mídia. Ao trocar de app (ex.: com música tocando) e voltar, ele podia mudar de modo, e o
     volume dos efeitos mudava junto (relato do iPhone, 2026-12-02). "ambient" mistura com a
     música da pessoa e respeita a chave de silencioso, como o Web Audio já fazia. */
  function fixarSessao() {
    try { if (navigator.audioSession && navigator.audioSession.type !== 'ambient') navigator.audioSession.type = 'ambient'; } catch (e) {}
  }

  function init() {
    fixarSessao();
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        ctx = new AudioCtx();
        // Diagnóstico: cada mudança do áudio vai para o log de conexão (o mesmo do botão
        // "Baixar log"), para um relato do iPhone já trazer o que aconteceu com o som
        anotar('audio_criado');
        if (ctx.addEventListener) ctx.addEventListener('statechange', () => anotar('audio_estado'));
      }
    }
    // 'suspended' (antes do 1º toque) ou 'interrupted' (iOS: ligação, outro app, tela apagada)
    if (ctx && ctx.state !== 'running' && ctx.state !== 'closed') {
      ctx.resume().catch(() => {});
    }
  }
  // Estado do áudio agora (também para o diagnóstico em Ajustes e para os testes)
  function estado() {
    return { estado: ctx ? ctx.state : 'sem áudio', sessao: navigator.audioSession ? navigator.audioSession.type : 'sem controle',
      taxa: ctx ? ctx.sampleRate : null, mudo: muted };
  }
  function anotar(ev) { try { NetLog.log(ev, estado()); } catch (e) {} }
  // Voltando para o navegador: refixa a sessão e retoma o áudio (o iOS pode ter interrompido)
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden || !ctx) return;
      anotar('audio_ao_voltar');
      fixarSessao();
      if (ctx.state !== 'running' && ctx.state !== 'closed') ctx.resume().catch(() => {});
    });
  }

  function toggleMute() {
    muted = !muted;
    Store.set('sh_muted', String(muted));
    updateMuteButtons();
    if (!muted) {
      init();
      select();
    }
  }

  function updateMuteButtons() {
    const lobbyBtn = document.getElementById('btn-mute-lobby');
    const gameBtn = document.getElementById('btn-mute-game');
    // Ícone do sprite do index.html (alto-falante ligado/desligado)
    const icon = `<svg class="ico"><use href="#i-${muted ? 'mute' : 'sound'}"/></svg>`;
    [lobbyBtn, gameBtn].forEach(btn => {
      if (!btn) return;
      // No menu ⋯ da mesa o item também diz o estado por escrito
      btn.innerHTML = icon + (btn.classList.contains('menu-item') ? `<span>${muted ? 'Som desligado' : 'Som ligado'}</span>` : '');
      btn.setAttribute('aria-label', muted ? 'Som desligado (toque para ligar)' : 'Som ligado (toque para desligar)');
      btn.setAttribute('aria-pressed', String(muted));
      btn.title = muted ? 'Som desligado' : 'Som ligado';
    });
  }

  /* Volume igual entre os efeitos: cada um é sintetizado com timbre e frequência próprios,
     então o mesmo ganho soa mais alto ou mais baixo. AJUSTE multiplica o ganho de cada um
     para todos chegarem ao mesmo volume percebido (RMS com ponderação K, a curva dos
     medidores de loudness, na janela de 50 ms mais alta), medido com SoundEngine.medir()
     no navegador. Para mudar um efeito, meça de novo e copie o "ajuste". */
  const ALVO_RMS = 0.06; // a mediana dos efeitos antes do ajuste: o volume geral fica o mesmo
  const AJUSTE = { // medido em 2026-12-01 (antes: de 0,013 no slide a 0,082 no gombra, 16 dB)
    select: 2.74,
    slide: 4.14,
    playCard: 0.78,
    power2: 0.97,
    power7: 1.41,
    burn10: 1.03,
    jokerSwap: 0.88,
    reverseOrder: 0.81,
    pickupPile: 1.08,
    invalidError: 1.92,
    gameOver: 0.9,
    gombra: 0.73,
    alarm: 1.64,
    heartbeat: 0.73
  };
  let destino = null; // só na medição: a curva K antes da saída
  function saida(nome) {
    const g = ctx.createGain();
    g.gain.value = AJUSTE[nome] != null ? AJUSTE[nome] : 1;
    g.connect(destino || ctx.destination);
    return g;
  }
  const EFEITOS = { select, slide, playCard, power2, power7, burn10, jokerSwap, reverseOrder, pickupPile, invalidError, gameOver, gombra, alarm, heartbeat };
  // Renderiza cada efeito fora de tempo real e devolve { nome: { rms, ajuste } } (ajuste = o que deixaria o efeito no ALVO_RMS)
  async function medir({ semAjuste = false } = {}) {
    const real = ctx, mudo = muted, salvo = { ...AJUSTE };
    if (semAjuste) Object.keys(AJUSTE).forEach(k => delete AJUSTE[k]);
    muted = false;
    const res = {};
    try {
      for (const [nome, fn] of Object.entries(EFEITOS)) {
        const sr = 44100;
        const off = new OfflineAudioContext(1, sr * 3, sr);
        ctx = off;
        // ponderação K (ITU-R BS.1770): corta os graves (passa-altas em 100 Hz) e realça os agudos (+4 dB acima de 1,5 kHz)
        const pa = off.createBiquadFilter(); pa.type = 'highpass'; pa.frequency.value = 100; pa.Q.value = 0.5;
        const pr = off.createBiquadFilter(); pr.type = 'highshelf'; pr.frequency.value = 1500; pr.gain.value = 4;
        pa.connect(pr); pr.connect(off.destination);
        destino = pa;
        fn();
        const d = (await off.startRendering()).getChannelData(0);
        const jan = Math.floor(sr * 0.05);
        let pico = 0;
        for (let i = 0; i + jan <= d.length; i += Math.floor(jan / 2)) {
          let soma = 0;
          for (let j = i; j < i + jan; j++) soma += d[j] * d[j];
          pico = Math.max(pico, Math.sqrt(soma / jan));
        }
        res[nome] = { rms: +pico.toFixed(4), ajuste: pico ? +((AJUSTE[nome] != null ? AJUSTE[nome] : 1) * ALVO_RMS / pico).toFixed(3) : null };
      }
    } finally {
      ctx = real; muted = mudo; destino = null;
      Object.assign(AJUSTE, salvo);
    }
    return res;
  }

  function createNoiseBuffer(durationSec) {
    if (!ctx) return null;
    const sampleRate = ctx.sampleRate;
    const frameCount = Math.floor(sampleRate * durationSec);
    const buffer = ctx.createBuffer(1, frameCount, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < frameCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  function select() {
    if (muted) return;
    init();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.045);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.connect(gain);
    gain.connect(saida('select'));
    osc.start(now);
    osc.stop(now + 0.05);
  }

  function slide() {
    if (muted) return;
    init();
    if (!ctx) return;
    somDeslizar('slide');
  }
  // O deslizar da carta, com o ajuste de quem chama (o slide sozinho ou a carta jogada)
  function somDeslizar(nome) {
    const now = ctx.currentTime;
    const noise = ctx.createBufferSource();
    noise.buffer = createNoiseBuffer(0.14);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(900, now);
    filter.frequency.exponentialRampToValueAtTime(2400, now + 0.13);
    filter.Q.value = 1.8;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(0.15, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(saida(nome));
    noise.start(now);
  }

  function playCard() {
    if (muted) return;
    init();
    if (!ctx) return;
    somDeslizar('playCard');
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(190, now + 0.04);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.13);
    gain.gain.setValueAtTime(0.22, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(saida('playCard'));
    osc.start(now + 0.04);
    osc.stop(now + 0.15);
  }

  function power2() {
    if (muted) return;
    init();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.055);
      gain.gain.setValueAtTime(0.15, now + idx * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.055 + 0.22);
      osc.connect(gain);
      gain.connect(saida('power2'));
      osc.start(now + idx * 0.055);
      osc.stop(now + idx * 0.055 + 0.23);
    });
  }

  function power7() {
    if (muted) return;
    init();
    if (!ctx) return;
    const now = ctx.currentTime;
    [330, 277.18].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 950;
      osc.frequency.setValueAtTime(freq, now + idx * 0.11);
      gain.gain.setValueAtTime(0.14, now + idx * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.11 + 0.18);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(saida('power7'));
      osc.start(now + idx * 0.11);
      osc.stop(now + idx * 0.11 + 0.19);
    });
  }

  function burn10() {
    if (muted) return;
    init();
    if (!ctx) return;
    const now = ctx.currentTime;
    const noise = ctx.createBufferSource();
    noise.buffer = createNoiseBuffer(0.45);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1800, now);
    filter.frequency.exponentialRampToValueAtTime(140, now + 0.44);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(saida('burn10'));
    noise.start(now);
  }

  function jokerSwap() {
    if (muted) return;
    init();
    if (!ctx) return;
    const now = ctx.currentTime;
    [392, 523.25, 440, 587.33, 493.88, 659.25, 783.99].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + i * 0.045);
      gain.gain.setValueAtTime(0.15, now + i * 0.045);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.045 + 0.14);
      osc.connect(gain);
      gain.connect(saida('jokerSwap'));
      osc.start(now + i * 0.045);
      osc.stop(now + i * 0.045 + 0.15);
    });
  }

  function reverseOrder() {
    if (muted) return;
    init();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(740, now);
    osc.frequency.exponentialRampToValueAtTime(260, now + 0.14);
    osc.frequency.exponentialRampToValueAtTime(660, now + 0.28);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(gain);
    gain.connect(saida('reverseOrder'));
    osc.start(now);
    osc.stop(now + 0.31);
  }

  function pickupPile() {
    if (muted) return;
    init();
    if (!ctx) return;
    const now = ctx.currentTime;
    [311.13, 277.18, 233.08].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + i * 0.08);
      gain.gain.setValueAtTime(0.16, now + i * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.16);
      osc.connect(gain);
      gain.connect(saida('pickupPile'));
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.17);
    });
  }

  function invalidError() {
    if (muted) return;
    init();
    if (!ctx) return;
    const now = ctx.currentTime;
    [155, 130].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now + i * 0.09);
      gain.gain.setValueAtTime(0.14, now + i * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.09 + 0.08);
      osc.connect(gain);
      gain.connect(saida('invalidError'));
      osc.start(now + i * 0.09);
      osc.stop(now + i * 0.09 + 0.09);
    });
  }

  function gameOver() {
    if (muted) return;
    init();
    if (!ctx) return;
    const now = ctx.currentTime;
    [
      { f: 392.0, t: 0.0, d: 0.22 },
      { f: 369.99, t: 0.24, d: 0.22 },
      { f: 349.23, t: 0.48, d: 0.22 },
      { f: 329.63, t: 0.72, d: 0.55 }
    ].forEach(n => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(n.f, now + n.t);
      gain.gain.setValueAtTime(0.16, now + n.t);
      gain.gain.exponentialRampToValueAtTime(0.001, now + n.t + n.d);
      osc.connect(gain);
      gain.connect(saida('gameOver'));
      osc.start(now + n.t);
      osc.stop(now + n.t + n.d + 0.02);
    });
  }

  // Fanfarra "trombone" exagerada para o botão GOMBRA!
  function gombra() {
    if (muted) return;
    init();
    if (!ctx) return;
    const now = ctx.currentTime;
    [
      { f: 196, t: 0.0, d: 0.16 },
      { f: 196, t: 0.18, d: 0.12 },
      { f: 261.63, t: 0.32, d: 0.16 },
      { f: 392, t: 0.5, d: 0.5 }
    ].forEach(n => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1400;
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(n.f, now + n.t);
      osc.frequency.linearRampToValueAtTime(n.f * 1.03, now + n.t + n.d);
      gain.gain.setValueAtTime(0.0001, now + n.t);
      gain.gain.exponentialRampToValueAtTime(0.2, now + n.t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + n.t + n.d);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(saida('gombra'));
      osc.start(now + n.t);
      osc.stop(now + n.t + n.d + 0.02);
    });
  }

  // Despertador "trrrim-trrrim" para o DORMIU?? (toca só no aparelho de quem demora)
  function alarm() {
    if (muted) return;
    init();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (let burst = 0; burst < 3; burst++) {
      const start = now + burst * 0.42;
      for (let k = 0; k < 10; k++) {
        const t = start + k * 0.03;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(k % 2 ? 1568 : 1318.5, t);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.12, t + 0.005);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.028);
        osc.connect(gain);
        gain.connect(saida('alarm'));
        osc.start(t);
        osc.stop(t + 0.03);
      }
    }
  }

  // "Tum-tum" grave de coração quando o monte fica grande
  function heartbeat() {
    if (muted) return;
    init();
    if (!ctx) return;
    const now = ctx.currentTime;
    [0, 0.22, 0.9, 1.12].forEach((t, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(i % 2 ? 50 : 62, now + t);
      osc.frequency.exponentialRampToValueAtTime(35, now + t + 0.18);
      gain.gain.setValueAtTime(0.0001, now + t);
      gain.gain.exponentialRampToValueAtTime(i % 2 ? 0.35 : 0.5, now + t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + t + 0.2);
      osc.connect(gain);
      gain.connect(saida('heartbeat'));
      osc.start(now + t);
      osc.stop(now + t + 0.22);
    });
  }

  function playByTag(tag) {
    switch (tag) {
      case 'BURN10': burn10(); break;
      case 'JOKER': jokerSwap(); break;
      case 'POWER2': power2(); break;
      case 'POWER7': power7(); break;
      case 'REVERSE': reverseOrder(); break;
      case 'PICKUP': pickupPile(); break;
      case 'GAMEOVER': gameOver(); break;
      case 'SLIDE': slide(); break;
      default: playCard(); break;
    }
  }

  // Sem som nesta página, sem mudar a preferência guardada (cenas de teste)
  const silenciar = () => { muted = true; };
  return { init, toggleMute, silenciar, estado, updateMuteButtons, select, slide, power2, power7, invalidError, gombra, alarm, heartbeat, playByTag, medir, isReady: () => !!ctx && ctx.state === 'running' };
})();

export { SoundEngine };
