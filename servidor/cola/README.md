# servidor/cola/ — a sinalização da sala colaborativa

O processo que **apresenta os pares uns aos outros**. Ele recebe `announce` e
`signal` (SDP/ICE) por tópico e repassa a quem estiver inscrito no mesmo tópico.

**Ele não guarda nada.** Não há disco, banco nem histórico: se todos saírem, o
tópico evapora. E **o documento nunca passa por aqui** — o payload de
sincronização trafega só entre pares, pelo datachannel do WebRTC (medido; ver
`docs/YJS-PROTOTIPO-CHECKLIST.md`).

## Subir

```sh
node servidor/cola/sinalizador.mjs          # 127.0.0.1:8766
node servidor/cola/sinalizador.mjs 9000     # outra porta
```

| variável | padrão | o que faz |
|---|---|---|
| `PORT` (ou argv) | `8766` | porta |
| `HOST` | `127.0.0.1` | endereço de escuta |
| `REGISTRAR` | desligado | `1` imprime cada `publish` com o payload cru |

## Três decisões que diferem do pacote

O protocolo e o fluxo são os do `bin/server.js` do `y-webrtc` 10.3.0, mantidos
idênticos para o cliente não precisar de adaptação. O que mudou:

1. **A porta padrão é 8766, não 4444.** A 4444 é o default da biblioteca e é
   porta que outras ferramentas usam. Pior: `servidor/porta.sh` **não reserva**
   porta — `liberar_porta` mata quem estiver escutando. Herdar o default é
   convidar acidente (o item 3 do checklist registra o caso real: dois
   sinalizadores disputaram a 4444 e um teve de migrar).
2. **Escuta só em loopback por padrão.** O original faz `server.listen(port)`,
   que escuta em **todas** as interfaces, e ainda imprime
   `Signaling server running on localhost` — uma linha que mente. Aqui o padrão
   é `127.0.0.1` e o log diz o endereço real. Expor é escolha explícita
   (`HOST=0.0.0.0`), e não deve ser feito sem a regra de segurança do
   laboratório em mente.
3. **Log de payload opcional.** É o que torna reproduzível a prova de que a
   senha da sala cifra o que passa por aqui — e só isso. Sem `REGISTRAR=1` o
   servidor não registra conteúdo nenhum.

## Sem autenticação — e o que isso significa

O `handleUpgrade` não checa nada (o original traz o comentário
"You may check auth of request here"). Qualquer um que alcance a porta pode se
inscrever em qualquer tópico, e **o tópico é o nome da sala**. Duas
consequências já decididas no checklist:

- o ID de sala tem de ser **aleatório** (item 4): o `y-webrtc` não sorteia nada,
  o tópico é literalmente a string que o app passar;
- a **senha** existe para que o nome da sala não baste (item 6) — com ela, o
  `announce` e o `signal` chegam cifrados e um espião não negocia conexão.

O servidor também não tem limite de conexões nem de tópicos. Para o protótipo em
malha pequena, é aceitável; para produção, não.

## Uso local

`./abrir.sh` sobe o editor e o sinalizador local juntos, na porta 8766. Ao
encerrar o script com Ctrl+C, os dois processos param. Se um sinalizador
saudável já estiver ativo nessa porta, o script o reutiliza. Para subir apenas
o sinalizador, ou escolher outra porta, use o comando independente acima; o
editor aceita a URL correspondente no botão **Colaborar**.

## Testes

```sh
node servidor/cola/sinalizador.test.mjs
```

Roda no `testes/check.sh` junto com o resto. Cobre o contrato que o cliente
espera: repasse por tópico, a contagem de `clients`, o remetente recebendo o
próprio publish (o cliente depende disso), `unsubscribe`, `ping`/`pong`, o bind
padrão em loopback e o log de `REGISTRAR=1`.

## Dependência

Usa `vendor/cola/ws.cjs`, gerado por `sh vendor/cola/construir.sh`. **Não há
`node_modules`** aqui: o runtime do projeto não usa npm.
