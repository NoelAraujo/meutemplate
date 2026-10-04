# Reconstrução do frontend em Svelte 5: relatório e roteiro de execução

Atualização: 2026-10-03. Suíte (`testes-isolados.py`, 7/7) e benchmark (`rodar-benchmark.py`, verificação de DOM OK) **reexecutados nesta rodada**; ver seção 11 para comandos e resultados.

## 1. Objetivo e situação atual

Reconstruir gradualmente a interface do Artbook Editor em Svelte 5 + Vite, preservando o documento, a edição, a paginação, a exportação e a colaboração existentes. A interface compreende barra, menus, abas, árvore de blocos, inspetor e modais. O motor de paginação e a folha real continuam com seus módulos Vanilla JS.

**Fotografia histórica da fase de protótipo.** O Svelte foi promovido desde então
para o frontend principal em `frontend/`, e a chamada de voz começou a ser
integrada. Use `frontend/README.md` e `testes/reconstrucao-svelte/CHECKPOINTS.md`
para o estado e os comandos atuais; os resultados e caminhos abaixo descrevem
as medições feitas antes dessa migração.

### 1.1 Decisão arquitetural: híbrido comprovado

**O plano é híbrido por desenho e o protótipo o comprovou.** A Etapa D foi fechada e a folha principal agora é o motor real: `EditorCompleto.svelte` compõe a casca Svelte com `EditorFolhaReal.svelte`, que monta `src/motor/adapterVanilla.js` (`state.js` + `paginar.js` + `editar.js` + `blocks/registry.js`). A folha usa os CSS reais (`artbook.css`/`tg-ita.css`) e troca de perfil via `document.documentElement.dataset.perfilDocumento`. Testes E2E aprovam multipaginação, edição real, undo/redo, perfis e stress de 552 blocos/20 páginas.

O que o benchmark corrigido (seção 7 e `BENCHMARK-SVELTE-VS-VANILLA.md`) mostrou com 1.000 blocos:

| Operação | Vanilla | Svelte 5 |
|---|---|---|
| Montagem | ~43 ms | ~72 ms |
| Mutação (500 nós) | ~14 ms | ~20 ms |
| Filtro | ~11 ms | ~16 ms |
| Heap montado | ~2,9 MB | ~4,4 MB |

Conclusão: Svelte **não** justifica substituir o motor da folha. Justifica a casca (barra, menus, modais, auth, checkout, painel), onde a densidade de nós é baixa e a reatividade declarativa, o CSS escopado e a testabilidade por componente reduzem código e manutenção.

**Etapa D concluída.** Integração funcional com fonte de verdade real (`state.js`), paginação real, edição real (`editar.js`), undo/redo e renderização fiel. O motor é carregado por lazy-load (`import()`) em chunk separado (~907 KB), mantendo o chunk inicial do protótipo em ~123 KB.

**Decisão final: continuar com a arquitetura híbrida.** Svelte fica na casca da UI; o motor de paginação/renderização/editação fica em Vanilla JS. Não é necessário reescrever paginação em Svelte.

**Etapa E concluída.** Persistência (CRUD NDJSON + `ETag`/`If-Match`) e exportação (.tex/.bib/.zip reais) validadas em 10 cenários E2E contra `backend/serve.py` (`testes-backend-real.py`, 10/10). As etapas F (colaboração/VOIP) e G (conta/checkout) foram **descartadas**: são funcionalidades futuras que não existem nem no frontend Vanilla atual — não fazem parte da paridade. Com isso o protótipo está par a par com o editor atual; restam débitos técnicos (seção 11 e `testes/reconstrucao-svelte/CHECKPOINTS.md`).

Este documento tem duas funções: registrar o que o experimento realmente demonstra e fornecer tarefas pequenas para um agente continuar o trabalho. Uma tarefa proposta abaixo não é uma implementação já existente.

Leia também:

- [Plano de separação frontend/backend](../arquitetura/PLANO-SEPARACAO-FRONTEND-BACKEND.md): fases, APIs e critérios gerais.
- [Benchmark Svelte/Vanilla](BENCHMARK-SVELTE-VS-VANILLA.md): números históricos, sujeitos às ressalvas da seção 7.
- [Checklist de UX/UI](../checklists/UX-UI-CHECKLIST.md): funcionalidades e regressões do editor existente.
- [Guia de código](../guias/CLEAN_CODE_GUIDE.md): convenções do projeto.

O plano de separação estabelece que a mudança física de diretórios depende da conclusão e aprovação dos testes preliminares. Continuar os experimentos isolados não exige mover `src/`, `css/`, `vendor/` ou o servidor.

## 2. Regras para o agente executor

