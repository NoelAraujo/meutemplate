"""Mede um projeto LaTeX isolado, sem emitir PDF. Recebe o ZIP pela entrada padrão.

Uso: python3 backend/compilar_local.py <principal.tex> < projeto.zip
Devolve em JSON as medidas, fontes, cores e (para livros) a paginação.
"""
from __future__ import annotations

import io
import json
import re
import shutil
import subprocess
import sys
import tempfile
import time
import zipfile
from pathlib import Path

backend = Path(__file__).resolve().parent
fonts = backend.parent / '.local-tex'

MAX_ARQUIVOS = 1000
MAX_BYTES = 80_000_000
MAX_CAPTURA_BYTES = 12_000_000
TEMPO_ESTILOS = 65
TEMPO_PASSO = 30
TEMPO_BIBER = 12
TEMPO_MAKEINDEX = 5
TEMPO_CAPTURA = 20


def isolate(root, principal):
    """Monta o bwrap que só enxerga o projeto e o TeX Live do sistema."""
    sandbox = ['bwrap', '--unshare-all', '--die-with-parent', '--new-session',
               '--clearenv', '--setenv', 'PATH', '/usr/bin', '--setenv', 'HOME', '/tmp',
               '--setenv', 'TEXMFHOME', '/fonts', '--ro-bind', '/usr', '/usr',
               '--symlink', 'usr/lib64', '/lib64', '--symlink', 'usr/lib', '/lib',
               '--symlink', 'usr/bin', '/bin', '--ro-bind', '/etc/texlive', '/etc/texlive',
               '--ro-bind', '/var/lib/texmf', '/var/lib/texmf', '--dev', '/dev',
               '--proc', '/proc', '--tmpfs', '/tmp', '--bind', str(root), '/book',
               '--chdir', str(Path('/book') / principal.parent.relative_to(root))]
    if fonts.exists():
        sandbox.extend(['--ro-bind', str(fonts), '/fonts'])
    return sandbox


def compile_probe(root, principal, preamble, probe, engine, attempt, timeout):
    sandbox = isolate(root, principal)
    principal.write_bytes(preamble + probe.encode() + b'\n\\end{document}\n')
    cmd = [engine, '-draftmode', '-no-shell-escape', '-halt-on-error',
           '-interaction=nonstopmode', f'-jobname=medidas{attempt}', './' + principal.name]
    result = subprocess.run(sandbox + cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                            timeout=timeout, stdin=subprocess.DEVNULL)
    return result.returncode, result.stdout.decode(errors='replace')


def style_samples(preamble, body):
    """Sondas para medir os estilos de título, seção e nota do documento."""
    samples = {}
    if re.search(rb'\\maketitle\b', body):
        samples['capa'] = r"""
\def\@title{\fonteMT{titulo}Title}
\def\@author{\fonteMT{autor}Author}
\def\@date{\fonteMT{data}Date}
\def\@publisher{\fonteMT{editora}Publisher}
\maketitle
"""
    # Keep the same chapter / section mapping as the block parser.
    commands = ['section', 'subsection']
    document = re.search(rb'\\documentclass(?:\s*\[[^]]*\])?\s*\{([^}]+)\}', preamble)
    if re.search(rb'\\chapter\b', body) or (document and re.search(rb'\b(book|report|memoir)\b', document[1])):
        commands.insert(0, 'chapter')
    else:
        commands.append('subsubsection')
    for command, name in zip(commands, ['capitulo', 'secao', 'subsecao']):
        # A custom command with one argument may not accept a star at all.
        pattern = rb'\\' + command.encode() + rb'\s*'
        starred = re.search(pattern + rb'\*', body) and not re.search(pattern + rb'[\[{]', body)
        star = '*' if starred else ''
        samples[name] = rf'\@ifundefined{{{command}}}{{}}{{\{command}{star}{{\fonteMT{{{name}}}Sample}}\par}}'
    note = re.search(rb'\\(sidenote|marginnote|footnote)\b', body)
    if note:
        command = note[1].decode()
        samples['nota'] = rf'Sample\{command}{{\fonteMT{{nota}}Note}}\par'
    return samples


