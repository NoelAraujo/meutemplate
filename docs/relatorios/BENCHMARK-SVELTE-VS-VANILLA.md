# Relatório de Benchmark: Svelte 5 vs Vanilla JS (DOM Nativo)
Data da medição: 2026-10-03 15:11:54

## Ambiente
- Node.js: v24.12.0
- npm: 11.6.2
- Svelte: 5.57.1
- Vite: 5.4.21
- @sveltejs/vite-plugin-svelte: n/a
- Python: 3.14.7
- Chromium: Google Chrome 154.0.8037.97
- Flags: `--enable-precise-memory-info`, `--js-flags=--expose-gc`

## 1. Metodologia do Teste
- **Cenário**: Renderização e gerenciamento de **1.000 blocos** do editor (parágrafos, equações, figuras, tabelas).
- **Operações testadas**:
  1. **Montagem Inicial**: Criação dos nós no DOM e layout.
  2. **Mutação Reativa**: Atualização em lote de 500 blocos (alternância de estado e modificação de texto/revisão).
  3. **Busca / Filtragem**: Filtragem dinâmica dos blocos no DOM pelo termo "figura".
  4. **Desmontagem**: Destruição completa dos nós e limpeza de listeners.
  5. **Uso de Memória Heap JS**: Medido com precisão de bytes via Chrome DevTools Protocol antes, durante e após garbage collection.
- **Número de iterações**: 5 rodadas completas com cálculo de média e desvio padrão.

---

## 2. Resultados Comparativos (Média ± Desvio Padrão)

| Métrica | Vanilla JS (DOM Direto) | Svelte 5 (Compilado) | Diferença |
|---|---|---|---|
| Montagem Inicial (1000 nós) | 50.48 ± 6.86 ms | 62.26 ± 7.75 ms | +11.78 ms (+23.3%) |
| Mutação Reativa (500 nós) | 14.5 ± 3.52 ms | 20.46 ± 0.49 ms | +5.96 ms (+41.1%) |
| Filtragem / Busca | 11.66 ± 1.5 ms | 17.18 ± 3.58 ms | +5.52 ms (+47.3%) |
| Desmontagem / Limpeza | 4.0 ± 0.49 ms | 4.32 ± 0.3 ms | +0.32 ms (+8.0%) |
| Tempo Total de Ciclo | 80.64 ± 10.1 ms | 104.22 ± 4.81 ms | +23.58 ms (+29.2%) |
| Delta Heap JS (Alocação) | -0.14 ± 0.95 MB | 2.99 ± 0.08 MB | +3.13 MB |
| Pico Heap JS (Montado) | 2.85 ± 1.34 MB | 4.37 ± 0.11 MB | +1.52 MB |

### Tamanho do Código em Produção (Vite Build)
- **Bundle JS total compilado**: 40.91 KB
- **CSS isolado compilado**: 1.2 KB

---

## 3. Análise dos Resultados e Conclusão de Engenharia

1. **Metodologia corrigida**: medições agora aguardam `requestAnimationFrame` após mutações/filtros e verificam a quantidade real de nós no DOM. Versões coletadas diretamente das ferramentas.
2. **Tempo de Execução e Renderização**:
   - O **Vanilla JS** continua mais rápido em todas as fases para listas grandes (montagem, mutação em massa, filtragem e desmontagem).
   - O **Svelte 5** é proporcionalmente mais lento porque precisa construir e reconciliar árvore reativa completa, com overhead de sinais/runes por bloco.
   - **Importante**: os números anteriores indicavam atualizações "instantâneas" porque não aguardavam a reconciliação do DOM; com verificação, o tempo real é maior.
3. **Consumo de Memória (Heap JS)**:
   - Svelte aloca ~3 MB a mais em média para manter 1.000 blocos, consistente com metadados reativos por nó.
4. **Decisão Prática para o Projeto Artbook**:
   - **Folha de Papel e Motor de Paginação (`paginar.js`)**: manter **Vanilla JS**. A diferença de latência (~40 ms em 1.000 blocos) importa para scroll/edição fluida e o DOM já é manipulado diretamente.
   - **Casca da UI (menus, modais, formulários, checkout)**: **Svelte 5** é adequada — o custo de 20-30 ms é irrelevante para UIs de baixa densidade e a DX compensa.