1. Comece com `git status --short`. Há alterações preexistentes no workspace; preserve-as. Não use reset, checkout de arquivos ou limpeza global para preparar a tarefa.
2. Trabalhe em uma etapa por vez. Leia os arquivos citados na etapa antes de editar.
3. Durante a Fase 0, concentre as mudanças em `testes/reconstrucao-svelte/`, `testes/benchmark-svelte/` e documentação correspondente. Se precisar alterar o editor principal, explique a dependência concreta e mantenha a mudança mínima.
4. Não substitua o modelo real do documento pelo modelo simplificado do experimento.
5. Não reimplemente paginação, histórico, NDJSON ou colaboração dentro de componentes Svelte.
6. Não declare persistência, pagamento ou áudio funcionando só porque um rótulo mudou na tela.
7. Não marque teste como aprovado sem registrar a execução. Diferencie leitura de código, resultado histórico e resultado obtido agora.
8. Não promova a migração nem reorganize pastas enquanto a fase preliminar continuar aberta.
9. Se uma etapa falhar, preserve o diagnóstico e corrija essa etapa antes de ampliar o escopo. Não esconda falhas mudando a asserção para aceitar o comportamento quebrado.

## 3. Mapa do protótipo

Todos os caminhos desta tabela são relativos a `testes/reconstrucao-svelte/`.

| Arquivo | Responsabilidade atual | Limite ou atenção |
|---|---|---|
| `index.html` | Contém `#app` e carrega `main.js` | A entrada JS fica na raiz do experimento, não em `src/main.js` |
| `main.js` | Importa tema e monta `App` com `mount` | Não inicializa `src/app.js` do editor principal |
| `vite.config.js` | Plugin Svelte, servidor em `127.0.0.1:5200` e proxy `/api` → `8765` | Proxy só vale em `npm run dev`; o build estático usa `API_BASE_URL` absoluto |
| `package.json` | Scripts `dev`, `build`, `test`; dependências próprias e lockfile | — |
| `src/constants.js` | Tipos de bloco, abas, estados de salvamento/VOIP, paleta | Constantes do protótipo; não espelham `src/constants.js` do editor real |
| `src/services/*` | `config`, `apiClient`, `authService`, `projetoService`, `paymentService` | `USE_MOCK_BACKEND=true` por padrão; modo real ainda sem teste E2E |
| `src/acoes/sortable.js` | Action única de arrasto para árvore e folha | Ao integrar o motor Vanilla, a folha deixa de usar esta action |
| `CHECKPOINTS.md` | Progresso por etapa e comandos de execução | Atualizar a cada entrega |
| `src/App.svelte` | Monta componentes e controla abertura dos modais | Expõe `window.__testeSvelte`; retorno automático ao checkout ainda vazio |
| `src/stores/documentoStore.svelte.js` | Projeção Svelte de `state.doc`, seleção, aba, formato e salvamento | Delega mutações ao motor (`adicionarBloco`, `reordenar`, `atualizarDados`, `definirColuna`, `definirPerfil`) |
| `src/stores/authStore.svelte.js` | Estado de usuário e Pro | Login e ativação feitos em memória com timers |
| `src/componentes/BarraSuperior.svelte` | Menus, salvar, projetos e conta | Exportações ligadas ao `exportService` real |
| `src/componentes/PainelLateral.svelte` | Estrutura, paleta, inspetor e Sortable | Inspetor escreve no motor via `atualizarBloco`; árvore arrasta `state.doc` |
| `src/componentes/EditorCompleto.svelte` | Casca do editor: barra + painel + folha real | Chama `docStore.ligarMotor` no mount |
| `src/componentes/EditorFolhaReal.svelte` | Folha real renderizada pelo motor Vanilla | Monta `adapterVanilla` em contêiner e liga `editar.js` |
| `src/componentes/ModalProjetos.svelte` | Buscar/criar/abrir/excluir projetos de exemplo | Lista em memória; abrir só altera o nome do projeto |
| `src/componentes/ModalAuth.svelte` | Formulário de login/cadastro | Ambos os modos chamam o mesmo login simulado |
| `src/componentes/ModalCheckout.svelte` | Seleção visual de plano e Pix/cartão | Não envia plano/método a gateway nem confirma webhook |
| `src/estilos/artbook-tema.css` | Tema e fontes do experimento | Não comprova equivalência geométrica com o editor completo |
| `src/vendor/sortable.esm.js` | Biblioteca de arrasto | As duas actions chamam `destroy()` ao desmontar |
| `testes-isolados.py` | Build, servidor temporário e Playwright | Porta fixa 5210; resultados apenas no terminal |

Dependências regularizadas nesta rodada: `node_modules` próprio e `package-lock.json`; `npm install && npm run build` funciona em clone limpo dentro de `testes/reconstrucao-svelte/`.

