# Mapa do estado compartilhado

<!-- Gerado por: node tests/node/estado.mjs --gerar (não edite à mão) -->

As variáveis do nível de cima de `js/jogo/` são compartilhadas por todos os scripts clássicos
(veja `js/arquivos.js`). Aqui está, para cada uma, o arquivo que a declara (dono), quem mais
a escreve e quem só a lê. Para mexer numa variável, comece pelo dono; quem escreve é onde o
valor pode mudar. **Sessão** (papel do aparelho): só as transições de `Sessao`
(`js/jogo/05-sessao.js`) escrevem, e o teste `tests/node/estado.mjs` garante isso.

| Variável | Dono | Também escrevem | Só leem |
|---|---|---|---|
| `clientConns` | jogo/00-estado | jogo/80-telas | jogo/20-placar, jogo/31-rede-host, jogo/32-rede-sala, jogo/40-partida, jogo/90-eventos |
| `myCustomAvatar` | jogo/00-estado | jogo/90-eventos | jogo/15-limpeza-visual, jogo/20-placar, jogo/31-rede-host, jogo/40-partida |
| `lobbySlots` | jogo/00-estado | jogo/20-placar, jogo/31-rede-host, jogo/32-rede-sala, jogo/40-partida, jogo/80-telas | jogo/15-limpeza-visual, jogo/30-rede-conexao, jogo/81-regras-ui, jogo/90-eventos, escalada-ui/telas |
| `G` | jogo/00-estado | jogo/20-placar, jogo/31-rede-host, jogo/32-rede-sala, jogo/40-partida | jogo/10-reacoes, jogo/15-limpeza-visual, jogo/30-rede-conexao, jogo/50-toque, jogo/60-desenho, jogo/70-tutorial, jogo/81-regras-ui, jogo/82-paineis, jogo/90-eventos, escalada-ui/mesa, escalada-ui/poderes, escalada-ui/telas |
| `selectedHandIds` | jogo/00-estado | — | jogo/15-limpeza-visual, jogo/40-partida, jogo/50-toque, jogo/60-desenho, jogo/90-eventos |
| `selectedOpenIds` | jogo/00-estado | — | jogo/15-limpeza-visual, jogo/40-partida, jogo/50-toque, jogo/60-desenho, jogo/90-eventos |
| `swapHandId` | jogo/00-estado | jogo/15-limpeza-visual, jogo/40-partida, jogo/50-toque | jogo/60-desenho |
| `hostAway` | jogo/00-estado | jogo/31-rede-host | jogo/20-placar, jogo/32-rede-sala |
| `HOST_AWAY_MS` (const) | jogo/00-estado | — | jogo/31-rede-host |
| `TURN_ACTIONS` (const) | jogo/00-estado | — | jogo/32-rede-sala, jogo/40-partida |
| `ACOES_DO_MOTOR` (const) | jogo/00-estado | — | jogo/40-partida |
| `aiTimeout` | jogo/00-estado | jogo/40-partida | jogo/32-rede-sala, jogo/70-tutorial, jogo/90-eventos |
| `speedLock` | jogo/00-estado | jogo/40-partida | — |
| `toastTimer` | jogo/00-estado | — | — |
| `HOME_TAGLINE` (const) | jogo/00-estado | — | jogo/80-telas |
| `REDUCED_MOTION` (const) | jogo/00-estado | — | jogo/60-desenho |
| `isHost` · sessão | jogo/05-sessao | — | jogo/00-estado, jogo/10-reacoes, jogo/15-limpeza-visual, jogo/20-placar, jogo/30-rede-conexao, jogo/31-rede-host, jogo/40-partida, jogo/60-desenho, jogo/80-telas, jogo/81-regras-ui, jogo/90-eventos |
| `myPlayerId` · sessão | jogo/05-sessao | — | jogo/00-estado, jogo/10-reacoes, jogo/15-limpeza-visual, jogo/20-placar, jogo/31-rede-host, jogo/32-rede-sala, jogo/40-partida, jogo/60-desenho, jogo/80-telas, jogo/82-paineis, jogo/90-eventos, escalada-ui/mesa, escalada-ui/poderes, escalada-ui/telas |
| `roomCode` · sessão | jogo/05-sessao | — | jogo/20-placar, jogo/30-rede-conexao, jogo/31-rede-host, jogo/40-partida, jogo/60-desenho, jogo/80-telas, jogo/81-regras-ui, jogo/90-eventos |
| `myPeer` · sessão | jogo/05-sessao | — | jogo/31-rede-host |
| `hostConn` · sessão | jogo/05-sessao | — | jogo/10-reacoes, jogo/20-placar, jogo/31-rede-host, jogo/32-rede-sala, jogo/40-partida, jogo/90-eventos |
| `joinRoomCode` · sessão | jogo/05-sessao | — | jogo/20-placar, jogo/30-rede-conexao, jogo/31-rede-host, jogo/32-rede-sala, jogo/60-desenho, jogo/80-telas, jogo/90-eventos |
| `hostLostAt` · sessão | jogo/05-sessao | — | jogo/31-rede-host, jogo/80-telas |
| `guestJoinedRoom` · sessão | jogo/05-sessao | — | jogo/60-desenho, jogo/80-telas |
| `pendingSend` · sessão | jogo/05-sessao | — | jogo/00-estado, jogo/31-rede-host, jogo/32-rede-sala, jogo/60-desenho |
| `Sessao` (const) | jogo/05-sessao | — | jogo/20-placar, jogo/31-rede-host, jogo/32-rede-sala, jogo/40-partida, jogo/80-telas |
| `Foco` (const) | jogo/08-foco | — | jogo/00-estado, jogo/20-placar, jogo/60-desenho, jogo/80-telas, jogo/81-regras-ui, jogo/82-paineis, jogo/90-eventos, escalada-ui/arvores, escalada-ui/mesa, escalada-ui/telas |
| `lastReactionAt` | jogo/10-reacoes | — | — |
| `GOMBRA_WINDOW_MS` (const) | jogo/10-reacoes | — | jogo/32-rede-sala |
| `SLEEP_AFTER_MS` (const) | jogo/10-reacoes | — | jogo/32-rede-sala |
| `DORMIU_COOLDOWN_MS` (const) | jogo/10-reacoes | — | — |
| `seenPickupSeq` | jogo/10-reacoes | — | — |
| `pickupSeenAt` | jogo/10-reacoes | — | jogo/32-rede-sala |
| `turnKey` | jogo/10-reacoes | — | — |
| `turnStartedAt` | jogo/10-reacoes | — | jogo/32-rede-sala |
| `lastDormiuAt` | jogo/10-reacoes | — | — |
| `botDormiuKey` | jogo/10-reacoes | — | — |
| `lastDecksForBigPile` | jogo/15-limpeza-visual | — | — |
| `HISTORY_KEY` (const) | jogo/20-placar | — | jogo/90-eventos |
| `HISTORY_MAX` (const) | jogo/20-placar | — | — |
| `sessionRecords` | jogo/20-placar | jogo/31-rede-host, jogo/32-rede-sala, jogo/40-partida, jogo/90-eventos | jogo/60-desenho |
| `boardTab` | jogo/20-placar | jogo/90-eventos | — |
| `PEER_PREFIX` (const) | jogo/30-rede-conexao | — | jogo/31-rede-host |
| `CONN_OPTS` (const) | jogo/30-rede-conexao | — | jogo/31-rede-host |
| `peerGen` | jogo/30-rede-conexao | jogo/31-rede-host | — |
| `wakeLock` | jogo/30-rede-conexao | jogo/31-rede-host | — |
| `reconnectTimer` | jogo/30-rede-conexao | jogo/31-rede-host | jogo/05-sessao |
| `NET_CHUNK` (const) | jogo/30-rede-conexao | — | — |
| `NET_MAX_BYTES` (const) | jogo/30-rede-conexao | — | — |
| `netEncoder` (const) | jogo/30-rede-conexao | — | — |
| `wireBytes` (const) | jogo/30-rede-conexao | — | — |
| `netMsgSeq` | jogo/30-rede-conexao | — | — |
| `shortId` (const) | jogo/30-rede-conexao | — | jogo/20-placar, jogo/31-rede-host, jogo/32-rede-sala, jogo/40-partida |
| `lastHostPingAt` | jogo/31-rede-host | jogo/32-rede-sala | — |
| `lastResyncAt` | jogo/31-rede-host | — | — |
| `hiddenAt` | jogo/31-rede-host | — | — |
| `hostRetryTimer` | jogo/31-rede-host | — | jogo/80-telas |
| `REOPEN_WAITS_S` (const) | jogo/31-rede-host | — | — |
| `DROP_WAIT_MIN` (const) | jogo/31-rede-host | — | jogo/40-partida |
| `dropWaitTimers` (const) | jogo/31-rede-host | — | — |
| `dropWaits` (const) | jogo/31-rede-host | — | jogo/40-partida |
| `retryCount` | jogo/31-rede-host | — | — |
| `joinAttempts` | jogo/31-rede-host | — | — |
| `lastLostReason` | jogo/31-rede-host | — | — |
| `HOST_RETURN_WAIT_MS` (const) | jogo/31-rede-host | — | — |
| `ENTRADA_DESISTE_MS` (const) | jogo/31-rede-host | — | — |
| `guestSecrets` (const) | jogo/31-rede-host | — | jogo/20-placar, jogo/32-rede-sala, jogo/40-partida, jogo/80-telas |
| `GUEST_ID_RE` (const) | jogo/31-rede-host | — | jogo/32-rede-sala |
| `RATE_LIMITS` (const) | jogo/32-rede-sala | — | — |
| `roomLocked` | jogo/32-rede-sala | — | jogo/31-rede-host, jogo/40-partida |
| `turnTimer` | jogo/40-partida | — | — |
| `turnClockKey` | jogo/40-partida | — | — |
| `TIMER_GRACE_MS` (const) | jogo/40-partida | — | — |
| `guestClockEndsAt` | jogo/40-partida | jogo/32-rede-sala | — |
| `clockInterval` | jogo/40-partida | — | — |
| `clockAlerted` | jogo/40-partida | — | — |
| `currentMode` | jogo/40-partida | — | jogo/90-eventos |
| `turboMode` | jogo/40-partida | jogo/32-rede-sala, jogo/90-eventos | jogo/00-estado, jogo/10-reacoes, jogo/60-desenho |
| `tutorialSeen` | jogo/40-partida | jogo/90-eventos | jogo/70-tutorial |
| `coachOpen` | jogo/40-partida | jogo/70-tutorial, jogo/90-eventos | jogo/10-reacoes |
| `matchStartedAt` | jogo/40-partida | — | — |
| `matchActionCount` | jogo/40-partida | — | — |
| `RESUME_KEY` (const) | jogo/40-partida | — | — |
| `RESUME_MAX_AGE_MS` (const) | jogo/40-partida | — | — |
| `RESUMABLE` (const) | jogo/40-partida | — | — |
| `resumeSavePending` | jogo/40-partida | — | — |
| `BOT_PACE` (const) | jogo/40-partida | — | — |
| `TURBO_DELAY_MS` (const) | jogo/40-partida | — | — |
| `lastTurboPaint` | jogo/40-partida | — | — |
| `LONG_PRESS_MS` (const) | jogo/50-toque | — | — |
| `lastTapInfo` | jogo/50-toque | — | — |
| `wasPileTense` | jogo/60-desenho | — | — |
| `handOpen` | jogo/60-desenho | — | jogo/70-tutorial, jogo/90-eventos |
| `lastHandKey` | jogo/60-desenho | — | — |
| `LANDSCAPE_MQ` (const) | jogo/60-desenho | — | jogo/50-toque |
| `lugarDaCarta` (const) | jogo/60-desenho | — | — |
| `relayout` (const) | jogo/60-desenho | — | — |
| `podeFlip` (const) | jogo/60-desenho | — | — |
| `marcarFocoDaMesa` (const) | jogo/60-desenho | — | — |
| `lastTipTurn` | jogo/70-tutorial | jogo/90-eventos | — |
| `COACH_TARGET` (const) | jogo/70-tutorial | — | — |
| `LOBBY_VIEWS` (const) | jogo/80-telas | — | — |
| `currentView` | jogo/80-telas | — | jogo/20-placar, jogo/31-rede-host, jogo/32-rede-sala, jogo/82-paineis |
| `viewDepth` | jogo/80-telas | — | — |
| `gameScreenActive` (const) | jogo/80-telas | — | jogo/31-rede-host |
| `TELAS_DA_ENTRADA` (const) | jogo/80-telas | — | — |
| `RULE_PRESETS` (const) | jogo/81-regras-ui | — | escalada-ui/telas |
| `BASE_KEYS` (const) | jogo/81-regras-ui | — | — |
| `roomRules` | jogo/81-regras-ui | jogo/31-rede-host, jogo/32-rede-sala | — |
| `lastPickedMine` | jogo/81-regras-ui | — | — |
| `MY_RULES_KEY` (const) | jogo/81-regras-ui | — | — |
| `MY_RULES_MAX` (const) | jogo/81-regras-ui | — | — |
| `jokerText` (const) | jogo/81-regras-ui | — | — |
| `rulesBroadcastTimer` | jogo/81-regras-ui | — | — |
| `PANEL_MQ` (const) | jogo/82-paineis | — | — |
| `dockTabChosen` | jogo/82-paineis | jogo/81-regras-ui | — |
| `deferredInstall` | jogo/82-paineis | — | — |
| `gameMenu` (const) | jogo/90-eventos | — | — |
| `gameMenuBtn` (const) | jogo/90-eventos | — | — |
| `cameraStream` | jogo/90-eventos | — | — |
| `cameraFacing` | jogo/90-eventos | — | — |
| `syncJokerSelect` (const) | jogo/90-eventos | — | — |
| `syncBurnWarning` (const) | jogo/90-eventos | — | jogo/81-regras-ui |
| `AUDIO_UNLOCK_EVENTS` (const) | jogo/90-eventos | — | — |
| `unlockAudio` (const) | jogo/90-eventos | — | — |
