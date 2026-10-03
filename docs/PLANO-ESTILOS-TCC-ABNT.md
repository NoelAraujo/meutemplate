# Plano — estilos de documento e perfis institucionais

> Data: 2026-10-02.
> Status: seleção extensível implementada para Artbook e TG ITA; TG ITA já gera
> folhas pré-textuais editáveis, sumário e listas condicionais no editor e na
> impressão do navegador. A exportação acadêmica em LaTeX segue pendente.
> Este documento começou como proposta para TCC ABNT; as seções seguintes são
> requisitos e roteiro de evolução, salvo onde indicam explicitamente o que já existe.

## 1. Objetivo e limites

O editor oferece um seletor de apresentação do documento. As opções atuais são
**Artbook**, que reproduz o comportamento existente, e **TG ITA**, baseado no
modelo visual institucional registrado em `mockup-tcc/`. O catálogo aceita novos
perfis e folhas CSS institucionais. A implementação atual troca a apresentação
no editor e na impressão do navegador; a exportação LaTeX continua Artbook.

O termo “estilo” na interface corresponde a um **perfil de documento** no código.
Um perfil reúne aparência, composição de páginas e exportação. Apenas trocar CSS
não atende ao caso: sair das duas colunas independentes do Artbook para o fluxo
principal de um TCC exige mudar também a paginação e a organização do LaTeX.

O objetivo é manter perfis conhecidos e extensíveis. Um editor
visual de templates, upload de classes arbitrárias, execução de código da
comunidade e catálogo público ficam para uma evolução posterior.

### 1.1. Contrato de preservação do Artbook

- Projetos existentes continuam abrindo em Artbook automaticamente.
- Papel, fontes, grade, fólio, cores, espaçamentos e regras atuais são preservados.
- Blocos, pranchas, gráficos, edição na folha, zoom e exportações mantêm os seus
  comportamentos no perfil Artbook.
- A extração de código para um perfil é estrutural; não é uma oportunidade para
  redesenhar o Artbook ou corrigir heurísticas de paginação sem tarefa própria.
- O usuário só vê outro formato quando cria um projeto nesse perfil ou escolhe
  explicitamente trocar o estilo do documento aberto.

“Preservar” inclui o PDF da impressão e o pacote LaTeX, além da tela.

### 1.2. Resultado esperado para o usuário

1. Abre um projeto antigo e vê o Artbook de sempre.
2. Escolhe “TCC ABNT” no seletor de estilo.
3. O mesmo conteúdo é recomposto no novo perfil, sem perda dos dados originais.
4. Preenche os dados acadêmicos e acrescenta os elementos necessários ao TCC.
5. Salva, fecha e reabre com o perfil selecionado preservado.
6. Volta ao Artbook e recupera sua apresentação e preferências anteriores.

Selecionar TCC não basta para transformar qualquer documento em trabalho
completo: o perfil deve informar quais dados e elementos ainda faltam.

## 2. Levantamento do código atual

Os caminhos são relativos à pasta `web/`. Este levantamento descreve o código
lido durante o planejamento; nomes e interfaces novos são propostas.

| Arquivo ou área | Responsabilidade atual | Ponto de integração |
|---|---|---|
| `src/blocks/registry.js` e `registry/blocos/` | Catálogo, campos, defaults, HTML, espaços e LaTeX | Resolver a apresentação de cada bloco pelo perfil |
| `src/paginar.js` | Medição, cortes, numeração, citações e montagem das duas colunas | Separar composição Artbook das operações compartilhadas |
| `src/app.js` | Orquestra render, desenho das páginas, fontes, zoom e exportação | Ativar perfil e desenhar páginas conforme seu contrato |
| `css/artbook.css` | Papel, tipografia, grade, blocos, tokens gráficos e impressão | Preservar regras Artbook e impedir que contaminem o TCC |
| `css/ui.css` | Bancada e também contexto tipográfico do medidor | Fazer o medidor seguir o perfil; manter controles independentes |
| `src/state.js` | Documento, seleção, snapshots, undo/redo e localStorage | Incluir perfil e metadados em todos os caminhos de estado |
| `src/projeto.mjs` | Serialização, validação, migração e abertura | Evoluir o formato salvo com compatibilidade |
| `src/ui/persistencia.mjs` | Projetos no servidor, autosave, criação e ZIP | Preservar perfil ao criar, copiar, salvar e exportar |
| `src/exportar.js` | Preâmbulo Artbook, grade e referências | Delegar para exportador do perfil |
| `servidor/serve.py` | Servidor e montagem do pacote LaTeX | Selecionar classe, fontes e auxiliares pelo perfil |
| `src/ui/inspetor.js`, `palette.js` e `listas.js` | Controles dos blocos e apresentação da estrutura | Usar capacidades do perfil sem perder blocos ocultos |
| `src/math/figuras.js` e `src/ui/figura-*.mjs` | Gráficos, dimensões, cache e PNG | Recalcular aparência e tamanho no novo perfil |
| `src/cola/` | Protótipo de colaboração Yjs | Auditar persistência/sincronização dos campos novos se estiver ativo |

