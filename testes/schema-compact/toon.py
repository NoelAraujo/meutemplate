#!/usr/bin/env python3
"""
Encoder/decoder TOON (v1.0) — subconjunto suficiente para projeto.json.

Baseado na spec pública: https://github.com/toon-format/toon
Cobre:
  - objetos aninhados (indent = 2 espaços)
  - arrays escalares:        chave[N]: v1,v2,v3
  - arrays tabulares (CSV):  chave[N]{c1,c2,…}: + linhas CSV
  - arrays não-uniformes:    chave[N]: + "- cada bloco" indentado
  - strings: aspas só quando precisa (vírgula, dois-pontos, [], {}, ", \n,
    espaços nas pontas, vazia, número/bool/null disfarçado)
"""
from __future__ import annotations

import json
from typing import Any

INDENT_UNIT = "  "


# ---------- string handling ----------


def _needs_quote(s: str) -> bool:
    if s == "":
        return True
    if s != s.strip():
        return True
    if "\n" in s or "\t" in s:
        return True
    if any(c in s for c in ',:[]{}"#'):
        return True
    if s[0] in ('"', "'"):
        return True
    if s.lower() in ("true", "false", "null"):
        return True
    try:
        float(s)
        return True
    except ValueError:
        pass
    return False


def _quote(s: str) -> str:
    return '"' + s.replace("\\", "\\\\").replace('"', '\\"') + '"'


def _val(v: Any) -> str:
    if v is None:
        return "null"
    if v is True:
        return "true"
    if v is False:
        return "false"
    if isinstance(v, bool):
        return "true" if v else "false"
    if isinstance(v, int):
        return str(v)
    if isinstance(v, float):
        return "null" if v != v else str(v)  # NaN -> null
    if isinstance(v, str):
        return _quote(v) if _needs_quote(v) else v
    raise TypeError(f"Tipo não suportado: {type(v).__name__}")


def _key(k: str) -> str:
    return _quote(k) if _needs_quote(k) else k


def _scalar(s: str):
    s = s.strip()
    if s.startswith('"') and s.endswith('"'):
        inner = s[1:-1].replace('\\"', '"').replace("\\\\", "\\")
        return inner
    if s == "true":
        return True
    if s == "false":
        return False
    if s == "null":
        return None
    try:
        return int(s) if "." not in s and "e" not in s.lower() else float(s)
    except ValueError:
        return s


def _objects_scalar_uniform(arr: list) -> bool:
    """Tabular só se TODAS as colunas forem escalares."""
    if not arr or not all(isinstance(x, dict) for x in arr):
        return False
    keys0 = list(arr[0].keys())
    for x in arr:
        if list(x.keys()) != keys0:
            return False
        for v in x.values():
            if isinstance(v, (dict, list)):
                return False
    return True


# ---------- encoder ----------


def encode(obj: dict, depth: int = 0) -> str:
    pad = INDENT_UNIT * depth
    lines = []
    for k, v in obj.items():
        key = _key(k)
        if isinstance(v, dict):
            lines.append(f"{pad}{key}:")
            lines.append(encode(v, depth + 1))
        elif isinstance(v, list):
            lines.extend(_encode_list(key, v, depth))
        else:
            lines.append(f"{pad}{key}: {_val(v)}")
    return "\n".join(lines)


def _encode_list(key: str, arr: list, depth: int) -> list[str]:
    pad = INDENT_UNIT * depth
    pad1 = INDENT_UNIT * (depth + 1)
    n = len(arr)
    if n == 0:
        return [f"{pad}{key}[0]:"]
    if _objects_scalar_uniform(arr):
        cols = list(arr[0].keys())
        header = ",".join(_key(c) for c in cols)
        rows = [",".join(_val(item[c]) for c in cols) for item in arr]
        return [f"{pad}{key}[{n}]{{{header}}}:"] + [f"{pad1}{r}" for r in rows]
    if all(isinstance(x, dict) for x in arr):
        out = [f"{pad}{key}[{n}]:"]
        for item in arr:
            sub = encode(item, depth + 2)
            sub_indented = "\n".join(
                (f"{pad1}- " + line if i == 0 else f"{pad1}  " + line.lstrip())
                for i, line in enumerate(sub.split("\n"))
            )
            out.append(sub_indented)
        return out
    return [f"{pad}{key}[{n}]: {','.join(_val(x) for x in arr)}"]


# ---------- decoder ----------
#
# State-machine com pilha de containers. Cada linha é processada uma vez;
# quando a indent desce, fechamos containers até voltarmos ao nível certo.


def _split_physical_lines(text: str) -> list[tuple[int, str]]:
    out = []
    for raw in text.split("\n"):
        if not raw.strip():
            continue
        ind = len(raw) - len(raw.lstrip(" "))
        out.append((ind, raw[ind:]))
    return out


def _parse_header_array(s: str) -> tuple[int, list[str] | None]:
    """'chave[N]:' ou 'chave[N]{c1,…}:' ou 'chave[N]: v1,…' — devolve (n, cols|None)."""
    b1 = s.index("[")
    b2 = s.index("]")
    n = int(s[b1 + 1:b2])
    if "{" in s:
        bo = s.index("{")
        bc = s.index("}")
        cols = [_unquote_key(c.strip())[1] for c in s[bo + 1:bc].split(",")]
        return n, cols
    return n, None


