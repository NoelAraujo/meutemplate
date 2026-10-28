import hashlib
import io
import json
import tempfile
import zipfile
from pathlib import Path


def exigir(condicao, mensagem):
    if not condicao:
        raise AssertionError(mensagem)


with tempfile.TemporaryDirectory(prefix='modelo-artbook-') as temporario:
    raiz = Path(temporario)
    origem = raiz / 'origem'
    destino = raiz / 'destino'
    (origem / 'imagens').mkdir(parents=True)
    (destino / 'imagens').mkdir(parents=True)
    novo = b'conteudo diferente'
    igual = b'imagem compartilhada'
    (origem / 'imagens' / 'colisao.png').write_bytes(novo)
    (origem / 'imagens' / 'igual.png').write_bytes(igual)
    (origem / 'imagens' / 'igual-copia.png').write_bytes(igual)
    (destino / 'imagens' / 'colisao.png').write_bytes(b'arquivo antigo do destino')
    (destino / 'imagens' / 'igual.png').write_bytes(igual)
    blocos = [
        {'i': 'p1', 'T': 'p', 'd': {'texto': 'Veja \\ref{fig:a}.', '_grupo': 'g'}},
        {'i': 'n1', 'T': 'n', 'd': {'titulo': 'Nota', 'blocoLateral': 'p1', '_grupo': 'g'}},
        {'i': 'f1', 'T': 'f', 'd': {'imagem': 'imagens/colisao.png', 'legenda': 'Colisão', 'etiqueta': 'fig:a', '_grupo': 'g'}},
        {'i': 'f2', 'T': 'f', 'd': {'imagem': 'imagens/igual.png', 'legenda': 'Igual', '_grupo': 'g'}},
        {'i': 'f3', 'T': 'f', 'd': {'imagem': 'imagens/igual-copia.png', 'legenda': 'Igual 2', '_grupo': 'g'}},
    ]
    config = {'tipo': 'proposto', 'papel': 'enunciado', 'ocultoNaImpressao': False, 'campoFuturo': {'x': 1}}
    dados_zip, resumo = preparar_pacote_modelo('Atividade', 'g', 'artbook', config, blocos, origem)
    exigir(resumo['imagens'] == 3, 'contagem de imagens')
    modelo, conteudos = ler_pacote_modelo(dados_zip)
    exigir(modelo['configGrupo'] == config, 'configuração do grupo preservada')
    exigir(modelo['perfilOrigem'] == 'artbook', 'perfil de origem no manifesto')
    with zipfile.ZipFile(io.BytesIO(dados_zip)) as pacote:
        esperados = {'manifesto.json'} | {registro['arquivo'] for registro in modelo['imagens'].values()}
        exigir(set(pacote.namelist()) == esperados, 'ZIP contém só manifesto e assets declarados')

    destino_modelo = raiz / 'modelos' / 'atividade.zip'
    salvar_pacote_modelo(destino_modelo, dados_zip)
    exigir(destino_modelo.is_file(), 'salvar modelo grava pacote')
    try:
        salvar_pacote_modelo(destino_modelo, dados_zip)
    except ValueError as erro:
        exigir(erro.codigo == 'modelo_existente', 'não sobrescreve modelo sem pedido explícito')
    else:
        raise AssertionError('sobrescreveu modelo existente')

    ids = iter(['novo1', 'novo2', 'novo3', 'novo4', 'novo5'])
    plano = planejar_importacao_modelo(
        dados_zip, destino, 'artbook', {'p': [], 'n': [], 'f': []},
        ids_existentes=['ocupado'], etiquetas_existentes=['fig:a-modelo'],
        grupos_existentes=['g', 'g-copia'],
        validar_bloco=lambda bloco, tipo: exigir(isinstance(bloco['d'], dict), 'schema callback'),
        gerar_id=lambda: next(ids),
    )
    exigir(plano['grupo'] == 'g-copia-2', 'nome de grupo de destino único')
    exigir(plano['configGrupo'] == config, 'configuração pronta para m.material.grupos')
    exigir(len(set(plano['ids'])) == 5 and not (set(plano['ids']) & {'ocupado', 'p1', 'n1', 'f1', 'f2', 'f3'}), 'IDs novos')
    exigir([bloco['d']['_grupo'] for bloco in plano['blocos']] == ['g-copia-2'] * 5, 'marca dos blocos acompanha o grupo')
    nota = next(bloco for bloco in plano['blocos'] if bloco['T'] == 'n')
    exigir(nota['d']['blocoLateral'] == plano['ids'][0], 'vínculo interno remapeado')
    figura = next(bloco for bloco in plano['blocos'] if bloco['d'].get('etiqueta'))
    exigir(figura['d']['etiqueta'] == 'fig:a-modelo-2', 'etiqueta conflitada renomeada')
    texto = next(bloco for bloco in plano['blocos'] if bloco['T'] == 'p')['d']['texto']
    exigir(texto == 'Veja \\ref{fig:a-modelo-2}.', 'referência interna atualizada')
    imagem_colisao = next(bloco['d']['imagem'] for bloco in plano['blocos'] if bloco['d'].get('legenda') == 'Colisão')
    exigir(imagem_colisao.startswith('imagens/') and imagem_colisao != 'imagens/colisao.png', 'colisão usa nome hash')
    exigir((destino / 'imagens' / 'colisao.png').read_bytes() == b'arquivo antigo do destino', 'nunca sobrescreve imagem diferente')
    exigir(plano['imagens'][imagem_colisao] == novo, 'bytes prontos para gravação')
    exigir('imagens/igual.png' in plano['reutilizadas'], 'imagem idêntica é reutilizada')
    exigir(not (destino / imagem_colisao).exists(), 'planejar não grava imagens')

    try:
        planejar_importacao_modelo(dados_zip, destino, 'unip', {'p': [], 'n': [], 'f': ['ita']})
    except ValueError as erro:
        exigir(erro.codigo == 'modelo_incompativel', 'template incompatível recusado')
    else:
        raise AssertionError('aceitou tipo incompatível')
    exigir(not (destino / imagem_colisao).exists(), 'falha de validação não deixa arquivo parcial')

    sem_imagem = [{'i': 'x', 'T': 'f', 'd': {'imagem': 'imagens/ausente.png', '_grupo': 'g'}}]
    try:
        preparar_pacote_modelo('Quebrado', 'g', 'artbook', {}, sem_imagem, origem)
    except ValueError as erro:
        exigir(erro.codigo == 'imagem_modelo_ausente', 'imagem ausente recusada ao salvar')
    else:
        raise AssertionError('aceitou imagem ausente')
    exigir(not (raiz / 'Quebrado.zip').exists(), 'falha ao preparar não cria pacote')

    vinculo_externo = [{'i': 'x', 'T': 'n', 'd': {'blocoLateral': 'fora', '_grupo': 'g'}}]
    try:
        preparar_pacote_modelo('Vínculo', 'g', 'artbook', {}, vinculo_externo, origem)
    except ValueError as erro:
        exigir(erro.codigo == 'vinculo_externo_modelo', 'vínculo fora do grupo sinalizado')
    else:
        raise AssertionError('aceitou vínculo para ID externo')

    malicioso = io.BytesIO()
    with zipfile.ZipFile(malicioso, 'w') as pacote:
        pacote.writestr('manifesto.json', '{}')
        pacote.writestr('../fora.txt', 'não')
    try:
        ler_pacote_modelo(malicioso.getvalue())
    except ValueError as erro:
        exigir(erro.codigo == 'caminho_modelo_invalido', 'travessia no ZIP recusada')
    else:
        raise AssertionError('aceitou caminho ZIP inseguro')
