#!/usr/bin/env python3
"""Servidor local do jogo para testar: igual a `python3 -m http.server`, mas manda o navegador
nunca guardar os arquivos (Cache-Control: no-store). Assim cada recarga pega o CSS/JS que
acabou de mudar, sem limpar cache (o cache escondeu correções nos testes de 2026-12-02).

Uso (na pasta do repositório):  python3 tests/ferramentas/servidor.py [porta] [pasta]
Padrão: porta 8765, pasta = a raiz do repositório. Depois abra http://localhost:8765/
(cenas: http://localhost:8765/tests/cenas.html). Só Python 3, sem instalar nada.
"""
import http.server
import os
import sys
from functools import partial

RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))


class SemCache(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def log_message(self, fmt, *args):  # só os erros (404, 500), sem poluir o terminal
        if len(args) > 1 and str(args[1]).startswith(('4', '5')):
            super().log_message(fmt, *args)


def main():
    porta = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
    pasta = os.path.abspath(sys.argv[2]) if len(sys.argv) > 2 else RAIZ
    servidor = http.server.ThreadingHTTPServer(('', porta), partial(SemCache, directory=pasta))
    print(f'Shithead! em http://localhost:{porta}/ (sem cache) · cenas: http://localhost:{porta}/tests/cenas.html')
    try:
        servidor.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == '__main__':
    main()
