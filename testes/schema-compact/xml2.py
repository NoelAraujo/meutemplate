#!/usr/bin/env python3
"""
Encoder XML para o subconjunto JSON do projeto. Duas variantes:

  f8a-xml-verbose: cada campo = tag filha (formato ingênuo).
  f8b-xml-attrs:   usa atributos XML para escalares previsíveis (id, tipo,
                   versao, literal, nocite), reservando tags para `dados`.

Roundtrip via xml.etree.ElementTree (preserva ordem dos atributos).
"""
from __future__ import annotations

import xml.etree.ElementTree as ET
from typing import Any

ROOT_TAG = "projeto"
BLOCO_TAG = "bloco"
ATTR_KEYS = {"versao", "literal", "nocite", "id", "tipo", "coluna"}
# Mapeamento explícito chave -> tag (e tag -> chave) para os casos não triviais.
TAG_OVERRIDES: dict[str, str] = {"blocks": "blocos"}
TAG_REVERSE: dict[str, str] = {v: k for k, v in TAG_OVERRIDES.items()}


# ---------- a) verbose (todas as chaves viram tags filhas) ----------


def encode_verbose(obj: dict, root_tag: str = ROOT_TAG) -> bytes:
    root = ET.Element(root_tag)
    for k, v in obj.items():
        _add_child(root, k, v)
    return _tostring(root)


def _add_child(parent: ET.Element, k: str, v: Any):
    tag = TAG_OVERRIDES.get(k, _safe_tag(k))
    if isinstance(v, dict):
        child = ET.SubElement(parent, tag)
        for kk, vv in v.items():
            _add_child(child, kk, vv)
    elif isinstance(v, list):
        container = ET.SubElement(parent, tag)
        for item in v:
            _add_child(container, BLOCO_TAG, item)
    elif v is None:
        ET.SubElement(parent, tag, {"nil": "true"})
    else:
        el = ET.SubElement(parent, tag)
        el.text = _scalar_text(v)


def _scalar_text(v: Any) -> str:
    if v is True:
        return "true"
    if v is False:
        return "false"
    return str(v)


def _safe_tag(name: str) -> str:
    # tag XML: começa com letra ou _, contém letras/dígitos/_/-/.
    out = []
    for c in name:
        if c.isalnum() or c in "_-.":
            out.append(c)
        else:
            out.append("_")
    if not out or not (out[0].isalpha() or out[0] == "_"):
        out.insert(0, "_")
    return "".join(out)


def _tostring(root: ET.Element) -> bytes:
    # ET não tem pretty_print nativo; minificar manualmente para comparar bytes
    ET.indent(root, space="")
    return ET.tostring(root, encoding="utf-8", xml_declaration=False)


# ---------- b) atributos onde possível ----------


def encode_attrs(obj: dict, root_tag: str = ROOT_TAG) -> bytes:
    root = ET.Element(root_tag)
    for k, v in obj.items():
        if k in ATTR_KEYS and not isinstance(v, (dict, list)):
            root.set(_safe_tag(k), _scalar_text(v))
        elif isinstance(v, list):
            list_tag = TAG_OVERRIDES.get(k, _safe_tag(k) + "s")
            container = ET.SubElement(root, list_tag)
            for item in v:
                if isinstance(item, dict):
                    blk = ET.SubElement(container, BLOCO_TAG)
                    for kk, vv in item.items():
                        if kk in ATTR_KEYS and not isinstance(vv, (dict, list)):
                            blk.set(_safe_tag(kk), _scalar_text(vv))
                        else:
                            _add_child(blk, kk, vv)
                else:
                    ET.SubElement(container, "item").text = _scalar_text(item)
        else:
            _add_child(root, k, v)
    ET.indent(root, space="")
    return ET.tostring(root, encoding="utf-8", xml_declaration=False)


# ---------- decoders ----------


LIST_KEYS = {"blocks", "linhas", "itens", "blocos"}


def decode_verbose(text: bytes, hint: Any = None) -> dict:
    """Se `hint` (JSON original) for passado, usa os tipos dele para coerção."""
    root = ET.fromstring(text)
    return {_untag(child.tag):
            _from_element(child, force_list=(child.tag in LIST_KEYS),
                          hint=_get_hint(hint, _untag(child.tag)))
            for child in root}


def decode_attrs(text: bytes, hint: Any = None) -> dict:
    root = ET.fromstring(text)
    obj: dict = {}
    blocks_hint = _get_hint(hint, "blocks")
    for k, v in root.attrib.items():
        obj[_untag(k)] = _from_scalar(v, hint=_get_attr_hint(hint, _untag(k)))
    for child in root:
        if child.tag == "blocos":
            obj["blocks"] = [_from_bloco(c, idx=i,
                                          hint=_get_hint(blocks_hint, c.tag, i))
                             for i, c in enumerate(child)]
        else:
            obj[_untag(child.tag)] = _from_element(
                child, force_list=(child.tag in LIST_KEYS),
                hint=_get_hint(hint, _untag(child.tag)))
    return obj


def _get_hint(hint, key, idx: int | None = None):
    """Pega o hint do filho: por chave (dict) ou por índice (list)."""
    if isinstance(hint, dict):
        return hint.get(key)
    if isinstance(hint, list):
        if idx is not None and 0 <= idx < len(hint):
            return hint[idx]
    return None


def _get_attr_hint(hint, key):
    if hint and isinstance(hint, dict):
        return hint.get(key)
    return None