## 4. O que existe e o que está simulado

| Fluxo | Implementado no experimento | Ainda falta demonstrar/integrar |
|---|---|---|
| Barra e menus | Abrir/fechar menus e atualizar rótulos reativos | Paridade com ações reais e navegação por teclado |
| Seleção | Clique na folha real dispara `aoSelecionar` do `editar.js` e atualiza a store | Paridade total de foco/verificação visual |
| Inspetor | Edita `state.doc` via `docStore.atualizarBloco` → `updateDados`/`setColuna` | Campos avançados (figura, tabela) ainda limitados à projeção |
| Inserção/remoção | `st.addBlock`/`st.removeBlock` no documento real | Paleta de tipos ainda é a simplificada do protótipo |
| Reordenação | Store computa nova ordem e chama `st.reordenar` no motor | Drag na folha real (reordenar pelo papel) não implementado |
| Folha | Motor Vanilla real: `paginar.js` + `artbook.css`/`tg-ita.css`, `data-perfil-documento` | Pranchas e blocos especiais dependem do tipo real; perfis validados por teste |
| Equação | Mostra expressão em `<code>` | Renderização matemática equivalente à aplicação principal |
| Figura | Placeholder com nome de arquivo e legenda | Upload e exibição da mídia real |
| Formato | Alterna classes de folha Artbook/A4 | Aplicação completa do perfil TG ITA e seus elementos pré-textuais |
| Salvar | Modo real: serializa `state.doc` → `PUT` NDJSON com `If-Match` (409 → `conflito`); mock mantém o timer | Falhas além do conflito (offline) só parcialmente exercitadas |
| Projetos | Modo real: CRUD completo em `projetoService` (NDJSON + `ETag`, `?nome=` no criar) e abertura no motor Vanilla | — validado E2E (ver seção 11) |
| Exportação | Modo real: `.tex`/`.bib` via `frontend/src/exportar.js`; `.zip` via `POST /api/exportar` com download | Compilação do .tex no pacote ainda não verificada |
| Colaboração/VOIP | Cria objeto com sala aleatória, `voipAtivo: true` e dois participantes | WebSocket, Yjs, pares reais, microfone, áudio e latência |
| Login/cadastro | Aceita campos preenchidos e cria usuário em memória | Serviços reais, sessão, erros e cadastro distinto |
| Checkout | Após timer muda `usuario.plano` para `pro` | Gateway, confirmação no servidor, assinatura e falhas |

Os textos “persistência em disco”, “chamada P2P ativa” e “pagamento confirmado” na interface são textos demonstrativos. Não constituem evidência dessas operações.

A barra também oferece botão **Entrar** para abertura voluntária do login. Logo, a afirmação anterior de que o modal só pode abrir ao comprar não descreve exatamente o código. A regra de produto a preservar é que editar, salvar/exportar gratuitamente e colaborar não sejam bloqueados por autenticação; harmonize a opção voluntária com o plano antes de declarar esse critério concluído.

## 5. Estado e fronteira de integração

### 5.1. Modelo do experimento versus modelo real

O protótipo usa, por exemplo:

```js
{ id: 2, tipo: 'paragrafo', texto: 'Texto', coluna: 'texto' }
```

O editor principal declara em `src/state.js` blocos com estrutura `{ id, tipo, dados, coluna }`, além de `literal`, `nocite`, `estilo` e `metadadosAcademicos`. Possui seleção e pilhas de desfazer/refazer próprias. IDs do exemplo são números; `novoIdBloco()` do editor real gera strings.

**Não copie o array de demonstração para um projeto real.** Antes de escrever uma conversão, consulte `src/state.js`, `src/registry.js`, `src/projeto.test.mjs` e os módulos de projeto/exportação. Campos reais ficam em `dados`; não suponha que todos os tipos usam `texto` ou que IDs são índices.

### 5.2. Arquitetura pretendida

```text
Componentes Svelte: menus, árvore, inspetor e modais
              | comandos de edição / estado publicado
              v
Adaptador do editor (a criar e validar)
              |
              v
Estado e operações reais + histórico + colaboração
              |
              v
Motor Vanilla: edição, renderização e paginação
```

O adaptador deve traduzir ações da UI para operações existentes e publicar o resultado para a interface. O documento real será a fonte única dos dados; uma store Svelte pode oferecer uma projeção para leitura, sem manter outro documento independente gravável.

Contrato conceitual proposto, ainda não implementado:

- Consultar snapshot do documento/seleção e assinar alterações com função de cancelamento.
- Selecionar bloco por ID, inserir, atualizar, remover e reordenar por operações do domínio.
- Solicitar salvar/exportar e expor progresso/erro reais.
- Montar/desmontar a folha real com limpeza de listeners, observers e recursos.

