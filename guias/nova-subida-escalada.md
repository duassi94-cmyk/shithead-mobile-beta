# Abrir uma nova subida da Escalada (Encosta, Cume)

Uma subida é um **perfil** de modo: o valor de cada sistema (caminho, andares, Duos, Lendários, Pactos...), na tabela de
`js/nucleo/escalada/run/modos.js`. O perfil da Encosta e o do Cume **já estão escritos**: a subida abre sozinha quando o último
sistema que ela pede fica pronto (`node tests/node/modos.mjs` mostra quantos faltam).
O motor, as regras, a IA e `js/jogo/` **não mudam**: tudo entra pelos ganchos e pela tela da Escalada.

**Arquivos, em ordem:**
1. A spec e o plano: o que entra na subida (`docs/escalada-planejado.md` tem o planejado por etapa).
2. Para cada sistema que a subida pede (a lista "falta" de `modos.mjs`), um de cada vez:
   - o código vai no arquivo que o sistema diz em `onde` (`run/ofertas.js`, `run/inimigos.js`, `run/portas.js`, `run/pos-boss.js`,
     `run/recorde.js`; um sistema da run que ainda não tem arquivo, como o mapa, ganha o seu em `run/`). Ele lê o valor no perfil
     (`MODOS[run.modo].duos`...), **nunca** o nome do modo;
   - quando estiver pronto, o valor entra em `feitos` do sistema, em `run/modos.js`;
   - liberar o modo seguinte já é automático (`run/recorde.js`, pela ordem de `ORDEM_MODOS`).
3. Conteúdo novo (poderes do andar 2, Duos, relíquias lendárias): `catalogo.js`, `textos.js` e `efeitos.js` (veja `novo-poder.md`).
   Efeito que precisa de um ponto de encaixe novo: um gancho novo em `ganchos.js` (é a única exceção, e fica em um arquivo).
4. Tela: `telas.js` (início, run, fim). A escolha do modo já existe (B3): o modo jogável (`implementado` e liberado) vira um botão no início, e cada modo tem a sua run salva. Um sistema que pede escolha na nova run (como o Apostador) ganha o seu bloco no início (`blocoApostador`)
   e, se a mesa mostra algo novo, `mesa.js`.
5. `tests/escalada-run.js` (roda no Node por `run.mjs`): casos da subida nova. Um sistema grande ganha o seu arquivo de testes
   (ex.: `tests/escalada-portas.js`, por `portas.mjs`). A run inteira com bots: `SIM_MODO=encosta node tests/node/simular.mjs 16 15`
   (serve também com o modo ainda em construção).

**Não precisa ler:** `js/nucleo/motor.js`, `js/nucleo/regras.js`, `js/bots/ia.js`, `js/jogo/` (a tela entra na partida por `EscaladaTela.jogar` e `startNewMatch`).

**Testes:** `sh tests/node/tudo.sh` (o `modos.mjs` trava perfil incompleto e nome de modo fora de `run/modos.js`; o `resumoRun` de `digitais` só muda se a Trilha mudou); `node tests/node/simular.mjs 64` com a subida nova; a run de ponta a ponta no navegador (só no beta: o modo não vai para a oficial). Diário.
