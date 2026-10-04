# Deploy no Railway

O `Dockerfile` na raiz desta pasta cria um único serviço HTTP: compila o
frontend Svelte, serve o resultado junto com a API Python e respeita `PORT`.
O build usa o backend real (`VITE_USE_MOCK_BACKEND=false`).

## Dados persistentes

Adicione um Volume ao serviço web e monte em `/data`. O container grava em
`/data/projetos` e `/data/imagens`; sem esse volume os documentos podem ser
perdidos quando a instância for substituída. Para outro caminho, configure
`ARTBOOK_DATA_DIR` com o mesmo caminho do mount.

## Colaboração em tempo real

O sinalizador WebSocket é um serviço separado. Crie outro serviço a partir do
mesmo diretório, selecione `Dockerfile.sinalizador` como Dockerfile e gere um
domínio público para ele. Configure `ARTBOOK_SIGNALING_WS_URL` no serviço web
com a URL WebSocket desse domínio, por exemplo `wss://sinalizador.up.railway.app`.
O frontend consulta `/api/config` em tempo de execução, então não precisa ser
recompilado quando o domínio mudar. O sinalizador usa o `PORT` do Railway e
escuta em `0.0.0.0`.

## Execução fora do Railway

Para mover apenas esta pasta, use-a como raiz do contexto Docker. Fora de
containers, `backend/serve.py` continua usando `127.0.0.1:8765` e guarda os
dados nas pastas `projetos/` e `imagens/` dentro de `web/`. A classe exportada
vem de `referencia/artbook.cls`; as fontes vêm de `frontend/fonts/`.
