# Criar um boss, relíquia ou traço

**Arquivos, em ordem:**
1. A spec (`docs/modo-escalada-mvp.md`): a linha na tabela certa (relíquias, traços ou bosses).
2. `js/nucleo/escalada/catalogo.js`: `rel(...)` em `RELIQUIAS`, `traco(...)` em `TRACOS` ou `boss(...)` em `BOSSES`.
3. Boss: a regra fixa em `js/nucleo/escalada/bosses.js` (ex.: `dezSemPoder` do Coveiro) ou nos efeitos; a ordem em `BOSS_ORDEM` (`js/nucleo/escalada/run/inimigos.js`).
   Relíquia: o nível efetivo que ela dá em `bosses.js` (`nivelEfetivo`), ou o efeito próprio em `efeitos.js`, chamado por um gancho.
   Traço: o equivalente em melhoria (`igualA`) em `catalogo.js`; `modsDeTracos` em `bosses.js` faz o resto.
4. Textos: `js/nucleo/escalada/textos.js`.

**Não precisa ler:** o motor, as regras, a IA e `js/jogo/` (as regras dos bosses entram pelos ganchos).

**Testes:** `sh tests/node/tudo.sh`; `node tests/node/simular.mjs 64` para ver a taxa de vitória contra o boss. Diário.
