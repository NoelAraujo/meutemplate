#!/usr/bin/env python3
"""filepath: web/testes/check-imports.py
Validador estático de imports para o protótipo. Chamado por web/testes/check.sh.
Sem dependência externa: só regex + pathlib.

Resolve `./x`, `../x`, `./x.js`, `./x/index.js` (estilo Node ESM).
Sai com código 1 se algum import não apontar para um arquivo existente.
"""
import re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent   # web/
# Inclui web/ mas ignora o que começa com ponto
JS_FILES = sorted(p for p in ROOT.rglob('*.js') if not any(part.startswith('.') for part in p.parts))

# A árvore vendorizada do motor de figuras é FONTE TypeScript: quem gera o
# artefato que o navegador carrega (`vendor/nuwell-plot/motor.mjs`) é o
# `construir.sh`, com esbuild. Ali, `../parse/patterns` resolve para
# `patterns.ts` — e é o esbuild que resolve. FORA dessa árvore, `.ts` NÃO é
# resolução válida: um módulo do app que importasse um `.ts` quebraria no
# navegador, e este check tem de continuar reprovando isso.
ORIGEM_VENDOR = (ROOT / 'frontend' / 'vendor' / 'nuwell-plot' / 'origem').resolve()

# import x from "./y"; export x from "./y"; import "./y"; também pega bare specifiers.
IMPORT_RE = re.compile(
    r'(?:import|export)\s+(?:[^"\']*\s+from\s+)?(["\'])([^"\']+)\1'
)


def resolve(specifier: str, from_file: Path) -> Path | None:
    base = (from_file.parent / specifier).resolve()
    if base.suffix:
        return base if base.exists() else None
    # sem extensão: tentar .js / .mjs / index.js (mais .ts na árvore vendorizada)
    extensoes = ['.js', '.mjs']
    indices = ['index.js', 'index.mjs']
    try:
        dentro_do_vendor = from_file.resolve().is_relative_to(ORIGEM_VENDOR)
    except (OSError, ValueError):
        dentro_do_vendor = False
    if dentro_do_vendor:
        extensoes += ['.ts', '.tsx']
        indices += ['index.ts', 'index.tsx']
    for ext in extensoes:
        cand = base.with_suffix(ext)
        if cand.exists():
            return cand
    if base.is_dir():
        for entry in indices:
            cand = base / entry
            if cand.exists():
                return cand
    return None


def main() -> int:
    errors = 0
    for js in JS_FILES:
        text = js.read_text(encoding='utf-8')
        rel = js.relative_to(ROOT.parent)
        for m in IMPORT_RE.finditer(text):
            spec = m.group(2)
            # Pula URLs e bare specifiers (sem / nem . nem .. no início → módulo npm)
            if not (spec.startswith('./') or spec.startswith('../') or spec.startswith('/')):
                continue
            target = resolve(spec, js)
            line = text[:m.start()].count('\n') + 1
            if target is None:
                print(f'  FAIL  {rel}:{line}  "{spec}" → arquivo não encontrado')
                errors += 1
            else:
                tgt = target.relative_to(ROOT.parent)
                print(f'  ok    {rel}:{line}  "{spec}" → {tgt}')
    if errors:
        print(f'\n{errors} import(s) com caminho inválido.', file=sys.stderr)
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())