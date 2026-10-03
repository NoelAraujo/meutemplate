# Figuras P2P: pesquisa de escalabilidade e banda

Pesquisa e ensaio local em 2026-10-03. Escopo: figuras e seu canal de dados;
nenhuma alteração no mecanismo de áudio ou no código de produção.

## Resultado com cinco usuários

O compartilhamento inicial dependia da ordem dos pares. No ensaio original
`python3 testes/cola-figuras-carga.py --usuarios 5 --timeout 45`, todos os cinco
perfis formaram suas quatro conexões diretas, mas o último usuário recebeu
"Aguardando um par" apesar de o detentor estar online. A espera de recebimento
expirou após 60 segundos (o argumento `--timeout` controla só a formação da
malha).

Foi criado um ensaio específico para banda:

```sh
python3 testes/cola-figuras-banda.py
```

Ele usa cinco BrowserContexts isolados, portas loopback temporárias e uma
figura real do workspace, `testes/_prancha_fig.png` (844×729). Instrumenta as
APIs somente no navegador de teste. Mede PNG, WebP, pedidos repetidos e
seleção de detentor. O relatório está em
`testes/cola-figuras-banda-resultado.json`; o script retorna 1 quando alguma
transferência pedida falha, mesmo que as demais medições sejam concluídas.

Durante o trabalho, alterações paralelas em `src/cola/figuras.js` passaram a
pedir o arquivo a todos os pares abertos. Essas alterações foram preservadas.
O ensaio foi repetido sobre essa versão e completou as transferências, mas
revelou envio de cópias duplicadas. O SHA-256 da fonte antes e depois da última
rodada foi idêntico:
`2e674d86dcc9bbf72a4013143a9a4fe52461a9e2d3dd45be2b055e44dca1b9f4`.

Última execução, Chromium 154.0.8037.57:

| Medida | Resultado |
|---|---:|
| Usuários / conexões diretas do canal de figuras | 5 / 10 |
| PNG original | 34.273 bytes |
| WebP do canvas, qualidade 0,8, mesma resolução | 7.604 bytes |
| Redução no arquivo | 77,81% |
| Destinatários atendidos, entre quatro pedidos sequenciais | 4 de 4, nos dois formatos |
| Payload binário enviado para os quatro destinatários, PNG | 342.730 bytes |
| Payload binário enviado para os mesmos destinatários, WebP | 76.040 bytes |
| Payload necessário para uma cópia por destinatário, PNG / WebP | 137.092 / 30.416 bytes |
| Fator de duplicação do payload nos dois formatos | 2,5× |
| Pedido repetido em receptor com cache | 0 bytes binários; 0 pedidos P2P |
| Crescimento do Y.Doc por anúncio de figura | 193 bytes PNG / 194 bytes WebP |
| Sinalização enviada pelos cinco clientes durante 5 s sem arquivos | 40.364 bytes |
| Sinalização recebida pelos cinco clientes nessa janela | 204.820 bytes |
| Novas ofertas SDP nessa janela ociosa | 20 |

Na versão inicial, rodadas sequenciais atenderam quatro ou dois destinatários,
dependendo da ordem dos pares. O caso dirigido usuário 5 → usuário 2 falhou
mesmo com o detentor conectado. Na última versão, o caso dirigido passou:
34.289 bytes da figura foram enviados, com quatro pedidos e três respostas
de indisponibilidade. Ao distribuir o PNG para todos, a nova versão fez 16
pedidos e enviou dez cópias de arquivo para entregar quatro cópias úteis.

Os números de banda contam payload da aplicação, excluindo HTTP inicial,
atualizações Yjs, cabeçalhos WebSocket, UDP/IP/DTLS/SCTP, ICE keepalives e
retransmissões. O binário é contado uma vez no envio; o tráfego de sinalização
enviado e recebido é apresentado separadamente. São medições em loopback,
sem emulação de WAN ou limitação de taxa. A qualidade visual do WebP não foi
avaliada: a redução de tamanho não é uma aprovação editorial de q80.

## Desperdícios encontrados no código atual

1. `solicitarFigura()` agora pede a todos os canais abertos, sem selecionar um
   único detentor. Quem já recebeu também responde, gerando cópias duplicadas.
   Na última rodada, o envio binário foi 2,5 vezes o necessário.
2. Cada anúncio `hello` dispara nova oferta quando `signalingState` está
   `stable`, mesmo com a conexão já estabelecida. Como o anúncio se repete a
   cada 2,5 segundos, conexões ociosas são renegociadas continuamente.
3. SDP/ICE contém `to`, mas o sinalizador repassa cada mensagem a todos os
   inscritos no tópico. Na janela medida, o total recebido ficou cerca de
   cinco vezes maior que o enviado pelos clientes.
4. O canal de figuras conecta todos os usuários entre si, mesmo sem arquivos
   solicitados. O limite de conexões do provider Yjs não limita esse canal
   separado em `src/cola/figuras.js`.

## Soluções pesquisadas e aplicação ao projeto

### 1. Conexões sob demanda com detentores conhecidos