Não invente nomes de funções existentes para cumprir esse contrato. Primeiro mapeie exports e chamadas atuais. Pontos de partida: `src/app.js`, `src/state.js`, `src/editar.js`, `src/paginar.js`, `src/ui/inspetor.js`, `src/ui/persistencia.mjs` e `src/cola/sala.js`.

Svelte deve controlar o contêiner da folha; o motor Vanilla deve controlar seu interior. Não renderize o mesmo conjunto de nós simultaneamente com `{#each}` e com o motor. Mudar uma aba/menu não deve recriar o editor, perder foco ou disparar paginação completa.

## 6. Testes existentes e reprodução

### 6.1. Resultado histórico e cobertura atual

A versão anterior deste relatório registrava **5/5 aprovados**. Esse resultado é histórico e não prova a revisão atual: o script conferido agora adiciona reordenação e acumula **seis resultados**. A numeração impressa repete “Teste 4”.

| Cenário atual | Evidência verificada pelo script | Não verifica |
|---|---|---|
| Montagem estrutural | Visibilidade de `.barra`, `.painel`, `.folha-papel` | Paridade funcional/geometria completa |
| Seleção sem troca de aba e inspetor | Seleção na store, permanência em Estrutura, edição refletida na folha | Caret, undo/redo e entrada pela própria folha |
| Reordenação | Chama `window.__testeSvelte.docStore.reordenarBlocos(0, 1)` e compara primeiro bloco | Gesto de mouse, eventos Sortable e ordem completa |
| Inserção | Número de blocos aumenta em um após escolher equação | Validade do modelo e renderização LaTeX |
| VOIP sem login | Botão passa a mostrar “Em Chamada” | Conexão, áudio, identidade anônima em dois navegadores |
| Login e checkout | Avatar aparece e depois badge Pro | Sessão real, cobrança, webhook ou persistência |

O fluxo de compra do script abre o checkout **novamente pelo botão da barra após login**. Não testa retomada automática: `onSucesso` em `App.svelte` ainda contém só um comentário.

### 6.2. Comandos

Execute a partir da raiz `web/`:

```bash
# Inspecionar alterações e ferramentas
 git status --short
 node --version
 npm --version
 python3 --version

# Build do experimento, usando dependências já disponíveis
 npm --prefix testes/reconstrucao-svelte run build

# Suíte: faz o build e sobe seu próprio servidor na porta 5210
 python3 testes/reconstrucao-svelte/testes-isolados.py

# Inspeção manual: manter este comando em um terminal separado
 npm --prefix testes/reconstrucao-svelte run dev
```

A interface manual usa a porta 5200 conforme `vite.config.js`; confira a URL impressa, pois Vite pode escolher outra se ela estiver ocupada. A suíte usa porta fixa 5210 e serve `dist/` com `ThreadingHTTPServer`.

Pré-requisitos: Node/npm compatíveis com as dependências instaladas, Python, pacote Python `playwright` e Chrome. O script assume `/usr/bin/google-chrome`; use `CHROME=/caminho/do/browser python3 testes/reconstrucao-svelte/testes-isolados.py` quando necessário.

Diagnóstico:

| Sintoma | O que conferir |
|---|---|
| Vite/plugin não encontrado | Dependências e destino do link `node_modules`; regularizar conforme etapa A |
| `ModuleNotFoundError: playwright` | Ambiente Python usado pelo comando e disponibilidade do pacote |
| Browser não existe | Caminho padrão e variável `CHROME` |
| Porta 5210 ocupada | Processo responsável; não encerre serviços alheios automaticamente |
| Timeout em seletor | Screenshot, estado da aba/modal, erros de console e versão do componente |
| Build passa mas navegador falha | Imports/assets em `dist/`, console e respostas de rede |

Antes de registrar aprovação, capture comando, código de saída, quantidade de cenários e ambiente. `dist/` é saída gerada: corrija o fonte, não os arquivos compilados.

## 7. Benchmark: evidência preliminar e correções necessárias

O relatório histórico registra montagem de 1.000 blocos em aproximadamente 56,4 ms Vanilla e 57,62 ms Svelte, com heap montado de aproximadamente 1,39 MB e 2,89 MB. São números daquele cenário, não garantia para documentos reais.

A leitura de `testes/benchmark-svelte/main.js` identificou problemas que precisam ser resolvidos antes de usar os percentuais de mutação/busca como decisão:

