# MeuTemplate Desktop (Tauri)

O editor funciona offline e salva os projetos em uma pasta local. O aplicativo usa
a paginação dos modelos e mantém a edição visual, o código LaTeX e as referências BibTeX.

A importação de arquivos `.tex` e `.zip` aceita os modelos reconhecidos do ITA e da UNIP.
A versão desktop não inclui BusyTeX, TeX Live, importação genérica ou recompilação.
O leitor de blocos continua disponível para editar os modelos e ler projetos já salvos.
A versão web aceita os mesmos modelos de importação.

## Como funciona

- O frontend (`desktop/payload`) vai **dentro do binário** e abre em `tauri://localhost`.
- O frontend fala com o `serve.py` por `fetch('/api/...')`. Aqui, `src-tauri/src/shim.js`
  intercepta só essas chamadas e as manda por IPC para `src-tauri/src/api.rs`, que faz o que o
  `serve.py` faz: projetos em `<pasta>/<id>/projeto.ndjson`, com revisão (sha256), `If-Match`,
  gravação atômica e `.backup`. **Nenhuma porta de rede é aberta**.
- **Imagens:** o envio (`POST /api/imagens`) vai pelo IPC com os bytes crus (`api_bruto`) e grava
  como o `serve.py` (PNG/JPEG, nome = SHA-256, dentro do projeto aberto ou na pasta de espera
  `<dados>/imagens`). O `<img src="imagens/x.png">` do documento é respondido do disco por
  `on_web_resource_request`. Salvar copia para o projeto as imagens que ele usa.
- O formato dos arquivos é o mesmo do `serve.py`: o `serve.py` abre o que o app gravou e vice-versa.

Pasta dos projetos: `~/Documentos/MeuTemplate/projetos` (ou `MEUTEMPLATE_PROJETOS`).

## Compilar

```sh
(cd ../frontend && npm ci)            # primeira instalação
./scripts/preparar.sh                 # gera o payload para os testes
cd src-tauri
cargo test --lib
cargo tauri build --bundles deb,rpm   # requer tauri-cli 2
```

O comando `cargo tauri build` roda `scripts/preparar.sh` automaticamente.
Ele usa o modo `desktop` do Vite e copia os recursos públicos e as imagens dos modelos, sem
baixar o compilador ou alterar `frontend/dist`. Os pacotes ficam em
`$CARGO_TARGET_DIR/release/bundle` ou, por padrão, em `src-tauri/target/release/bundle`.

No Linux, os pacotes `.deb`/`.rpm` dependem só de `libwebkit2gtk-4.1` e `libgtk-3`
(o gerenciador de pacotes instala). O AppImage leva as bibliotecas junto.

## Ainda não coberto

- **Exportar .zip** (`/api/exportar`) e arquivos do agente: respondem 501. Exportar o pacote
  LaTeX não funciona no app ainda.
- **Contas e colaboração** (`/api/cloud/v1/*`): 403, como no modo self-host.
- Só testado em Linux.

## Teste de ponta a ponta

`cargo tauri build --features e2e` liga um recurso que injeta o script de
`MEUTEMPLATE_E2E_JS` na janela. Ele não existe no build normal.
