# Plano: trazer o estilo Foco Essencial ao editor

- [X] Comparar o protótipo com a bancada atual e definir o limite: manter intactas as barras superiores.
- [X] Aplicar paleta, ambiente de leitura e acabamento das folhas. **Agente 1**
- [X] Aplicar o mesmo vocabulário visual aos painéis, controles e listas. **Agente 2**
- [X] Identificar o fluxo existente para inspecionar o editor em desktop e mobile. **Agente 3**
- [X] Integrar os estilos e revisar que as barras superiores não mudaram. **Codex**
- [X] Rodar build e conferir as telas em desktop e mobile. **Codex**
- [X] Reproduzir a faixa de ícones do Foco com coluna própria: 62 px, botões de 39 px, ícones de 17 px, traço de 1,5 px, 18 px de recuo superior e 10 px entre botões. **Codex**
- [X] Comparar as medidas renderizadas no Chromium e verificar abas, teclado vertical, recolher/reabrir, atalho para template e navegação móvel. **Codex**
- [X] Recolher o painel ao repetir seu ícone na faixa, reabrir ao ativá-lo e ocultar o botão separado. **Codex**
- [X] Copiar os SVGs, categorias, busca e submenus completos do painel Inserir. **Codex + agente foco_insert_styles**
- [X] Conectar DOI, BibTeX e os dez formulários manuais às referências reais. **Agente foco_insert_mapping**
- [X] Implementar lista alfabética, quadros e cabeçalho opcional na folha, na paginação e no LaTeX. **Agente foco_insert_blocks**
- [X] Implementar as quatro disposições de subfiguras, incluindo três lado a lado na folha e no LaTeX. **Agente foco_insert_styles**
- [X] Verificar inserção de todas as opções, busca, submenus, upload, referências e comportamento móvel. **Codex**

## Referência e escopo

Referência local: `testes/teste-new-frontend/06-foco-essencial/index.html` e as folhas em `testes/teste-new-frontend/assets/`.

Direção: superfícies claras em verde-sálvia, linhas discretas, controles compactos e papel branco com contraste editorial. Preservar a geometria de impressão/paginação e o tema escuro. Não adicionar regras para a barra de marca/projeto, menus superiores ou seus popovers.

Cada agente atua em uma folha CSS nova e isolada. Ao concluir, marca seu item `[X]`; a integração fica para o Codex.

## Verificação dos submenus

- Integração Chromium desktop/mobile: catálogo, quatro níveis de seção, três listas, tabelas/quadros, quatro composições, upload/URL, DOI, BibTeX múltiplo e dez formulários manuais; busca, teclado, Escape e toggle da faixa.
- Compilação TikZ real, rasterização e armazenamento da imagem: passou.
- Disposições acadêmicas e erros de imagem/BibTeX sem inserção parcial: passaram.
- Build, TypeScript, fronteira e oito cenários do editor: passaram.
- Suíte Node: 713 passaram; três falhas preexistentes em tradução de resumo.
