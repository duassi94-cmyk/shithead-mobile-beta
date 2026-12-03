# Criar ou mudar um poder (melhoria) da Escalada

**Arquivos, em ordem:**
1. A spec (`docs/modo-escalada-mvp.md`, privado): a linha do poder na seção 5. `tests/node/catalogo.mjs` compara a spec com o código.
2. `js/nucleo/escalada/catalogo.js`: o poder em `MELHORIAS`, com `m(id, naipe, andar, nome, [textos dos níveis], etapa, precisa, peso)`. Enquanto estiver em teste, use `EXPERIMENTAIS`.
3. `js/nucleo/escalada/textos.js`: a explicação em `AJUDA[id]` (oferta, aba Poderes, "Como funciona cada poder").
4. **Tudo o que o poder faz fica num lugar só:** `js/nucleo/escalada/poderes/<naipe>.js` (relíquias em `reliquias.js`), um objeto
   `{ id, momentos: { … } }` com os momentos da partida em que ele age. A lista dos momentos, com o que cada um recebe e devolve,
   está em `MOMENTOS` de `poderes/registro.js`. Ali entram também:
   - a regra (`queimaAoJogar`, `aoRecolher`, `fechadaInvalida`…) e a preferência da IA (`iaOpcoesJogada`, `queimaComoDez`…);
   - **o botão na mesa**: `opcoesRecolher` (escolha ao pegar o monte) e `pedidosNoMenu` (menu ⋯, armado para a próxima jogada).
     A frase do botão vai em `BOTOES` de `textos.js`; a tela (`js/escalada-ui/mesa.js`) só desenha o que os poderes devolvem;
   - o aviso para a tela (animação): um evento `efeito` (ajudante `efeito(E, player, id)` de `jogador.js`). Se o poder queima
     cartas, diga de onde: `{ cards, queima: 'monte' }` ou `{ card, queima: 'mao' }`.
   - Poder com limite por partida: `LIMITE_USOS` em `jogador.js` (o +1 uso do Catalisador e a aba Poderes já seguem sozinhos).
   - Momento novo: uma linha em `MOMENTOS` (com comentário) e quem o percorre em `efeitos.js`. Ponto de encaixe novo no motor:
     um gancho novo em `ganchos.js` (versão `ESCALADA` + `NEUTRO` + comentário de uma linha) e a linha na tabela de `ARQUITETURA.md`.
5. A tela não muda: a aba Poderes (`js/escalada-ui/poderes.js`) lista pelo catálogo, e o ícone 🔥 da carta pergunta pelos ganchos.

**Não precisa ler:** `js/nucleo/motor.js`, `js/nucleo/regras.js` e `js/bots/ia.js` (salvo para um gancho novo), nada de `js/jogo/`
nem de `js/escalada-ui/` (`tests/node/poderes.mjs` trava a tela que cita poder pelo nome).

**Testes:** `sh tests/node/tudo.sh` (motor, run, catálogo, ganchos, poderes). Um caso do poder em `tests/escalada-motor.js` (roda também no Node por `motor.mjs`).
Para o balanceamento: `node tests/node/simular.mjs 64`. Anote no diário (`docs/escalada-diario.md`).
