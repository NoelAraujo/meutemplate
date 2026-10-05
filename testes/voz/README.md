# Laboratório isolado: chamada de voz WebRTC

O produto agora tem uma implementação integrada em `frontend/src/cola/voz.ts`,
com controles Svelte em `frontend/svelte/src/componentes/ChamadaVoz.svelte`.
Este diretório continua sendo um laboratório independente: seus resultados
anteriores verificam o protocolo WebRTC no laboratório, não a chamada integrada.

## O que este protótipo cobre

Executa dois contextos independentes do Chromium com microfone falso e uma pequena ponte de
sinalização no próprio runner. A ponte encaminha SDP/ICE sem servidor externo.
Cada navegador cria seu próprio `RTCPeerConnection`, captura áudio com
`getUserMedia`, usa o padrão *perfect negotiation*, reproduz a faixa remota e
expõe `getStats()`. O laboratório não importa nem altera o runtime do app.

Inclui checkpoints para conexão, codec, contadores RTP, RTT, jitter, perda,
bytes, tipo de candidato ICE, estado DTLS/SRTP, taxa de upload estimada, mudo e saída de um par. O teste configura `iceServers: []` e confirma pelo roteamento do sistema que os endereços ICE selecionados trafegam por `lo`. Isso não mede rede real,
relay TURN, qualidade audível nem grupos de 4–6 pessoas.

## Executar

Na raiz do projeto:

```sh
python3 testes/voz/testar.py
```

Requer Python Playwright e `/usr/bin/chromium-browser`. O Chromium recebe
`--use-fake-device-for-media-stream` e `--use-fake-ui-for-media-stream`; não
usa microfone físico. O runner retorna erro se captura, conexão, áudio RTP,
mudo ou encerramento falharem.

## Interpretar os registros

Cada execução acrescenta JSON Lines em `testes/voz/resultado.jsonl`; não apaga
execuções anteriores. Uma linha tem `utc`, `execucao`, `evento` e dados.
Eventos `checkpoint` contêm snapshots por par. `inbound.bytes` e
`outbound.bytes` são contadores cumulativos; `inbound.jitter` e perda vêm de
`getStats()`; `candidatePair` informa RTT e tipos ICE; `codec` informa MIME.
`transports[].dtlsState == "connected"` confirma que o transporte WebRTC
negociou DTLS (e portanto SRTP para a mídia); se disponível, `srtpCipher` e
`dtlsCipher` registram a cifra reportada pelo Chromium. `bitrateMedidoKbps` é a
taxa média de bytes RTP enviados durante o intervalo entre snapshots.
Compare snapshots separados por pelo menos alguns segundos para estimar taxa:
delta de bytes × 8 ÷ segundos. Os valores neste teste sintético não representam
uma chamada humana em uma rede real.

Este é um teste do estado de segurança reportado pelo browser, não uma auditoria
criptográfica por captura de pacotes. Opus confirma codec de voz comprimido;
o bitrate medido registra o tráfego observado, mas não calcula uma razão de
compressão porque o sinal de origem do microfone falso não é uma referência
PCM conhecida.

O evento `seguranca-verificada` exige DTLS conectado, cifra SRTP/DTLS declarada,
somente candidatos ICE `host`, rota local via `lo`, zero servidores ICE e zero
requisições HTTP externas da página. A ponte aceita apenas mensagens de
controle SDP/ICE/saída; endereços IP não são gravados no JSONL. A captura de
pacotes com `tcpdump` foi impedida por falta de `CAP_NET_RAW`; portanto o teste
não inspeciona o conteúdo dos datagramas. Ele cobre o laboratório local, não
uma futura implantação com sinalização, STUN ou TURN próprios.

Eventos `console-error`, `page-error`, `erro-negociacao` e `erro-sinalizacao`
indicam falha de implementação. `oferta-colidente-ignorada` pode ser esperado
no padrão de negociação perfeita; verifique que o par ainda chega a
`connected`. O log pode ser removido; o runner e a página instrumentada são o
artefato reutilizável.

### Execução de referência neste checkout

Em 2026-10-03, a execução `26cfe0abf480` passou com dois contextos separados:
ambos conectaram, negociaram
`audio/opus`, trocaram RTP, aplicaram mute e detectaram a saída pelo sinal
`bye`. Os dois lados reportaram DTLS `connected`, SRTP
`SRTP_AES128_CM_HMAC_SHA1_80`, DTLS `TLS_AES_128_GCM_SHA256` e candidatos
`host` com rota local. Upload observado: 22,23 e 23,06 kbps durante a janela
medida. O log anterior foi apagado porque uma tentativa exploratória havia
registrado o endereço IPv6 local; o código de teste foi mantido e agora omite
IPs dos registros.

`audio-sintetico.webm` é uma amostra de 3 segundos gravada do áudio sintético
que chegou ao peer B. É útil para conferir que existe uma mídia reproduzível;
não contém voz humana nem avalia qualidade de fala.

`fala-sintetizada-pt-br.wav` contém uma frase falada gerada localmente com
espeak-ng. É TTS (voz artificial), não uma gravação de pessoa, e ainda não foi
transmitida pelo teste WebRTC.

## Integração no produto

`python3 testes/reconstrucao-svelte/testes-voz-real.py` exercita o fluxo do app
com três participantes Chromium, incluindo RTP bidirecional, mute, saída e
reentrada, permissão de microfone negada e falha do sinalizador. É um teste
local com microfone falso e sem STUN/TURN; não mede qualidade em rede externa.
Não conclua malha versus SFU a partir do teste de loopback.

## Medição de 10 participantes

