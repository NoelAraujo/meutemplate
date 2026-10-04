# Plano — CRDT e histórico de versões no editor

## Objetivo

Permitir que alunos editem o mesmo documento em tempo real, continuem editando
sem conexão e sincronizem quando voltarem a se encontrar. O editor também deve
guardar versões nomeadas que possam ser consultadas e recuperadas. O documento
continua exportável em NDJSON legível e editável.

Este plano descreve a conclusão do recurso no site. A prova técnica de Yjs e a
colaboração básica já existem; consulte também
[`YJS-PROTOTIPO-CHECKLIST.md`](YJS-PROTOTIPO-CHECKLIST.md) para os detalhes e
as evidências dos testes já feitos.

## Estado atual observado

- Yjs já está vendorizado em `frontend/vendor/cola/cola.mjs`.
- `frontend/src/cola/sala.js` já monta um `Y.Doc`, usa `y-indexeddb` para
  persistir localmente e `y-webrtc` para sincronizar entre pares. O sinalizador
  só apresenta os pares; não é armazenamento durável do documento.
- O esquema compartilhado está em `frontend/src/cola/doc.ts`; o binder de
  edição incremental está em `frontend/src/cola/ponte.mjs`.
- O modo colaborativo, o gate do autosave e o undo/redo via `Y.UndoManager`
  já estão ligados ao editor. Esse undo é uma pilha de operações recentes,
  não um histórico navegável de versões.
- O checklist existente registra sincronização simultânea, reconexão depois de
  desconectar e persistência local aprovadas em navegador. A cobertura de
  todos os tipos de bloco e a validação física entre dispositivos continuam
  como limites da prova.
- Ainda não foi encontrado um recurso de interface para criar, listar,
  comparar ou restaurar versões nomeadas.

## Decisões de arquitetura

1. **Manter Yjs.** Ele já resolve a ordenação e a convergência das mudanças
   concorrentes, inclusive depois de um período offline. Não implementar um
   algoritmo CRDT próprio nem trocar por uma segunda biblioteca.
2. **Usar os adaptadores que já estão no projeto.** `y-indexeddb` mantém o
   estado e as atualizações no navegador; `y-webrtc` transmite mudanças entre
   pares. O servidor de sinalização não guarda o texto.
3. **Separar undo de histórico.** `Y.UndoManager` continua atendendo Ctrl+Z e
   Ctrl+Shift+Z. Versões nomeadas são registros duráveis e consultáveis, com
   título/data e conteúdo recuperável.
4. **Guardar versões localmente por padrão.** Cada navegador guarda suas
   versões no IndexedDB. Para levar uma versão a outro aparelho, exportar um
   arquivo. Um futuro armazenamento central pode ser adicionado sem mudar o
   formato de documento, mas não é requisito para o fluxo P2P.
5. **Preservar NDJSON legível.** NDJSON é o formato de inspeção, edição manual,
   importação e exportação. Uma cópia NDJSON contém o estado visível, mas não
   os identificadores internos, vetores de estado e histórico de operações
   Yjs necessários para mesclar duas cópias editadas independentemente como
   CRDT. A união de dois NDJSONs não é uma mesclagem segura.
6. **Separar formatos de intercâmbio.** Manter `.ndjson` como snapshot editável.
   Se for necessário transportar atualizações causais para sincronizar salas
   offline por arquivo, criar depois um pacote de colaboração versionado (por
   exemplo, `.artbook`) com update Yjs e manifesto. Não alterar silenciosamente
   o significado do NDJSON.
7. **Sem identidade obrigatória.** A versão pode registrar o nome opcional
   digitado pelo aluno ou ficar sem autor. Não associar e-mail, conta ou dado
   pessoal ao conteúdo por padrão.

## Checkpoints

Cada checkpoint só começa após o aceite do anterior. Registrar decisões,
limitações e evidências ao lado do item concluído.

### Legenda de dependências e paralelismo

