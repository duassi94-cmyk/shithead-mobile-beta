// Módulo ES (sem etapa de build): importa só com caminho relativo, sem import map,
// para funcionar no Safari do iOS 15.4+. Veja js/ponte.js.

/* ==========================================================================
   MAPA DE SOM E VIBRAÇÃO POR EVENTO (redesenho da UI, fase 0)
   Uma tabela só diz, para cada momento do jogo, o som (função do SoundEngine),
   a vibração (padrão de navigator.vibrate, em ms) e o efeito visual esperado.
   - "hoje": o que o game.js já faz (nada muda na fase 0).
   - O resto entra na fase 2 (game feel), lendo desta tabela.
   Regras:
   - Vibração só no Android (o iOS não vibra pela web) e só depois do primeiro toque
     (o game.js já confere isso em safeVibrate).
   - Vibração curta: até 40 ms nos eventos comuns; padrões longos só para perder,
     tempo esgotado e DORMIU??.
   - "Reduzir movimento" desliga balanço, tremor e partículas; som e vibração continuam.
   - Som desligado (sh_muted) não desliga a vibração, como hoje.
   ========================================================================== */

const SENSACOES = Object.freeze({
  // Mão e toque
  tocar_carta:      { som: 'select',        vibra: 8,                       visual: 'carta sobe com --spring-snappy' },
  selecionar_iguais:{ som: 'select',        vibra: 30,                      visual: 'as iguais sobem juntas', hoje: true },
  carta_invalida:   { som: 'invalidError',  vibra: [30, 40, 30],            visual: 'carta treme (shake-error)', hoje: true },
  ordenar_mao:      { som: 'slide',         vibra: null,                    visual: 'cartas deslizam para o lugar' },
  trocar_mesa:      { som: 'slide',         vibra: 10,                      visual: 'troca na preparação', hoje: true },
  comprar:          { som: 'slide',         vibra: null,                    visual: 'carta voa do baralho', hoje: true },

  // Jogadas
  jogar:            { som: 'playCard',      vibra: 12,                      visual: 'voo com arco e batida no monte', hoje: true },
  jogar_varias:     { som: 'playCard',      vibra: [12, 30, 12],            visual: 'contador ×N salta' },
  poder_2:          { som: 'power2',        vibra: 20,                      visual: 'brilho e "de novo!"', hoje: true },
  poder_7:          { som: 'power7',        vibra: 20,                      visual: 'monte fica azul-frio ("7 ou menos")', hoje: true },
  queima_10:        { som: 'burn10',        vibra: [40, 30, 60],            visual: 'chama, monte some em brasa, tremor leve', hoje: true, tremor: true },
  coringa:          { som: 'jokerSwap',     vibra: [20, 40, 20, 40, 20],    visual: 'as mãos giram pela mesa', hoje: true, tremor: true },
  inverter:         { som: 'reverseOrder',  vibra: [30, 30, 30],            visual: 'seta do sentido gira com impacto', hoje: true, tremor: true },
  pegar_monte:      { som: 'pickupPile',    vibra: 30,                      visual: 'cascata de cartas para a mão', hoje: true },

  // Vez e tempo
  sua_vez:          { som: 'select',        vibra: 30,                      visual: 'painel de vez acende em latão' },
  monte_grande:     { som: 'heartbeat',     vibra: null,                    visual: 'monte pulsa, selo 🔥 Monte N', hoje: true },
  faltam_5s:        { som: null,            vibra: 40,                      visual: 'relógio fica vermelho', hoje: true },
  tempo_esgotado:   { som: 'alarm',         vibra: [80, 60, 80],            visual: 'faixa "Tempo esgotado"', hoje: true },

  // Reações e fim
  gombra:           { som: 'gombra',        vibra: [40, 40, 120],           visual: 'palavra estoura na tela', hoje: 'só som e visual' },
  dormiu:           { som: 'alarm',         vibra: [200, 100, 200, 100, 400], visual: 'sua área treme (wake-shake), só em quem demora', hoje: true, tremor: true },
  reacao:           { som: null,            vibra: null,                    visual: 'emoji sobe do assento' },
  saiu_da_mesa:     { som: 'select',        vibra: 20,                      visual: 'assento fica dourado (salvo)' },
  perdeu:           { som: 'gameOver',      vibra: [80, 60, 160],           visual: 'revelação do Shithead', hoje: true },
  fim_partida:      { som: 'gameOver',      vibra: null,                    visual: 'pódio' , hoje: true }
});

/* Toca o que a tabela manda para um evento.
   opts.sound: o SoundEngine (padrão: window.SoundEngine); opts.vibrate: função que vibra
   (padrão: navigator.vibrate, só depois de um toque na página). Devolve a linha usada. */
function sentir(evento, opts = {}) {
  const linha = SENSACOES[evento];
  if (!linha) return null;
  const sound = opts.sound || (typeof window !== 'undefined' ? window.SoundEngine : null);
  if (linha.som && sound) {
    if (typeof sound[linha.som] === 'function') sound[linha.som]();
    else if (typeof sound.playByTag === 'function') sound.playByTag(TAG[linha.som] || '');
  }
  if (linha.vibra != null) {
    const vib = opts.vibrate || ((p) => {
      if (!navigator.vibrate) return;
      if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
      try { navigator.vibrate(p); } catch (e) {}
    });
    vib(linha.vibra);
  }
  return linha;
}

// Sons que o SoundEngine só expõe pelo playByTag
const TAG = { playCard: 'PLAY', burn10: 'BURN10', jokerSwap: 'JOKER', reverseOrder: 'REVERSE', pickupPile: 'PICKUP', gameOver: 'GAMEOVER' };

export { SENSACOES, sentir };
