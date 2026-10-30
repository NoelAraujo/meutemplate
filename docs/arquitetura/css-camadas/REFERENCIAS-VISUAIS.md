# Referências visuais anexadas à Fase 1

As referências estão na nota Git `refs/notes/css-camadas` ligada ao commit
`c92fcd5`, sem acrescentar imagens ao frontend nem ao contexto do container.
A nota contém um tar.xz em base64: **409 PNGs, 35 PDFs e 2 manifestos**.
Há 446 arquivos de referência e um índice de hashes; imagens repetidas usam
hardlinks. O coordenador e um agente independente recuperaram e verificaram
os 446 hashes, inclusive contra os arquivos locais originais.

- Commit da Fase 1: `c92fcd52cd1e5d85c9bc6a7c0812b9a48859a2a2`
- SHA-256 do tar.xz: `8f74f4bf2ea90fb203d52001616359ac95690b0974f094d335b4d977b6da2c63`
- Tamanho compactado: 40541040 bytes.
- Pastas recuperadas: `fase0/` e `estados-fase0-estavel-a/`.

## Recuperar sem imprimir a nota binária no terminal

Da raiz do repositório:

```sh
python3 - <<'PYREF'
import base64, hashlib, subprocess
from pathlib import Path
nota = subprocess.check_output([
    'git', 'notes', '--ref=css-camadas', 'show', 'c92fcd5'])
corpo = nota.split(b'-----BEGIN CSS BASELINE TAR.XZ BASE64-----', 1)[1]
corpo = corpo.split(b'-----END CSS BASELINE TAR.XZ BASE64-----', 1)[0]
dados = base64.b64decode(corpo)
assert hashlib.sha256(dados).hexdigest() == '8f74f4bf2ea90fb203d52001616359ac95690b0974f094d335b4d977b6da2c63'
Path('/tmp/meutemplate-css-referencias.tar.xz').write_bytes(dados)
print('Referências recuperadas e hash verificado.')
PYREF
mkdir -p /tmp/meutemplate-css-referencias
tar -xJf /tmp/meutemplate-css-referencias.tar.xz -C /tmp/meutemplate-css-referencias
```

Use uma pasta vazia para a extração. `INDICE.json` contém SHA-256 de cada arquivo.
Os comparadores aceitam essas pastas como referência, por exemplo:

```sh
python3 frontend/tests/css-camadas.browser.py comparar /tmp/meutemplate-css-referencias/fase0 testes/css-camadas/fase5
python3 frontend/tests/css-estados.browser.py comparar /tmp/meutemplate-css-referencias/estados-fase0-estavel-a testes/css-camadas/estados-fase5
```

Notas Git usam uma referência separada: elas não acompanham o clone comum por
padrão. Ao transportar o repositório, inclua `refs/notes/css-camadas`; em outro
clone, quando a referência existir no remoto:

```sh
git fetch origin refs/notes/css-camadas:refs/notes/css-camadas
```

Nenhuma nota ou captura foi enviada a um serviço externo nesta tarefa.