- **Depende de CPx:** só pode ser implementado depois do aceite do checkpoint
  indicado.
- **Paralelo com CPx:** pode avançar ao mesmo tempo, desde que respeite o
  contrato e os limites de arquivos indicados.
- **Paralelo dentro do checkpoint:** itens com a mesma etiqueta podem ser
  trabalhados por agentes diferentes. Consolidar as alterações no documento
  depois, evitando duas pessoas editarem esta página simultaneamente.
- **Sequencial:** depende de decisão ou código produzido por outro item do
  mesmo checkpoint.

| Frente | Dependência | Trabalho que pode avançar em paralelo | Limite recomendado |
|---|---|---|---|
| A — contrato | nenhuma | CP0 metadados, gatilhos e retenção podem ser pesquisados em paralelo | cada agente propõe decisão em seção/arquivo temporário; uma pessoa consolida CP0 |
| B — armazenamento | aceite de CP0 | pesquisa do codec NDJSON e da persistência IndexedDB pode ocorrer em paralelo | não editar implementação de `sala.js` junto com outro agente |
| C — interface do histórico | contrato de API de CP1 | esboço visual/listagem pode avançar em paralelo com serviço de armazenamento | UI não cria formato próprio nem grava diretamente no IndexedDB |
| D — importação NDJSON | CP0 e codec confirmado em CP1 | validação de formato pode avançar em paralelo com CP2 | importação não altera o Y.Doc até o fluxo CP4 ser integrado |
| E — restauração | CP1 + operações de histórico CP2 | matriz de casos e mensagens da UI podem ser preparadas em paralelo | alteração do Y.Doc fica com um único responsável por vez |
| F — validação e acabamento | integração dos fluxos CP1–CP4 | matriz de teste offline e revisão de acessibilidade podem ocorrer em paralelo | resultados e checklist deste arquivo são consolidados por um responsável |

Para delegar com baixo risco de conflito, atribua cada frente a uma branch ou
worktree e peça que o agente não altere este plano; ele deve retornar proposta,
arquivos tocados e evidências. Um responsável atualiza os checkboxes e resolve
as decisões compartilhadas.

### CP0 — Fechar o contrato de versão

**Dependência:** nenhuma. **Paralelo:** pesquisa dos itens CP0.1–CP0.3; a
decisão consolidada de restauração (CP0.4–CP0.5) depende dessas propostas.

**Entrega:** especificação curta do que é uma versão e do que significa
restaurar.

- [ ] **CP0.1 — Paralelo:** definir os metadados mínimos: ID estável, data local, rótulo opcional,
  autor opcional, formato do documento e tamanho.
- [ ] **CP0.2 — Paralelo:** definir os gatilhos para salvar: ação explícita “Criar versão” e, se
  desejado, marco automático antes de importação/restauração. Evitar criar
  versão em cada tecla.
- [ ] **CP0.3 — Paralelo:** decidir retenção e remoção de versões locais, incluindo aviso de espaço.
- [ ] **CP0.4 — Depende de CP0.1–CP0.3:** definir restauração como criação de uma nova revisão baseada na versão
  antiga, sem apagar essa versão nem reescrever o passado.
- [ ] **CP0.5 — Depende de CP0.4:** definir a regra de concorrência durante restauração: exigir confirmação
  e sincronização dos pares, ou restaurar como uma cópia/ramo separado. Não
  prometer que um restore concorrente apaga alterações já feitas offline.

**Aceite:** decisões aparecem neste documento; o rótulo “versão” não é usado
como sinônimo de undo nem de backup em servidor.

### CP1 — Definir armazenamento e representação

**Dependência:** aceite de CP0. **Paralelo:** CP1.1 (inspeção do IndexedDB) e
CP1.2 (codec NDJSON/checksum) podem ser pesquisados em frentes separadas;
CP1.3–CP1.5 dependem das escolhas resultantes.

