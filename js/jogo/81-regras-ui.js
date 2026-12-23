'use strict';
/* js/jogo/81-regras-ui.js · TELA DE REGRAS
   Estilos prontos, até 2 regras próprias e "Regras desta mesa".
   Onde mexer: opções de regra na tela e os estilos prontos.
   Script clássico (não é módulo): divide o escopo global com os outros arquivos de js/jogo/,
   carregados em ordem pela js/ponte.js (veja a lista JOGO lá). Usa as globais que a ponte
   publica (Core, Mods, Mesa, AppConfig...). Comandos que rodam ao carregar só podem usar o
   que já foi definido neste arquivo ou nos anteriores. */
    /* ---- Regras: estilos prontos + até 2 regras próprias ------------------------------
       Cada opção vale com 1 ou 2 baralhos, escolhidos no próprio cartão; com 2 baralhos
       os Coringas dobram. As regras são guardadas "por baralho" (Coringas por baralho).
       Tocar no cartão carrega a regra nos mesmos campos da personalização. */
    const RULE_PRESETS = [
      { id: 'casa', name: 'Da casa', desc: '1 Coringa por baralho, que gira as mãos · 10 queima e passa a vez · iguais invertem',
        rules: { jokers: 1, p2: true, draw2: 1, p7: true, p10: true, after10: 'next', pjoker: true, multijoker: 'once', p48: true, mode48: 'sequence', burn48: false, count48: 8, bigPile: null } },
      { id: 'classico', name: 'Clássico', desc: 'Sem Coringa · 10 queima e você joga de novo · iguais invertem e queimam',
        rules: { jokers: 0, p2: true, draw2: 1, p7: true, p10: true, after10: 'again', pjoker: false, multijoker: 'once', p48: true, mode48: 'sequence', burn48: true, count48: 8, bigPile: null } },
      { id: 'caotico', name: 'Caótico', desc: '2 Coringas por baralho, cada um gira as mãos · 2 com a mão vazia compra 3 · iguais juntas invertem e queimam',
        rules: { jokers: 2, p2: true, draw2: 3, p7: true, p10: true, after10: 'again', pjoker: true, multijoker: 'per_joker', p48: true, mode48: 'together', burn48: true, count48: 8, bigPile: null } }
    ];
    const BASE_KEYS = ['p2', 'draw2', 'p7', 'p10', 'after10', 'pjoker', 'multijoker', 'p48', 'mode48', 'burn48', 'count48'];
    let roomRules = null;      // convidado: regras que o host mandou
    let lastPickedMine = null; // regra própria carregada por último (Salvar atualiza ela)

    // Regras que valem na sala agora (convidado: as do host; host/local: as da tela)
    function currentLobbyRules() {
      return isHost ? getRulesFromUI() : roomRules;
    }

    // Regras completas → "por baralho" (o que uma opção guarda)
    function baseOf(rules) {
      const b = {};
      BASE_KEYS.forEach(k => { b[k] = rules[k]; });
      b.jokers = rules.pjoker ? rules.jokers / rules.decks : 0; // 2 baralhos e 3 Coringas = 1,5 por baralho
      b.bigPile = rules.bigPile === defaultBigPile(rules.decks) ? null : rules.bigPile;
      return b;
    }
    // Opção + nº de baralhos → regras completas
    function rulesFromOption(p, decks) {
      const r = p.rules;
      return {
        ...r, decks,
        jokers: r.pjoker ? Math.min(decks * 2, Math.round(r.jokers * decks)) : 0,
        bigPile: r.bigPile == null ? defaultBigPile(decks) : r.bigPile
      };
    }

    /* ---- Minhas regras: 2 vagas, nome genérico ("Minha regra 1"), lápis renomeia ---- */
    const MY_RULES_KEY = 'sh_my_rules';
    const MY_RULES_MAX = 2;
    function cleanBase(r) {
      if (r && r.decks) r = baseOf(sanitizeRules(r)); // formato completo (com baralhos)
      const s = sanitizeRules({ ...r, decks: 1 });
      const b = {};
      BASE_KEYS.forEach(k => { b[k] = s[k]; });
      const j = Number(r && r.jokers);
      b.jokers = s.pjoker && Number.isFinite(j) ? Math.min(2, Math.max(0, Math.round(j * 2) / 2)) : 0;
      b.bigPile = r && r.bigPile != null ? sanitizeBigPile(r.bigPile, 1) : null;
      return b;
    }
    function loadMyRules() {
      try {
        const arr = JSON.parse(Store.get(MY_RULES_KEY) || '[]');
        return Array.isArray(arr) ? arr.filter(x => x && x.rules).slice(0, MY_RULES_MAX).map((x, i) => ({
          id: 'mine' + i, mine: true, name: sanitizeName(x.name, `Minha regra ${i + 1}`), rules: cleanBase(x.rules)
        })) : [];
      } catch (e) {
        return [];
      }
    }
    function saveMyRules(list) {
      Store.set(MY_RULES_KEY, JSON.stringify(list.map(x => ({ name: x.name, rules: x.rules }))));
    }

    const jokerText = (per) => {
      const j1 = Math.round(per), j2 = Math.round(per * 2);
      if (!j2) return 'sem Coringa';
      return `${j1} Coringa${j1 === 1 ? '' : 's'} (${j2} com 2 baralhos)`;
    };
    // Resumo curto de uma regra própria (o que muda em relação ao comum)
    function shortRulesDesc(r) {
      const parts = [jokerText(r.pjoker ? r.jokers : 0)];
      if (!r.p10) parts.push('10 sem poder'); else if (r.after10 === 'again') parts.push('10 joga de novo');
      if (!r.p2) parts.push('2 sem poder'); else if (r.draw2 === 3) parts.push('2 compra 3');
      if (!r.p7) parts.push('7 sem poder');
      if (r.pjoker && r.multijoker === 'per_joker') parts.push('giro por Coringa');
      if (!r.p48) parts.push('iguais sem poder'); else parts.push(`iguais ${r.mode48 === 'together' ? 'juntas' : 'em sequência'}${r.burn48 ? ' queimam' : ''}${r.count48 === 4 ? ' (4 com 2 baralhos)' : ''}`);
      if (r.bigPile != null) parts.push(`monte grande ${r.bigPile}`);
      return parts.join(' · ');
    }

    // Qual opção corresponde às regras atuais (com qualquer nº de baralhos)
    function presetFor(rules) {
      if (!rules) return null;
      const b = baseOf(rules);
      const same = (p, mine) => BASE_KEYS.every(k => b[k] === p.rules[k]) &&
        rules.jokers === (p.rules.pjoker ? Math.min(rules.decks * 2, Math.round(p.rules.jokers * rules.decks)) : 0) &&
        (!mine || b.bigPile === p.rules.bigPile);
      return loadMyRules().find(p => same(p, true)) || RULE_PRESETS.find(p => same(p, false)) || null;
    }
    function findOption(id) {
      return RULE_PRESETS.find(x => x.id === id) || loadMyRules().find(x => x.id === id) || null;
    }
    function uiDecks() {
      return parseInt(document.getElementById('sel-decks').value, 10) === 2 ? 2 : 1;
    }

    function applyPreset(id, decks = uiDecks()) {
      const p = findOption(id);
      if (!p || !isHost) return;
      if (lobbySlots.length >= 6) decks = 2; // 6 jogadores: sempre 2 baralhos
      const r = rulesFromOption(p, decks);
      document.getElementById('sel-decks').value = String(decks);
      document.getElementById('chk-pjoker').checked = r.pjoker;
      document.getElementById('sel-jokers').value = String(r.jokers);
      document.getElementById('chk-p2').checked = r.p2;
      document.getElementById('sel-draw2').value = String(r.draw2);
      document.getElementById('chk-p7').checked = r.p7;
      document.getElementById('chk-p10').checked = r.p10;
      document.getElementById('sel-after10').value = r.after10;
      document.getElementById('sel-multijoker').value = r.multijoker;
      document.getElementById('chk-p48').checked = r.p48;
      document.getElementById('sel-48mode').value = r.mode48;
      document.getElementById('chk-48burn').checked = r.burn48;
      document.getElementById('sel-48count').value = String(r.count48 === 4 ? 4 : 8);
      if (p.mine) document.getElementById('inp-bigpile').value = r.bigPile;
      syncBigPileInput(decks);
      lastPickedMine = p.mine ? p.id : null;
      onRulesEdited();
      nlog('rules_preset', { preset: p.mine ? 'mine' : id, decks });
    }

    function rulesListHtml(rules) {
      return LoggerModule.describeRules(rules).map(t => `<li>${esc(t)}</li>`).join('');
    }

    function renderRulesSummary() {
      const rules = currentLobbyRules();
      const preset = presetFor(rules);
      document.getElementById('lbl-rules-preset').textContent = rules
        ? (preset ? `${preset.mine ? '★ ' : ''}${preset.name} · ${rules.decks} baralho${rules.decks > 1 ? 's' : ''}` : 'Personalizado')
        : '...';
      document.getElementById('room-rules-list').innerHTML = rules
        ? rulesListHtml(rules)
        : '<li>Aguardando as regras do host...</li>';
      const list = document.getElementById('rule-presets');
      if (!list.hidden) {
        const decksNow = rules ? rules.decks : uiDecks();
        const six = lobbySlots.length >= 6;
        const card = (p, desc) => {
          const on = !!(preset && preset.id === p.id);
          const seg = [1, 2].map(d => `<button type="button" data-pick="${p.id}" data-decks="${d}" aria-pressed="${on && decksNow === d}"` +
            `${d === 1 && six ? ' disabled title="Com 6 jogadores são 2 baralhos"' : ''}>${d} baralho${d > 1 ? 's' : ''}</button>`).join('');
          const tools = p.mine
            ? `<button type="button" class="preset-icon" data-rename="${p.id}" aria-label="Renomear ${esc(p.name)}" title="Renomear"><svg class="ico"><use href="#i-pencil"/></svg></button>` +
              `<button type="button" class="preset-icon" data-del-rules="${p.id}" aria-label="Apagar ${esc(p.name)}" title="Apagar">×</button>`
            : '';
          return `<div class="preset-card${p.mine ? ' preset-mine' : ''}${on ? ' is-on' : ''}">
            <button type="button" class="preset-main" data-pick="${p.id}" role="radio" aria-checked="${on}">
              <b>${esc(p.name)}</b><small>${esc(desc)}</small>
            </button>
            <div class="preset-foot"><div class="deck-seg" role="group" aria-label="Baralhos">${seg}</div>${tools}</div>
          </div>`;
        };
        const foco = Foco.marcar(list);
        list.innerHTML = RULE_PRESETS.map(p => card(p, p.desc)).join('') +
          loadMyRules().map(p => card(p, shortRulesDesc(p.rules))).join('');
        Foco.repor(foco);
      }
      document.getElementById('btn-rules-save').hidden = !isHost;
    }

    // Salvar: atualiza a regra própria carregada por último; senão cria "Minha regra N"
    document.getElementById('btn-rules-save').addEventListener('click', async () => {
      if (!isHost) return;
      const rules = getRulesFromUI();
      const match = presetFor(rules);
      if (match && match.mine) { showInvalidWarning(`Estas regras já estão salvas em "${match.name}".`); return; }
      const base = baseOf(rules);
      const list = loadMyRules();
      const picked = lastPickedMine && list.find(x => x.id === lastPickedMine);
      if (picked) {
        if (!(await askDialog({ text: `Atualizar "${picked.name}" com as regras atuais?`, ok: 'Atualizar' }))) return;
        picked.rules = base;
      } else if (list.length < MY_RULES_MAX) {
        const used = new Set(list.map(x => x.name));
        let n = 1;
        while (used.has(`Minha regra ${n}`)) n++;
        list.push({ id: 'mine' + list.length, mine: true, name: `Minha regra ${n}`, rules: base });
        lastPickedMine = 'mine' + (list.length - 1);
      } else {
        showInvalidWarning('Já há 2 regras próprias: carregue uma para alterar, ou apague uma (×).');
        return;
      }
      saveMyRules(list);
      nlog('rules_saved', { count: list.length });
      SoundEngine.select();
      renderRulesSummary();
      renderHomeView();
    });

    document.getElementById('rule-presets').addEventListener('click', async (e) => {
      const rn = e.target.closest('[data-rename]');
      if (rn) {
        const list = loadMyRules();
        const p = list.find(x => x.id === rn.dataset.rename);
        if (!p) return;
        const raw = await askDialog({ text: 'Nome desta regra:', ok: 'Salvar nome', input: p.name });
        if (raw == null) return;
        const name = sanitizeName(raw, '');
        if (!name) { showInvalidWarning('O nome não pode ficar vazio.'); return; }
        p.name = name;
        saveMyRules(list);
        renderRulesSummary();
        renderHomeView();
        return;
      }
      const del = e.target.closest('[data-del-rules]');
      if (del) {
        const list = loadMyRules();
        const p = list.find(x => x.id === del.dataset.delRules);
        if (p && await askDialog({ text: `Apagar a regra "${p.name}"? (As regras da mesa não mudam.)`, ok: 'Apagar', danger: true })) {
          saveMyRules(list.filter(x => x !== p));
          lastPickedMine = null;
          renderRulesSummary();
          renderHomeView();
        }
        return;
      }
      const b = e.target.closest('[data-pick]');
      if (b && !b.disabled) {
        SoundEngine.select();
        applyPreset(b.dataset.pick, b.dataset.decks ? Number(b.dataset.decks) : uiDecks());
      }
    });
    document.getElementById('btn-rules-custom').addEventListener('click', () => {
      const box = document.getElementById('box-rules');
      const open = getComputedStyle(box).display === 'none'; // escondida pela classe ou pelo código
      box.style.display = open ? 'flex' : 'none';
      document.getElementById('btn-rules-custom').setAttribute('aria-expanded', String(open));
      if (open) box.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    // Qualquer mudança nas regras: guarda, atualiza o resumo e avisa os convidados
    let rulesBroadcastTimer = null;
    function onRulesEdited() {
      getRulesFromUI();
      syncBurnWarning();
      renderRulesSummary();
      renderHomeView();
      if (isHost && roomCode) {
        clearTimeout(rulesBroadcastTimer);
        rulesBroadcastTimer = setTimeout(broadcastLobby, 300);
      }
    }
    document.getElementById('box-rules').addEventListener('change', onRulesEdited);

    /* ---- "Regras desta mesa" (na partida, junto do placar) --------------------------- */
    function setOverlayTab(tab) {
      document.querySelectorAll('[data-overlay-tab]').forEach(b => {
        const on = b.dataset.overlayTab === tab;
        b.classList.toggle('active', on);
        b.setAttribute('aria-selected', String(on));
      });
      document.getElementById('overlay-pane-board').hidden = tab !== 'board';
      document.getElementById('overlay-pane-rules').hidden = tab !== 'rules';
      document.getElementById('overlay-pane-history').hidden = tab !== 'history';
      document.getElementById('overlay-pane-powers').hidden = tab !== 'powers';
      if (tab === 'history') renderHistoryList();
      if (tab === 'powers' && window.EscaladaTela) EscaladaTela.renderPoderes(document.getElementById('overlay-powers'));
      if (tab === 'rules') {
        document.getElementById('overlay-rules-list').innerHTML = G && G.rules ? rulesListHtml(G.rules) : '<li>Sem partida em andamento.</li>';
      }
    }
    document.querySelectorAll('[data-overlay-tab]').forEach(b => b.addEventListener('click', () => {
      dockTabChosen = true;
      if (b.dataset.overlayTab === 'board') renderBoardOverlay();
      setOverlayTab(b.dataset.overlayTab);
    }));
