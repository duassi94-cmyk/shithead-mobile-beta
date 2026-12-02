# Criar um arquivo de script do jogo

**Script clássico** (tela, em `js/jogo/` ou `js/escalada-ui/`):
1. Comece com `'use strict';` e o cabeçalho: o que faz, "Onde mexer" e o lembrete de que divide o escopo global.
2. Ponha o caminho em `js/arquivos.js`, na posição certa: ao carregar, o arquivo só pode usar o que os anteriores definiram (funções chamadas mais tarde podem vir de qualquer arquivo).
3. Acrescente a caixa no fluxograma 1 de `ARQUITETURA.md` e a linha no "Mapa do código" do `README.md`.
4. Ao publicar: suba o `CACHE_NAME` do `sw.js` (veja `publicar.md`).

**Módulo ES** (núcleo, serviços, Escalada):
1. Importe só com caminho relativo (`./x.js`), sem import map (Safari do iOS 15.4+).
2. Ponha o caminho na lista `ASSETS` do `sw.js` (o modo offline).
3. Se a tela precisa dele: publique em `window` pela `js/ponte.js`; e a bancada (`tests/node/bancada.mjs`) também precisa recebê-lo.

**Testes:** `carga.mjs` (ordem), `modulos.mjs` (tudo no cache offline), `estado.mjs` (variáveis da sessão), `docs.mjs` (cabeçalho e citações).
