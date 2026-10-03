# Checkpoints do Plano Svelte — Artbook Editor

Legenda:
- ✅ Concluído
- 🟡 Em andamento
- ⬜ Pendente
- 🚫 Fora de escopo da Fase 0

## Etapa A — Reproducibilidade do experimento
- [x] `package.json` com dependências próprias (`svelte`, `vite`, `vite-plugin-svelte`)
- [x] `node_modules` real instalado (sem link para `benchmark-svelte`)
- [x] `package-lock.json` gerado
- [x] Build limpo executando (`npm run build`)
- [x] Suíte isolada rodando (`python3 testes-isolados.py`)

## Etapa B — Fortalecer testes da interface
- [x] Esperas por estado/DOM (`wait_for_selector`) em vez de sleeps fixos
- [x] Captura de erros de console e screenshot em falha
- [x] Correção do número de cenários (7 em vez de 5)
- [x] Teste de reordenação programática validando IDs reais no DOM
- [x] Teste de arrasto real com `mouse.move/down/up` na árvore
- [ ] Repetição de ciclos para detectar divergência Sortable/Svelte (pendente)
- [ ] Casos de erro/cancelamento no checkout (pendente)

## Etapa C — Benchmark Svelte vs Vanilla
- [x] Correção dos métodos reativos no `ListaSvelte`
- [x] Espera explícita de próximo frame após mutações
- [x] `unmount` awaitado
- [x] Versões reais de Node/npm/Svelte/Vite/Chrome registradas
- [x] Verificação de DOM pós-operação aprovada em ambos os ramos
- [x] Relatório atualizado com análise corrigida

## Etapa D — Integrar folha/paginação Vanilla real
- [x] `src/motor/adapterVanilla.js` importa `state.js`, `paginar.js` e `blocks/registry.js`
- [x] Adaptador inicializa `state.carregarDocumento({ blocks })` e chama `paginar()`
- [x] Componente `EditorFolhaReal.svelte` monta o motor dentro de contêiner Svelte
- [x] `App.svelte` permite alternar entre folha Svelte e folha real
- [x] CSS variables reais (`--papel-w`, `--mancha-w`, etc.) adicionadas ao tema
- [x] Teste valida paginação real indo de 1 para 2 páginas ao inserir blocos
- [x] Edição real via `editar.js` ligada ao contêiner
- [x] Undo/Redo real (Ctrl+Z / Ctrl+Y) via `state.undo`/`state.redo`
- [x] Renderização visual fiel usando `artbook.css` real e HTML do `fatias`
- [x] Fontes MathLive copiadas para `public/assets/vendor/mathlive/fonts`
- [x] Stress test: 549 blocos paginados em 19 páginas
- [ ] 🟢 Etapa D fechada

## Etapa E — Persistência e exportação reais
- [x] Estrutura de serviço criada com métodos `listar/criar/carregar/salvar/excluir/renomear`
- [x] Proxy Vite `/api` → `http://127.0.0.1:8765` configurado
- [x] `config.js` distingue dev/prod e flag `USE_MOCK_BACKEND`
- [x] `projetoService` chama a API real quando `USE_MOCK_BACKEND=false`
- [ ] 🟡 Teste E2E contra backend real (pendente — depende de serve.py subir)
- [ ] 🟡 Exportação real (`/api/exportar` e downloads)

## Etapa F — Colaboração e VOIP reais
- [ ] 🟡 Integração com `src/cola/` e `servidor/cola/`
- [ ] 🟡 Dois contextos/navegadores anônimos validados
- [ ] 🟡 Medição de latência de áudio

## Etapa G — Documentação e decisão de migração
- [x] Checkpoints atualizados (este arquivo)
- [x] Relatório de testes atualizado
- [ ] Contratos de conta/checkout documentados (pendente)
- [ ] Decisão de migração baseada em evidências (pendente)

## O que já funciona
- Interface Svelte completa com barra, painel, inspetor e folha
- Seleção de bloco sem pular aba + edição refletindo na folha
- Reordenação programática e arrasto real com mouse
- Inserção dinâmica de blocos
- VOIP simulado sem login
- Login sob demanda + checkout Pro com retomada automática
- Arquitetura de serviços isolada (API client, auth, projetos, pagamento)
- Persistência: estrutura pronta para o backend real via `USE_MOCK_BACKEND=false`

## Decisão: continuar? (ver RELATORIO seção 1.1)
- O plano é **híbrido** (casca Svelte + folha Vanilla) e o protótipo **comprovou o conceito**.
- **Etapa D concluída**: motor real (`state.js` + `paginar.js` + `editar.js`) roda dentro de contêiner Svelte, com edição real, undo/redo, renderização fiel e stress de 549 blocos/19 páginas.
- Benchmark corrigido: Vanilla ~50% mais rápido e ~50% menos heap em 1.000 blocos → Svelte **não** substitui o motor.
- **Decisão final: continuar**. A arquitetura híbrida é viável e vantajosa.

## Próximos passos imediatos
1. Subir `servidor/serve.py` e testar integração real com `USE_MOCK_BACKEND=false` (Etapa E)
2. Implementar casos de erro/cancelamento no checkout
3. Integrar `src/cola/` para colaboração real (Etapa F)
4. Documentar contratos de conta/checkout e decisão final de migração (Etapa G)
5. Code-splitting mais fino do chunk do motor real e otimização de bundle (débito técnico)

## Como executar
```bash
cd testes/reconstrucao-svelte
npm install          # primeira vez
npm run build
python3 testes-isolados.py
```

Para usar o backend real (quando subir `servidor/serve.py`):
```bash
cd testes/reconstrucao-svelte
VITE_USE_MOCK_BACKEND=false npm run dev
```