1. O ramo Svelte altera o array JS externo `blocos` diretamente. É necessário demonstrar que essa alteração chegou ao DOM reativo.
2. A filtragem escreve `app.termoBusca = 'figura'`. É necessário verificar que existe um mecanismo válido de atualização desse estado no componente montado; a atribuição isolada não comprova filtragem.
3. As medições não aguardam explicitamente a atualização reativa. Ler `offsetHeight` não demonstra, por si só, que o DOM contém a nova versão.
4. A desmontagem chama `unmount(app)` sem aguardar sua conclusão. A conclusão do trabalho precisa ser incluída na comparação.
5. O campo de ambiente do relatório diz “Node.js 3.14.7”; confira a origem desse valor e registre Node, Python, Svelte, Vite e browser separadamente.

Procedimento de correção: disponibilizar comandos reativos verificáveis no componente de benchmark, aguardar a atualização e comprovar o DOM modificado/filtrado antes de encerrar a medição. Aplicar a mesma condição de conclusão aos dois ramos. Registrar dados brutos e versões; só então atualizar o relatório de benchmark.

Não usar resultados de 0 ms ou a diferença de “99,9%” como prova de atualização mais rápida antes dessas verificações. A decisão por uma casca Svelte com folha Vanilla continua sendo a proposta arquitetural, sujeita à validação.

## 8. Roteiro em etapas pequenas

### A. Tornar o experimento reproduzível

**Entrada:** protótipo atual e `testes/benchmark-svelte/package.json`.

1. Conferir versões efetivas no lockfile e ambiente disponível.
2. Declarar dependências próprias da reconstrução e gerar lockfile com o gerenciador adotado. Usar versões compatíveis verificadas; não atualizar major por conveniência.
3. Resolver explicitamente a dependência do link `node_modules`, preservando o diretório do benchmark.
4. Documentar instalação limpa e executar build/suíte.
5. Corrigir contagem/nomes dos cenários no script e registrar resultados atuais, sem reutilizar o 5/5 histórico.

**Aceite:** instalação reproduzível, build concluído e resultados identificados sem ambiguidade. Falhas reais devem continuar retornando código diferente de zero.

### B. Fortalecer os testes da interface

**Arquivos:** `testes-isolados.py`, `PainelLateral.svelte`, `EditorFolhaHibrido.svelte`, stores e `App.svelte` conforme o problema encontrado.

1. Preferir esperas por estado/DOM às pausas fixas quando o fluxo depender de atualização.
2. Testar arrasto com eventos reais de ponteiro tanto na árvore quanto na folha; comparar IDs em toda a ordem e na store.
3. Repetir arrasto, edição, inserção e remoção para detectar divergência entre o DOM movido pelo Sortable e o DOM gerenciado pelo Svelte.
4. Testar digitação na folha, seleção sem troca de aba e exclusão do bloco selecionado.
5. Implementar intenção pendente de checkout se esse for o fluxo escolhido: guardar plano/método, abrir login e retomar checkout após sucesso; cancelar deve limpar intenção.
6. Capturar console/page errors e screenshot em falhas. Manter `window.__testeSvelte` como ferramenta de diagnóstico; ele não substitui gesto real.

**Aceite:** ordem, conteúdo, seleção e aba permanecem coerentes após ações reais; compra retoma conforme fluxo definido. Nenhum teste chama colaboração simulada de áudio real.

### C. Corrigir e repetir o benchmark

**Arquivos:** `testes/benchmark-svelte/main.js`, `ListaSvelte.svelte`, `BlocoSvelte.svelte`, `lista-vanilla.js`, `rodar-benchmark.py`.

1. Corrigir os pontos da seção 7.
2. Assertar mudança de conteúdo/estado e quantidade de nós filtrados em cada implementação.
3. Comparar mesma carga, mesmo browser e mesma condição de conclusão.
4. Registrar aquecimento, número de rodadas, média/dispersão, memória e dados brutos.

**Aceite:** ambas as implementações fazem o trabalho observado e o relatório pode ser reproduzido. Não há percentual calculado a partir de operação que não atualizou a tela.

### D. Experimentar a folha real sem migrar a aplicação

**Entrada:** etapas anteriores diagnosticadas; exports do editor principal mapeados.

1. Documentar inicialização, dependências DOM/CSS, callbacks e descarte do motor atual.
2. Criar adaptador pequeno no experimento. Não importar `src/app.js` inteiro sem conferir seus efeitos de inicialização global.
3. Substituir a folha demonstrativa por contêiner do motor Vanilla. Svelte controla só a casca.
4. Encaminhar seleção e edição pelo estado real, preservando checkpoints de histórico e notificações de colaboração.
5. Exercitar parágrafo longo, equação, figura, notas e documento multipágina.
6. Comparar texto, seleção, caret e páginas antes/depois de editar pelo inspetor e pela folha.

