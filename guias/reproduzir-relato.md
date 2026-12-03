# Reproduzir um relato (bug visto no celular)

O caminho fixo, do vídeo ou da descrição até um teste que pega o bug para sempre.
Ferramentas: o servidor local sem cache, as cenas (`tests/cenas.js`), o painel de cenas, a bancada e os quadros do vídeo.

## 1. Ver o que aconteceu

- **Vídeo:** `sh tests/ferramentas/quadros.sh VIDEO saida` faz uma folha com o vídeo inteiro (4 quadros por segundo).
  Achado o momento, `sh tests/ferramentas/quadros.sh VIDEO saida 2.0 0.6` gera aquele trecho quadro a quadro.
- **Som, conexão, travamentos:** peça o log (Ajustes → Ajuda e diagnóstico → Baixar log).
  O som anota `audio_criado`, `audio_estado` e `audio_ao_voltar`, com o estado do áudio e a sessão do iOS.
- **Qual versão:** a build aparece em Ajustes. Uma correção que ainda não foi publicada não está no celular.

## 2. Montar a situação (uma cena)

1. Rode o jogo sem cache: `python3 tests/ferramentas/servidor.py`. No computador não há service worker (`?sw=1` liga), então cada recarga pega o arquivo novo.
2. Veja se uma cena já monta a situação: `http://localhost:8765/tests/cenas.html` lista todas (tabela em `tests/README.md`).
3. Se nenhuma servir, crie uma no fim de `tests/cenas.js`:

   ```js
   cena('nome-curto', 'o que reproduz (e de qual relato)',
     () => { mesaLocal(); suaVez(); maoCom(11); selecionarMeio(); },   // ou mesaEscalada({ build }), gravarRun({ oferta: true })...
     [['vizinhaPorCima'], ['toque', '#my-table-cards .open-over'], ['estavel', medir, 20], ['estado', () => cond, 'motivo']]);
   ```

   - Ajudantes para montar: `mesaLocal`, `mesaEscalada`, `gravarRun`, `suaVez`, `maoCom`, `selecionarMeio`, `carta`, `eu`.
   - O que conferir:
     - `toque(seletor)`: cada elemento recebe o próprio toque, no centro e nos 4 cantos;
     - `vizinhaPorCima`: a carta selecionada não cobre a da direita;
     - `estavel(medir, mínimo)`: a medida não muda em 5 desenhos;
     - `visivel(seletor)`;
     - `semSobreposicao(seletorA, seletorB)`: nada de um grupo cobre o outro (toda cena com a mesa já confere a faixa de avisos contra o monte e as legendas);
     - `estado(teste, motivo)`: uma condição do jogo.
   - Toda cena confere também que não aparece "null", "undefined" ou "NaN" na tela.
   - **Tela menor que o celular:** as barras do navegador comem altura (no iPhone com o Safari, ~180 px). O painel já roda as cenas em 390×664, 375×553 e 412×732; um relato de sobreposição quase sempre aparece nesses tamanhos.
4. Abra `http://localhost:8765/?cena=nome-curto` (no celular também, pelo endereço do computador na rede). Um selo embaixo diz se passou e por quê.

## 3. Provar que a cena pega o bug

- Sem a correção, a cena tem de falhar com uma mensagem clara (ex.: "muda a cada desenho: 15px → 3px → 0px").
- Com a correção, passa no painel em todos os 7 tamanhos: `tests/cenas.html` (iPhone em pé e deitado, com as barras do navegador, iPhone SE, Android com barras, tablet).
- **Relato do iPhone:** rode também no WebKit, o motor do Safari, com perfis de iPhone: `sh tests/ferramentas/webkit/webkit-cenas.sh nome-curto`. Ele pegou o bug do vídeo do iPhone (mesa × mão) e um problema só de celular deitado que o Chrome não mostrava. Quem não tem iPhone confere por aqui.
- A mesma cena roda na bancada (`sh tests/node/tudo.sh`, arquivo `tests/node/cenarios/cenas.mjs`): ali valem a montagem e as conferências de estado.
- Na bancada, uma regra ou fluxo que não depende do desenho pode virar um caso em `tests/node/cenarios/` (veja `testar-isolado.md`). Isso é mais rápido e não precisa de navegador.

## 4. Registrar

Anote no diário (`docs/escalada-diario.md`): o relato, a causa, a cena que reproduz e o resultado (antes e depois).
O que só dá para conferir no aparelho (som do iOS, por exemplo) fica como pendência até o teste lá.

**O que não precisa ler:** o motor e a IA, salvo quando a cena mostra que o problema é de regra (aí, `nova-regra.md`).
