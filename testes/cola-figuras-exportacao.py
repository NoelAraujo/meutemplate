#!/usr/bin/env python3
"""Prova que o ZIP sinaliza figura P2P ausente sem enviar mídia ao servidor."""
from __future__ import annotations

import io
import json
import socket
import subprocess
import sys
import time
import uuid
import zipfile
from pathlib import Path
from urllib.error import URLError
from urllib.request import Request, urlopen

RAIZ = Path(__file__).resolve().parent.parent
SERVIDOR = RAIZ / 'servidor/serve.py'
LOG = RAIZ / 'testes/logs/cola-figuras.jsonl'


def porta_livre() -> int:
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        return sock.getsockname()[1]


def main() -> int:
    porta = porta_livre()
    processo = subprocess.Popen(
        [sys.executable, str(SERVIDOR), str(porta)],
        stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
    )
    execucao = f'zip-figura-ausente-{uuid.uuid4().hex[:12]}'
    nome = f'p2p-ausente-{uuid.uuid4().hex}.webp'
    url = f'http://127.0.0.1:{porta}/api/exportar'
    tex = rf'\documentclass{{artbook}}\begin{{document}}\includegraphics{{imagens/{nome}}}\end{{document}}'
    evento: dict = {'execucao': execucao, 'caso': 'figura-p2p-ausente-no-servidor', 'referencia': f'imagens/{nome}'}
    try:
        limite = time.monotonic() + 8
        while time.monotonic() < limite:
            if processo.poll() is not None:
                raise RuntimeError('serve.py encerrou antes de iniciar')
            try:
                with urlopen(f'http://127.0.0.1:{porta}/api/status', timeout=.3):
                    break
            except (OSError, URLError):
                time.sleep(.1)
        else:
            raise TimeoutError('serve.py não respondeu ao health check em 8 s')

        corpo = json.dumps({'nome': 'prova-p2p', 'tex': tex, 'bib': ''}).encode()
        pedido = Request(url, data=corpo, method='POST', headers={'Content-Type': 'application/json'})
        with urlopen(pedido, timeout=5) as resposta:
            pacote = zipfile.ZipFile(io.BytesIO(resposta.read()))
            faltando = json.loads(resposta.headers.get('X-Artbook-Faltando') or '[]')
            nomes = pacote.namelist()
            assert resposta.status == 200
            assert f'imagens/{nome}' in faltando, faltando
            assert f'prova-p2p/capitulo.tex' in nomes, nomes
            assert f'prova-p2p/imagens/{nome}' not in nomes, nomes
            assert all(f'imagens/{nome}' not in entrada for entrada in nomes), nomes
            evento.update(resultado='passou', http_status=resposta.status, cabecalho_faltando=faltando,
                          figura_incluida=False, tex_incluido='prova-p2p/capitulo.tex' in nomes)
        print('OK: ZIP parcial identifica a referência P2P ausente em X-Artbook-Faltando')
        print('OK: o pacote não inventa nem inclui bytes de imagem; mantém o capitulo.tex')
        return 0
    except Exception as erro:
        evento.update(resultado='falhou', erro=str(erro))
        raise
    finally:
        if processo.poll() is None:
            processo.terminate()
            try:
                processo.wait(timeout=3)
            except subprocess.TimeoutExpired:
                processo.kill()
        if processo.stdout:
            evento['log_serve_py'] = processo.stdout.read().decode('utf-8', errors='replace')[-4000:]
        LOG.parent.mkdir(parents=True, exist_ok=True)
        with LOG.open('a', encoding='utf-8') as arquivo:
            arquivo.write(json.dumps(evento, ensure_ascii=False) + '\n')


if __name__ == '__main__':
    raise SystemExit(main())
