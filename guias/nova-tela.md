# Criar ou mudar uma tela

**Telas de entrada** (Início, Convite, Sala, Placar, Ajustes, Escalada, Run): uma vista por vez dentro de `#screen-lobby`.
1. `index.html`: a `<section class="lobby-view" data-view="nome">`.
2. `js/jogo/80-telas.js`: o nome em `LOBBY_VIEWS` e o que desenhar ao abrir (`showView`).
3. Botões: `js/jogo/90-eventos.js` (ou o arquivo do assunto, como `81-regras-ui.js`, `82-paineis.js`).
4. Estilo: `css/telas.css` (e `css/taverna.css` para o visual padrão).

**Mesa (partida):** o cálculo em `js/jogo/60-desenho.js` (`renderGame`) e as peças em `js/mesa/componentes.js` (veja o fluxograma 7 de `ARQUITETURA.md`).
**Escalada:** `js/escalada-ui/telas.js` (`render`), com os ajudantes de `base.js` (`el`, `botao`, `icone`).

**Não precisa ler:** o núcleo, a IA, a rede.

**Regras de layout** (as armadilhas por trás de cada uma: [armadilhas.md](armadilhas.md)):
- Tamanho que depende da altura vem do espaço que sobra de verdade (medido pelo pai), não de um número fixo: as barras do navegador comem ~180 px no celular. Exemplos: `tamanhoDaMao` e `layoutMesa` em `js/jogo/60-desenho.js`.
- Para destacar uma carta, use `transform`; `z-index` alto faz ela cobrir as vizinhas.
- Numa linha flex, o que tem tamanho fixo (cartas) não encolhe (`flex-shrink: 0`); quem cede é o texto.
- Telas da Escalada: filhos só por `el()` ou `anexar()` (`js/escalada-ui/base.js`); o `append` do navegador escreve "null".
- Estilo por CSS ou `el.style.setProperty` (CSP sem `style` inline). Nada de `color-mix()` (iOS 15.4).

**Foco (teclado e leitor de tela):** tudo por `js/jogo/08-foco.js`.
- Janela por cima: `role="dialog"`, `aria-modal="true"` e nome; ao abrir, `Foco.abrir(caixa, { foco, fechar })`; depois de esconder, `Foco.fechar(caixa)`. O Esc e o Tab ficam por conta dele.
- Pedaço que se refaz (`innerHTML`, `replaceChildren`): `const foco = Foco.marcar(pedaco)` antes e `Foco.repor(foco)` depois.
- Botão: 44 px de altura para tocar (`var(--tap)`); letra de 11 px ou mais; contraste 4,5:1.

**Testes:**
- `sh tests/node/tudo.sh` (a carga e os cenários pegam ouvinte quebrado).
- Uma cena em `tests/cenas.js` para a tela nova: conferir no painel `tests/cenas.html` (Chrome, 7 tamanhos) e no WebKit (`sh tests/ferramentas/webkit/webkit-cenas.sh`).
- Toda cena já confere: texto quebrado ("null"), aviso × monte, mão dentro da sua área e o botão "+ iguais".
