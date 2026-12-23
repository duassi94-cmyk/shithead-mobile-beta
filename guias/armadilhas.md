# Armadilhas conhecidas (o que já custou tempo)

Cada linha veio de um bug ou de uma investigação de verdade. Antes de mexer numa área, passe o olho na seção dela:
o sintoma diz se você está caindo na mesma armadilha, a regra diz como evitar e a trava diz qual teste pega se ela voltar.
A história completa de cada uma está no diário (`docs/escalada-diario.md`, privado), pela data.

## Tela e layout

| Sintoma | Causa | Regra | Trava |
|---|---|---|---|
| Cartas da mesa e da mão se cobrem; o aviso cobre o monte (iPhone com as barras do Safari, 2026-12-02) | Tamanho fixo de carta numa área de altura fixa; as barras do navegador comem ~180 px da altura | Tamanho de carta vem da altura que sobra de verdade: `tamanhoDaMao` e `layoutMesa` (`js/jogo/60-desenho.js`), refeitos em `resize` e `visualViewport`. Na troca a sua área cresce (`#screen-game.em-troca`, `--dock-extra` em `css/mesa.css`) | `semSobreposicao` e `dentroDe` nas cenas, em 7 tamanhos (com 390×664, 375×553 e 412×732) e no WebKit |
| O resumo da mão encolhe até sumir (iPhone, 2026-12-01) | Medir a altura do próprio elemento que cresce com o conteúdo realimenta o tamanho (36 → 25 → 15 → 0 px) | Meça o espaço pelo pai (o espaço disponível), nunca pelo próprio conteúdo; sem medida real, mantenha o tamanho anterior | cenas `resumo` e `resumo-sem-grade` (`estavel`) |
| A carta selecionada cobre a vizinha da direita (2026-12-01) | `z-index` alto na selecionada, numa fileira em que cada carta cobre a da esquerda | A selecionada só sobe (`transform`), sem `z-index`; a ordem do HTML decide quem fica por cima | cena `fileira-selecionada` (`vizinhaPorCima`) |
| Na troca, o toque na carta da mesa caía na carta da mão (2026-12-02) | A carta escolhida da mão sobe e entra na área da mesa | Na troca, o cabeçalho da mesa fica acima da mão (`z-index: 40`, abaixo do painel de vez, que é 50) | cena `troca-mao` (`toque`) |
| "+ iguais" escondido atrás das cartas da mesa, celular deitado (WebKit, 2026-12-03) | A fileira da mesa, num flex, encolhia abaixo do tamanho das cartas | Fileira de cartas de tamanho fixo não encolhe (`flex-shrink: 0`); quem cede espaço é o texto (deitado, o botão mostra só "+N") | `semSobreposicao` mesa × `#btn-select-same` em toda cena |
| Um botão "sem resposta" em telas da Escalada (relato do iPhone, 2026-12-01) | O jogo achava que o aparelho não era dono da mesa (sessão) | Papel do aparelho só por `Sessao` (`js/jogo/05-sessao.js`) | `tests/node/estado.mjs` e `cenarios/sessao.mjs` |
| "null" ou "nullnull" na tela (2026-12-02) | `append` do navegador escreve "null" quando recebe `null` | Nas telas da Escalada, filhos só por `el()` ou `anexar()` (`js/escalada-ui/base.js`) | `docs.mjs` proíbe `.append(` em `js/escalada-ui/`; toda cena confere texto quebrado |
| O título da vez espremido em celular estreito (A4; medido em 320 px: 46 px) | O chip das vidas cresce com "Mão N" e a coluna do título é a que cede | Em telas de até 380 px o chip mostra só vidas e partida (o "Mão N" fica no aria-label); o painel aperta os espaços | cena `chip-mao` (`larguraMinima` 96 px), com 320×568 e 360×640 no painel |
| Layout que pula ao carregar (2026-12-01) | Elementos que só aparecem quando o JavaScript chega | O que depende do ambiente (beta, local) se resolve no `<head>`, antes de pintar (`js/ambiente.js`) | — (conferir no navegador ao abrir) |

**Limites da plataforma** (iOS 15.4+, sem etapa de build):
- sem `color-mix()` no CSS;
- sem *lookbehind* em expressão regular (`(?<=…)`, `(?<!…)`). O *lookahead* pode;
- CSP `style-src 'self'`: nada de atributo `style` nem `<style>` no HTML; estilo por CSS ou por `el.style.setProperty` (o `cssText` também vale, pela API);
- módulos com caminho relativo, sem import map.

## Som

| Sintoma | Causa | Regra | Trava |
|---|---|---|---|
| O volume dos efeitos muda ao voltar de outro app (iPhone, 2026-12-02) | O iOS troca sozinho o modo da sessão de áudio | Sessão fixa em `ambient` (`navigator.audioSession`, em `som.js`) | — (só no aparelho; o log anota `audio_*`) |
| O volume abaixa durante a partida (Android, 2026-12-02) | O Chrome do Android desliga a saída de áudio no silêncio, e o som depois da pausa volta baixo; além disso, os sons nunca se desligavam | Só `js/servicos/som.js` toca no áudio: todo som por `tocar()` → `saida()` → mestre → limitador; cada som se desliga ao acabar; saída mantida acordada com sinal inaudível (`manterAcordado`) | `tests/node/audio.mjs` (ninguém mais toca no áudio); cena `som-volume` mede no aparelho |