**Entrega:** módulo de histórico independente da UI, integrado ao IndexedDB da
sala.

- [ ] **CP1.1 — Paralelo:** inspecionar a versão vendorizada de `y-indexeddb` e decidir se o histórico
  usa um object store próprio na mesma base ou uma base `artbook-versoes-*`.
  Evitar escrever diretamente nas tabelas internas de updates da biblioteca.
- [ ] **CP1.2 — Paralelo:** confirmar o codec NDJSON canônico e a estratégia de checksum; registrar o formato
  recomendado sem alterar o documento Yjs.
- [ ] **CP1.3 — Depende de CP1.1–CP1.2:** guardar cada versão como snapshot completo imutável do documento em
  NDJSON canônico, com manifesto de metadados e checksum para detectar
  corrupção. Usar o codec NDJSON atual em vez de criar um segundo formato de
  conteúdo.
- [ ] **CP1.4 — Depende de CP1.1 e CP1.3:** armazenar de modo atômico: metadados e bytes do snapshot entram na mesma
  transação IndexedDB; nunca exibir uma versão cujo conteúdo não foi gravado.
- [ ] **CP1.5 — Depende de CP1.1 e CP1.3:** definir migração e versão do esquema do histórico. Falha na leitura deve
  manter o documento atual acessível e mostrar erro recuperável.
- [ ] **CP1.6 — Depende de CP1.2–CP1.5:** adicionar exportação/importação de uma versão como NDJSON. Validar o
  arquivo antes de alterar o documento e manter um backup local antes da
  importação.

**Aceite:** criar, recarregar, listar e exportar uma versão funciona sem rede;
arquivo inválido não muda o documento; nenhum endpoint recebe o conteúdo.

### CP2 — Criar, listar e comparar versões

**Dependência:** CP1.1–CP1.5 aceitos para persistência e leitura. **Paralelo:**
CP2.1 (contrato/API do serviço) pode ser preparado junto com CP2.2 (rascunho
visual); integrar UI e serviço depende do contrato fechado.

**Entrega:** tela de histórico utilizável no editor.

- [ ] **CP2.1 — Sequencial após contrato CP1:** criar serviço `frontend/src/cola/historico...` com operações para criar,
  listar, ler, renomear e excluir versões, sem acoplar IndexedDB ao componente
  visual.
- [ ] **CP2.2 — Paralelo com CP2.1:** criar ação “Criar versão” com rótulo opcional e confirmação visível de
  sucesso/erro.
- [ ] **CP2.3 — Depende do contrato CP2.1; UI pode ser feita em paralelo:** mostrar versões em ordem cronológica, indicando data, rótulo, tamanho e
  se estão neste dispositivo.
- [ ] **CP2.4 — Depende de CP1.2 e CP2.1; paralelo com CP2.2:** oferecer prévia ou comparação entre a versão escolhida e o documento
  atual. Começar com comparação legível por blocos; não alegar diff por autor
  quando o arquivo foi editado fora do site.
- [ ] **CP2.5 — Depende da integração CP2.1–CP2.4:** preservar a versão escolhida enquanto ela estiver aberta para prévia,
  mesmo que o documento atual continue recebendo updates remotos.

**Aceite:** criar duas versões com conteúdos diferentes, recarregar, abrir e
comparar; operações locais não interrompem a edição colaborativa.

### CP3 — Restaurar com segurança

**Dependência:** CP1 aceito e CP2.1–CP2.4 integrados. **Paralelo:** mensagens,
confirmações e casos de erro podem ser desenhados antes da implementação; a
mutação compartilhada do Y.Doc deve ter um único responsável.

**Entrega:** restauração explícita e recuperável.

- [ ] **CP3.1 — Depende de CP1 e CP2.1:** ao restaurar, criar automaticamente uma versão de segurança do estado
  atual antes de qualquer alteração.
- [ ] **CP3.2 — Paralelo com CP3.1 (UI):** mostrar claramente qual versão será usada e que a restauração afeta o
  documento compartilhado após sincronizar.
