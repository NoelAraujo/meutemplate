"""Mede um projeto LaTeX isolado, sem emitir PDF. Recebe o ZIP pela entrada padrão."""
import io
import json
import re
import subprocess
import shutil
import sys
import tempfile
import time
import zipfile
from pathlib import Path

backend = Path(__file__).resolve().parent
fonts = backend.parent / '.local-tex'


def isolate(root, main):
    sandbox = ['bwrap', '--unshare-all', '--die-with-parent', '--new-session',
               '--clearenv', '--setenv', 'PATH', '/usr/bin', '--setenv', 'HOME', '/tmp',
               '--setenv', 'TEXMFHOME', '/fonts', '--ro-bind', '/usr', '/usr',
               '--symlink', 'usr/lib64', '/lib64', '--symlink', 'usr/lib', '/lib',
               '--symlink', 'usr/bin', '/bin', '--ro-bind', '/etc/texlive', '/etc/texlive',
               '--ro-bind', '/var/lib/texmf', '/var/lib/texmf', '--dev', '/dev',
               '--proc', '/proc', '--tmpfs', '/tmp', '--bind', str(root), '/book',
               '--chdir', str(Path('/book') / main.parent.relative_to(root))]
    if fonts.exists():
        sandbox.extend(['--ro-bind', str(fonts), '/fonts'])
    return sandbox


def compile_probe(root, main, preamble, probe, engine, attempt, timeout):
    sandbox = isolate(root, main)
    main.write_bytes(preamble + probe.encode() + b'\n\\end{document}\n')
    cmd = [engine, '-draftmode', '-no-shell-escape', '-halt-on-error',
           '-interaction=nonstopmode', f'-jobname=medidas{attempt}', './' + main.name]
    result = subprocess.run(sandbox + cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                            timeout=timeout, stdin=subprocess.DEVNULL)
    return result.returncode, result.stdout.decode(errors='replace')


def style_samples(preamble, body):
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


def probe_styles(root, main, preamble, body, engine):
    base = (backend / 'medidas.tex').read_text()
    samples = style_samples(preamble, body)
    deadline = time.monotonic() + 65
    for attempt in range(len(samples) + 2):
        snippets = [rf'\typeout{{MS:{name}}}' + '\n' + tex for name, tex in samples.items()]
        timeout = min(30, deadline - time.monotonic())
        if timeout <= 0:
            sys.exit('Tempo esgotado ao medir estilos')
        error, log = compile_probe(root, main, preamble, base + '\n'.join(snippets), engine, attempt, timeout)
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


def measure(root, main):
    source = main.read_bytes()
    clean = re.sub(rb'(?m)(?<!\\)%[^\n]*', lambda m: b' ' * len(m[0]), source)
    start = re.search(rb'\\begin\s*\{document\}', clean)
    if not start:
        sys.exit('Início do documento ausente')
    preamble, body = source[:start.end()], clean[start.end():]
    engine = 'lualatex' if re.search(rb'\{(?:fontspec|unicode-math)\}', clean[:start.end()]) else 'pdflatex'
    log = probe_styles(root, main, preamble, body, engine)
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


with tempfile.TemporaryDirectory() as work:
    directory = Path(work)
    main = (directory / sys.argv[1]).resolve()
    if not main.is_relative_to(directory) or main.suffix.lower() != '.tex':
        sys.exit('Arquivo principal inválido')
    with zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read())) as archive:
        if len(archive.filelist) > 1000 or sum(f.file_size for f in archive.filelist) > 80_000_000:
            sys.exit('Projeto muito grande')
        archive.extractall(directory)
    source = main.read_bytes()
    data = measure(directory, main)
    if re.search(rb'\\documentclass(?:\s*\[[^]]*\])?\s*\{(?:[^}]*book|report|memoir)\}', source) or b'\\chapter' in source:
        main.write_bytes(source.replace(b'\\begin{document}', br"""
\directlua{dofile("/capture.lua")}
\AddToHook{shipout/before}{\directlua{dumpbox()}}
\begin{document}\makeatletter
\@ifclassloaded{tufte-book}{\let\textsc\textsmallcaps\let\smallcapsspacing\@firstofone\let\allcapsspacing\@firstofone\renewcommand{\smallcaps}[1]{{\scshape #1}}\renewcommand{\allcaps}[1]{\MakeUppercase{#1}}}{}
\@ifundefined{Gin@setfile}{}{%
\let\MTsetfile\Gin@setfile
\def\Gin@setfile#1#2#3{\MTsetfile{#1}{#2}{#3}%
\directlua{table.insert(imagesMT,{name="\luaescapestring{#3}",w=\number\Gin@req@width,h=\number\Gin@req@height})}}}
\makeatother
""", 1))
        cmd = isolate(directory, main) + ['--ro-bind', str(backend / 'capture.lua'), '/capture.lua',
            '--ro-bind', str(backend / 'ornamentos.lua'), '/ornamentos.lua',
            '--ro-bind','/etc/fonts','/etc/fonts','lualatex','-draftmode','-no-shell-escape',
            '-interaction=nonstopmode','-halt-on-error','./'+main.name]
        for i in range(3):
            if i == 1 and main.with_suffix('.bcf').exists() and shutil.which('biber'):
                bib = subprocess.run(isolate(directory, main) + ['biber', './' + main.stem],
                                     capture_output=True, timeout=12, stdin=subprocess.DEVNULL)
                if bib.returncode:
                    print(bib.stdout[-500:],bib.stderr[-500:],file=sys.stderr)
            if i and main.with_suffix('.idx').exists():
                subprocess.run(isolate(directory, main)+['makeindex','./'+main.with_suffix('.idx').name],
                               capture_output=True, timeout=5)
            run = subprocess.run(cmd, capture_output=True, timeout=20, stdin=subprocess.DEVNULL)
            if run.returncode:
                print(run.stdout[-750:], file=sys.stderr)
                break
        else:
            capture = main.parent / 'arvore.json'
            if capture.is_file() and capture.stat().st_size < 12_000_000:
                pages = json.loads(capture.read_text()).get('pages')
                if pages:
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
                    data['pages'] = pages
        if not data.get('pages'):
            data['avisoPaginas'] = 'O LuaLaTeX não conseguiu gerar as páginas de ' + main.name + '. A importação continuará em blocos.'
            if run.returncode:
                data['avisoPaginas'] += '\n' + run.stdout.decode(errors='replace')[-1000:]
    print(json.dumps(data))