### 2.1. Acoplamentos que precisam ser tratados

O registry de um tipo mistura significado e apresentação. Por exemplo, a figura
guarda imagem, legenda e crédito, mas sua implementação também gera comandos
`sidefigure` e `sidecaption`. Esses comandos pertencem ao perfil Artbook.

O paginador já oferece recursos reutilizáveis: medição de HTML na largura real,
cortes de parágrafos/listas/código e controle de notas. A montagem final assume
duas colunas independentes, além de regras específicas de capítulo e prancha.

O desenho em `app.js` monta explicitamente `.grade`, `.coluna-nota` e
`.coluna-texto`. Há cálculos com altura literal de 240 mm para folhas/pranchas.
Esses cálculos precisam ler a geometria ativa, sem alterar o valor Artbook.

O medidor em `css/ui.css` usa explicitamente TeX Gyre Heros. Mudar apenas a fonte
da página produziria alturas erradas: medidor e folha devem ter o mesmo contexto.

O cache de espaços em `paginar.js` é global e não distingue registries. Trocar
perfil exige invalidá-lo ou indexá-lo por perfil/versão. O cache de medidas também
precisa considerar mudanças de CSS e fontes.

A exportação ZIP inclui especificamente `artbook.cls` e suas fontes, e identifica
a necessidade de bibliografia por um comando Artbook. Trocar só o preâmbulo no
frontend não produz um pacote TCC completo.

### 2.2. O que aproveitar

- Dados dos blocos e seus IDs estáveis.
- Parsing e edição de texto inline, imagens, tabelas e equações.
- Histórico, persistência e gerenciamento de projetos, depois de ampliar seu
  contrato para os novos campos.
- Medição e cortes de conteúdo que se comprovarem equivalentes nos dois perfis.
- Contrato de edição por `data-id` e `data-campo`, documentado em
  `src/blocks/registry/comum.js`.
- Separação existente entre CSS do livro e controles da bancada.

## 3. Decisões arquiteturais

1. O estilo pertence ao documento, não à preferência global do navegador.
2. Artbook é o padrão de compatibilidade para documentos sem perfil declarado.
3. O conteúdo mantém sua identidade quando muda a apresentação.
4. Cada perfil define composição, apresentação, numeração e exportação.
5. A interface consulta capacidades do perfil; não espalha condições
   `if (estilo === 'tcc-abnt')` por todos os controles.
6. Perfis são módulos internos conhecidos nesta primeira implementação.
7. Novas opções só são oferecidas quando tela, persistência e exportação estão
   conectadas; um perfil parcial aparece apenas em desenvolvimento.

## 4. Organização e contratos dos perfis

Estrutura sugerida, a criar gradualmente:

```text
src/
  estilos/
    catalogo.mjs              perfis disponíveis e resolução por ID/versão
    ativacao.js               CSS, fontes, caches e troca de perfil
    artbook/
      perfil.mjs             descrição e capacidades
      registry.js            apresentação atual dos blocos
      composicao.js           duas colunas independentes e pranchas
      paginas.js              montagem de folha, grade e fólio
      latex.mjs              exportação atual
    tcc-abnt/
      perfil.mjs
      registry.js
      composicao.js           fluxo principal e partes acadêmicas
      paginas.js
      latex.mjs
      regras.mjs             políticas documentadas de numeração/formatação
  blocks/
    ...                      schemas e utilidades de conteúdo compartilhados
css/
  artbook.css                manter caminho durante a extração inicial
  tcc-abnt.css
  documento-base.css         somente regras realmente comuns
latex/
  tcc-abnt/                  arquivos próprios ou dependências documentadas
```

Não mover todos os arquivos de uma vez. Primeiro envolver o caminho existente
com um adaptador Artbook e manter exports públicos compatíveis. Extrair partes
compartilhadas apenas quando o segundo perfil demonstrar a necessidade.

### 4.1. Descrição de um perfil

Contrato conceitual, não código pronto para copiar:

```js
{
  id: 'tcc-abnt',
  versao: '1.0.0',
  label: 'TCC ABNT',
  css: 'css/tcc-abnt.css',
  fontes: [/* famílias e variantes necessárias à medição */],
  capacidades: {
    colunaLateral: false,
    pranchaArtbook: false,
    estruturaAcademica: true,
    modoRevista: false,
  },
  // adaptadores: registry, composição, páginas e LaTeX
}
```

