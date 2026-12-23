'use strict';
/* js/jogo/08-foco.js · FOCO DO TECLADO E DAS JANELAS
   Quem joga pelo teclado (Tab, Espaço, Enter, Esc) ou com leitor de tela nunca perde o lugar:
   - janela aberta: o foco entra nela, o Tab não sai, o Esc fecha (quando pode) e, ao fechar, o
     foco volta para onde estava (Foco.abrir / Foco.fechar);
   - tela trocada: o foco vai para a tela nova, que é lida pelo nome (Foco.naVista);
   - pedaço redesenhado: o foco volta para a mesma peça ou para a vizinha (Foco.marcar / Foco.repor).
   Onde mexer: qualquer janela ou tela nova usa estas funções (guias/nova-tela.md).
   Script clássico: divide o escopo global com os outros arquivos de js/jogo/ (js/arquivos.js). */
    const Foco = (() => {
      const SELETOR = 'button, a[href], input, select, textarea, summary, [tabindex]';
      const pilha = []; // janelas abertas, a de cima por último: { el, fechar, volta }
      let teclado = false; // a última ação foi pelo teclado?

      // O leque e o resumo se alternam com uma transição: o lado que está saindo ainda "aparece" por
      // um instante, e o foco posto nele se perderia logo depois
      const SAINDO = '.player-zone:not(.hand-open) .hand-layer, .player-zone.hand-open .hand-dock';
      const visivel = (el) => !!el && el.isConnected && el.getClientRects().length > 0 &&
        getComputedStyle(el).visibility !== 'hidden' && !el.closest(SAINDO);
      const focavel = (el) => visivel(el) && !el.disabled && el.tabIndex >= 0;
      const focaveis = (raiz) => [...raiz.querySelectorAll(SELETOR)].filter(focavel);
      const digita = (el) => /^(INPUT|TEXTAREA)$/.test(el.tagName) && !/^(checkbox|radio|button)$/.test(el.type);
      const atual = () => { const a = document.activeElement; return a && a !== document.body ? a : null; };
      const nomeDe = (el) => el.getAttribute('aria-label') || el.dataset.poder || el.textContent.trim();

      function focar(el) {
        if (!visivel(el)) return false;
        // no toque: um campo de texto com foco abriria o teclado do celular sem pedir, e uma carta
        // com foco sobe por cima da vizinha (o anel de css/ajustes.css)
        if (!teclado && (digita(el) || el.classList.contains('playing-card'))) return false;
        el.focus({ preventScroll: !teclado });
        return document.activeElement === el;
      }

      // A janela de cima. As que sumiram sem avisar (a tela da mesa fechou, por exemplo) saem da pilha
      function topo() {
        while (pilha.length && !visivel(pilha[pilha.length - 1].el)) pilha.pop();
        return pilha[pilha.length - 1] || null;
      }

      /* Para onde ir quando o lugar de antes não existe mais: na mesa, a primeira carta que se
         toca, o resumo da mão ou o menu ⋯; nas telas de entrada, a própria tela. */
      function reserva() {
        if (document.getElementById('screen-game').classList.contains('active')) {
          if (!teclado) return false;
          // um seletor por vez: juntos, viriam na ordem da página (o menu ⋯ antes da mão)
          return ['#my-hand-cards .playing-card', '#my-table-cards .playing-card', '#hand-dock', '#btn-game-menu']
            .some(sel => [...document.querySelectorAll(sel)].some(el => focavel(el) && focar(el)));
        }
        return naVista();
      }

      /* Abre: el é a caixa (com role="dialog"); foco, quem recebe (sem ele, a própria caixa);
         fechar, o que o Esc faz (sem ele, o Esc não fecha); volta, para onde o foco retorna
         (sem ele, onde estava). Chamar de novo com a janela já aberta não faz nada. */
      function abrir(el, { foco = null, fechar = null, volta = null } = {}) {
        if (pilha.some(j => j.el === el)) return;
        pilha.push({ el, fechar, volta: volta || atual() });
        if (foco && focavel(foco)) { foco.focus(); return; }
        if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
        if (visivel(el)) el.focus({ preventScroll: true });
      }
      // Fechou: chame depois de esconder ou tirar a caixa. Fora da pilha, não faz nada
      function fechar(el) {
        const i = pilha.findIndex(j => j.el === el);
        if (i < 0) return;
        const [j] = pilha.splice(i, 1);
        const cima = topo();
        if (cima) { if (!cima.el.contains(atual())) focar(focaveis(cima.el)[0] || cima.el); return; }
        if (!(focavel(j.volta) && (focar(j.volta) || digita(j.volta)))) reserva();
      }

      // Tela de entrada nova: o foco vai para ela, e o leitor de tela diz o nome (aria-label)
      function naVista() {
        const v = document.querySelector('.lobby-view.active');
        if (!visivel(v) || topo()) return false;
        if (!v.hasAttribute('tabindex')) v.setAttribute('tabindex', '-1');
        v.focus({ preventScroll: true });
        return true;
      }

      /* Antes de redesenhar um pedaço, guarde onde o foco está (null: não está nele); depois,
         reponha. A peça de antes, se continua lá; senão a de mesmo nome; senão a que ficou no
         mesmo lugar (a carta vizinha da que saiu). */
      function marcar(...raizes) {
        const el = atual();
        const raiz = el && raizes.find(r => r && r.contains(el));
        if (!raiz) return null;
        return { el, raiz, nome: nomeDe(el), indice: focaveis(raiz).indexOf(el) };
      }
      function repor(m, { mesmoNome = true, senao = reserva } = {}) {
        if (!m || !teclado || topo()) return; // só para quem está no teclado
        if (atual() && focavel(atual())) return; // o foco não se perdeu
        if (focavel(m.el)) { focar(m.el); return; }
        const lista = visivel(m.raiz) ? focaveis(m.raiz) : [];
        const igual = mesmoNome && (nomeEm(lista[m.indice]) === m.nome ? lista[m.indice] : lista.find(e => nomeDe(e) === m.nome));
        const alvo = igual || (m.indice >= 0 ? lista[Math.min(m.indice, lista.length - 1)] : null);
        if (!(alvo && focar(alvo))) senao();
      }
      const nomeEm = (el) => (el ? nomeDe(el) : null);

      function prenderTab(e, janela) {
        const lista = focaveis(janela.el), a = atual();
        if (!lista.length) { e.preventDefault(); return; }
        const primeiro = lista[0], ultimo = lista[lista.length - 1];
        const fora = !a || !janela.el.contains(a);
        if (e.shiftKey ? (fora || a === primeiro || a === janela.el) : (fora || a === ultimo)) {
          e.preventDefault();
          (e.shiftKey ? ultimo : primeiro).focus();
        }
      }
      document.addEventListener('pointerdown', () => { teclado = false; }, true);
      document.addEventListener('keydown', (e) => {
        teclado = true;
        if (e.key !== 'Tab' && e.key !== 'Escape') return;
        const janela = topo();
        if (!janela) return;
        if (e.key === 'Tab') { prenderTab(e, janela); return; }
        const balao = document.getElementById('esc-kw-balao'); // a explicação por cima da janela fecha antes dela
        if (!balao && !janela.fechar) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        if (balao) balao.remove(); else janela.fechar();
      }, true);

      return { abrir, fechar, naVista, marcar, repor };
    })();
