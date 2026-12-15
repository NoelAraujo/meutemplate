# Plano: exercícios com página especial (Folha de atividade)

Referência visual: `worksheet-modelos.html` (oito modelos de página A4).

**Ordem de trabalho:** primeiro a experiência na tela (HTML) funcionando
perfeita; só depois a compatibilidade com `.tex`/PDF (fase 7, por último).
Cada item só é marcado quando passa no critério entre parênteses.

**Marcação:** `[ ]` não iniciado · `[~]` em edição agora · `[x]` terminado.
Marcar item a item, na hora, sem esperar a fase inteira acabar.

Já existe e será reaproveitado: grupos de exercício (`_grupo`/`_papel`),
versão do aluno e do professor (`m.material`), `espaco-resposta` (linhas ou
caixa, `resposta` como gabarito), `exercicio-titulo`, Prancha (página inteira).

## Decisões a confirmar antes de começar
- [x] Folha de atividade = bloco com **áreas que aceitam blocos comuns** (recomendado), e não conteúdo fechado dentro do bloco, como a Prancha.
- [x] Só papel impresso: sem campos digitáveis na tela (como hoje).
- [x] Sintaxe das lacunas: `{{resposta}}` e `{{resposta|letras}}`; largura opcional `{{resposta|40}}` (largura em mm).

## Fase 1 — Lacunas no texto (valem em qualquer template)
- [x] Analisar `{{resposta}}` no texto inline e desenhar um traço numerado (aluno).
- [x] Versão do professor: a resposta aparece no mesmo lugar, em cor própria.
- [x] Largura da lacuna: automática pelo tamanho da resposta, ou fixa `{{x|40}}` (mm).
- [x] Modo letra por letra `{{água|letras}}`: uma caixinha por letra; espaço vira separação de palavras; acentos e maiúsculas tratados (NFC, caixa alta).
- [x] Numeração automática (1, 2, 3…) reiniciando por exercício/folha.
- [x] Editor: digitar a sintaxe funciona; botão/atalho "Transformar seleção em lacuna".
- [x] Inspetor lista as lacunas do bloco e permite editar a resposta.
- [x] Desfazer/refazer, copiar/colar e exportar/importar `.ndjson` preservam as lacunas.
- [x] Versão "somente texto principal"/aluno/professor se comportam de forma coerente.
- [x] Testes: análise da sintaxe, aluno x professor, letras com acento, texto com `{{` incompleto (não quebra).

## Fase 2 — Espaço de resposta e tabela de resposta
- [x] `rotulo` flutuante sobre a borda da caixa ("Resposta", "Cálculo").
- [x] Altura em mm (além de linhas), com limite sensato.
- [x] Papel por caixa: branco, pautado ou quadriculado; padrão herdado da folha.
- [x] Dois campos lado a lado (ex.: "Ação 1" x "Ação 2").
- [x] Caixa de desenho com altura própria.
- [x] Célula de resposta na tabela (`answer-cell`): vazia no aluno, preenchida no professor.
- [x] Mantém a regra: gabarito em `resposta` some no aluno sem mudar a altura.
- [x] Projetos antigos abrem sem mudança visual (campos novos opcionais).

## Fase 3 — Bloco "Folha de atividade" (a página especial)
- [x] Novo tipo de bloco no catálogo, registro, inspetor, paleta e menu Inserir.
- [x] Ocupa a página A4 inteira, com margens, cabeçalho (título, subtítulo, nome/turma/data) e rodapé próprios.
- [x] Estilo próprio da folha, independente do template do documento.
- [x] Campo `modelo` com miniaturas para escolher (como a Prancha).
- [x] Áreas (slots) que aceitam blocos comuns: parágrafo, lista, tabela, figura, código, equação, espaço de resposta.
- [x] Papel da folha (branco, pautado, quadriculado) aplicado às caixas.
- [x] Nunca divide a página: conteúdo além da área gera aviso claro, não corte silencioso.
- [x] Paginação: a folha começa e termina em página própria; numeração de página e de exercício coerentes.
- [x] Estrutura/Sumário: a folha aparece no painel de estrutura com seu título.
- [x] Funciona SÓ nos templates autorais (decidido); institucionais não têm o bloco (testado).
- [x] Salvar, reabrir, duplicar, mover, apagar e desfazer a folha inteira.

## Fase 4 — Modelos de página
- [x] **Caixas amplas:** respostas livres e desenho, com pares lado a lado.
- [x] **Duas colunas:** exercícios independentes, cada um com cálculo e resposta.
- [x] **Texto com lacunas** (fase 1 dentro da folha).
- [x] **Lacunas letra por letra.**
- [x] **Texto + atividades:** leitura à esquerda, respostas à direita, com nota de fonte.
- [x] **Quadro de investigação:** matriz 2×2 (hipótese, procedimento, registro, conclusão).
- [x] **Página mista:** lacunas, esquema, caixas e tabela.
- [x] **Página compacta:** ver fase 5.
- [x] Trocar de modelo preserva o conteúdo já escrito sempre que as áreas coincidem.

## Fase 5 — Densidade
- [x] Modo compacto: tipografia, margens, caixinhas de letra e espaçamentos reduzidos.
- [x] Meta: ~20 atividades numa A4, legíveis ao imprimir (conferir no papel/PDF de tela).
- [x] Densidade escolhida por folha, sem afetar o resto do documento.