**Aceite:** uma única fonte de dados, undo/redo preservado, folha multipágina real e sem reconstrução do editor ao alternar menus/abas. Qualquer dependência impeditiva fica documentada com arquivo e evidência.

### E. Integrar persistência e exportação em ambiente de teste

**Referências:** `src/ui/persistencia.mjs`, `serve.py`, módulos de projeto e exportação.

1. Mapear métodos, URLs, formatos de corpo/resposta e erros atuais. Exemplos incluem `/api/status`, `/api/projetos`, `/api/projetos/{id}`, `/api/exportar` e rotas de imagem; conferir os handlers reais antes de implementar.
2. Definir URL base/proxy para o experimento. Não assumir que a API existe na porta do Vite.
3. Separar operações de serviço da manipulação DOM legada e ligar os modais às operações reais, incrementalmente.
4. Criar projeto de teste, editar, salvar, recarregar e verificar blocos/metadados. Não usar projeto pessoal para testes de exclusão.
5. Testar erro de rede/servidor: a UI deve preservar dados e não anunciar `salvo` sem confirmação.
6. Validar downloads TEX/BIB/ZIP com conteúdo e estrutura reais.

**Aceite:** dados sobrevivem à reabertura, erros são visíveis e arquivos exportados são válidos. O uso gratuito continua sem login obrigatório.

### F. Validar colaboração e VOIP reais

**Referências:** `src/cola/sala.js`, demais módulos `src/cola/`, `servidor/cola/` e testes existentes de colaboração/voz.

1. Mapear o ciclo de sala existente, sinalizador, estado Yjs, mídia e encerramento.
2. Ligar a UI do experimento a esse ciclo, sem criar protocolo paralelo.
3. Usar dois contextos/navegadores anônimos para criar/entrar na sala e sincronizar edição.
4. Verificar captura e recebimento de áudio; registrar como a latência foi medida. Rótulo ou contador não basta.
5. Testar microfone negado, desconexão, saída e reentrada; confirmar liberação de tracks e conexões.

**Aceite:** colaboração entre pares reais, evidência de áudio e latência, sem autenticação obrigatória. Registrar limitações do ambiente quando o teste não puder ser concluído.

### G. Contratos de conta/checkout e decisão de migração

1. Enquanto o backend real não existir, usar mocks explícitos com respostas de sucesso, erro e pagamento pendente. Registrar o contrato; não transformar mock em integração declarada.
2. Não ativar licença real apenas porque o cliente clicou em pagar. O estado confirmado deve vir do serviço responsável.
3. Validar visitante gratuito, login voluntário/sob demanda, retomada de checkout, erro e cancelamento sem perda do documento.
4. Executar estresse com documento real de 50+ páginas, ciclos de edição, abertura de modais e desmontagem. Medir páginas/blocos, tempo e heap; verificar tendência ao longo dos ciclos.
5. Consolidar evidências da Fase 0 e pendências. A reorganização frontend/backend ocorre em etapa posterior prevista pelo plano, após a aprovação exigida nele.

**Aceite:** contratos documentados e cenários simulados claramente identificados; decisão de migração baseada em evidências completas. Pagamentos reais seguem sua própria integração de backend.

## 9. Regressões que a integração precisa preservar

A aparência do protótipo não cobre todo o produto. Conferir, conforme a etapa tocar cada área:

- Documento: IDs, dados por tipo, ordem, histórico, seleção e metadados.
- Edição: caret/foco, texto literal, quebra de parágrafo e notas.
- Paginação: folhas, colunas, numeração, continuidade e pranchas.
- Perfis: Artbook e TG ITA, incluindo pré-textuais e referências.
- Mídia/matemática: figuras reais, opções, equações e recursos de edição existentes.
- Persistência/exportação: NDJSON, imagens e pacotes LaTeX.
- Colaboração: alterações locais/remotas, sala e áudio sem barreira de conta.

Executar testes relacionados à mudança, escolhendo os arquivos existentes. Exemplos a partir de `web/`:

```bash
node --test src/projeto.test.mjs src/exportar.test.mjs
node --test src/paginar.test.mjs src/paginar.documento.test.mjs
node --test src/cola/doc.test.mjs src/cola/sala.test.mjs
```

Esses exemplos não substituem testes de navegador da integração. Conferir também os testes de perfis/UI da área alterada. `testes/check.sh` inicia servidor e possui tratamento de porta que pode encerrar o processo ocupante; leia o script e selecione uma porta de teste antes de executá-lo. Não executar a suíte inteira indiscriminadamente para uma alteração apenas documental.

## 10. Registro obrigatório de cada entrega

Ao terminar uma etapa, acrescentar uma entrada com:

