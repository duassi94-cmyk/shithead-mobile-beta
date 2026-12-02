# Criar ou mudar um poder (melhoria) da Escalada

**Arquivos, em ordem:**
1. A spec (`docs/modo-escalada-mvp.md`, privado): a linha do poder na seção 5. `tests/node/catalogo.mjs` compara a spec com o código.
2. `js/nucleo/escalada/catalogo.js`: o poder em `MELHORIAS`, com `m(id, naipe, andar, nome, [textos dos níveis], etapa, precisa, peso)`. Enquanto estiver em teste, use `EXPERIMENTAIS`.
3. `js/nucleo/escalada/textos.js`: a explicação em `AJUDA[id]` (oferta, aba Poderes, "Como funciona cada poder").
4. `js/nucleo/escalada/efeitos.js` (ou `estados.js`): o que o poder faz. Chame-o a partir de um gancho que já existe em `js/nucleo/escalada/ganchos.js` (tabela na seção 5 de `ARQUITETURA.md`).
   Para avisar a tela (animação), empurre um evento `efeito` (ajudante `efeito(E, player, id)` de `jogador.js`).
   - Poder com limite por partida: `LIMITE_USOS` em `jogador.js`.
   - Só se nenhum gancho servir: crie um gancho novo (versão `ESCALADA` + `NEUTRO` + comentário de uma linha), chame-o no motor e acrescente a linha na tabela de `ARQUITETURA.md`.
5. A IA usar bem o poder (opcional): os ganchos `ia*` em `ganchos.js`.
6. A tela (ícone na carta, opção no recolher): `js/escalada-ui/mesa.js`; aba Poderes: `js/escalada-ui/poderes.js`.

**Não precisa ler:** `js/nucleo/motor.js`, `js/nucleo/regras.js` e `js/bots/ia.js` (salvo para um gancho novo), nada de `js/jogo/`.

**Testes:** `sh tests/node/tudo.sh` (motor, run, catálogo, ganchos). Um caso do poder em `tests/escalada-motor.js` (roda também no Node por `motor.mjs`).
Para o balanceamento: `node tests/node/simular.mjs 64`. Anote no diário (`docs/escalada-diario.md`).
