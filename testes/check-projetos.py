#!/usr/bin/env python3
"""Ida e volta das rotas de projeto no servidor já iniciado por check.sh:
criar, abrir, salvar (com revisão), recusar conflito, renomear e excluir.

Usa um nome que ninguém escolheria e apaga a pasta no fim, passe ou falhe.
"""
import io
import json
import os
import shutil
import sys
import zipfile
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

WEB = Path(__file__).resolve().parent.parent   # web/
sys.path.insert(0, str(WEB / 'servidor'))
from projeto_ndjson import codificar as codificar_ndjson
from projeto_ndjson import decodificar as decodificar_ndjson

BASE = 'http://127.0.0.1:' + sys.argv[1] + '/api'
NOME, RENOMEADO, COM_IMAGEM = 'zz-check-projetos', 'zz-check-projetos-2', 'zz-check-imagens'
ESPERA = WEB.parent / 'imagens'
criadas_na_espera = []


def enviar_imagem(projeto=''):
    """Um "PNG" único (o servidor só confere a assinatura): hash novo a cada vez."""
    corpo = b'\x89PNG\r\n\x1a\n' + os.urandom(32)
    pedido = Request(BASE + '/imagens', data=corpo, method='POST', headers={
        'X-Artbook-Upload': '1', 'X-Artbook-Projeto': projeto, 'Content-Type': 'image/png'})
    with urlopen(pedido) as r:
        return json.load(r)['url'], corpo


def pedir(metodo, rota, corpo=None, cabecalhos=None, ndjson=False):
    dados = None if corpo is None else (corpo if isinstance(corpo, bytes) else json.dumps(corpo).encode())
    h = ({'Content-Type': 'application/x-ndjson'} if ndjson else
         {'Content-Type': 'application/json'} if corpo is not None else {})
    h.update(cabecalhos or {})
    try:
        with urlopen(Request(BASE + rota, data=dados, method=metodo, headers=h)) as r:
            conteudo = r.read()
            resposta = (conteudo.decode('utf-8') if r.headers.get('Content-Type', '').startswith('application/x-ndjson')
                        else json.loads(conteudo) if conteudo else None)
            return r.status, resposta, r.headers.get('ETag')
    except HTTPError as e:
        return e.code, json.load(e), None


try:
    with urlopen(BASE + '/status') as r:
        assert json.load(r)['projetos'] is True, '/api/status sem projetos'

    conteudo = {'versao': 4, 'literal': False, 'nocite': False,
                'estilo': {'id': 'artbook', 'versao': 1}, 'metadadosAcademicos': {},
                'blocks': [{'id': 'b1', 'tipo': 'paragrafo', 'dados': {'texto': 'oi'}}]}
    texto = codificar_ndjson(conteudo)
    status, dados, _ = pedir('POST', '/projetos?nome=' + NOME, texto, ndjson=True)
    assert status == 201 and dados['id'] == NOME, (status, dados)
    assert pedir('POST', '/projetos?nome=' + NOME, texto, ndjson=True)[0] == 409, 'nome repetido deveria dar 409'

    status, lido, etag = pedir('GET', '/projetos/' + NOME)
    assert status == 200 and decodificar_ndjson(lido)['blocks'] == conteudo['blocks'] and etag, (status, lido)

    vazio = codificar_ndjson({**conteudo, 'blocks': []})
    status, dados, _ = pedir('PUT', '/projetos/' + NOME, vazio, {'If-Match': etag}, ndjson=True)
    assert status == 200, (status, dados)
    status, dados, _ = pedir('PUT', '/projetos/' + NOME, texto, {'If-Match': etag}, ndjson=True)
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

    # Imagens dentro do projeto: enviada sem projeto (espera) e copiada ao criar;
    # enviada com projeto aberto, gravada direto nele; servida e exportada de lá.
    url_espera, _ = enviar_imagem()
    criadas_na_espera.append(ESPERA / url_espera.split('/')[1])
    figura = {'id': 'f1', 'tipo': 'figura', 'dados': {'imagem': url_espera}}
    com_figura = codificar_ndjson({**conteudo, 'blocks': [figura]})
    status, dados, _ = pedir('POST', '/projetos?nome=' + COM_IMAGEM, com_figura, ndjson=True)
    assert status == 201, (status, dados)
    pasta = WEB / 'projetos' / COM_IMAGEM / 'imagens'
    assert (pasta / url_espera.split('/')[1]).is_file(), 'criar não copiou a imagem para o projeto'

    url_proj, corpo = enviar_imagem(COM_IMAGEM)
    nome_proj = url_proj.split('/')[1]
    assert (pasta / nome_proj).is_file() and not (ESPERA / nome_proj).exists(), 'envio com projeto foi para fora dele'
    with urlopen(BASE.replace('/api', '/') + url_proj) as r:
        assert r.read() == corpo, 'a folha não acha a imagem dentro do projeto'
    tex = '\\documentclass{artbook}\\begin{document}\\includegraphics{%s}\\end{document}' % url_proj
    pedido = Request(BASE + '/exportar', method='POST', headers={'Content-Type': 'application/json'},
                     data=json.dumps({'nome': 'x', 'projeto': COM_IMAGEM, 'tex': tex}).encode())
    with urlopen(pedido) as r:
        assert json.loads(r.headers['X-Artbook-Faltando']) == []
        assert 'x/' + url_proj in zipfile.ZipFile(io.BytesIO(r.read())).namelist()

    # Excluir o projeto aberto (o editor manda ?manter-imagens=1): as imagens voltam à espera.
    criadas_na_espera.append(ESPERA / nome_proj)
    assert pedir('DELETE', f'/projetos/{COM_IMAGEM}?manter-imagens=1')[0] == 200
    assert (ESPERA / nome_proj).is_file(), 'imagem do projeto aberto sumiu ao excluí-lo'
    print('  ok    imagens dentro do projeto: copiadas ao criar, enviadas, servidas, exportadas')

    # Imagens órfãs: a imagem na espera não está em nenhum projeto.
    status, dados_orfas, _ = pedir('GET', '/imagens/orfas')
    assert status == 200 and any(o['nome'] == nome_proj for o in dados_orfas['orfas']), dados_orfas
    status, limpo, _ = pedir('POST', '/imagens/limpar-orfas', None, {'X-Artbook-Upload': '1'})
    assert status == 200 and limpo['totalRemovidas'] >= 1, limpo
    assert not (ESPERA / nome_proj).exists(), 'limpeza não apagou a imagem órfã'
    print('  ok    imagens órfãs: auditadas e limpas com sucesso')
finally:
    for imagem in criadas_na_espera:
        imagem.unlink(missing_ok=True)
    for nome in (NOME, RENOMEADO, COM_IMAGEM):
        shutil.rmtree(WEB / 'projetos' / nome, ignore_errors=True)
    pasta = WEB / 'projetos'
    if pasta.is_dir() and not any(pasta.iterdir()):
        pasta.rmdir()