- [ ] **CP3.3 — Depende de CP0.4–CP0.5 e CP3.1:** aplicar o conteúdo como uma nova operação do Y.Doc usando o esquema
  compartilhado existente, sem substituir o IndexedDB ou apagar a história.
- [ ] **CP3.4 — Depende de CP0.5 e CP3.3:** se a sala estiver offline ou tiver mudanças não sincronizadas, oferecer
  abrir a versão como cópia separada; não afirmar que ela substituiu os outros
  peers.
- [ ] **CP3.5 — Depende de CP3.3:** atualizar estado local, layout, referências e figuras através dos fluxos
  existentes do editor.

**Aceite:** é possível restaurar uma versão antiga, a versão anterior continua
na lista e uma nova versão de segurança permite voltar ao estado pré-restore.
Dois peers conectados convergem para o resultado; durante desconexão, a UI
explica quando foi criada uma cópia separada.

### CP4 — Trocar NDJSON editado manualmente

**Dependência:** CP0 aceito e codec/conversor de CP1 confirmado. **Paralelo:**
CP4.1–CP4.3 podem ser implementados como preparação/validação sem gravar no
Y.Doc; integração e opções da UI (CP4.4–CP4.5) dependem desse contrato.

**Entrega:** fluxo explícito de abrir/importar um NDJSON alterado fora do site.

- [ ] **CP4.1 — Base:** tratar importação de NDJSON como novo conteúdo/snapshot, nunca como
  atualização CRDT com merge automático.
- [ ] **CP4.2 — Paralelo com CP4.3 (UI):** apresentar opções distintas: substituir o documento após criar versão de
  segurança; abrir como projeto/cópia; ou cancelar. Rejeitar a opção “mesclar”
  enquanto não existir um formato com identidade causal.
- [ ] **CP4.3 — Paralelo com CP4.2 (validação pura):** validar sintaxe, versão do formato, IDs de bloco duplicados, referências
  e limites de tamanho antes de modificar o Y.Doc.
- [ ] **CP4.4 — Depende de CP4.1–CP4.3:** depois da confirmação, converter para o modelo compartilhado pelo
  conversor existente, atribuindo IDs seguros para blocos sem ID e tratando
  referências a figuras ausentes.
- [ ] **CP4.5 — Depende do fluxo CP4.4:** documentar que enviar o NDJSON a um colega é ótimo para revisão e cópia,
  mas a edição dos dois arquivos em paralelo exige importar como revisões ou
  usar a sala CRDT.

**Aceite:** um arquivo válido é aberto conforme a opção escolhida; arquivo
malformado não altera projeto; não há merge silencioso de dois snapshots.

### CP5 — Cobrir offline, conflitos e durabilidade

**Dependência:** CP1–CP4 integrados. **Paralelo:** preparar os cenários A/B,
matriz de tipos de bloco e casos de armazenamento pode ser dividido; execução
final e consolidação das evidências dependem da mesma versão integrada.

**Entrega:** comportamento previsível ao trabalhar durante vários dias sem
conexão.

- [ ] **CP5.1 — Paralelo (cenário A):** verificar fluxo A: sincronizar, ambos ficam offline, editam partes
  diferentes, reconectam e convergem para o mesmo estado.
- [ ] **CP5.2 — Paralelo (cenário B):** verificar fluxo B: ambos editam o mesmo trecho offline; Yjs converge de
  forma determinística e a UI deixa claro que o resultado pode requerer revisão
  humana.
- [ ] **CP5.3 — Paralelo com CP5.1–CP5.2:** verificar que updates locais persistem após recarga/fechamento e que a
  reconexão envia os deltas pendentes, sem gravar snapshot antigo sobre o
  remoto.
- [ ] **CP5.4 — Paralelo (matriz de conteúdo):** validar todos os tipos de bloco suportados, operações estruturais,
  imagens e atualização de esquema/formato.
