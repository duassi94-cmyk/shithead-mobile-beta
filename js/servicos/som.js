// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

import { Store } from './armazenamento.js';
import { NetLog } from './netlog.js';

/* ==========================================================================
   4. MOTOR DE EFEITOS SONOROS WEB AUDIO (SoundEngine): O ÚNICO DONO DO ÁUDIO
   Sons sintetizados na hora (Web Audio, sem arquivos), desbloqueados no 1º toque, com
   botão de silenciar (sh_muted). Só este arquivo cria o áudio, liga os sons ao alto-falante
   e mexe no volume (tests/node/audio.mjs falha se outro arquivo tocar no áudio).
   Caminho de todo som:  efeito → saida(nome) [ajuste do efeito] → mestre [VOLUME] →
                          limitador → alto-falante
   - o mestre é o único volume geral e é conferido a cada som (garantir);
   - o limitador segura os picos quando vários sons tocam juntos (sem passar do máximo, o
     celular não abaixa o som sozinho);
   - cada som se desliga do mestre quando acaba (vozes): numa partida longa o áudio não
     acumula milhares de ligações (o volume abaixava durante a partida no Android, 2026-12-02);
   - o áudio interrompido (outro app, ligação, tela apagada) volta no próximo som ou toque;
   - a saída fica acordada (manterAcordado): o Chrome do Android desliga a saída de áudio
     quando ela só toca silêncio e, ao religar, o começo do som sai mais baixo. Um sinal
     inaudível (−100 dB) enquanto a página está à vista e o som ligado evita isso; com a
     página escondida ou o som desligado, ele para (bateria). Medição no Android, 2026-12-02:
     o 1º som depois do silêncio saiu 14 dB mais baixo.
   - cada efeito é gravado uma vez (sons prontos, gravarSons) e tocado como gravação: um som
     que chega atrasado ao áudio ainda sai inteiro, do começo (o mais alto). Sintetizado na
     hora, o atraso cortava o começo do envelope, e no Android (Chrome e Firefox) os efeitos
     soavam cada vez mais baixos numa partida longa (relatos de 2026-12-09).
   - modo alternativo (Ajustes → Som e vibração, sh_som_modo = 'elemento'): as mesmas gravações
     tocadas como arquivos de áudio comuns (<audio>, WAV feito aqui), pelo caminho de música e
     vídeo do aparelho, sem o Web Audio. Para aparelhos em que o volume dos efeitos cai na
     partida mesmo com a medição estável (Galaxy S23 no Firefox, 2026-12-09). Nele, o áudio do
     Web Audio fica parado, sem a saída acordada.
   Onde mexer: o som de cada momento (EFEITOS), o ajuste de cada um (AJUSTE), o VOLUME geral.
   Medir: SoundEngine.medir() (cada efeito, fora de tempo real) e SoundEngine.medirSessao()
   (volume ao longo de uma sessão, em tempo real; cena som-volume).
   ========================================================================== */