Execute `python3 testes/voz/medir-malha.py --participantes 10 --segundos 8`.
O script abre 10 contextos no mesmo Chromium, cada um com áudio sintético
contínuo, e estabelece 45 conexões P2P (9 envios por pessoa). Mede o delta de
`outbound-rtp.bytesSent` e `transport.bytesSent/packetsSent` durante oito
segundos. O resultado completo fica em `malha-10-resultado.json`, com uma linha
de métricas por pessoa e por conexão. O teste exige todos os 90 sentidos
conectados, Opus e ausência de erros da página.

Na execução de 2026-10-03: 2,153 Mbps de payload RTP/Opus agregado (23,92
kbps por fluxo), 3,984 Mbps de payload do transporte WebRTC agregado e 5,874
Mbps estimados após somar cabeçalhos IP/UDP. Média por pessoa: 398 kbps no
contador de transporte e 587 kbps na estimativa IP/UDP; nesta execução a
estimativa variou de 573 a 616 kbps por pessoa. Todos os 45 pares conectaram
em cerca de 13 segundos de teste total.

O contador `transport.bytesSent` exclui cabeçalhos, padding e verificações de
conectividade ICE pela [definição W3C](https://www.w3.org/TR/webrtc-stats/#dom-rtctransportstats-bytessent).
A estimativa adiciona 28 bytes por pacote IPv4 ou 48 por pacote IPv6 para
IP/UDP; ainda exclui enquadramento do enlace, retransmissões fora dos
contadores e tráfego do sinalizador. O primeiro método baseado em
`candidate-pair.bytesSent` produziu valores abaixo dos bytes RTP em algumas
conexões e foi descartado da conta final.

O áudio vem do dispositivo falso, em loopback, com todos os peers no mesmo
computador. Isso demonstra o custo da malha e o fator 9 de upload, mas não
mede a qualidade de voz, os efeitos de congestionamento da internet, TURN,
nem variação por silêncio, DTX ou codec em outros navegadores. A página de
teste reproduz só uma faixa remota por vez; os 9 fluxos de envio de cada
participante continuam ativos.

## Redução de banda com 5 participantes

Execute estes dois comandos na raiz do projeto:

```sh
python3 testes/voz/medir-malha.py --participantes 5 --segundos 6 --comparar
python3 testes/voz/medir-malha.py --participantes 5 --segundos 6 --comparar --dtx
python3 testes/voz/medir-malha.py --participantes 5 --segundos 6 --comparar --dtx --ptime 40
```

Cada execução mantém 10 pares WebRTC e 20 fluxos direcionais conectados. As
fases mudam os parâmetros nas mesmas conexões: padrão, `RTCRtpSender` com
`maxBitrate=16000`, depois `12000`, e por fim quatro faixas mudas com 12 kbps.
O teste `--dtx` acrescenta `usedtx=1` no `fmtp` Opus do SDP que cada lado
recebe. O runner confere que os 10 pares receberam essa preferência.

| Cenário | Sem DTX | Com DTX | DTX e 40 ms por pacote |
| --- | ---: | ---: | ---: |
| 5 enviando, padrão | 1,303 Mbps | 1,301 Mbps | 0,999 Mbps |
| 5 enviando, 16 kbps máximos por fluxo | 0,996 Mbps | 0,998 Mbps | 0,670 Mbps |
| 5 enviando, 12 kbps máximos por fluxo | 0,944 Mbps | 0,943 Mbps | 0,598 Mbps |
| 1 enviando, 4 faixas mudas, limite 12 kbps | 0,884 Mbps | 0,274 Mbps | 0,230 Mbps |

Os resultados completos estão em `comparacao-banda-5-resultado.json`,
`comparacao-banda-5-dtx-resultado.json` e
`comparacao-banda-5-dtx-ptime40-resultado.json`. O limite de 16 kbps reduziu o custo
estimado em cerca de 24% quando todos enviavam; 12 kbps chegou a cerca de 28%.
Com quatro faixas mudas, DTX reduziu o custo em cerca de 69% em comparação
com o mesmo cenário sem DTX. Com todos enviando, DTX não trouxe economia
mensurável nesta fonte sintética.

Com DTX e pacotes de 40 ms, a taxa de pacotes RTP caiu de 50,5 para 25,6
pacotes/s por fluxo; a estimativa IP/UDP com todos enviando a 16 kbps ficou
em 0,670 Mbps, cerca de 49% abaixo do padrão. A 12 kbps ficou em 0,598
Mbps: economia adicional pequena diante da possível perda de qualidade.
Com somente uma faixa ativa, a combinação de 12 kbps, DTX e 40 ms ficou em
0,230 Mbps no total. A preferência de 40 ms foi inserida no SDP recebido e
confirmada pelo número de pacotes; pacotes mais longos podem aumentar atraso
e impacto de perda de pacotes. O laboratório não mediu qualidade percebida.

`maxBitrate` limita a codificação antes dos cabeçalhos de transporte, conforme
a [especificação WebRTC](https://www.w3.org/TR/webrtc/#dom-rtcrtpencodingparameters-maxbitrate).
O parâmetro `usedtx` do Opus é definido na [RFC 7587](https://datatracker.ietf.org/doc/html/rfc7587#section-6.1).
`a=ptime:40` expressa a preferência de duração do pacote no SDP, também
descrita na [RFC 7587](https://datatracker.ietf.org/doc/html/rfc7587#section-6.1).
Este laboratório usou faixas mudas para produzir silêncio; não avaliou DTX
com pausas naturais de fala. Tampouco avaliou inteligibilidade em 12 ou 16
kbps, outros navegadores ou o efeito de editar SDP em uma implementação real.
