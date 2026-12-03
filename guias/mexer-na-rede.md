# Mexer em salas, conexão, entrar e sair

Veja antes o diagrama 3 de `ARQUITETURA.md` (papel do aparelho).

**Arquivos:**
- `js/jogo/05-sessao.js`: o papel (local, host, entrando, convidado). **Só aqui** se escrevem `isHost`, `myPlayerId`, `roomCode`, `myPeer`, `hostConn`, `joinRoomCode`, `hostLostAt`, `guestJoinedRoom` e `pendingSend`. Mudança de papel = uma transição de `Sessao` (crie uma, se precisar).
- `js/jogo/20-placar.js`: `resetToLocalLobby`, `voltarAoModoLocal`, `garantirModoLocal` (voltar a ser dono da própria mesa).
- `js/jogo/30-rede-conexao.js`: PeerJS (`newPeer`), envio em pedaços (`netSend`/`netReceive`), qualidade da ligação.
- `js/jogo/31-rede-host.js`: abrir a sala (`createHostRoom`), entrar (`joinRoom`), queda e espera do host (`handleHostLost`).
  Tempos: aviso de "demorando" em 9 s; a primeira entrada desiste em `ENTRADA_DESISTE_MS` (30 s) e volta a ser local; a volta para
  uma sala que caiu espera o host por `HOST_RETURN_WAIT_MS` (3 min). Sair das telas de entrada (`TELAS_DA_ENTRADA`, em `80-telas.js`)
  no meio da primeira entrada também desiste.
- `js/jogo/32-rede-sala.js`: mensagens (`handleHostReceive` no host, `handleClientReceive` no convidado).
- `js/rede/sanitizar.js`: limpeza de tudo que chega. Mensagem nova = tipo novo aqui e em `allowMessage`.
- `js/config.js`: `PROTOCOL` (suba ao mudar o formato das mensagens).

**Não precisa ler:** o núcleo, a IA, o desenho, a Escalada.

**Testes:** `sh tests/node/tudo.sh`: `estado.mjs` (ninguém escreve a sessão fora de `05-sessao.js`) e `cenarios/sessao.mjs` (a rede falsa da bancada tem `semLigacao = true`: a sala existe e a conexão nunca abre)
(duas abas na bancada: entrar, sair, sala fechada, removido, queda e volta). Um caso novo usa `criarRede()` + `avancarJuntos`.
No navegador: uma sala com duas abas de verdade (o PeerJS real).
