/** Renderer isolado para a entrada `tipo: passos` da CLI Artbook.
 *
 * O helper espera os validadores e `_fonte_da_figura` já definidos pelo
 * gerador de diagramas da CLI. A integração pode embutir este trecho ao lado
 * dos renderers existentes sem manter uma segunda implementação da tipografia.
 */
export const FONTE_DIAGRAMA_PASSOS_PYTHON = String.raw`
def _tikz_passos(dados, largura_mm):
    """Desenha quadros sequenciais a partir dos estados informados pelo autor.

    Esquema: elementos=[{id, rotulo}], quadros=[{valores, acessados,
    alterados, etapasConcluidas, titulo?, duracao?}]. Valores e eventos nunca
    são inferidos ou medidos. Acesso e alteração recebem rótulos textuais
    explícitos para permanecer distintos em preto e branco.
    """
    if isinstance(largura_mm, bool) or not isinstance(largura_mm, (int, float)) or largura_mm <= 0:
        falhar('diagrama_invalido', 'A largura em milímetros precisa ser positiva.')
    elementos = dados.get('elementos')
    quadros = dados.get('quadros')
    if not isinstance(elementos, list) or not elementos:
        falhar('diagrama_invalido', 'passos.elementos precisa ser uma lista não vazia de {id, rotulo}.')
    if not isinstance(quadros, list) or not quadros:
        falhar('diagrama_invalido', 'passos.quadros precisa ser uma lista não vazia de estados.')

    por_id = {}
    for indice, elemento in enumerate(elementos):
        campo = f'passos.elementos[{indice}]'
        if not isinstance(elemento, dict):
            falhar('diagrama_invalido', f'{campo}: esperado objeto com id e rotulo.')
        id_elemento = texto_do_diagrama(elemento.get('id'), f'{campo}.id').strip()
        rotulo = texto_do_diagrama(elemento.get('rotulo'), f'{campo}.rotulo')
        if not id_elemento or not rotulo.strip():
            falhar('diagrama_invalido', f'{campo}: id e rotulo precisam ser textos não vazios.')
        if id_elemento in por_id:
            falhar('diagrama_invalido', f'{campo}.id: identificador repetido {id_elemento!r}.')
        por_id[id_elemento] = rotulo

    def conjunto_de_ids(valor, campo):
        if valor is None:
            return set()
        if not isinstance(valor, list) or any(not isinstance(item, str) for item in valor):
            falhar('diagrama_invalido', f'{campo}: esperado lista de identificadores de elementos.')
        if len(set(valor)) != len(valor):
            falhar('diagrama_invalido', f'{campo}: identificadores repetidos.')
        desconhecidos = [item for item in valor if item not in por_id]
        if desconhecidos:
            falhar('diagrama_invalido', f'{campo}: elemento desconhecido {desconhecidos[0]!r}.')
        return set(valor)

    fonte = _fonte_da_figura(float(largura_mm))
    # Cada quadro ocupa toda a largura pedida; a disposição vertical continua
    # legível em 80 mm e não depende de um número fixo de quadros por linha.
    x0 = 3.0
    largura_interna = max(10.0, float(largura_mm) - 6.0)
    linha_mm = max(4.5, fonte * 0.55)
    topo = 0.0
    corpo = [f'\\begin{{tikzpicture}}[x=1mm,y=1mm,font=\\fontsize{{{fonte:g}}}{{{fonte * 1.2:g}}}\\selectfont]']
    titulo_geral = texto_do_diagrama(dados.get('titulo'), 'passos.titulo')
    if titulo_geral:
        corpo.append(f'\\node[anchor=north west,align=left,text width={largura_interna:.2f}mm] at ({x0:.2f},0) {{\\textbf{{{titulo_geral}}}}};')
        topo = linha_mm * 1.5

    for indice, quadro in enumerate(quadros):
        campo = f'passos.quadros[{indice}]'
        if not isinstance(quadro, dict):
            falhar('diagrama_invalido', f'{campo}: esperado um objeto de estado.')
        valores = quadro.get('valores', {})
        if not isinstance(valores, dict):
            falhar('diagrama_invalido', f'{campo}.valores: esperado objeto id -> valor textual.')
        desconhecidos = [item for item in valores if item not in por_id]
        if desconhecidos:
            falhar('diagrama_invalido', f'{campo}.valores: elemento desconhecido {desconhecidos[0]!r}.')
        for id_elemento, valor in valores.items():
            texto_do_diagrama(valor, f'{campo}.valores.{id_elemento}')
        acessados = conjunto_de_ids(quadro.get('acessados'), f'{campo}.acessados')
        alterados = conjunto_de_ids(quadro.get('alterados'), f'{campo}.alterados')
        concluidas = quadro.get('etapasConcluidas', [])
        if not isinstance(concluidas, list):
            falhar('diagrama_invalido', f'{campo}.etapasConcluidas: esperado lista de textos.')
        concluidas = [texto_do_diagrama(etapa, f'{campo}.etapasConcluidas[]') for etapa in concluidas]
        duracao = texto_do_diagrama(quadro.get('duracao'), f'{campo}.duracao')
        titulo = texto_do_diagrama(quadro.get('titulo'), f'{campo}.titulo') or f'Quadro {indice + 1}'

        linhas = [f'\\textbf{{{indice + 1}. {titulo}}}']
        for id_elemento, rotulo in por_id.items():
            status = []
            if id_elemento in acessados:
                status.append('acessado')
            if id_elemento in alterados:
                status.append('alterado')
            conteudo = f'\\textbf{{{", ".join(status)}:}} {rotulo}' if status else rotulo
            if id_elemento in valores:
                conteudo += f' = {valores[id_elemento]}'
            linhas.append(conteudo)
        for etapa in concluidas:
            linhas.append(f'\\textbf{{Etapa concluída:}} {etapa}')
        if duracao:
            linhas.append(f'\\textbf{{Duração didática:}} {duracao}')

        # Reserva altura também para rótulos longos que o TikZ quebrará dentro
        # da largura disponível. O limite conservador só afeta o espaçamento.
        limite_caracteres = max(12, int((largura_interna - 3.0) / (fonte * 0.25)))
        linhas_visuais = sum(max(1, (len(linha) + limite_caracteres - 1) // limite_caracteres)
                             for linha in linhas)
        altura = (linhas_visuais + 0.8) * linha_mm
        y_top = topo
        y_bottom = y_top - altura
        corpo.append(f'\\draw[thick] ({x0:.2f},{y_bottom:.2f}) rectangle ({x0 + largura_interna:.2f},{y_top:.2f});')
        y = y_top - linha_mm * 0.65
        for linha in linhas:
            altura_linha = max(1, (len(linha) + limite_caracteres - 1) // limite_caracteres)
            corpo.append(f'\\node[anchor=north west,align=left,text width={largura_interna - 3.0:.2f}mm] at ({x0 + 1.5:.2f},{y:.2f}) {{{linha}}};')
            y -= linha_mm * altura_linha
        # Marcador P&B do quadro para a sequência também ser legível sem cor.
        corpo.append(f'\\node[anchor=east,fill=white,inner sep=1pt] at ({x0:.2f},{y_top - linha_mm * 0.45:.2f}) {{\\textbf{{{indice + 1}}}}};')
        topo = y_bottom - 2.5

    corpo.append('\\end{tikzpicture}')
    return '\n'.join(corpo), []
`;
