# Publicar no beta ou na oficial

Dois repositórios no GitHub (GitHub Pages): `beta` (shithead-mobile-beta) e `origin` (a oficial, shithead-mobile).
O desenvolvimento acontece no ramo `dev`. **Nada vai para o GitHub sem um "sim" do Eduardo naquela vez.**

1. Tudo pronto (veja a definição de pronto em `README.md` desta pasta): `sh tests/node/tudo.sh` com TUDO OK.
2. Suba o número da build em `js/config.js` (`BUILD: 'AAAA-MM-DD.N'`) e o `CACHE_NAME` do `sw.js` (`'bNN'`): sem isso os aparelhos
   continuam com a versão antiga (o Safari só reinstala o Service Worker quando o `sw.js` muda).
3. Mudou o formato das mensagens da sala? Suba `PROTOCOL` em `js/config.js`.
4. Com o "sim": `git push beta dev:main` (o beta). A oficial só depois de testada no beta, também com um "sim": `git push origin dev:main`.
   O modo Escalada aparece só fora da oficial (`AppConfig.ENV !== 'prod'`).
5. Atualize `docs/estado-atual.md` (tabela "No ar", o que conferir no aparelho, pendências) e anote a publicação no diário
   (`docs/escalada-diario.md`: build, cache, o que foi). O `tudo.sh` falha enquanto o estado atual não citar a build e o cache novos.
