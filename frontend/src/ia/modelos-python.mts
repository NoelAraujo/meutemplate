/**
 * Helpers Python puro para pacotes portáveis de modelos de grupo.
 *
 * O CLI distribuído continua sendo um único arquivo Python com biblioteca
 * padrão. A integração injeta este bloco no template; mantê-lo aqui permite
 * testar empacotamento, caminhos, compatibilidade e plano de importação sem
 * alterar a CLI enquanto outra mudança estiver em andamento.
 */
export const MODELOS_PYTHON = String.raw`
import copy
import hashlib
import io
import json
import os
import re
import secrets
import stat
import tempfile
import zipfile
import zlib
from pathlib import Path, PurePosixPath

FORMATO_MODELO = 'meutemplate/modelo-grupo/1'
MAX_MODELO_BYTES = 64 * 1024 * 1024
MAX_MODELO_ARQUIVOS = 256
EXTENSOES_IMAGEM = {'.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg', '.pdf'}
CAMPOS_TEXTO_MODELO = {'texto', 'corpo', 'legenda', 'legendaFigura', 'titulo', 'itens', 'latex', 'nota', 'dica'}


def _erro_modelo(codigo, mensagem, **dados):
    erro = ValueError(mensagem)
    erro.codigo = codigo
    erro.dados = dados
    raise erro


def _caminho_relativo_seguro(valor):
    if not isinstance(valor, str) or not valor or '\\' in valor or ':' in valor:
        _erro_modelo('caminho_modelo_invalido', f'Caminho de modelo inválido: {valor!r}.')
    partes = valor.split('/')
    if valor.startswith('/') or any(parte in ('', '.', '..') for parte in partes):
        _erro_modelo('caminho_modelo_invalido', f'Caminho de modelo precisa ser relativo e sem travessia: {valor!r}.')
    return PurePosixPath(*partes)


def _caminhos_de_imagem(objeto):
    encontrados = []
    def visitar(valor):
        if isinstance(valor, dict):
            for chave, filho in valor.items():
                if isinstance(filho, str) and (chave == 'imagem' or
                        (chave == 'caminho' and Path(filho).suffix.lower() in EXTENSOES_IMAGEM)):
                    if filho and not re.match(r'^[a-z][a-z0-9+.-]*:', filho, re.I):
                        encontrados.append((valor, chave, filho))
                else:
                    visitar(filho)
        elif isinstance(valor, list):
            for filho in valor:
                visitar(filho)
    visitar(objeto)
    return encontrados


def _ler_imagens_dos_blocos(blocos, pasta_projeto):
    raiz = Path(pasta_projeto).resolve()
    imagens = {}
    for bloco in blocos:
        for _, _, valor in _caminhos_de_imagem(bloco.get('d') or {}):
            relativo = _caminho_relativo_seguro(valor)
            arquivo = (raiz / Path(*relativo.parts)).resolve()
            if not arquivo.is_relative_to(raiz) or not arquivo.is_file():
                _erro_modelo('imagem_modelo_ausente', f'A imagem {valor!r} não existe dentro de {raiz}.', imagem=valor)
            conteudo = arquivo.read_bytes()
            sha = hashlib.sha256(conteudo).hexdigest()
            extensao = arquivo.suffix.lower()
            nome_zip = f'assets/{sha}{extensao}'
            imagens[valor] = {'arquivo': nome_zip, 'sha256': sha, 'conteudo': conteudo}
    return imagens


def preparar_pacote_modelo(nome, grupo, perfil, configuracao_grupo, blocos, pasta_projeto):
    """Valida tudo e devolve bytes ZIP sem gravar nenhum arquivo."""
    nome = str(nome or '').strip()
    grupo = str(grupo or '').strip()
    if not nome or not grupo or not isinstance(perfil, str) or not perfil:
        _erro_modelo('modelo_invalido', 'Modelo precisa de nome, grupo e perfil de origem.')
    if not isinstance(blocos, list) or not blocos:
        _erro_modelo('modelo_vazio', 'O grupo precisa ter ao menos um bloco.')
    if configuracao_grupo is not None and not isinstance(configuracao_grupo, dict):
        _erro_modelo('config_grupo_invalida', 'A configuração m.material.grupos precisa ser um objeto.')
    copias = copy.deepcopy(blocos)
    for bloco in copias:
        if not isinstance(bloco, dict) or not isinstance(bloco.get('i'), str) or not isinstance(bloco.get('T'), str) or not isinstance(bloco.get('d'), dict):
            _erro_modelo('bloco_modelo_invalido', 'Todo bloco do modelo precisa de i, T e d válidos.')
        if bloco['d'].get('_grupo') != grupo:
            _erro_modelo('grupo_modelo_invalido', f'O bloco {bloco["i"]} não pertence ao grupo {grupo!r}.', id=bloco['i'])
    ids_grupo = {bloco['i'] for bloco in copias}
    for bloco in copias:
        for dados in [bloco.get('d') or {}]:
            alvo = dados.get('blocoLateral') if isinstance(dados, dict) else None
            if alvo and alvo not in ids_grupo:
                _erro_modelo('vinculo_externo_modelo',
                             f'O bloco {bloco["i"]} aponta para {alvo!r}, fora do grupo; remova ou inclua o destino antes de salvar o modelo.',
                             id=bloco['i'], alvo=alvo)
    imagens = _ler_imagens_dos_blocos(copias, pasta_projeto)
    manifesto = {
        'f': FORMATO_MODELO,
        'v': 1,
        'nome': nome,
        'perfilOrigem': perfil,
        'grupoOrigem': grupo,
        'configGrupo': copy.deepcopy(configuracao_grupo or {}),
        'blocos': copias,
        'imagens': {caminho: {k: v for k, v in registro.items() if k != 'conteudo'}
                    for caminho, registro in imagens.items()},
    }
    buffer = io.BytesIO()
    assets = {}
    for registro in imagens.values():
        assets.setdefault(registro['arquivo'], registro['conteudo'])
    with zipfile.ZipFile(buffer, 'w', compression=zipfile.ZIP_DEFLATED) as pacote:
        pacote.writestr('manifesto.json', json.dumps(manifesto, ensure_ascii=False, separators=(',', ':')))
        for nome, conteudo in assets.items():
            pacote.writestr(nome, conteudo)
    dados = buffer.getvalue()
    if len(dados) > MAX_MODELO_BYTES:
        _erro_modelo('modelo_grande', f'O modelo ultrapassa {MAX_MODELO_BYTES // (1024 * 1024)} MiB.')
    return dados, {'nome': nome, 'blocos': [b['i'] for b in copias], 'imagens': len(imagens), 'bytes': len(dados)}


def salvar_pacote_modelo(caminho, dados, substituir=False):
    """Grava um ZIP já validado por troca atômica; por padrão não sobrescreve."""
    destino = Path(caminho)
    destino.parent.mkdir(parents=True, exist_ok=True)
    if destino.exists() and not substituir:
        _erro_modelo('modelo_existente', f'O arquivo {destino} já existe; informe substituição explícita.')
    fd, temporario = tempfile.mkstemp(prefix=f'.{destino.name}.', suffix='.tmp', dir=str(destino.parent))
    try:
        with os.fdopen(fd, 'wb') as saida:
            saida.write(dados)
            saida.flush()
            os.fsync(saida.fileno())
        os.replace(temporario, destino)
    except OSError as erro:
        try:
            os.unlink(temporario)
        except OSError:
            pass
        _erro_modelo('modelo_gravacao_falhou', f'Não consegui gravar o modelo {destino}: {erro}.')


def _ler_entrada_do_zip(arquivo, nome):
    """Lê uma entrada do ZIP convertendo corrupção em erro do contrato.

    zipfile.read levanta BadZipFile (CRC, cabeçalho divergente), zlib.error
    (fluxo deflate quebrado) e NotImplementedError (versão de ZIP
    desconhecida) — nenhuma delas é Falha, e um traceback quebraria o contrato
    de saída JSON da CLI.
    """
    try:
        return arquivo.read(nome)
    except (zipfile.BadZipFile, zlib.error, NotImplementedError, RuntimeError, ValueError, EOFError) as erro:
        _erro_modelo('modelo_zip_invalido', f'O pacote está corrompido em {nome!r}: {erro}.')


def ler_pacote_modelo(dados_ou_caminho):
    """Lê somente manifesto.json e assets declarados, rejeitando entradas extras."""
    dados = dados_ou_caminho if isinstance(dados_ou_caminho, bytes) else Path(dados_ou_caminho).read_bytes()
    if len(dados) > MAX_MODELO_BYTES:
        _erro_modelo('modelo_grande', f'O modelo ultrapassa {MAX_MODELO_BYTES // (1024 * 1024)} MiB.')
    try:
        arquivo = zipfile.ZipFile(io.BytesIO(dados))
    except (zipfile.BadZipFile, OSError, NotImplementedError, ValueError) as erro:
        _erro_modelo('modelo_zip_invalido', f'O arquivo não é um pacote de modelo válido: {erro}.')
    with arquivo:
        infos = arquivo.infolist()
        if len(infos) > MAX_MODELO_ARQUIVOS:
            _erro_modelo('modelo_arquivos_demais', 'O pacote contém arquivos demais.')
        if sum(info.file_size for info in infos) > MAX_MODELO_BYTES:
            _erro_modelo('modelo_grande', 'O conteúdo descompactado ultrapassa 64 MiB.')
        nomes = [info.filename for info in infos]
        if len(nomes) != len(set(nomes)) or 'manifesto.json' not in nomes:
            _erro_modelo('modelo_zip_invalido', 'O pacote precisa de um manifesto único e não pode repetir nomes.')
        for info in infos:
            caminho = _caminho_relativo_seguro(info.filename)
            modo = info.external_attr >> 16
            if stat.S_ISLNK(modo) or not (info.filename == 'manifesto.json' or info.filename.startswith('assets/')):
                _erro_modelo('modelo_zip_invalido', f'Entrada ZIP não permitida: {info.filename!r}.')
            if info.file_size > MAX_MODELO_BYTES:
                _erro_modelo('modelo_grande', f'A entrada {info.filename!r} é grande demais.')
        try:
            manifesto = json.loads(_ler_entrada_do_zip(arquivo, 'manifesto.json'))
        except KeyError as erro:
            _erro_modelo('manifesto_invalido', f'O manifesto do modelo não é JSON válido: {erro}.')
        except ValueError as erro:
            # ValueError com codigo já é erro do contrato (ZIP corrompido):
            # não pode ser reetiquetado como manifesto inválido.
            if getattr(erro, 'codigo', None):
                raise
            _erro_modelo('manifesto_invalido', f'O manifesto do modelo não é JSON válido: {erro}.')
        if not isinstance(manifesto, dict) or manifesto.get('f') != FORMATO_MODELO or manifesto.get('v') != 1:
            _erro_modelo('formato_modelo_invalido', 'Formato ou versão do modelo não suportado.')
        imagens = manifesto.get('imagens')
        blocos = manifesto.get('blocos')
        if (not isinstance(imagens, dict) or not isinstance(blocos, list) or not blocos
                or not isinstance(manifesto.get('nome'), str) or not manifesto['nome'].strip()
                or not isinstance(manifesto.get('grupoOrigem'), str) or not manifesto['grupoOrigem'].strip()
                or not isinstance(manifesto.get('perfilOrigem'), str) or not manifesto['perfilOrigem'].strip()
                or not isinstance(manifesto.get('configGrupo'), dict)):
            _erro_modelo('manifesto_invalido', 'O manifesto precisa declarar nome, grupo, perfil, configuração, blocos e imagens válidos.')
        ids_modelo = set()
        for bloco in blocos:
            if (not isinstance(bloco, dict) or not isinstance(bloco.get('i'), str) or not bloco['i']
                    or not isinstance(bloco.get('T'), str) or not isinstance(bloco.get('d'), dict)
                    or bloco['d'].get('_grupo') != manifesto['grupoOrigem']):
                _erro_modelo('manifesto_invalido', 'Bloco inválido ou fora do grupo declarado no manifesto.')
            if bloco['i'] in ids_modelo:
                _erro_modelo('modelo_ids_invalidos', f'ID duplicado no manifesto: {bloco["i"]!r}.')
            ids_modelo.add(bloco['i'])
        esperados = {'manifesto.json'}
        conteudos = {}
        for origem, registro in imagens.items():
            _caminho_relativo_seguro(origem)
            if not isinstance(registro, dict) or set(registro) != {'arquivo', 'sha256'}:
                _erro_modelo('manifesto_invalido', f'Metadados de imagem inválidos para {origem!r}.')
            nome = registro['arquivo']
            caminho_zip = _caminho_relativo_seguro(nome)
            if not nome.startswith('assets/') or len(caminho_zip.parts) != 2:
                _erro_modelo('manifesto_invalido', f'Caminho de asset inválido: {nome!r}.')
            esperados.add(nome)
            try:
                conteudo = _ler_entrada_do_zip(arquivo, nome)
            except KeyError:
                _erro_modelo('asset_ausente', f'O pacote não contém {nome!r}.')
            if hashlib.sha256(conteudo).hexdigest() != registro['sha256']:
                _erro_modelo('asset_corrompido', f'Hash divergente para {origem!r}.')
            conteudos[origem] = conteudo
        if set(nomes) != esperados:
            _erro_modelo('modelo_zip_invalido', 'O ZIP contém arquivo extra ou arquivo de imagem não declarado.')
        return manifesto, conteudos


def _substituir_campos(objeto, chaves, mapa):
    if isinstance(objeto, dict):
        for chave, valor in list(objeto.items()):
            if chave in chaves and isinstance(valor, str) and valor in mapa:
                objeto[chave] = mapa[valor]
            else:
                _substituir_campos(valor, chaves, mapa)
    elif isinstance(objeto, list):
        for valor in objeto:
            _substituir_campos(valor, chaves, mapa)


def _etiquetas(objeto):
    achadas = []
    if isinstance(objeto, dict):
        for chave, valor in objeto.items():
            if chave == 'etiqueta' and isinstance(valor, str) and valor:
                achadas.append(valor)
            else:
                achadas.extend(_etiquetas(valor))
    elif isinstance(objeto, list):
        for valor in objeto:
            achadas.extend(_etiquetas(valor))
    return achadas


def _trocar_refs_textuais(objeto, mapa):
    if isinstance(objeto, dict):
        for chave, valor in list(objeto.items()):
            if chave in CAMPOS_TEXTO_MODELO and isinstance(valor, str):
                for antiga, nova in mapa.items():
                    valor = valor.replace('\\ref{' + antiga + '}', '\\ref{' + nova + '}')
                    valor = valor.replace('\\eqref{' + antiga + '}', '\\eqref{' + nova + '}')
                objeto[chave] = valor
            else:
                _trocar_refs_textuais(valor, mapa)
    elif isinstance(objeto, list):
        for valor in objeto:
            _trocar_refs_textuais(valor, mapa)


def planejar_importacao_modelo(dados_modelo, pasta_destino, perfil_destino, tipos_destino,
                               ids_existentes=(), etiquetas_existentes=(), grupos_existentes=(),
                               validar_bloco=None, nome_grupo=None, gerar_id=None):
    """Valida e prepara blocos/assets em memória; não escreve projeto nem imagem."""
    manifesto, conteudos = ler_pacote_modelo(dados_modelo)
    if not isinstance(tipos_destino, dict):
        _erro_modelo('schema_destino_invalido', 'O schema de destino precisa mapear tipos para perfil permitido.')
    blocos = copy.deepcopy(manifesto['blocos'])
    erros = []
    for bloco in blocos:
        tipo = bloco.get('T') if isinstance(bloco, dict) else None
        perfis = tipos_destino.get(tipo)
        if perfis is None:
            erros.append(f'Tipo {tipo!r} não existe no template de destino.')
        elif perfis and perfil_destino not in perfis:
            erros.append(f'Tipo {tipo!r} não é compatível com o perfil {perfil_destino!r}.')
        elif validar_bloco:
            try:
                validar_bloco(bloco, tipo)
            except (ValueError, TypeError) as erro:
                erros.append(f'Bloco {bloco.get("i", "?")}: {erro}')
        for _, _, caminho in _caminhos_de_imagem((bloco or {}).get('d') or {}):
            if caminho not in conteudos:
                erros.append(f'Imagem local {caminho!r} não está incluída no pacote.')
    if erros:
        _erro_modelo('modelo_incompativel', 'O modelo não é compatível com o projeto de destino.', incompatibilidades=erros)

    usados_ids = set(ids_existentes)
    id_map = {}
    gerador = gerar_id or (lambda: 'b' + secrets.token_hex(6))
    for bloco in blocos:
        antigo = bloco.get('i')
        if not isinstance(antigo, str) or not antigo or antigo in id_map:
            _erro_modelo('modelo_ids_invalidos', 'Os IDs do modelo precisam ser únicos e não vazios.')
        novo = gerador()
        while not isinstance(novo, str) or not novo or novo in usados_ids:
            novo = gerador()
        usados_ids.add(novo)
        id_map[antigo] = novo
    for bloco in blocos:
        bloco['i'] = id_map[bloco['i']]

    etiquetas_origem = []
    for bloco in blocos:
        etiquetas_origem.extend(_etiquetas(bloco.get('d') or {}))
    if len(etiquetas_origem) != len(set(etiquetas_origem)):
        _erro_modelo('modelo_etiquetas_duplicadas', 'O grupo contém etiquetas repetidas e não pode virar modelo sem ambiguidade.')
    usadas_etiquetas = set(etiquetas_existentes)
    etiqueta_map = {}
    for antiga in etiquetas_origem:
        nova = antiga + '-modelo'
        contador = 2
        while nova in usadas_etiquetas:
            nova = f'{antiga}-modelo-{contador}'
            contador += 1
        usadas_etiquetas.add(nova)
        etiqueta_map[antiga] = nova
    for bloco in blocos:
        dados = bloco.get('d') or {}
        for chave in ('blocoLateral',):
            if isinstance(dados.get(chave), str) and dados[chave] in id_map:
                dados[chave] = id_map[dados[chave]]
        _substituir_campos(dados, {'etiqueta'}, etiqueta_map)
        _trocar_refs_textuais(dados, etiqueta_map)

    grupo_origem = manifesto.get('grupoOrigem')
    base = str(nome_grupo or grupo_origem or 'grupo').strip()
    if not base:
        _erro_modelo('grupo_modelo_invalido', 'O nome do grupo de destino não pode ser vazio.')
    grupos_usados = set(grupos_existentes)
    grupo = base
    if grupo in grupos_usados:
        grupo = f'{base}-copia'
        contador = 2
        while grupo in grupos_usados:
            grupo = f'{base}-copia-{contador}'
            contador += 1
    configuracao = copy.deepcopy(manifesto.get('configGrupo') or {})
    _substituir_campos(blocos, {'_grupo'}, {grupo_origem: grupo})
    for bloco in blocos:
        if (bloco.get('d') or {}).get('_grupo') == grupo_origem:
            bloco['d']['_grupo'] = grupo

    raiz = Path(pasta_destino).resolve()
    arquivos = {}
    caminhos_imagem = {}
    for origem, conteudo in conteudos.items():
        relativo = _caminho_relativo_seguro(origem)
        original = (raiz / Path(*relativo.parts)).resolve()
        if not original.is_relative_to(raiz):
            _erro_modelo('caminho_destino_invalido', f'O caminho {origem!r} sai da pasta do projeto.')
        if original.is_file() and original.read_bytes() == conteudo:
            destino_rel = str(relativo)
        elif not original.exists() and str(relativo) not in arquivos:
            destino_rel = str(relativo)
            arquivos[destino_rel] = conteudo
        else:
            sha = hashlib.sha256(conteudo).hexdigest()
            extensao = Path(origem).suffix.lower()
            destino_rel = f'imagens/{sha[:24]}{extensao}'
            destino = (raiz / destino_rel).resolve()
            if not destino.is_relative_to(raiz):
                _erro_modelo('caminho_destino_invalido', 'O destino hash da imagem saiu da pasta do projeto.')
            if destino.exists():
                if destino.read_bytes() != conteudo:
                    destino_rel = f'imagens/{sha}{extensao}'
                    destino = (raiz / destino_rel).resolve()
                    if destino.exists() and destino.read_bytes() != conteudo:
                        _erro_modelo('colisao_imagem', f'Já existe um arquivo diferente em {destino_rel!r}.')
                    if not destino.exists():
                        arquivos[destino_rel] = conteudo
            elif destino_rel not in arquivos:
                arquivos[destino_rel] = conteudo
        caminhos_imagem[origem] = destino_rel
    for bloco in blocos:
        for recipiente, chave, valor in _caminhos_de_imagem(bloco.get('d') or {}):
            if valor in caminhos_imagem:
                recipiente[chave] = caminhos_imagem[valor]

    return {
        'blocos': blocos,
        'grupo': grupo,
        'configGrupo': configuracao,
        'imagens': arquivos,
        'reutilizadas': [origem for origem, destino in caminhos_imagem.items() if destino == origem and destino not in arquivos],
        'ids': list(id_map.values()),
        'etiquetas': etiqueta_map,
        'perfilOrigem': manifesto.get('perfilOrigem'),
        'perfilDestino': perfil_destino,
    }


def gravar_imagens_do_plano(plano, pasta_destino):
    """Instala assets sem substituir nada; se qualquer etapa falhar, desfaz os novos."""
    raiz = Path(pasta_destino).resolve()
    preparar = []
    diretorios_novos = []
    criados = []
    temporarios = []
    try:
        for relativo, conteudo in (plano.get('imagens') or {}).items():
            destino_rel = _caminho_relativo_seguro(relativo)
            destino = (raiz / Path(*destino_rel.parts)).resolve()
            if not destino.is_relative_to(raiz):
                _erro_modelo('caminho_destino_invalido', f'O destino {relativo!r} sai da pasta do projeto.')
            if destino.exists():
                if destino.is_file() and destino.read_bytes() == conteudo:
                    continue
                _erro_modelo('colisao_imagem', f'Não vou sobrescrever o arquivo existente {relativo!r}.')
            preparar.append((relativo, destino, conteudo))
        for _, destino, _ in preparar:
            faltantes = []
            pai = destino.parent
            while not pai.exists() and pai != raiz:
                faltantes.append(pai)
                pai = pai.parent
            destino.parent.mkdir(parents=True, exist_ok=True)
            diretorios_novos.extend(reversed(faltantes))
        for _, destino, conteudo in preparar:
            fd, temporario = tempfile.mkstemp(prefix=f'.{destino.name}.', suffix='.tmp', dir=str(destino.parent))
            temporarios.append(temporario)
            with os.fdopen(fd, 'wb') as saida:
                saida.write(conteudo)
                saida.flush()
                os.fsync(saida.fileno())
        for (_, destino, conteudo), temporario in zip(preparar, temporarios):
            if destino.exists():
                if destino.is_file() and destino.read_bytes() == conteudo:
                    os.unlink(temporario)
                    continue
                _erro_modelo('colisao_imagem', f'Não vou sobrescrever o arquivo que apareceu em {destino}.')
            os.replace(temporario, destino)
            criados.append((destino, conteudo))
        return [str(destino) for destino, _ in criados]
    except Exception:
        reverter_imagens_modelo({'criados': criados}, raiz)
        raise
    finally:
        for temporario in temporarios:
            try:
                os.unlink(temporario)
            except OSError:
                pass
        for diretorio in reversed(diretorios_novos):
            try:
                diretorio.rmdir()
            except OSError:
                pass


def reverter_imagens_modelo(plano, pasta_destino):
    """Remove somente os assets novos desta operação que ainda têm os bytes esperados."""
    raiz = Path(pasta_destino).resolve()
    for destino, conteudo in reversed(plano.get('criados') or []):
        caminho = Path(destino)
        if not caminho.is_absolute():
            caminho = raiz / caminho
        caminho = caminho.resolve()
        if caminho.is_relative_to(raiz) and caminho.is_file() and caminho.read_bytes() == conteudo:
            caminho.unlink()
`;