def probe_styles(root, principal, preamble, body, engine):
    base = (backend / 'medidas.tex').read_text()
    samples = style_samples(preamble, body)
    deadline = time.monotonic() + TEMPO_ESTILOS
    for attempt in range(len(samples) + 2):
        snippets = [rf'\typeout{{MS:{name}}}' + '\n' + tex for name, tex in samples.items()]
        timeout = min(TEMPO_PASSO, deadline - time.monotonic())
        if timeout <= 0:
            sys.exit('Tempo esgotado ao medir estilos')
        error, log = compile_probe(root, principal, preamble, base + '\n'.join(snippets), engine, attempt, timeout)
        if not error:
            return log
        # Drop only the failing sample; avoid reusing auxiliary files from a failed run.
        markers = re.findall(r'^MS:(\w+)', log, re.M)
        if not markers or markers[-1] not in samples:
            sys.exit(log[-900:])
        del samples[markers[-1]]
    sys.exit('Não foi possível medir o documento')


def read_colors(log):
    colors = dict(re.findall(r'^MC:(\w+)=([A-Fa-f0-9]{6})$', log, re.M))
    # The basic color package exposes the PDF operator rather than HTML.
    for name, values, operator in re.findall(r'^MP:(\w+)=([\d. ]+) (rg|g|k)\b', log, re.M):
        parts = values.split()
        if not all(re.fullmatch(r'\d*\.?\d+', part) for part in parts):
            continue
        channels = [float(part) for part in parts]
        if any(value > 1 for value in channels):
            continue
        if operator == 'g' and len(channels) == 1:
            channels *= 3
        elif operator == 'k' and len(channels) == 4:
            channels = [max(0, 1 - value - channels[3]) for value in channels[:3]]
        elif operator != 'rg' or len(channels) != 3:
            continue
        colors[name] = ''.join(f'{round(value * 255):02X}' for value in channels)
    return colors


def measure(root, principal):
    source = principal.read_bytes()
    clean = re.sub(rb'(?m)(?<!\\)%[^\n]*', lambda m: b' ' * len(m[0]), source)
    start = re.search(rb'\\begin\s*\{document\}', clean)
    if not start:
        sys.exit('Início do documento ausente')
    preamble, body = source[:start.end()], clean[start.end():]
    engine = 'lualatex' if re.search(rb'\{(?:fontspec|unicode-math)\}', clean[:start.end()]) else 'pdflatex'
    log = probe_styles(root, principal, preamble, body, engine)
    values = re.findall(r'^MT:([\w-]+)=(-?\d+)', log, re.M)
    sizes = {key: round(int(sp) * 72 / (65536 * 72.27), 4) for key, sp in values}
    columns = sizes['col-texto'] < sizes['mancha-w'] - 1
    margin = re.search(rb'\\(?:sidenote|marginnote|marginpar)\b|\\begin\{margin(?:figure|table)\}', body)
    if not columns:
        if margin and sizes['col-nota'] > 0:
            sizes['mancha-w'] = round(sizes['mancha-w'] + sizes['col-nota'] + sizes['gutter'], 4)
        else:
            sizes['gutter'] = sizes['col-nota'] = 0
    sizes['entrelinha'] = sizes.pop('corpo-ent')
    sizes['m-base'] = round(sizes['papel-h'] - sizes['m-topo'] - sizes['mancha-h'], 4)
    return dict(medidas=sizes, fontes=dict(re.findall(r'^MF:(\w+)=(.*)$', log, re.M)),
                cores=read_colors(log))


def instrumentar_fonte(source):
    """Injeta a captura de páginas sem alterar o preâmbulo original."""
    return source.replace(b'\\begin{document}', INJECAO, 1)


INJECAO_BASE = br"""
\directlua{dofile("/capture.lua")}
\AddToHook{shipout/before}{\directlua{dumpbox()}}
\begin{document}\makeatletter
\@ifclassloaded{tufte-book}{\let\textsc\textsmallcaps\let\smallcapsspacing\@firstofone\let\allcapsspacing\@firstofone\renewcommand{\smallcaps}[1]{{\scshape #1}}\renewcommand{\allcaps}[1]{\MakeUppercase{#1}}}{}
\@ifundefined{Gin@setfile}{}{%
\let\MTsetfile\Gin@setfile
\def\Gin@setfile#1#2#3{\MTsetfile{#1}{#2}{#3}%
\directlua{table.insert(imagesMT,{name="\luaescapestring{#3}",w=\number\Gin@req@width,h=\number\Gin@req@height})}}}
\makeatother
"""
# Linhas acrescentadas: o capture.lua desconta isso das linhas SyncTeX do arquivo principal.
INJECAO = INJECAO_BASE + b'\\directlua{if descontarLinhasMT then descontarLinhasMT(%d) end}' % (INJECAO_BASE.count(b'\n'))


