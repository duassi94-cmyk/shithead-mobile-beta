// Mínimo para os cenários: cada caso devolve null (passou) ou o motivo da falha.
// No fim, terminar() imprime um resumo em JSON e sai com erro se algum falhou.
const resultados = [];
export async function caso(nome, fn) {
  let motivo;
  try { motivo = await fn(); } catch (e) { motivo = 'quebrou: ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e); }
  resultados.push(motivo ? { nome, ok: false, motivo } : { nome, ok: true });
}
export function terminar(teste) {
  const falhas = resultados.filter(r => !r.ok);
  console.log(JSON.stringify({ teste, ok: !falhas.length, casos: resultados.length, falhas }));
  process.exitCode = falhas.length ? 1 : 0;
}
