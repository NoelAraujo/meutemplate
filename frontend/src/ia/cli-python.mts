import { CATALOGO } from '../blocks/catalogo.mts';
import { FORMATOS_NDJSON_ACEITOS } from '../projeto.mts';
import { POS_TEXTUAIS_POR_PERFIL } from '../perfis/pos-textuais.mts';
import { MODELOS_PYTHON } from './modelos-python.mts';
import { FONTE_RASTERIZADOR_TIKZ_PYTHON } from './diagramas-python.mts';
import { FONTE_DIAGRAMA_PASSOS_PYTHON } from './diagramas-passos-python.mts';
import { FONTE_COMPOSICAO_PYTHON } from './composicao-python.mts';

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

CONFERIR E LER
  python3 artbook.py conferir [--limite-codigo 37] [--alerta-titulos-vazios]
  python3 artbook.py listar | estrutura | mostrar --capitulo 3
  python3 artbook.py buscar "termo" [--capitulo N] [--tipo p] [--campo texto]
  python3 artbook.py substituir "antigo" "novo" --simular

EDITAR UM BLOCO
  python3 artbook.py inserir --tipo nota-lateral --depois bpar0001 --set titulo=Observação --set corpo=Detalhe --set blocoLateral=bpar0001 --simular
  python3 artbook.py alterar --id ID_NOTA --set blocoLateral=ID_BLOCO --simular
  python3 artbook.py mover --id ID --depois OUTRO_ID --simular
  python3 artbook.py aplicar --plano plano.json --simular
Remova --simular para gravar; --set blocoLateral= volta à posição automática.

TEXTO EM ARQUIVO (editor comum)
  python3 artbook.py exportar-texto --capitulo 3 --saida capitulo.txt
  python3 artbook.py importar-texto --arquivo capitulo.txt --simular

GRUPOS E UNIDADES (o exercício é um grupo de blocos com o mesmo _grupo)
  python3 artbook.py agrupar --grupo exercicio-a --de ID1 --ate ID2
  python3 artbook.py mover-grupo --grupo exercicio-a --fim
  python3 artbook.py duplicar --grupo exercicio-a
  python3 artbook.py desagrupar --grupo exercicio-a
  python3 artbook.py mover-secao --id ID_SECAO --fim | mover-capitulo --numero 2 --fim

OPERAÇÕES SIMPLES
  python3 artbook.py dividir --id ID | juntar --id ID1 --id ID2
  python3 artbook.py converter-lista --id ID --marcada nao
  python3 artbook.py vincular-nota --nota ID --bloco ID | desvincular-nota --nota ID

DIAGRAMAS A PARTIR DE JSON (sem IA, sem rede)
  python3 artbook.py diagrama --dados cronograma.json --largura-mm 80 --saida previa.tikz
  python3 artbook.py diagrama --dados cronograma.json --inserir-depois ID [--png]
  python3 artbook.py diagrama --dados cronograma.json --atualizar ID_FIGURA [--png]
Tipos: cronograma, linha-do-tempo, vetores, matriz, distribuicao-trabalho,
fluxograma, passos. --png (sem valor) anexa o PNG local e exige TeX Live;
sem --png só o TikZ é gravado e o editor compila ao abrir. O JSON de origem
fica numa linha "% artbook-diagrama: {...}" no começo do TikZ.

MODELOS PORTÁTEIS
  python3 artbook.py modelo salvar --grupo exercicio-a --nome "Exercício A" --saida m.zip
  python3 artbook.py modelo inserir --arquivo m.zip --depois ID --simular

FIGURAS EDITÁVEIS: LINHA DO TEMPO (bloco "T":"L")
  python3 artbook.py inserir --tipo linha-do-tempo --depois ID --dados-arquivo linha.json --simular
  python3 artbook.py alterar --id ID_LINHA --dados-arquivo linha.json --simular
linha.json:
  {"eventos": "Início do projeto | 2024\nPrimeiro protótipo | 2025\nEntrega final | 2026 | marco",
   "escala": "sequencia", "orientacao": "horizontal", "mostrarDatas": true,
   "legenda": "Linha do tempo do projeto.", "credito": "Autoria Própria", "etiqueta": "fig:tempo"}
  - "eventos": UMA LINHA POR EVENTO, no formato "Rótulo | data | marco". O terceiro
    campo é opcional: "marco" desenha o círculo cheio (entrega, defesa, publicação).
    Mínimo 2 e máximo 12 eventos; o rótulo aceita a marcação inline do editor.
  - "escala": "sequencia" (posição pela ordem) ou "proporcional" (pela DATA).
    A proporcional entende 2024, 2025-1, 2025-02-15, 15/02/2025, mar/2025,
    2025-S2, 08:30 e "2025-02-10 08:30"; se alguma data não for reconhecida, a
    figura avisa e sai em sequência (nunca inventa posição).
  - "orientacao": "horizontal", "vertical" ou "datas-a-esquerda" (vertical com as
    datas numa coluna à esquerda); "mostrarDatas" liga/desliga as datas.
  - "ocultarAviso": true tira da figura o aviso de espaçamento ilustrativo (opcional).
  - O Python NÃO desenha: o site gera o SVG da folha e o TikZ do .tex a partir
    destes campos. Não grave imagem nem TikZ à mão neste bloco.

TEMPLATE DO PROJETO (primeira linha, campo "p")
  python3 artbook.py conferir        -> a resposta traz o "perfil" do projeto
A CLI NÃO troca o template (isso é no editor: Documento > Template). O que muda
para quem edita o arquivo:
  - "pagina-limpa": folha A4 em branco, UMA coluna; sem bloco pretextuais-*.
  - "pagina-duas-colunas": folha A4 em branco, DUAS colunas IGUAIS; o campo
    "coluna" do bloco escolhe o lado — "texto" é a ESQUERDA, "nota" a DIREITA
    (sem o campo, o bloco vai para a esquerda).
  - templates acadêmicos e o Artbook: "coluna" é do desenho do perfil; nos de
    UMA coluna o campo é ignorado e tudo vai para a coluna de texto.