O catálogo de descrição deve funcionar sem DOM e sem importar antecipadamente
o renderizador do navegador. A exportação pura e a validação de projetos não
devem depender de carregar CSS ou de existir `document` no Node.

Separar carregamento de descrição, adaptadores de navegador e adaptador LaTeX.
Os perfis podem usar imports ESM existentes, sem exigir um bundler para o app.

### 4.2. Conteúdo e apresentação de blocos

O schema compartilhado de um tipo descreve campos, dados iniciais, validação e
resumo. O adaptador do perfil descreve HTML/fatias, espaços, colocação, regras de
quebra e tradução para LaTeX. O resumo pode receber contexto de numeração.

Durante a migração, um registry composto pode manter o formato que os consumidores
atuais esperam. Isso permite conectar o perfil sem reescrever simultaneamente
paleta, inspetor, listas e paginador.

O catálogo de tipos aceitos na persistência deve incluir os tipos de ambos os
perfis. A paleta ativa é apenas um subconjunto. Um tipo escondido na paleta não
pode ser removido ao abrir o projeto — atenção ao filtro de `state.carregar()`.

### 4.3. Contrato das páginas e regiões

O paginador retorna páginas com dimensões, identidade física, número exibido,
tipo de página e regiões de conteúdo. Cada região informa seus itens, largura,
posição e notas, ou fornece dados suficientes para o renderizador do perfil.

Evitar fazer TCC preencher colunas vazias apenas para satisfazer uma API Artbook.
Na transição, fornecer um adaptador para o formato atual `p.nota`/`p.texto` e
auditar consumidores: listas por página, navegador, coleta de notas, seleção,
zoom, figuras e impressão.

Os fragmentos mantêm ID do bloco e campo de origem. Um parágrafo dividido em
duas páginas continua sendo um único bloco editável; remontar o texto precisa
respeitar o contrato já usado em `editar.js`.

## 5. Modelo salvo e compatibilidade

Exemplo ilustrativo de projeto com o formato ampliado:

```json
{
  "versao": 4,
  "estilo": { "id": "tcc-abnt", "versao": "1.0.0" },
  "metadados": {
    "academico": {
      "autor": "Nome do autor",
      "titulo": "Título do trabalho",
      "instituicao": "Nome da instituição",
      "curso": "Nome do curso",
      "orientador": "Nome do orientador",
      "cidade": "Cidade",
      "ano": "2026"
    }
  },
  "opcoesPorEstilo": {
    "tcc-abnt": { "variante": "monografia-anverso" }
  },
  "literal": false,
  "nocite": false,
  "blocks": []
}
```

A versão atual lida em `projeto.mjs` é 3. O número 4 é a próxima versão proposta;
confirmar antes da implementação se outra alteração já evoluiu o formato.

São versões diferentes: `versao` identifica o schema do projeto; `estilo.versao`
identifica as regras de apresentação/exportação. Registrar as edições normativas
no manifesto do perfil, em vez de duplicá-las em cada bloco.

### 5.1. Migração e resolução

- Projeto sem `estilo`: migrar para Artbook com a versão inicial que preserva
  o comportamento atual.
- Manter IDs, ordem, dados, etiquetas, caminhos de imagens e `coluna` existentes.
- Inicializar metadados e opções ausentes sem inventar dados acadêmicos.
- Não aplicar uma versão mais nova de perfil silenciosamente a um projeto salvo.
- Perfil desconhecido ou versão indisponível: manter o projeto original intacto
  e oferecer recuperação explícita; não salvar uma substituição automática.
- Falha de migração ou validação mantém o documento aberto, seguindo o contrato
  atual de `projeto.abrir()`.

Para o primeiro lançamento, distribuir as versões iniciais dos dois perfis com
o próprio app. Não criar um serviço remoto de resolução de versões.

### 5.2. Caminhos que devem preservar os campos novos

Atualizar em conjunto: serialização, validação, migração, retorno de `abrir()`,
`state.doc`, snapshots, undo/redo, localStorage, carregamento de documento,
criação de projeto, salvar como, cópia e autosave. Centralizar a normalização
para evitar que cada caminho atribua padrões diferentes.

Projeto novo inicia em Artbook salvo quando o usuário escolher TCC na criação.
Copiar projeto preserva seu perfil e metadados. Limpar o conteúdo não deve trocar
o perfil sem uma decisão explícita da operação.

Se a colaboração Yjs estiver ativa, incluir perfil e metadados no contrato
compartilhado e na verificação de compatibilidade. Seu protótipo atual não deve
ser tratado como se já sincronizasse automaticamente esses campos.

## 6. Troca de estilo no editor

