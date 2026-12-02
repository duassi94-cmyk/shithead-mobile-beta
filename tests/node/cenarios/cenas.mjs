// node tests/node/cenarios/cenas.mjs → todas as cenas de tests/cenas.js na bancada.
// Sem layout de verdade, as conferências de toque e medida são puladas (elas rodam no
// navegador: tests/cenas.html); aqui valem a montagem (a cena não quebra) e as de estado
// (ex.: virar a fechada pergunta antes de gastar o Escudo).
import { criarBancada } from '../bancada.mjs';
import { caso, terminar } from './comum.mjs';

const b0 = await criarBancada();
b0.cena('troca-mao'); // carrega tests/cenas.js para ler a lista
const nomes = b0.ler('Cenas.lista()').map(c => c.nome);

for (const nome of nomes) {
  await caso(`cena ${nome}`, async () => {
    const b = await criarBancada(); // bancada nova por cena: uma não herda a mesa da outra
    const r = b.cena(nome);
    const falhas = r.resultados.filter(x => !x.ok).map(x => `${x.confere}: ${x.motivo}`);
    if (b.erros.length) falhas.push('erro no jogo: ' + b.erros[0].message);
    return falhas.length ? falhas.join(' · ') : null;
  });
}

terminar('cenarios/cenas');
