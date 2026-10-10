# Templates FAPESP

Verificação das fontes: 09/10/2026. Implementação autoral; não é um modelo oficial ou garantia de aceitação. Não copiamos código dos exemplos públicos.

## Fontes oficiais

- [Auxílio Regular: roteiro atualizado em 24/03/2025](https://fapesp.br/10408/roteiro-para-formatacao-do-projeto-de-pesquisa-auxilio-a-pesquisa-regular): fonte equivalente a Arial/Calibri 12, entrelinha 1,5, margem esquerda 30 mm e direita 15 mm. Até 25 páginas, excluindo folhas de rosto, bibliografia e planilhas de orçamento. Duas folhas de rosto (PT/EN), cada uma com título, pesquisador responsável, instituição sede e resumo de 20 linhas. Sete seções de conteúdo, incluindo atividades da equipe (item que exemplos antigos omitem), seguidas da bibliografia. Orçamento na aba R$/US$ do SAGe.
- [Projeto de pesquisa para bolsas](https://fapesp.br/253/projeto-de-pesquisa): até 20 páginas em espaço duplo; resumo de até 20 linhas; introdução e justificativa com bibliografia fundamental, objetivos, plano e cronograma, material e métodos, forma de análise dos resultados. Documento DOC/PDF até 5 MB. A página geral não determina fonte nem margens. Verificar também as normas específicas da bolsa/chamada.
- [Normas do Auxílio Regular](https://fapesp.br/137): consultar os documentos e condições da modalidade antes da submissão.

## Exemplos públicos consultados

- [André Leon Sampaio Gradvohl, Modelo de Projeto FAPESP (2019)](https://www.overleaf.com/latex/templates/modelo-de-projeto-fapesp/zgzcbzngdmtx), CC BY 4.0. O próprio autor declara que não é oficial. Estrutura de identificação bilingue e seções de projeto; inclui capa, sumário e sugestões de 500 palavras que NÃO adotamos como regra FAPESP.
- [Projeto FAPESP Iniciação Científica](https://pt.overleaf.com/latex/templates/projeto-fapesp-iniciacao-cientifica/wrjcqxbypyzk): exemplo público de apresentação para bolsa.
- [Projeto de Pesquisa e Relatório Científico (FAPESP)](https://www.overleaf.com/latex/templates/projeto-de-pesquisa-e-relatorio-cientifico-fapesp/twrqgbznndft): exemplo que referencia o roteiro geral de bolsas. Relatório não faz parte desta implementação.

## Uso e escolhas editoriais

No seletor, escolher FAPESP → Auxílio Regular ou Projeto para bolsa. Em documento vazio o editor insere identificação e seções do roteiro. Em documento existente preserva o conteúdo e completa as seções obrigatórias ausentes, sem duplicar as já escritas. Selecionar novamente o mesmo template também completa o roteiro quando houver tópicos faltantes. Selecionar o bloco de folhas de rosto para editar identificação, modalidade, candidato, títulos e resumos no inspetor ou diretamente nas folhas.

Nos pontos não definidos pela FAPESP, usamos apresentação acadêmica ABNT: A4, margem superior de 30 mm e inferior de 20 mm; bolsas com margens esquerda/direita de 30/20 mm. O Regular mantém a margem direita FAPESP de 15 mm. Arial 12 nas bolsas, justificação e recuo de primeira linha de 12,5 mm são escolhas editoriais acadêmicas. As folhas especiais recebem essas margens explicitamente, com título centralizado e resumos justificados. A folha de identificação para bolsas é uma conveniência editorial, não uma exigência publicada na página geral. Não acrescentamos capa decorativa nem sumário. Bibliografia usa o mecanismo de referências do editor. No LaTeX usamos XeLaTeX e incluímos TeX Gyre Heros (equivalente à Helvetica/Arial), com um adaptador próprio que usa o vocabulário acadêmico compartilhado.

O Auxílio Regular possui contador automático e alerta persistente ao ultrapassar 25 páginas de conteúdo, excluindo folhas de rosto e todas as páginas da bibliografia. A edição e a exportação continuam disponíveis. O roteiro geral de bolsas e o limite de linhas dos resumos ainda exigem conferência manual. Conferir o PDF final: 25 páginas de conteúdo no Regular; 20 páginas no roteiro geral de bolsas. O resumo pode ultrapassar 20 linhas dependendo do texto. Documentos complementares, plano de gestão de dados quando exigido, súmula curricular, orçamento e formulários não são reunidos automaticamente neste PDF. Submissão é feita no SAGe.

## Referência visual enviada: Projeto_PosDoc_Calvin.pdf

Arquivo local: `testes/Projeto_PosDoc_Calvin.pdf` (janeiro de 2025). Estrutura observada: capa com identificação e assinaturas; informações gerais e resumo em português; informações gerais e abstract em inglês; sumário; introdução e justificativa; objetivos e resultados esperados; metodologia com revisão da literatura, processamento dos dados e implementações; plano de trabalho e cronograma; considerações finais; referências bibliográficas. Essa organização é um exemplo particular, não uma exigência geral da FAPESP. Os templates mantêm os roteiros oficiais; não copiamos nomes, assinaturas ou o conteúdo científico do exemplo.

A página numerada 12 é a página física 16 do PDF. Sua tabela 3 tem 10 atividades e 12 trimestres (três anos), cabeçalho agrupado e células cinza. Os relatórios ocupam os trimestres 4, 8 e 12: são períodos descontínuos.

### Bloco Cronograma de projeto

Disponível em Inserir → Figuras, tabelas e código. Em novos documentos FAPESP, já aparece na seção de cronograma. Edite diretamente na folha usando os nomes e a barra acima da grade. O inspetor continua disponível como alternativa:

- Unidade: mês, bimestre, trimestre, semestre ou ano.
- Quantidade de períodos: 1 a 36.
- Atividades: uma por linha, por exemplo `Revisão bibliográfica | 1-5` ou `Relatórios | 4, 8, 12`.
- Mostrar nomes: nomes na primeira coluna; desligado, números na grade e lista de atividades antes dela, como no exemplo.
- Legenda e etiqueta para referências cruzadas.

Clique ou arraste nas células para alternar a execução em cada período. Edite os nomes na própria folha; a barra permite escolher unidade, adicionar/remover períodos, alternar nomes/números e criar atividades. As ações junto a cada linha permitem mover e remover atividades. As marcas são salvas no documento e sincronizadas com o inspetor, com desfazer/refazer pelo editor. A grade acompanha a contagem de tabelas; não se fixa “Tabela 3”, pois o número depende das tabelas anteriores. A exportação LaTeX inclui preenchimento cinza e divisão por linhas com repetição do cabeçalho. As listas acadêmicas de tabelas também incluem o cronograma.

Cada atividade também possui descrição editável diretamente na folha, antes da grade. Use o botão “Detalhes” para exibir os parágrafos ou a ação ¶ junto à atividade para focar sua descrição. Descrições aceitam formatação inline e são divididas entre páginas quando necessário. Elas acompanham a atividade ao mover/remover linhas e aparecem na exportação enquanto os detalhes estiverem ativados.

## Edição por agente de IA

O fluxo de pasta local gera `artbook.py`, `artbook.schema.json`, `AGENTS.md` e skills em `.agents/skills/` e `.claude/skills/`. Existem skills específicas `template-fapesp-bolsas` e `template-fapesp-regular`, além da skill de cada projeto. As instruções incluem os tópicos obrigatórios, escrita com fontes verificáveis, preservação dos blocos e uso dos campos do cronograma e das descrições.

Exemplo local executado: `testes/fapesp/agente-exemplo/`. A pasta `projeto/` contém o Python, o documento demonstrativo, `texto.txt` e `cronograma.json`. A skill específica está em `.agents/skills/template-fapesp-bolsas/SKILL.md`. Dentro de `projeto/`, `python3 artbook.py conferir` valida o documento; `alterar --id par1 --campo texto --texto-arquivo texto.txt` escreve um parágrafo; `alterar --id cronograma1 --dados-arquivo cronograma.json` escreve as descrições. Use `--simular` para conferir uma alteração antes de gravar. Os textos dessa pasta são demonstrações de edição, não uma proposta científica pronta.

O contador usa a paginação real do editor, incluindo figuras, tabelas, cronograma e descrições. Anexos ou páginas sem fólio não são automaticamente excluídos. As planilhas de orçamento são preenchidas no SAGe e não fazem parte do documento gerado. Ao compilar o LaTeX externamente, conferir também o PDF final, pois o motor de diagramação pode produzir uma quantidade diferente de páginas. Teste local: `python3 testes/perfis/fapesp-limite.py` (depois do build), com 25/26 páginas de conteúdo, duas folhas de rosto e quatro páginas de bibliografia.

Empilhamento na bancada: uma única folha não ativa a pilha (bolsas). Com duas ou três folhas, usamos sobreposição alinhada de 4/8 px; pilhas maiores mantêm o leque. Só folhas consecutivas da sequência inicial entram na pilha. Desempilhar revela todas as folhas; a impressão e o contador de páginas continuam usando o documento completo. Teste local: `python3 testes/perfis/fapesp-pilha.py` após o build.
