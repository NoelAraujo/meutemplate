#!/usr/bin/env python3
"""Build a Tufte-seeded, lazy TeX Live bundle from BusyTeX's extra package."""
from __future__ import annotations

import argparse
import ctypes
import hashlib
import json
import mmap
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BUSY = ROOT / "public/busytex"
OUTPUT = BUSY / "mini"
TRACE = Path(__file__).with_name("busytex-mini-seed.txt")
CHUNK = 2048
# Seção "memory" do wasm do BusyTeX: teto linear maior para projetos acadêmicos.
# O offset é verificado contra o formato antigo; trocar a versão do BusyTeX exige revisar.
WASM_MEMORIA_OFFSET = 27509
WASM_MEMORIA_FIM = 27517
WASM_MEMORIA_ANTIGA = bytes.fromhex("05 06 01 01 80 08 80 48")
WASM_MEMORIA_NOVA = bytes.fromhex("05 07 01 01 80 08 80 e0 01")
MEMORIA_JS_ANTIGA = "603979776;"
MEMORIA_JS_NOVA = "1879048192;"


def patch(text: str, old: str, new: str) -> str:
    """Falha cedo se o asset mudou e o trecho a patchear não existe mais."""
    if old not in text:
        raise RuntimeError(f"Trecho inesperado no BusyTeX: {old[:60]!r}")
    return text.replace(old, new)


parser = argparse.ArgumentParser()
parser.add_argument("--trace", type=Path, default=TRACE)
args = parser.parse_args()
OUTPUT.mkdir(parents=True, exist_ok=True)

source_js = (BUSY / "texlive-extra.js").read_text()
manifest = {"files": json.JSONDecoder().raw_decode(source_js.split('loadPackage({"files": ')[1])[0]}
compressed = json.JSONDecoder().raw_decode(source_js.split("var compressedData = ")[1])[0]
source_data_path = BUSY / "texlive-extra.data"
source_file = source_data_path.open("rb")
source_data = mmap.mmap(source_file.fileno(), 0, access=mmap.ACCESS_READ)
lz4 = ctypes.CDLL("liblz4.so.1").LZ4_decompress_safe
files = manifest["files"]
by_path = {f["filename"]: i for i, f in enumerate(files)}


def extract(start: int, end: int) -> bytes:
    output = bytearray()
    for index in range(start // CHUNK, (end + CHUNK - 1) // CHUNK):
        offset, size = compressed["offsets"][index], compressed["sizes"][index]
        data = source_data[offset:offset + size]
        if compressed["successes"][index]:
            buffer = ctypes.create_string_buffer(CHUNK)
            result = lz4(data, buffer, size, CHUNK)
            if result < 0:
                raise RuntimeError(f"LZ4 decode failed at chunk {index}")
            data = buffer.raw[:result]
        output.extend(data)
    return bytes(output[start % CHUNK:start % CHUNK + end - start])


seed = bytearray(b"0")
seed_paths = set()
for line in args.trace.read_text().splitlines():
    if not line.startswith("read "):
        continue
    path = line[5:].strip()
    i = by_path.get(path)
    if i is None or path in seed_paths:
        continue
    file = files[i]
    file["at"] = len(seed)
    seed.extend(extract(file["start"], file["end"]))
    seed_paths.add(path)

# Metadata keeps all 23k paths for kpse lookup. Unseeded files are resolved by
# the app's /busytex/mini/file/:index endpoint, which serves the indexed entry.
minimal_meta = {
    "files": files,
    "remote_package_size": len(seed),
    "package_uuid": "sha256-" + hashlib.sha256(seed).hexdigest(),
}
loader = (source_js[:source_js.index("var compressedData")] +
"""        const pack={data:byteArray,cachedIndexes:[],cachedChunks:[],files:metadata.files};
        Module.LZ4.loadPackage({metadata,compressedData:pack},false);
        """ +
source_js[source_js.index("Module['removeRunDependency']('datafile_build"):
           source_js.index('loadPackage({"files": ')] +
"loadPackage(" + json.dumps(minimal_meta, separators=(",", ":")) + ");})();")
loader = patch(loader, "texlive-extra", "texlive-mini")

engine = (BUSY / "busytex.js").read_text()
engine = patch(engine, "for (var file of pack['metadata'].files) {",
               "for (const [idx,file] of pack.metadata.files.entries()) {")
engine = patch(engine, "start: file.start,", "idx, start: file.start,")
engine = patch(engine, "var compressedData = contents.compressedData;", """var compressedData = contents.compressedData;
          if (compressedData.files) {
            const file=compressedData.files[contents.idx];
            if (!file.bytes) {
              if(file.at!==undefined) file.bytes=compressedData.data.subarray(file.at,file.at+stream.node.size);
              else {
                const req=new XMLHttpRequest();
                req.open('GET','/busytex/mini/file/'+contents.idx,false);
                req.responseType='arraybuffer';
                req.send();
                if(req.status!==200 || req.response.byteLength!==stream.node.size)
                  throw Error('TeX package file unavailable: '+file.filename);
                file.bytes=new Uint8Array(req.response);
              }
            }
            buffer.set(file.bytes.subarray(position,position+length),offset);
            return length;
          }
""")
engine = patch(engine, "FS.createPath('', dir, true, true);\n          var parent = FS.analyzePath(dir).object;", """const dirs = compressedData.parents ??= new Map();
          let parent=dirs.get(dir);
          if(!parent) { FS.createPath('',dir,true,true); parent=FS.analyzePath(dir).object; dirs.set(dir,parent); }
""")
wasm = bytearray((BUSY / "busytex.wasm").read_bytes())
if bytes(wasm[WASM_MEMORIA_OFFSET:WASM_MEMORIA_FIM]) != WASM_MEMORIA_ANTIGA:
    raise RuntimeError("Unexpected BusyTeX WASM memory section; version changed")
wasm = wasm[:WASM_MEMORIA_OFFSET] + WASM_MEMORIA_NOVA + wasm[WASM_MEMORIA_FIM:]
engine = patch(engine, MEMORIA_JS_ANTIGA, MEMORIA_JS_NOVA)
(OUTPUT / "busytex.js").write_text(engine)
(OUTPUT / "busytex.wasm").write_bytes(wasm)
(OUTPUT / "texlive-mini.js").write_text(loader)
(OUTPUT / "texlive-mini.data").write_bytes(seed)
# Static fallback: the generated app server serves each indexed entry directly,
# so the browser does not need a custom endpoint or a mounted TeX tree.
fallback = OUTPUT / "file"
fallback.mkdir(exist_ok=True)
total = 0
for i, file in enumerate(files):
    data = extract(file["start"], file["end"])
    (fallback / str(i)).write_bytes(data)
    total += len(data)
(OUTPUT / "mini-files.json").write_text(json.dumps(
    {"files": [{"index": i, "path": f["filename"], "start": f["start"], "end": f["end"]}
               for i, f in enumerate(files)]}, separators=(",", ":")))
source_data.close()
source_file.close()
print(f"Built {len(files)} indexed files, seeded {len(seed_paths)} files ({len(seed):,} bytes), static fallback {total:,} bytes")
