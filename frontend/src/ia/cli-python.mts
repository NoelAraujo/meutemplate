import { CATALOGO } from '../blocks/catalogo.mts';
import { FORMATOS_NDJSON_ACEITOS } from '../projeto.mts';
import { POS_TEXTUAIS_POR_PERFIL } from '../perfis/pos-textuais.mts';

const METADADOS = JSON.stringify(CATALOGO.map(({ tipo, chaveCurta, nome, aliases, perfis }) => ({
  tipo, chave: chaveCurta ?? tipo, nome, aliases, perfis: perfis ?? [],
}))).replace(/</gu, '\\u003c');

/**
 * O esquema de apêndice/anexo por perfil, injetado no Python. Vem da fonte
 * única (`perfis/pos-textuais.mts`) para o `artbook.py` gravado na pasta NÃO
 * poder divergir das regras que a skill ensina — foi essa divergência que
 * rejeitava o `_posTextual` da UNIFESP.
 */
const POS_TEXTUAIS_JSON = JSON.stringify(POS_TEXTUAIS_POR_PERFIL).replace(/</gu, '\\u003c');

/** Tupla Python dos cabeçalhos aceitos — a MESMA lista que o editor usa. */
const FORMATOS_PYTHON = `(${FORMATOS_NDJSON_ACEITOS.map((formato) => `'${formato}'`).join(', ')})`;

const NUMERO_LATEX = String.raw`-?\d+(?:\.\d+|\{,\}\d+)?`;

/**
 * Condição inicial de EDO no fim do latex de uma equação-figura: ", y(0) = 1",
 * ", y'(0) = 0", ",\ x(2) = -0{,}5", ", y(0) = \frac{1}{2}". É o que o motor
 * de figuras lê para desenhar a solução que passa por ela. Expressão regular
 * válida em Python e em JS, e sem aspas duplas: a CLI e o conferidor do
 * AGENTS.md a escrevem como r"…". Uma fonte só, para os dois concordarem.
 */
export const REGEX_CONDICAO_INICIAL = String.raw`\s*[,;](?:\\[ ,;!]|\s)*(?:\\dot\{?[a-zA-Z]\}?|[a-zA-Z]+'*)\s*\(\s*${NUMERO_LATEX}\s*\)\s*=\s*(?:-?\\frac\{${NUMERO_LATEX}\}\{${NUMERO_LATEX}\}|${NUMERO_LATEX})`;

