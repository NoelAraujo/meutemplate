# Deploy no Railway

O `Dockerfile` na raiz desta pasta cria um único serviço HTTP: compila o
frontend Svelte, serve o resultado junto com a API Python e respeita `PORT`.
O build usa o backend real (`VITE_USE_MOCK_BACKEND=false`).

## Variáveis de ambiente

O prefixo canônico é **`MEUTEMPLATE_*`**. O código lê `MEUTEMPLATE_<X>` com
**queda para o prefixo antigo `ARTBOOK_<X>`** (`ambiente()` em
`backend/serve.py`), então o painel pode ser atualizado depois do deploy sem
derrubar o volume nem a sinalização:

| Nova (canônica) | Antiga (aceita na transição) | Para que serve |
|---|---|---|
| `MEUTEMPLATE_DATA_DIR` | `ARTBOOK_DATA_DIR` | onde ficam `projetos/` e `imagens/` |
| `MEUTEMPLATE_FRONTEND_DIR` | `ARTBOOK_FRONTEND_DIR` | raiz pública dos arquivos servidos |
| `MEUTEMPLATE_SIGNALING_WS_URL` | `ARTBOOK_SIGNALING_WS_URL` | URL WebSocket do sinalizador |
| `MEUTEMPLATE_ICE_SERVERS` | `ARTBOOK_ICE_SERVERS` | STUN/TURN em JSON |

Ao renomear, atualize **o painel e o código na mesma janela** e remova a queda
só depois que as duas pontas estiverem no prefixo novo
(`docs/arquitetura/RENOMEACAO-MEUTEMPLATE.md` §4.3).

## Dados persistentes

Adicione um Volume ao serviço web e monte em `/data`. O container grava em
`/data/projetos` e `/data/imagens`; sem esse volume os documentos podem ser
perdidos quando a instância for substituída. Para outro caminho, configure
`MEUTEMPLATE_DATA_DIR` com o mesmo caminho do mount.

## Colaboração em tempo real

O sinalizador WebSocket é um serviço separado. Crie outro serviço a partir do
mesmo diretório, selecione `Dockerfile.sinalizador` como Dockerfile e gere um
domínio público para ele. Configure `MEUTEMPLATE_SIGNALING_WS_URL` no serviço web
com a URL WebSocket desse domínio, por exemplo `wss://sinalizador.up.railway.app`.
O frontend consulta `/api/config` em tempo de execução, então não precisa ser
recompilado quando o domínio mudar. O sinalizador usa o `PORT` do Railway e
escuta em `0.0.0.0`.

## Chamada de voz e sincronização fora da LAN

Por padrão os pares WebRTC usam `iceServers: []`, que só resolve candidatos
host — suficiente em loopback/LAN, mas falha entre redes distintas (NAT).
Configure `MEUTEMPLATE_ICE_SERVERS` no serviço web com uma lista JSON de servidores
ICE; o backend a repassa em `/api/config` para a sincronização e a chamada de
voz. Exemplo com STUN público:

```sh
MEUTEMPLATE_ICE_SERVERS='[{"urls":["stun:stun.l.google.com:19302"]}]'
```

STUN cobre a maioria dos NATs; NATs simétricos restritos exigem um servidor
TURN próprio (coturn) com `urls`/`username`/`credential` na mesma lista.

## Execução fora do Railway

Para mover apenas esta pasta, use-a como raiz do contexto Docker. Fora de
containers, `backend/serve.py` continua usando `127.0.0.1:8765` e guarda os
dados nas pastas `projetos/` e `imagens/` dentro de `web/`. A classe exportada
vem de `referencia/artbook.cls`; as fontes vêm de `frontend/fonts/`.