- [ ] **CP5.5 — Paralelo (falhas):** simular armazenamento indisponível/cheio e atualização incompatível;
  mostrar erro e preservar exportação do que ainda puder ser lido.
- [ ] **CP5.6 — Depende dos contratos CP1 e CP4:** definir cópia de segurança exportável: NDJSON preserva o estado visível;
  pacote `.artbook` (se adotado) preserva também dados CRDT necessários para
  continuar a colaboração entre instalações.

**Aceite:** evidência reproduzível em dois perfis de navegador; ambos terminam
com o mesmo conteúdo e a UI não declara sincronizado até confirmar a troca de
updates. Documentar o limite de disponibilidade: sem servidor durável, um
dispositivo novo precisa receber uma cópia de um peer ou de um arquivo.

### CP6 — Acabamento, migração e lançamento

**Dependência:** CP1–CP5 aceitos. **Paralelo:** acessibilidade, documentação
de ajuda e preparação do teste físico podem avançar em paralelo; integração
final e aceite de lançamento dependem de todas as frentes.

**Entrega:** recurso integrado ao editor Svelte e documentado para alunos.

- [ ] **CP6.1 — Integração:** conectar os comandos da UI ao motor/editor atual, evitando estado paralelo
  no componente Svelte e no motor Vanilla.
- [ ] **CP6.2 — Paralelo (revisão UI):** garantir foco, caret, seleção, composição IME, atalhos e acessibilidade
  nos diálogos do histórico.
- [ ] **CP6.3 — Depende de CP6.1:** garantir que modo local e colaborativo mostram as mesmas versões locais e
  que sair/entrar da sala não recarrega snapshot obsoleto.
- [ ] **CP6.4 — Depende de CP1.5 e CP6.1:** acrescentar migração e compatibilidade de formato para o histórico,
  mantendo importação/exportação NDJSON existente.
- [ ] **CP6.5 — Paralelo (documentação):** atualizar README/ajuda do editor com passos para criar versão, recuperar,
  exportar e compartilhar; explicar em linguagem simples a diferença entre
  sala sincronizada e arquivo NDJSON.
- [ ] **CP6.6 — Depende de CP6.1–CP6.5; validação final:** fazer validação manual em dois dispositivos físicos e registrar
  limitações de NAT/conectividade do transporte P2P.

**Aceite:** aluno consegue trabalhar, reconectar, consultar uma versão,
restaurar ou exportar sem precisar conhecer Yjs/CRDT; nenhuma versão depende
de conta ou armazenamento central.

## Fora do escopo inicial

- Criptografia de arquivos ou senhas para abrir versões.
- Histórico central, login, permissões por usuário ou autoria garantida.
- Merge automático entre dois `.ndjson` editados manualmente.
- Histórico textual detalhado atribuído a cada aluno. A presença/identidade
  temporária da sala não é uma identidade de autoria durável.
- Retenção ilimitada. O navegador pode remover dados locais e tem cotas; versões
  importantes devem poder ser exportadas.

## Bibliotecas e referências

- **Yjs (`yjs`)**: já usado para o CRDT e para `Y.UndoManager`. APIs de update
  podem apoiar um futuro pacote portátil; `Y.UndoManager` não substitui o
  histórico nomeado.
- **`y-indexeddb`**: já usado para persistir o documento CRDT no navegador.
- **`y-webrtc`**: já usado para sincronizar peers, com o sinalizador atual sem
  persistência.
- **IndexedDB nativo**: usar para registros de versões se a biblioteca Yjs não
  oferecer uma API pública adequada. Não adicionar outra camada de banco sem
  necessidade.
- [Yjs — Document Updates](https://docs.yjs.dev/api/document-updates)
- [Yjs — UndoManager](https://docs.yjs.dev/api/undo-manager)
- [y-indexeddb](https://docs.yjs.dev/ecosystem/database-provider/y-indexeddb)