/** CLI standalone: Python 3 + biblioteca padrão; o schema continua sendo o do editor. */
export const FONTE_CLI_PYTHON = String.raw`#!/usr/bin/env python3
# gerado pelo editor Artbook: instrucoes v__VERSAO__
"""Edite um projeto Artbook NDJSON preservando IDs, linhas intocadas e backups.

Exemplo de nota lateral vinculada a um bloco existente (perfil Artbook):
  python3 artbook.py inserir --tipo nota-lateral --depois bpar0001 --set titulo=Observação --set corpo=Detalhe --set blocoLateral=bpar0001 --simular
  python3 artbook.py alterar --id ID_NOTA --set blocoLateral=ID_BLOCO --simular
Remova --simular para gravar; --set blocoLateral= volta à posição automática.
"""
import argparse
import csv
import hashlib
import json
import math
import os
import re
import secrets
import sys
import tempfile
import unicodedata
from pathlib import Path

VERSAO = 1
TIPOS = json.loads(r'''__CATALOGO_JSON__''')
MAX_PROJETO = 64 * 1024 * 1024
MAX_BLOCOS = 3000

# Blocos pre-textuais que ANCORAM os elementos pos-textuais (apendice/anexo) e o
# grupo de cada um. O mecanismo e o mesmo na UNIP, na UNIFESP e na USP; muda o
# rotulo (letra maiuscula x numero consecutivo), o nome do grupo e a chave do
# bloco. A tabela vem de perfis/pos-textuais.mts, que e a fonte UNICA deste
# esquema — a skill do template e o paginador leem a MESMA lista. Sem isso o
# validador conhecia so a UNIP e recusava o _posTextual que a skill da UNIFESP
# manda usar: a skill ensinava uma coisa e o script entregue ao lado negava.
POS_TEXTUAIS = json.loads(r'''__POS_TEXTUAIS_JSON__''')


class Falha(Exception):
    def __init__(self, codigo, mensagem, **detalhes):
        super().__init__(mensagem)
        self.codigo = codigo
        self.detalhes = detalhes


def responder(valor, codigo=0):
    print(json.dumps(valor, ensure_ascii=False, indent=2))
    raise SystemExit(codigo)


def falhar(codigo, mensagem, **detalhes):
    raise Falha(codigo, mensagem, **detalhes)


def normalizar_nome(texto):
    return ''.join(c for c in unicodedata.normalize('NFD', texto.lower())
                   if unicodedata.category(c) != 'Mn').strip()


def carregar_schema(caminho):
    try:
        schema = json.loads(caminho.read_text(encoding='utf-8'), parse_constant=lambda x: (_ for _ in ()).throw(ValueError(x)))
    except (OSError, ValueError, json.JSONDecodeError) as erro:
        falhar('schema_invalido', f'Não consegui ler o schema {caminho}: {erro}')
    if not isinstance(schema, dict) or not isinstance(schema.get('oneOf'), list):
        falhar('schema_invalido', 'O arquivo não contém o schema Artbook gerado pelo editor.')
    return schema


def variantes(schema):
    return schema['oneOf']


def alternativa_tipo(schema, tipo):
    for variante in variantes(schema):
        constante = variante.get('properties', {}).get('T', {}).get('const')
        if constante == tipo:
            return variante
    return None


def resolver_tipo(nome, schema, perfil, inserir=False):
    normalizado = normalizar_nome(nome)
    correspondencias = [t for t in TIPOS if normalizar_nome(t['tipo']) == normalizado
                       or normalizar_nome(t['nome']) == normalizado
                       or any(normalizar_nome(a) == normalizado for a in t['aliases'])
                       or t['chave'] == nome]
    if len(correspondencias) != 1:
        falhar('tipo_desconhecido', f'Tipo ausente ou ambíguo: {nome!r}.', tipos=[t['tipo'] for t in TIPOS])
    item = correspondencias[0]
    if item['perfis'] and perfil not in item['perfis']:
        falhar('tipo_fora_do_perfil', f'O tipo {item["tipo"]} não pertence ao perfil {perfil}.')
    if inserir and item['tipo'].startswith('pretextuais-'):
        falhar('pretextual_existente', f'{item["tipo"]} é um bloco único: altere o bloco que já existe.')
    variante = alternativa_tipo(schema, item['chave'])
    if variante is None:
        falhar('tipo_fora_do_schema', f'O schema deste projeto não declara o tipo {item["tipo"]}.')
    return item, variante


def validar_schema(valor, regra, caminho='$'):
    """Valida o subconjunto completo usado pelo schema Artbook, sem dependências."""
    if 'const' in regra and valor != regra['const']:
        raise ValueError(f'{caminho}: esperado {regra["const"]!r}.')
    if 'enum' in regra and valor not in regra['enum']:
        raise ValueError(f'{caminho}: valor fora da lista permitida.')
    tipo = regra.get('type')
    tipos = tipo if isinstance(tipo, list) else [tipo]
    tipos = [t for t in tipos if t]
    if tipos:
        ok = any(
            (t == 'null' and valor is None)
            or (t == 'object' and isinstance(valor, dict))
            or (t == 'array' and isinstance(valor, list))
            or (t == 'string' and isinstance(valor, str))
            or (t == 'boolean' and type(valor) is bool)
            or (t == 'integer' and type(valor) is int)
            or (t == 'number' and type(valor) in (int, float) and math.isfinite(valor))
            for t in tipos)
        if not ok:
            raise ValueError(f'{caminho}: tipo inválido, esperado {" ou ".join(tipos)}.')
    if isinstance(valor, str):
        if len(valor) < regra.get('minLength', 0):
            raise ValueError(f'{caminho}: texto vazio.')
        if 'pattern' in regra and not re.search(regra['pattern'], valor):
            raise ValueError(f'{caminho}: formato inválido.')
    if 'anyOf' in regra:
        for alternativa in regra['anyOf']:
            try:
                validar_schema(valor, alternativa, caminho)
                break
            except ValueError:
                continue
        else:
            raise ValueError(f'{caminho}: nenhum dos formatos permitidos foi atendido.')
    if 'oneOf' in regra:
        acertos = 0
        for alternativa in regra['oneOf']:
            try:
                validar_schema(valor, alternativa, caminho)
                acertos += 1
            except ValueError:
                continue
        if acertos != 1:
            raise ValueError(f'{caminho}: esperado exatamente um formato válido.')
    if isinstance(valor, dict):
        obrigatorios = regra.get('required', [])
        faltantes = [k for k in obrigatorios if k not in valor]
        if faltantes:
            raise ValueError(f'{caminho}: faltam campos {", ".join(faltantes)}.')
        propriedades = regra.get('properties', {})
        for chave, conteudo in valor.items():
            if chave not in propriedades:
                if regra.get('additionalProperties') is False:
                    raise ValueError(f'{caminho}.{chave}: campo desconhecido.')
                continue
            validar_schema(conteudo, propriedades[chave], f'{caminho}.{chave}')
    if isinstance(valor, list) and 'items' in regra:
        for indice, conteudo in enumerate(valor):
            validar_schema(conteudo, regra['items'], f'{caminho}[{indice}]')


def completar_defaults(valor, regra):
    if isinstance(valor, dict):
        propriedades = regra.get('properties', {})
        for chave, spec in propriedades.items():
            if chave not in valor and 'default' in spec:
                valor[chave] = json.loads(json.dumps(spec['default'], ensure_ascii=False))
            if chave in valor:
                completar_defaults(valor[chave], spec)
    elif isinstance(valor, list) and 'items' in regra:
        for item in valor:
            completar_defaults(item, regra['items'])
    return valor


def decodificar_json(texto, onde):
    def sem_duplicatas(pares):
        saida = {}
        for chave, valor in pares:
            if chave in saida:
                raise ValueError(f'chave repetida {chave!r}')
            saida[chave] = valor
        return saida
    try:
        return json.loads(texto, object_pairs_hook=sem_duplicatas,
                          parse_constant=lambda x: (_ for _ in ()).throw(ValueError(f'número inválido {x}')))
    except (json.JSONDecodeError, ValueError) as erro:
        falhar('json_invalido', f'{onde}: {erro}. Corrija o JSON; o projeto não foi alterado.')


def ler_projeto(caminho, schema):
    try:
        bruto = caminho.read_bytes()
    except OSError as erro:
        falhar('projeto_ausente', f'Não consegui ler {caminho}: {erro}')
    if len(bruto) > MAX_PROJETO:
        falhar('projeto_grande', f'O projeto passa do limite de {MAX_PROJETO // (1024 * 1024)} MiB.')
    try:
        texto = bruto.decode('utf-8')
    except UnicodeDecodeError as erro:
        falhar('utf8_invalido', f'O projeto precisa estar em UTF-8: {erro}')
    linhas = texto.splitlines(keepends=True)
    nao_vazias = [i for i, linha in enumerate(linhas) if linha.strip()]
    if not nao_vazias:
        falhar('projeto_vazio', 'O projeto não tem cabeçalho.')
    if nao_vazias[0] != 0:
        falhar('cabecalho_posicao', 'A primeira linha precisa ser o cabeçalho; há texto antes dela.')
    objetos = []
    for numero, linha in enumerate(linhas, 1):
        if not linha.strip():
            falhar('linha_vazia', f'A linha {numero} está vazia. O arquivo precisa ter um objeto por linha.')
        obj = decodificar_json(linha, f'Linha {numero}')
        if not isinstance(obj, dict):
            falhar('linha_invalida', f'A linha {numero} não contém um objeto JSON.')
        objetos.append(obj)
    if len(objetos) - 1 > MAX_BLOCOS:
        falhar('blocos_demais', f'O projeto passa do limite de {MAX_BLOCOS} blocos.')
    if objetos[0].get('f') not in __FORMATOS__:
        falhar('cabecalho_invalido', 'A primeira linha não é um cabeçalho Meu Template NDJSON.')
    try:
        validar_schema(objetos[0], schema['oneOf'][0], '$.cabecalho')
    except ValueError as erro:
        falhar('cabecalho_invalido', str(erro))
    if any(obj.get('f') for obj in objetos[1:]):
        falhar('cabecalho_repetido', 'O cabeçalho só pode aparecer na primeira linha.')
    perfil = objetos[0].get('p') or {}
    perfil = perfil.get('id', 'artbook') if isinstance(perfil, dict) else 'artbook'
    mapa = {}
    for linha, bloco in enumerate(objetos[1:], 2):
        id_bloco = bloco.get('i')
        if not isinstance(id_bloco, str) or not id_bloco:
            falhar('id_invalido', f'A linha {linha} não tem um ID válido.')
        if id_bloco in mapa:
            falhar('id_duplicado', f'O ID {id_bloco!r} aparece mais de uma vez.', id=id_bloco)
        mapa[id_bloco] = linha - 2
        tipo = bloco.get('T')
        if not isinstance(tipo, str):
            falhar('tipo_ausente', f'O bloco {id_bloco} não tem tipo.')
        variante = alternativa_tipo(schema, tipo)
        if variante is None:
            falhar('tipo_desconhecido', f'O schema do projeto não reconhece o tipo {tipo!r}.', id=id_bloco)
        try:
            validar_schema(bloco, variante, f'linha {linha}')
        except ValueError as erro:
            falhar('bloco_invalido', str(erro), id=id_bloco)
        item = next((t for t in TIPOS if t['chave'] == tipo), None)
        # Um pré-textual conhecido já foi validado pelo schema acima.
        # A incompatibilidade vira aviso; editar outro bloco preserva sua linha.
        if item and item['perfis'] and perfil not in item['perfis'] and not item['tipo'].startswith('pretextuais-'):
            falhar('tipo_fora_do_perfil', f'{tipo} não pertence ao perfil {perfil}.', id=id_bloco)
    return {'bruto': bruto, 'linhas': linhas, 'objetos': objetos, 'mapa': mapa,
            'perfil': perfil, 'tem_fim_de_linha': bruto.endswith(b'\n')}


# Condição inicial de EDO no fim do latex da equação-figura: ", y(0) = 1",
# ", y'(0) = 0", ",\ x(2) = -0{,}5". O editor a lê dali e desenha a solução
# que passa por ela; tirada a condição, sobra a equação, com uma igualdade só.
RE_CONDICAO_INICIAL = re.compile(r"${REGEX_CONDICAO_INICIAL}")


# Na integral, o motor só lê a função com parênteses: \sin(x)\,dx desenha,
# \sin x\,dx não (\sin^2(x) e \sin\left(x\right) também desenham).
RE_FUNCAO_SEM_PARENTESES = re.compile(r"\\(?:sin|cos|tan|sec|csc|cot|ln|log|exp)(?![a-zA-Z(^\\])")


def partes_da_equacao(latex):
    """O latex dividido nas vírgulas (e ;) fora de chaves e parênteses: 0{,}8 é
    um número só, e x(t) = …, y(t) = … são duas partes."""
    partes, atual, nivel = [], '', 0
    for c in latex:
        nivel += (c in '({[') - (c in ')}]')
        if c in ',;' and nivel == 0:
            partes.append(atual)
            atual = ''
        else:
            atual += c
    return partes + [atual]


def aviso_da_figura(latex, tipo):
    """Equação-figura que não vira o gráfico pedido, ou None se desenha."""
    latex = latex if isinstance(latex, str) else ''
    # Uma igualdade por parte: as paramétricas têm uma parte por coordenada, e
    # a EDO tem a equação e as condições iniciais.
    if (any(parte.count('=') > 1 for parte in partes_da_equacao(latex))
            or '\\text' in latex or '\\quad' in latex
            or (tipo in ('definite_integral', 'indefinite_integral') and RE_FUNCAO_SEM_PARENTESES.search(latex))):
        return 'equacao_figura_nao_desenha'
    condicoes = RE_CONDICAO_INICIAL.findall(latex)
    # Sem condição a EDO não tem UMA solução para desenhar; a de 2ª ordem
    # precisa de duas (y(0) e y'(0)).
    if (tipo == 'ode_1st' and not condicoes) or (tipo == 'ode_2nd' and len(condicoes) < 2):
        return 'edo_sem_condicao_inicial'
    return None


def conferir_documento(doc, schema):
    objetos = doc['objetos']
    ids = {b['i'] for b in objetos[1:]}
    refs = {b['d'].get('chave') for b in objetos[1:] if b.get('T') == 'r' and isinstance(b.get('d'), dict)}
    etiquetas = {}
    avisos = []
    imagens = []
    for bloco in objetos[1:]:
        dados = bloco['d']
        if bloco.get('T') == 'n' and dados.get('blocoLateral'):
            if dados['blocoLateral'] not in ids:
                avisos.append({'codigo': 'bloco_lateral_ausente', 'id': bloco['i'], 'alvo': dados['blocoLateral']})
        rotulos = []
        if bloco['T'] in ('f', 'e'):
            rotulos.append(dados.get('etiqueta'))
        if bloco['T'] == 'P':
            for linha in dados.get('linhas', []):
                figura = linha.get('figura') if isinstance(linha, dict) else None
                if isinstance(figura, dict):
                    rotulos.append(figura.get('etiqueta'))
                    imagens.append(figura.get('imagem'))
                    if figura.get('tipo') == 'grafico':
                        config = figura.get('grafico') or {}
                        latex = figura.get('equacaoLatex') or ''
                        codigo = aviso_da_figura(latex, config.get('tipo', 'contour_map'))
                        if not latex.strip():
                            codigo = 'equacao_figura_nao_desenha'
                        if codigo:
                            avisos.append({'codigo': codigo, 'id': bloco['i'], 'linha': linha.get('id')})
        for rotulo in rotulos:
            if isinstance(rotulo, str) and rotulo:
                if rotulo in etiquetas:
                    avisos.append({'codigo': 'etiqueta_duplicada', 'id': bloco['i'],
                                   'anterior': etiquetas[rotulo], 'etiqueta': rotulo})
                else:
                    etiquetas[rotulo] = bloco['i']
        if bloco['T'] == 'f':
            imagens.append(dados.get('imagem'))
        if bloco['T'] == 'e' and isinstance(dados.get('figura'), dict):
            codigo = aviso_da_figura(dados.get('latex'), dados['figura'].get('tipo'))
            if codigo:
                avisos.append({'codigo': codigo, 'id': bloco['i']})
        tipo = next((t for t in TIPOS if t['chave'] == bloco['T']), None)
        if tipo and tipo['perfis'] and doc['perfil'] not in tipo['perfis']:
            avisos.append({'codigo': 'tipo_fora_do_perfil', 'id': bloco['i'],
                           'tipo': tipo['tipo'], 'perfil': doc['perfil'],
                           'mensagem': f"O bloco {bloco['i']} ({tipo['tipo']}) não pertence ao perfil {doc['perfil']}. Seus dados serão preservados ao editar outros blocos; suas páginas não aparecem neste perfil."})
        inline = set()
        if tipo:
            # O schema marca texto/área, e os comandos inline são checados só
            # em dados textuais, nunca em BibTeX, código ou identificadores.
            campos = alternativa_tipo(schema, bloco['T'])['properties']['d']['properties']
            inline = {k for k, spec in campos.items() if spec.get('type') == 'string'
                      and k not in ('bibtex', 'codigo', 'imagem', 'etiqueta', 'chave', 'ano',
                                    'credito', 'anoFonte', 'id', 'numero', 'prefixo', 'linguagem',
                                    'figuraLargura', 'orientadorGenero', 'coorientadorGenero', 'tema', 'modelo')}
        if bloco['T'] == 'cronograma':
            inline.add('descricoes')
        for chave in inline:
            valor = dados.get(chave)
            if chave == 'descricoes' and isinstance(valor, list):
                valor = '\n'.join(v for v in valor if isinstance(v, str))
            if isinstance(valor, str):
                for match in re.finditer(r'\\cite(?:online)?\{([^}]+)\}', valor):
                    for citada in match.group(1).split(','):
                        citada = citada.strip()
                        if citada and citada not in refs:
                            avisos.append({'codigo': 'citacao_sem_referencia', 'id': bloco['i'], 'chave': citada})
                for match in re.finditer(r'\\(?:eqref|ref)\{([^}]+)\}', valor):
                    if match.group(1) not in etiquetas:
                        avisos.append({'codigo': 'referencia_cruzada_sem_alvo', 'id': bloco['i'], 'chave': match.group(1)})
                if any(ord(c) in (8, 9, 11, 12, 13) for c in valor):
                    avisos.append({'codigo': 'caractere_controle_em_texto', 'id': bloco['i'], 'campo': chave})
        # A fonte de uma figura (crédito) também cita: "Adaptado de
        # \citeonline{chave}" precisa da referência para entrar na lista. As
        # subfiguras da prancha guardam crédito e descrição em cada linha.
        fontes = [dados.get('credito')]
        for linha in (dados.get('linhas') or []) if bloco['T'] == 'P' else []:
            figura = linha.get('figura') if isinstance(linha, dict) else None
            if isinstance(figura, dict):
                fontes += [figura.get('credito'), figura.get('legendaFigura')]
        for fonte in fontes:
            if not isinstance(fonte, str):
                continue
            for match in re.finditer(r'\\cite(?:online)?\{([^}]+)\}', fonte):
                for citada in match.group(1).split(','):
                    citada = citada.strip()
                    if citada and citada not in refs:
                        avisos.append({'codigo': 'citacao_sem_referencia', 'id': bloco['i'], 'chave': citada})
    # Uma etiqueta citada pode surgir antes de a definição aparecer. Resolve
    # avisos de referência cruzada depois de coletar o documento inteiro.
    etiquetas_finais = set(etiquetas)
    avisos = [a for a in avisos if a['codigo'] != 'referencia_cruzada_sem_alvo'
              or a['chave'] not in etiquetas_finais]
    for imagem in imagens:
        if not isinstance(imagem, str) or not imagem or re.match(r'^[a-z][a-z0-9+.-]*:', imagem, re.I):
            continue
        caminho = (PROJECT_DIR / imagem).resolve()
        if not caminho.is_relative_to(PROJECT_DIR.resolve()) or not caminho.is_file():
            avisos.append({'codigo': 'imagem_ausente', 'imagem': imagem})
    for bloco in objetos[1:]:
        pos = bloco['d'].get('_posTextual')
        if pos is None:
            continue
        config = POS_TEXTUAIS.get(doc['perfil'])
        if config is None or not isinstance(pos, dict):
            falhar('destino_pos_textual_invalido', f'{bloco["i"]}: destino pós-textual inválido para este perfil.')
        eh_apendice = pos.get('campo') == 'conteudoApendice' and pos.get('tipoElemento') == 'apendice'
        eh_anexo = pos.get('campo') == 'conteudoAnexo' and pos.get('tipoElemento') == 'anexo'
        if not (eh_apendice or eh_anexo):
            falhar('destino_pos_textual_invalido', f'{bloco["i"]}: campo e tipo de apêndice/anexo não correspondem.')
        ancora = next((b for b in objetos[1:]
                       if b['i'] == pos.get('id') and b['T'] == config['tipo']), None)
        extra = pos.get('marcador') is True
        if extra:
            if not config['marcador']:
                falhar('marcador_pos_textual_invalido', f'{bloco["i"]}: este perfil não usa marcador de apêndice.')
            if bloco['T'] not in ('c', 'capitulo') or pos.get('grupo') != bloco['i']:
                falhar('marcador_pos_textual_invalido', f'{bloco["i"]}: marcador precisa identificar o próprio capítulo.')
            continue
        if not ancora:
            falhar('ancora_pos_textual_ausente', f'{bloco["i"]}: o bloco pré-textual {pos.get("id")!r} não existe.')
        ligado = ancora['d'].get('temApendice' if eh_apendice else 'temAnexo')
        if ligado is not True:
            falhar('destino_pos_textual_desligado', f'{bloco["i"]}: ative o apêndice/anexo correspondente no bloco pré-textual.')
        grupo = config['apendice'] if eh_apendice else config['anexo']
        if pos.get('letra') == config['primeira'] and pos.get('grupo') != grupo:
            falhar('grupo_pos_textual_invalido', f'{bloco["i"]}: grupo incorreto para {pos["letra"]}.')
    return avisos


# O diretório do projeto é fixado por main antes da validação global.
PROJECT_DIR = Path.cwd()


def imagem_permitida(valor, project_dir):
    if not isinstance(valor, str) or not valor:
        return
    if re.match(r'^[a-z][a-z0-9+.-]*:', valor, re.I):
        falhar('imagem_nao_local', f'Imagem nova precisa ser um arquivo já existente no projeto: {valor!r}.')
    caminho = (project_dir / valor).resolve()
    if not caminho.is_relative_to(project_dir.resolve()) or not caminho.is_file():
        falhar('imagem_ausente', f'A imagem {valor!r} não existe dentro do projeto.')


def conferir_campos_inline(bloco, valores_novos):
    campos = set(valores_novos)
    for campo in campos:
        valor = valores_novos[campo]
        if not isinstance(valor, str) or campo in ('codigo', 'bibtex'):
            continue
        if any(ord(c) in (8, 11, 12, 13) for c in valor):
            falhar('escape_perdido', f'{bloco}.{campo}: há caractere de controle. Grave o conteúdo em arquivo UTF-8 e use --texto-arquivo para evitar que \b, \f ou \r corrompam o LaTeX.')


def validar_bloco_lateral(bloco, objetos):
    alvo_id = bloco['d'].get('blocoLateral')
    if not alvo_id:
        return
    alvo = next((b for b in objetos[1:] if b.get('i') == alvo_id), None)
    if not alvo:
        falhar('bloco_lateral_ausente', f'O bloco lateral {alvo_id!r} não existe. Use listar para escolher o ID do texto principal.')
    coluna = alvo.get('C', 'nota' if alvo['T'] in ('n', 'q') else 'texto')
    if alvo_id == bloco['i'] or coluna != 'texto' or alvo['T'] in ('P', 'r') or alvo['T'].startswith('pretextuais-') or alvo['T'] == 'I':
        falhar('bloco_lateral_invalido', 'A nota precisa apontar para outro bloco do texto principal.')


def dados_de_entrada(args, atuais=None):
    patch = {}
    if getattr(args, 'dados_arquivo', None):
        lido = decodificar_json(args.dados_arquivo.read_text(encoding='utf-8'), str(args.dados_arquivo))
        if not isinstance(lido, dict):
            falhar('dados_invalidos', 'O arquivo de dados deve conter um objeto JSON.')
        patch.update(lido)
    for atribuicao in getattr(args, 'set', []) or []:
        if '=' not in atribuicao:
            falhar('atribuicao_invalida', f'Use CAMPO=VALOR: {atribuicao!r}.')
        campo, valor = atribuicao.split('=', 1)
        if campo in patch:
            falhar('campo_repetido', f'O campo {campo} foi especificado mais de uma vez.')
        patch[campo] = valor
    arquivo_texto = getattr(args, 'texto_arquivo', None)
    campo_texto = getattr(args, 'campo', None)
    if arquivo_texto:
        if not campo_texto:
            falhar('campo_ausente', '--texto-arquivo precisa de --campo.')
        if campo_texto in patch:
            falhar('campo_repetido', f'O campo {campo_texto} já foi especificado.')
        try:
            patch[campo_texto] = arquivo_texto.read_text(encoding='utf-8')
        except (OSError, UnicodeDecodeError) as erro:
            falhar('texto_invalido', f'Não consegui ler texto UTF-8 de {arquivo_texto}: {erro}')
    if not patch:
        falhar('dados_ausentes', 'Informe --dados-arquivo ou --campo e --texto-arquivo. Nenhuma alteração foi feita.')
    if atuais is not None:
        combinados = dict(atuais)
        combinados.update(patch)
        return combinados, patch
    return patch, patch


def comando_conferir(doc, schema, projeto):
    avisos = conferir_documento(doc, schema)
    return {'ok': not avisos, 'projeto': str(projeto), 'perfil': doc['perfil'],
            'linhas': len(doc['objetos']), 'blocos': len(doc['objetos']) - 1,
            'sha256': hashlib.sha256(doc['bruto']).hexdigest(), 'avisos': avisos}


def criar_parser():
    parser = argparse.ArgumentParser(prog='artbook.py', description='Edite Artbook NDJSON com validação e gravação segura.')
    parser.add_argument('--projeto', type=Path, default=Path('projeto.ndjson'), help='caminho do projeto (padrão: ./projeto.ndjson)')
    parser.add_argument('--schema', type=Path, help='schema gerado pelo Artbook (padrão: artbook.schema.json junto ao projeto)')
    sub = parser.add_subparsers(dest='acao', required=True)
    sub.add_parser('conferir', help='validar o documento sem editar')
    sub.add_parser('listar', help='listar os IDs e tipos dos blocos')
    tipos = sub.add_parser('tipos', help='listar tipos disponíveis neste perfil')
    tipos.add_argument('--tipo', help='mostrar os campos e defaults de um tipo')
    plano = sub.add_parser('aplicar', help='validar e aplicar um plano JSON como operação única')
    plano.add_argument('--plano', type=Path, required=True)
    plano.add_argument('--esperado', help='SHA-256 visto por conferir antes de compor o plano')
    plano.add_argument('--simular', action='store_true', help='validar e mostrar resultado sem gravar')
    for acao in ('inserir', 'alterar', 'mover', 'remover'):
        cmd = sub.add_parser(acao, help={
            'inserir':'adicionar um bloco novo', 'alterar':'mudar dados sem trocar ID ou tipo',
            'mover':'mudar a posição preservando o bloco', 'remover':'apagar um bloco existente',
        }[acao])
        cmd.add_argument('--esperado', help='SHA-256 visto por conferir antes de editar')
        cmd.add_argument('--simular', action='store_true', help='validar e mostrar resultado sem gravar')
        if acao == 'inserir':
            cmd.add_argument('--tipo', required=True)
            cmd.add_argument('--depois', metavar='ID', help='inserir depois deste bloco')
            cmd.add_argument('--antes', metavar='ID', help='inserir antes deste bloco')
            cmd.add_argument('--fim', action='store_true', help='adicionar ao fim; é o padrão se nenhum destino for indicado')
            cmd.add_argument('--dados-arquivo', type=Path)
            cmd.add_argument('--set', action='append')
            cmd.add_argument('--campo')
            cmd.add_argument('--texto-arquivo', type=Path)
        elif acao == 'alterar':
            cmd.add_argument('--id', required=True)
            cmd.add_argument('--dados-arquivo', type=Path)
            cmd.add_argument('--set', action='append')
            cmd.add_argument('--campo')
            cmd.add_argument('--texto-arquivo', type=Path)
        elif acao == 'mover':
            cmd.add_argument('--id', required=True)
            cmd.add_argument('--depois', metavar='ID')
            cmd.add_argument('--antes', metavar='ID')
            cmd.add_argument('--fim', action='store_true')
        elif acao == 'remover':
            cmd.add_argument('--id', required=True)
    return parser


def aplicacao(args, doc, schema, project_dir):
    linhas = doc['linhas'][:]
    objetos = doc['objetos'][:]
    aliases = {}
    resultado = []
    tipos_linhas = {v.get('properties', {}).get('T', {}).get('const'): v
                    for v in schema['oneOf'] if 'T' in v.get('properties', {})}

    def id_real(id_, campo):
        if id_ is None:
            return None
        if id_ in aliases:
            return aliases[id_]
        if not any(b.get('i') == id_ for b in objetos[1:]):
            falhar('id_ausente', f'{campo}: o ID {id_!r} não existe.')
        return id_

    def posicao(id_):
        return next(i for i, b in enumerate(objetos) if i > 0 and b['i'] == id_)

    def registro(op):
        if not isinstance(op, dict):
            falhar('operacao_invalida', 'Cada operação do plano precisa ser um objeto.')
        nome = op.get('op')
        permitidas = {'inserir': {'op','tipo','depois','antes','fim','dados','alias','depois_ref','antes_ref'},
                      'alterar': {'op','id','dados'}, 'mover': {'op','id','depois','antes','fim'},
                      'remover': {'op','id'}}
        if nome not in permitidas:
            falhar('operacao_desconhecida', f'Operação desconhecida: {nome!r}.')
        desconhecidas = set(op) - permitidas[nome]
        if desconhecidas:
            falhar('campo_operacao_desconhecido', f'{nome}: campos desconhecidos: {", ".join(sorted(desconhecidas))}.')
        if nome == 'inserir':
            if not isinstance(op.get('dados'), dict) or not op['dados']:
                falhar('dados_ausentes', 'inserir precisa de um objeto dados não vazio.')
            item, variante = resolver_tipo(str(op.get('tipo', '')), schema, doc['perfil'], inserir=True)
            dados = json.loads(json.dumps(op['dados'], ensure_ascii=False))
            defaults = variante['properties']['d']
            dados = completar_defaults(dados, defaults)
            bloco_id = gerar_id({b.get('i') for b in objetos[1:]})
            bloco = {'i': bloco_id, 'T': item['chave'], 'd': dados}
            if '_posTextual' in dados:
                destino = dados['_posTextual']
                if not isinstance(destino, dict) or destino.get('id') not in {b.get('i') for b in objetos[1:]}:
                    falhar('ancora_pos_textual_ausente', 'O destino pós-textual precisa apontar para um bloco já existente.')
            try:
                validar_schema(bloco, variante, '$.bloco_novo')
            except ValueError as erro:
                falhar('bloco_invalido', str(erro))
            if item['tipo'] == 'nota-lateral':
                validar_bloco_lateral(bloco, objetos)
            if item['tipo'] == 'figura':
                imagem_permitida(dados.get('imagem'), project_dir)
            conferir_campos_inline(item['tipo'], dados)
            after = resolver_ancora(op, 'depois', 'depois_ref', aliases)
            before = resolver_ancora(op, 'antes', 'antes_ref', aliases)
            validar_destino(after, before, op.get('fim'))
            indice = len(objetos) if op.get('fim') or (after is None and before is None) else posicao(after) + 1 if after else posicao(before)
            if indice > 0 and not linhas[indice - 1].endswith(('\n', '\r')):
                linhas[indice - 1] += '\n'
            objetos.insert(indice, bloco)
            linhas.insert(indice, json.dumps(bloco, ensure_ascii=False, separators=(',', ':')) + '\n')
            if op.get('alias'):
                alias = op['alias']
                if not isinstance(alias, str) or not re.fullmatch(r'[A-Za-z][A-Za-z0-9_-]{0,39}', alias) or alias in aliases:
                    falhar('alias_invalido', 'alias precisa ser único e conter até 40 letras, números, _ ou -.')
                aliases[alias] = bloco_id
            resultado.append({'op': nome, 'id': bloco_id, 'tipo': item['tipo']})
        elif nome == 'alterar':
            alvo = id_real(op.get('id'), 'alterar.id')
            if alvo is None or alvo == doc['objetos'][0].get('i'):
                falhar('id_invalido', 'O cabeçalho não pode ser alterado por esta ferramenta.')
            pos = posicao(alvo)
            antigo = objetos[pos]
            item = next((t for t in TIPOS if t['chave'] == antigo['T']), None)
            patch = op.get('dados')
            if not isinstance(patch, dict) or not patch:
                falhar('dados_ausentes', 'alterar precisa de um objeto dados não vazio.')
            variante = tipos_linhas[antigo['T']]
            novos_dados = dict(antigo['d'])
            novos_dados.update(patch)
            novo = dict(antigo)
            novo['d'] = novos_dados
            try:
                validar_schema(novo, variante, f'bloco {alvo}')
            except ValueError as erro:
                falhar('bloco_invalido', str(erro), id=alvo)
            if 'blocoLateral' in patch:
                validar_bloco_lateral(novo, objetos)
            if '_posTextual' in patch:
                destino = patch['_posTextual']
                if not isinstance(destino, dict) or destino.get('id') not in {b.get('i') for b in objetos[1:]}:
                    falhar('ancora_pos_textual_ausente', 'O destino pós-textual precisa apontar para um bloco existente.')
            for campo, valor in patch.items():
                if campo in ('imagem', 'imagemCapa') and valor != antigo['d'].get(campo):
                    imagem_permitida(valor, project_dir)
            if item:
                conferir_campos_inline(item['tipo'], patch)
            objetos[pos] = novo
            linhas[pos] = json.dumps(novo, ensure_ascii=False, separators=(',', ':')) + '\n'
            resultado.append({'op': nome, 'id': alvo, 'alterados': sorted(patch)})
        elif nome == 'mover':
            alvo = id_real(op.get('id'), 'mover.id')
            after = resolver_ancora(op, 'depois', 'depois_ref', aliases)
            before = resolver_ancora(op, 'antes', 'antes_ref', aliases)
            validar_destino(after, before, op.get('fim'))
            if alvo is None or alvo not in {b.get('i') for b in objetos[1:]}:
                falhar('id_ausente', f'O bloco {alvo!r} não existe.')
            if alvo in (after, before):
                falhar('destino_invalido', 'Um bloco não pode ser movido para antes/depois de si mesmo.')
            origem = posicao(alvo)
            linha_mover = linhas.pop(origem)
            bloco_mover = objetos.pop(origem)
            if after and posicao(after) < origem:
                destino = posicao(after) + 1
            elif after:
                destino = posicao(after) + 1
            elif before:
                destino = posicao(before)
            else:
                destino = len(objetos)
            if destino > 0 and not linhas[destino - 1].endswith(('\n', '\r')):
                linhas[destino - 1] += '\n'
            if destino < len(objetos) and not linha_mover.endswith(('\n', '\r')):
                linha_mover += '\n'
            linhas.insert(destino, linha_mover)
            objetos.insert(destino, bloco_mover)
            resultado.append({'op': nome, 'id': alvo, 'depois': after, 'antes': before})
        else:
            alvo = id_real(op.get('id'), 'remover.id')
            if alvo is None or alvo not in {b.get('i') for b in objetos[1:]}:
                falhar('id_ausente', f'O bloco {alvo!r} não existe.')
            bloco = objetos[posicao(alvo)]
            if bloco['T'].startswith('pretextuais-'):
                falhar('pretextual_protegido', 'O bloco pré-textual é estrutural; altere seus campos, sem removê-lo.')
            indice = posicao(alvo)
            objetos.pop(indice)
            linhas.pop(indice)
            resultado.append({'op': nome, 'id': alvo, 'tipo': bloco['T']})
    for op in args:
        registro(op)
    return {'linhas': linhas, 'objetos': objetos, 'resultado': resultado}


def resolver_ancora(op, literal, alias_key, aliases):
    a, b = op.get(literal), op.get(alias_key)
    if a is not None and b is not None:
        falhar('destino_duplicado', f'Use apenas {literal} ou {alias_key}.')
    if b is not None:
        if not isinstance(b, str) or b not in aliases:
            falhar('alias_ausente', f'{alias_key}: o alias {b!r} não foi criado por uma inserção anterior.')
        return aliases[b]
    return a


def validar_destino(depois, antes, fim):
    if sum([depois is not None, antes is not None, bool(fim)]) > 1:
        falhar('destino_duplicado', 'Escolha somente um destino: depois, antes ou fim.')


def gerar_id(usados):
    for _ in range(100):
        id_ = 'b' + secrets.token_hex(4)
        if id_ not in usados:
            return id_
    falhar('id_esgotado', 'Não consegui gerar um ID único.')


def validar_plano(operacoes, doc, schema, project_dir):
    if not isinstance(operacoes, list) or not operacoes:
        falhar('plano_vazio', 'O plano precisa conter pelo menos uma operação.')
    if len(operacoes) > 1000:
        falhar('plano_grande', 'Um plano pode conter no máximo 1.000 operações.')
    saida = aplicacao(operacoes, doc, schema, project_dir)
    temporario = {'objetos': saida['objetos'], 'perfil': doc['perfil']}
    for indice, bloco in enumerate(saida['objetos'][1:], 2):
        id_bloco = bloco.get('i')
        if not isinstance(id_bloco, str) or not id_bloco:
            falhar('id_invalido', f'O bloco na posição {indice} não tem ID.')
        variante = alternativa_tipo(schema, bloco.get('T'))
        if variante is None:
            falhar('tipo_desconhecido', f'O bloco {id_bloco} usa tipo desconhecido.')
        try:
            validar_schema(bloco, variante, f'bloco {id_bloco}')
        except ValueError as erro:
            falhar('bloco_invalido', str(erro), id=id_bloco)
    ids = [b['i'] for b in saida['objetos'][1:]]
    repetidos = sorted({id_ for id_ in ids if ids.count(id_) > 1})
    if repetidos:
        falhar('id_duplicado', 'O plano criaria IDs repetidos.', ids=repetidos)
    avisos = conferir_documento(temporario, schema)
    criticos = [a for a in avisos if a['codigo'] in ('imagem_ausente', 'caractere_controle_em_texto')]
    if criticos:
        falhar('blocos_incompletos', 'O plano deixaria conteúdo inválido ou incompleto.', avisos=criticos)
    removidos = {r['id'] for r in saida['resultado'] if r['op'] == 'remover'}
    for b in saida['objetos'][1:]:
        pos = b.get('d', {}).get('_posTextual')
        if isinstance(pos, dict) and pos.get('id') in removidos:
            falhar('ancora_removida', f'{b["i"]} aponta para um pré-textual removido pelo plano.')
    return saida, avisos


def commit_atomico(path, novas_linhas, bytes_originais):
    atual = path.read_bytes()
    if hashlib.sha256(atual).digest() != hashlib.sha256(bytes_originais).digest():
        falhar('projeto_alterado', 'O projeto mudou desde a leitura. Rode conferir e gere o plano novamente; nada foi gravado.')
    conteudo = ''.join(novas_linhas).encode('utf-8')
    backup = path.with_name(path.name + '.backup')
    fd_backup, temporario_backup = tempfile.mkstemp(prefix=f'.{backup.name}.', suffix='.tmp', dir=str(path.parent))
    try:
        with os.fdopen(fd_backup, 'wb') as copia:
            copia.write(bytes_originais)
            copia.flush()
            os.fsync(copia.fileno())
        os.chmod(temporario_backup, path.stat().st_mode)
        os.replace(temporario_backup, backup)
    except OSError as erro:
        if os.path.exists(temporario_backup):
            os.unlink(temporario_backup)
        falhar('backup_falhou', f'Não consegui guardar {backup}; o projeto não foi alterado: {erro}')
    fd, temporario = tempfile.mkstemp(prefix=f'.{path.name}.', suffix='.tmp', dir=str(path.parent))
    try:
        with os.fdopen(fd, 'wb') as saida:
            saida.write(conteudo)
            saida.flush()
            os.fsync(saida.fileno())
        os.chmod(temporario, path.stat().st_mode)
        os.replace(temporario, path)
        try:
            descritor = os.open(path.parent, os.O_RDONLY)
            try:
                os.fsync(descritor)
            finally:
                os.close(descritor)
        except OSError:
            pass
    except OSError as erro:
        falhar('gravacao_falhou', f'Não consegui gravar atomicamente {path}: {erro}')
    finally:
        if os.path.exists(temporario):
            os.unlink(temporario)


def processar(args):
    projeto = args.projeto.resolve()
    global PROJECT_DIR
    PROJECT_DIR = projeto.parent
    schema_path = args.schema.resolve() if args.schema else projeto.parent / 'artbook.schema.json'
    schema = carregar_schema(schema_path)
    doc = ler_projeto(projeto, schema)
    if getattr(args, 'esperado', None):
        atual = hashlib.sha256(doc['bruto']).hexdigest()
        if not secrets.compare_digest(args.esperado, atual):
            falhar('sha256_divergente', 'O SHA-256 informado não corresponde ao projeto atual.', sha256=atual)
    if args.acao == 'conferir':
        responder(comando_conferir(doc, schema, projeto))
    if args.acao == 'listar':
        responder({'projeto': str(projeto), 'blocos': [{'i': b['i'], 'T': b['T']} for b in doc['objetos'][1:]]})
    if args.acao == 'tipos':
        disponiveis = [t for t in TIPOS if not t['perfis'] or doc['perfil'] in t['perfis']]
        if args.tipo:
            tipo, variante = resolver_tipo(args.tipo, schema, doc['perfil'])
            responder({'tipo': tipo['tipo'], 'T': tipo['chave'], 'campos': variante['properties']['d']['properties']})
        responder({'perfil': doc['perfil'], 'tipos': [{'tipo': t['tipo'], 'T': t['chave'], 'nome': t['nome']} for t in disponiveis if alternativa_tipo(schema, t['chave'])]})
    if args.acao == 'aplicar':
        try:
            plano = decodificar_json(args.plano.read_text(encoding='utf-8'), str(args.plano))
        except OSError as erro:
            falhar('plano_ausente', f'Não consegui ler {args.plano}: {erro}')
        if isinstance(plano, dict):
            if set(plano) - {'operacoes'}:
                falhar('plano_invalido', 'O plano aceita somente a propriedade operacoes.')
            plano = plano.get('operacoes')
        resultado, avisos = validar_plano(plano, doc, schema, PROJECT_DIR)
    elif args.acao in ('inserir', 'alterar', 'mover', 'remover'):
        operacao = {'op': args.acao}
        if args.acao == 'inserir':
            item, variante = resolver_tipo(args.tipo, schema, doc['perfil'], inserir=True)
            dados, _ = dados_de_entrada(args)
            operacao.update({'tipo': item['chave'], 'dados': dados})
            if args.depois:
                operacao['depois'] = args.depois
            if args.antes:
                operacao['antes'] = args.antes
            if args.fim:
                operacao['fim'] = True
        elif args.acao == 'alterar':
            alvo = next((b for b in doc['objetos'][1:] if b['i'] == args.id), None)
            if not alvo:
                falhar('id_ausente', f'O ID {args.id!r} não existe.')
            _, dados = dados_de_entrada(args, alvo['d'])
            operacao.update({'id': args.id, 'dados': dados})
        elif args.acao == 'mover':
            operacao['id'] = args.id
            for chave in ('depois','antes'):
                if getattr(args, chave):
                    operacao[chave] = getattr(args, chave)
            if args.fim:
                operacao['fim'] = True
        else:
            operacao['id'] = args.id
        resultado, avisos = validar_plano([operacao], doc, schema, PROJECT_DIR)
    else:
        falhar('comando_desconhecido', f'Comando não tratado: {args.acao}.')
    nova_linha_final = '\n' if doc['tem_fim_de_linha'] else ''
    for indice in range(len(resultado['linhas']) - 1):
        if not resultado['linhas'][indice].endswith(('\n', '\r')):
            resultado['linhas'][indice] += '\n'
    if resultado['linhas'] and nova_linha_final and not resultado['linhas'][-1].endswith(('\n','\r')):
        resultado['linhas'][-1] += '\n'
    saida = {'ok': True, 'simulado': args.simular, 'projeto': str(projeto),
             'operacoes': resultado['resultado'], 'blocos': len(resultado['objetos']) - 1,
             'avisos': avisos}
    if args.simular:
        responder(saida)
    commit_atomico(projeto, resultado['linhas'], doc['bruto'])
    saida['gravado'] = True
    saida['sha256'] = hashlib.sha256(projeto.read_bytes()).hexdigest()
    responder(saida)


def principal():
    parser = criar_parser()
    args = parser.parse_args()
    try:
        processar(args)
    except Falha as erro:
        responder({'ok': False, 'erro': erro.codigo, 'mensagem': str(erro), **erro.detalhes}, 2)
    except OSError as erro:
        responder({'ok': False, 'erro': 'entrada_saida', 'mensagem': str(erro)}, 2)


if __name__ == '__main__':
    principal()
`;

export function gerarCliPython(versao: number): string {
  return FONTE_CLI_PYTHON.replace('__CATALOGO_JSON__', METADADOS)
    .replace('__POS_TEXTUAIS_JSON__', POS_TEXTUAIS_JSON)
    .replace('__VERSAO__', String(versao))
    .replace('__FORMATOS__', FORMATOS_PYTHON);
}
