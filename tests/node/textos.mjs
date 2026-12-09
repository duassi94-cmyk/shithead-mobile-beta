// node tests/node/textos.mjs → os textos dos poderes para quem joga (js/nucleo/escalada/textos.js)
// Relato de 2026-12-09 ("o nível 2 do Seguro é igual ao 1?", "o Jejum não diz nada"):
// - toda melhoria, truque e afinidade tem explicação;
// - cada nível se explica sozinho (nada de "como no nível I"), e níveis vizinhos não são iguais;
// - nenhum texto mostrado tem a sigla T (tamanho da mão), que a tela não explica.
import { POR_ID } from '../../js/nucleo/escalada/catalogo.js';
import { explicacao, textoNivel } from '../../js/nucleo/escalada/textos.js';
const falhas = [];
const COM_TEXTO = new Set(['melhoria', 'truque', 'afinidade']);
for (const x of POR_ID.values()) {
  if (!COM_TEXTO.has(x.familia)) continue;
  if (!explicacao(x.id)) falhas.push(`${x.id}: sem explicação`);
  const n = x.familia === 'melhoria' ? 3 : x.familia === 'afinidade' ? 2 : 1;
  const niveis = Array.from({ length: n }, (_, i) => textoNivel(x.id, i + 1));
  niveis.forEach((t, i) => {
    if (!t) falhas.push(`${x.id} ${i + 1}: sem texto`);
    if (/como no nível/i.test(t)) falhas.push(`${x.id} ${i + 1}: depende de outro nível ("${t}")`);
    if (/\bT\s?[+−-]\d|\bSeu T\b/.test(t)) falhas.push(`${x.id} ${i + 1}: sigla T ("${t}")`);
    if (i && t === niveis[i - 1]) falhas.push(`${x.id} ${i + 1}: igual ao nível anterior`);
  });
  if (/\bT\s?[+−-]\d/.test(explicacao(x.id))) falhas.push(`${x.id}: sigla T na explicação`);
}
const ok = !falhas.length;
console.log(JSON.stringify({ teste: 'textos', ok, falhas: falhas.slice(0, 10) }));
process.exitCode = ok ? 0 : 1;
