#!/usr/bin/env python3
"""Ida e volta das rotas de projeto no servidor já iniciado por check.sh:
criar, abrir, salvar (com revisão), recusar conflito, renomear e excluir.

Usa um nome que ninguém escolheria e apaga a pasta no fim, passe ou falhe.
"""
import io
import json
import shutil
import sys
import zipfile
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

WEB = Path(__file__).resolve().parent
BASE = 'http://127.0.0.1:' + sys.argv[1] + '/api'
NOME, RENOMEADO = 'zz-check-projetos', 'zz-check-projetos-2'


def pedir(metodo, rota, corpo=None, cabecalhos=None):
    dados = None if corpo is None else json.dumps(corpo).encode()
    h = {'Content-Type': 'application/json'} if corpo is not None else {}
    h.update(cabecalhos or {})
    try:
        with urlopen(Request(BASE + rota, data=dados, method=metodo, headers=h)) as r:
            return r.status, json.load(r), r.headers.get('ETag')
    except HTTPError as e:
        return e.code, json.load(e), None


try:
    with urlopen(BASE + '/status') as r:
        assert json.load(r)['projetos'] is True, '/api/status sem projetos'

    conteudo = {'versao': 2, 'literal': False, 'nocite': False,
                'blocks': [{'id': 'b1', 'tipo': 'paragrafo', 'dados': {'texto': 'oi'}}]}
    status, dados, _ = pedir('POST', '/projetos', {'nome': NOME, 'projeto': conteudo})
    assert status == 201 and dados['id'] == NOME, (status, dados)
    assert pedir('POST', '/projetos', {'nome': NOME})[0] == 409, 'nome repetido deveria dar 409'

    status, lido, etag = pedir('GET', '/projetos/' + NOME)
    assert status == 200 and lido['blocks'] == conteudo['blocks'] and etag, (status, lido)

    status, dados, _ = pedir('PUT', '/projetos/' + NOME, {**conteudo, 'blocks': []}, {'If-Match': etag})
    assert status == 200, (status, dados)
    status, dados, _ = pedir('PUT', '/projetos/' + NOME, conteudo, {'If-Match': etag})
    assert status == 409 and dados.get('conflito'), 'revisão velha deveria dar 409'

    status, dados, _ = pedir('POST', f'/projetos/{NOME}/renomear', {'nome': RENOMEADO})
    assert status == 200 and dados['id'] == RENOMEADO, (status, dados)
    assert pedir('DELETE', '/projetos/')[0] == 404, 'id vazio não pode apagar nada'
    assert pedir('DELETE', '/projetos/' + RENOMEADO)[0] == 200
    print('  ok    projeto criado, aberto, salvo, conflito recusado, renomeado e excluído')

    # Pacote LaTeX: classe, fontes, só as imagens usadas e a lista das que faltam.
    tex = ('\\documentclass{artbook}\\begin{document}'
           '\\includegraphics[width=1cm]{_prancha_fig.png}\\includegraphics{imagens/nao-existe.png}'
           '\\end{document}')
    pedido = Request(BASE + '/exportar', method='POST', headers={'Content-Type': 'application/json'},
                     data=json.dumps({'nome': 'Física', 'tex': tex, 'bib': ''}).encode())
    with urlopen(pedido) as r:
        faltando = json.loads(r.headers['X-Artbook-Faltando'])
        nomes = set(zipfile.ZipFile(io.BytesIO(r.read())).namelist())
    assert 'fisica/capitulo.tex' in nomes and 'fisica/artbook.cls' in nomes, nomes
    assert any(n.startswith('fisica/fonts/') for n in nomes), 'sem fontes no pacote'
    assert 'fisica/referencias.bib' not in nomes, '.bib sem \\referencias{} não entra'
    assert faltando == ['_prancha_fig.png', 'imagens/nao-existe.png'] or faltando == ['imagens/nao-existe.png'], faltando
    print('  ok    pacote LaTeX com classe e fontes; imagem ausente avisada')
finally:
    for nome in (NOME, RENOMEADO):
        shutil.rmtree(WEB / 'projetos' / nome, ignore_errors=True)
    pasta = WEB / 'projetos'
    if pasta.is_dir() and not any(pasta.iterdir()):
        pasta.rmdir()
