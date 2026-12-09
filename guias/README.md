# Guias: receitas para mudanças comuns

Cada guia diz **quais arquivos mexer, em ordem**, **o que não precisa ler** e **quais testes rodar**.
O mapa geral (camadas e fluxogramas) está em [`../ARQUITETURA.md`](../ARQUITETURA.md).

| Quero... | Guia |
|---|---|
| mudar uma regra da partida (o que vale jogar, queimar, recolher) | [nova-regra.md](nova-regra.md) |
| criar ou mudar um poder (melhoria) da Escalada | [novo-poder.md](novo-poder.md) |
| criar um boss, relíquia ou traço | [novo-boss-ou-reliquia.md](novo-boss-ou-reliquia.md) |
| abrir uma nova subida da Escalada (Encosta, Cume) | [nova-subida-escalada.md](nova-subida-escalada.md) |
| criar ou mudar uma tela | [nova-tela.md](nova-tela.md) |
| criar um arquivo de script do jogo | [novo-arquivo-js.md](novo-arquivo-js.md) |
| mexer em salas, conexão, entrar e sair | [mexer-na-rede.md](mexer-na-rede.md) |
| testar uma mudança pequena sem navegador | [testar-isolado.md](testar-isolado.md) |
| reproduzir um bug visto no celular (vídeo, toque, tela, som) | [reproduzir-relato.md](reproduzir-relato.md) |
| publicar no beta ou na oficial | [publicar.md](publicar.md) |
| **saber o que já custou tempo** (layout, som, testes) e qual teste rodar para cada mudança | [armadilhas.md](armadilhas.md) |
| saber quem escreve e quem lê uma variável de `js/jogo/` | [mapa-do-estado.md](mapa-do-estado.md) (gerado) |

## Definição de pronto

Uma mudança está pronta quando:

1. `sh tests/node/tudo.sh` termina com **TUDO OK** (cerca de 40 s). Numa reorganização (sem mudar regra), os resumos de `digitais` (motor e run) continuam iguais.
2. O guia ou o fluxograma que descreve o que você mexeu foi atualizado no mesmo commit. `tests/node/docs.mjs` (dentro do `tudo.sh`) aponta caminho citado que não existe, mapa ou sumário desatualizado e tabela de ganchos incompleta.
3. Mudança na tela que o Node não vê (desenho, medidas, toque): uma cena em `tests/cenas.js` que fica como teste, conferida com `sh tests/ferramentas/webkit/design.sh` (cenas, layout e regressão visual no WebKit, o motor do Safari; local e com saída curta). O painel `tests/cenas.html` (Chrome, 7 tamanhos) fica para olhar uma tela. Som: `tests/node/audio.mjs` e a cena `som-volume`. A tabela "qual teste para qual mudança" está em [armadilhas.md](armadilhas.md).
4. Se a mudança nasceu de uma armadilha nova (algo que custou tempo para achar), ela entra em [armadilhas.md](armadilhas.md): sintoma, causa, regra e a trava que pega.
5. **O estado do código está registrado**: `docs/estado-atual.md` (privado) diz o que está no ar, o que falta conferir e o que está aberto, e o diário (`docs/escalada-diario.md`) conta a mudança. Toda correção, publicação ou relato novo atualiza os dois no mesmo passo; o `docs.mjs` falha se a build do código não estiver no estado atual.
