# Testar uma mudança pequena sem navegador

A bancada (`tests/node/bancada.mjs`) roda o jogo inteiro no Node: o núcleo de verdade e os scripts de `js/arquivos.js`,
com DOM, relógio e PeerJS falsos. Um caso leva frações de segundo.

1. Escreva o caso em `tests/node/cenarios/` (copie um de `mesa.mjs` ou `sessao.mjs`): cada `caso(nome, fn)` devolve `null` (passou) ou o motivo da falha.
2. Monte a situação pela tela (`mesaLocal`, `partidaEscalada({ build })`, `falharEntrada`, `clicar(id)`) ou mexendo direto na mesa (`b.ler('G')`).
3. Aja como o jogador: `tocar(carta)`, `jogar()`, `clicar('btn-pickup-pile')`; o tempo anda com `avancar(ms)`.
4. Confira: `b.ler('G')`, `b.papel()`, `b.avisosDeJogada`, `b.el(id).textContent`, `b.sessaoInvalida`.
5. Prove que o caso pega: desfaça a mudança e veja-o falhar.

`node tests/node/cenarios/mesa.mjs` roda um arquivo; `sh tests/node/tudo.sh` roda tudo. A lista completa de ajudantes está em
`tests/README.md` ("Testar uma mudança pequena na bancada"). Fica de fora: desenho, medidas e som (testes do navegador).
