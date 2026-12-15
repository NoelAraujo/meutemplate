"""Codec compartilhado pelo servidor para projetos Meu Template em NDJSON."""
import json

# Cabeçalho escrito nos arquivos novos e a lista ACEITA na leitura. O antigo
# fica para sempre: o .ndjson é o arquivo do usuário e não pode virar lixo
# porque o produto mudou de nome (docs/arquitetura/RENOMEACAO-MEUTEMPLATE.md §4.1).
# A lista é espelhada em frontend/src/projeto.mts; o teste
# "o codec Python aceita exatamente os cabeçalhos do frontend" prende as duas.
FORMATO = 'meutemplate/ndjson/1'
FORMATOS = (FORMATO, 'artbook/ndjson/1')
TIPO_PARA_CHAVE = {
    'capitulo': 'c', 'secao': 's', 'paragrafo': 'p', 'equacao': 'e',
    'prancha': 'P', 'folha': 'F', 'tabela': 't', 'figura': 'f', 'codigo': 'k',
    'referencia': 'r', 'lista': 'l', 'nota-lateral': 'n', 'citacao': 'q',
    'espaco-resposta': 'R', 'questao': 'Q', 'linha-do-tempo': 'L',
    'pretextuais-ita': 'I', 'pretextuais-unifesp': 'U',
}
CHAVE_PARA_TIPO = {chave: tipo for tipo, chave in TIPO_PARA_CHAVE.items()}


def decodificar(texto):
    """Lê NDJSON e devolve o objeto canônico usado pelo servidor."""
    if isinstance(texto, bytes):
        texto = texto.decode('utf-8')
    linhas = [linha for linha in texto.splitlines() if linha.strip()]
    if not linhas:
        raise ValueError('arquivo NDJSON vazio')
    try:
        cabecalho = json.loads(linhas[0])
    except ValueError as erro:
        raise ValueError(f'linha 1 inválida: {erro}') from erro
    if not isinstance(cabecalho, dict) or cabecalho.get('f') not in FORMATOS:
        raise ValueError(f'cabeçalho {" ou ".join(FORMATOS)} ausente')
    projeto = {
        'extrasCabecalho': {
            chave: valor for chave, valor in cabecalho.items()
            if chave not in {'f', 'v', 'l', 'n', 'p', 'm'}
        },
        'versao': cabecalho.get('v'),
        'literal': cabecalho.get('l'),
        'nocite': cabecalho.get('n'),
        'estilo': cabecalho.get('p'),
        'metadadosAcademicos': cabecalho.get('m'),
        'blocks': [],
    }
    for numero, linha in enumerate(linhas[1:], start=2):
        try:
            registro = json.loads(linha)
        except ValueError as erro:
            raise ValueError(f'linha {numero} inválida: {erro}') from erro
        if (not isinstance(registro, dict)
                or not isinstance(registro.get('i'), str)
                or not isinstance(registro.get('T'), str)
                or 'd' not in registro):
            raise ValueError(f'linha {numero}: registro de bloco inválido')
        bloco = {
            **{
                chave: valor for chave, valor in registro.items()
                if chave not in {'i', 'T', 'd', 'C'}
            },
            'id': registro['i'],
            'tipo': CHAVE_PARA_TIPO.get(registro['T'], registro['T']),
            'dados': registro['d'],
        }
        if 'C' in registro:
            bloco['coluna'] = registro['C']
        projeto['blocks'].append(bloco)
    return projeto


def codificar(projeto):
    """Codifica o objeto canônico com cabeçalho e uma linha por bloco."""
    cabecalho = {
        **(projeto.get('extrasCabecalho') or {}),
        **{
            chave: valor for chave, valor in projeto.items()
            if chave not in {'extrasCabecalho', 'versao', 'literal', 'nocite', 'estilo', 'metadadosAcademicos', 'blocks'}
        },
        'f': FORMATO,
        'v': projeto.get('versao'),
        'l': bool(projeto.get('literal')),
        'n': bool(projeto.get('nocite')),
    }
    if 'estilo' in projeto:
        cabecalho['p'] = projeto['estilo']
    if 'metadadosAcademicos' in projeto:
        cabecalho['m'] = projeto['metadadosAcademicos']
    linhas = [json.dumps(cabecalho, ensure_ascii=False, separators=(',', ':'))]
    for bloco in projeto.get('blocks', []):
        registro = {
            **{
                chave: valor for chave, valor in bloco.items()
                if chave not in {'id', 'tipo', 'dados', 'coluna', 'i', 'T', 'd', 'C'}
            },
            'i': bloco.get('id'),
            'T': TIPO_PARA_CHAVE.get(bloco.get('tipo'), bloco.get('tipo')),
            'd': bloco.get('dados'),
        }
        if 'coluna' in bloco:
            registro['C'] = bloco['coluna']
        linhas.append(json.dumps(registro, ensure_ascii=False, separators=(',', ':')))
    return ('\n'.join(linhas) + '\n').encode('utf-8')
