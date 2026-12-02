// node tests/node/carga.mjs → ordem de carregamento dos scripts clássicos (js/arquivos.js).
// Os arquivos de js/jogo/ e js/escalada-ui/ dividem o mesmo escopo global e rodam em ordem:
// um comando que roda ao carregar só pode usar o que já foi definido antes. A bancada
// (bancada.mjs) carrega todos, na ordem da lista única, num navegador falso; um nome usado
// antes de existir quebra com "X is not defined", o mesmo erro que uma ordem errada causa na página.
import { criarBancada } from './bancada.mjs';

let erro = null, arquivos = 0;
try { const b = await criarBancada(); arquivos = b.g.ARQUIVOS.JOGO.length; if (b.erros.length) erro = b.erros[0].message; }
catch (e) { erro = e.message; }
console.log(JSON.stringify({ teste: 'carga', ok: !erro, arquivos, erro }));
process.exitCode = erro ? 1 : 0;
