# Arquitetura do Shithead! Mobile

Como o jogo está montado **hoje**: as camadas, quem chama quem e o caminho de cada coisa que acontece.
Cada caixa dos fluxogramas cita a função e o arquivo, para você ir direto ao ponto sem ler o resto.
Receitas de mudanças comuns ficam em [`guias/`](guias/README.md); o mapa das variáveis compartilhadas,
em [`guias/mapa-do-estado.md`](guias/mapa-do-estado.md) (gerado do código).

<!-- indice -->
**Sumário:**

- [Camadas](#camadas)
- [1. Carregamento da página](#1-carregamento-da-página)
- [2. Ciclo de uma jogada](#2-ciclo-de-uma-jogada)
- [3. Sessão e rede (papel do aparelho)](#3-sessão-e-rede-papel-do-aparelho)
- [4. O motor por dentro](#4-o-motor-por-dentro)
- [5. Ganchos da Escalada](#5-ganchos-da-escalada)
- [6. Ciclo de uma run da Escalada](#6-ciclo-de-uma-run-da-escalada)
- [7. Desenho da mesa](#7-desenho-da-mesa)
- [Testes por camada](#testes-por-camada)
<!-- /indice -->

## Camadas

De baixo para cima. Uma camada só usa as de baixo; o núcleo não sabe que existe tela, som ou rede.

| Camada | Onde | O que faz |
|---|---|---|
| Núcleo | `js/nucleo/` (`motor.js`, `regras.js`, `sorteio.js`, `historico.js`) | Regras puras: `Core.apply(S, id, ação)` muda a mesa `S` e devolve eventos. Sem tela, relógio nem rede. |
| Escalada (regras) | `js/nucleo/escalada/` | Poderes, estados, bosses e a run. Entra no núcleo **só** pelos ganchos (`ganchos.js`). |
| IA | `js/bots/ia.js` | Decide a jogada dos bots (`AIEngine.decideTurnAction`), simulando em cópias da mesa. |
| Serviços | `js/servicos/`, `js/rede/`, `js/mesa/` | Armazenamento, som, log, aparência, limpeza do que chega da rede, peças da mesa (Preact). O som tem um dono só (`js/servicos/som.js`): todo efeito passa por saida → mestre → limitador → alto-falante. |
| Ponte | `js/ponte.js` + `js/arquivos.js` | Publica os módulos em `window` e carrega, em ordem, os scripts clássicos. |
| Jogo (tela) | `js/jogo/` | Scripts clássicos num escopo global só: sessão, rede, partida, toque, desenho, telas. |
| Escalada (tela) | `js/escalada-ui/` | Telas da run, aba Poderes, árvores de poderes e dicas, peças na mesa. O jogo fala com ela só por `window.EscaladaTela`. |

## 1. Carregamento da página

```mermaid
flowchart TD
  A[index.html] --> B["js/ambiente.js<br/>ambiente: local, beta ou oficial"]
  A --> C["js/arquivos.js<br/>lista única + preload"]
  A --> D["js/ponte.js (módulo ES)"]
  D --> E["importa js/config.js, js/servicos/*, js/nucleo/*,<br/>js/bots/ia.js, js/rede/*, js/mesa/*"]
  E --> F["publica em window: Core, RulesEngine, AIEngine, Mods,<br/>Escalada, Store, SoundEngine, Mesa..."]
  F --> G["carrega ARQUIVOS.JOGO em ordem (async=false)"]
  G --> J0["js/jogo/00-estado.js · 05-sessao.js · 08-foco.js · 10-reacoes.js · 15-limpeza-visual.js"]
  J0 --> J1["js/jogo/20-placar.js · 30-rede-conexao.js · 31-rede-host.js · 32-rede-sala.js"]
  J1 --> J2["js/jogo/40-partida.js · 50-toque.js · 60-desenho.js · 70-tutorial.js"]
  J2 --> J3["js/jogo/80-telas.js · 81-regras-ui.js · 82-paineis.js · 90-eventos.js"]
  J3 --> K["js/escalada-ui/base.js · poderes.js · arvores.js · portas.js · mapa.js · mesa.js · telas.js"]
  K --> L["window.EscaladaTela pronto"]
  M[sw.js] -. importScripts .-> C
```

- Os scripts de `js/jogo/` dividem o escopo global: ao carregar, um arquivo só pode usar o que os anteriores definiram (`tests/node/carga.mjs` confere).
- Com `?cena=nome` (fora da oficial), a ponte carrega também `tests/cenas.js` no fim da lista, desliga o som e roda a cena (veja `guias/reproduzir-relato.md`). No computador (ambiente local) e nas cenas, a página roda sem service worker.
- O Service Worker (`sw.js`) guarda tudo para o modo offline, lendo a mesma lista (`tests/node/modulos.mjs` confere).

## 2. Ciclo de uma jogada

Do toque na carta até a vez do bot. O mesmo caminho vale para você, para os bots e (no host) para os convidados.

```mermaid
flowchart TD
  T["toque/arraste<br/>handleCardTap · js/jogo/50-toque.js"] --> SEL["seleção: selectedHandIds / selectedOpenIds"]
  SEL --> BTN["botão Jogar<br/>js/jogo/90-eventos.js"]
  BTN --> ALP["attemptLocalPlay · js/jogo/40-partida.js<br/>confere a jogada e mostra o aviso (showInvalidWarning)"]
  ALP --> SOE{"sendOrExecuteAction<br/>isHost?"}
  SOE -- "sim (local ou host)" --> EPA["executePlayerAction<br/>grava para o replay"]
  SOE -- "não (convidado)" --> NET["Sessao.marcarEnvio + netSend ACTION ao host<br/>(o host faz o resto e devolve STATE_SYNC)"]
  EPA --> APA["applyPlayerAction"]
  APA --> CORE["Core.apply(G, id, ação) · js/nucleo/motor.js"]
  CORE --> EV["eventos: turnLog, flight, pickup, efeito, gameOver, turnAdvanced..."]
  EV --> RCE["runCoreEvents · js/jogo/40-partida.js"]
  RCE --> LOG["LoggerModule (log)"]
  RCE --> FX["triggerFlightVisual + SoundEngine + Efeitos"]
  RCE --> BC["broadcastState (host → convidados)"]
  RCE --> RG["renderGame · js/jogo/60-desenho.js"]
  RCE --> BOT["scheduleBotIfNeeded<br/>setTimeout → AIEngine.decideTurnAction"]
  BOT --> EPA
```

## 3. Sessão e rede (papel do aparelho)

Só as transições de `Sessao` (`js/jogo/05-sessao.js`) mudam `isHost`, `myPlayerId`, `roomCode`, `myPeer`,
`hostConn`, `joinRoomCode`, `hostLostAt`, `guestJoinedRoom` e `pendingSend`. `Sessao.papel()` diz o papel; `Sessao.conferir()`
diz se ele é válido (a bancada de testes confere a cada transição).

```mermaid
stateDiagram-v2
  [*] --> local
  local --> host: abrirSala (createHostRoom · 31-rede-host)
  host --> local: fecharSala (leaveRoom · 80-telas)
  local --> entrando: comecarEntrada (joinRoom · 31-rede-host)
  entrando --> convidado: conectando + conectou (conn open)
  convidado --> entrando: perdeuHost (handleHostLost · 31-rede-host)
  entrando --> local: virarLocal (sala inexistente, trancada, cheia)
  convidado --> local: virarLocal (saiu, removido, sala fechada, versão diferente)
```

- Toda volta ao local passa por `voltarAoModoLocal` → `resetToLocalLobby` (`js/jogo/20-placar.js`) → `Sessao.virarLocal`: larga conexão, peer e espera, e refaz os lugares da mesa.
- Partida local (bots, tutorial, Escalada) começa por `garantirModoLocal`: dentro de uma sala online de verdade, recusa com aviso. Bots e Escalada também recusam com a própria sala aberta (`avisarSalaAberta`, `js/jogo/80-telas.js`).
- Criar sala no meio de uma entrada abandona a entrada (`Sessao.abrirSala`).
- Mensagens: o host trata em `handleHostReceive`, o convidado em `handleClientReceive` (`js/jogo/32-rede-sala.js`); tudo que chega passa por `js/rede/sanitizar.js`. Mensagens grandes são partidas em pedaços por `netSend`/`netReceive` (`js/jogo/30-rede-conexao.js`).

## 4. O motor por dentro

`Core.apply(S, playerId, ação)` em `js/nucleo/motor.js`. `H` = os ganchos da partida (`ganchosDe(S)`): na partida comum, neutros.

```mermaid
flowchart TD
  A["Core.apply"] --> SW{"fase SWAP?"}
  SW -- sim --> SWA["SWAP_CARDS / READY_SWAP → startIfReady"]
  SW -- não --> V{"PLAY e é a vez?"}
  V -- não --> NO["{ ok: false }"]
  V -- sim --> T{"tipo"}
  T -- PASS_TURN --> PT["vez extra (S.vezExtra) ou H.podePassar → H.aoPassar → advance"]
  T -- PICKUP_PILE --> PK["H.recolherEspecial? senão H.planoRecolher<br/>collectPile (H.recolher, H.aoRecolher)<br/>H.textoAposRecolher · fugasAposRecolher · H.revide"]
  T -- PLAY_BLIND --> PB{"a fechada serve?"}
  PB -- sim --> PC
  PB -- não --> PBF["H.fechadaInvalida? senão recolhe o monte"]
  T -- PLAY_CARDS --> VJ["H.validarJogada · mesmo valor · regras de mão/mesa<br/>RulesEngine.isCardPlayable · H.usarCoroa"]
  VJ --> PC["playCards: inverter (4/8 iguais), 10 queima (H.dezSemPoder),<br/>H.queimaExtra, H.ecoAplica, 7 (H.aoJogarSete), 2, Coringa,<br/>queima (H.aoQueimar), compra até H.tamanhoMao, marcarFugas (H.aoEscapar),<br/>fim da partida, H.aposJogada"]
  PC --> ADV
  PK --> ADV
  PBF --> ADV
  ADV["advance: H.aoFimDaVez · próxima vez · H.perdeAVez<br/>refillAtTurnStart · H.aoBaralhoAcabar · updateStall · evento turnAdvanced"]
```

- O que vale jogar: `RulesEngine.isCardPlayable` e o texto do aviso `getInvalidMoveReason` (`js/nucleo/regras.js`).
- A IA simula em `Core.cloneForSim(S)` (com `H.copiarParaSimulacao`).

## 5. Ganchos da Escalada

A tela da partida (`js/jogo/`) também pergunta as regras de uma pessoa por eles, pela global `Ganchos` (`Ganchos.de(G).dezSemPoder`, `Ganchos.doJogador(p).queimaComoDez`), sem `Mods` (`tests/node/ganchos.mjs` confere). As telas da Escalada (`js/escalada-ui/`) usam `Mods` para dados e textos, mas não citam poder pelo nome: os botões vêm dos momentos `opcoesRecolher` e `pedidosNoMenu` de cada poder (`tests/node/poderes.mjs`).

Os únicos pontos em que o motor, as regras e a IA conversam com a Escalada (`js/nucleo/escalada/ganchos.js`).
Cada gancho tem a versão `ESCALADA` e a `NEUTRO` (o padrão da partida comum). `tests/node/ganchos.mjs` confere
esta tabela, os comentários e que não sobrou `Mods.`/`.escalada` no motor, nas regras e na IA.

| Gancho | Quem chama | Escalada | Neutro |
|---|---|---|---|
| `cfgDoLugar` | `deal` | config `{ T, mods, estados, escudos }` do lugar | `null` |
| `reservarExtras` | `deal` | cartas extras separadas (Dois na Manga, Coringa Particular) | `{}` |
| `maoInicial` | `deal` | T do lugar | 3 |
| `prepararJogador` | `deal` | grava T, melhorias, estados, escudos | nada |
| `aposDistribuir` | `deal` | marca `S.escalada`, boss, Vulnerável, efeitos do início | nada |
| `acaoDoPoder` | `apply` (antes de tudo) | ação própria de um poder: SWAP_CLOSED (Troca Ousada), THIEF_SWAP (Mão do Ladrão), ATALHO_COMPRAR (Atalho) | `null` |
| `mesaCedo` | `apply` PLAY_CARDS | Atalho: abertas com baralho, com a mão vazia | `false` |
| `adiarCompra` | `playCards`, `refillAtTurnStart` | Atalho: não completa a mão sozinho | `false` |
| `podePassar` | `apply` PASS_TURN | fora de uma vez extra: a do Eco (toda vez extra já deixa passar: `S.vezExtra`, no motor) | `false` |
| `aoPassar` | `apply` PASS_TURN | o Revide não gasta o uso quando a vez extra é passada | nada |
| `recolherEspecial` | `apply` PICKUP_PILE | Escudo de Monte, Reflexo | `null` |
| `planoRecolher` | `apply` recolher/fechada | Seguro, Escudo, Herança | `null` |
| `recolher` | `collectPile` | recolhe seguindo o plano | `null` (recolhe tudo) |
| `aoRecolher` | `collectPile` | Marcado, Rasteira, Xeque, Barão | nada |
| `textoAposRecolher` | `apply` | texto da faixa | `''` |
| `revide` | `apply` | Revide: joga em seguida | `false` |
| `recolherPodeEsvaziar` | `fugasAposRecolher` | `true` | `false` |
| `fechadaInvalida` | `apply` PLAY_BLIND | Eco (vai para a mão), Rede de Segurança (se a jogada não pediu `semRede`) | `false` |
| `validarJogada` | `apply` PLAY_CARDS | espiada não entra; Gelado: 1 carta | `true` |
| `usarCoroa` | `apply` PLAY_CARDS | Coroa Gelada | `false` (recusa) |
| `dezSemPoder` | `playCards`, regras, IA, ícone da carta | O Coveiro | `false` |
| `queimaExtra` | `playCards` | Nove Ardente, Pá do Coveiro, Trinca Fatal, Mão Enxuta | `null` |
| `ecoAplica` | `playCards` | vez extra opcional: Eco, Fortuna (devolve o nome, para a faixa) | `false` |
| `aoJogarSete` | `playCards` | Sete Afiado, Rainha do Gelo, Cetro de Gelo | nada |
| `aoQueimar` | `playCards` | estados que acabam com a queima | nada |
| `aposJogada` | `playCards` | Ponta de Faca, Gelo Fino, Rasteira, Avalanche, Pagar em Dobro | nada |
| `aoEscapar` | `marcarFugas` | vitória limpa | nada |
| `aoComecar` | `finalizeStart` | Interrogatório marca os vizinhos, com os lugares já definidos | nada |
| `aoFimDaVez` | `advance` (e a vez perdida, em `perdeAVez`) | estados contam uma vez; a intenção das elites desconta (momento `aoFimDaVez`) | nada |
| `perdeAVez` | `advance` | Coroa Gelada, Pagar em Dobro | `false` |
| `aoBaralhoAcabar` | `advance` | estados até o baralho acabar | nada |
| `copiarParaSimulacao` | `cloneForSim` | campos da Escalada na mesa | nada |
| `tamanhoMao` | `playCards`, `refillAtTurnStart` (por jogador) | T, Bolso Fundo, Desfalcado, Sobrecarregado | 3 |
| `so1Carta` | IA; tela, antes de jogar (por jogador) | Gelado | `false` |
| `cartaBloqueada` | regras (por jogador) | Gelado: sem 2 nem 10; Fortuna: outro valor (texto do motivo) | `false` |
| `copiarCampos` | `cloneForSim` (por jogador) | T, mods, estados, escudos, usos | `{}` |
| `queimaComoDez` | IA, peso da carta; tela, ícone da carta (por jogador) | Nove Ardente | `false` |
| `iaPreparacao` | IA, troca inicial | Troca Ousada | nada |
| `iaAntesDeJogar` | IA, antes de jogar | Mão do Ladrão | `null` |
| `iaSemJogada` | IA, sem jogada | Atalho: comprar | `null` |
| `iaEscolherFechada` | IA | espiada que serve, senão desconhecida | qualquer uma |
| `iaOpcoesRecolher` | IA | Escudo de Monte, Reflexo, Seguro, Escudo, Herança | `{}` |
| `iaOpcoesJogada` | IA | Coroa Gelada | `{}` |
| `iaEco` | IA | prefere cobrir o topo com o mesmo valor | `false` |
| `iaCartasVistas` | IA | quantas cartas da mão de um adversário o bot vê por um poder (Interrogatório) | `0` |
| `iaLimite7` | IA | Sete Afiado | `null` |

Escolha do objeto: `ganchosDe(S)` pela mesa; `ganchosDaConfig(cfg)` na distribuição; `ganchosDoJogador(p)`
pelos dados da pessoa (quando não há mesa de verdade à mão, como na mesa de mentira da IA).

## 6. Ciclo de uma run da Escalada

`Escalada` = `js/nucleo/escalada/run.js` (o roteiro da run, sem tela); tela = `js/escalada-ui/telas.js`.
Cada sistema da run mora num arquivo de `js/nucleo/escalada/run/`, e o **perfil do modo** diz quais valem:

| Arquivo | Sistema |
|---|---|
| `run/modos.js` | os modos como perfis de sistemas (a tabela "Sistema × modo" da spec). Um modo é jogável quando todo sistema que ele pede está feito |
| `run/base.js` | sub-sementes, calendário (boss, ciclo), poder e pressão |
| `run/build.js` | o que a build dá: poderes da partida (com a afinidade, pelo perfil) e +1 vida máxima uma vez por fonte |
| `run/inimigos.js` | curva, bosses, elites e a mesa dos bots (traços pelo perfil, cópia da build) |
| `run/ofertas.js` | a oferta de melhorias (andares pelo perfil), a do Cálice e a da Elite (+1 raridade) |
| `run/portas.js` | as portas (Modo II): as mesas da próxima partida (naipe, Cálice, Fôlego, Elite) e a escolha |
| `run/pos-boss.js` | as relíquias depois do boss |
| `run/recorde.js` | recorde, modo seguinte liberado e a run salva |

Ninguém fora de `run/modos.js` decide pelo nome do modo (`tests/node/modos.mjs` confere).

```mermaid
flowchart TD
  I["Início → Escalada<br/>EscaladaTela.render('escalada')"] --> N["Começar run<br/>Escalada.novaRun (perfil em run/modos.js)"]
  N --> R["tela da run<br/>renderRun"]
  R --> J["Jogar<br/>EscaladaTela.jogar → garantirModoLocal"]
  J --> MP["Escalada.montarPartida<br/>curva, bossDaPartida, traços, cópia da build"]
  MP --> SNM["startNewMatch(…, 'escalada') · js/jogo/40-partida.js<br/>→ Core.deal com a config da Escalada"]
  SNM --> P["partida (seção 2), com os ganchos"]
  P --> F["fim: Continuar ou sair<br/>aoSairDaMesa → aplicarResultado"]
  F --> RES["Escalada.resultado<br/>vidas, pontos, vitória limpa"]
  RES --> OF{"recompensa?"}
  OF -- "melhoria (a da porta, ou a aberta)" --> SO["sortearOferta · ofertaCalice → escolherMelhoria"]
  OF -- "Mesa do Fôlego" --> PT
  OF -- relíquia (boss) --> SR["sortearReliquias → escolherReliquia"]
  OF -- "sem vidas" --> FIM["registrarFim (recorde) → tela de fim"]
  SO --> PT{"portas? (Modo II, venceu, próxima comum)"}
  PT -- sim --> SP["sortearPortas → escolherPorta<br/>blocoPortas · escalada-ui/portas.js"]
  PT -- não --> R
  SP --> R
  SR --> R
```

- A run fica no aparelho (`Store`, chave `Escalada.chaveRun(modo)`); os recordes, em `Escalada.CHAVE_META`.
- Conteúdo (poderes, relíquias, traços, bosses): `catalogo.js`; textos dos poderes: `textos.js`; frases das telas: `textos-tela.js` (`Mods.TELA`; nenhuma frase escrita direto em `js/escalada-ui/`, `frases-soltas.mjs` confere); o que fazem na partida: `efeitos.js`, `estados.js` e `bosses.js`, ligados ao motor por `ganchos.js`.
- Árvores da build (contagem por naipe, afinidade, pré-requisitos do andar 2, dos Lendários e dos Duos): `arvores.js`.
- Mapa do ciclo (Modo III): só a tela, `blocoMapa` em `escalada-ui/mapa.js`, aberta pela cena `mapa-cume` com um mapa fixo; o Cume ainda não abre no jogo.
- Elites (Modo II): a porta põe `run.porta`; `run/inimigos.js` troca o último bot pela elite; a habilidade e a contagem da intenção (`state.intencoes`) moram em `poderes/elites.js`; a tela mostra a contagem no assento (`estadosDoAssento`).

## 7. Desenho da mesa

```mermaid
flowchart TD
  RG["renderGame · js/jogo/60-desenho.js"] --> SAN["sanitizeUIState (15-limpeza-visual)"]
  RG --> OPP["adversários: Mesa.seats"]
  RG --> PILE["monte e queimadas: Mesa.pile"]
  RG --> MINE["minha mesa: Mesa.table · minha mão: Mesa.hand"]
  RG --> SUM["resumo da mão: Mesa.summary · painel: Mesa.miniTable"]
  RG --> BAR["botões Pronto / Jogar / Passar a vez / Recolher"]
  RG --> ESC["EscaladaTela.aposDesenhar (escalada-ui/mesa.js)<br/>estados, escudos, Coroa"]
  OPP & PILE & MINE & SUM --> MESA["js/mesa/componentes.js (Preact + htm)"]
```

## Testes por camada

| Camada | Teste | Comando |
|---|---|---|
| Núcleo e Escalada | motor, run, catálogo, modos, fuzz, digitais (motor e run) | `sh tests/node/tudo.sh` |
| Balanceamento da Escalada | o simulador único `tests/simulador.js` (runs só de bots, balanço de um item), no Node em processos ou importado no navegador | `node tests/node/simular.mjs 64` |
| Ganchos | `tests/node/ganchos.mjs` | idem |
| Ordem de carga e cache | `carga.mjs`, `modulos.mjs` | idem |
| Estado compartilhado e sessão | `estado.mjs` | idem |
| Tela, sessão e rede (sem navegador) | `tests/node/cenarios/*.mjs` na bancada | idem |
| Situações prontas (relatos) | `tests/cenas.js`: lógica na bancada (`cenarios/cenas.mjs`); toque e medidas no navegador | `tests/cenas.html` |
| Motor do Safari (iPhone) | as mesmas cenas no WebKit, com perfis de iPhone, num container | `sh tests/ferramentas/webkit/webkit-cenas.sh` |
| Desenho, medidas, som | testes do navegador | veja `tests/README.md` |