**Som novo:** escreva o efeito em `EFEITOS` de `som.js` (ligado a `saida('nome')`), exponha pela API com `publico(...)`, calibre o
`AJUSTE` com `SoundEngine.medir()` e confira com a cena `som-volume`.

## Testes e ferramentas

| Sintoma | Causa | Regra |
|---|---|---|
| A correção "não funciona", ou um teste passa com o código velho | O navegador guardou o CSS/JS antigo (cache HTTP do servidor simples; service worker) | Rode sempre `python3 tests/ferramentas/servidor.py` (sem cache). No ambiente local o jogo roda sem service worker (`?sw=1` liga) |
| Erro de CSP em toda página só no WebKit | A captura de tela do Playwright injeta um `<style>` para esconder o cursor | Capture com `caret: 'initial'` (já está em `webkit-cenas.mjs`) e conte só os erros de antes da captura |
| O WebKit do Playwright não abre no computador | O binário é feito para Ubuntu (ICU 74, libxml2 antiga) | Rode pelo container: `sh tests/ferramentas/webkit/webkit-cenas.sh` |
| `dentroDe` acusa itens "fora" de uma folha que rola (WebKit, 2026-12-03, cena `arvores`) | O próprio pai rola na vertical: o que está abaixo da dobra não está cortado | `dentroDe` confere só a largura quando o pai rola na vertical (e só a parte à vista quando quem rola fica entre o item e o pai) |
| Uma conferência "mão cortada" em paisagem | A mão deitada em linhas rola na vertical, de propósito | `dentroDe` conta só a parte à vista de uma área que rola |
| `tudo.sh` falha em `estado` depois de criar uma variável no nível de cima de `js/jogo/` | O mapa do estado é gerado e conferido | `node tests/node/estado.mjs --gerar` |
| Uma partida do fuzz falha uma vez e não se repete (2026-12-09 a 2026-12-23) | Os bots sorteiam com `Math.random`, que não tinha semente no fuzz | O fuzz dá uma semente a cada partida. Para repetir só a que falhou: `EscaladaMotor.fuzz({ ...as mesmas opções, semente, so: k })`, com a `semente` e a `partida` que vêm em `problemas` |
| A partida para: o bot tem a vez e não joga (2026-12-09, Cinzas III) | Um poder tirou a última carta de alguém fora de uma jogada, onde o motor não confere quem escapou | Poder que tira carta nunca leva a última (`queimarDaMao` e `tirarMenorCarta` de `jogador.js` já garantem; quem mexe direto em `open`, `hand` ou `closed` precisa conferir o total). O fuzz acusa em `semCartas` |
| `Replay.all` com as partidas de referência acusa 2 de 40: "o log não tem o final da partida" | Essas duas bateram o limite de ações na gravação (`CoreDiff.golden`): o log para antes do fim | Não é divergência: confira que `checkpoints` está completo (ex.: 118/118) e que todas as jogadas foram comparadas. Divergência de verdade aparece como checkpoint ou jogada diferente |
| `tudo.sh` falha em `docs` depois de subir a build | O estado atual precisa citar a build e o cache | Atualize `docs/estado-atual.md` e rode `node docs/ferramentas/indice.mjs` |
| No painel de cenas do Chrome, `fileira-selecionada` falha em quase todo tamanho, até com o código publicado (2026-12-06) | O painel do navegador do app estava escondido: a página roda como aba de fundo e a animação da carta selecionada atrasa | Antes de culpar a mudança, rode a mesma cena no código anterior; confira com o painel à vista ou pelo WebKit (`webkit-cenas.sh`, que não depende dele) |
| Uma captura de tela do navegador mostra opções "vazias" logo depois de abrir a tela | A captura veio antes da pintura (painel escondido) | Confira `getComputedStyle(x).opacity` e capture de novo |
| Uma cena passa no navegador e falha na bancada, num clique de escolha rápida | O `remove()` da bancada não fazia nada: a caixa velha continuava achável (corrigido em 2026-12-06) | A bancada é um DOM falso: seletor só simples (sem `:not()` nem `[id^=...]`), e o texto da tela pode aparecer duas vezes (um desenho não limpa o outro). Conferências relativas, não por contagem exata |
| O fuzz de um poder novo trava (o teste não termina) | Um laço do poder que nunca acaba (ex.: o bot repete uma ação que o motor recusa) ou cartas num vaivém entre dois jogadores | Rode com poucas partidas (`node tests/node/arvores.mjs 1`); um laço `while` de IA precisa de uma saída que não dependa da ação dar certo; poderes que movem cartas entre jogadores param com a mesa fria (`mesaEsfriou`) |

## Qual teste para qual mudança

| Mudou... | Rode |
|---|---|
| regra, motor, IA, poderes, run | `sh tests/node/tudo.sh` (as impressões digitais, `43314718` do motor e `4b916c0c` da run em 2026-12-23, só mudam se a regra mudou de propósito) |
| sessão, rede, fluxo de tela | `sh tests/node/tudo.sh` (cenários na bancada) |
| desenho, layout, toque, CSS | `sh tests/ferramentas/webkit/design.sh` (cenas, layout e regressão, local e com saída curta); o painel `tests/cenas.html` (Chrome, 7 tamanhos) só para olhar uma tela |
| som | `tests/node/audio.mjs` e a cena `som-volume` (no aparelho, quando possível) |
| relato de celular | `guias/reproduzir-relato.md`: vídeo → quadros → cena → as duas camadas acima |