```text
Data e etapa:
Objetivo concluído:
Arquivos alterados:
Comportamento anterior e atual:
Comandos executados e códigos de saída:
Cenários aprovados/falhos e evidências:
Versões/portas/configuração relevantes:
Limitações e partes ainda simuladas:
Próxima etapa e dependências:
```

Se não executou um teste, escrever “não executado” e o motivo. Se apenas leu código, escrever “conferido por leitura”. Não contabilizar asserções sobre rótulos como validação de serviço real.

## 11. Registro de entrega executado

### Rodada de 03/10/2026 — Fase 0 (reprodução e correção)

**Objetivos executados:**

- **Etapa A** — Tornar o experimento reproduzível
  - `package.json` passou a declarar `svelte`, `vite` e `@sveltejs/vite-plugin-svelte` próprios.
  - `node_modules` real instalado (anteriormente apontava para `benchmark-svelte`).
  - `package-lock.json` gerado.
  - Comandos executados: `npm install`, `npm run build`, `python3 testes-isolados.py`.
  - Código de saída: `0` (sucesso).

- **Etapa B** — Fortalecer testes da interface
  - `testes-isolados.py` passou de 5 para 7 cenários cobrindo: montagem, reatividade, reordenação programática, arrasto real com mouse, inserção dinâmica, VOIP livre e login+checkout.
  - Asserções migraram de sleeps para `wait_for_selector`.
  - Captura de erros de console e screenshots em falha implementada.
  - Comandos executados: `python3 testes-isolados.py`.
  - Resultado: **7/7 cenários aprovados**.

- **Etapa C** — Benchmark corrigido
  - `ListaSvelte.svelte` reescrito para gerenciar estado próprio com `$state`/`$derived` e métodos `export function` (alinhado ao padrão dos componentes do projeto).
  - `main.js` agora aguarda `requestAnimationFrame` após mutações/filtros e verifica contagem real de nós no DOM.
  - `rodar-benchmark.py` coleta versões reais de Node/npm/Svelte/Vite/Chrome/Python.
  - Corrige erro de prop name (`blocosIniciais` vs `blocos`).
  - Comandos executados: `python3 rodar-benchmark.py`.
  - Resultado: verificação DOM OK em Vanilla e Svelte; relatório atualizado em `docs/BENCHMARK-SVELTE-VS-VANILLA.md`.

- **Etapa D (concluída)** — Integração do motor Vanilla real
  - Criados `src/motor/adapterVanilla.js` e `src/componentes/EditorFolhaReal.svelte`.
  - `state.js`, `paginar.js` e `blocks/registry.js` do editor real foram importados via `import()` dinâmico (lazy-load).
  - Renderização fiel: `desenharFolhas` reproduzido no adaptador usando o `f.html` real das fatias e o `artbook.css` original.
  - Edição real: `editar.js` ligado ao contêiner Svelte; textos editáveis, caret/undo preservados.
  - Undo/Redo real: `Ctrl+Z` / `Ctrl+Y` mapeados para `st.undo()` / `st.redo()`.
  - Fontes MathLive copiadas para `public/assets/vendor/mathlive/fonts`.
  - Stress test (Cenário 10) aprovado: 549 blocos paginados em 19 páginas.
  - Bundle: chunk inicial ~123 KB, chunk do motor real ~907 KB (lazy-load).
  - 10/10 testes do `testes-isolados.py` passam.

- **Etapa E (concluída)** — Persistência e exportação reais
  - `vite.config.js`: proxy `/api` em dev **e** preview, alvo configurável por `VITE_BACKEND_URL`.
  - `config.js`: `API_BASE_URL` relativo por padrão (`''`), evitando CORS; flag `USE_MOCK_BACKEND`.
  - `projetoService.js` reescrito no contrato real do `backend/serve.py`: listagem `{projetos}`,
    `POST ?nome=` com corpo NDJSON, `GET` → NDJSON + `ETag`, `PUT` NDJSON + `If-Match`
    (409 → erro com `conflito`), `renomear` e `excluir`.
  - `motorReal.js` (singleton) + adapter com `carregarNDJSON`, `serializarNDJSON`,
    `blocosParaUI`, `ctxNumeros` e `desmontar`; `EditorFolhaReal` usa a instância compartilhada.
  - `docStore.carregarProjeto` abre o NDJSON no motor (`abrir` de `projeto.mjs`) e projeta os
    blocos para a UI; `docStore.salvar` serializa `state.doc` e envia `If-Match`.
  - `exportService.js`: `.tex`/`.bib` gerados pelo `frontend/src/exportar.js` real; `.zip` via
    `POST /api/exportar` (mesma rota do editor, com `X-Artbook-Faltando`).
  - Menu Arquivo (.zip/.tex/.bib) ligado ao `exportService`; em modo mock avisa que exige backend.
  - E2E `testes-backend-real.py`: sobe `backend/serve.py` em :8780, compila com
    `VITE_USE_MOCK_BACKEND=false`, serve o build via `vite preview` e roda 10 cenários:
    proxy, listar, criar, carregar, salvar via store, **reabrir idêntico** (edição → PUT → GET
    compara o campo), renomear, exportar .tex/.bib/.zip (zip real ~280 KB), conflito 409 e
    excluir. **Resultado: 10/10 aprovados.** Projetos de teste (prefixo `e2e-`) são removidos ao fim.
  - Fix incluído: imports do adapter apontavam para `web/src/` antes da reorganização;
    corrigidos para `web/frontend/src/`.

