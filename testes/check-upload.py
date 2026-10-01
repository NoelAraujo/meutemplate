#!/usr/bin/env python3
"""Testa o envio e a leitura de uma imagem no servidor já iniciado por check.sh."""
import hashlib
import json
from pathlib import Path
import sys
from urllib.request import Request, urlopen

WEB = Path(__file__).resolve().parent.parent   # web/
PROJ = WEB.parent
BASE = 'http://127.0.0.1:' + sys.argv[1]
IMAGEM = (WEB / 'testes' / '_prancha_fig.png').read_bytes()
caminho_esperado = 'imagens/' + hashlib.sha256(IMAGEM).hexdigest()[:24] + '.png'
destino = PROJ / caminho_esperado
existia = destino.exists()

with urlopen(BASE + '/api/status') as resposta:
    assert json.load(resposta)['upload'] is True

pedido = Request(
    BASE + '/api/imagens', data=IMAGEM, method='POST',
    headers={'X-Artbook-Upload': '1', 'Content-Type': 'image/png'},
)
with urlopen(pedido) as resposta:
    assert resposta.status == 201
    caminho = json.load(resposta)['url']

assert caminho == caminho_esperado
try:
    assert destino.read_bytes() == IMAGEM
    with urlopen(BASE + '/' + caminho) as resposta:
        assert resposta.read() == IMAGEM
    print('  ok    imagem enviada, salva e servida de /' + caminho)
finally:
    if not existia:
        destino.unlink(missing_ok=True)
        if not any(destino.parent.iterdir()):
            destino.parent.rmdir()