A saída é sempre JSON; toda gravação cria projeto.ndjson.backup e informa
backup e recuperacao.comando na resposta.
"""
import argparse
import csv
import hashlib
import json
import math
import os
import re
import secrets
import shlex
import sys
import tempfile
import unicodedata
from pathlib import Path

VERSAO = 1
TIPOS = json.loads(r'''__CATALOGO_JSON__''')
MAX_PROJETO = 64 * 1024 * 1024
MAX_BLOCOS = 3000

# Alertas OPCIONAIS da conferência: não impedem o ok e só aparecem quando o
# usuário pede (--alerta-...). São objetivos — apontam o bloco, não avaliam a
# qualidade do texto.
ALERTAS_OPCIONAIS = {'titulo_vazio', 'paragrafo_repetido', 'exercicio_sem_resolucao'}

# Formato textual de ida e volta (artbook.py exportar-texto / importar-texto).
# Cada CAMPO de texto vira um bloco entre marcadores; o cabeçalho guarda o
# SHA-256 do projeto no momento da exportação, para a importação recusar
# sobrescrever alterações feitas depois. Marcador em comentário HTML: o arquivo
# abre em qualquer editor e não estraga o texto do autor.
MARCADOR_TEXTO = 'artbook:texto'
MARCADOR_BLOCO = 'artbook:bloco'
MARCADOR_CAMPO = 'artbook:campo'
VERSAO_TEXTO = 1

# Largura do código na folha do formato atual. A coluna de leitura tem ~93mm;
# o cartão de código gasta 12pt na faixa dos números e 10pt à direita, e a fonte
# é a monoespaçada de 8pt: sobram ~85mm, o que dá ao menos ~45 colunas no navegador
# (frontend/tests/codigo-37.browser.py). Com 37 caracteres de conteúdo sobram
# ~8 colunas — dois níveis de indentação de 4 espaços — sem quebrar a linha.
# A opção --limite-codigo N troca o limite para outros formatos; 0 desliga.
LIMITE_CODIGO = 37

# Blocos pre-textuais que ANCORAM os elementos pos-textuais (apendice/anexo) e o
# grupo de cada um. O mecanismo e o mesmo na UNIP, na UNIFESP e na USP; muda o
# rotulo (letra maiuscula x numero consecutivo), o nome do grupo e a chave do
# bloco. A tabela vem de perfis/pos-textuais.mts, que e a fonte UNICA deste
# esquema — a skill do template e o paginador leem a MESMA lista. Sem isso o
# validador conhecia so a UNIP e recusava o _posTextual que a skill da UNIFESP
# manda usar: a skill ensinava uma coisa e o script entregue ao lado negava.
POS_TEXTUAIS = json.loads(r'''__POS_TEXTUAIS_JSON__''')

__MODELOS_PYTHON__

__RASTERIZADOR_DIAGRAMAS_PYTHON__

__DIAGRAMA_PASSOS_PYTHON__

__COMPOSICAO_PYTHON__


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


def projetar_conhecidos(valor, regra):
    """Projeção temporária para validar dados antigos, sem tocar no objeto original."""
    if not isinstance(regra, dict):
        return valor
    alternativas = regra.get('anyOf') or regra.get('oneOf')
    if isinstance(alternativas, list) and 'properties' not in regra and 'items' not in regra:
        for alternativa in alternativas:
            candidato = projetar_conhecidos(valor, alternativa)
            try:
                validar_schema(candidato, alternativa)
                return candidato
            except ValueError:
                continue
        return valor
    if isinstance(valor, dict):
        propriedades = regra.get('properties', {})
        adicionais = regra.get('additionalProperties')
        saida = {}
        for chave, conteudo in valor.items():
            subregra = propriedades.get(chave)
            if subregra is None:
                if isinstance(adicionais, dict):
                    saida[chave] = projetar_conhecidos(conteudo, adicionais)
                elif adicionais is True:
                    saida[chave] = conteudo
                # Chaves desconhecidas ficam no projeto original e são
                # omitidas somente desta projeção de validação.
                continue
            saida[chave] = projetar_conhecidos(conteudo, subregra)
        return saida
    if isinstance(valor, list) and isinstance(regra.get('items'), dict):
        return [projetar_conhecidos(item, regra['items']) for item in valor]
    if isinstance(alternativas, list):
        for alternativa in alternativas:
            candidato = projetar_conhecidos(valor, alternativa)
            try:
                validar_schema(candidato, alternativa)
                return candidato
            except ValueError:
                continue
    return valor


def validar_bloco_existente(bloco, variante, caminho):
    """Valida campos conhecidos e preserva extensões antigas dentro de d."""
    temporario = dict(bloco)
    regra_dados = variante.get('properties', {}).get('d', {})
    if isinstance(bloco.get('d'), dict):
        temporario['d'] = projetar_conhecidos(bloco['d'], regra_dados)
    validar_schema(temporario, variante, caminho)


def validar_bloco_alterado(bloco, variante, patch, caminho):
    """Valida estritamente o patch; campos não tocados usam a projeção legada."""
    propriedades = variante.get('properties', {}).get('d', {}).get('properties', {})
    for chave, valor in patch.items():
        if chave not in propriedades:
            raise ValueError(f'{caminho}.d.{chave}: campo desconhecido.')
        validar_schema(valor, propriedades[chave], f'{caminho}.d.{chave}')
    validar_bloco_existente(bloco, variante, caminho)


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
            validar_bloco_existente(bloco, variante, f'linha {linha}')
        except ValueError as erro:
            falhar('bloco_invalido', str(erro), id=id_bloco)
        item = next((t for t in TIPOS if t['chave'] == tipo), None)
        # Um pré-textual conhecido já foi validado pelo schema acima.
        # A incompatibilidade vira aviso; editar outro bloco preserva sua linha.
        if item and item['perfis'] and perfil not in item['perfis'] and not item['tipo'].startswith('pretextuais-'):
            falhar('tipo_fora_do_perfil', f'{tipo} não pertence ao perfil {perfil}.', id=id_bloco)
    return {'bruto': bruto, 'linhas': linhas, 'objetos': objetos, 'mapa': mapa,
            'caminho': str(caminho.resolve()),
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


def conferir_documento(doc, schema, limite=LIMITE_CODIGO, alertas=()):
    objetos = doc['objetos']
    alertas = set(alertas or ())
    ids = {b['i'] for b in objetos[1:]}
    refs = {b['d'].get('chave') for b in objetos[1:] if b.get('T') == 'r' and isinstance(b.get('d'), dict)}
    etiquetas = {}
    avisos = []
    imagens = []
    for bloco in objetos[1:]:
        dados = bloco['d']
        # Linha de código acima do limite: é AVISO ao conferir (projetos antigos
        # podem ter) e recusa na hora de gravar (conferir_codigo).
        for campo, numero, comprimento in codigos_longos(bloco, limite):
            avisos.append({'codigo': 'codigo_longo', 'id': bloco['i'], 'campo': campo,
                           'linha': numero, 'comprimento': comprimento, 'limite': limite})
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
    if 'titulo_vazio' in alertas:
        for bloco in objetos[1:]:
            if bloco.get('T') in ('c', 's', 'subsecao', 'subsubsecao', 'subsubsubsecao'):
                if not str((bloco.get('d') or {}).get('titulo') or '').strip():
                    avisos.append({'codigo': 'titulo_vazio', 'id': bloco['i'],
                                   'tipo': tipo_legivel(bloco)})
    if 'paragrafo_repetido' in alertas:
        vistos = {}
        for bloco in objetos[1:]:
            if bloco.get('T') != 'p':
                continue
            texto = ' '.join(str((bloco.get('d') or {}).get('texto') or '').split())
            if len(texto) < 40:
                continue
            chave = texto.casefold()
            vistos.setdefault(chave, []).append(bloco['i'])
        for ids in vistos.values():
            if len(ids) > 1:
                avisos.append({'codigo': 'paragrafo_repetido', 'ids': ids,
                               'mensagem': f'{len(ids)} parágrafos com o texto idêntico.'})
    if 'exercicio_sem_resolucao' in alertas:
        grupos = {}
        for bloco in objetos[1:]:
            dados = bloco.get('d') or {}
            nome = str(dados.get('_grupo') or '').strip()
            if nome:
                grupos.setdefault(nome, []).append(bloco)
        material = (objetos[0].get('m') or {}).get('material') or {}
        configuracao = material.get('grupos') if isinstance(material, dict) else None
        configuracao = configuracao if isinstance(configuracao, dict) else {}
        for nome, blocos in grupos.items():
            papel_do_grupo = (configuracao.get(nome) or {}).get('papel') if isinstance(configuracao.get(nome), dict) else None
            if papel_do_grupo == 'resolucao':
                continue
            if any((b.get('d') or {}).get('_papel') == 'resolucao' for b in blocos):
                continue
            if any(str((b.get('d') or {}).get('resposta') or '').strip() for b in blocos):
                continue
            avisos.append({'codigo': 'exercicio_sem_resolucao', 'grupo': nome,
                           'ids': [b['i'] for b in blocos],
                           'mensagem': f'O grupo {nome} não tem bloco marcado como resolução.'})
    return avisos


# O diretório do projeto é fixado por main antes da validação global.
PROJECT_DIR = Path.cwd()


def linhas_de_codigo(bloco):
    """(campo, número da linha, texto) de cada linha de código do bloco.

    O bloco Código guarda o fonte em d.codigo; a Prancha guarda uma célula de
    código por linha (d.linhas[i].codigo.codigo). As duas aparecem na folha,
    então as duas entram na conta.
    """
    dados = bloco.get('d') or {}
    trechos = []
    if bloco.get('T') == 'k' and isinstance(dados.get('codigo'), str):
        trechos.append(('codigo', dados['codigo']))
    if bloco.get('T') == 'P' and isinstance(dados.get('linhas'), list):
        for indice, linha in enumerate(dados['linhas']):
            codigo = linha.get('codigo') if isinstance(linha, dict) else None
            if isinstance(codigo, dict) and isinstance(codigo.get('codigo'), str):
                trechos.append((f'linhas.{indice}.codigo', codigo['codigo']))
    saida = []
    for campo, trecho in trechos:
        for numero, texto in enumerate(trecho.split('\n'), 1):
            saida.append((campo, numero, texto))
    return saida


def codigos_longos(bloco, limite):
    """[(campo, linha, comprimento)] das linhas acima do limite. Não corta nada."""
    if not limite or limite <= 0:
        return []
    return [(campo, numero, len(texto)) for campo, numero, texto in linhas_de_codigo(bloco)
            if len(texto) > limite]


def conferir_codigo(bloco, limite):
    """Recusa gravar código acima do limite, dizendo bloco, linha e tamanho."""
    longas = codigos_longos(bloco, limite)
    if not longas:
        return
    campo, numero, comprimento = longas[0]
    falhar('codigo_longo',
           f'{bloco.get("i")}: a linha {numero} de {campo} tem {comprimento} caracteres '
           f'(limite {limite}). Quebre ou encurte a linha no arquivo e repita; nada foi '
           'truncado nem gravado. Para outro formato, use --limite-codigo N (0 desliga).',
           id=bloco.get('i'), campo=campo, linha=numero, comprimento=comprimento,
           limite=limite, linhas=[{'campo': c, 'linha': n, 'comprimento': t} for c, n, t in longas])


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


def comando_conferir(doc, schema, projeto, limite=LIMITE_CODIGO, alertas=()):
    avisos = conferir_documento(doc, schema, limite, alertas)
    # Alerta opcional informa; não reprova a conferência.
    bloqueantes = [a for a in avisos if a['codigo'] not in ALERTAS_OPCIONAIS]
    return {'ok': not bloqueantes, 'projeto': str(projeto), 'perfil': doc['perfil'],
            'limiteCodigo': limite, 'alertas': sorted(alertas or ()),
            'linhas': len(doc['objetos']), 'blocos': len(doc['objetos']) - 1,
            'sha256': hashlib.sha256(doc['bruto']).hexdigest(), 'avisos': avisos}


# Campos identificadores, referências ou caminhos nunca entram na busca textual
# implícita. O usuário ainda pode filtrar por campo, mas não consegue alterar
# IDs, imagens e vínculos por meio de uma substituição de conteúdo.
CAMPOS_PROTEGIDOS = {campo.casefold() for campo in (
    'i', 'id', 'ids', 'T', 'tipo', 'numero', 'prefixo', 'chave', 'caminho', 'path', 'arquivo', 'imagem',
    'imagemCapa', 'url', 'uri', 'etiqueta', 'referencia', 'referencias',
    'blocoLateral', '_posTextual', 'metadados', 'metadata', 'meta',
)}

# Allowlist de conteúdo textual do schema Artbook. Campos novos ou desconhecidos
# ficam preservados, mas não entram em busca/substituição até serem classificados.
CAMPOS_TEXTUAIS = {campo.casefold() for campo in (
    'abreviaturas', 'abstract', 'abstractConclusion', 'abstractMethods', 'abstractObjective', 'abstractResults',
    'agradecimentos', 'area', 'assinatura', 'atividades', 'autor', 'autorAbreviado', 'autorEpigrafe', 'autorFicha',
    'banca0', 'banca0Instituicao', 'banca1', 'banca1Instituicao', 'banca2', 'banca2Instituicao',
    'banca3', 'banca3Instituicao', 'banca4', 'banca4Instituicao', 'bibtex', 'candidato', 'chefeDepartamento',
    'cidade', 'codigo', 'conteudoAnexo', 'conteudoApendice', 'coordenadorCurso', 'coorientador',
    'coorientadorFicha', 'corpo', 'credito', 'curso', 'declaracaoIA', 'declaracaoIANegativa', 'dedicatoria',
    'detalhes', 'enderecoAutor', 'epigrafe', 'equacaoLatex', 'errata', 'fichaAreaConcentracao',
    'fichaAssunto', 'fichaAssuntos', 'fichaNatureza', 'fichaTitulo', 'fichaTituloIngles', 'glossario',
    'grauGraduacao', 'itens', 'keywords', 'latex', 'legenda', 'legendaFigura', 'linhaAprovacao', 'local',
    'modalidade', 'modelo', 'natureza', 'naturezaCip', 'nota', 'notaAutorizacao', 'notaBiblioteca',
    'notaFicha', 'notaFolhaRosto', 'orientador', 'orientadorCorpoFicha', 'orientadorFicha',
    'orientadorInstituicao', 'palavrasChave', 'preambulo', 'programa', 'referenciaBibliografica', 'reitor',
    'resumo', 'resumoConclusao', 'resumoMetodos', 'resumoObjetivo', 'resumoResultados', 'siglas', 'simbolos',
    'subtitulo', 'termos', 'texto', 'titulo', 'tituloAnexo', 'tituloApendice', 'tituloGlossario',
    'tituloGraduacao', 'tituloIngles', 'tituloObtido', 'universidade', 'linhas',
)}


def tipo_legivel(bloco):
    tipo = next((t['tipo'] for t in TIPOS if t['chave'] == bloco.get('T')), bloco.get('T'))
    return tipo


NIVEIS_DE_TITULO = {'c': 1, 's': 2, 'subsecao': 3, 'subsubsecao': 4, 'subsubsubsecao': 5}


def nome_do_grupo(bloco):
    dados = bloco.get('d') or {}
    nome = dados.get('_grupo')
    return nome.strip() if isinstance(nome, str) else ''


def grupos_do_documento(objetos):
    """Nome do grupo -> IDs, na ordem do documento."""
    saida = {}
    for bloco in objetos[1:]:
        nome = nome_do_grupo(bloco)
        if nome:
            saida.setdefault(nome, []).append(bloco['i'])
    return saida


def notas_vinculadas(objetos, ids):
    """Notas laterais cujo alvo esta no conjunto, mesmo morando fora dele.

    O vinculo e por ID (blocoLateral), entao a nota continua alinhada ao
    bloco onde ele estiver; a previa so precisa DIZER quais notas entram na
    conta para o autor nao ser surpreendido.
    """
    alvo = set(ids)
    return [b['i'] for b in objetos[1:]
            if b.get('T') == 'n' and (b.get('d') or {}).get('blocoLateral') in alvo]


def referencias_externas(objetos, copiados, renomeadas):
    """Quem, FORA da copia, cita uma etiqueta renomeada (fica no original)."""
    fora = [b for b in objetos[1:] if b['i'] not in copiados]
    achados = []
    for antiga, nova in renomeadas.items():
        de = [b['i'] for b in fora
              if ('\\ref{' + antiga + '}') in json.dumps(b.get('d') or {}, ensure_ascii=False)
              or ('\\eqref{' + antiga + '}') in json.dumps(b.get('d') or {}, ensure_ascii=False)]
        if de:
            achados.append({'etiqueta': antiga, 'nova': nova, 'de': de})
    return achados


def faixa_do_grupo(objetos, nome):
    """(início, fim) da faixa do grupo; exige que os blocos sejam contíguos."""
    nomes = grupos_do_documento(objetos)
    ids = nomes.get(nome)
    if not ids:
        falhar('grupo_ausente', f'O grupo {nome!r} não existe.',
               grupos=sorted(nomes))
    indices = [next(i for i, b in enumerate(objetos) if i and b['i'] == id_) for id_ in ids]
    if indices[-1] - indices[0] + 1 != len(indices):
        falhar('grupo_partido',
               f'O grupo {nome!r} não é contíguo: há outros blocos no meio dele. '
               'Mova-os para fora antes de tratar o grupo como unidade.',
               grupo=nome, blocos=ids)
    return indices[0], indices[-1]


def faixa_da_secao(objetos, id_alvo):
    """(início, fim) de uma seção com TODO o conteúdo até o próximo título
    de nível igual ou superior."""
    indice = next((i for i, b in enumerate(objetos) if i and b.get('i') == id_alvo), None)
    if indice is None:
        falhar('id_ausente', f'O bloco {id_alvo!r} não existe.')
    tipo = objetos[indice].get('T')
    nivel = NIVEIS_DE_TITULO.get(tipo)
    if not nivel or tipo == 'c':
        falhar('nao_e_titulo', f'{id_alvo}: só uma seção (ou subseção) se move com o conteúdo.')
    fim = len(objetos) - 1
    for i in range(indice + 1, len(objetos)):
        outro = NIVEIS_DE_TITULO.get(objetos[i].get('T'))
        if outro is not None and outro <= nivel:
            fim = i - 1
            break
    return indice, fim


def faixa_do_capitulo(objetos, numero):
    """(início, fim) de um capítulo inteiro, com o conteúdo dele."""
    inicio, fim = limites_capitulo(objetos, numero)
    return inicio, fim - 1


def faixa_da_unidade(objetos, escopo, id_alvo=None, grupo=None, numero=None):
    if escopo == 'grupo':
        return faixa_do_grupo(objetos, grupo)
    if escopo == 'secao':
        return faixa_da_secao(objetos, id_alvo)
    if escopo == 'capitulo':
        return faixa_do_capitulo(objetos, numero)
    falhar('escopo_invalido', f'Escopo desconhecido: {escopo!r}.')


def indices_capitulos(objetos):
    return [i for i, bloco in enumerate(objetos) if i and bloco.get('T') == 'c']


def numero_capitulo(objetos, indice):
    return sum(1 for i in indices_capitulos(objetos) if i <= indice)


def limites_capitulo(objetos, numero):
    capitulos = indices_capitulos(objetos)
    if not isinstance(numero, int) or numero < 1 or numero > len(capitulos):
        falhar('capitulo_ausente', f'O capítulo {numero!r} não existe.', capitulos=len(capitulos))
    inicio = capitulos[numero - 1]
    fim = capitulos[numero] if numero < len(capitulos) else len(objetos)
    return inicio, fim


def coletar_textos(valor, regra, prefixo='d', campo_textual=False):
    """Retorna (caminho, valor) para folhas textuais não identificadoras."""
    saida = []
    if isinstance(valor, dict):
        for chave, conteudo in valor.items():
            chave_normalizada = str(chave).casefold()
            if chave_normalizada in CAMPOS_PROTEGIDOS or str(chave).startswith('_'):
                continue
            filhos = regra.get('properties', {}) if isinstance(regra, dict) else {}
            regra_filha = filhos.get(chave)
            if regra_filha is None and isinstance(regra, dict):
                regra_filha = regra.get('additionalProperties')
            if not isinstance(regra_filha, dict):
                continue
            saida.extend(coletar_textos(conteudo, regra_filha, f'{prefixo}.{chave}',
                                         chave_normalizada in CAMPOS_TEXTUAIS))
    elif isinstance(valor, list):
        regra_item = regra.get('items') if isinstance(regra, dict) else None
        if not isinstance(regra_item, dict):
            return saida
        for indice, conteudo in enumerate(valor):
            saida.extend(coletar_textos(conteudo, regra_item, f'{prefixo}.{indice}', campo_textual))
    elif isinstance(valor, str) and campo_textual and isinstance(regra, dict) and regra.get('type') == 'string':
        saida.append((prefixo, valor))
    return saida


def selecionar_blocos(doc, capitulo=None, tipo=None):
    objetos = doc['objetos']
    if capitulo is not None:
        inicio, fim = limites_capitulo(objetos, capitulo)
        candidatos = range(inicio, fim)
    else:
        candidatos = range(1, len(objetos))
    tipo_chave = None
    if tipo:
        normalizado = normalizar_nome(tipo)
        encontrados = [t for t in TIPOS if normalizar_nome(t['tipo']) == normalizado
                       or normalizar_nome(t['nome']) == normalizado
                       or any(normalizar_nome(a) == normalizado for a in t['aliases'])
                       or t['chave'] == tipo]
        if len(encontrados) != 1:
            falhar('tipo_desconhecido', f'Tipo ausente ou ambíguo: {tipo!r}.', tipos=[t['tipo'] for t in TIPOS])
        tipo_chave = encontrados[0]['chave']
    return [(i, objetos[i]) for i in candidatos if i and (tipo_chave is None or objetos[i].get('T') == tipo_chave)]


def aplicar_filtros_campos(bloco, campos, schema):
    variante = alternativa_tipo(schema, bloco.get('T'))
    regra_dados = variante.get('properties', {}).get('d', {}) if variante else {}
    textos = coletar_textos(bloco.get('d', {}), regra_dados)
    if not campos:
        return textos
    procurados = set(campos)
    return [(c, v) for c, v in textos if c in procurados or c.removeprefix('d.') in procurados]


def contexto(texto, inicio, fim, margem=48):
    a, b = max(0, inicio - margem), min(len(texto), fim + margem)
    return (('…' if a else '') + texto[a:b] + ('…' if b < len(texto) else ''))


def comando_estrutura(doc):
    objetos = doc['objetos']
    capitulos = indices_capitulos(objetos)
    saida = []
    niveis = {'c': 1, 's': 2, 'subsecao': 3, 'subsubsecao': 4, 'subsubsubsecao': 5}
    for n, inicio in enumerate(capitulos, 1):
        fim = capitulos[n] if n < len(capitulos) else len(objetos)
        cap = objetos[inicio]
        raiz = {'id': cap['i'], 'tipo': 'capitulo', 'titulo': cap.get('d', {}).get('titulo', ''),
                'blocos': fim - inicio, 'secoes': []}
        pilha = [(1, raiz)]
        for indice in range(inicio + 1, fim):
            bloco = objetos[indice]
            nivel = niveis.get(bloco.get('T'))
            if nivel is None:
                continue
            while pilha and pilha[-1][0] >= nivel:
                pilha.pop()
            pai = pilha[-1][1] if pilha else raiz
            secao = {'id': bloco['i'], 'tipo': tipo_legivel(bloco),
                     'titulo': bloco.get('d', {}).get('titulo', ''), 'blocos': 1, 'secoes': []}
            pai['secoes'].append(secao)
            pilha.append((nivel, secao))
        # Cada seção conta até o próximo título do mesmo nível ou superior.
        titulos = [(i, niveis.get(objetos[i].get('T'))) for i in range(inicio + 1, fim)
                   if objetos[i].get('T') in niveis and objetos[i].get('T') != 'c']
        por_id = {secao['id']: secao for secao in _percorrer_secoes(raiz['secoes'])}
        for posicao, (indice, nivel) in enumerate(titulos):
            limite = fim
            for proximo, nivel_proximo in titulos[posicao + 1:]:
                if nivel_proximo <= nivel:
                    limite = proximo
                    break
            por_id[objetos[indice]['i']]['blocos'] = limite - indice
        saida.append({'capitulo': n, **raiz})
    return {'projeto': str(doc['caminho']), 'capitulos': saida}


def _percorrer_secoes(secoes):
    for secao in secoes:
        yield secao
        yield from _percorrer_secoes(secao['secoes'])


def comando_mostrar(doc, numero, schema):
    objetos = doc['objetos']
    inicio, fim = limites_capitulo(objetos, numero)
    blocos = []
    for bloco in objetos[inicio:fim]:
        variante = alternativa_tipo(schema, bloco.get('T'))
        regra_dados = variante.get('properties', {}).get('d', {}) if variante else {}
        textos = coletar_textos(bloco.get('d', {}), regra_dados)
        blocos.append({'id': bloco['i'], 'tipo': tipo_legivel(bloco),
                       'conteudo': [{'campo': campo.removeprefix('d.'), 'texto': valor}
                                    for campo, valor in textos]})
    return {'capitulo': numero, 'blocos': blocos}


def compilar_termo(termo, regex):
    if not termo:
        falhar('termo_vazio', 'O termo de busca não pode ser vazio.')
    try:
        return re.compile(termo if regex else re.escape(termo))
    except re.error as erro:
        falhar('regex_invalida', f'Expressão regular inválida: {erro}.')


def encontrar_ocorrencias(doc, schema, termo, capitulo=None, tipo=None, campos=None, regex=False):
    padrao = compilar_termo(termo, regex)
    encontrados = []
    for indice, bloco in selecionar_blocos(doc, capitulo, tipo):
        for campo, valor in aplicar_filtros_campos(bloco, campos, schema):
            for achado in padrao.finditer(valor):
                encontrados.append({'id': bloco['i'], 'tipo': tipo_legivel(bloco),
                                    'capitulo': numero_capitulo(doc['objetos'], indice),
                                    'campo': campo.removeprefix('d.'),
                                    'contexto': contexto(valor, achado.start(), achado.end()),
                                    'inicio': achado.start(), 'fim': achado.end()})
    return padrao, encontrados


def substituir_texto(doc, schema, padrao, novo, capitulo=None, tipo=None, campos=None, limite=LIMITE_CODIGO):
    objetos = [dict(b) for b in doc['objetos']]
    alteracoes = []
    for indice, original in selecionar_blocos(doc, capitulo, tipo):
        textos = aplicar_filtros_campos(original, campos, schema)
        dados = json.loads(json.dumps(original.get('d', {}), ensure_ascii=False))
        campos_alterados = []
        for campo, valor in textos:
            try:
                atualizado, quantidade = padrao.subn(lambda _achado: novo, valor)
            except re.error as erro:
                falhar('substituicao_invalida', f'A substituição não é válida: {erro}. Nada foi gravado.')
            if quantidade:
                alvo = dados
                partes = campo.split('.')[1:]
                for parte in partes[:-1]:
                    alvo = alvo[int(parte)] if isinstance(alvo, list) else alvo[parte]
                chave = partes[-1]
                if isinstance(alvo, list):
                    alvo[int(chave)] = atualizado
                else:
                    alvo[chave] = atualizado
                campos_alterados.append({'campo': campo.removeprefix('d.'), 'ocorrencias': quantidade,
                                         'antes': valor, 'depois': atualizado})
        if campos_alterados:
            atualizado = dict(original)
            atualizado['d'] = dados
            conferir_codigo(atualizado, limite)
            objetos[indice] = atualizado
            alteracoes.append({'id': original['i'], 'tipo': tipo_legivel(original),
                               'capitulo': numero_capitulo(doc['objetos'], indice),
                               'campos': campos_alterados})
    return objetos, alteracoes


def campos_de_texto(bloco, schema):
    """Campos de texto do bloco que podem ir para o arquivo editável."""
    variante = alternativa_tipo(schema, bloco.get('T'))
    if variante is None:
        return []
    dados = bloco.get('d') or {}
    saida = []
    for chave, spec in variante.get('properties', {}).get('d', {}).get('properties', {}).items():
        if spec.get('type') != 'string' or chave.casefold() in CAMPOS_PROTEGIDOS:
            continue
        if chave.startswith('_'):
            continue
        if isinstance(dados.get(chave), str):
            saida.append(chave)
    return saida


def blocos_da_selecao(doc, capitulo=None, secao=None, grupo=None, id_=None):
    """Os blocos que o arquivo textual cobre, na ordem do documento."""
    objetos = doc['objetos']
    if id_:
        pos = next((i for i, b in enumerate(objetos) if i and b.get('i') == id_), None)
        if pos is None:
            falhar('id_ausente', f'O bloco {id_!r} não existe.')
        return objetos[pos:pos + 1]
    if grupo:
        inicio, fim = faixa_do_grupo(objetos, grupo)
        return objetos[inicio:fim + 1]
    if secao:
        inicio, fim = faixa_da_secao(objetos, secao)
        return objetos[inicio:fim + 1]
    if capitulo is not None:
        inicio, fim = limites_capitulo(objetos, capitulo)
        return objetos[inicio:fim]
    falhar('selecao_ausente', 'Informe --capitulo, --secao, --grupo ou --id.')


def exportar_texto(doc, schema, blocos, destino):
    sha = hashlib.sha256(doc['bruto']).hexdigest()
    linhas = [
        '# Material do projeto Artbook — arquivo de edição de TEXTO',
        '#',
        '# Edite só o que está entre os marcadores e importe com:',
        '#   python3 artbook.py importar-texto --arquivo <este arquivo>',
        '#',
        '# Regras: (1) um campo por marcador, na ordem do documento; (2) o',
        '# identificador e o tipo do bloco NÃO mudam por aqui; (3) bloco ausente',
        '# do arquivo não é apagado; (4) LaTeX, citações e marcações inline são',
        '# literais. Se o projeto mudar depois da exportação, a importação é',
        '# recusada — exporte de novo.',
        f'<!-- {MARCADOR_TEXTO} versao="{VERSAO_TEXTO}" projeto="{sha}" -->',
        '',
    ]
    for bloco in blocos:
        campos = campos_de_texto(bloco, schema)
        if not campos:
            continue
        linhas.append(f'<!-- {MARCADOR_BLOCO} id="{bloco["i"]}" tipo="{bloco["T"]}" -->')
        for chave in campos:
            linhas.append(f'<!-- {MARCADOR_CAMPO} id="{bloco["i"]}" campo="{chave}" -->')
            linhas.append(str((bloco.get('d') or {}).get(chave, '')))
            linhas.append(f'<!-- /{MARCADOR_CAMPO} -->')
        linhas.append(f'<!-- /{MARCADOR_BLOCO} -->')
        linhas.append('')
    temporario = None
    try:
        fd, temporario = tempfile.mkstemp(prefix=f'.{destino.name}.', suffix='.tmp', dir=str(destino.parent))
        with os.fdopen(fd, 'wb') as saida:
            saida.write('\n'.join(linhas).encode('utf-8'))
            saida.flush()
            os.fsync(saida.fileno())
        os.replace(temporario, destino)
    except OSError as erro:
        if temporario and os.path.exists(temporario):
            os.unlink(temporario)
        falhar('exportacao_falhou', f'Não consegui gravar {destino}: {erro}')
    return {'ok': True, 'arquivo': str(destino), 'projeto': sha,
            'blocos': len(blocos), 'campos': sum(len(campos_de_texto(b, schema)) for b in blocos)}


RE_CABECALHO_TEXTO = re.compile(r'<!--\s*' + MARCADOR_TEXTO + r'\s+versao="(\d+)"\s+projeto="([a-f0-9]{64})"\s*-->')
RE_ABRE_BLOCO_TEXTO = re.compile(r'<!--\s*' + MARCADOR_BLOCO + r'\s+id="([^"]+)"\s+tipo="([^"]+)"\s*-->')
RE_ABRE_CAMPO = re.compile(r'<!--\s*' + MARCADOR_CAMPO + r'\s+id="([^"]+)"\s+campo="([^"]+)"\s*-->')
RE_FECHA_CAMPO = re.compile(r'<!--\s*/' + MARCADOR_CAMPO + r'\s*-->')
RE_FECHA_BLOCO = re.compile(r'<!--\s*/' + MARCADOR_BLOCO + r'\s*-->')
RE_INICIO_MARCADOR_CAMPO = re.compile(r'<!--\s*/?\s*' + MARCADOR_CAMPO + r'\b')


def atualizar_sha_do_arquivo(caminho, novo_sha):
    """Depois de importar, o arquivo passa a valer para o projeto NOVO.

    Sem isso, reimportar o mesmo arquivo (sem mexer em nada) seria recusado
    como "projeto alterado" — e o arquivo viraria lixo a cada rodada.
    """
    temporario = None
    try:
        texto = caminho.read_bytes().decode('utf-8')
        atualizado = RE_CABECALHO_TEXTO.sub(
            lambda achado: achado.group(0).replace(achado.group(2), novo_sha), texto, count=1)
        fd, temporario = tempfile.mkstemp(prefix=f'.{caminho.name}.', suffix='.tmp', dir=str(caminho.parent))
        with os.fdopen(fd, 'wb') as saida:
            saida.write(atualizado.encode('utf-8'))
            saida.flush()
            os.fsync(saida.fileno())
        os.replace(temporario, caminho)
        return True
    except (OSError, UnicodeDecodeError):
        if temporario and os.path.exists(temporario):
            os.unlink(temporario)
        return False


def ler_arquivo_texto(caminho):
    """Devolve (sha exportado, tipos por ID, campos por ID)."""
    try:
        bruto = caminho.read_bytes().decode('utf-8')
    except (OSError, UnicodeDecodeError) as erro:
        falhar('arquivo_invalido', f'Não consegui ler {caminho} em UTF-8: {erro}')
    cabecalho = RE_CABECALHO_TEXTO.search(bruto)
    if not cabecalho:
        falhar('cabecalho_texto_ausente',
               'O arquivo não tem o cabeçalho do formato (exporte de novo com exportar-texto).')
    if RE_CABECALHO_TEXTO.search(bruto, cabecalho.end()):
        falhar("marcador_duplicado", "Há mais de um cabeçalho artbook:texto. Importe uma exportação por vez.")
    if int(cabecalho.group(1)) != VERSAO_TEXTO:
        falhar('versao_texto_desconhecida',
               f'Versão {cabecalho.group(1)} do arquivo; esta CLI entende a {VERSAO_TEXTO}.')
    campos = {}
    tipos = {}
    bloco_id = None
    tipo_bloco = None
    campo_id = None
    chave_campo = None
    inicio_valor = None
    posicao = cabecalho.end()
    while True:
        candidatos = []
        for classe, regex in (('bloco', RE_ABRE_BLOCO_TEXTO), ('campo', RE_ABRE_CAMPO),
                              ('fecha', RE_FECHA_CAMPO), ('fecha_bloco', RE_FECHA_BLOCO),
                              ('invalido', RE_INICIO_MARCADOR_CAMPO)):
            achado = regex.search(bruto, posicao)
            if achado:
                candidatos.append((achado.start(), classe, achado))
        if not candidatos:
            if bloco_id is not None or chave_campo is not None:
                falhar('marcador_sem_fechamento', 'Há um marcador de bloco ou campo sem fechamento.')
            break
        _, classe, achado = min(candidatos, key=lambda item: item[0])
        if classe == 'invalido':
            falhar('marcador_invalido', 'Marcador artbook:campo inválido. Exporte o arquivo de novo.')
        if classe == 'bloco':
            if bloco_id is not None:
                falhar('marcador_aninhado', f'O bloco {bloco_id!r} ainda não foi fechado antes do próximo bloco.')
            bloco_id, tipo_bloco = achado.group(1), achado.group(2)
            if bloco_id in tipos:
                falhar('marcador_duplicado', f'O bloco {bloco_id!r} aparece mais de uma vez no arquivo.')
            tipos[bloco_id] = tipo_bloco
            campos[bloco_id] = {}
            posicao = achado.end()
            continue
        if classe == 'campo':
            if bloco_id is None:
                falhar('marcador_sem_bloco', 'Um campo aparece fora do marcador de bloco.')
            if chave_campo is not None:
                falhar('marcador_aninhado', f'O campo {chave_campo!r} do bloco {bloco_id!r} ainda não foi fechado.')
            campo_id, chave_campo = achado.group(1), achado.group(2)
            if campo_id != bloco_id:
                falhar('marcador_bloco_divergente', f'O campo declara ID {campo_id!r}, mas o bloco aberto é {bloco_id!r}.')
            if chave_campo in campos[bloco_id]:
                falhar('marcador_duplicado', f'O campo {chave_campo!r} do bloco {bloco_id!r} aparece mais de uma vez.')
            inicio_valor = achado.end()
            posicao = achado.end()
            continue
        if classe == 'fecha_bloco':
            if chave_campo is not None:
                falhar('marcador_sem_fechamento',
                       f'O campo {chave_campo!r} do bloco {bloco_id!r} não foi fechado antes do fim do bloco.')
            if bloco_id is None:
                falhar('marcador_sem_abertura', 'Há um fechamento de bloco sem bloco aberto.')
            bloco_id = None
            tipo_bloco = None
            posicao = achado.end()
            continue
        if chave_campo is None:
            falhar('marcador_sem_abertura', 'Há um marcador de fechamento de campo sem campo aberto.')
        if campo_id != bloco_id:
            falhar('marcador_bloco_divergente', f'O campo {campo_id!r} não pertence ao bloco aberto {bloco_id!r}.')
        texto = bruto[inicio_valor:achado.start()]
        # As quebras imediatamente internas pertencem à moldura do arquivo;
        # qualquer quebra adicional é conteúdo literal do campo.
        if texto.startswith('\r\n'):
            texto = texto[2:]
        elif texto.startswith('\n'):
            texto = texto[1:]
        if texto.endswith('\r\n'):
            texto = texto[:-2]
        elif texto.endswith('\n'):
            texto = texto[:-1]
        campos[bloco_id][chave_campo] = texto
        campo_id = None
        chave_campo = None
        inicio_valor = None
        posicao = achado.end()
    if bloco_id is not None:
        falhar('marcador_sem_fechamento', f'O bloco {bloco_id!r} não tem marcador de fechamento.')
    if not any(campos.values()):
        falhar('arquivo_sem_campos', 'Nenhum campo encontrado no arquivo. Use o exportar-texto como ponto de partida.')
    return cabecalho.group(2), tipos, campos


DIAGRAMA_VERSAO = 1
# FONTE ÚNICA dos tipos de diagrama: o argparse (--tipo) e o gerador leem daqui,
# para a opção nunca recusar um tipo que o gerador sabe desenhar.
TIPOS_DIAGRAMA = ('cronograma', 'linha-do-tempo', 'passos', 'composicao', 'vetores', 'matriz',
                  'distribuicao-trabalho', 'fluxograma')
# A opção --png SEM valor pede para ANEXAR o PNG ao projeto (em vez de exportar).
PNG_ANEXAR = '@anexar'
FONTE_MINIMA_DIAGRAMA = 6.0


def numero_do_diagrama(valor, campo):
    if isinstance(valor, bool) or not isinstance(valor, (int, float)):
        falhar('diagrama_invalido', f'{campo}: esperado um número, veio {valor!r}.')
    return float(valor)


def texto_do_diagrama(valor, campo):
    if valor is None:
        return ''
    if not isinstance(valor, str):
        falhar('diagrama_invalido', f'{campo}: esperado texto, veio {valor!r}.')
    return valor


def ler_dados_do_diagrama(caminho):
    try:
        dados = decodificar_json(caminho.read_text(encoding='utf-8'), str(caminho))
    except OSError as erro:
        falhar('diagrama_ausente', f'Não consegui ler {caminho}: {erro}')
    if not isinstance(dados, dict):
        falhar('diagrama_invalido', 'O arquivo do diagrama precisa conter um objeto JSON.')
    if dados.get('versao') not in (None, DIAGRAMA_VERSAO):
        falhar('diagrama_invalido', f'Versão {dados.get("versao")!r} do diagrama; esta CLI entende a {DIAGRAMA_VERSAO}.')
    return dados


def _escapar_no_tikz(texto):
    """O rótulo é LaTeX do autor: só os caracteres que o TikZ trataria como
    sintaxe (%; e o próprio & fora de matemática) são preservados como estão —
    nada é escapado, para o LaTeX do rótulo chegar igual ao PDF."""
    return texto.replace('\n', ' ')


def _fonte_do_diagrama(largura_mm, linhas):
    """Corpo do texto em pt, com o mínimo legível respeitado."""
    fonte = 8.0
    if largura_mm < 70:
        fonte = 7.0
    if largura_mm < 55:
        fonte = 6.0
    if linhas > 8:
        fonte = max(FONTE_MINIMA_DIAGRAMA, fonte - 1.0)
    return fonte


def _barra_tikz(x, y, largura, altura, tipo, rotulo):
    """Uma barra de trabalho/espera. Trabalho é preenchido; espera é tracejada:
    a diferença continua legível em preto e branco."""
    estilo = 'draw, fill=black!15' if tipo != 'espera' else 'draw, dashed, fill=white'
    partes = [f'\\draw[{estilo}] ({x:.2f},{y:.2f}) rectangle ({x + largura:.2f},{y + altura:.2f});']
    if rotulo:
        partes.append(f'\\node[font=\\tiny, align=center] at ({x + largura / 2:.2f},{y + altura / 2:.2f}) {{{rotulo}}};')
    return partes


def _fonte_da_figura(largura_mm):
    """Piso de fonte legível: 8 pt, caindo para 6 pt em figuras estreitas."""
    if largura_mm < 55:
        return 6.0
    if largura_mm < 75:
        return 7.0
    return 8.0


def _tikz_vetores(dados, largura_mm):
    """Vetores no plano: setas a partir da origem, com rótulo LaTeX na ponta."""
    if dados.get('dimensoes') not in (None, 2):
        falhar('diagrama_invalido', 'vetores aceita duas dimensões (dimensoes: 2).')
    vetores = dados.get('vetores') or []
    if not isinstance(vetores, list) or not vetores:
        falhar('diagrama_invalido', 'vetores: informe uma lista com x e y de cada vetor.')
    pontos = []
    for indice, vetor in enumerate(vetores):
        x = numero_do_diagrama(vetor.get('x'), f'vetores[{indice}].x')
        y = numero_do_diagrama(vetor.get('y'), f'vetores[{indice}].y')
        pontos.append((x, y, texto_do_diagrama(vetor.get('rotulo'), f'vetores[{indice}].rotulo')))
    limite = max([abs(valor) for x, y, _ in pontos for valor in (x, y)] + [1.0])
    util = max(20.0, largura_mm - 10.0)
    escala = util / 2 / (limite * 1.2)
    fonte = _fonte_da_figura(largura_mm)
    origem = (5.0 + util / 2, 5.0 + util / 2)
    corpo = [f'\\begin{{tikzpicture}}[x=1mm,y=1mm,font=\\fontsize{{{fonte:g}}}{{{fonte * 1.2:g}}}\\selectfont]']
    corpo.append(f'\\draw[->, thin] ({origem[0] - util / 2:.2f},{origem[1]:.2f}) -- ({origem[0] + util / 2:.2f},{origem[1]:.2f});')
    corpo.append(f'\\draw[->, thin] ({origem[0]:.2f},{origem[1] - util / 2:.2f}) -- ({origem[0]:.2f},{origem[1] + util / 2:.2f});')
    for x, y, rotulo in pontos:
        alvo = (origem[0] + x * escala, origem[1] + y * escala)
        corpo.append(f'\\draw[->, semithick] ({origem[0]:.2f},{origem[1]:.2f}) -- ({alvo[0]:.2f},{alvo[1]:.2f});')
        if rotulo:
            corpo.append(f'\\node[anchor=south west] at ({alvo[0]:.2f},{alvo[1]:.2f}) {{{rotulo}}};')
    corpo.append('\\end{tikzpicture}')
    return '\n'.join(corpo), []


def _tikz_matriz(dados, largura_mm):
    """Matriz com colchetes, destaques em cinza e rótulos de linha/coluna."""
    linhas = dados.get('linhas')
    if not isinstance(linhas, list) or not linhas or not all(isinstance(l, list) for l in linhas):
        falhar('diagrama_invalido', 'matriz: "linhas" precisa ser uma lista de listas de células.')
    colunas = max(len(linha) for linha in linhas)
    if any(len(linha) != colunas for linha in linhas):
        falhar('diagrama_invalido', 'matriz: todas as linhas precisam ter o mesmo número de células.')
    rotulos_linhas = dados.get('rotulosLinhas') or []
    rotulos_colunas = dados.get('rotulosColunas') or []
    destaques = {(int(d.get('linha', -1)), int(d.get('coluna', -1))) for d in (dados.get('destaques') or [])}
    margem = 14.0 if rotulos_linhas else 8.0
    topo_rotulos = 7.0 if rotulos_colunas else 3.0
    util = max(20.0, largura_mm - margem - 6.0)
    celula = min(16.0, util / colunas)
    altura = celula * 0.8
    fonte = _fonte_da_figura(largura_mm)
    x0 = margem
    y0 = topo_rotulos
    corpo = [f'\\begin{{tikzpicture}}[x=1mm,y=1mm,font=\\fontsize{{{fonte:g}}}{{{fonte * 1.2:g}}}\\selectfont]']
    largura_total = celula * colunas
    altura_total = altura * len(linhas)
    for indice_linha, linha in enumerate(linhas):
        for indice_coluna, celula_texto in enumerate(linha):
            x = x0 + indice_coluna * celula
            y = y0 + (len(linhas) - 1 - indice_linha) * altura
            estilo = 'draw'
            if (indice_linha, indice_coluna) in destaques:
                estilo = 'draw, thick, fill=black!20'
            corpo.append(f'\\draw[{estilo}] ({x:.2f},{y:.2f}) rectangle ({x + celula:.2f},{y + altura:.2f});')
            texto = texto_do_diagrama(celula_texto, 'matriz.linhas[][]')
            if texto:
                corpo.append(f'\\node at ({x + celula / 2:.2f},{y + altura / 2:.2f}) {{{texto}}};')
    # Colchetes: dois traços verticais com pequenos pés, um de cada lado.
    for x_borda, sinal in ((x0, -1), (x0 + largura_total, 1)):
        corpo.append(f'\\draw[thick] ({x_borda + sinal * 1.2:.2f},{y0:.2f}) -- ({x_borda + sinal * 1.2:.2f},{y0 + altura_total:.2f});')
        corpo.append(f'\\draw[thick] ({x_borda + sinal * 1.2:.2f},{y0 + altura_total:.2f}) -- ({x_borda + sinal * 1.2 + sinal * -1.2:.2f},{y0 + altura_total:.2f});')
        corpo.append(f'\\draw[thick] ({x_borda + sinal * 1.2:.2f},{y0:.2f}) -- ({x_borda + sinal * 1.2 + sinal * -1.2:.2f},{y0:.2f});')
    for indice, rotulo in enumerate(rotulos_colunas[:colunas]):
        texto = texto_do_diagrama(rotulo, 'matriz.rotulosColunas[]')
        if texto:
            corpo.append(f'\\node at ({x0 + indice * celula + celula / 2:.2f},{y0 + altura_total + 2.5:.2f}) {{{texto}}};')
    for indice, rotulo in enumerate(rotulos_linhas[:len(linhas)]):
        texto = texto_do_diagrama(rotulo, 'matriz.rotulosLinhas[]')
        if texto:
            y = y0 + (len(linhas) - 1 - indice) * altura + altura / 2
            corpo.append(f'\\node[anchor=east] at ({x0 - 2.5:.2f},{y:.2f}) {{{texto}}};')
    rotulo = texto_do_diagrama(dados.get('rotulo'), 'matriz.rotulo')
    if rotulo:
        corpo.append(f'\\node[anchor=east] at ({x0 - 6.5:.2f},{y0 + altura_total / 2:.2f}) {{{rotulo}}};')
    corpo.append('\\end{tikzpicture}')
    return '\n'.join(corpo), []


def _tikz_distribuicao(dados, largura_mm):
    """Distribuição de trabalho: linhas x colunas com marcas explícitas."""
    linhas = dados.get('linhas') or []
    colunas = dados.get('colunas') or []
    if not linhas or not colunas:
        falhar('diagrama_invalido', 'distribuicao-trabalho: informe "linhas" e "colunas".')
    celulas = dados.get('celulas') or []
    marcas = {}
    for celula in celulas:
        marcas[(int(celula.get('linha', -1)), int(celula.get('coluna', -1)))] = texto_do_diagrama(celula.get('rotulo'), 'celulas[].rotulo')
    margem = 26.0
    util = max(20.0, largura_mm - margem - 4.0)
    largura_celula = util / len(colunas)
    altura_celula = 7.0
    fonte = _fonte_da_figura(largura_mm)
    corpo = [f'\\begin{{tikzpicture}}[x=1mm,y=1mm,font=\\fontsize{{{fonte:g}}}{{{fonte * 1.2:g}}}\\selectfont]']
    topo = 8.0
    for indice, coluna in enumerate(colunas):
        texto = texto_do_diagrama(coluna, 'colunas[]')
        if texto:
            corpo.append(f'\\node at ({margem + indice * largura_celula + largura_celula / 2:.2f},{topo - 3:.2f}) {{{texto}}};')
    for indice_linha, linha in enumerate(linhas):
        y = topo + (len(linhas) - 1 - indice_linha) * altura_celula
        texto = texto_do_diagrama(linha, 'linhas[]')
        if texto:
            corpo.append(f'\\node[anchor=east] at ({margem - 2:.2f},{y + altura_celula / 2:.2f}) {{{texto}}};')
        for indice_coluna in range(len(colunas)):
            x = margem + indice_coluna * largura_celula
            corpo.append(f'\\draw[thin] ({x:.2f},{y:.2f}) rectangle ({x + largura_celula:.2f},{y + altura_celula:.2f});')
            marca = marcas.get((indice_linha, indice_coluna))
            if marca is not None:
                if marca:
                    corpo.append(f'\\node at ({x + largura_celula / 2:.2f},{y + altura_celula / 2:.2f}) {{{marca}}};')
                else:
                    corpo.append(f'\\fill[black!45] ({x + largura_celula / 2:.2f},{y + altura_celula / 2:.2f}) circle (1.2);')
    corpo.append('\\end{tikzpicture}')
    return '\n'.join(corpo), []


def _tikz_fluxograma(dados, largura_mm):
    """Fluxograma com layout por níveis: quem não tem entrada começa."""
    nos = dados.get('nos') or []
    arestas = dados.get('arestas') or []
    if not isinstance(nos, list) or not nos:
        falhar('diagrama_invalido', 'fluxograma: informe "nos" (id, rotulo, forma).')
    por_id = {}
    for no in nos:
        id_no = texto_do_diagrama(no.get('id'), 'nos[].id').strip()
        if not id_no:
            falhar('diagrama_invalido', 'fluxograma: cada nó precisa de "id".')
        if id_no in por_id:
            falhar('diagrama_invalido', f'fluxograma: o id {id_no!r} aparece duas vezes.')
        por_id[id_no] = no
    entradas = {texto_do_diagrama(a.get('para'), 'arestas[].para').strip() for a in arestas}
    for aresta in arestas:
        de = texto_do_diagrama(aresta.get('de'), 'arestas[].de').strip()
        para = texto_do_diagrama(aresta.get('para'), 'arestas[].para').strip()
        if de not in por_id or para not in por_id:
            falhar('diagrama_invalido', f'fluxograma: a aresta {de!r} -> {para!r} cita nó inexistente.')
    # Níveis por BFS a partir dos nós sem entrada; ciclo fechado entra no último.
    niveis = {}
    fila = [(id_no, 0) for id_no in por_id if id_no not in entradas]
    if not fila:
        fila = [(next(iter(por_id)), 0)]
    while fila:
        id_no, nivel = fila.pop(0)
        if id_no in niveis and niveis[id_no] <= nivel:
            continue
        niveis[id_no] = nivel
        for aresta in arestas:
            if texto_do_diagrama(aresta.get('de'), 'arestas[].de').strip() == id_no:
                fila.append((texto_do_diagrama(aresta.get('para'), 'arestas[].para').strip(), nivel + 1))
    avisos = []
    for id_no in por_id:
        if id_no not in niveis:
            niveis[id_no] = max(niveis.values() or [0]) + 1
            avisos.append({'codigo': 'no_fora_do_fluxo',
                           'mensagem': f'O nó {id_no!r} não é alcançável a partir do início; foi posto no fim.'})
    colunas = {}
    for id_no, nivel in niveis.items():
        colunas.setdefault(nivel, []).append(id_no)
    largura_no = 26.0
    altura_no = 10.0
    vao_x = 10.0
    vao_y = 6.0
    fonte = _fonte_da_figura(largura_mm)
    if (max(colunas) + 1) * (largura_no + vao_x) > largura_mm:
        largura_no = max(16.0, largura_mm / (max(colunas) + 1) - vao_x)
        avisos.append({'codigo': 'desenho_estreito',
                       'mensagem': 'Muitos níveis para esta largura: os nós foram estreitados.'})
    centros = {}
    corpo = [f'\\begin{{tikzpicture}}[x=1mm,y=1mm,font=\\fontsize{{{fonte:g}}}{{{fonte * 1.2:g}}}\\selectfont]']
    for nivel in sorted(colunas):
        ids = colunas[nivel]
        for indice, id_no in enumerate(ids):
            x = 4.0 + nivel * (largura_no + vao_x)
            y = 6.0 + (len(ids) - 1 - indice) * (altura_no + vao_y)
            centros[id_no] = (x + largura_no / 2, y + altura_no / 2)
            no = por_id[id_no]
            forma = no.get('forma', 'processo')
            rotulo = texto_do_diagrama(no.get('rotulo'), 'nos[].rotulo') or id_no
            cx, cy = centros[id_no]
            if forma == 'decisao':
                corpo.append(f'\\draw ({cx:.2f},{cy + altura_no / 2:.2f}) -- ({cx + largura_no / 2:.2f},{cy:.2f}) '
                             f'-- ({cx:.2f},{cy - altura_no / 2:.2f}) -- ({cx - largura_no / 2:.2f},{cy:.2f}) -- cycle;')
            elif forma == 'dados':
                deslocamento = 3.0
                corpo.append(f'\\draw ({x + deslocamento:.2f},{y:.2f}) -- ({x + largura_no:.2f},{y:.2f}) '
                             f'-- ({x + largura_no - deslocamento:.2f},{y + altura_no:.2f}) -- ({x:.2f},{y + altura_no:.2f}) -- cycle;')
            elif forma in ('inicio', 'fim'):
                corpo.append(f'\\draw[rounded corners=3mm] ({x:.2f},{y:.2f}) rectangle ({x + largura_no:.2f},{y + altura_no:.2f});')
            else:
                corpo.append(f'\\draw ({x:.2f},{y:.2f}) rectangle ({x + largura_no:.2f},{y + altura_no:.2f});')
            corpo.append(f'\\node[align=center] at ({cx:.2f},{cy:.2f}) {{{rotulo}}};')
    for aresta in arestas:
        de = texto_do_diagrama(aresta.get('de'), 'arestas[].de').strip()
        para = texto_do_diagrama(aresta.get('para'), 'arestas[].para').strip()
        origem = centros[de]
        destino = centros[para]
        corpo.append(f'\\draw[->, semithick] ({origem[0]:.2f},{origem[1]:.2f}) -- ({destino[0]:.2f},{destino[1]:.2f});')
        rotulo = texto_do_diagrama(aresta.get('rotulo'), 'arestas[].rotulo')
        if rotulo:
            meio_x = (origem[0] + destino[0]) / 2
            meio_y = (origem[1] + destino[1]) / 2
            corpo.append(f'\\node[fill=white, inner sep=1pt] at ({meio_x:.2f},{meio_y:.2f}) {{{rotulo}}};')
    corpo.append('\\end{tikzpicture}')
    return '\n'.join(corpo), avisos


def tikz_do_diagrama(dados, largura_mm):
    """JSON declarativo -> TikZ. Sem rede, sem IA: só geometria e rótulos.

    A largura útil é a pedida em milímetros; as coordenadas usam x=1mm,y=1mm,
    então a figura entra na coluna no tamanho exato. Cada tipo tem o seu
    desenho e todos compartilham a regra de legibilidade em P&B (traço e
    preenchimento, nunca cor) e o piso de fonte.
    """
    if largura_mm <= 0:
        falhar('diagrama_invalido', 'A largura em milímetros precisa ser positiva.')
    tipo = dados.get('tipo')
    if tipo == 'passos':
        return _tikz_passos(dados, largura_mm)
    if tipo == 'composicao':
        return tikz_composicao(dados, largura_mm, PROJECT_DIR)
    if tipo in ('cronograma', 'linha-do-tempo'):
        return _tikz_tempo(dados, largura_mm)
    if tipo == 'vetores':
        return _tikz_vetores(dados, largura_mm)
    if tipo == 'matriz':
        return _tikz_matriz(dados, largura_mm)
    if tipo == 'distribuicao-trabalho':
        return _tikz_distribuicao(dados, largura_mm)
    if tipo == 'fluxograma':
        return _tikz_fluxograma(dados, largura_mm)
    falhar('diagrama_tipo_desconhecido',
           f'Tipo {tipo!r}; use {", ".join(repr(nome) for nome in TIPOS_DIAGRAMA)}.')


def _tikz_tempo(dados, largura_mm):
    """Linha do tempo e cronograma de execução (o desenho original).

    A largura útil é a pedida em milímetros; as coordenadas usam x=1mm,y=1mm,
    então a figura entra na coluna no tamanho exato.
    """
    tipo = dados.get('tipo')
    faixas = dados.get('faixas') or []
    eventos = dados.get('eventos') or []
    if not isinstance(faixas, list) or not isinstance(eventos, list):
        falhar('diagrama_invalido', 'faixas e eventos precisam ser listas.')
    if not faixas and not eventos:
        falhar('diagrama_invalido', 'O diagrama não tem faixas nem eventos.')
    escala = dados.get('escala', 'proporcional')
    if escala not in ('proporcional', 'sequencia'):
        falhar('diagrama_invalido', 'escala aceita "proporcional" ou "sequencia".')
    avisos = []
    if escala == 'sequencia' and tipo == 'linha-do-tempo':
        avisos.append({'codigo': 'escala_de_sequencia',
                       'mensagem': 'Sequência sem escala: os instantes não são proporcionais ao tempo.'})

    # Domínio do tempo (proporcional) ou fatias iguais (sequência).
    inicios, fins = [], []
    for faixa in faixas:
        for tarefa in (faixa.get('tarefas') or []):
            de = numero_do_diagrama(tarefa.get('de'), 'tarefas[].de')
            ate = numero_do_diagrama(tarefa.get('ate'), 'tarefas[].ate')
            if ate <= de:
                falhar('diagrama_invalido', f'Tarefa {tarefa.get("rotulo")!r}: "ate" precisa ser maior que "de".')
            inicios.append(de)
            fins.append(ate)
    for evento in eventos:
        em = numero_do_diagrama(evento.get('em'), 'eventos[].em')
        inicios.append(em)
        fins.append(em)
    for barreira in (dados.get('barreiras') or []):
        em = numero_do_diagrama(barreira.get('em'), 'barreiras[].em')
        inicios.append(em)
        fins.append(em)
    inicio = numero_do_diagrama(dados.get('inicio'), 'inicio') if dados.get('inicio') is not None else min(inicios)
    fim = numero_do_diagrama(dados.get('fim'), 'fim') if dados.get('fim') is not None else max(fins)
    if fim <= inicio:
        # Um único instante (ou todos no mesmo ponto) não tem domínio: abre 1
        # unidade para o desenho caber. Domínio DECLARADO inconsistente é erro.
        if dados.get('inicio') is not None and dados.get('fim') is not None:
            falhar('diagrama_invalido', 'O fim do domínio precisa ser maior que o início.')
        fim = inicio + 1

    margem_esq = 22.0 if faixas else 6.0
    largura_util = max(20.0, largura_mm - margem_esq - 6.0)
    if escala == 'sequencia':
        total_fatias = sum(len(f.get('tarefas') or []) for f in faixas) or 1
        fatia = largura_util / total_fatias
        def x_de(_valor):
            return margem_esq + _valor * fatia
    else:
        def x_de(valor):
            return margem_esq + (valor - inicio) / (fim - inicio) * largura_util

    altura_barra = 4.5
    passo = 9.0
    linhas = len(faixas) or 1
    fonte = _fonte_do_diagrama(largura_mm, linhas)
    if fonte < FONTE_MINIMA_DIAGRAMA:
        avisos.append({'codigo': 'fonte_pequena',
                       'mensagem': f'A largura de {largura_mm:g} mm deixa a fonte abaixo de {FONTE_MINIMA_DIAGRAMA:g} pt.'})
    if fonte <= 6.0 and linhas > 10:
        avisos.append({'codigo': 'desenho_ilegivel',
                       'mensagem': 'Muitas faixas para esta largura: reduza as linhas ou aumente --largura-mm.'})
    topo = 6.0
    corpo = []
    corpo.append(f'\\begin{{tikzpicture}}[x=1mm,y=1mm,font=\\fontsize{{{fonte:g}}}{{{fonte * 1.2:g}}}\\selectfont]')
    # Rótulos das faixas e barras.
    for indice, faixa in enumerate(faixas):
        y = topo + indice * passo
        rotulo_faixa = texto_do_diagrama(faixa.get('rotulo'), 'faixas[].rotulo')
        if rotulo_faixa:
            corpo.append(f'\\node[anchor=east,font=\\tiny] at ({margem_esq - 1.5:.2f},{y + altura_barra / 2:.2f}) {{{rotulo_faixa}}};')
        cursor = 0
        for tarefa in (faixa.get('tarefas') or []):
            de = numero_do_diagrama(tarefa.get('de'), 'tarefas[].de')
            ate = numero_do_diagrama(tarefa.get('ate'), 'tarefas[].ate')
            if escala == 'sequencia':
                x0, x1 = x_de(cursor), x_de(cursor + 1)
                cursor += 1
            else:
                x0, x1 = x_de(de), x_de(ate)
            rotulo = texto_do_diagrama(tarefa.get('rotulo'), 'tarefas[].rotulo')
            corpo.extend(_barra_tikz(x0, y, max(0.8, x1 - x0), altura_barra,
                                     tarefa.get('tipo', 'trabalho'), rotulo))
    # Barreiras de sincronização: linha vertical grossa com rótulo no alto.
    for barreira in (dados.get('barreiras') or []):
        em = numero_do_diagrama(barreira.get('em'), 'barreiras[].em')
        x = x_de(em)
        corpo.append(f'\\draw[thick, dashed] ({x:.2f},{topo - 2:.2f}) -- ({x:.2f},{topo + linhas * passo:.2f});')
        rotulo = texto_do_diagrama(barreira.get('rotulo'), 'barreiras[].rotulo')
        if rotulo:
            corpo.append(f'\\node[above,font=\\tiny] at ({x:.2f},{topo - 2:.2f}) {{{rotulo}}};')
    # Eventos: círculo cheio (marco) ou losango desenhado à mão (sem biblioteca).
    for evento in eventos:
        em = numero_do_diagrama(evento.get('em'), 'eventos[].em')
        x = x_de(em)
        y = topo + linhas * passo + 3.0
        rotulo = texto_do_diagrama(evento.get('rotulo'), 'eventos[].rotulo')
        if evento.get('tipo') == 'marco':
            corpo.append(f'\\fill ({x:.2f},{y:.2f}) circle (1.1);')
        else:
            corpo.append(f'\\draw ({x:.2f},{y - 1.4:.2f}) -- ({x + 1.4:.2f},{y:.2f}) -- ({x:.2f},{y + 1.4:.2f}) -- ({x - 1.4:.2f},{y:.2f}) -- cycle;')
        if rotulo:
            corpo.append(f'\\node[above,font=\\tiny] at ({x:.2f},{y + 1.8:.2f}) {{{rotulo}}};')
    # Dependências: seta do fim de uma tarefa até o início de outra (pelo rótulo).
    posicoes = {}
    for indice, faixa in enumerate(faixas):
        y = topo + indice * passo
        cursor = 0
        for tarefa in (faixa.get('tarefas') or []):
            rotulo = texto_do_diagrama(tarefa.get('rotulo'), 'tarefas[].rotulo')
            if not rotulo:
                continue
            if escala == 'sequencia':
                x0, x1 = x_de(cursor), x_de(cursor + 1)
                cursor += 1
            else:
                x0 = x_de(numero_do_diagrama(tarefa.get('de'), 'tarefas[].de'))
                x1 = x_de(numero_do_diagrama(tarefa.get('ate'), 'tarefas[].ate'))
            posicoes.setdefault(rotulo, (x0, x1, y + altura_barra / 2))
    for dependencia in (dados.get('dependencias') or []):
        de = texto_do_diagrama(dependencia.get('de'), 'dependencias[].de')
        para = texto_do_diagrama(dependencia.get('para'), 'dependencias[].para')
        if de not in posicoes or para not in posicoes:
            avisos.append({'codigo': 'dependencia_sem_tarefa',
                           'mensagem': f'A dependência {de!r} -> {para!r} cita tarefa sem rótulo no diagrama.'})
            continue
        _, x_fim, y_de = posicoes[de]
        x_inicio, _, y_para = posicoes[para]
        corpo.append(f'\\draw[->, semithick] ({x_fim:.2f},{y_de:.2f}) -- ({x_inicio:.2f},{y_para:.2f});')
    corpo.append('\\end{tikzpicture}')
    return '\n'.join(corpo), avisos


def dados_da_figura_do_diagrama(tikz, args, dados):
    """A Figura guarda o TikZ de origem; a CLI preenche o PNG local ao inserir."""
    if dados.get('tipo') == 'composicao':
        fonte = '% artbook-composicao: fonte canonica editavel em d.diagrama\n' + tikz
        saida = {
            'diagrama': {**dados, 'versao': DIAGRAMA_VERSAO},
        }
    else:
        json_uma_linha = json.dumps({**dados, 'versao': DIAGRAMA_VERSAO}, ensure_ascii=False, separators=(',', ':'))
        fonte = f'% artbook-diagrama: {json_uma_linha}\n{tikz}'
        saida = {}
    saida.update({
        'imagem': '',
        'tikz': fonte,
        'figuraLargura': '',
        'legenda': args.legenda or dados.get('titulo') or 'Diagrama',
        'credito': args.credito,
        'anoFonte': args.ano_fonte or str(__import__('datetime').date.today().year),
        'etiqueta': args.etiqueta,
    })
    return saida


def falhar_erro_modelo(erro):
    falhar(getattr(erro, 'codigo', 'modelo_invalido'), str(erro), **getattr(erro, 'dados', {}))


def config_do_grupo_no_cabecalho(cabecalho, grupo):
    metadados = cabecalho.get('m') or {}
    if not isinstance(metadados, dict):
        falhar('metadados_material_invalidos', 'm precisa ser objeto para salvar ou inserir modelos.')
    material = metadados.get('material') or {}
    if not isinstance(material, dict):
        falhar('metadados_material_invalidos', 'm.material precisa ser objeto.')
    grupos = material.get('grupos') or {}
    if not isinstance(grupos, dict):
        falhar('metadados_material_invalidos', 'm.material.grupos precisa ser objeto.')
    configuracao = grupos.get(grupo) or {}
    if not isinstance(configuracao, dict):
        falhar('metadados_material_invalidos', f'm.material.grupos.{grupo} precisa ser objeto.')
    return configuracao


def validar_bloco_de_modelo(bloco, tipo, schema):
    variante = alternativa_tipo(schema, tipo)
    if variante is None:
        raise ValueError(f'Tipo {tipo!r} não existe no schema do projeto de destino.')
    validar_bloco_existente(bloco, variante, f'modelo {bloco.get("i", "?")}')


def criar_parser():
    parser = argparse.ArgumentParser(
        prog='artbook.py',
        description=('Edite Artbook NDJSON com validação e gravação segura. Os demais comandos usam só a biblioteca padrão Python; '
                     'PNG de diagramas requer TeX Live instalado localmente e não usa rede.'))
    parser.add_argument('--projeto', type=Path, default=Path('projeto.ndjson'), help='caminho do projeto (padrão: ./projeto.ndjson)')
    parser.add_argument('--schema', type=Path, help='schema gerado pelo Artbook (padrão: artbook.schema.json junto ao projeto)')
    parser.add_argument('--limite-codigo', type=int, default=LIMITE_CODIGO, metavar='N',
                        help=f'colunas de código aceitas por linha (padrão: {LIMITE_CODIGO}; 0 desliga)')
    sub = parser.add_subparsers(dest='acao', required=True)
    def opcao_limite(cmd):
        # Aceita a opção antes OU depois do subcomando; SUPPRESS mantém o
        # default global quando ela não aparece aqui.
        cmd.add_argument('--limite-codigo', type=int, default=argparse.SUPPRESS, metavar='N',
                         help='colunas de código aceitas por linha (padrão: o valor global)')

    conferir = sub.add_parser('conferir', help='validar o documento sem editar')
    opcao_limite(conferir)
    conferir.add_argument('--alerta-titulos-vazios', action='store_true',
                          help='avisar capítulos e seções sem título')
    conferir.add_argument('--alerta-paragrafos-repetidos', action='store_true',
                          help='avisar parágrafos com o texto exatamente repetido')
    conferir.add_argument('--alerta-exercicio-sem-resolucao', action='store_true',
                          help='avisar grupos de exercício sem bloco marcado como resolução')
    sub.add_parser('listar', help='listar os IDs e tipos dos blocos')
    sub.add_parser('estrutura', help='mostrar capítulos e seções em árvore')
    mostrar = sub.add_parser('mostrar', help='mostrar os blocos de um capítulo')
    mostrar.add_argument('--capitulo', type=int, required=True, metavar='N')
    for acao in ('buscar', 'substituir'):
        cmd = sub.add_parser(acao, help='pesquisar campos textuais' if acao == 'buscar' else
                             'pré-visualizar ou aplicar substituições; o texto novo é sempre literal')
        cmd.add_argument('termo', help='texto literal; use --regex para expressão regular')
        if acao == 'substituir':
            cmd.add_argument('novo', help='texto de substituição literal; barras invertidas não são grupos')
        cmd.add_argument('--capitulo', type=int, metavar='N')
        cmd.add_argument('--tipo', help='filtrar por tipo de bloco')
        cmd.add_argument('--campo', action='append', help='filtrar por caminho de campo em d., repetível')
        cmd.add_argument('--regex', action='store_true', help=(
            'interpretar o termo como expressão regular; na substituição, o texto novo continua literal'
            if acao == 'substituir' else 'interpretar o termo como expressão regular'))
        if acao == 'substituir':
            modo = cmd.add_mutually_exclusive_group()
            modo.add_argument('--aplicar', action='store_true', help='gravar após conferir a prévia; cria backup')
            modo.add_argument('--simular', action='store_true', help='validar e mostrar a prévia sem gravar')
            cmd.add_argument('--esperado', help='SHA-256 visto por conferir antes da alteração')
        opcao_limite(cmd)
    tipos = sub.add_parser('tipos', help='listar tipos disponíveis neste perfil')
    tipos.add_argument('--tipo', help='mostrar os campos e defaults de um tipo')
    plano = sub.add_parser('aplicar', help='validar e aplicar um plano JSON como operação única')
    plano.add_argument('--plano', type=Path, required=True)
    plano.add_argument('--esperado', help='SHA-256 visto por conferir antes de compor o plano')
    plano.add_argument('--simular', action='store_true', help='validar e mostrar resultado sem gravar')
    opcao_limite(plano)
    agrupar = sub.add_parser('agrupar', help='dar um nome a uma sequência de blocos (o grupo vira uma unidade)')
    agrupar.add_argument('--grupo', required=True, help='nome do grupo, ex.: exercicio-banquete')
    agrupar.add_argument('--id', action='append', metavar='ID', help='bloco do grupo, repetível')
    agrupar.add_argument('--de', metavar='ID', help='primeiro bloco do intervalo')
    agrupar.add_argument('--ate', metavar='ID', help='último bloco do intervalo')
    desagrupar = sub.add_parser('desagrupar', help='tirar o nome do grupo, sem excluir nenhum bloco')
    desagrupar.add_argument('--grupo', required=True)
    mover_grupo = sub.add_parser('mover-grupo', help='mover o grupo inteiro como uma unidade')
    mover_grupo.add_argument('--grupo', required=True)
    mover_grupo.add_argument('--depois', metavar='ID')
    mover_grupo.add_argument('--antes', metavar='ID')
    mover_grupo.add_argument('--fim', action='store_true')
    diagrama = sub.add_parser('diagrama',
                              help='gerar cronograma, passos ou composição JSON→TikZ/PNG local sem rede')
    diagrama.add_argument('--dados', type=Path, required=True,
                          help='JSON do diagrama; composição usa resources[{id,imagem}], instancias[{id,recurso,rotulo,estado,x?,y?}] e setas[{de,para,rotulo?,estilo?}]')
    diagrama.add_argument('--tipo', choices=list(TIPOS_DIAGRAMA),
                          help='sobrepõe o "tipo" do JSON; inclui composicao para cartões reutilizáveis com SVG/PNG local')
    diagrama.add_argument('--largura-mm', type=float, default=80.0, metavar='MM',
                          help='largura disponível na coluna, em milímetros (padrão: 80)')
    diagrama.add_argument('--saida', type=Path, help='gravar o .tikz para conferir antes de inserir (composição requer inserção para persistir recursos PNG)')
    diagrama.add_argument('--png', nargs='?', const=PNG_ANEXAR, metavar='ARQUIVO',
                          help=('exportar PNG local em ARQUIVO sem rede (TeX Live: xelatex, pdftoppm, standalone e TikZ); omita ARQUIVO ao inserir/atualizar '
                                'para anexar o PNG ao projeto. SVG em composição também requer ImageMagick com RSVG'))
    diagrama.add_argument('--dpi', type=int, default=300, metavar='DPI',
                          help='resolução do PNG local (72–1200; padrão: 300)')
    diagrama.add_argument('--inserir-depois', metavar='ID')
    diagrama.add_argument('--atualizar', metavar='ID', help='regenerar a figura existente, preservando o ID')
    diagrama.add_argument('--legenda')
    diagrama.add_argument('--credito', default='Autoria Própria')
    diagrama.add_argument('--etiqueta', default='')
    diagrama.add_argument('--ano-fonte', default='')
    diagrama.add_argument('--esperado', help='SHA-256 visto por conferir antes de editar')
    diagrama.add_argument('--simular', action='store_true', help='validar e mostrar o resultado sem gravar')
    opcao_limite(diagrama)
    exportar_texto = sub.add_parser('exportar-texto',
                                    help='exportar um capítulo, seção, grupo ou bloco para um arquivo de texto editável')
    exportar_texto.add_argument('--saida', type=Path, required=True, help='arquivo a escrever')
    exportar_texto.add_argument('--capitulo', type=int, metavar='N')
    exportar_texto.add_argument('--secao', metavar='ID')
    exportar_texto.add_argument('--grupo')
    exportar_texto.add_argument('--id', metavar='ID')
    importar_texto = sub.add_parser('importar-texto',
                                    help='importar o texto editado, preservando IDs, tipos e campos não editados')
    importar_texto.add_argument('--arquivo', type=Path, required=True)
    importar_texto.add_argument('--esperado', help='SHA-256 visto por conferir antes de importar')
    importar_texto.add_argument('--simular', action='store_true', help='validar e mostrar o resultado sem gravar')
    opcao_limite(importar_texto)
    modelo = sub.add_parser('modelo', help='salvar ou inserir grupos portáteis com imagens')
    sub_modelo = modelo.add_subparsers(dest='subacao', required=True)
    salvar_modelo = sub_modelo.add_parser('salvar', help='empacotar um grupo e suas imagens como modelo')
    salvar_modelo.add_argument('--grupo', required=True)
    salvar_modelo.add_argument('--nome', required=True)
    salvar_modelo.add_argument('--saida', type=Path, required=True, help='arquivo ZIP do modelo')
    salvar_modelo.add_argument('--substituir', action='store_true', help='substituir explicitamente um modelo existente')
    salvar_modelo.add_argument('--simular', action='store_true', help='validar e mostrar a prévia sem escrever o ZIP')
    salvar_modelo.add_argument('--esperado', help='SHA-256 visto antes de salvar o modelo')
    inserir_modelo = sub_modelo.add_parser('inserir', help='inserir uma cópia do modelo neste projeto')
    inserir_modelo.add_argument('--arquivo', type=Path, required=True, help='arquivo ZIP do modelo')
    inserir_modelo.add_argument('--grupo', help='nome do grupo no destino; por padrão usa o grupo de origem')
    destino_modelo = inserir_modelo.add_mutually_exclusive_group()
    destino_modelo.add_argument('--depois', metavar='ID')
    destino_modelo.add_argument('--antes', metavar='ID')
    destino_modelo.add_argument('--fim', action='store_true')
    inserir_modelo.add_argument('--simular', action='store_true', help='validar e mostrar a prévia sem gravar projeto nem imagens')
    inserir_modelo.add_argument('--esperado', help='SHA-256 visto antes de inserir o modelo')
    opcao_limite(inserir_modelo)
    dividir = sub.add_parser('dividir', help='dividir um parágrafo pelas linhas em branco')
    dividir.add_argument('--id', required=True, metavar='ID')
    juntar = sub.add_parser('juntar', help='juntar parágrafos consecutivos em um só')
    juntar.add_argument('--id', action='append', required=True, metavar='ID',
                        help='parágrafo a juntar, repetível (na ordem do documento)')
    converter = sub.add_parser('converter-lista', help='virar um parágrafo em lista: uma linha de texto por item')
    converter.add_argument('--id', required=True, metavar='ID')
    converter.add_argument('--marcada', choices=['sim', 'nao'], default='sim',
                           help='lista com marcadores (sim) ou numerada (nao)')
    vincular = sub.add_parser('vincular-nota', help='vincular uma nota lateral a um bloco do texto')
    vincular.add_argument('--nota', required=True, metavar='ID')
    vincular.add_argument('--bloco', required=True, metavar='ID')
    desvincular = sub.add_parser('desvincular-nota', help='voltar a nota lateral à posição automática')
    desvincular.add_argument('--nota', required=True, metavar='ID')
    for cmd in (dividir, juntar, converter, vincular, desvincular):
        cmd.add_argument('--esperado', help='SHA-256 visto por conferir antes de editar')
        cmd.add_argument('--simular', action='store_true', help='validar e mostrar resultado sem gravar')
        opcao_limite(cmd)
    mover_secao = sub.add_parser('mover-secao', help='mover a seção com todo o conteúdo até o próximo título de nível igual ou superior')
    mover_secao.add_argument('--id', required=True, metavar='ID')
    mover_capitulo = sub.add_parser('mover-capitulo', help='mover o capítulo inteiro, com o conteúdo dele')
    mover_capitulo.add_argument('--numero', required=True, type=int, metavar='N')
    for cmd in (mover_secao, mover_capitulo):
        cmd.add_argument('--depois', metavar='ID')
        cmd.add_argument('--antes', metavar='ID')
        cmd.add_argument('--fim', action='store_true')
        cmd.add_argument('--esperado', help='SHA-256 visto por conferir antes de editar')
        cmd.add_argument('--simular', action='store_true', help='validar e mostrar resultado sem gravar')
        opcao_limite(cmd)
    duplicar = sub.add_parser('duplicar', help='duplicar um bloco ou um grupo inteiro, com IDs e etiquetas novos')
    duplicar.add_argument('--id', metavar='ID')
    duplicar.add_argument('--grupo')
    for cmd in (agrupar, desagrupar, mover_grupo, duplicar):
        cmd.add_argument('--esperado', help='SHA-256 visto por conferir antes de editar')
        cmd.add_argument('--simular', action='store_true', help='validar e mostrar resultado sem gravar')
        opcao_limite(cmd)
    for acao in ('inserir', 'alterar', 'mover', 'remover'):
        cmd = sub.add_parser(acao, help={
            'inserir':'adicionar um bloco novo', 'alterar':'mudar dados sem trocar ID ou tipo',
            'mover':'mudar a posição preservando o bloco', 'remover':'apagar um bloco existente',
        }[acao])
        cmd.add_argument('--esperado', help='SHA-256 visto por conferir antes de editar')
        cmd.add_argument('--simular', action='store_true', help='validar e mostrar resultado sem gravar')
        opcao_limite(cmd)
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
                      'remover': {'op','id'},
                      'mover_grupo': {'op','grupo','depois','antes','fim'},
                      'mover_unidade': {'op','escopo','id','numero','depois','antes','fim'},
                      'dividir': {'op','id'},
                      'juntar': {'op','ids'},
                      'converter_lista': {'op','id','marcada'},
                      'vincular_nota': {'op','nota','bloco'},
                      'desvincular_nota': {'op','nota'},
                      'agrupar': {'op','grupo','ids'},
                      'desagrupar': {'op','grupo'},
                      'duplicar': {'op','id','grupo'}}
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
                validar_bloco_alterado(novo, variante, patch, f'bloco {alvo}')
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
        elif nome == 'dividir':
            alvo = id_real(op.get('id'), 'dividir.id')
            pos = posicao(alvo)
            bloco = objetos[pos]
            if bloco.get('T') != 'p':
                falhar('nao_e_paragrafo', f'{alvo}: só um parágrafo se divide pelas linhas em branco.')
            texto = str((bloco.get('d') or {}).get('texto') or '')
            partes = [parte.strip() for parte in re.split(r'\n\s*\n', texto) if parte.strip()]
            if len(partes) < 2:
                falhar('nada_a_dividir', f'{alvo}: o parágrafo não tem linha em branco separando trechos.',
                       id=alvo)
            usados = {b.get('i') for b in objetos[1:]}
            ids = [alvo]
            novos = []
            for parte in partes[1:]:
                novo_id = gerar_id(usados)
                usados.add(novo_id)
                dados = json.loads(json.dumps(bloco.get('d') or {}, ensure_ascii=False))
                dados['texto'] = parte
                novo = {'i': novo_id, 'T': bloco['T'], 'd': dados}
                if bloco.get('C'):
                    novo['C'] = bloco['C']
                novos.append(novo)
                ids.append(novo_id)
            primeiro = dict(bloco)
            primeiro_dados = dict(bloco.get('d') or {})
            primeiro_dados['texto'] = partes[0]
            primeiro['d'] = primeiro_dados
            objetos[pos] = primeiro
            linhas[pos] = json.dumps(primeiro, ensure_ascii=False, separators=(',', ':')) + '\n'
            linhas_novas = [json.dumps(novo, ensure_ascii=False, separators=(',', ':')) + '\n' for novo in novos]
            linhas[pos + 1:pos + 1] = linhas_novas
            objetos[pos + 1:pos + 1] = novos
            resultado.append({'op': nome, 'ids': ids, 'de': alvo,
                              'notasVinculadas': notas_vinculadas(objetos, ids)})
        elif nome == 'juntar':
            ids = [id_real(id_, 'juntar.ids') for id_ in (op.get('ids') or [])]
            if len(ids) < 2:
                falhar('nada_a_juntar', 'juntar precisa de pelo menos dois parágrafos.')
            posicoes = sorted(posicao(id_) for id_ in ids)
            if posicoes[-1] - posicoes[0] + 1 != len(posicoes):
                falhar('blocos_partidos', 'Os parágrafos a juntar precisam ser consecutivos.', ids=ids)
            blocos = [objetos[i] for i in posicoes]
            for bloco in blocos:
                if bloco.get('T') != 'p':
                    falhar('nao_e_paragrafo', f'{bloco["i"]}: só parágrafos se juntam.')
            mantido = blocos[0]
            textos = [str((b.get('d') or {}).get('texto') or '').strip() for b in blocos]
            juntado = dict(mantido)
            dados = dict(mantido.get('d') or {})
            dados['texto'] = '\n\n'.join(texto for texto in textos if texto)
            juntado['d'] = dados
            removidos = [b['i'] for b in blocos[1:]]
            marcadores = {(str((b.get('d') or {}).get('_papel') or ''), str((b.get('d') or {}).get('_grupo') or ''))
                          for b in blocos}
            # Notas laterais que apontavam para um parágrafo removido passam a
            # apontar para o que ficou: o vínculo é preservado, não perdido.
            remapeadas = []
            for bloco in objetos[1:]:
                if bloco.get('T') != 'n':
                    continue
                dados_nota = bloco.get('d') or {}
                if dados_nota.get('blocoLateral') in removidos:
                    dados_nota['blocoLateral'] = mantido['i']
                    bloco['d'] = dados_nota
                    remapeadas.append(bloco['i'])
            # Remove do FIM para o começo, para os índices não mudarem.
            for pos in reversed(posicoes[1:]):
                del linhas[pos]
                del objetos[pos]
            pos_mantido = posicoes[0]
            objetos[pos_mantido] = juntado
            linhas[pos_mantido] = json.dumps(juntado, ensure_ascii=False, separators=(',', ':')) + '\n'
            # As notas remapeadas precisam da LINHA reescrita: a gravação usa
            # linhas, e o vínculo novo ficaria só no objeto em memória.
            for id_nota in remapeadas:
                pos_nota = posicao(id_nota)
                linhas[pos_nota] = json.dumps(objetos[pos_nota], ensure_ascii=False, separators=(',', ':')) + '\n'
            resultado.append({'op': nome, 'id': mantido['i'], 'de': ids,
                              'notasRemapeadas': remapeadas,
                              'marcadoresDiferentes': len(marcadores) > 1})
        elif nome == 'converter_lista':
            alvo = id_real(op.get('id'), 'converter_lista.id')
            pos = posicao(alvo)
            bloco = objetos[pos]
            if bloco.get('T') != 'p':
                falhar('nao_e_paragrafo', f'{alvo}: só um parágrafo vira lista.')
            texto = str((bloco.get('d') or {}).get('texto') or '')
            itens = [linha.strip() for linha in texto.splitlines() if linha.strip()]
            if len(itens) < 2:
                falhar('lista_curta', f'{alvo}: a regra exige uma linha de texto por item (2 ou mais).',
                       id=alvo, itens=len(itens))
            variante = alternativa_tipo(schema, 'l')
            if variante is None:
                falhar('tipo_fora_do_schema', 'O schema deste projeto não declara Lista.')
            dados = {}
            for chave, spec in variante['properties']['d']['properties'].items():
                if 'default' in spec:
                    dados[chave] = json.loads(json.dumps(spec['default'], ensure_ascii=False))
            dados['itens'] = '\n'.join(itens)
            dados['marcada'] = 'nao' if op.get('marcada') in ('nao', False) else 'sim'
            for chave in ('_papel', '_grupo'):
                if chave in (bloco.get('d') or {}):
                    dados[chave] = bloco['d'][chave]
            novo = {'i': bloco['i'], 'T': 'l', 'd': dados}
            if bloco.get('C'):
                novo['C'] = bloco['C']
            try:
                validar_schema(novo, variante, f'bloco {bloco["i"]}')
            except ValueError as erro:
                falhar('bloco_invalido', str(erro), id=bloco['i'])
            objetos[pos] = novo
            linhas[pos] = json.dumps(novo, ensure_ascii=False, separators=(',', ':')) + '\n'
            resultado.append({'op': nome, 'id': bloco['i'], 'itens': len(itens)})
        elif nome in ('vincular_nota', 'desvincular_nota'):
            nota = id_real(op.get('nota'), f'{nome}.nota')
            pos = posicao(nota)
            bloco = objetos[pos]
            if bloco.get('T') != 'n':
                falhar('nao_e_nota', f'{nota}: o bloco não é uma nota lateral.')
            dados = dict(bloco.get('d') or {})
            if nome == 'vincular_nota':
                dados['blocoLateral'] = id_real(op.get('bloco'), 'vincular_nota.bloco')
            else:
                dados.pop('blocoLateral', None)
            novo = dict(bloco)
            novo['d'] = dados
            if nome == 'vincular_nota':
                validar_bloco_lateral(novo, objetos)
            objetos[pos] = novo
            linhas[pos] = json.dumps(novo, ensure_ascii=False, separators=(',', ':')) + '\n'
            resultado.append({'op': nome, 'id': nota, 'alvo': dados.get('blocoLateral')})
        elif nome == 'mover_unidade':
            escopo = op.get('escopo')
            if escopo == 'secao':
                inicio, fim = faixa_da_secao(objetos, op.get('id'))
            elif escopo == 'capitulo':
                inicio, fim = faixa_do_capitulo(objetos, op.get('numero'))
            else:
                falhar('escopo_invalido', 'mover_unidade aceita escopo secao ou capitulo.')
            ids = [objetos[i]['i'] for i in range(inicio, fim + 1)]
            after = resolver_ancora(op, 'depois', 'depois_ref', aliases)
            before = resolver_ancora(op, 'antes', 'antes_ref', aliases)
            validar_destino(after, before, op.get('fim'))
            if after in ids or before in ids:
                falhar('destino_invalido', 'A unidade não pode ser movida para dentro de si mesma.')
            linhas_mover = linhas[inicio:fim + 1]
            blocos_mover = objetos[inicio:fim + 1]
            del linhas[inicio:fim + 1]
            del objetos[inicio:fim + 1]
            if after:
                destino = posicao(after) + 1
            elif before:
                destino = posicao(before)
            else:
                destino = len(objetos)
            if destino > 0 and not linhas[destino - 1].endswith(('\n', '\r')):
                linhas[destino - 1] += '\n'
            linhas[destino:destino] = linhas_mover
            objetos[destino:destino] = blocos_mover
            resultado.append({'op': nome, 'escopo': escopo, 'blocos': ids,
                              'notasVinculadas': notas_vinculadas(objetos, ids),
                              'depois': after, 'antes': before})
        elif nome == 'agrupar':
            grupo = str(op.get('grupo') or '').strip()
            if not grupo:
                falhar('grupo_invalido', 'agrupar precisa de um nome de grupo.')
            ids = [id_real(id_, 'agrupar.ids') for id_ in (op.get('ids') or [])]
            if not ids:
                falhar('grupo_vazio', 'agrupar precisa de pelo menos um bloco.')
            existentes = grupos_do_documento(objetos).get(grupo, [])
            fora = [id_ for id_ in existentes if id_ not in ids]
            if fora:
                falhar('grupo_existente',
                       f'O grupo {grupo!r} já existe com outros blocos; juntar os dois pediria uma decisão sua.',
                       grupo=grupo, outros=fora)
            posicoes = sorted(posicao(id_) for id_ in ids)
            if posicoes[-1] - posicoes[0] + 1 != len(posicoes):
                falhar('grupo_partido', 'Os blocos de um grupo precisam ser consecutivos no documento.', ids=ids)
            for id_ in ids:
                pos = posicao(id_)
                bloco = dict(objetos[pos])
                dados = dict(bloco.get('d') or {})
                dados['_grupo'] = grupo
                bloco['d'] = dados
                objetos[pos] = bloco
                linhas[pos] = json.dumps(bloco, ensure_ascii=False, separators=(',', ':')) + '\n'
            resultado.append({'op': nome, 'grupo': grupo, 'blocos': ids,
                              'notasVinculadas': notas_vinculadas(objetos, ids)})
        elif nome == 'desagrupar':
            grupo = str(op.get('grupo') or '').strip()
            if not grupo:
                falhar('grupo_invalido', 'desagrupar precisa de um nome de grupo.')
            ids = grupos_do_documento(objetos).get(grupo)
            if not ids:
                falhar('grupo_ausente', f'O grupo {grupo!r} não existe.', grupos=sorted(grupos_do_documento(objetos)))
            for id_ in ids:
                pos = posicao(id_)
                bloco = dict(objetos[pos])
                dados = dict(bloco.get('d') or {})
                dados.pop('_grupo', None)
                bloco['d'] = dados
                objetos[pos] = bloco
                linhas[pos] = json.dumps(bloco, ensure_ascii=False, separators=(',', ':')) + '\n'
            resultado.append({'op': nome, 'grupo': grupo, 'blocos': ids})
        elif nome == 'mover_grupo':
            grupo = str(op.get('grupo') or '').strip()
            if not grupo:
                falhar('grupo_invalido', 'mover_grupo precisa de um nome de grupo.')
            inicio, fim = faixa_do_grupo(objetos, grupo)
            ids = [objetos[i]['i'] for i in range(inicio, fim + 1)]
            after = resolver_ancora(op, 'depois', 'depois_ref', aliases)
            before = resolver_ancora(op, 'antes', 'antes_ref', aliases)
            validar_destino(after, before, op.get('fim'))
            if after in ids or before in ids:
                falhar('destino_invalido', 'O grupo não pode ser movido para antes/depois de si mesmo.')
            linhas_mover = linhas[inicio:fim + 1]
            blocos_mover = objetos[inicio:fim + 1]
            del linhas[inicio:fim + 1]
            del objetos[inicio:fim + 1]
            if after:
                destino = posicao(after) + 1
            elif before:
                destino = posicao(before)
            else:
                destino = len(objetos)
            if destino > 0 and not linhas[destino - 1].endswith(('\n', '\r')):
                linhas[destino - 1] += '\n'
            linhas[destino:destino] = linhas_mover
            objetos[destino:destino] = blocos_mover
            resultado.append({'op': nome, 'grupo': grupo, 'blocos': ids,
                              'notasVinculadas': notas_vinculadas(objetos, ids),
                              'depois': after, 'antes': before})
        elif nome == 'duplicar':
            alvo_id = op.get('id')
            grupo = str(op.get('grupo') or '').strip()
            if bool(alvo_id) == bool(grupo):
                falhar('destino_ambiguo', 'duplicar aceita --id OU --grupo, não os dois.')
            if grupo:
                inicio, fim = faixa_do_grupo(objetos, grupo)
                usados_grupo = set(grupos_do_documento(objetos))
                novo_grupo = f'{grupo}-copia'
                contador = 2
                while novo_grupo in usados_grupo:
                    novo_grupo = f'{grupo}-copia-{contador}'
                    contador += 1
            else:
                inicio = fim = posicao(id_real(alvo_id, 'duplicar.id'))
                novo_grupo = ''
            originais = objetos[inicio:fim + 1]
            usados = {b.get('i') for b in objetos[1:]}
            novos_ids = []
            mapa = {}
            for bloco in originais:
                novo_id = gerar_id(usados)
                usados.add(novo_id)
                mapa[bloco['i']] = novo_id
                novos_ids.append(novo_id)
            # Etiquetas: a cópia não pode repetir a chave do original, e as
            # referências DENTRO da cópia passam a apontar para ela.
            etiquetas_usadas = {str((b.get('d') or {}).get('etiqueta') or '').strip() for b in objetos[1:]}
            renomeadas = {}
            for bloco in originais:
                etiqueta = str((bloco.get('d') or {}).get('etiqueta') or '').strip()
                if not etiqueta:
                    continue
                nova = f'{etiqueta}-copia'
                contador = 2
                while nova in etiquetas_usadas:
                    nova = f'{etiqueta}-copia-{contador}'
                    contador += 1
                etiquetas_usadas.add(nova)
                renomeadas[etiqueta] = nova
            copias = []
            for bloco in originais:
                dados = json.loads(json.dumps(bloco.get('d') or {}, ensure_ascii=False))
                if novo_grupo and isinstance(dados.get('_grupo'), str):
                    dados['_grupo'] = novo_grupo
                lateral = dados.get('blocoLateral')
                if isinstance(lateral, str) and lateral in mapa:
                    dados['blocoLateral'] = mapa[lateral]
                etiqueta = str(dados.get('etiqueta') or '').strip()
                if etiqueta in renomeadas:
                    dados['etiqueta'] = renomeadas[etiqueta]
                for campo in ('texto', 'corpo', 'legenda', 'titulo', 'itens', 'latex'):
                    valor = dados.get(campo)
                    if not isinstance(valor, str):
                        continue
                    for antiga, nova in renomeadas.items():
                        valor = valor.replace('\\ref{' + antiga + '}', '\\ref{' + nova + '}')
                        valor = valor.replace('\\eqref{' + antiga + '}', '\\eqref{' + nova + '}')
                    dados[campo] = valor
                copias.append({'i': mapa[bloco['i']], 'T': bloco['T'], 'd': dados})
            novas_linhas = [json.dumps(copia, ensure_ascii=False, separators=(',', ':')) + '\n' for copia in copias]
            if fim + 1 < len(linhas) and not linhas[fim].endswith(('\n', '\r')):
                linhas[fim] += '\n'
            linhas[fim + 1:fim + 1] = novas_linhas
            objetos[fim + 1:fim + 1] = copias
            resultado.append({'op': nome, 'grupo': novo_grupo or None,
                              'ids': novos_ids, 'de': [b['i'] for b in originais],
                              'notasVinculadas': notas_vinculadas(objetos, [b['i'] for b in originais]),
                              'vinculosExternos': referencias_externas(objetos, set(novos_ids), renomeadas)})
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


def validar_plano(operacoes, doc, schema, project_dir, limite=LIMITE_CODIGO):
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
            validar_bloco_existente(bloco, variante, f'bloco {id_bloco}')
        except ValueError as erro:
            falhar('bloco_invalido', str(erro), id=id_bloco)
    ids = [b['i'] for b in saida['objetos'][1:]]
    repetidos = sorted({id_ for id_ in ids if ids.count(id_) > 1})
    if repetidos:
        falhar('id_duplicado', 'O plano criaria IDs repetidos.', ids=repetidos)
    # Só o que ESTE plano grava passa pelo limite: um projeto antigo com linha
    # longa continua editável, e a recusa diz onde está o problema.
    tocados = set()
    for r in saida['resultado']:
        if r['op'] in ('inserir', 'alterar'):
            tocados.add(r.get('id'))
        tocados.update(r.get('ids') or [])
        tocados.update(r.get('blocos') or [])
    tocados.discard(None)
    for bloco in saida['objetos'][1:]:
        if bloco.get('i') in tocados:
            conferir_codigo(bloco, limite)
    avisos = conferir_documento(temporario, schema, limite)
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
        falhar('backup_falhou',
               f'Não consegui atualizar o backup {backup}; o projeto não foi alterado: {erro}. '
               'Um backup anterior, se existir, pode pertencer a outra gravação e não deve ser usado como recuperação desta tentativa.',
               backupAtualizado=False, backupTentado=str(backup))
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
        falhar('gravacao_falhou',
               f'Não consegui gravar atomicamente {path}: {erro}. O arquivo atual foi preservado; '
               f'o backup desta operação está em {backup}.',
               **dados_recuperacao(path, backup))
    finally:
        if os.path.exists(temporario):
            os.unlink(temporario)

    return backup


def dados_recuperacao(path, backup=None):
    """Copia o backup para um arquivo novo e valida a cópia, sem sobrescrever o projeto."""
    backup = backup or path.with_name(path.name + '.backup')
    recuperado = path.with_name(path.name + '.recuperado-' + secrets.token_hex(4))
    codigo_copia = f'import shutil; shutil.copy2({str(backup)!r}, {str(recuperado)!r})'
    comando = (f'python3 -c {shlex.quote(codigo_copia)} && python3 '
               f'{shlex.quote(str(Path(__file__).resolve()))} --projeto '
               f'{shlex.quote(str(recuperado))} conferir')
    return {
        'backup': str(backup),
        'recuperacao': {
            'arquivo': str(recuperado),
            'instrucao': 'O comando copia para um arquivo novo e confere essa cópia; o projeto atual não é sobrescrito.',
            'comando': comando,
        },
    }


def processar_modelo(args, doc, schema, projeto, schema_path):
    if args.subacao == 'salvar':
        try:
            inicio, fim = faixa_do_grupo(doc['objetos'], args.grupo)
            blocos = doc['objetos'][inicio:fim + 1]
            configuracao = config_do_grupo_no_cabecalho(doc['objetos'][0], args.grupo)
            dados, previa = preparar_pacote_modelo(
                args.nome, args.grupo, doc['perfil'], configuracao, blocos, PROJECT_DIR)
        except ValueError as erro:
            falhar_erro_modelo(erro)
        destino = args.saida.resolve()
        protegidos = {projeto, schema_path.resolve(), Path(__file__).resolve()}
        if destino in protegidos:
            falhar('destino_protegido', f'Não posso salvar o modelo por cima de um arquivo de origem: {destino}.')
        saida = {'ok': True, 'simulado': args.simular, 'arquivo': str(destino), **previa}
        if args.simular:
            responder(saida)
        try:
            salvar_pacote_modelo(destino, dados, substituir=args.substituir)
        except ValueError as erro:
            falhar_erro_modelo(erro)
        saida.update({'simulado': False, 'gravado': True})
        responder(saida)

    if args.subacao == 'inserir':
        try:
            pacote = args.arquivo.read_bytes()
        except OSError as erro:
            falhar('modelo_ausente', f'Não consegui ler o modelo {args.arquivo}: {erro}')
        ids_existentes = {bloco['i'] for bloco in doc['objetos'][1:]}
        etiquetas_existentes = {etiqueta for bloco in doc['objetos'][1:]
                                for etiqueta in _etiquetas(bloco.get('d') or {})}
        tipos_destino = {item['chave']: item['perfis'] for item in TIPOS}
        grupos_existentes = set(grupos_do_documento(doc['objetos']))
        metadados_destino = doc['objetos'][0].get('m') or {}
        material_destino = metadados_destino.get('material') or {} if isinstance(metadados_destino, dict) else {}
        grupos_configurados = material_destino.get('grupos') or {} if isinstance(material_destino, dict) else {}
        if not isinstance(grupos_configurados, dict):
            falhar('metadados_material_invalidos', 'm.material.grupos precisa ser objeto para inserir o modelo.')
        grupos_existentes.update(grupos_configurados)
        def validar_tipo_do_modelo(bloco, tipo):
            validar_bloco_de_modelo(bloco, tipo, schema)
        try:
            plano = planejar_importacao_modelo(
                pacote, PROJECT_DIR, doc['perfil'], tipos_destino,
                ids_existentes=ids_existentes, etiquetas_existentes=etiquetas_existentes,
                grupos_existentes=grupos_existentes,
                validar_bloco=validar_tipo_do_modelo, nome_grupo=args.grupo,
                gerar_id=lambda: gerar_id(ids_existentes))
        except ValueError as erro:
            falhar_erro_modelo(erro)

        novos = plano['blocos']
        if len(doc['objetos']) - 1 + len(novos) > MAX_BLOCOS:
            falhar('blocos_demais', f'O modelo faria o projeto passar do limite de {MAX_BLOCOS} blocos.')
        for bloco in novos:
            validar_bloco_de_modelo(bloco, bloco['T'], schema)
            item = next((tipo for tipo in TIPOS if tipo['chave'] == bloco['T']), None)
            if item:
                conferir_codigo(bloco, args.limite_codigo)
                conferir_campos_inline(item['tipo'], bloco.get('d') or {})
            if bloco['T'] == 'n':
                validar_bloco_lateral(bloco, [doc['objetos'][0]] + novos)

        indice = len(doc['objetos'])
        if args.depois:
            pos = next((i for i, bloco in enumerate(doc['objetos']) if bloco.get('i') == args.depois), None)
            if pos is None or pos == 0:
                falhar('id_ausente', f'O destino {args.depois!r} não existe no projeto.')
            indice = pos + 1
        elif args.antes:
            pos = next((i for i, bloco in enumerate(doc['objetos']) if bloco.get('i') == args.antes), None)
            if pos is None or pos == 0:
                falhar('id_ausente', f'O destino {args.antes!r} não existe no projeto.')
            indice = pos

        cabecalho = copy.deepcopy(doc['objetos'][0])
        metadados = cabecalho.get('m') or {}
        if not isinstance(metadados, dict):
            falhar('metadados_material_invalidos', 'm precisa ser objeto para inserir o modelo.')
        material = copy.deepcopy(metadados.get('material') or {})
        if not isinstance(material, dict):
            falhar('metadados_material_invalidos', 'm.material precisa ser objeto para inserir o modelo.')
        grupos = copy.deepcopy(material.get('grupos') or {})
        if not isinstance(grupos, dict):
            falhar('metadados_material_invalidos', 'm.material.grupos precisa ser objeto para inserir o modelo.')
        grupos[plano['grupo']] = plano['configGrupo']
        material['grupos'] = grupos
        metadados['material'] = material
        cabecalho['m'] = metadados
        try:
            validar_schema(cabecalho, schema['oneOf'][0], '$.cabecalho')
        except ValueError as erro:
            falhar('cabecalho_invalido', str(erro))

        objetos = doc['objetos'][:]
        linhas = doc['linhas'][:]
        objetos[0] = cabecalho
        linhas[0] = json.dumps(cabecalho, ensure_ascii=False, separators=(',', ':')) + '\n'
        if indice > 0 and not linhas[indice - 1].endswith(('\n', '\r')):
            linhas[indice - 1] += '\n'
        linhas[indice:indice] = [json.dumps(bloco, ensure_ascii=False, separators=(',', ':')) + '\n' for bloco in novos]
        objetos[indice:indice] = novos
        if not doc['tem_fim_de_linha'] and linhas:
            linhas[-1] = linhas[-1].rstrip('\r\n')
        saida = {
            'ok': True, 'simulado': args.simular, 'projeto': str(projeto),
            'modelo': str(args.arquivo.resolve()), 'grupo': plano['grupo'],
            'ids': plano['ids'], 'etiquetas': plano['etiquetas'],
            'imagensNovas': sorted(plano['imagens']), 'imagensReutilizadas': plano['reutilizadas'],
            'configGrupo': plano['configGrupo'], 'blocos': len(objetos) - 1,
        }
        if args.simular:
            responder(saida)
        try:
            arquivos_criados = gravar_imagens_do_plano(plano, PROJECT_DIR)
        except ValueError as erro:
            falhar_erro_modelo(erro)
        pares_criados = []
        for arquivo in arquivos_criados:
            caminho = Path(arquivo).resolve()
            relativo = caminho.relative_to(PROJECT_DIR).as_posix()
            pares_criados.append((caminho, plano['imagens'][relativo]))
        try:
            backup = commit_atomico(projeto, linhas, doc['bruto'])
        except Exception:
            reverter_imagens_modelo({'criados': pares_criados}, PROJECT_DIR)
            raise
        saida.update({'simulado': False, 'gravado': True,
                      'sha256': hashlib.sha256(projeto.read_bytes()).hexdigest()})
        saida.update(dados_recuperacao(projeto, backup))
        responder(saida)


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
    if args.acao == 'modelo':
        processar_modelo(args, doc, schema, projeto, schema_path)
    if args.acao == 'conferir':
        alertas = []
        if getattr(args, 'alerta_titulos_vazios', False):
            alertas.append('titulo_vazio')
        if getattr(args, 'alerta_paragrafos_repetidos', False):
            alertas.append('paragrafo_repetido')
        if getattr(args, 'alerta_exercicio_sem_resolucao', False):
            alertas.append('exercicio_sem_resolucao')
        responder(comando_conferir(doc, schema, projeto, args.limite_codigo, alertas))
    if args.acao == 'listar':
        responder({'projeto': str(projeto), 'blocos': [{'i': b['i'], 'T': b['T']} for b in doc['objetos'][1:]]})
    if args.acao == 'estrutura':
        responder(comando_estrutura(doc))
    if args.acao == 'mostrar':
        responder(comando_mostrar(doc, args.capitulo, schema))
    if args.acao == 'buscar':
        _, ocorrencias = encontrar_ocorrencias(doc, schema, args.termo, args.capitulo, args.tipo, args.campo, args.regex)
        responder({'projeto': str(projeto), 'termo': args.termo, 'regex': args.regex,
                   'ocorrencias': ocorrencias, 'total': len(ocorrencias)})
    if args.acao == 'substituir':
        padrao, ocorrencias = encontrar_ocorrencias(doc, schema, args.termo, args.capitulo, args.tipo, args.campo, args.regex)
        objetos, alteracoes = substituir_texto(doc, schema, padrao, args.novo, args.capitulo, args.tipo, args.campo,
                                               args.limite_codigo)
        for bloco in objetos[1:]:
            variante = alternativa_tipo(schema, bloco.get('T'))
            try:
                validar_bloco_existente(bloco, variante, f'bloco {bloco.get("i")}')
            except (ValueError, TypeError) as erro:
                falhar('substituicao_invalida', f'A substituição deixaria o bloco inválido: {erro}. Nada foi gravado.')
        temporario = {'objetos': objetos, 'perfil': doc['perfil']}
        avisos = conferir_documento(temporario, schema, args.limite_codigo)
        criticos = [a for a in avisos if a['codigo'] in ('imagem_ausente', 'caractere_controle_em_texto')]
        if criticos:
            falhar('substituicao_invalida', 'A substituição deixaria conteúdo inválido; nada foi gravado.', avisos=criticos)
        saida = {'ok': True, 'simulado': not args.aplicar, 'projeto': str(projeto),
                 'termo': args.termo, 'regex': args.regex, 'ocorrencias': len(ocorrencias),
                 'blocos': len(alteracoes), 'alteracoes': alteracoes}
        if not args.aplicar:
            responder(saida)
        novas_linhas = doc['linhas'][:]
        for indice, bloco in enumerate(objetos[1:], 1):
            if bloco != doc['objetos'][indice]:
                novas_linhas[indice] = json.dumps(bloco, ensure_ascii=False, separators=(',', ':')) + '\n'
        resultado = {'linhas': novas_linhas, 'objetos': objetos}
        backup = commit_atomico(projeto, resultado['linhas'], doc['bruto'])
        saida['simulado'] = False
        saida['gravado'] = True
        saida['sha256'] = hashlib.sha256(projeto.read_bytes()).hexdigest()
        saida.update(dados_recuperacao(projeto, backup))
        responder(saida)
    if args.acao == 'tipos':
        disponiveis = [t for t in TIPOS if not t['perfis'] or doc['perfil'] in t['perfis']]
        if args.tipo:
            tipo, variante = resolver_tipo(args.tipo, schema, doc['perfil'])
            responder({'tipo': tipo['tipo'], 'T': tipo['chave'], 'campos': variante['properties']['d']['properties']})
        responder({'perfil': doc['perfil'], 'tipos': [{'tipo': t['tipo'], 'T': t['chave'], 'nome': t['nome']} for t in disponiveis if alternativa_tipo(schema, t['chave'])]})
    extras = {}
    if args.acao == 'diagrama' and not (args.inserir_depois or args.atualizar):
        dados = ler_dados_do_diagrama(args.dados)
        if args.tipo:
            dados['tipo'] = args.tipo
        if dados.get('tipo') == 'composicao':
            if args.png is None or args.png == PNG_ANEXAR:
                falhar('png_composicao_obrigatorio',
                       'Para exportar composição, use --png ARQUIVO; para gravar uma Figura, use --inserir-depois ou --atualizar com --png sem valor.')
            if args.saida:
                falhar('tikz_composicao_sem_assets',
                       'O TikZ da composição usa PNGs persistentes do projeto. Insira/atualize com --png para salvar esses recursos; exportação avulsa gera o PNG.')
            tikz, png_bytes, avisos, _, _ = rasterizar_composicao_com_assets_local(
                dados, args.largura_mm, PROJECT_DIR, args.dpi)
        else:
            tikz, avisos = tikz_do_diagrama(dados, args.largura_mm)
        png_info = None
        if dados.get('tipo') == 'composicao':
            destino_png = Path(args.png).resolve()
            protegidos = {projeto, schema_path.resolve(), Path(__file__).resolve(), args.dados.resolve()}
            if destino_png in protegidos:
                falhar('destino_protegido', f'Não posso gravar PNG por cima de um arquivo de origem: {destino_png}.')
            png_info = {'arquivo': str(destino_png), 'dpi': args.dpi, 'bytes': len(png_bytes)}
            if not args.simular:
                png_info = gravar_png_local_atomico(png_bytes, destino_png)
        if args.png is not None and dados.get('tipo') != 'composicao':
            if args.png == PNG_ANEXAR:
                falhar('png_destino_ausente', 'Use --png ARQUIVO para exportar PNG; para inserir/atualizar, --png sem valor anexa ao projeto.')
            destino_png = Path(args.png).resolve()
            protegidos = {projeto, schema_path.resolve(), Path(__file__).resolve(), args.dados.resolve()}
            if destino_png in protegidos:
                falhar('destino_protegido', f'Não posso gravar PNG por cima de um arquivo de origem: {destino_png}.')
            png_bytes = rasterizar_png_diagrama_local(tikz, dados, args.largura_mm, PROJECT_DIR, args.dpi)
            png_info = {'arquivo': str(destino_png), 'dpi': args.dpi, 'bytes': len(png_bytes)}
            if not args.simular:
                png_info = gravar_png_local_atomico(png_bytes, destino_png)
        if args.saida and not args.simular:
            try:
                args.saida.write_text(tikz + '\n', encoding='utf-8')
            except OSError as erro:
                falhar('gravacao_falhou', f'Não consegui gravar {args.saida}: {erro}')
        responder({'ok': True, 'projeto': str(projeto), 'tipo': dados.get('tipo'),
                   'larguraMm': args.largura_mm, 'arquivo': str(args.saida) if args.saida else None,
                   'png': png_info, 'simulado': args.simular,
                   'avisos': avisos, 'tikz': tikz if not args.saida else None})
    if args.acao == 'exportar-texto':
        blocos = blocos_da_selecao(doc, args.capitulo, args.secao, args.grupo, args.id)
        destino = args.saida.resolve()
        protegidos = {projeto, schema_path.resolve(), Path(__file__).resolve()}
        if destino in protegidos:
            falhar('destino_protegido', f'Não posso exportar por cima de um arquivo de origem: {destino}.')
        responder(exportar_texto(doc, schema, blocos, destino))
    if args.acao == 'aplicar':
        try:
            plano = decodificar_json(args.plano.read_text(encoding='utf-8'), str(args.plano))
        except OSError as erro:
            falhar('plano_ausente', f'Não consegui ler {args.plano}: {erro}')
        if isinstance(plano, dict):
            if set(plano) - {'operacoes'}:
                falhar('plano_invalido', 'O plano aceita somente a propriedade operacoes.')
            plano = plano.get('operacoes')
        resultado, avisos = validar_plano(plano, doc, schema, PROJECT_DIR, args.limite_codigo)
    elif args.acao in ('inserir', 'alterar', 'mover', 'remover',
                       'agrupar', 'desagrupar', 'mover-grupo', 'duplicar',
                       'mover-secao', 'mover-capitulo',
                       'dividir', 'juntar', 'converter-lista', 'vincular-nota', 'desvincular-nota'):
        acao_do_plano = {'mover-grupo': 'mover_grupo', 'mover-secao': 'mover_unidade',
                         'mover-capitulo': 'mover_unidade', 'converter-lista': 'converter_lista',
                         'vincular-nota': 'vincular_nota',
                         'desvincular-nota': 'desvincular_nota'}.get(args.acao, args.acao)
        operacao = {'op': acao_do_plano}
        if args.acao == 'agrupar':
            ids = list(args.id or [])
            if args.de or args.ate:
                if not (args.de and args.ate):
                    falhar('intervalo_incompleto', 'Use --de e --ate juntos.')
                todos = [b['i'] for b in doc['objetos'][1:]]
                if args.de not in todos or args.ate not in todos:
                    falhar('id_ausente', '--de e --ate precisam apontar para blocos existentes.')
                ini, fim = todos.index(args.de), todos.index(args.ate)
                if fim < ini:
                    falhar('intervalo_invertido', '--de precisa vir antes de --ate no documento.')
                ids += todos[ini:fim + 1]
            ids = list(dict.fromkeys(ids))
            if not ids:
                falhar('grupo_vazio', 'Informe --id (repetível) ou --de/--ate.')
            operacao.update({'grupo': args.grupo, 'ids': ids})
        elif args.acao == 'desagrupar':
            operacao['grupo'] = args.grupo
        elif args.acao == 'mover-grupo':
            operacao['grupo'] = args.grupo
            for chave in ('depois', 'antes'):
                if getattr(args, chave):
                    operacao[chave] = getattr(args, chave)
            if args.fim:
                operacao['fim'] = True
        elif args.acao == 'duplicar':
            if args.id:
                operacao['id'] = args.id
            if args.grupo:
                operacao['grupo'] = args.grupo
        elif args.acao == 'dividir':
            operacao['id'] = args.id
        elif args.acao == 'juntar':
            operacao['ids'] = list(args.id or [])
        elif args.acao == 'converter-lista':
            operacao.update({'id': args.id, 'marcada': args.marcada})
        elif args.acao == 'vincular-nota':
            operacao.update({'nota': args.nota, 'bloco': args.bloco})
        elif args.acao == 'desvincular-nota':
            operacao['nota'] = args.nota
        elif args.acao in ('mover-secao', 'mover-capitulo'):
            operacao['escopo'] = 'secao' if args.acao == 'mover-secao' else 'capitulo'
            if args.acao == 'mover-secao':
                operacao['id'] = args.id
            else:
                operacao['numero'] = args.numero
            for chave in ('depois', 'antes'):
                if getattr(args, chave):
                    operacao[chave] = getattr(args, chave)
            if args.fim:
                operacao['fim'] = True
        if args.acao in ('inserir', 'alterar', 'mover', 'remover'):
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
        resultado, avisos = validar_plano([operacao], doc, schema, PROJECT_DIR, args.limite_codigo)
    elif args.acao == 'diagrama':
        if args.png is not None and args.png != PNG_ANEXAR:
            falhar('png_incompativel', 'Ao inserir ou atualizar, use --png sem valor para anexar o PNG em imagens/.')
        dados = ler_dados_do_diagrama(args.dados)
        if args.tipo:
            dados['tipo'] = args.tipo
        tikz, avisos_diagrama = tikz_do_diagrama(dados, args.largura_mm)
        if dados.get('tipo') == 'composicao' and args.png != PNG_ANEXAR:
            falhar('png_composicao_obrigatorio',
                   'Composições precisam de PNG local para exibir a figura. Use --png sem valor ao inserir/atualizar; '
                   'em --simular a imagem é gerada temporariamente, sem gravar.')
        novos_dados = dados_da_figura_do_diagrama(tikz, args, dados)
        png_bytes = None
        assets_render = {}
        imagem_relativa = None
        if args.png == PNG_ANEXAR:
            if dados.get('tipo') == 'composicao':
                tikz, png_bytes, avisos_diagrama, assets_render, caminhos_render = rasterizar_composicao_com_assets_local(
                    dados, args.largura_mm, PROJECT_DIR, args.dpi)
                for recurso in dados['resources']:
                    if Path(recurso['imagem']).suffix.lower() == '.svg':
                        recurso['caminho'] = caminhos_render[recurso['id']]
                novos_dados = dados_da_figura_do_diagrama(tikz, args, dados)
            else:
                png_bytes = rasterizar_png_diagrama_local(tikz, dados, args.largura_mm, PROJECT_DIR, args.dpi)
            hash_png = hashlib.sha256(png_bytes).hexdigest()
            imagem_relativa = f'imagens/{hash_png[:24]}.png'
            imagem_destino = (PROJECT_DIR / imagem_relativa).resolve()
            if not imagem_destino.is_relative_to(PROJECT_DIR.resolve()):
                falhar('caminho_destino_invalido', 'O caminho calculado para o PNG saiu da pasta do projeto.')
            if imagem_destino.exists() and imagem_destino.read_bytes() != png_bytes:
                imagem_relativa = f'imagens/{hash_png}.png'
                imagem_destino = (PROJECT_DIR / imagem_relativa).resolve()
                if imagem_destino.exists() and imagem_destino.read_bytes() != png_bytes:
                    falhar('colisao_imagem', f'Já existe um PNG diferente em {imagem_relativa!r}; nada foi gravado.')
            novos_dados['imagem'] = imagem_relativa
        if args.atualizar:
            alvo = next((b for b in doc['objetos'][1:] if b['i'] == args.atualizar), None)
            if alvo is None:
                falhar('id_ausente', f'O bloco {args.atualizar!r} não existe.')
            if alvo.get('T') != 'f':
                falhar('tipo_invalido', 'atualizar espera o ID de uma Figura (T "f").')
            operacao = {'op': 'alterar', 'id': args.atualizar, 'dados': novos_dados}
        else:
            operacao = {'op': 'inserir', 'tipo': 'figura', 'dados': novos_dados}
            if args.inserir_depois:
                operacao['depois'] = args.inserir_depois
            else:
                operacao['fim'] = True
        # Valida integralmente o plano antes de instalar o asset. A primeira
        # passagem valida a Figura sem apontar para um arquivo ainda temporário.
        dados_com_imagem = operacao['dados']
        operacao['dados'] = {**dados_com_imagem, 'imagem': ''}
        resultado, avisos = validar_plano([operacao], doc, schema, PROJECT_DIR, args.limite_codigo)
        operacao['dados'] = dados_com_imagem
        ativos_diagrama_criados = []
        if png_bytes is not None:
            extras['png'] = {'arquivo': imagem_relativa, 'dpi': args.dpi, 'bytes': len(png_bytes)}
        if not args.simular and png_bytes is not None:
            imagens_plano = dict(assets_render)
            if imagem_relativa in imagens_plano and imagens_plano[imagem_relativa] != png_bytes:
                falhar('colisao_imagem', f'O PNG final colide com um recurso em {imagem_relativa!r}; nada foi gravado.')
            imagens_plano[imagem_relativa] = png_bytes
            plano_imagens = {'imagens': imagens_plano}
            try:
                caminhos_criados = gravar_imagens_do_plano(plano_imagens, PROJECT_DIR)
            except ValueError as erro:
                falhar_erro_modelo(erro)
            for caminho_criado in caminhos_criados:
                caminho = Path(caminho_criado).resolve()
                relativo = caminho.relative_to(PROJECT_DIR.resolve()).as_posix()
                ativos_diagrama_criados.append((caminho, plano_imagens['imagens'][relativo]))
            try:
                resultado, avisos = validar_plano([operacao], doc, schema, PROJECT_DIR, args.limite_codigo)
            except Exception:
                reverter_imagens_modelo({'criados': ativos_diagrama_criados}, PROJECT_DIR)
                raise
        avisos = avisos_diagrama + list(avisos)
    elif args.acao == 'importar-texto':
        sha_exportado, tipos_exportados, campos = ler_arquivo_texto(args.arquivo)
        atual = hashlib.sha256(doc['bruto']).hexdigest()
        if not secrets.compare_digest(sha_exportado, atual):
            falhar('projeto_alterado',
                   'O projeto mudou desde a exportação deste arquivo; nada foi gravado. '
                   'Exporte de novo e reaplique as suas edições de texto.',
                   exportado=sha_exportado, atual=atual)
        operacoes = []
        sem_alteracao = []
        for id_bloco, por_campo in campos.items():
            bloco = next((b for b in doc['objetos'][1:] if b['i'] == id_bloco), None)
            if bloco is None:
                falhar('id_ausente',
                       f'O bloco {id_bloco!r} do arquivo não existe mais no projeto; nada foi gravado.')
            if tipos_exportados.get(id_bloco) != bloco.get('T'):
                falhar('tipo_divergente',
                       f'O bloco {id_bloco!r} mudou de tipo desde a exportação; nada foi gravado.',
                       esperado=tipos_exportados.get(id_bloco), atual=bloco.get('T'))
            editaveis = campos_de_texto(bloco, schema)
            dados = {}
            for chave, texto in por_campo.items():
                if chave not in editaveis:
                    falhar('campo_nao_editavel',
                           f'{id_bloco}.{chave}: este campo não é editável pelo arquivo de texto '
                           '(identificadores, caminhos e metadados ficam de fora).',
                           id=id_bloco, campo=chave)
                if texto != str((bloco.get('d') or {}).get(chave, '')):
                    dados[chave] = texto
            if dados:
                operacoes.append({'op': 'alterar', 'id': id_bloco, 'dados': dados})
            else:
                sem_alteracao.append(id_bloco)
        extras = {'arquivo': str(args.arquivo), 'semAlteracao': sem_alteracao,
                  'blocosNoArquivo': len(campos)}
        if not operacoes:
            saida = {'ok': True, 'simulado': args.simular, 'projeto': str(projeto),
                     'operacoes': [], 'alteracoes': 0, 'gravado': False, **extras}
            responder(saida)
        resultado, avisos = validar_plano(operacoes, doc, schema, PROJECT_DIR, args.limite_codigo)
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
             'avisos': avisos, **extras}
    if args.simular:
        responder(saida)
    try:
        backup = commit_atomico(projeto, resultado['linhas'], doc['bruto'])
    except Exception:
        if args.acao == 'diagrama' and not args.simular:
            reverter_imagens_modelo({'criados': ativos_diagrama_criados}, PROJECT_DIR)
        raise
    saida['gravado'] = True
    saida['sha256'] = hashlib.sha256(projeto.read_bytes()).hexdigest()
    saida.update(dados_recuperacao(projeto, backup))
    if args.acao == 'importar-texto':
        if not atualizar_sha_do_arquivo(args.arquivo, saida['sha256']):
            saida['avisoArquivoTexto'] = ('O projeto foi gravado, mas não consegui atualizar o SHA no arquivo de texto. '
                                         'Exporte de novo antes de importar outras edições.')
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
    except Exception as erro:  # noqa: BLE001 — o contrato é SEMPRE JSON, nunca traceback
        # Último recurso: uma exceção inesperada (biblioteca padrão, zipfile,
        # subprocess) não pode quebrar a saída que o editor e os agentes leem.
        responder({'ok': False, 'erro': 'erro_interno',
                   'mensagem': f'{type(erro).__name__}: {erro}', 'tipo': type(erro).__name__}, 2)


if __name__ == '__main__':
    principal()
`;

export function gerarCliPython(versao: number): string {
  return FONTE_CLI_PYTHON.replace('__CATALOGO_JSON__', METADADOS)
    .replace('__POS_TEXTUAIS_JSON__', POS_TEXTUAIS_JSON)
    .replace('__MODELOS_PYTHON__', MODELOS_PYTHON)
    .replace('__RASTERIZADOR_DIAGRAMAS_PYTHON__', FONTE_RASTERIZADOR_TIKZ_PYTHON)
    .replace('__DIAGRAMA_PASSOS_PYTHON__', FONTE_DIAGRAMA_PASSOS_PYTHON)
    .replace('__COMPOSICAO_PYTHON__', FONTE_COMPOSICAO_PYTHON)
    .replace('__VERSAO__', String(versao))
    .replace('__FORMATOS__', FORMATOS_PYTHON);
}