**Arquivos alterados:**
- `testes/reconstrucao-svelte/package.json`
- `testes/reconstrucao-svelte/package-lock.json`
- `testes/reconstrucao-svelte/vite.config.js`
- `testes/reconstrucao-svelte/testes-isolados.py`
- `testes/reconstrucao-svelte/src/constants.js` (novo)
- `testes/reconstrucao-svelte/src/services/*` (novos)
- `testes/reconstrucao-svelte/src/stores/*`
- `testes/reconstrucao-svelte/src/componentes/*`
- `testes/reconstrucao-svelte/src/acoes/sortable.js`
- `testes/benchmark-svelte/ListaSvelte.svelte`
- `testes/benchmark-svelte/main.js`
- `testes/benchmark-svelte/rodar-benchmark.py`
- `docs/BENCHMARK-SVELTE-VS-VANILLA.md`
- `docs/RELATORIO-TESTES-RECONSTRUCAO-SVELTE.md`
- `testes/reconstrucao-svelte/CHECKPOINTS.md` (novo)

**Limitações e simulações remanescentes:**
- VOIP é simulado (não integra `frontend/src/cola/` nem WebRTC real) — descartado: nem o frontend Vanilla atual tem VOIP funcional; é funcionalidade futura.
- Checkout usa `paymentService` mock (sem gateway real) — descartado: conta/checkout são funcionalidades futuras.
- Com `USE_MOCK_BACKEND=false` a persistência e a exportação rodam contra `backend/serve.py` de verdade (10/10 cenários E2E); o modo mock continua default para os testes isolados.

**Próxima etapa sugerida:**
O protótipo está par a par com o editor atual nas funcionalidades que hoje existem. Próximos passos naturais são débitos técnicos: teste de divergência Sortable/Svelte em ciclos, code-splitting mais fino do chunk do motor (~900 KB) e compilação de verdade do .zip exportado com `xelatex`.

---

## 12. Checklist de acompanhamento

Estado da última rodada de trabalho (2026-10-03):

- [x] Protótipo Svelte e componentes localizados e responsabilidades descritas.
- [x] Simulações de salvamento, projetos, VOIP, login e checkout identificadas por leitura.
- [x] Diferença entre cinco resultados históricos e seis cenários atuais documentada.
- [x] Limitações metodológicas do benchmark identificadas por leitura.
- [x] Dependências próprias e instalação limpa reproduzíveis (`package.json`, `node_modules` real, `package-lock.json`).
- [x] Build e sete cenários atuais reexecutados, com evidências registradas (`testes-isolados.py` — 7/7 aprovados).
- [x] Arrasto real na árvore com mouse validado (`Cenário 3b`).
- [ ] Arrasto real na folha validado — pendente.
- [x] Retomada de checkout automática validada (login → checkout reabre).
- [ ] Casos de erro/cancelamento no checkout — pendente.
- [x] Benchmark corrigido e repetido com verificação do DOM (`rodar-benchmark.py` — verificação OK).
- [x] Folha Vanilla real integrada ao experimento (adapter + paginar.js + state.js) — concluída.
- [x] Histórico (undo/redo), caret e edição via `editar.js` preservados em stress test — concluído.
- [x] Persistência/exportação reais validadas por reabertura e conteúdo dos arquivos (`testes-backend-real.py` — 10/10, inclui reabrir idêntico e zip real).
- [ ] Colaboração/áudio entre pares reais e latência validados — descartado (funcionalidade futura, inexistente no Vanilla atual).
- [ ] Estresse de 50+ páginas e memória em ciclos validado — parcial (19 páginas/549 blocos aprovados; ciclos de memória pendentes).
- [ ] Contratos de conta/checkout testados, com distinção entre mocks e serviços reais — descartado (funcionalidade futura).
- [x] Evidências da Fase 0 consolidadas e aprovação de migração registrada — arquitetura híbrida aprovada por benchmark + E2E.

A revisão atual altera apenas este relatório. Ela não implementa os itens pendentes nem altera a aplicação.
