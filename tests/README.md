# Testes do Shithead! Mobile

Ferramentas para rodar no navegador, com o jogo servido localmente
(`python3 -m http.server 8765` na pasta do repositório; no Windows, `py -m http.server 8765`). Nenhuma delas é carregada
pelo `index.html`: são abertas só durante os testes.

Desde a build 2026-11-10.8 o motor, a IA e os serviços são módulos ES em `js/`
(veja o comentário de `js/ponte.js`). A ponte publica os mesmos nomes de antes em
`window` (`Core`, `AIEngine`, `LoggerModule`, `SoundEngine`...), então as ferramentas
continuam funcionando do mesmo jeito.

<!-- indice -->
**Sumário:**

- [Testes em Node (tests/node/)](#testes-em-node-testsnode)
  - [Testar uma mudança pequena na bancada](#testar-uma-mudança-pequena-na-bancada)
- [Cenas (reproduzir um relato)](#cenas-reproduzir-um-relato)
- [Testes no navegador](#testes-no-navegador)
- [Motor de regras](#motor-de-regras)
- [Replay](#replay)
- [Onde o log fica](#onde-o-log-fica)
- [Retomada do host](#retomada-do-host)
- [Cronômetro](#cronômetro)
- [Quedas e host fora do app](#quedas-e-host-fora-do-app)
- [Simulação](#simulação)
- [Segurança](#segurança)
- [Escalada](#escalada)
<!-- /indice -->

## Testes em Node (`tests/node/`)

Rodam no terminal, sem navegador e sem instalar nada (Node 18+): `sh tests/node/tudo.sh` roda todos em
paralelo (≈40 s) e termina com erro se algum falhar.

| Arquivo | Para que serve |
|---|---|
| `motor.mjs`, `run.mjs`, `fuzz.mjs`, `catalogo.mjs` | Os mesmos testes do Escalada que rodam no navegador (`escalada-motor.js`, `escalada-run.js`, `escalada-catalogo.js`), aqui no Node. O catálogo precisa de `docs/` (privado); sem ele, é pulado. |
| `textos.mjs` | Os textos dos poderes para quem joga: toda melhoria, truque e afinidade tem explicação; cada nível se explica sozinho (sem "como no nível I") e difere do anterior; sem a sigla T. |
| `frases-soltas.mjs` | Nenhuma frase para quem joga escrita direto nas telas da Escalada (`js/escalada-ui/`): todas moram em `js/nucleo/escalada/textos-tela.js` (`Mods.TELA`). `--listar` mostra o que achar. |
| `ferramentas/webkit/consumo.sh` | Consumo de uma partida só de bots no Chromium com o processador 4× mais lento: tempo de script, estilo e layout por segundo, quadros e animações rodando. Para comparar antes e depois de deixar o jogo mais leve. |
| `arvores.mjs` | As árvores completas (B1, Modo II em diante): `escalada-arvores.js` (cada efeito do andar 2, dos Lendários, dos Duos e da afinidade numa mesa montada; pré-requisitos; vidas da run; a oferta com Lendários, Duos e proteção contra azar) e o fuzz com esses poderes sorteados (`node tests/node/arvores.mjs [partidas] [semente]`). |
| `encosta.mjs` | A etapa B3 (Modo II): `escalada-encosta.js` (a intenção dos bosses, os Pactos, os truques e os Apostadores; 64 casos) e o fuzz com elites e intenções (`node tests/node/encosta.mjs [partidas] [semente]`). |
| `portas.mjs` | As portas e as elites (B2, Modo II): `escalada-portas.js` (o sorteio das mesas, a recompensa de cada porta, a elite montada na mesa e a habilidade de cada uma, com a intenção) e o fuzz com elites, Gélido e Sabotador (`node tests/node/portas.mjs [partidas] [semente]`). |
| `modulos.mjs` | Segue tudo o que a página carrega (index.html, imports, a lista `js/arquivos.js`, `url()` do CSS) e confere que cada arquivo existe e está no cache offline (`sw.js`). |
| `carga.mjs` | Carrega o jogo na bancada (abaixo), na ordem de `js/arquivos.js`, e acusa um nome usado antes de existir (arquivo fora de ordem). |
| `bancada.mjs` | **O jogo inteiro sem navegador**: núcleo de verdade, scripts de `js/arquivos.js`, DOM falso que guarda ouvintes (dá para clicar nos botões), relógio falso (`avancar(ms)`) e PeerJS falso (salas inexistentes, duas abas host/convidado). Base dos cenários. |
| `cenarios/cenas.mjs` | Todas as cenas de `tests/cenas.js` na bancada: cada uma monta sem erro, e as conferências de estado passam (as de toque e medida rodam no navegador, no painel de cenas). |
| `cenarios/*.mjs` | Casos de uso pela tela, em segundos: `sessao.mjs` (papel do aparelho: falhar ao entrar, entrada que nunca conecta e desiste em 30 s, sair da tela no meio da entrada, convite antigo, e com duas abas: entrar, sair, sala fechada, removido, queda e volta; cada transição confere `Sessao.conferir()`) `mesa.mjs` (troca, Eco "Passar a vez", fechada com o Eco) e `run.mjs` (o resultado vai para a run no fim da partida: recarregar antes de "Continuar" não perde). |
| `estado.mjs` | Lê o código (sem rodar): falha se uma variável da sessão (`isHost`, `hostConn`...) for escrita fora de `js/jogo/05-sessao.js` e confere o mapa gerado `guias/mapa-do-estado.md` (`--gerar` refaz). |
| `ganchos.mjs` | A porta da Escalada (`js/nucleo/escalada/ganchos.js`): versões Escalada e neutra com os mesmos nomes, comentário em cada gancho, todo gancho chamado existe e nenhum `Mods.`/`.escalada` no motor, nas regras e na IA. |
| `docs.mjs` | A documentação acompanha o código: cabeçalho em todo arquivo de `js/` e `css/` ("Onde mexer" nos de `js/jogo/` e `js/escalada-ui/`), caminhos citados que existem, funções dos fluxogramas de `ARQUITETURA.md` que existem, a lista de `js/arquivos.js` no fluxograma de carregamento e os gerados em dia. |
| `audio.mjs` | O áudio tem um dono só (`js/servicos/som.js`): nenhum outro arquivo cria áudio, liga som ao alto-falante ou mexe em volume, e todo efeito sai pelo caminho fixo (mestre → limitador). O volume de verdade se mede na cena `som-volume`. |
| `digitais.mjs` | Impressões digitais com tudo fixo: `resumo` (100 partidas no motor) e `resumoRun` (runs inteiras com resultados e escolhas fixos: mesas montadas, ofertas, relíquias, recorde). Numa reorganização, os dois têm de ficar iguais. A `simular.mjs` não serve para isso: ela mede balanço, e o resultado muda sempre que a IA ou as regras mudam. |
| `modos.mjs` | Os modos são perfis (`js/nucleo/escalada/run/modos.js`): todo perfil diz todo sistema, os valores existem, o "onde" de cada sistema existe, o 1º modo está pronto e nenhum arquivo de `js/` decide pelo nome do modo. |
| `balanco.mjs` | O valor de cada melhoria e nível: `node tests/node/balanco.mjs [n=1500] [partida=7]` (`SIM_MODO=encosta` inclui o andar 2; `SIM_IDS=eco,xeque`). As mesmas n partidas em cada condição (mesmas cartas e mesmo sorteio dos bots); imprime o delta e a margem pareada e grava a coleta (`docs/simulacao/balanco/` e `dados/`). Alvos na seção 12 da spec. |
| `simular.mjs` | Runs inteiras do Escalada só com bots, repartidas em processos, para balanceamento: `node tests/node/simular.mjs [runs] [limite]` (`SIM_MODO`, `SIM_CONSTRUTOR`). O simulador é um só, `tests/simulador.js` (partida só de bots, run inteira, balanço de um item), o mesmo que se importa no navegador. O sorteio dos bots recomeça com a semente de cada run: com o mesmo código, a mesma simulação dá o mesmo resultado. **Coleta de dados:** cada simulação grava um registro por partida em `docs/simulacao/dados/` e uma linha em `docs/simulacao/registro.md` (`SIM_ETIQUETA="o que se testa"`; `SIM_COLETAR=0` desliga). Analise os dados só por script. Veja `docs/simulacao/README.md`. |

### Testar uma mudança pequena na bancada

Para conferir uma mudança da tela ou da sessão sem abrir o navegador, escreva um caso em
`tests/node/cenarios/` (ou rode um arquivo solto):

```js
import { criarBancada } from './tests/node/bancada.mjs';
const b = await criarBancada();              // { busca: '?sala=XKR7W', armazenado: {...}, semente }
await b.mesaLocal();                         // botão "Jogar contra bots"
await b.trocarEProntos();                    // botão Pronto e espera os bots
await b.esperarMinhaVez();
b.tocar(b.cartaJogavel()); b.jogar();        // toque na carta e botão Jogar (true = a mesa mudou)
b.ler('G'); b.papel(); b.avisosDeJogada;     // estado, papel do aparelho e avisos da tela
```

Consultas de verdade (o `querySelector` do jogo, na bancada, nunca devolve `null`): `achar(sel)`, `acharTodos(sel)`,
`comTexto(sel, /texto/)`, `texto(el)`. Cenas prontas: `b.cena('nome')` (veja "Cenas" abaixo).
Outros ajudantes: `falharEntrada(codigo)`, `abrirConvite()`, `partidaEscalada({ partida, build, reliquias })`,
`clicar(id)`, `el(id)`, `avancar(ms)`, `ler(codigo)` (lê ou executa no escopo do jogo); `criarRede()` + `avancarJuntos([host, conv], ms)` para
uma sala com duas abas. O sorteio é fixo: a mesma semente repete a partida.
Fica de fora: o desenho (`Mesa`, Preact), o som e as medidas da tela (isso continua nos testes do navegador).

## Cenas (reproduzir um relato)

`tests/cenas.js` monta, num passo, uma situação da mesa e diz o que conferir. Rode o jogo com
`python3 tests/ferramentas/servidor.py` (sem cache) e abra:

- `http://localhost:8765/?cena=nome`: uma cena, com um selo embaixo que diz se passou e por quê (também em `window.CENA`). Funciona no celular pela rede e no beta; nunca na oficial.
- `http://localhost:8765/tests/cenas.html`: o painel roda todas em 7 tamanhos de tela: iPhone em pé e deitado, iPhone com as barras do Safari (390×664), iPhone SE com as barras (375×553), Android com as barras do Chrome (412×732) e tablet. `?cenas=a,b` e `?telas=384x740` escolhem quais. O resultado fica em `window.PAINEL`.

Toda cena confere também que nenhuma tela mostra "null", "undefined" ou "NaN".
**No motor do Safari (WebKit), sem iPhone:** `sh tests/ferramentas/webkit/webkit-cenas.sh` roda todas as cenas no
WebKit com perfis de iPhone (SE, 13, 15 Pro Max e 13 deitado; o tamanho visível já desconta as barras do Safari),
dentro do container oficial do Playwright (Docker), sem instalar nada no sistema. Pega diferenças de layout, CSS e
JavaScript do Safari que o Chrome não mostra; capturas em `tests/ferramentas/webkit/resultados/`. Não pega o áudio
do iOS nem as barras mudando de tamanho. Primeira vez: `(cd tests/ferramentas/webkit && npm install)` e
`docker pull mcr.microsoft.com/playwright:v1.65.2-noble`. Só alguns: `sh tests/ferramentas/webkit/webkit-cenas.sh troca-mao,resumo`;
outro perfil: `PERFIS="iPhone 13" sh …`.

**Os testes de design de uma vez, locais e com saída curta:** `sh tests/ferramentas/webkit/design.sh` roda, no
mesmo container, as cenas (iPhone 13 e SE), o `layout-test.js` (`__lobby` e `__run` em 8 tamanhos, de 320 a 1440 px)
e a regressão visual (`Regressao.compare()` em 390×844 e 844×390). Sobe o servidor local se a porta 8765 estiver
livre. Imprime só as falhas (com o caminho da captura) e uma linha de resumo; cerca de 4 a 5 minutos. É o caminho
padrão para conferir uma mudança de tela sem abrir o navegador do painel (economiza tokens: nenhuma captura entra
na conversa, a não ser a que você abrir de propósito). Partes: `design.sh cenas|layout|regressao`; só algumas
cenas: `CENAS=oferta-camadas,arvores`; foto de uma cena que passou: `FOTOS=oferta-camadas` (o caminho sai na
saída com `VERBOSO=1`); outro motor: `MOTOR=chromium`.

O passo a passo (vídeo → quadros → cena → teste) está em `guias/reproduzir-relato.md`. Quadros de um vídeo:
`sh tests/ferramentas/quadros.sh VIDEO saida [início duração]`.

| Cena | O que reproduz |
|---|---|
| `troca-mao` | troca antes da partida com a carta do meio da mão escolhida: toda carta da mesa recebe o toque |
| `troca-escalada` | troca na Escalada com 3 escudos e 5 cartas na mão: mesa e mão não se cobrem, nem em tela baixa |
| `troca-mao-cheia` | a mesma troca com 6 cartas na mão |
| `leque-selecionada` | sua vez, leque de 3 cartas, a do meio selecionada |
| `flip-leque-fileira` | FLIP: a mão passa de leque para fileira e volta animando (Web Animations), e a transição do CSS volta depois |
| `flip-mesa-troca` | FLIP: ao sair da troca, as cartas da mesa crescem animando |
| `fileira-selecionada` | mão em fileira (11 cartas): a selecionada não cobre a da direita |
| `resumo` | resumo da mão (11 cartas): o tamanho das cartas fica estável |
| `resumo-sem-grade` | o mesmo resumo desenhado sem a grade (como o Safari do iPhone pode fazer) |
| `escalada-estados` | Escalada: Gelado e 2 escudos junto da mão, no leque e no resumo |
| `mesa-estados-leque` | Escalada: Gelado, 2 escudos e um truque no leque; as cartas da mesa do mesmo tamanho de quando não há efeito |
| `chip-mao` | Escalada: partida 27 e mão de 5. Em celular estreito (320 e 360 px), o chip das vidas não espreme o título da vez (mínimo 96 px) |
| `fechada-escudo` | Escalada: virar a fechada pergunta antes de gastar o Escudo |
| `recolher-troco` | Escalada (Encosta): pegar o monte com o Troco pergunta se usa ou guarda |
| `recolher-revide` | Escalada: Revide I. Pegar o monte pergunta se usa ou guarda o Revide; guardar passa a vez e não gasta |
| `recolher-revide-usar` | Escalada: Revide I. Usar o Revide ao pegar o monte: você joga em seguida |
| `jogada-presente` | Escalada (Encosta): jogar um par com a Avalanche pergunta se usa ou guarda o Presente |
| `jogada-mao-enxuta` | Escalada (Encosta): jogar um par com 6 cartas e a Mão Enxuta pergunta se passa o monte |
| `mesa-travada` | Ciclo sem fim: as mesmas cartas rodando avisam, na jogada antes, que a próxima recolhida queima o monte |
| `oferta` | Escalada: oferta de melhoria; tocar só marca, Confirmar embaixo, melhorias ativas à vista |
| `poderes-apagados` | Padrão dos botões de poder: fora da vez, esmaecidos e sem toque; na vez, o que vale volta ao normal |
| `mesa-coroa` | Coroa Gelada como botão acima da mão: tocar arma (acende), tocar de novo guarda |
| `oferta-selos` | Selos Abre, Rumo a e andar 2 com balão: o que o Lendário ou Duo faz e pede; tocar no selo não marca a opção |
| `oferta-calice` | Mesa do Cálice: marcar uma melhoria mostra qual sobe junto (linha e selo); Confirmar sobe as duas |
| `run-inicio` | Escalada: tela da run antes da 1ª partida, sem melhorias (não pode aparecer "null"), com o convite opcional (árvores e dicas) que aparece no início de toda run |
| `arvores` | Escalada: as árvores de poderes abertas pelo convite, com 2 melhorias: 4 árvores e os Duos (trancados na Trilha), as suas marcadas, tudo dentro da folha, e o Fechar recebe o toque |
| `arvores-encosta` | B1 (perfil da Encosta numa run de teste): afinidade dos 4 naipes (a de ♠ ativa), os 6 Duos, itens trancados mostrando do que precisam, tudo dentro da folha |
| `oferta-lendario` | B1: oferta com um Lendário, um Duo e uma do andar 2; os especiais mostram "Você cumpriu: ..." |
| `oferta-camadas` | Cartão da oferta em 3 camadas: naipe, nome e pontos de nível; selos Nova/Sobe/Abre; o novo em dourado; "Como funcionam" abre os detalhes; a pílula da opção marcada acende |
| `mesa-atalho` | B1: Atalho com a mão vazia e baralho: Comprar no lugar da mão, as abertas valem, e Comprar completa a mão sem passar a vez |
| `mesa-atalho-1-carta` | Atalho com 1 carta na mão que não serve: Pegar o monte oferece comprar no lugar, e a vez continua |
| `mesa-ladrao` | B1: Mão do Ladrão como botão acima da mão, com os 2 passos (pegar o 10 da mesa de um bot, dar uma carta); a vez continua |
| `troca-ousada` | B1: Troca Ousada na preparação, pelo botão acima da mão: a carta da mão vai para a 2ª fechada (conhecida) |
| `mesa-vulneravel` | B1: bot Gelado e Desfalcado com o ícone do Vulnerável e as 2 cartas que o Interrogatório mostra, dentro do assento; tocar no assento explica os estados |
| `foco-janelas` | Teclado (só no navegador): painel, confirmação e escolha de poder recebem o foco, fecham no Esc e o devolvem; jogar uma carta mantém o foco na mesa |
| `oferta-primeira` | Escalada: a 1ª oferta, sem melhorias ainda (não pode aparecer "null") |
| (todas) | Toda cena com a mesa confere também: a faixa de avisos não cobre o monte, as cartas da mão cabem na sua área (na altura; a parte que rola conta só o que está à vista) e as cartas da mesa não cobrem o botão "+ iguais" |
| `som-volume` | Som: no próprio aparelho, o botão "Medir o som" mede cada efeito antes e depois de 400 sons seguidos (não sai som); mostra se o volume caiu e a diferença entre os efeitos |
| `folha-poderes` | Escalada: aba Poderes como folha; a alça recebe o toque para arrastar |
| `passar-depois-do-2` | Sempre há escolha: na mesa comum, depois do 2 o botão vira "Passar a vez", e passar entrega a vez |
| `pergunta-nove` | Sempre há escolha: o 9 com o Nove Ardente I pergunta "usar ou guardar"; guardar joga sem queimar e sem gastar o uso |
| `portas` | B2: a escolha da próxima mesa na Encosta (3 antes do boss: naipe, Cálice e Elite); tocar marca, "Ir para" confirma e a tela da run mostra a mesa escolhida |
| `portas-naipe` | Escalada (Encosta): a mesa de um naipe mostra o tema, as melhorias que podem sair e a afinidade; tocar na afinidade explica sem escolher a mesa |
| `portas-calice-iii` | Encosta: todas as melhorias no III. A Mesa do Cálice avisa que oferece outras melhorias (a de baixo entra junto); a sua build aparece embaixo das mesas |
| `mesa-boss-intencao` | B3: partida de boss da Encosta (Rainha do Gelo) com a contagem da intenção no assento dele |
| `oferta-pacto` | B3: relíquias depois do boss com um Pacto (borda de brasa, o ganho e o preço) |
| `mesa-truques` | B3: truques como botões no começo da faixa dos seus efeitos (fora do menu ⋯): o Fósforo queima o monte e a vez continua; a Lixa pergunta qual carta |
| `arvores-filtro` | Proposta 6: filtros Minhas / Posso pegar / Todas nas árvores; o "?" abre a explicação; o pré-requisito é um botão que leva até a melhoria |
| `objetivo-oferta` | Proposta 4: com um Lendário fixado, a oferta que leva até ele ganha o selo "Objetivo" e a linha diz quanto falta |
| `objetivo-arvores` | Proposta 4: fixar e desfazer o objetivo pelas árvores |
| `build-painel` | Proposta 5: build com pontos de nível e afinidade por naipe; tocar numa melhoria ou relíquia abre a ficha curta, tocar de novo fecha |
| `palavras-chave` | Proposta 7: Marcado, Gelado e queima com cor e ícone na oferta; o "Como funcionam" traz o glossário delas; tocar dentro do cartão não abre balão |
| `palavras-chave-balao` | Proposta 7: nas árvores, tocar numa palavra-chave abre o balão com a explicação, dentro da tela; o glossário completo fica no fim da folha |
| `inicio-encosta` | B3: o início com a Encosta escolhida (Apostador e melhoria inicial); começar com Seu Amparo cria a run com 4 vidas |
| `mapa-cume` | Cume (protótipo): o mapa do ciclo, do começo, com mapa fixo; anda até o boss, "Enfrentar" recomeça; não toca na run salva |
| `mapa-cume-meio` | Cume (protótipo): o mapa no meio do ciclo: caminho feito, pontos livres e os que ficaram de fora |
| `mesa-elite` | B2: partida com a elite (O Agiota): a contagem da intenção no assento dela, dentro do assento |
| `poderes-uso-extra` | B1: a aba Poderes diz de onde vem o +1 uso ("O Catalisador e a afinidade de ♠ dão +2 usos.") |

## Testes no navegador

| Arquivo | Para que serve |
|---|---|
| `sim-harness.js` | Roda partidas só entre bots, sem tela e sem som, e confere se nenhuma carta some ou duplica. Use numa aba do jogo (não na que você usa para jogar). |
| `layout-test.js` | Confere em vários tamanhos de tela se algo fica cortado, sobreposto ou fora da tela: `await __run()` (mesa, incluindo texto ≥ 11 px e botões ≥ 44 px, com o menu ⋯ aberto; com o celular deitado — a partir de 640 px de largura — confere a coluna da mão ao lado do feltro) e `await __lobby()` (telas de entrada: Início, Convite, Sala, Placar, Ajustes; inclui alvos de toque ≥ 44 px). `await __shift(20000)` joga uma partida automática e lista o que mudou de lugar durante ela (o esperado na mesa nova é nada mudar de lugar: `{}`). Desliga a gravação no armazenamento do navegador da aba e as animações dela (`sem-animacao.css`: mede a mesa parada). Vale rodar nos dois visuais (`Aparencia.set('visual', 'taverna' | 'classic')`) e com a aparência trocada (4 cores, painel, mão à esquerda). Na mesa nova confere também: adversários numa fileira, regra e narração dentro do feltro, leque dentro da sua área e trocar leque/resumo sem mexer na mesa. |
| `regressao.js` | Regressão visual da mesa: mede o lugar de cada bloco (painel, adversários, mesa, sua área, botões, reações) e compara com `referencia-mesa.json`. Com `layout-test.js` carregado: `await Regressao.compare()` (`[]` = igual à referência no tamanho de tela atual) e `await Regressao.capture()` (medidas atuais, para atualizar a referência de propósito). |
| `estilo.html` | Página de referência do sistema visual (cores com contraste medido, texto, espaço, molas, botões, cartas, vidro, ícones, mapa de som e vibração): `http://localhost:8765/tests/estilo.html`. Os botões do topo trocam a aparência só na página. |
| `make-icons.py` | Gera os ícones PNG do app (`icons/`) sem bibliotecas externas: `py tests/make-icons.py`. O mesmo desenho está em `icons/icon.svg`. |
| `security-check.js` | Age como um aparelho estranho contra uma sala aberta: versão antiga, mensagem sem entrar, id inválido e excesso de mensagens. |
| `replay.js` | Reproduz uma partida a partir do log (semente + ações) e confere a distribuição, as impressões digitais da mesa, cada jogada e o final. |
| `core-diff.js` | Joga partidas pelo fluxo do jogo e repete cada ação direto no motor de regras (`js/nucleo/motor.js`), comparando a mesa inteira e tudo o que acontece em volta (log, sons, animações, reações, fim). Também grava partidas de referência para conferir trocas futuras do motor. |
| `escalada-motor.js` | Modo Escalada no motor: mesas montadas para o tamanho da mão (T de 1 a 6), cada estado (Marcado, Gelado, Desfalcado, Sobrecarregado), a cópia para simulação, cada uma das 15 melhorias do andar 1 em cada nível (com Eco, Xeque e Revide), as relíquias de boss, os traços, a regra fixa de cada boss e a IA com tudo isso (`EscaladaMotor.run()`); e partidas só de bots com T, estados, melhorias, relíquias e bosses sorteados, conferindo que nenhuma jogada da IA é recusada e nenhuma carta some ou duplica (`EscaladaMotor.fuzz({ partidas: 300 })`). |
| `escalada-arvores.js` | As árvores completas (B1): cada efeito do andar 2, dos Lendários, dos Duos e da afinidade numa mesa montada (reaproveita a mesa de `escalada-motor.js`, que precisa vir antes), os pré-requisitos, as vidas da run e a oferta com Lendários, Duos e proteção contra azar (`EscaladaArvores.run()`); o fuzz com esses poderes é `EscaladaMotor.fuzz({ comArvores: true })`. |
| `escalada-encosta.js` | A etapa B3 (Modo II): a intenção de cada boss (contagem, efeito, só no modo que a tem), os Pactos, os truques e os Apostadores (`EscaladaEncosta.run()`). |
| `escalada-portas.js` | As portas e as elites (B2): o sorteio das mesas (nunca iguais, 3 antes do boss, pesos, Fôlego, Cálice, Elite a partir da 6 e nunca duas seguidas), a recompensa de cada porta, a elite na mesa e as 4 habilidades com a contagem (`EscaladaPortas.run()`); o fuzz é `EscaladaMotor.fuzz({ comArvores: true, comElites: true })`. |
| `escalada-run.js` | A run do modo Escalada (`js/nucleo/escalada/run.js`): curva dos inimigos (nunca 1 contra 1), montagem de cada partida, vidas, pontos, boss repetido, sorteio de 10.000 ofertas comparado com a tabela da spec, relíquias depois do boss, recorde e modos liberados (`EscaladaRun.run()`). As runs inteiras só de bots ficam no simulador único, `tests/simulador.js`. |
| `escalada-catalogo.js` | Compara o registro de `js/nucleo/modificadores.js` (estados, melhorias, Duos, relíquias, Pactos, traços e bosses) com as tabelas da spec do Escalada (`await EscaladaCatalogo.run()`). A spec fica em `docs/`, um repositório privado que só existe no computador de quem desenvolve, então este teste roda só no servidor local. |

## Motor de regras

As regras moram só em `js/nucleo/motor.js` (sem tela, som, rede ou relógio). Cada ação muda a mesa e
devolve uma lista de eventos; o jogo (`js/jogo/40-partida.js`) transforma os eventos em tela, som, log e rede.

```js
// numa aba de http://localhost:8765/ (não a que você usa para jogar)
const s = document.createElement('script'); s.src = 'tests/core-diff.js'; document.head.appendChild(s);
await CoreDiff.run({ matches: 20 });     // { partidas, acoes, falhas: 0, ... }
CoreDiff.start({ matches: 200 }); CoreDiff.progress   // rodada longa em segundo plano

// Antes de mexer no motor: grave partidas de referência (banco só de teste no navegador)
await CoreDiff.golden({ matches: 40 });
// Depois da mudança, numa aba nova, reproduza todas com o motor novo:
const r = document.createElement('script'); r.src = 'tests/replay.js'; document.head.appendChild(r);
(await Replay.all({ matches: await CoreDiff.loadGolden() })).filter(x => !x.ok)   // [] = nada mudou
await CoreDiff.dropGolden();             // apaga o banco de teste
```

## Replay

O log de cada partida (a partir da build 2026-11-10.3) guarda, só no aparelho do host,
a semente do embaralhamento e a lista de ações aplicadas (de todos: você, convidados e bots).

```js
// numa aba de http://localhost:8765/ (o replay troca o estado da aba; recarregue depois)
const s = document.createElement('script'); s.src = 'tests/replay.js'; document.head.appendChild(s);
await Replay.fromSaved();            // última partida deste navegador
await Replay.run(logExportado);      // JSON do botão "Baixar Log" (última partida)
await Replay.all(logExportado);      // todas as partidas do log
```

`ok: true` = a partida reproduzida bateu em tudo. Partidas interrompidas no meio
aparecem com "o log não tem o final", mas as conferências até ali continuam valendo.

## Onde o log fica

Desde a build 2026-11-10.7 os logs (partidas e conexão) ficam no IndexedDB do navegador
(banco `shithead-logs`): uma chave por partida, gravada em segundo plano. O log antigo do
localStorage é migrado na primeira abertura. Se o navegador recusar o IndexedDB (modo
privado), o jogo volta a gravar no localStorage. Para testar essa reserva:
`localStorage.sh_debug_noidb = '1'` e recarregue (apague a chave depois).

`sim-harness.js` e `core-diff.js` desligam a gravação dos logs na aba (`LogDB.off()`).
`Replay.fromSaved()` espera o log carregar do banco.

## Retomada do host

O host grava a partida em andamento (`sh_host_resume`, 30 min). Para testar à mão:
1. Numa aba, crie a sala e entre com outra aba pelo link; comece a partida.
2. Recarregue a aba do host no meio da partida: o convidado mostra "esperando o host voltar".
3. No host, toque em "Retomar partida": a mesma sala reabre (se o servidor ainda segurar o
   código, o host tenta de novo em 3, 5, 10... s) e o convidado volta para o próprio lugar.
4. No fim, `Replay.fromSaved()` no host deve dar `ok: true` (o log continua na mesma partida).

## Cronômetro

Só o host mede o tempo (`G.turnEndsAt`); os convidados recebem quanto falta (`turnMsLeft`) a cada
atualização da mesa. Para testar à mão: na personalização das regras, escolha 15 s e o que acontece
no fim (bot joga, recolhe o monte ou só aviso); comece uma partida e não toque em nada.
1. Na troca, aos 15 s quem não tocou em Pronto fica pronto (no modo "só aviso", nada acontece).
2. Na sua vez, aos 15 s a jogada é feita sozinha: a faixa mostra "⏰ Tempo esgotado!" e o histórico
   (menu ⋯ → Jogadas) marca "(tempo esgotado)". Com um convidado, quem joga por ele é o host.
3. Jogar antes do fim zera o relógio; simulação e tutorial não têm cronômetro.

## Quedas e host fora do app

Para testar com duas abas no mesmo computador, abra o host em `http://localhost:8765/` e o
convidado em `http://127.0.0.1:8765/`. São origens diferentes, então cada aba tem o próprio
aparelho (`sh_device_id`).

**Convidado cai** (regra da mesa "Quando alguém cai da conexão", build 2026-11-11.1):
1. Com "Um bot joga por ele até voltar", feche a aba do convidado no meio da partida. Um bot assume o lugar
   na hora. Reabra pelo link: ele volta ao mesmo lugar e o bot sai.
2. Com "A mesa espera ele voltar (até 3 min)", a vez dele fica parada com "caiu · esperando". Se ele não voltar
   em 3 min, o bot assume. Quem é removido pelo host sempre ganha bot.
3. Se ele voltar ainda na troca de cartas, pode trocar de novo (ação `UNREADY_RETURN`).

**Host sai do app** (build 2026-11-30.2). Para imitar o app em segundo plano, trave a aba do host
por alguns segundos rodando no console dela:
`setTimeout(() => { const t = Date.now(); while (Date.now() - t < 15000) {} }, 500)`.
1. Na vez do convidado, toque numa carta e em Jogar. O botão vira "Enviando..." e a mão trava:
   tocar em outra carta mostra "Enviando sua jogada...".
2. Depois de 6 s sem sinal do host, aparece a faixa "O host saiu do jogo por um instante" e os
   botões ficam travados (eventos `host_away` / `host_back` no log de conexão).
3. Quando o host volta, vale a carta que foi enviada, e a seleção é limpa quando a vez passa.
4. Com cronômetro, se o tempo estourou com o host parado, ele dá 4 s de folga antes de o bot
   jogar (evento `timer_grace` no log do host).
5. Uma jogada feita sobre uma mesa que já mudou é recusada (evento `stale_action` no host) e o
   convidado vê "A mesa mudou antes da sua jogada chegar". Este caso ainda não foi provocado em
   teste: depende de o cronômetro do host disparar antes de a jogada chegar.

## Simulação

```js
// numa aba de http://localhost:8765/
const s = document.createElement('script'); s.src = 'tests/sim-harness.js'; document.head.appendChild(s);
// depois:
SimHarness.start([{ name: '4j_2bar', n: 4, r: { decks: 2, jokers: 2 }, tags: {} }], 3, 3000);
SimHarness.status();   // n=… done=… stuck=… viol=…
```

## Segurança

1. Numa aba do jogo, crie uma sala (anote o código).
2. Noutra aba, abra `http://localhost:8765/tests/`, carregue `security-check.js` e rode
   `await SecurityCheck.run('CODIGO')`.
3. Esperado: `UPDATE_REQUIRED` nas versões erradas, nada no envio sem JOIN, `FECHADA`
   no id inválido e, no log do host, contadores `rate_limited_REACTION` e `rate_limited_RESYNC`.

Local e beta usam salas separadas das oficiais (prefixo `shithead-mobile-beta-sala-`).

## Escalada

O modo Escalada (só no beta, em construção) muda o motor apenas quando a partida
nasce com a configuração dele (`Core.deal({ ..., escalada })`). Numa mesa comum
nada muda: antes de mexer no motor, grave partidas de referência e reproduza depois
(veja "Motor de regras").

```js
// numa aba de http://localhost:8765/
const s = document.createElement('script'); s.src = 'tests/escalada-motor.js'; document.head.appendChild(s);
EscaladaMotor.run()                     // { ok: true, passou: N, falhas: [] }
EscaladaMotor.fuzz({ partidas: 300 })   // ok: true = nenhuma recusa, perda, duplicação ou partida sem fim
// O service worker guarda os arquivos: depois de mudar o motor, recarregue sem ele
// (DevTools → Application → Service workers → Unregister) para testar o código novo.

const c = document.createElement('script'); c.src = 'tests/escalada-catalogo.js'; document.head.appendChild(c);
await EscaladaCatalogo.run()            // ok: true = registro e spec iguais

const r = document.createElement('script'); r.src = 'tests/escalada-run.js'; document.head.appendChild(r);
EscaladaRun.run()                       // regras da run e sorteio de 10.000 ofertas

// O simulador único (tests/simulador.js), o mesmo do Node (node tests/node/simular.mjs):
const Sim = await import('/tests/simulador.js');
Sim.resumir(Sim.simularRuns({ runs: 20 }))   // runs inteiras só de bots ("você" é o bot construtor, Médio, pela tabela V)
Sim.simularRuns({ runs: 20, persona: 'hard', escolha: 'primeira' })   // outro construtor
Sim.balanco({ n: 200 })                       // [{ id: 'nove_ardente:2', venceu, primeiro, delta }, ...]
// balanco: delta = pontos percentuais de "não ser o último" a mais que a linha base,
// com as mesmas sementes. Alvos na seção 12 da spec (I de +2 a +5, II de +4 a +8, III de +6 a +12).
```

Uma run começa sempre igual a partir da semente: `Escalada.novaRun({ modo: 'trilha',
estilo: 'casa', regras, semente })`, e cada partida, oferta e sorteio de boss usa uma
sub-semente dela. A semente da run em andamento fica no `localStorage` (`escalada_run_v1_trilha`), e a da melhor run, no recorde (`escalada_meta_v1`).

As rodadas longas de balanceamento ficam mais rápidas no Node, com vários processos
em paralelo (cada um importa `js/nucleo/*.js` com `globalThis.window` definido). O
resultado de cada rodada vai para o diário (`docs/escalada-diario.md`).
