# Abrir uma nova subida da Escalada (Encosta, Cume)

Uma subida é um **perfil** de modo: quais sistemas valem (andares de poderes, Duos, lendários, Pactos...).
O motor, as regras, a IA e `js/jogo/` **não mudam**: tudo entra pelos ganchos e pela tela da Escalada.

**Arquivos, em ordem:**
1. A spec e o plano: o que entra na subida (`docs/escalada-planejado.md` tem o planejado por etapa).
2. `js/nucleo/escalada/run.js`, em `MODOS`: complete o perfil (`andares`, `duos`, `lendarios`...) e tire `implementado: false`.
   A oferta já filtra pelo perfil (`elegiveis` usa `perfil.andares`); sistemas novos da run (portas, mapa, economia) entram aqui,
   na `curva`, em `montarPartida` e em `resultado`. O liberar do modo seguinte fica em `registrarFim`.
3. Conteúdo novo (poderes do andar 2, Duos, relíquias lendárias): `catalogo.js`, `textos.js` e `efeitos.js` (veja `novo-poder.md`).
   Efeito que precisa de um ponto de encaixe novo: um gancho novo em `ganchos.js` (é a única exceção, e fica em um arquivo).
4. Tela: `js/escalada-ui/base.js` (`MODO`, hoje fixo em `'trilha'`: vira a escolha do modo), `telas.js` (início, run, fim)
   e, se a mesa mostra algo novo, `mesa.js`.
5. `tests/escalada-run.js` (roda no Node por `run.mjs`): casos da subida nova.

**Não precisa ler:** `js/nucleo/motor.js`, `js/nucleo/regras.js`, `js/bots/ia.js`, `js/jogo/` (a tela entra na partida por `EscaladaTela.jogar` e `startNewMatch`).

**Testes:** `sh tests/node/tudo.sh`; `node tests/node/simular.mjs 64` com a subida nova; a run de ponta a ponta no navegador (só no beta: o modo não vai para a oficial). Diário.