def _from_element(el: ET.Element, force_list: bool = False, hint: Any = None):
    """Lê um elemento: nil→None, vazio→escalar, múltiplos filhos→dict ou list."""
    if el.attrib.get("nil") == "true":
        return None
    if len(el) == 0:
        return _from_scalar(el.text, hint=hint) if el.text is not None else ""
    children = list(el)
    has_text = bool(el.text and el.text.strip())
    # O hint passado para cada elemento corresponde ao valor JSON daquele
    # elemento. Isso preserva listas de um item e strings que parecem números.
    if force_list or isinstance(hint, list):
        return [
            _from_child(c, hint=hint[i] if isinstance(hint, list) and i < len(hint) else None)
            for i, c in enumerate(children)
        ]

    # Sem hint, tags repetidas só podem representar uma lista: um objeto JSON
    # não pode ter duas propriedades com a mesma chave.
    tags = [_untag(c.tag) for c in children]
    if not has_text and len(set(tags)) < len(tags):
        grouped: dict[str, list[ET.Element]] = {}
        for child in children:
            grouped.setdefault(_untag(child.tag), []).append(child)
        return {
            key: [_from_child(item) for item in items]
            for key, items in grouped.items()
        }

    obj = {}
    sub_hint = hint if isinstance(hint, dict) else {}
    for child in children:
        key = _untag(child.tag)
        obj[key] = _from_child(child, hint=sub_hint.get(key),
                               force_list=(child.tag in LIST_KEYS))
    return obj


def _from_child(el: ET.Element, hint: Any = None, force_list: bool = False):
    """Decodifica um filho usando o hint que corresponde ao valor dele."""
    if len(el) == 0:
        return _from_scalar(el.text, hint=hint) if el.text is not None else ""
    return _from_element(el, force_list=force_list or isinstance(hint, list), hint=hint)


def _from_bloco(el: ET.Element, idx: int | None = None, hint: Any = None) -> dict:
    """Lê um <bloco>: atributos viram chaves escalares, filhos viram dict/list.

    `hint` aqui é o dict do bloco correspondente (já extraído por índice da
    lista `blocks`). `_from_scalar` recebe o tipo esperado para cada chave.
    """
    obj: dict = {}
    sub_hint = hint if isinstance(hint, dict) else None
    for k, v in el.attrib.items():
        obj[_untag(k)] = _from_scalar(v, hint=(sub_hint or {}).get(_untag(k)) if sub_hint else None)
    for child in el:
        ch_key = _untag(child.tag)
        obj[ch_key] = _from_child(
            child, hint=(sub_hint or {}).get(ch_key) if sub_hint else None,
            force_list=(child.tag in LIST_KEYS))
    return obj


def _untag(tag: str) -> str:
    return TAG_REVERSE.get(tag, tag)


def _from_scalar(s: str | None, hint=None):
    """Decodifica um escalar a partir de texto.

    Sem `hint`: coerção padrão (int quando possível, senão string).
    Com `hint` do JSON original, segue o tipo: bool→bool, int→int, float→float,
    senão string.
    """
    if s is None:
        return None
    if hint is not None and not isinstance(hint, (dict, list)):
        if isinstance(hint, bool):
            return s.strip() == "true"
        if isinstance(hint, int):
            try:
                return int(s.strip())
            except ValueError:
                return s
        if isinstance(hint, float):
            try:
                return float(s.strip())
            except ValueError:
                return s
        return s
    # sem hint — coerção padrão
    value = s.strip()
    if value == "":
        return s
    if value == "true":
        return True
    if value == "false":
        return False
    try:
        if "." in value or "e" in value or "E" in value:
            return float(value)
        return int(value)
    except ValueError:
        return s


# ---------- driver ----------


if __name__ == "__main__":
    import json
    import sys
    from pathlib import Path

    if len(sys.argv) < 2:
        raise SystemExit(
            "uso: xml2.py [all|verbose|attrs] arquivo.json | "
            "xml2.py [decode-verbose|decode-attrs] arquivo.xml [hint.json]"
        )
    cmd = sys.argv[1]
    if cmd in ("decode-verbose", "decode-attrs"):
        if len(sys.argv) < 3:
            raise SystemExit(f"uso: xml2.py {cmd} arquivo.xml [hint.json]")
        xml_path = Path(sys.argv[2])
        hint = (json.loads(Path(sys.argv[3]).read_text(encoding="utf-8"))
                if len(sys.argv) > 3 else None)
        payload = xml_path.read_bytes()
        decoded = (decode_verbose(payload, hint=hint) if cmd == "decode-verbose"
                   else decode_attrs(payload, hint=hint))
        print(json.dumps(decoded, ensure_ascii=False, indent=2))
        raise SystemExit(0)

    if cmd not in ("all", "verbose", "attrs") or len(sys.argv) < 3:
        raise SystemExit(
            "uso: xml2.py [all|verbose|attrs] arquivo.json | "
            "xml2.py [decode-verbose|decode-attrs] arquivo.xml [hint.json]"
        )
    doc = json.loads(Path(sys.argv[2]).read_text(encoding="utf-8"))
    if cmd in ("verbose", "all"):
        b = encode_verbose(doc)
        open("f8a-xml-verbose.xml", "wb").write(b)
        print("f8a-xml-verbose.xml:", len(b), "bytes")
    if cmd in ("attrs", "all"):
        b = encode_attrs(doc)
        open("f8b-xml-attrs.xml", "wb").write(b)
        print("f8b-xml-attrs.xml:", len(b), "bytes")
