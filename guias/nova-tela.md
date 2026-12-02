# Criar ou mudar uma tela

**Telas de entrada** (Início, Convite, Sala, Placar, Ajustes, Escalada, Run): uma vista por vez dentro de `#screen-lobby`.
1. `index.html`: a `<section class="lobby-view" data-view="nome">`.
2. `js/jogo/80-telas.js`: o nome em `LOBBY_VIEWS` e o que desenhar ao abrir (`showView`).
3. Botões: `js/jogo/90-eventos.js` (ou o arquivo do assunto, como `81-regras-ui.js`, `82-paineis.js`).
4. Estilo: `css/telas.css` (e `css/taverna.css` para o visual padrão).

**Mesa (partida):** o cálculo em `js/jogo/60-desenho.js` (`renderGame`) e as peças em `js/mesa/componentes.js` (veja o fluxograma 7 de `ARQUITETURA.md`).
**Escalada:** `js/escalada-ui/telas.js` (`render`), com os ajudantes de `base.js` (`el`, `botao`, `icone`).

**Não precisa ler:** o núcleo, a IA, a rede.

**Testes:** `sh tests/node/tudo.sh` (carga e cenários pegam ouvinte quebrado); no navegador, `Regressao.compare()` em 390×844 e 844×390 (veja `tests/README.md`). CSS só com `setProperty` (a página tem CSP sem `style` inline).