### 6.1. Interface

Adicionar um seletor identificado como “Estilo do documento” nas opções do
projeto. Manter a troca de tema claro/escuro da bancada como preferência separada.

O inspetor oferece controles válidos para o perfil ativo. Em TCC não oferece
“coluna lateral”; em Artbook continua oferecendo o controle atual. As preferências
originais continuam armazenadas e voltam a valer ao retornar ao Artbook.

O painel de dados acadêmicos aparece quando o perfil o utiliza. Avisos devem
explicar situações concretas, como “preencha o título para gerar a capa” ou
“esta prancha será apresentada como conjunto de figuras”.

### 6.2. Ativação como uma operação única

1. Finalizar a edição pendente na folha e gravar o conteúdo do campo atual.
2. Resolver o perfil solicitado e preparar seu CSS, fontes e adaptadores.
3. Usar um identificador de operação para descartar carregamentos antigos se
   o usuário selecionar outro perfil durante a espera.
4. Ao concluir a preparação, aplicar perfil e recursos como uma única alteração
   do documento, com um checkpoint para desfazer.
5. Garantir que o medidor e a folha usam o mesmo CSS, fonte e largura.
6. Limpar caches de medidas e espaços; atualizar numeração e regiões.
7. Adaptar ou descartar gráficos vivos cujo tamanho/aparência mudou, preservando
   equações e configurações do conteúdo.
8. Repaginar, redesenhar, atualizar paleta/inspetor e recalcular o encaixe.
9. Restaurar seleção e posição por ID/campo, quando o campo estiver visível.
10. Agendar o salvamento apenas com o novo estado consistente.

Durante a troca, impedir edição e exportação sobre uma composição intermediária.
Falha de carregamento restaura o perfil anterior e seu CSS; não grava metade da
troca. Undo/redo usa o mesmo caminho de ativação para manter estado e tela juntos.

Ao iniciar o app ou abrir projeto, resolver primeiro o perfil salvo e suas fontes,
depois fazer a primeira paginação. O boot atual carrega fontes Artbook antes de
ler o documento; essa sequência precisa ser ajustada.

## 7. CSS, medição, fontes e gráficos

Cada perfil deve aplicar suas regras ao papel e ao medidor. Carregar estilos
inativos com seletores globais pode alterar o documento ativo sem intenção.

Uma estratégia inicial é manter apenas a folha de estilo do perfil ativo ligada,
com regras comuns em uma folha base pequena. Onde houver carregamento simultâneo,
usar escopo explícito pelo ID do estilo. O medidor precisa estar nesse mesmo
escopo, mesmo estando fora de `#paginas`.

Fontes, corpo, entrelinha, alinhamento e regras de listas/tabelas precisam ser
equivalentes entre medidor e folha. A ativação aguarda todas as variantes usadas,
incluindo matemática. Cache por `largura|html` só é válido dentro do mesmo contexto
de estilo; invalidar na troca ou incluir a identidade do contexto na chave.

Geometria deve ter uma fonte única: configuração do perfil aplicada aos tokens
CSS e lida pela composição. Evitar números diferentes em CSS e JS. Remover das
operações compartilhadas a suposição de altura 240 mm, mantendo-a no Artbook.

O motor gráfico atualmente lê tokens no `documentElement`. Atualizar esses tokens
na ativação ou fornecer o tema explicitamente, sem modificar as cores da bancada.

A geração de PNG deve usar a largura efetiva da região, não diretamente o campo
legado `b.coluna`. Incluir perfil/versão, dimensões, tema e estado da vista na
assinatura de exportação. Um PNG Artbook não serve automaticamente para TCC.

Definir uma política para a vista interativa: preservar zoom/câmera quando possível;
se houver remontagem com perda da vista, informar e garantir que o PNG corresponde
à vista efetivamente exibida depois da troca.

## 8. Primeiro perfil adicional: TCC ABNT

### 8.1. Base normativa e identificação

Usar o nome “TCC ABNT — base mantida pelo projeto”. O perfil não deve sugerir
que foi publicado ou homologado pela ABNT.

Edições identificadas na consulta de 2026-10-02:

| Norma | Edição a considerar | Área |
|---|---|---|
| NBR 14724 | 2024, versão corrigida em 01/04/2025 | Apresentação de trabalhos acadêmicos |
| NBR 10520 | 2023 | Citações |
| NBR 6023 | 2025 | Referências |
| NBR 6024 | 2012 | Numeração progressiva de seções |
| NBR 6027 | 2012 | Sumário |
| NBR 6028 | 2021 | Resumos |

