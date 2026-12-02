# Mudar uma regra da partida

Vale para a partida comum **e** para a Escalada (o motor é o mesmo).

**Arquivos, em ordem:**
1. `js/nucleo/regras.js`: o que pode ser jogado agora (`isCardPlayable`) e o aviso de jogada inválida (`getInvalidMoveReason`).
2. `js/nucleo/motor.js`: o que a jogada faz (`apply` → `playCards`, `collectPile`, `advance`). Veja o fluxograma 4 de `ARQUITETURA.md`.
3. Se for uma opção da mesa (ligar/desligar): os estilos prontos e o controle em `js/jogo/81-regras-ui.js` (e as regras do tutorial em `js/jogo/40-partida.js`, `startNewMatch`), e a limpeza da rede em `js/rede/sanitizar.js` (`sanitizeRules`).
4. Se a IA precisa saber: `js/bots/ia.js` (`cardStrategicWeight`, `decideTurnAction`).
5. Textos do tutorial e das regras: `js/jogo/70-tutorial.js`, `js/jogo/81-regras-ui.js`.

**Não precisa ler:** `js/jogo/` (fora os itens acima), `js/escalada-ui/`, a rede. A tela só reage aos eventos do motor.

**Testes:** `sh tests/node/tudo.sh`. Uma regra nova **muda** o resumo de `digitais` (é esperado: anote o novo valor no commit).
No navegador: `CoreDiff.run({ matches: 20 })` e, com partidas gravadas antes, o Replay (veja `tests/README.md`, "Motor de regras").