Minha recomendação para este projeto é anunciar disponibilidade por hash e
por sessão, descobrir um detentor online e abrir/reutilizar uma conexão direta
só quando houver um pedido de figura. Ao receber e conferir o arquivo, o
receptor também anuncia disponibilidade. O cliente tenta outro detentor em
caso de recusa ou timeout e agrupa pedidos simultâneos do mesmo hash em uma
única transferência. A presença de detentores deve ser temporária, para não
acumular IDs antigos no documento durável.

No serviço de sinalização, encaminhar SDP/ICE apenas ao destinatário da sessão
reduz cópias. A documentação da Mozilla demonstra esse encaminhamento
individual, com o servidor tratando o conteúdo negociado como opaco:
[sinalização WebRTC](https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API/Signaling_and_video_calling).
Essa aplicação ao canal de figuras é uma proposta; não foi implementada neste
ensaio. Uma mudança futura precisa manter a compatibilidade dos tópicos do
provider Yjs.

### 2. Comprimir uma vez e baixar somente quando necessário

Converter o raster antes de calcular o hash e anunciar a figura permite
reutilizar exatamente o mesmo arquivo comprimido entre todos os PCs.
O original pode permanecer local, com download específico para exportação em
alta qualidade; a prévia compartilhada pode usar menos pixels quando isso
atender à leitura. Isso precisa de critérios de qualidade para texto pequeno,
curvas e diagramas. A documentação do libwebp distingue qualidade e esforço
de codificação, incluindo modo lossless:
[opções oficiais do cwebp](https://developers.google.com/speed/webp/docs/cwebp).

O teste confirmou redução de 77,81% numa figura real. Não garante a mesma
redução em outras imagens; comparar original e convertido evita enviar uma
versão maior. A compactação deste ensaio foi feita no harness, não integrada
ao fluxo do editor. Preservar cache por hash e priorizar as figuras visíveis
reduz downloads que a pessoa não chegou a usar.

### 3. Swarm com poucos vizinhos para arquivos grandes ou muito procurados

WebTorrent oferece transferência por partes, verificação, seleção de partes,
limites de conexões e controle de taxa; quem baixa passa a disponibilizar o
arquivo. É uma alternativa para repartir o upload do autor entre receptores
que já possuem os dados. Usar as peças recebidas para retomar uma transferência
também evita reenviar tudo depois de uma queda:
[API oficial do WebTorrent](https://webtorrent.io/docs) e
[protocolo BitTorrent](https://www.bittorrent.org/beps/bep_0003.html).

Isso adiciona protocolos, dependências e descoberta de peers. Para figuras de
7,6 KB, prefiro começar com pedidos diretos, cache e sinalização enxuta.
Se futuramente usar WebTorrent, a sala deve controlar sua descoberta de peers;
trackers públicos e web seeds não são necessários à proposta deste projeto.
Swarm distribui o upload do autor; não reduz automaticamente a soma de bytes
necessária para todos obterem uma cópia completa.

### 4. Limitar vizinhos; distinguir tamanho de arquivo e taxa de envio

O próprio y-webrtc documenta um limite aleatório de 20–34 vizinhos por padrão,
com propagação indireta quando o grafo permanece conectado:
[restrições de comunicação](https://github.com/yjs/y-webrtc#communication-restrictions).
Esse limite pertence ao provider de documento. A rede separada das figuras
precisa de política própria, como conexões por demanda e limite de
transferências concorrentes; simplesmente limitar os vizinhos atuais pode
isolar um detentor.

Backpressure com `bufferedAmountLowThreshold` controla a fila de envio,
conforme a [documentação do RTCDataChannel](https://developer.mozilla.org/en-US/docs/Web/API/RTCDataChannel/bufferedAmountLowThreshold).
Ele evita crescimento de buffers; não comprime o arquivo. Limitar bytes por
segundo evita monopolizar a conexão, mas também não reduz o total transferido.
O canal já usa backpressure e transmissão binária, portanto esses não são os
principais ganhos restantes de banda.

## Ordem recomendada para uma futura implementação

1. Evitar renegociação periódica de conexões estabelecidas e selecionar um
   único detentor por pedido, com tentativa sequencial em outro quando preciso.
2. Encaminhar sinalização de figuras ao destinatário e abrir canais sob demanda.
3. Integrar compressão única e cache; revisar legibilidade antes de escolher
   qualidade, resolução e preservação do original.
4. Acrescentar retomada por partes e distribuição entre detentores quando
   arquivos grandes ou download coletivo justificarem a complexidade.

Para quatro receptores sem cache, o payload mínimo de quatro cópias completas
é `4 × tamanho_do_arquivo`: 137.092 bytes para este PNG ou 30.416 para seu WebP.
Mudar a topologia reparte esse custo entre remetentes. Para diminuir esse total,
é necessário reduzir o arquivo, aproveitar cópias já existentes ou deixar de
baixar versões que o usuário não precisa.

Eliminar as cópias duplicadas da última rodada reduziria o payload em 60%,
sem mudar o formato. Combinar isso com o WebP medido levaria de 342.730 bytes
de PNG duplicado a 30.416 bytes de WebP sem duplicação: redução projetada de
91,1%. Essa combinação é uma projeção calculada, não uma implementação medida.
