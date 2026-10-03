#!/usr/bin/env python3
"""
Gera variantes compactas do projeto.json e mede bytes.

Mesma informação semântica, várias codificações. Roda offline, sem dependência
de rede. Reaproveita `original.json` (cópia local de projetos/meu-teste).

Saída: arquivos f1..f6.* e o relatório bytes.csv.
"""
from __future__ import annotations

import csv
import json
import os
from pathlib import Path

import msgpack
from toon_format import encode as toon_encode
from xml2 import encode_verbose, encode_attrs

ROOT = Path(__file__).parent
ORIGINAL = ROOT / "original.json"


# ---------- helpers ----------


def load_original() -> dict:
    with ORIGINAL.open(encoding="utf-8") as f:
        return json.load(f)


def write(path: Path, payload) -> int:
    mode = "wb" if isinstance(payload, (bytes, bytearray)) else "w"
    enc = None if mode == "wb" else "utf-8"
    with path.open(mode, encoding=enc) as f:
        if mode == "wb":
            f.write(payload)
        else:
            f.write(payload)
    return path.stat().st_size


def canon(obj):
    """Canoniza para comparação: tipos imutáveis, chaves ordenadas, sets viram listas."""
    if isinstance(obj, dict):
        return {k: canon(obj[k]) for k in sorted(obj)}
    if isinstance(obj, list):
        return [canon(x) for x in obj]
    return obj


# ---------- variantes ----------


def f1_minified(doc: dict) -> bytes:
    """JSON minificado — referência para isolar o custo da indentação."""
    return json.dumps(doc, ensure_ascii=False, separators=(",", ":")).encode("utf-8")


# mapeamentos de chaves curtas (somente nas posições onde vale a pena)
TIPOS = {
    "capitulo": "c", "secao": "s", "paragrafo": "p", "equacao": "e",
    "prancha": "P", "tabela": "t", "figura": "f", "codigo": "k",
    "referencia": "r",
}
TIPOS_INV = {v: k for k, v in TIPOS.items()}


def f2_shortkeys(doc: dict) -> bytes:
    """Chaves de 1 letra + tipos com 1 letra + minificado."""
    sk = {"versao": "v", "literal": "l", "nocite": "n", "blocks": "b",
          "id": "i", "tipo": "T", "dados": "d", "coluna": "C"}
    out = {"v": doc["versao"], "l": doc["literal"], "n": doc["nocite"], "b": []}
    for blk in doc["blocks"]:
        b = {"i": blk["id"], "T": TIPOS[blk["tipo"]], "d": blk["dados"]}
        if "coluna" in blk:
            b["C"] = blk["coluna"]
        out["b"].append(b)
    return json.dumps(out, ensure_ascii=False, separators=(",", ":")).encode("utf-8")


def f3_ndjson(doc: dict) -> bytes:
    """JSON Lines: cabeçalho curto + 1 bloco/linha. Sem `blocks:[…]` wrapper."""
    header = json.dumps(
        {"v": doc["versao"], "l": doc["literal"], "n": doc["nocite"]},
        ensure_ascii=False, separators=(",", ":"),
    )
    lines = [header]
    for blk in doc["blocks"]:
        b = {"i": blk["id"], "T": TIPOS[blk["tipo"]], "d": blk["dados"]}
        if "coluna" in blk:
            b["C"] = blk["coluna"]
        lines.append(json.dumps(b, ensure_ascii=False, separators=(",", ":")))
    return ("\n".join(lines) + "\n").encode("utf-8")


def f4_csv(doc: dict) -> bytes:
    """CSV puro. `dados` é uma string JSON (escape automático via módulo csv)."""
    import io
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["idx", "id", "tipo", "coluna", "dados"])
    for i, blk in enumerate(doc["blocks"]):
        col = blk.get("coluna", "")
        dados_json = json.dumps(blk["dados"], ensure_ascii=False, separators=(",", ":"))
        w.writerow([i, blk["id"], blk["tipo"], col, dados_json])
    return (buf.getvalue()).encode("utf-8")


def f5_msgpack(doc: dict) -> bytes:
    """MessagePack — binário compacto, preserva estrutura. Tuplas viram arrays."""
    return msgpack.packb(doc, use_bin_type=True)


def f6_template(doc: dict) -> bytes:
    """Templates reutilizáveis + só diffs. Bom para projetos com blocos repetidos."""
    templates: dict[str, dict] = {}
    instances: list[dict] = []
    for blk in doc["blocks"]:
        key = blk["tipo"]
        if key not in templates:
            templates[key] = blk["dados"]  # primeiro vira template
        instances.append({"i": blk["id"], "T": key})
    # cabeçalho: {v, l, n, t:{tipo:dados}, b:[{i,T}]}
    out = {
        "v": doc["versao"], "l": doc["literal"], "n": doc["nocite"],
        "t": templates, "b": instances,
    }
    return json.dumps(out, ensure_ascii=False, separators=(",", ":")).encode("utf-8")


def f7_toon(doc: dict) -> bytes:
    """TOON v1.0 — YAML-like + CSV tabular para arrays uniformes."""
    return toon_encode(doc).encode("utf-8")


def f8a_xml_verbose(doc: dict) -> bytes:
    """XML verbose: cada campo vira tag filha (formato ingênuo)."""
    return encode_verbose(doc)


def f8b_xml_attrs(doc: dict) -> bytes:
    """XML com atributos: usa atributos para escalares previsíveis."""
    return encode_attrs(doc)


# ---------- driver ----------


VARIANTS = {
    "f1-min.json": ("JSON minificado", f1_minified),
    "f2-shortkeys.json": ("Chaves/tipos 1 letra", f2_shortkeys),
    "f3.ndjson": ("JSON Lines (NDJSON)", f3_ndjson),
    "f4.csv": ("CSV", f4_csv),
    "f5.msgpack": ("MessagePack", f5_msgpack),
    "f6-template.json": ("Templates + diffs", f6_template),
    "f7.toon": ("TOON v1.0", f7_toon),
    "f8a-xml-verbose.xml": ("XML verbose", f8a_xml_verbose),
    "f8b-xml-attrs.xml": ("XML com atributos", f8b_xml_attrs),
}


def main():
    doc = load_original()
    original_bytes = ORIGINAL.stat().st_size
    print(f"original.json: {original_bytes} bytes\n")
    rows = [("arquivo", "descrição", "bytes", "vs original")]
    for name, (desc, fn) in VARIANTS.items():
        payload = fn(doc)
        size = write(ROOT / name, payload)
        delta = (size - original_bytes) / original_bytes * 100
        rows.append((name, desc, str(size), f"{delta:+.1f}%"))
        print(f"{name:<24} {size:>6} bytes  {delta:+.1f}%   ({desc})")
    with (ROOT / "bytes.csv").open("w", newline="", encoding="utf-8") as f:
        csv.writer(f).writerows(rows)
    print("\nbytes.csv gravado.")


if __name__ == "__main__":
    main()