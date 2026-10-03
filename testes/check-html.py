#!/usr/bin/env python3
"""filepath: web/testes/check-html.py
Verifica que cada <script src=...> e <link href=...> em web/index.html
aponta para um arquivo existente dentro do diretório web/. Sem dependência externa.
"""
import re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent   # web/
HTML = ROOT / 'frontend' / 'index.html'

ATTR_RE = re.compile(r'<(script|link)\b[^>]*?\b(src|href)=["\']([^"\']+)["\']', re.IGNORECASE)
# url(...) dentro de CSS: é assim que o @font-face acha os .otf de ../fonts.
URL_RE = re.compile(r'url\(\s*["\']?([^"\')]+)["\']?\s*\)')
CSS_FILES = ('frontend/css/artbook.css', 'frontend/css/ui.css')

def main() -> int:
    if not HTML.exists():
        print('  FAIL  web/index.html não existe', file=sys.stderr)
        return 1
    text = HTML.read_text(encoding='utf-8')
    errors = 0
    for tag, attr, target in ATTR_RE.findall(text):
        if target.startswith(('http://', 'https://', 'data:')):
            continue
        # Caminhos relativos são resolvidos a partir do HTML.
        # O check.sh sobe servidor com --directory=web, então o browser
        # também vê o caminho relativo a web/.
        path = (HTML.parent / target).resolve()
        rel_html = HTML.relative_to(ROOT.parent)
        if path.exists():
            rel = path.relative_to(ROOT.parent)
            print(f'  ok    {rel_html} <{tag} {attr}="{target}"> → {rel}')
        else:
            print(f'  FAIL  {rel_html} <{tag} {attr}="{target}"> → arquivo não existe', file=sys.stderr)
            errors += 1
    # 2) url(...) referenciadas pelo CSS (fontes) precisam existir.
    for css_nome in CSS_FILES:
        css = ROOT / css_nome
        if not css.exists():
            continue
        for target in URL_RE.findall(css.read_text(encoding='utf-8')):
            if target.startswith(('http://', 'https://', 'data:', '#')):
                continue
            path = (css.parent / target).resolve()
            if path.exists():
                print(f'  ok    web/{css_nome} url("{target}") -> {path.relative_to(ROOT.parent)}')
            else:
                print(f'  FAIL  web/{css_nome} url("{target}") -> arquivo não existe', file=sys.stderr)
                errors += 1

    return 1 if errors else 0


if __name__ == '__main__':
    sys.exit(main())