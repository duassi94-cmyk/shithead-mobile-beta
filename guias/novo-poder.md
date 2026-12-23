# Criar ou mudar um poder (melhoria, Lendário, Duo) da Escalada

**Arquivos, em ordem:**
1. A spec (`docs/modo-escalada-mvp.md`, privado): a linha do poder na seção 5. `tests/node/catalogo.mjs` compara a spec com o código.
2. `js/nucleo/escalada/catalogo.js`: o poder em `MELHORIAS`, com `m(id, naipe, andar, nome, [textos dos níveis], etapa, precisa, peso)` (andar 3 = Lendário), ou em `DUOS`. Enquanto estiver em teste, use `EXPERIMENTAIS`.
   - Lendário e Duo: os pré-requisitos em `REQUISITOS` (grupos de opções: `'id'`, `'id:2'` ou um naipe `'♠'`). Quem lê é `arvores.js` (oferta e árvores); o andar 2 abre sozinho com uma do andar 1 do naipe.
3. `js/nucleo/escalada/textos.js`: a explicação em `AJUDA[id]` (oferta, aba Poderes, "Como funciona cada poder"), e o texto completo de cada nível em `AJUDA[id].niveis` (sem "como no nível I"; `textos.mjs` confere). Depois, `node docs/ferramentas/textos.mjs` atualiza o documento de revisão.
4. **Tudo o que o poder faz fica num lugar só:** `js/nucleo/escalada/poderes/<naipe>.js` (relíquias em `reliquias.js`), um objeto
   `{ id, momentos: { … } }` com os momentos da partida em que ele age. A lista dos momentos, com o que cada um recebe e devolve,
   está em `MOMENTOS` de `poderes/registro.js`. Ali entram também:
   - a regra (`queimaAoJogar`, `aoRecolher`, `fechadaInvalida`…) e a preferência da IA (`iaOpcoesJogada`, `queimaComoDez`…);
   - **o botão na mesa**: `opcoesRecolher` (escolha ao pegar o monte), `pedidosNoMenu` (menu ⋯, armado para a próxima jogada) e
     `botoesNaVez` (menu ⋯, uma ação própria agora: na sua vez ou na preparação). A frase vai em `BOTOES` de `textos.js`; a tela
     (`js/escalada-ui/mesa.js`) só desenha o que os poderes devolvem;
   - **ação própria do poder** (ex.: Troca Ousada `SWAP_CLOSED`, Mão do Ladrão `THIEF_SWAP`, Atalho `ATALHO_COMPRAR`): o momento `acao`
     resolve a ação inteira (`{ ok, events }`; `null` se o tipo não é dele) e o botão em `botoesNaVez` traz `passos`
     (`[{ titulo, opcoes: [{ txt, campos }] }]`): a tela mostra cada passo na escolha rápida e junta os `campos` à ação. Se a vez
     continua, ponha `{ type: 'turnAdvanced', fx: null }` nos eventos (a tela redesenha e chama o bot). A IA usa
     `iaPreparacao`, `iaAntesDeJogar` ou `iaSemJogada`, e o replay grava os campos da ação sozinho;
   - **escolha sem segredo** (qual carta queimar ou dar): automática, as mais baixas (`queimarDaMao` em `jogador.js`), sem perguntar;
   - **nunca a última carta**: um poder que queima ou entrega cartas deixa sempre pelo menos 1 (escapar fica para uma jogada). Use
     `queimarDaMao` ou `tirarMenorCarta`; se mexer direto nas abertas ou fechadas, confira o total antes (Cinzas III, 2026-12-23);
   - **sempre há escolha** (regra do Eduardo, 2026-12-06; spec 1.1): um poder com uso limitado nunca gasta o uso sozinho. A pessoa decide
     usar por um botão, um pedido no menu ⋯, uma opção no recolher ou na fechada, ou uma pergunta na jogada (momento `perguntasNaJogada`;
     a resposta "guardar" chega em `ctx.guardar`, como no Nove Ardente). Todo "joga de novo" já deixa passar a vez (o motor marca
     `S.vezExtra`); quem dá a vez extra e gasta um uso só gasta se ela não for passada (momentos `aoFimDaVez` e `aoPassar`, como no Revide);
   - o aviso para a tela (animação): um evento `efeito` (ajudante `efeito(E, player, id)` de `jogador.js`). Se o poder queima
     cartas, diga de onde: `{ cards, queima: 'monte' }` ou `{ card, queima: 'mao' }`.
   - Poder com limite por partida: `LIMITE_USOS` em `jogador.js` (o +1 uso do Catalisador e da afinidade de ♠ e a aba Poderes já seguem sozinhos).
   - Elite (habilidade com contagem regressiva, "⏳3"): `criarElite(id, disparar, momentos)` em `poderes/elites.js`; o texto em `ELITES`
     do catálogo (`intencao: { cada, nome, texto }`) e a explicação em `AJUDA`. A tela já mostra a contagem no assento.
   - Momento novo: uma linha em `MOMENTOS` (com comentário) e quem o percorre em `efeitos.js`. Ponto de encaixe novo no motor:
     um gancho novo em `ganchos.js` (versão `ESCALADA` + `NEUTRO` + comentário de uma linha) e a linha na tabela de `ARQUITETURA.md`.
5. A tela não muda: a aba Poderes (`js/escalada-ui/poderes.js`) lista pelo catálogo, e o ícone 🔥 da carta pergunta pelos ganchos.

**Não precisa ler:** `js/nucleo/motor.js`, `js/nucleo/regras.js` e `js/bots/ia.js` (salvo para um gancho novo), nada de `js/jogo/`
nem de `js/escalada-ui/` (`tests/node/poderes.mjs` trava a tela que cita poder pelo nome).

**Testes:** `sh tests/node/tudo.sh` (motor, run, catálogo, ganchos, poderes). Um caso do poder em `tests/escalada-motor.js` (andar 1 e relíquias) ou em `tests/escalada-arvores.js` (andar 2, Lendários, Duos, afinidade), que rodam também no Node. O fuzz com o poder sorteado (`arvores.mjs`) pega laços sem fim e jogadas recusadas: rode-o sempre que o poder mexer em cartas de outro jogador.
Botão novo na mesa: uma cena em `tests/cenas.js` (ex.: `mesa-ladrao`) e o painel/WebKit.
Para o balanceamento: `node tests/node/simular.mjs 64`. Anote no diário (`docs/escalada-diario.md`).
