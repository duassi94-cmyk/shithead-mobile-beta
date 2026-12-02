'use strict';
/* js/jogo/05-sessao.js · SESSÃO: O PAPEL DESTE APARELHO NA MESA
   Quem é o dono da mesa: este aparelho sozinho (local), dono de uma sala online (host),
   tentando entrar numa sala (entrando) ou dentro da sala de outro (convidado).
   Onde mexer: o que muda ao entrar, sair, perder o host, abrir ou fechar a sala.
   Regra: as variáveis abaixo SÓ são escritas pelas transições do objeto Sessao (o teste
   tests/node/estado.mjs falha se alguém escrever fora daqui). Os outros arquivos só leem.
   Script clássico: divide o escopo global com os outros arquivos de js/jogo/ (js/arquivos.js).

     local ──abrirSala──▶ host ──fecharSala──▶ local
       │                                         ▲
       └─comecarEntrada─▶ entrando ──conectou──▶ convidado
                            ▲  │                   │
                            │  └──(falhou)─────────┼──virarLocal──▶ local
                            └──────perdeuHost──────┘
   Diagrama completo em ARQUITETURA.md (sessão e rede). */

    let isHost = true;            // este aparelho manda na mesa (local ou host de sala)
    let myPlayerId = 'local_host'; // id do meu lugar: 'local_host' no local/host; o do aparelho como convidado
    let roomCode = '';            // host: código da sala aberta ('' = sem sala)
    let myPeer = null;            // PeerJS deste aparelho (host ou convidado)
    let hostConn = null;          // convidado: conexão com o host
    let joinRoomCode = '';        // convidado: sala em que está ou está tentando entrar
    let hostLostAt = 0;           // convidado: quando a conexão com o host caiu (0 = conectado)
    let guestJoinedRoom = '';     // convidado: sala em que entrou de fato (o host aceitou a conexão)
    /* Convidado: jogada enviada ao host e ainda sem resposta ({ at, tc }). Enquanto isso a mão
       fica travada: se o host saiu do app, a jogada espera na fila e trocar de carta na tela
       não mudaria nada (era o "dama forçada"). */
    let pendingSend = null;

    // Larga a sala de outro (conexão, espera, jogada em trânsito) e volta a ser dono da mesa
    function largarSalaDeOutro() {
      joinRoomCode = '';
      guestJoinedRoom = '';
      hostLostAt = 0;
      clearTimeout(reconnectTimer);
      if (hostConn) { hostConn.__stale = true; try { hostConn.close(); } catch (e) {} }
      hostConn = null;
      isHost = true;
      pendingSend = null;
      myPlayerId = 'local_host';
    }

    const Sessao = {
      /* 'local' | 'host' | 'entrando' | 'convidado'; 'sem-dono' é um estado inválido
         (o bug do iPhone: partida local com isHost falso e sem conexão nenhuma). */
      papel() {
        if (isHost) return roomCode ? 'host' : 'local';
        if (hostConn && hostConn.open && !hostConn.__stale) return 'convidado';
        return joinRoomCode ? 'entrando' : 'sem-dono';
      },

      // Volta a ser dono da própria mesa: larga a sala de outro (conexão, peer, espera).
      // Só resetToLocalLobby (js/jogo/20-placar.js) chama: ela também refaz os lugares da mesa.
      virarLocal() {
        largarSalaDeOutro();
        if (myPeer) { try { myPeer.destroy(); } catch (e) {} }
        myPeer = null;
      },

      // Host: abre (ou reabre, na retomada) a sala com este código. O peer antigo é destruído;
      // uma entrada em andamento na sala de outro é abandonada (não dá para ser host e convidado).
      abrirSala(codigo) {
        if (myPeer) { try { myPeer.destroy(); } catch (e) {} myPeer = null; }
        if (!isHost) largarSalaDeOutro();
        isHost = true;
        roomCode = codigo;
      },
      // Host: fecha a sala. Devolve o peer, que quem chama destrói depois de avisar os convidados.
      fecharSala() {
        const peer = myPeer;
        myPeer = null;
        roomCode = '';
        return peer;
      },
      // Host: retomada da partida depois de recarregar a página (a sala, se havia, reabre com abrirSala)
      retomarComoDono() { isHost = true; },

      // Convidado: começa a entrar na sala. O id é fixo do aparelho: recarregar a página, a tela
      // apagar ou o navegador fechar a aba não criam um jogador novo (o host devolve o lugar).
      // A conexão antiga vira "velha": o fechamento dela não dispara outra reconexão.
      comecarEntrada(codigo) {
        joinRoomCode = codigo;
        isHost = false;
        myPlayerId = getDeviceId();
        if (hostConn) hostConn.__stale = true;
        if (myPeer) { try { myPeer.destroy(); } catch (e) {} myPeer = null; }
      },
      // O PeerJS deste aparelho ficou pronto (host ou convidado)
      usarPeer(peer) { myPeer = peer; },
      // Convidado: conexão com o host criada (ainda abrindo)
      conectando(conn) { hostConn = conn; },
      // Convidado: a conexão com o host abriu
      conectou() { hostLostAt = 0; },
      // Convidado: o JOIN foi enviado e a sala está de pé (para inRoom e o código na mesa)
      entrouNaSala(codigo) { guestJoinedRoom = codigo; },
      // Convidado: a conexão com o host caiu; a jogada em trânsito se perdeu
      perdeuHost() {
        if (!hostLostAt) hostLostAt = Date.now();
        pendingSend = null;
        if (hostConn) hostConn.__stale = true;
      },

      // Convidado: jogada enviada (tc = a vez em que foi feita) e resposta recebida
      marcarEnvio(tc) { pendingSend = { at: Date.now(), tc }; },
      liberarEnvio() { pendingSend = null; },

      // Para os testes (bancada): o papel atual é válido?
      conferir() {
        const p = Sessao.papel();
        if (p === 'sem-dono') return 'sem dono: isHost falso sem sala nem conexão';
        if (p === 'local' && (hostConn || joinRoomCode)) return 'local com sobra de convidado';
        if (isHost && myPlayerId !== 'local_host') return 'dono da mesa com id de convidado';
        return null;
      }
    };