def _unquote_key(s: str) -> tuple[str, str]:
    if s.startswith('"') and s.endswith('"'):
        inner = s[1:-1].replace('\\"', '"').replace("\\\\", "\\")
        return inner, inner
    return s, s


class _Stack:
    """Pilha de containers (dict ou list). Cada entrada: (indent, container)."""
    def __init__(self):
        self.items: list[tuple[int, Any]] = []
        self.top_indent = -1

    def push(self, ind, container):
        self.items.append((ind, container))
        self.top_indent = ind

    def pop_to(self, ind):
        while self.items and self.items[-1][0] >= ind:
            self.items.pop()
        self.top_indent = self.items[-1][0] if self.items else -1

    def parent(self):
        return self.items[-1][1] if self.items else None

    def add(self, key, value):
        p = self.parent()
        if isinstance(p, list):
            p.append(value)
        elif isinstance(p, dict):
            p[key] = value


# Instância singleton de pilha — feia mas funcional para decode() ser puro.
s = _Stack()


def decode(text: str):
    text = text.rstrip("\n")
    if not text.strip():
        return {}
    raw_lines = _split_physical_lines(text)
    if not raw_lines:
        return {}

    # reset pilha
    s.items.clear()
    s.top_indent = -1
    root = {}
    s.push(-1, root)

    i = 0
    while i < len(raw_lines):
        ind, content = raw_lines[i]

        # Sobe na pilha até encontrar um container no nível pai
        if s.top_indent >= ind:
            s.pop_to(ind + 1)

        # Item de array: começa com "- "
        if content.startswith("- "):
            item_body = content[2:]
            parent = s.parent()
            if not isinstance(parent, list):
                raise ValueError(f"'- ' fora de uma lista: {content!r}")
            if ":" in item_body:
                k, _, rest = item_body.partition(":")
                k, _ = _unquote_key(k.strip())
                rest = rest.lstrip()
                # bloco-dict: 'chave:' sozinho → consome linhas filhas
                if rest == "":
                    child = {}
                    s.push(ind, child)
                    # processa enquanto indent filha
                    s.pop_to(ind + 1)
                    parent.append(child)
                else:
                    # 'chave: valor' na mesma linha
                    val = _scalar(rest)
                    parent.append({k: val})
                i += 1
                continue
            else:
                # "- valor_escalar" (lista de escalares, improvável mas tolerar)
                parent.append(_scalar(item_body))
                i += 1
                continue

        # Linha chave: valor
        if ":" in content:
            k, _, rest = content.partition(":")
            k, _ = _unquote_key(k.strip())
            rest = rest.lstrip()

            # Cabeçalho de array: rest começa com "["
            if rest.startswith("["):
                n, cols = _parse_header_array(rest)
                tail = rest[rest.index("]") + 1:].lstrip(": ")
                if cols is not None:
                    # tabular: ler N linhas CSV
                    arr = []
                    for r in range(n):
                        _ind, line = raw_lines[i + 1 + r]
                        cells = [_scalar(c.strip()) for c in line.split(",")]
                        arr.append({cols[c]: cells[c] for c in range(len(cols))})
                    s.add(k, arr)
                    i += 1 + n
                    continue
                elif tail:
                    # inline: [N]: v1,v2
                    arr = [_scalar(x.strip()) for x in tail.split(",")]
                    s.add(k, arr[:n])
                    i += 1
                    continue
                else:
                    # itens em linhas filhas "- "
                    arr = []
                    s.add(k, arr)
                    s.push(ind, arr)
                    i += 1
                    continue

            # Escalar na mesma linha
            if rest:
                val = _scalar(rest)
                s.add(k, val)
                i += 1
                continue

            # rest vazio: cria sub-container (dict ou list)
            # Decide olhando a próxima linha: se for "- ", é list; senão dict
            if i + 1 < len(raw_lines):
                next_ind, next_content = raw_lines[i + 1]
                if next_ind == ind + len(INDENT_UNIT) and next_content.startswith("- "):
                    arr = []
                    s.add(k, arr)
                    s.push(ind, arr)
                else:
                    child = {}
                    s.add(k, child)
                    s.push(ind, child)
            else:
                s.add(k, {})
            i += 1
            continue

        raise ValueError(f"Linha TOON inválida (sem ':'): {content!r}")

    # Fecha containers remanescentes
    while s.items:
        s.items.pop()
    return root


# ---------- driver ----------


if __name__ == "__main__":
    import sys
    args = sys.argv[1:]
    if not args or args[0] in ("-h", "--help"):
        print("uso: toon.py encode <arquivo.json>   # -> .toon\n"
              "     toon.py decode <arquivo.toon>   # -> JSON no stdout")
        sys.exit(0)
    cmd, path = args[0], args[1]
    if cmd == "encode":
        with open(path, encoding="utf-8") as f:
            doc = json.load(f)
        print(encode(doc), end="")
    elif cmd == "decode":
        with open(path, encoding="utf-8") as f:
            text = f.read()
        print(json.dumps(decode(text), ensure_ascii=False, indent=2))