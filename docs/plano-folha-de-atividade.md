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
