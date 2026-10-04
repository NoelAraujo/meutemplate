# Frontend Artbook

Este é o frontend principal. A aplicação Svelte fica em `svelte/src/`; o
`index.html` e `main.js` montam essa aplicação. O código de edição e paginação
que ela incorpora fica em `src/`, com os estilos, fontes e dependências locais
nas pastas irmãs. O HTML anterior, usado como base do motor híbrido, está em
`editor.html`.

O snapshot completo do frontend Vanilla foi arquivado em
[`../legado/frontend-vanilla-2026-10-03.tar.gz`](../legado/frontend-vanilla-2026-10-03.tar.gz),
com checksum ao lado. Ele não é carregado em execução.

Para iniciar API, sinalização e editor de uma vez:

```sh
./scripts/abrir.sh
```

O editor abre em `http://127.0.0.1:5200/`. Para iniciar só o frontend quando a
API já estiver rodando em `127.0.0.1:8765`:

```sh
cd frontend
npm install       # primeira vez em outra instalação
npm run dev
```

Rode `npm run lint` para encontrar importações de CSS servidas também por
`public/`. Esses arquivos precisam ser carregados como folha de estilo, em vez
de importados como módulos JavaScript.

O servidor de API precisa estar em `127.0.0.1:8765`. O servidor iniciado pelo
Vite disponibiliza também o convite HTTPS na rede local quando há um endereço
IPv4 privado.

Em uma sala de colaboração, “Entrar na chamada” pede acesso ao microfone. A
chamada envia áudio WebRTC ponto a ponto e usa o mesmo servidor de sinalização
da sala. A configuração de ICE atual não usa STUN/TURN; a chamada foi preparada
para pares que conseguem se alcançar diretamente na rede local. Redes externas
ou com isolamento entre dispositivos precisam de um servidor TURN.