const SoundEngine = (() => {
  let ctx = null;        // o AudioContext do jogo (um só)
  let mestre = null;     // volume geral
  let limitador = null;  // segura os picos antes do alto-falante
  let vozes = 0;         // sons ligados ao mestre agora (diagnóstico)
  let correcoes = 0;     // vezes que o volume geral precisou ser reposto (diagnóstico)
  // Sons perdidos (diagnóstico): pedidos com o áudio parado e arquivos que não tocaram. Uma
  // gravação de tela no S23 (2026-12-09) mostrou jogadas sem som nenhum; o log diz por quê.
  const perdas = { pedidos: 0, audioParado: 0, arquivoFalhou: 0, ultimoErro: '' };
  let anotouPerdaEm = 0;
  function perdeu(tipo, erro) {
    perdas[tipo]++;
    if (erro) perdas.ultimoErro = String(erro).slice(0, 80);
    const t = Date.now();
    if (t - anotouPerdaEm > 5000) { anotouPerdaEm = t; anotar('audio_som_perdido'); } // no máximo 1 a cada 5 s
  }
  let acordado = null;   // o sinal inaudível que mantém a saída de áudio ligada
  const NIVEL_ACORDADO = 1e-5; // −100 dB: inaudível, mas não é silêncio absoluto para o aparelho
  let muted = Store.get('sh_muted') === 'true';
  let modo = Store.get('sh_som_modo') === 'elemento' ? 'elemento' : 'webaudio';
  const VOLUME = 1;      // volume geral (os efeitos já vêm equalizados pelo AJUSTE)
  const VIDA_DA_VOZ_MS = 4000; // o som mais longo (alarme) dura ~1,3 s; depois disso, desliga

  // Cria o áudio e o caminho fixo até o alto-falante (mestre → limitador → saída)
  function criarAudio() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    ctx = new AudioCtx();
    mestre = ctx.createGain();
    mestre.gain.value = VOLUME;
    limitador = ctx.createDynamicsCompressor();
    // limitador: só age acima de −3 dB (os efeitos ficam por volta de −25 dB)
    limitador.threshold.value = -3;
    limitador.knee.value = 0;
    limitador.ratio.value = 20;
    limitador.attack.value = 0.002;
    limitador.release.value = 0.12;
    mestre.connect(limitador);
    limitador.connect(ctx.destination);
    // Diagnóstico: cada mudança do áudio vai para o log de conexão (o mesmo do botão
    // "Baixar log"), para um relato do celular já trazer o que aconteceu com o som
    anotar('audio_criado');
    gravarSons();
    if (ctx.addEventListener) ctx.addEventListener('statechange', () => anotar('audio_estado'));
  }
  /* Saída acordada: liga o sinal inaudível (entra depois do volume geral, no limitador) com a
     página à vista e o som ligado; senão desliga. ConstantSource (iOS 14.1+); sem ele, um trecho
     constante em laço. */
  function manterAcordado() {
    const querer = !!ctx && !muted && modo !== 'elemento' && !(typeof document !== 'undefined' && document.hidden);
    if (querer && !acordado) {
      if (ctx.createConstantSource) { acordado = ctx.createConstantSource(); acordado.offset.value = NIVEL_ACORDADO; }
      else {
        const b = ctx.createBuffer(1, 128, ctx.sampleRate);
        b.getChannelData(0).fill(NIVEL_ACORDADO);
        acordado = ctx.createBufferSource(); acordado.buffer = b; acordado.loop = true;
      }
      acordado.connect(limitador);
      acordado.start();
    } else if (!querer && acordado) {
      try { acordado.stop(); acordado.disconnect(); } catch (e) {}
      acordado = null;
    }
  }
  /* Antes de cada som: o áudio existe, está rodando e o volume geral é o de sempre. Se algo
     mexeu no volume geral (não deveria: só este arquivo mexe), ele é reposto e anotado. */
  function garantir() {
    if (!ctx || ctx.state === 'closed') criarAudio();
    if (!ctx) return false;
    // no modo alternativo o Web Audio só toca enquanto os arquivos não ficaram prontos
    if (ctx.state !== 'running' && (modo !== 'elemento' || !arquivosProntos())) ctx.resume().catch(() => {});
    manterAcordado();
    if (Math.abs(mestre.gain.value - VOLUME) > 0.001) {
      mestre.gain.cancelScheduledValues(ctx.currentTime);
      mestre.gain.setValueAtTime(VOLUME, ctx.currentTime);
      correcoes++;
      anotar('audio_volume_reposto');
    }
    return true;
  }

  /* O momento de começar um som: um pouco à frente do relógio do áudio. O relógio que a página
     lê (currentTime) anda em saltos e fica atrás do que o aparelho já está tocando; no Chrome do
     Android a folga cresce quando a página pesa (ele aumenta o buffer de áudio depois de cada
     engasgo). Um som marcado para "agora" chegava atrasado e perdia o começo do envelope, que é
     a parte mais alta: numa partida longa, os efeitos soavam cada vez mais baixos (relato de
     2026-12-09, beta 2026-12-09.1). Com a folga, o som sai inteiro; 50 ms não se percebem
     (o voo da carta leva 330 ms). Fora de tempo real (medir), não precisa. */
  const FOLGA_S = 0.05;
  const agora = () => ctx.currentTime + (destino ? 0 : FOLGA_S);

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
    garantir();
  }
  // Estado do áudio agora (também para o diagnóstico em Ajustes e para os testes)
  function estado() {
    return { modo, perdas: { ...perdas }, estado: ctx ? ctx.state : 'sem áudio', sessao: navigator.audioSession ? navigator.audioSession.type : 'sem controle',
      taxa: ctx ? ctx.sampleRate : null, prontos: Object.keys(prontos).length, latencia: ctx && ctx.baseLatency != null ? +(ctx.baseLatency * 1000).toFixed(1) : null, saidaMs: ctx && ctx.outputLatency != null ? +(ctx.outputLatency * 1000).toFixed(1) : null, mudo: muted, volume: mestre ? +mestre.gain.value.toFixed(3) : null, vozes, correcoes, acordado: !!acordado };
  }
  function anotar(ev) { try { NetLog.log(ev, estado()); } catch (e) {} }
  // Voltando para o navegador: refixa a sessão e retoma o áudio (o iOS pode ter interrompido)
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (!ctx) return;
      if (document.hidden) { manterAcordado(); return; } // página escondida: a saída pode dormir
      anotar('audio_ao_voltar');
      fixarSessao();
      garantir();
    });
  }

  function toggleMute() {
    muted = !muted;
    Store.set('sh_muted', String(muted));
    updateMuteButtons();
    if (!muted) tocar('select');
    else if (ctx) manterAcordado();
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
  const AJUSTE = { // medido em 2026-12-09, com o corte de graves (antes: de 0,013 no slide a 0,082 no gombra, 16 dB)
    select: 2.58,
    slide: 4.2,
    playCard: 0.75,
    power2: 0.95,
    power7: 1.25,
    burn10: 1.02,
    jokerSwap: 0.85,
    reverseOrder: 0.77,
    pickupPile: 0.91,
    invalidError: 1.98,
    gameOver: 0.81,
    gombra: 0.68,
    alarm: 1.63,
    heartbeat: 0.74
  };
  let destino = null; // só na medição: a curva K antes da saída
  /* Corte de graves: o alto-falante de celular quase não reproduz abaixo de ~300 Hz, e grave
     forte faz a proteção do amplificador baixar o ganho por alguns instantes (o "volume caindo"
     no Galaxy S23, 2026-12-09: a batida da carta era 96% abaixo de 300 Hz e o coração, 100%
     abaixo de 150 Hz). Tudo passa por este filtro, inclusive as gravações do modo alternativo. */
  const CORTE_GRAVES_HZ = 180;
  // A saída de um som: o ajuste do efeito e o corte de graves, ligada ao mestre; desliga sozinha
  // depois que o som acaba
  function saida(nome) {
    const g = ctx.createGain();
    g.gain.value = AJUSTE[nome] != null ? AJUSTE[nome] : 1;
    const corte = ctx.createBiquadFilter();
    corte.type = 'highpass';
    corte.frequency.value = CORTE_GRAVES_HZ;
    corte.Q.value = 0.707;
    g.connect(corte);
    corte.connect(destino || mestre);
    if (!destino) {
      vozes++;
      setTimeout(() => { try { g.disconnect(); corte.disconnect(); } catch (e) {} vozes--; }, VIDA_DA_VOZ_MS);
    }
    return g;
  }
  // Toca um efeito pelo nome: a única porta para um som sair (mudo, áudio pronto, volume geral).
  // Com a gravação pronta, toca a gravação; antes dela (os primeiros instantes), sintetiza.
  function tocar(nome, agendado = false) {
    if (muted) return;
    const m = mixar ? mixagem(nome, agendado) : { ganho: 1, taxa: 1 };
    if (m.adiarMs > 0) { setTimeout(() => tocar(nome, true), m.adiarMs); return; }
    if (m.cortar) return;
    perdas.pedidos++;
    if (modo === 'elemento' && tocarArquivo(nome, m)) return;
    fixarSessao();
    if (!garantir()) return;
    if (ctx.state !== 'running') perdeu('audioParado', ctx.state);
    if (!tocarPronto(nome, m)) EFEITOS[nome]();
  }

  /* Mixagem: o que fazer quando vários sons chegam juntos (referências: limite de vozes,
     prioridade e variação, como nos motores de áudio de jogo; 2026-12-09). Vale nos dois modos.
     1. Espaçar: o deslizar (a compra) que chega junto com a batida da carta espera ela acabar,
        e os deslizares seguintes mantêm o intervalo entre si.
     2. Limitar: no máximo MAX_DESLIZARES deslizares soando ao mesmo tempo; o excesso não toca.
     3. Prioridade: deslizar e seleção que caem durante um som principal (jogada, queima,
        poder, recolher...) saem ABAIXO_SECUNDARIO mais baixos, para o principal ficar claro.
     4. Variação: batida, deslizar e seleção saem com um tom e um volume um pouco diferentes a
        cada vez (o mesmo som idêntico repetido cansa o ouvido e parece perder força). */
  const MIX = {
    ESPERA_BATIDA_MS: 150,   // a batida da carta dura ~0,16 s
    INTERVALO_DESLIZAR_MS: 70,
    MAX_DESLIZARES: 2,
    DURACAO_DESLIZAR_MS: 140,
    ABAIXO_SECUNDARIO: 0.5,  // −6 dB
    VARIA_TOM: 0.04,         // até ±4% (menos de um semitom)
    VARIA_VOLUME_DB: 1.5,    // até 1,5 dB mais baixo
  };
  const SECUNDARIOS = { slide: true, select: true };
  const VARIAM = { playCard: true, slide: true, select: true };
  let mixar = true;          // a medição da sessão desliga, para medir o som puro
  let batidaEm = -1e9, proximoDeslizar = -1e9, principalAte = -1e9;
  const deslizando = [];     // quando começou cada deslizar que ainda soa
  function mixagem(nome, agendado) { // agendado: já esperou a vez (não espera de novo)
    const t = performance.now();
    if (nome === 'slide') {
      const quando = agendado ? t : Math.max(t, batidaEm + MIX.ESPERA_BATIDA_MS, proximoDeslizar);
      if (quando - t > 1) { proximoDeslizar = quando + MIX.INTERVALO_DESLIZAR_MS; return { adiarMs: quando - t }; }
      proximoDeslizar = Math.max(proximoDeslizar, t + MIX.INTERVALO_DESLIZAR_MS);
      while (deslizando.length && t - deslizando[0] >= MIX.DURACAO_DESLIZAR_MS) deslizando.shift();
      if (deslizando.length >= MIX.MAX_DESLIZARES) return { cortar: true };
      deslizando.push(t);
    }
    let ganho = 1, taxa = 1;
    if (SECUNDARIOS[nome]) { if (t < principalAte) ganho = MIX.ABAIXO_SECUNDARIO; }
    else {
      const b = prontos[nome];
      principalAte = Math.max(principalAte, t + (b ? b.duration * 1000 : 200));
      if (nome === 'playCard') batidaEm = t;
    }
    if (VARIAM[nome]) {
      taxa = 1 + (Math.random() * 2 - 1) * MIX.VARIA_TOM;
      ganho *= Math.pow(10, -Math.random() * MIX.VARIA_VOLUME_DB / 20);
    }
    return { ganho, taxa };
  }
  const EFEITOS = { select, slide, playCard, power2, power7, burn10, jokerSwap, reverseOrder, pickupPile, invalidError, gameOver, gombra, alarm, heartbeat };

  /* Sons prontos: cada efeito é sintetizado uma vez fora de tempo real (com o ajuste dele) e
     guardado como gravação. Tocar a gravação não depende do relógio: começa quando o áudio
     a recebe e sai inteira, do começo. A síntese troca ctx e destino só enquanto agenda (sem
     espera no meio), então um som do jogo nunca cai no áudio de gravação. */
  const prontos = {}; // nome → AudioBuffer
  let gravou = false;
  function gravarSons() {
    const Off = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (gravou || !Off) return;
    gravou = true;
    const real = ctx, taxa = ctx.sampleRate, fila = [];
    try {
      for (const [nome, fn] of Object.entries(EFEITOS)) {
        const off = new Off(1, Math.ceil(taxa * 1.5), taxa); // o efeito mais longo tem ~1,3 s
        ctx = off; destino = off.destination;
        fn();
        fila.push([nome, off]);
      }
    } catch (e) { anotar('audio_gravar_erro'); }
    finally { ctx = real; destino = null; }
    fila.forEach(([nome, off]) => {
      new Promise((ok) => { off.oncomplete = (e) => ok(e.renderedBuffer); const p = off.startRendering(); if (p && p.then) p.then(ok); })
        .then((b) => { prontos[nome] = aparar(b); if (modo === 'elemento') prepararArquivo(nome); }).catch(() => {});
    });
  }
  // Corta o silêncio do fim da gravação (a voz se desliga assim que o som acaba)
  function aparar(b) {
    const d = b.getChannelData(0);
    let fim = d.length;
    while (fim > 0 && Math.abs(d[fim - 1]) < 1e-4) fim--;
    const n = Math.max(1, fim + 64);
    if (n >= d.length) return b;
    const c = ctx.createBuffer(1, n, b.sampleRate);
    c.getChannelData(0).set(d.subarray(0, n));
    return c;
  }
  /* Modo alternativo: cada gravação vira um arquivo WAV (16 bits, mono) num endereço blob:, com
     3 elementos <audio> por efeito (o mesmo efeito pode tocar de novo antes de acabar). */
  const arquivos = {}; // nome → [Audio, Audio, Audio]
  const arquivosProntos = () => Object.keys(arquivos).length >= Object.keys(EFEITOS).length;
  function wav(b) {
    const d = b.getChannelData(0), n = d.length, v = new DataView(new ArrayBuffer(44 + n * 2));
    const txt = (o, t) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
    txt(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); txt(8, 'WAVE'); txt(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, b.sampleRate, true); v.setUint32(28, b.sampleRate * 2, true);
    v.setUint16(32, 2, true); v.setUint16(34, 16, true); txt(36, 'data'); v.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) { const x = Math.max(-1, Math.min(1, d[i])); v.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true); }
    return URL.createObjectURL(new Blob([v.buffer], { type: 'audio/wav' }));
  }
  function prepararArquivo(nome) {
    if (arquivos[nome] || !prontos[nome]) return;
    const url = wav(prontos[nome]);
    arquivos[nome] = [0, 1, 2].map(() => { const a = new Audio(url); a.preload = 'auto'; return a; });
    // tudo pronto: o Web Audio para (a saída dele não fica aberta à toa)
    if (modo === 'elemento' && arquivosProntos() && ctx && ctx.state === 'running') ctx.suspend().catch(() => {});
  }
  // Toca o arquivo de um efeito; false se ainda não há (aí toca pelo Web Audio)
  function tocarArquivo(nome, m = { ganho: 1, taxa: 1 }) {
    prepararArquivo(nome);
    const pool = arquivos[nome];
    if (!pool) return false;
    const a = pool.find(x => x.paused || x.ended) || pool[0];
    try {
      a.currentTime = 0;
      a.volume = Math.min(1, m.ganho);
      a.preservesPitch = a.mozPreservesPitch = a.webkitPreservesPitch = false; // a taxa muda o tom
      a.playbackRate = m.taxa;
      const p = a.play();
      if (p && p.catch) p.catch((e) => perdeu('arquivoFalhou', e && e.name));
    } catch (e) { perdeu('arquivoFalhou', e && e.name); return false; }
    return true;
  }
  // Troca o modo do som (Ajustes): 'webaudio' ou 'elemento'
  function definirModo(m) {
    modo = m === 'elemento' ? 'elemento' : 'webaudio';
    Store.set('sh_som_modo', modo);
    if (modo === 'elemento') Object.keys(prontos).forEach(prepararArquivo);
    if (ctx) { if (modo === 'webaudio') garantir(); else manterAcordado(); }
    anotar('audio_modo');
  }

  // Toca a gravação de um efeito direto no mestre (o ajuste já está nela); false se não há
  function tocarPronto(nome, m = { ganho: 1, taxa: 1 }) {
    const b = prontos[nome];
    if (!b || destino) return false;
    const src = ctx.createBufferSource();
    src.buffer = b;
    src.playbackRate.value = m.taxa;
    let g = null;
    if (m.ganho !== 1) { g = ctx.createGain(); g.gain.value = m.ganho; src.connect(g); g.connect(mestre); }
    else src.connect(mestre);
    vozes++;
    src.onended = () => { try { src.disconnect(); if (g) g.disconnect(); } catch (e) {} vozes--; };
    src.start();
    return true;
  }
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
    const now = agora();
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
    somDeslizar('slide');
  }
  // O deslizar da carta, com o ajuste de quem chama (o slide sozinho ou a carta jogada)
  function somDeslizar(nome) {
    const now = agora();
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
    somDeslizar('playCard');
    const now = agora();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(380, now + 0.04); // acima do corte de graves (era 190 → 75 Hz)
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.13);
    gain.gain.setValueAtTime(0.22, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(saida('playCard'));
    osc.start(now + 0.04);
    osc.stop(now + 0.15);
  }

  function power2() {
    const now = agora();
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
    const now = agora();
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
    const now = agora();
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
    const now = agora();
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
    const now = agora();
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
    const now = agora();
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
    const now = agora();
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
    const now = agora();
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
    const now = agora();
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
    const now = agora();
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
    const now = agora();
    [0, 0.22, 0.9, 1.12].forEach((t, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle'; // os harmônicos (3×, 5×) é que soam no celular (era seno de 62 → 35 Hz)
      osc.frequency.setValueAtTime(i % 2 ? 100 : 124, now + t);
      osc.frequency.exponentialRampToValueAtTime(70, now + t + 0.18);
      gain.gain.setValueAtTime(0.0001, now + t);
      gain.gain.exponentialRampToValueAtTime(i % 2 ? 0.35 : 0.5, now + t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + t + 0.2);
      osc.connect(gain);
      gain.connect(saida('heartbeat'));
      osc.start(now + t);
      osc.stop(now + t + 0.22);
    });
  }

  // O efeito de cada marca do jogo (sem marca conhecida: a carta jogada)
  const POR_TAG = { BURN10: 'burn10', JOKER: 'jokerSwap', POWER2: 'power2', POWER7: 'power7', REVERSE: 'reverseOrder', PICKUP: 'pickupPile', GAMEOVER: 'gameOver', SLIDE: 'slide' };

  /* Volume ao longo de uma sessão, em tempo real e pelo caminho de sempre (mestre e
     limitador): mede cada efeito, toca uma "partida" de muitos efeitos seguidos e mede de
     novo. Nada sai no alto-falante: durante a medição, o limitador vai para um medidor (e um
     ganho 0). Devolve, por efeito, o pico de volume (RMS, dB) no começo e no fim, a variação
     e o espalhamento entre os efeitos. aoAndar(texto): o progresso, para quem mostra. */
  async function medirSessao({ rodadas = 2, rajada = 400, aoAndar = () => {} } = {}) {
    fixarSessao();
    if (!garantir()) return { erro: 'sem áudio neste navegador' };
    const mudoAntes = muted, modoAntes = modo;
    muted = false;
    modo = 'webaudio';
    mixar = false;
    const medidor = ctx.createAnalyser();
    medidor.fftSize = 2048;
    const zero = ctx.createGain();
    zero.gain.value = 0;
    limitador.disconnect();
    limitador.connect(medidor);
    medidor.connect(zero);
    zero.connect(ctx.destination);
    const esperar = (ms) => new Promise(r => setTimeout(r, ms));
    const dB = (x) => (x > 0 ? 20 * Math.log10(x) : -120);
    const buf = new Float32Array(2048);
    const nomes = Object.keys(EFEITOS);
    async function nivel(nome) {
      tocar(nome);
      let pico = 0;
      const fim = performance.now() + 1500; // o efeito mais longo (alarme) tem ~1,3 s
      while (performance.now() < fim) {
        medidor.getFloatTimeDomainData(buf);
        let soma = 0; for (let i = 0; i < buf.length; i++) soma += buf[i] * buf[i];
        pico = Math.max(pico, Math.sqrt(soma / buf.length));
        await esperar(20);
      }
      return pico;
    }
    try {
      // Espera o áudio rodar de verdade (no Android, ligar a saída leva um tempo) e mais 0,5 s
      const t0 = performance.now();
      manterAcordado();
      while (ctx.state !== 'running' && performance.now() - t0 < 5000) await esperar(50);
      const inicioAudio_ms = Math.round(performance.now() - t0);
      await esperar(500);
      const voltas = [];
      for (let k = 0; k < rodadas; k++) {
        const v = {};
        for (const nome of nomes) { aoAndar(`rodada ${k + 1} de ${rodadas}: ${nome}`); v[nome] = await nivel(nome); }
        voltas.push(v);
        if (k < rodadas - 1) {
          for (let i = 0; i < rajada; i++) {
            if (i % 50 === 0) aoAndar(`partida simulada: ${i} de ${rajada} sons`);
            tocar(nomes[i % 11]);
            await esperar(25);
          }
          await esperar(2000);
        }
      }
      const primeira = voltas[0], ultima = voltas[voltas.length - 1];
      const porEfeito = nomes.map(nome => ({ efeito: nome, inicio_dB: +dB(primeira[nome]).toFixed(1), fim_dB: +dB(ultima[nome]).toFixed(1),
        variacao_dB: +(dB(ultima[nome]) - dB(primeira[nome])).toFixed(1) }));
      const media = porEfeito.reduce((t, x) => t + x.variacao_dB, 0) / porEfeito.length;
      const inicio = porEfeito.map(x => x.inicio_dB);
      const res = { rodadas, rajada, inicioAudio_ms, porEfeito, variacaoMedia_dB: +media.toFixed(1), queda: media < -1,
        espalhamento_dB: +(Math.max(...inicio) - Math.min(...inicio)).toFixed(1), estado: estado(), aparelho: navigator.userAgent };
      try { NetLog.log('audio_medicao', { variacaoMedia_dB: res.variacaoMedia_dB, queda: res.queda, espalhamento_dB: res.espalhamento_dB, vozes, correcoes }); } catch (e) {}
      return res;
    } finally {
      try { limitador.disconnect(); medidor.disconnect(); zero.disconnect(); } catch (e) {}
      limitador.connect(ctx.destination);
      muted = mudoAntes;
      modo = modoAntes;
      mixar = true;
      manterAcordado();
    }
  }

  // Sem som nesta página, sem mudar a preferência guardada (cenas de teste)
  const silenciar = () => { muted = true; if (ctx) manterAcordado(); };
  // A API pública: cada som passa por tocar() (o efeito em si não confere mudo nem áudio)
  const publico = (fn) => () => tocar(fn.name);
  return {
    init, toggleMute, silenciar, estado, updateMuteButtons, medir, medirSessao,
    select: publico(select), slide: publico(slide), power2: publico(power2), power7: publico(power7),
    invalidError: publico(invalidError), gombra: publico(gombra), alarm: publico(alarm), heartbeat: publico(heartbeat),
    playByTag: (tag) => tocar(POR_TAG[tag] || 'playCard'),
    prontos: () => Object.keys(prontos).length,
    // Diagnóstico: as amostras da gravação de um efeito (para comparar com uma gravação de tela)
    // Diagnóstico: o que a mixagem decidiria para um som agora (adiar, cortar, ganho, tom); mexe no estado dela
    planoDoSom: (nome) => mixagem(nome, false),
    amostras: (nome) => (prontos[nome] ? Array.from(prontos[nome].getChannelData(0)) : null),
    modo: () => modo, definirModo,
    isReady: () => !!ctx && ctx.state === 'running'
  };
})();

export { SoundEngine };