Fontes: [NBR 14724 disponibilizada pela UFES](https://engenhariaedesenvolvimentosustentavel.ufes.br/sites/engenhariaedesenvolvimentosustentavel.ufes.br/files/field/anexo/abnt_nbr_14724.pdf)
e [orientações de normalização da biblioteca da UFES](https://biblioteca.ufes.br/normalizacao).
Confirmar vigência e erratas antes de implementar ou publicar nova versão.

### 8.2. Matriz de regras

Criar uma matriz de rastreabilidade para o perfil: regra, fonte/seção, natureza
da regra, decisão adotada, código responsável, caso de conferência e status.

Separar requisitos, recomendações, alternativas permitidas e escolhas do projeto.
Quando o projeto escolhe uma fonte ou um recuo entre opções possíveis, registrar
essa escolha como decisão do perfil. Não apresentar toda preferência como
obrigação universal da ABNT.

As linhas dessa matriz cobrem formato do papel, margens, espaçamento, estilos de
títulos, notas, ilustrações, tabelas, citações, referências, partes acadêmicas,
contagem/exibição de páginas e sumário. Os números finais são extraídos das
normas consultadas, sem reaproveitar medidas Artbook por conveniência.

A disponibilidade de uma classe LaTeX ou biblioteca bibliográfica não comprova
aderência às edições da tabela. Auditar também os arquivos de estilo bibliográfico
e exemplos gerados antes de declarar uma regra atendida.

### 8.3. Variante inicial

Implementar primeiro o **TCC em formato de monografia, com composição apenas no
anverso**, em papel A4 e fluxo principal de uma coluna. O papel A4 é a decisão
inicial do perfil; a matriz deve documentar a correspondência normativa.

Frente e verso, TCC em formato de artigo e variações institucionais terão variantes
próprias. Manter pontos de extensão para essas variantes, sem oferecer opções
que ainda não foram implementadas e conferidas.

O manifesto registra a variante e o conjunto de regras implementadas. Durante
o desenvolvimento, indicar claramente o estado experimental; a seleção pública
como perfil completo depende dos critérios de conclusão deste plano.

### 8.4. Metadados e partes do documento

Guardar dados acadêmicos no documento: autor, título, subtítulo, instituição,
curso, natureza/objetivo do trabalho, orientador, coorientador quando houver,
cidade, ano e dados da aprovação. Dados repetidos em capa e folha de rosto vêm
de uma mesma origem.

O perfil compõe três grupos: pré-textual, textual e pós-textual, além da capa.
O conjunto inicial deve permitir folha de rosto e aprovação, resumos, sumário,
referências e elementos opcionais como agradecimentos, listas, apêndices e anexos.
Classificar obrigatoriedade e ordem pela matriz normativa, não por esta enumeração.

Conteúdo autoral dessas partes precisa ser persistido e editável. Uma opção
concreta para a primeira implementação é:

- Manter textos como resumo e agradecimentos em novos tipos de bloco acadêmico,
  com IDs estáveis, dados próprios e schemas compartilhados.
- Acrescentar um campo opcional `parte` ao bloco, com enum validado, para distinguir
  pré-textual, textual e pós-textual. Blocos antigos mantêm a ordem atual e são
  tratados como corpo textual no TCC.
- Gerar capa/folha de rosto a partir de metadados; oferecer edição desses dados
  no painel acadêmico, sem gravar HTML gerado como conteúdo.
- Representar sumário/listas como elementos gerados, com identidade estável para
  navegação e sem permitir edição de seus números como texto livre.

Atualizar serialização e validação para `parte` e tipos novos. Manter o campo
opcional: nenhum documento Artbook antigo precisa ganhar marcações nos seus
blocos para abrir como antes.

Ao trocar um documento existente para TCC, apresentar dados e estrutura acadêmica
para preencher. Não inserir textos fictícios, blocos duplicados ou páginas
obrigatórias preenchidas com exemplos sem ação explícita do usuário.

### 8.5. Numeração e paginação

Separar índice físico da folha, contagem acadêmica e número visível. O navegador
de páginas usa o índice físico para chegar à folha; o texto impresso usa a
política de numeração do perfil. Uma página contada pode não exibir seu número.

Revisar a numeração hoje embutida em `numerarBlocos()`. Cada perfil define como
contar seções, figuras, tabelas, equações e listagens, incluindo reinícios e
formato dos rótulos. Tela e adaptador LaTeX devem usar políticas equivalentes.

Para TCC, a hierarquia de seções precisa ser representada nos dados. Pode-se
adicionar `nivel` opcional ao bloco seção e interpretar capítulo como abertura
de seção primária. O default e a interpretação Artbook permanecem iguais.

A composição TCC organiza partes e aberturas, resolve referências e distribui
fatias no fluxo principal, reservando espaço para notas. Reutilizar corte de
parágrafos, listas e código quando aplicável. A montagem das duas colunas fica
no adaptador Artbook.

Registrar na matriz a política de viúvas/órfãs e de manter título com conteúdo.
Essas decisões de composição devem ser distinguidas de exigências normativas.

### 8.6. Sumário e listas automáticas

Extrair títulos e legendas do conteúdo, com IDs e níveis. Primeiro compor o corpo
para obter os destinos; depois montar e medir sumário/listas e recompor o documento.
Esses elementos podem mudar o início do corpo, por isso um único passe não basta.

Usar repetição limitada até estabilizar a distribuição e os números. Detectar
ausência de convergência e apresentar erro de composição em vez de entrar em
loop ou exibir silenciosamente números antigos. Definir o limite e uma estratégia
de reserva de espaço para os números com base nos exemplos de conferência.

No LaTeX, sumário e referências de página são gerados pelo próprio TeX e suas
passagens de compilação. Não exportar como verdade definitiva os números de
página calculados pelo navegador.

## 9. Adaptação dos blocos existentes

| Bloco | Tratamento proposto em TCC | Preservação ao voltar para Artbook |
|---|---|---|
| Parágrafo/lista | Tipografia e espaços do perfil | Texto, ordem e marcação intactos |
| Capítulo/seção | Títulos e hierarquia acadêmica | Campos originais preservados |
| Figura lateral | Figura no fluxo principal | `coluna` original continua armazenada |
| Nota lateral | Observação no fluxo, inicialmente | Título/corpo e preferência lateral preservados |
| Citação | Apresentação conforme tipo e regras do perfil | Texto e referências intactos |
| Código | Listagem com estilo próprio | Código, linguagem, título e crédito intactos |
| Equação | Apresentação matemática e numeração do perfil | Expressão e etiquetas intactas |
| Equação com gráfico | Figura na região principal, com legenda e crédito | Equação e opções do gráfico preservadas |
| Tabela | Apresentação TCC; corte/continuação quando necessário | Modelo e células preservados |
| Referência | Política bibliográfica do perfil | Entrada BibTeX original preservada |
| Prancha | Projeção das células como grupo ordenado de figuras/listagens | Modelo, células, recorte e demais dados intactos |

Esses tratamentos são decisões de implementação a conferir; a tabela não afirma
que a simples troca de CSS atende às normas.

### 9.1. Adaptações reversíveis

Não sobrescrever `b.coluna = 'texto'` para mover uma figura lateral. A região
efetiva é resolvida pelo perfil, preservando a preferência legada do bloco.
Opções novas específicas de um perfil ficam em `opcoesPorEstilo` ou em um mapa
equivalente por bloco, definido no schema.

A nota lateral vira inicialmente uma observação no fluxo. Converter para nota
de rodapé exige uma relação de ancoragem com o texto; o modelo atual de coluna
não garante essa relação. Tratar essa conversão como recurso posterior.

Pranchas precisam de uma projeção virtual para o TCC: não desmontar seus dados
nem criar cópias reais dos blocos ao selecionar estilo. Os fragmentos projetados
referenciam os caminhos originais `linhas.<id>.<tipo>.<campo>` e mantêm edição e
etiquetas. Uma imagem da dobra é projetada a partir da imagem original, evitando
duplicar suas duas metades no TCC.

Se uma variante especial de prancha não tiver adaptação completa, manter seus
dados, oferecer aviso identificando o bloco e impedir exportação anunciada como
completa até resolver. Nunca omitir conteúdo sem aviso.

### 9.2. Partes acadêmicas quando Artbook está ativo

Artbook conserva exatamente a apresentação dos tipos que já conhece. Novos tipos
acadêmicos recebem uma apresentação compatível explícita ou ficam disponíveis
em um painel de elementos acadêmicos preservados, indicando quais não fazem
parte da exportação Artbook. A escolha deve ser documentada tipo por tipo.

Guardar os metadados acadêmicos mesmo quando o perfil Artbook não os utiliza.
Isso permite voltar ao TCC sem redigitar. Não permitir que a ausência de um tipo
na paleta Artbook faça o carregamento excluir seus dados.

## 10. Exportação LaTeX, ZIP e impressão

### 10.1. Delegação por perfil

`gerarTeX()` passa a resolver o exportador puro do perfil. Preservar a assinatura
pública por um wrapper ou evoluir os consumidores juntos; uma chamada sem perfil
em documento legado continua usando Artbook.

O exportador TCC organiza capa, partes, títulos, referências, figuras e tabelas
sem comandos exclusivos Artbook. Não incluir `gridstart`, `sidecaption` ou
macros de descarga de pranchas por reutilização acidental de `toTeX`.

Escolher classe e mecanismo bibliográfico depois de auditar suas capacidades
frente às edições normativas. Reutilizar uma base existente é possível, mas pode
exigir um adaptador mantido pelo projeto. Documentar dependências e compilador.

Separar dados BibTeX da apresentação das referências. A implementação atual de
ABNT no navegador também deve ser conferida; compartilhar dados não implica que
a formatação existente já atende à edição de 2025.

### 10.2. Pacote compilável

O pedido a `/api/exportar` inclui ID/versão do perfil e informação explícita sobre
os artefatos necessários. O servidor resolve um manifesto interno conhecido,
sem aceitar caminhos arbitrários de classes indicados pelo cliente.

Cada perfil declara classe, `.sty`, estilos bibliográficos, fontes e instruções
de compilação. O servidor inclui esses arquivos e somente as mídias necessárias,
incluindo eventuais logos e páginas anexadas além das imagens dos blocos.

Substituir a detecção de bibliografia baseada em `\\referencias{` por informação
explícita do exportador. Preservar o pacote atual quando o perfil é Artbook.

Documentar as passagens necessárias para estabilizar sumário, citações e números
de página. Fontes do navegador e do LaTeX devem ser equivalentes quando possível;
diferenças conhecidas devem aparecer na documentação do perfil.

### 10.3. Impressão do navegador

A impressão segue a geometria ativa. Conferir o suporte real a dimensões de
`@page`; se necessário, gerar uma regra literal de tamanho a partir do perfil.
Conferir margens, ausência dos controles da bancada, cores e quantidade de folhas.

O PDF do navegador e o PDF LaTeX são saídas diferentes, identificadas na interface.
O TeX decide suas quebras finais. O objetivo é coerência de estrutura, geometria
e conteúdo; diferenças de quebra de linha não devem ser escondidas.

## 11. Plano de execução em etapas

Cada etapa deve produzir um resultado conferível. Não ativar TCC para uso normal
enquanto exportação ou conservação do conteúdo estiverem incompletas.

### E1 — Registrar a referência do Artbook

- Separar um corpus de projetos existentes, incluindo todos os tipos de bloco,
  pranchas claras/escuras, dobra, notas, gráficos e referências.
- Registrar sua composição, screenshots, impressão e artefatos exportados antes
  da extração. Comparar no mesmo navegador, fontes e ambiente.
- Usar uma cópia para conferência, preservando os projetos autorais.
- Registrar problemas preexistentes para distingui-los de regressões.

**Entrega:** referência verificável do comportamento que deve ser preservado.

### E2 — Perfil Artbook e formato salvo

- Criar catálogo com um único perfil Artbook.
- Encapsular o caminho atual de render/composição/exportação pelo adaptador,
  sem alterar medidas, HTML ou comandos.
- Evoluir schema e todos os caminhos de estado/persistência para perfil,
  metadados e opções, com migração de documentos antigos.
- Resolver perfil antes das fontes no boot e na abertura de projeto.
- Garantir que APIs puras continuem utilizáveis no Node.

**Entrega:** app usando a arquitetura de perfil e exibindo o Artbook de sempre.

### E3 — Ativação e segundo perfil em desenvolvimento

- Criar o caminho de ativação consistente, incluindo undo/redo e restauração
  em falha de carregamento.
- Ajustar medidor, caches, geometria, zoom e tokens dos gráficos.
- Introduzir o seletor; manter TCC disponível apenas no ambiente de desenvolvimento
  até satisfazer os marcos restantes.
- Conectar capacidades à paleta/inspetor e separar schemas aceitos de tipos visíveis.

**Entrega:** troca exercitável em desenvolvimento, sem perda de conteúdo ou CSS residual.

### E4 — Corpo textual TCC e saída LaTeX básica

- Implementar fluxo principal, estilos de texto, títulos e numeração.
- Adaptar figuras, citações, tabelas, código, equações e notas.
- Implementar projeção de pranchas e caminhos de edição das células.
- Criar exportador TCC e manifesto de arquivos para o ZIP.
- Conferir PNGs de gráficos na largura TCC e nas duas saídas PDF.

**Entrega:** corpo de exemplo editável e exportável, ainda identificado como incompleto
enquanto faltar a estrutura acadêmica.

### E5 — Estrutura acadêmica completa da variante inicial

- Criar painel de metadados e schemas de conteúdo acadêmico.
- Implementar capa, partes iniciais e finais e elementos opcionais definidos
  para a variante.
- Conectar contagem/exibição de páginas, sumário, listas e convergência da composição.
- Informar dados/elementos faltantes e conferir regras bibliográficas.
- Definir apresentação/preservação desses tipos ao voltar ao Artbook.

**Entrega:** TCC de exemplo completo e pacote LaTeX compilável, com matriz de regras.

### E6 — Conferência e disponibilização

- Executar as verificações diretamente relacionadas à implementação.
- Conferir a referência Artbook e o corpus TCC após as integrações.
- Revisar a matriz normativa, dependências, fontes e diferenças entre os PDFs.
- Atualizar README e instruções de uso; disponibilizar o seletor com os dois perfis.

**Entrega:** Artbook preservado e primeiro perfil adicional documentado e utilizável.

## 12. Estratégia de conferência para a implementação

Este documento é um plano. As verificações abaixo serão executadas durante a
implementação, não como consequência de criar este arquivo.

### 12.1. Persistência e troca

- Abrir projetos sem perfil, inclusive versões legadas e localStorage antigo.
- Salvar/reabrir, duplicar, salvar como e criar projetos nos dois perfis.
- Trocar perfil e desfazer/refazer, incluindo edição imediatamente anterior à troca.
- Simular falha de CSS/fonte/adaptador e seleção rápida de perfis sucessivos.
- Conferir que perfil indisponível não altera o arquivo original.
- Conferir que paleta restrita não elimina tipos preservados.

### 12.2. Conteúdo e edição

- Comparar IDs, ordem, dados, imagens e etiquetas antes/depois de ida e volta.
- Editar parágrafo dividido entre páginas e notas de rodapé.
- Editar legenda, célula de tabela e célula de prancha projetada.
- Editar equação com gráfico e conferir suas referências e numeração.
- Conferir que caracteres, citações e caminhos não mudam por apresentação.

### 12.3. Composição e impressão

- Conferir equivalência entre altura medida e desenhada com as fontes carregadas.
- Conferir títulos no fim da página, blocos grandes, notas longas e tabelas extensas.
- Conferir documento vazio, somente figuras, somente pranchas e pré-textuais longos.
- Conferir navegação por índice físico e números acadêmicos visíveis.
- Conferir estabilidade do sumário depois de inserir/remover conteúdo e partes.
- Conferir encaixe de página/largura e impressão nas dimensões do perfil.

### 12.4. Exportação

- Compilar o corpus de cada perfil com os arquivos do ZIP realmente exportado.
- Conferir títulos, referências, créditos, etiquetas, figuras e elementos acadêmicos.
- Conferir ausência de macros Artbook no TCC e manutenção das macros no Artbook.
- Exportar gráfico, mudar estilo e exportar novamente: o PNG deve refletir a nova
  região e aparência, sem reaproveitamento indevido.
- Comparar tela/PDF navegador/PDF LaTeX usando o mesmo conteúdo.

Reutilizar testes existentes de projeto, paginação, exportação, blocos e fluxos
de figuras; acrescentar casos que comprovem contratos novos e regressões reais.
Adaptar os scripts `testes/check.sh`, `check-latex.py` e `comparar.py` conforme
necessário, evitando transformar as sondas atuais em verificações só de TCC.

## 13. Critérios de conclusão

- [ ] Documento antigo abre em Artbook sem escolher perfil.
- [ ] Corpus Artbook conserva composição, edição, impressão e exportação.
- [ ] Perfil escolhido é salvo e restaurado em todos os caminhos de persistência.
- [ ] Troca, undo/redo e falha de ativação mantêm estado, CSS e tela coerentes.
- [ ] Ida e volta não remove conteúdo nem apaga preferências de apresentação.
- [ ] Medidor, papel, zoom, gráficos e impressão seguem a geometria ativa.
- [ ] Blocos e elementos acadêmicos têm tratamento documentado nos dois perfis.
- [ ] TCC completo de exemplo funciona na variante inicial.
- [ ] Sumário, listas e numeração são atualizados e estáveis.
- [ ] `.tex`, `.bib` e ZIP usam os adaptadores e dependências corretos.
- [ ] Pacotes exportados compilam e seus resultados foram conferidos.
- [ ] Matriz normativa registra fontes, escolhas e cobertura implementada.
- [ ] Versão do perfil e limitações estão documentadas.

## 14. Extensões posteriores

Depois de concluir os dois perfis, criar variantes institucionais como pequenas
configurações ou adaptadores sobre a base TCC, quando as diferenças reais couberem
nesse mecanismo. Uma variante de artigo ou de composição diferente pode exigir
um perfil próprio.

Um futuro pacote comunitário poderá reutilizar descrição, adaptadores, schemas
e exemplos deste plano. A importação/publicação desses pacotes e a edição visual
de templates são tarefas separadas, com requisitos próprios de distribuição e
execução. A implementação inicial deve oferecer contratos claros para evoluir
nessa direção, mantendo o trabalho concentrado em Artbook e TCC ABNT.
