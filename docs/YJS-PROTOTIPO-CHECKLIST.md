# Protótipo — edição colaborativa sem armazenamento central (Yjs)

## Contexto para o próximo agente

Quero que este editor ofereça uma experiência próxima à do Google Docs: abrir o
mesmo projeto em PCs diferentes, ver alterações rapidamente e conseguir editar
ao mesmo tempo sem sobrescrever o trabalho do outro. **Não quero depender de
um servidor que guarde o documento ou as figuras.** Um serviço de sinalização
WebSocket, sem persistência, é aceitável para os PCs se encontrarem. Os dados
duráveis devem ficar nos próprios PCs. Este documento pede **um protótipo para
validar Yjs**, não a migração completa do editor.

O editor atual usa `src/state.js` para manter `doc.blocks` e salvar um snapshot
em `localStorage`; `src/ui/persistencia.mjs` também salva `projeto.json` pelo
`servidor/serve.py`. O texto é editado na folha em `src/editar.js`, convertido
de volta para marcação e paginado por `src/app.js` e `src/paginar.js`. Figuras
guardam um caminho `imagens/<nome>`; o upload atual passa por `src/app.js` e
`servidor/serve.py`. Essas rotas não devem virar a fonte de verdade da sala
colaborativa. Evite que o autosave de snapshots sobrescreva alterações remotas.

## Desenho proposto

- Um `Y.Doc` por projeto/sala. Ordem dos blocos em estrutura compartilhada;
  texto editável em `Y.Text`, com IDs estáveis para os blocos. Transmitir
  alterações incrementais, nunca o `projeto.json` inteiro a cada tecla.
- `y-indexeddb` guarda a cópia do documento em cada navegador. `y-webrtc`
  conecta os participantes; um servidor de sinalização apenas ajuda a formar
  a conexão, sem persistir conteúdo. O site ainda pode ser servido por HTTP.
- A paginação e o HTML continuam locais em cada PC. Presença e cursores são
  estados temporários; o conteúdo do documento é persistido localmente.
- Figuras não entram como bytes no `Y.Doc`: ele guarda hash, nome/tipo e
  referência. Cada PC solicita o arquivo ausente a um par conectado, confere
  o hash e o salva em armazenamento local. A prévia pode usar uma URL de objeto;
  a exportação precisa continuar capaz de montar `imagens/<nome>`.

**Limite inevitável:** sem cópia central, um PC novo só recebe o projeto quando
algum PC que já o possui estiver online. Se todos perderem suas cópias locais,
não haverá de onde recuperar o projeto. Armazenamento do navegador também não
substitui um backup exportável.

## Checklist de implementação do protótipo

### 1. Prova isolada de sincronização

- [ ] Criar uma página ou modo experimental separado, sem alterar o fluxo
      padrão de projetos; indicar claramente que é um protótipo.
- [ ] Criar e entrar numa sala por identificador compartilhável; permitir
      configurar o endereço do servidor de sinalização.
- [ ] Usar `Y.Doc` + `y-webrtc` + `y-indexeddb` para um parágrafo de teste.
- [ ] Mostrar estados úteis: conexão, pares conectados e cópia local carregada.
- [ ] Abrir a sala em dois perfis de navegador isolados e depois em dois PCs;
      digitar nos dois ao mesmo tempo e confirmar que o texto converge.
- [ ] Desconectar um PC, editar em ambos, reconectar e confirmar que ambas as
      alterações aparecem. Recarregar as páginas e repetir.

### 2. Prova dentro do editor real

- [ ] Adaptar **um bloco Parágrafo** existente para que suas edições locais
      alterem `Y.Text` e alterações remotas apareçam na folha.
- [ ] Preservar seleção e cursor durante atualização remota e repaginação;
      evitar reconstruir o campo que está recebendo digitação a cada tecla.
- [ ] Distinguir a origem local da remota para não reenviar a mesma alteração
      em ciclo nem criar entradas indevidas no histórico de desfazer.
- [ ] Impedir, somente no modo colaborativo, que `localStorage`, autosave do
      projeto ou `PUT /api/projetos/...` substituam o documento compartilhado.
- [ ] Validar inserção e reordenação concorrente de dois blocos simples,
      mantendo IDs estáveis e a mesma ordem após reconexão.

### 3. Prova de figura sob demanda

- [ ] Guardar no documento compartilhado apenas a referência por hash e os
      metadados da figura; manter o arquivo fora do `Y.Doc`.
- [ ] Fazer um PC adicionar uma imagem e o outro pedir seus bytes ao par que
      a possui. Transferir em partes, com progresso e limite de memória.
- [ ] Conferir tamanho/hash no destino antes de exibir; guardar a imagem
      localmente para não transferi-la de novo após recarregar a página.
- [ ] Mostrar um estado de “imagem aguardando transferência” quando o par
      detentor estiver offline; verificar a prévia e a exportação após receber.
- [ ] Confirmar que o servidor de sinalização não recebe nem guarda o arquivo.

### 4. Verificação e relatório

- [ ] Registrar passos reproduzíveis para testar em dois PCs na mesma rede e
      em redes diferentes; anotar quando a conexão direta exigir relay TURN.
- [ ] Testar edições simultâneas, reconexão, recarga, fechamento de um PC e
      imagem que existe inicialmente em apenas um PC.
- [ ] Demonstrar que nenhum endpoint de persistência do servidor recebeu o
      documento ou os bytes da figura durante o teste colaborativo.
- [ ] Relatar o que funcionou, o que falhou, limitações de rede/armazenamento e
      o esforço estimado para integrar todos os tipos de bloco.

## Critério para considerar o protótipo validado

Dois PCs conseguem editar simultaneamente o mesmo parágrafo, ficar offline e
reconciliar as alterações ao voltar; inserem/reordenam blocos sem perder dados;
uma figura criada em um PC aparece no outro por transferência sob demanda; cada
PC recupera sua cópia local após recarregar. O servidor de sinalização não
persiste documento nem imagem. Se algum desses itens falhar, registrar a falha
antes de ampliar a integração.

## Fora do escopo desta prova

Migração de todos os tipos de bloco, contas de usuário, permissões, histórico
visual de revisões, cursores coloridos, colaboração com muitos participantes e
garantia de acesso ao projeto quando nenhum PC detentor estiver online.

## Referências técnicas

- [Yjs: atualizações e sincronização](https://docs.yjs.dev/api/document-updates)
- [y-webrtc: conexão entre pares e sinalização](https://github.com/yjs/y-webrtc)
- [y-indexeddb: persistência local](https://docs.yjs.dev/ecosystem/database-provider/y-indexeddb)
- [Yjs: posições relativas para cursores](https://docs.yjs.dev/api/relative-positions)
- [MDN: canais de dados WebRTC](https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API/Using_data_channels)
