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

## Chamada de voz e sincronização fora da LAN

Por padrão os pares WebRTC usam `iceServers: []`, que só resolve candidatos
host — suficiente em loopback/LAN, mas falha entre redes distintas (NAT).
Configure `ARTBOOK_ICE_SERVERS` no serviço web com uma lista JSON de servidores
ICE; o backend a repassa em `/api/config` para a sincronização e a chamada de
voz. Exemplo com STUN público:

```sh
ARTBOOK_ICE_SERVERS='[{"urls":["stun:stun.l.google.com:19302"]}]'
```

STUN cobre a maioria dos NATs; NATs simétricos restritos exigem um servidor
TURN próprio (coturn) com `urls`/`username`/`credential` na mesma lista.

## Execução fora do Railway

Para mover apenas esta pasta, use-a como raiz do contexto Docker. Fora de
containers, `backend/serve.py` continua usando `127.0.0.1:8765` e guarda os
dados nas pastas `projetos/` e `imagens/` dentro de `web/`. A classe exportada
vem de `referencia/artbook.cls`; as fontes vêm de `frontend/fonts/`.