def extrair_paginas(source, capture):
    """Lê arvore.json e recupera a expressão LaTeX das equações em bloco."""
    if not capture.is_file() or capture.stat().st_size >= MAX_CAPTURA_BYTES:
        return None
    try:
        pages = json.loads(capture.read_text()).get('pages')
    except (OSError, ValueError):
        return None
    if not pages:
        return None
    # Match source expressions backwards so a list of figures
    # before the actual captions does not consume their formulas.
    expressions = re.findall(r'(?<!\\)\$([^$\n]{1,500})\$', source.decode(errors='replace'))
    pending = {}
    for expr in expressions:
        match = re.fullmatch(r'\s*([\w]+)\s*=.+', expr)
        if match:
            pending.setdefault(match[1], []).append(expr)
    for page in reversed(pages):
        lines = page['lines']
        for i in range(len(lines)-1, 0, -1):
            line = lines[i]
            lhs = lines[i-1]['text'].strip()
            if line['text'].startswith('=') and pending.get(lhs):
                line['latex'] = pending[lhs].pop()
    return pages


def capturar_paginas(directory, principal, source):
    """Compõe o documento de novo com a captura e devolve (páginas, última execução)."""
    principal.write_bytes(instrumentar_fonte(source))
    cmd = isolate(directory, principal) + ['--ro-bind', str(backend / 'capture.lua'), '/capture.lua',
        '--ro-bind', str(backend / 'ornamentos.lua'), '/ornamentos.lua',
        '--ro-bind', '/etc/fonts', '/etc/fonts', 'lualatex', '-draftmode', '-no-shell-escape',
        '-interaction=nonstopmode', '-halt-on-error', './' + principal.name]
    run = None
    for i in range(3):
        if i == 1 and principal.with_suffix('.bcf').exists() and shutil.which('biber'):
            bib = subprocess.run(isolate(directory, principal) + ['biber', './' + principal.stem],
                                 capture_output=True, timeout=TEMPO_BIBER, stdin=subprocess.DEVNULL)
            if bib.returncode:
                print(bib.stdout[-500:], bib.stderr[-500:], file=sys.stderr)
        if i and principal.with_suffix('.idx').exists():
            subprocess.run(isolate(directory, principal) + ['makeindex', './' + principal.with_suffix('.idx').name],
                           capture_output=True, timeout=TEMPO_MAKEINDEX)
        run = subprocess.run(cmd, capture_output=True, timeout=TEMPO_CAPTURA, stdin=subprocess.DEVNULL)
        if run.returncode:
            print(run.stdout[-750:], file=sys.stderr)
            return None, run
    return extrair_paginas(source, principal.parent / 'arvore.json'), run


def main(argv=None):
    argv = sys.argv if argv is None else argv
    if len(argv) < 2:
        sys.exit('Uso: compilar_local.py <principal.tex>')
    with tempfile.TemporaryDirectory() as work:
        directory = Path(work)
        principal = (directory / argv[1]).resolve()
        if not principal.is_relative_to(directory) or principal.suffix.lower() != '.tex':
            sys.exit('Arquivo principal inválido')
        try:
            with zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read())) as archive:
                if len(archive.filelist) > MAX_ARQUIVOS or sum(f.file_size for f in archive.filelist) > MAX_BYTES:
                    sys.exit('Projeto muito grande')
                archive.extractall(directory)
        except zipfile.BadZipFile:
            sys.exit('ZIP inválido')
        if not principal.is_file():
            sys.exit('Arquivo principal ausente no ZIP')
        source = principal.read_bytes()
        data = measure(directory, principal)
        eh_livro = (re.search(rb'\\documentclass(?:\s*\[[^]]*\])?\s*\{(?:[^}]*book|report|memoir)\}', source)
                    or b'\\chapter' in source)
        if eh_livro:
            pages, run = capturar_paginas(directory, principal, source)
            if pages:
                data['pages'] = pages
            else:
                data['avisoPaginas'] = ('O LuaLaTeX não conseguiu gerar as páginas de ' + principal.name
                                         + '. A importação continuará em blocos.')
                if run is not None and run.returncode:
                    data['avisoPaginas'] += '\n' + run.stdout.decode(errors='replace')[-1000:]
        print(json.dumps(data))
    return 0


if __name__ == '__main__':
    sys.exit(main())