## Fase 6 — Experiência de edição e prévia
- [x] Prévia aluno/professor **lado a lado** ("comparar"), com rolagem sincronizada.
- [x] Indicador de "1 página" por folha e aviso de estouro.
- [x] Editar direto na folha (clicar na área, no título, na lacuna).
- [x] Atalhos e acessibilidade: foco visível, leitor de tela, contraste (claro/escuro).
- [x] Telas estreitas: a folha escala sem quebrar.
- [x] Impressão do navegador (Ctrl+P) já sai A4 certinho — conferir.
- [x] Instruções da IA (`ia/instrucoes.mts`, `pacote.mts`, CLI/`artbook.py`, schema) descrevem o bloco, os modelos e as lacunas; subir `VERSAO_ARQUIVOS_INSTRUCOES`.
- [x] Exemplo pronto ("Carregar exemplo") com uma folha de cada modelo.
- [x] Testes de unidade, navegador (Playwright) e CSS (`verificar-css`) cobrindo as fases 1–6.

## Fase 7 — Compatibilidade `.tex` e PDF (por último)
- [x] Lacunas simples: `\rule`/`\underline` numerado, com resposta só na versão do professor.
- [x] Lacunas letra por letra: caixinhas (`tabular`/`tikz`) alinhadas na linha de base.
- [x] Folha de atividade: página própria em `artbook.cls` (e adaptadores das páginas limpas).
- [x] Caixas de resposta com rótulo, papel pautado/quadriculado e altura em mm.
- [x] Modelos: colunas, leitura + atividades, matriz 2×2, compacto.
- [x] Versões aluno e professor geram `.tex` distintos.
- [x] Teste de `gerarTeX` para cada modelo e compilação real do pacote exportado. (compilado com `artbook.cls`; o perfil `pagina-limpa` NÃO foi compilado aqui: falta `abntex2cite`/babel português no TeX Live local)
- [~] Conferir que o PDF bate com a folha da tela (lado a lado). (estrutura confere nos 5 modelos; ajuste fino pendente: linha de base de alguns traços de lacuna)

## Fase 8 — Nova experiência de uso (mockup `docs/prototipos/folha-atividade-ux.html`)
Decisão: a largura em mm da lacuna vale só para o TRAÇO; nas caixinhas o tamanho segue o número de letras.
- [x] Alça ⋮⋮ em cada bloco na folha (edição fluida DESLIGADA), linha de encaixe e área de destino destacada.
- [x] Arrastar bloco entre posições e entre áreas da folha (grava `_area` sozinho); Alt+↑/↓ move o bloco focado; Ctrl+Z desfaz.
- [x] Com a edição fluida LIGADA a alça some (texto manda); Alt+setas continua.
- [x] Áreas visíveis ao focar a folha: zona tracejada com rótulo e botão "+ Adicionar aqui" (menu de blocos) que insere no fim DAQUELA área.
- [x] Área vazia mostra "Arraste um bloco para cá".
- [x] Botão "Lacuna ▾" com rótulo na barra de formato, popover Traço | Letra por letra + largura (só traço).
- [x] Clicar numa lacuna existente abre popover: resposta, Traço/Letras, largura, "Desfazer lacuna".
- [x] Ctrl+Shift+L repete a última escolha de lacuna.
- [x] Galeria de modelos (cartões com miniatura e frase) ao inserir a folha; "Trocar modelo" na barra da folha, preservando o conteúdo.
- [x] Barra da folha: modelo, papel, densidade, Aluno | Professor e indicador "1 página"/estouro.
- [x] Verificação no navegador real: lacunas, galeria/barra, "+ Adicionar aqui" e arrastar (mouse e Alt+setas). Tema escuro e toque não testados.

## Fase 9 — Flexibilidade para montar a atividade (por pedido do professor)
Decisões: os recursos novos valem só nos templates autorais (mesmo bloco `folha`); modelos salvos ficam no navegador (`localStorage`), não no projeto; o gabarito separado é um SNAPSHOT editável (não se atualiza sozinho); a versão A/B/C embaralha só dentro de cada área e só com `exercicio-titulo` marcando o início da questão.
- [x] 1. Duplicar folha (folha + conteúdo, ids novos) e "Salvar como modelo…" / "Inserir modelo salvo…" (menu "Mais" da barra).
- [x] 2. Bloco `Questão` (`T:"Q"`): múltipla escolha, verdadeiro ou falso, ligar colunas, banco de palavras e ordenar passos; atalhos no "+ Adicionar aqui".
- [x] 3. Pontos em `exercicio-titulo` e `questao`, total no rodapé, campo "Nota: ___ / total" e numeração dos exercícios que recomeça em 01 a cada folha.
- [x] 4. Gerar folha de gabarito (respostas das questões, das caixas e das lacunas, na ordem da versão; some na versão do aluno).
- [x] 5. Versões A/B/C da prova: B e C embaralham questões (com renumeração) e alternativas; o gabarito acompanha. No `.tex` também.
- [x] 6. Formato da folha: página inteira, duas por página (linha de corte) e A5.
- [x] 7. Cabeçalho configurável: campos de identificação à escolha (até 6), escola/disciplina e campo de nota.
- [x] 8. Mais papéis: caligrafia, milimetrado e pontilhado.
- [x] Instruções da IA e schema atualizados (`VERSAO_ARQUIVOS_INSTRUCOES` 30).
- [x] Testes: puros (`folha-recursos`, `acoes-folha`), de desenho no paginador (`atividade-folha-recursos`) e navegador (formatos, papéis, questões, duplicar, gabarito, modelos salvos).
- [ ] `.tex`: papéis novos, formato (duas por página / A5), escola, campos do cabeçalho e nota ainda NÃO têm equivalente no LaTeX (as questões, os pontos e a ordem da versão têm). Logo da escola não foi feito.
