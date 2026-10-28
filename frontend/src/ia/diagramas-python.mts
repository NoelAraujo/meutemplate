/**
 * Rasteriza localmente o TikZ já gerado pela CLI, sem navegador nem rede.
 * O snippet é embutido em `artbook.py`; só importa bibliotecas padrão de
 * Python. Requer TeX Live com xelatex, pdftoppm, standalone.cls e tikz.sty.
 */
export const FONTE_RASTERIZADOR_TIKZ_PYTHON = String.raw`
PNG_ASSINATURA = b'\x89PNG\r\n\x1a\n'


def rasterizar_tikz_png_local(tikz, dpi=300, arquivos_locais=None):
    """Compila TikZ para PNG e devolve os BYTES (não grava nada).

    Quem grava é o chamador (gravar_png_local_atomico/gravar_imagens_do_plano),
    então este módulo tem uma responsabilidade só. O trabalho acontece num
    diretório temporário: dependência ausente ou falha de compilação não toca no
    projeto NDJSON nem em PNG anterior.
    """
    import shutil
    import subprocess
    import tempfile
    from pathlib import Path

    if isinstance(dpi, bool) or not isinstance(dpi, int) or dpi < 72 or dpi > 1200:
        falhar('diagrama_invalido', 'A resolução PNG precisa ser um inteiro entre 72 e 1200 dpi.')

    faltando = [nome for nome in ('xelatex', 'pdftoppm', 'kpsewhich')
                if shutil.which(nome) is None]
    if faltando:
        falhar('dependencia_ausente',
               'PNG local requer TeX Live com xelatex, pdftoppm e kpsewhich. '
               f'Não encontrei: {", ".join(faltando)}. Nenhum arquivo foi gravado.')
    pacotes = []
    for arquivo in ('standalone.cls', 'tikz.sty'):
        try:
            consulta = subprocess.run(['kpsewhich', arquivo], stdin=subprocess.DEVNULL,
                                      stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                                      text=True, timeout=10, check=False)
        except subprocess.TimeoutExpired:
            falhar('dependencia_ausente',
                   'O kpsewhich não respondeu em 10 segundos; não sei se os pacotes TeX existem. '
                   'Nenhum arquivo foi gravado.')
        if consulta.returncode != 0 or not consulta.stdout.strip():
            pacotes.append(arquivo)
    if pacotes:
        falhar('dependencia_ausente',
               'PNG local requer os pacotes TeX standalone e TikZ '
               f'({", ".join(pacotes)} ausente(s)). Nenhum arquivo foi gravado.')

    documento = (
        r'\documentclass[border=2pt]{standalone}' + '\n'
        r'\usepackage{tikz}' + '\n'
        r'\begin{document}' + '\n'
        + tikz + '\n'
        + r'\end{document}' + '\n'
    )
    with tempfile.TemporaryDirectory(prefix='.artbook-diagrama-') as pasta:
        temporario = Path(pasta)
        tex = temporario / 'diagrama.tex'
        pdf = temporario / 'diagrama.pdf'
        prefixo_png = temporario / 'diagrama'
        png = temporario / 'diagrama.png'
        tex.write_text(documento, encoding='utf-8')
        for relativo, conteudo_arquivo in (arquivos_locais or {}).items():
            caminho_relativo = Path(relativo)
            if caminho_relativo.is_absolute() or not caminho_relativo.parts or any(parte in ('', '.', '..') for parte in caminho_relativo.parts):
                falhar('caminho_destino_invalido', f'Caminho de recurso temporário inválido: {relativo!r}.')
            destino_recurso = temporario / caminho_relativo
            destino_recurso.parent.mkdir(parents=True, exist_ok=True)
            destino_recurso.write_bytes(conteudo_arquivo)
        try:
            compilacao = subprocess.run(
                ['xelatex', '-no-shell-escape', '-interaction=nonstopmode',
                 '-halt-on-error', '-file-line-error', '-output-directory', str(temporario), str(tex)],
                cwd=str(temporario), stdin=subprocess.DEVNULL,
                stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                text=True, timeout=90, check=False)
        except subprocess.TimeoutExpired:
            falhar('compilacao_tempo_esgotado',
                   'A compilação local do TikZ excedeu 90 segundos. O projeto e o destino não foram alterados.')
        if compilacao.returncode != 0 or not pdf.is_file():
            trecho = (compilacao.stdout or '')[-4000:]
            falhar('compilacao_tikz_falhou',
                   'xelatex não conseguiu compilar o TikZ; o projeto e o destino não foram alterados.',
                   log=trecho)
        try:
            rasterizacao = subprocess.run(
                ['pdftoppm', '-png', '-r', str(dpi), '-singlefile', str(pdf), str(prefixo_png)],
                cwd=str(temporario), stdin=subprocess.DEVNULL,
                stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                text=True, timeout=90, check=False)
        except subprocess.TimeoutExpired:
            falhar('rasterizacao_tempo_esgotado',
                   'A conversão local para PNG excedeu 90 segundos. O projeto e o destino não foram alterados.')
        if rasterizacao.returncode != 0 or not png.is_file():
            falhar('rasterizacao_falhou',
                   'pdftoppm não conseguiu converter o PDF; o projeto e o destino não foram alterados.',
                   log=(rasterizacao.stderr or '')[-4000:])
        conteudo = png.read_bytes()
        # Assinatura de verdade (a mesma que o upload do site exige), não só o
        # tamanho: um PDF truncado ou um PNG vazio não passam por aqui.
        if not conteudo.startswith(PNG_ASSINATURA):
            falhar('rasterizacao_falhou', 'O arquivo gerado não é um PNG; nada foi gravado.')
        return conteudo


def gravar_png_local_atomico(conteudo, destino):
    """Grava bytes PNG ao lado do destino temporariamente e troca atomicamente."""
    import os
    import tempfile
    from pathlib import Path

    destino = Path(destino).expanduser().absolute()
    if not destino.parent.is_dir():
        falhar('destino_ausente', f'A pasta de saída não existe: {destino.parent}')
    fd, temporario = tempfile.mkstemp(prefix=f'.{destino.name}.', suffix='.tmp', dir=str(destino.parent))
    try:
        with os.fdopen(fd, 'wb') as saida:
            saida.write(conteudo)
            saida.flush()
            os.fsync(saida.fileno())
        os.replace(temporario, destino)
    finally:
        try:
            os.unlink(temporario)
        except OSError:
            pass
    return {'arquivo': str(destino), 'bytes': destino.stat().st_size}
`;
