import { tiposDoPerfil } from '../blocks/catalogo.mts';
import { analisarBibTeX, dadosDaEntradaBibTeX } from '../bibtex.mts';
import { catalogoPadrao, type PerfilDocumento } from '../perfis/documento.mts';
import { FORMATO_NDJSON, FORMATOS_NDJSON_ACEITOS, parsear } from '../projeto.mts';
import type { ArquivoLocal, PastaLocal } from '../ui/armazem.mts';
import { gerarSchema } from './schema.mts';
import { gerarCliPython, REGEX_CONDICAO_INICIAL } from './cli-python.mts';
import { montarRegrasDoTemplate, SINTAXE_INLINE } from './instrucoes.mts';
import { EXEMPLO_NOTA_LATERAL } from './exemplo-nota-lateral.mts';
import { GUIA_RECURSOS, NOME_DO_GUIA } from './guia-recursos.mts';

/**
 * Versão dos arquivos gerados na pasta (AGENTS.md, skills, schema). É própria,
 * e não a das instruções do pacote colado: o texto daqui é outro (edição do
 * arquivo, não resposta no chat). Subir este número regrava os arquivos que
 * ainda têm o marcador de uma versão anterior.
 */
export const VERSAO_ARQUIVOS_INSTRUCOES = 30;
const MARCADOR = `gerado pelo editor Artbook: instrucoes v${VERSAO_ARQUIVOS_INSTRUCOES}`;

export interface ResultadoInstrucoesPasta {
  criados: string[];
  atualizados: string[];
  preservados: string[];
  erros: Array<{ arquivo: string; mensagem: string }>;
}

/**
 * Os tipos de bloco do perfil, cada um com a LINHA-MODELO pronta para copiar
 * (os padrões do catálogo, no formato do arquivo). Os pré-textuais ficam de
 * fora: o bloco já existe no projeto e só se edita.
 */
function listaDeTipos(perfil: string): string {
  return tiposDoPerfil(perfil).filter((tipo) => !tipo.tipo.startsWith('pretextuais-')).map((tipo) => {
    const linha = JSON.stringify({ i: 'bxxxxxxxx', T: tipo.chaveCurta || tipo.tipo, d: tipo.defaults });
    return `- ${tipo.nome} ("T":"${tipo.chaveCurta || tipo.tipo}"): ${tipo.descricao}\n  ${linha}`;
  }).join('\n');
}

/** Uma referência de exemplo, montada pelo mesmo código que o inspetor usa. */
function exemploDeReferencia(bibtex: string): string {
  const d = { bibtex, ...dadosDaEntradaBibTeX(analisarBibTeX(bibtex)) };
  return JSON.stringify({ i: 'bxxxxxxxx', T: 'r', d });
}
const BIBTEX_LIVRO = '@book{silva2020,\n  author = {Maria Silva and João Souza},\n  title = {Frutos do Brasil},\n'
  + '  edition = {2},\n  address = {São Paulo},\n  publisher = {Editora Exemplo},\n  year = {2020}\n}';
// Autoria institucional entre chaves duplas: sai inteira, sem virar "Sobrenome, Nome".
const BIBTEX_NORMA = '@book{abnt6118,\n  author = {{Associação Brasileira de Normas Técnicas}},\n'
  + '  title = {NBR 6118: projeto de estruturas de concreto -- procedimento},\n  address = {Rio de Janeiro},\n'
  + '  publisher = {ABNT},\n  year = {2014}\n}';

// Página da web: url e urldate viram "Disponível em: … Acesso em: …" na lista.
// Órgão com "and" no nome também vai entre chaves duplas (é UM autor).
const BIBTEX_ONLINE = '@online{nasa2024terra,\n  author = {{National Aeronautics and Space Administration}},\n'
  + '  title = {Blue Marble: imagem composta da Terra},\n  year = {2024},\n'
  + '  url = {https://science.nasa.gov/earth/earth-observatory/blue-marble/},\n  urldate = {2026-10-09}\n}';

/** Os campos do bloco de pré-textuais do perfil (ele não tem linha-modelo: já existe). */
function camposDosPretextuais(perfil: string): string {
  const tipo = tiposDoPerfil(perfil).find((t) => t.tipo.startsWith('pretextuais-'));
  if (!tipo) return '';
  const campos = Object.entries(tipo.defaults).map(([chave, valor]) => {
    if (Array.isArray(valor)) return `${chave} (lista de textos)`;
    if (typeof valor === 'boolean') return `${chave} (true/false)`;
    return chave;
  });
  return `
- Páginas pré-textuais: edite os campos do bloco ${tipo.tipo} que já existe
  ("T":"${tipo.chaveCurta || tipo.tipo}"). Os campos "tem…" (true/false) ligam e
  desligam páginas; o texto da página vai no campo de mesmo nome (ex.:
  temDedicatoria e dedicatoria). Palavras-chave e keywords vão separadas por
  ponto, como na ABNT ("Concreto armado. Vigas. NBR 6118."). Campos:
  ${campos.join(', ')}.`;
}

/** Formato e receitas do projeto, executados pela CLI Python gerada ao lado. */
function guiaDoArquivo(perfil: string): string {
  const pretextual = tiposDoPerfil(perfil).find((t) => t.tipo.startsWith('pretextuais-'));
  const AVISO_PRETEXTUAL = pretextual
    ? `\nA linha do bloco ${pretextual.tipo} (capa, resumo, apêndices) nunca pode sumir.` : '';
  const exemploNota = perfil === 'artbook' ? `
NOTA LATERAL AO LADO DE UM BLOCO
Use listar para encontrar o ID do bloco do texto principal. A ordem no arquivo
(--depois/--antes) não define o alinhamento entre as colunas: o vínculo fica em
dados.blocoLateral. Por exemplo, se o bloco escolhido tem ID bpar0001, grave em
nota-lateral.json (troque esse ID pelo real):
${JSON.stringify(EXEMPLO_NOTA_LATERAL)}
\`python3 artbook.py inserir --tipo nota-lateral --depois bpar0001 --dados-arquivo nota-lateral.json --simular\`
\`python3 artbook.py inserir --tipo nota-lateral --depois bpar0001 --dados-arquivo nota-lateral.json\`
\`python3 artbook.py conferir\`
Para reposicionar uma nota existente:
\`python3 artbook.py alterar --id ID_NOTA --set blocoLateral=ID_BLOCO --simular\`
Depois, execute o mesmo comando sem --simular. Para voltar à posição automática,
use \`alterar --id ID_NOTA --set blocoLateral=\`. O vínculo acompanha a paginação;
notas próximas são empilhadas sem sobreposição e, sem espaço, continuam na
próxima folha. Se o alvo for excluído, a nota continua no fluxo automático.
Recarregue o projeto no editor para conferir o alinhamento. Em templates de
uma coluna, a nota participa do texto principal e esse vínculo não alinha margens.
` : '';
  return `COMO EDITAR UM PROJETO
Edite o projeto com a CLI local \`python3 artbook.py\`, que valida cada mudança
antes de gravar. Requer Python 3.9 ou superior, sem pacotes externos. Rode os
comandos na pasta do projeto. Não edite projeto.ndjson diretamente nem responda
com o conteúdo no chat: use a CLI para gravar as mudanças.

COMANDOS DA CLI
- \`python3 artbook.py conferir\`: valida o arquivo e mostra seu SHA-256. Um pré-textual conhecido de outro perfil gera o aviso \`tipo_fora_do_perfil\` e é preservado ao editar outros blocos.
- \`python3 artbook.py listar\`: lista IDs e tipos existentes.
- \`python3 artbook.py estrutura\`: mostra capítulos e seções em árvore, com IDs e contagem de blocos.
- \`python3 artbook.py mostrar --capitulo 3\`: mostra os campos textuais de cada bloco do capítulo, com IDs e tipos.
- \`python3 artbook.py buscar "termo" --capitulo 3 --tipo paragrafo --campo texto\`: busca campos de conteúdo textual conhecidos pelo schema e mostra contexto, campo e ID. Campos desconhecidos, IDs, caminhos e metadados são preservados. Os filtros são opcionais; \`--campo\` pode ser repetido e aceita caminhos como \`tabela.linhas.0.0\`.
- \`python3 artbook.py substituir "antigo" "novo" --simular\`: lista previamente os blocos e campos que mudariam. Busca literal é o padrão; \`--regex\` habilita expressão regular, e o texto novo continua literal, inclusive as barras invertidas. Repita os filtros de \`buscar\`. Depois de conferir a prévia, use \`--aplicar\` para gravar; a CLI valida tudo e cria o backup normal. IDs, caminhos, etiquetas e vínculos ficam fora da substituição.
- Para editar textos longos num editor comum, exporte o capítulo, seção ou grupo com \`python3 artbook.py exportar-texto --capitulo 3 --saida capitulo.txt\` (ou use \`--secao ID\` / \`--grupo NOME\`). Edite o conteúdo entre os marcadores e importe com \`python3 artbook.py importar-texto --arquivo capitulo.txt --simular\`; revise a prévia e repita sem \`--simular\` para gravar. O arquivo preserva LaTeX, código e citações literalmente; IDs, tipos e campos não editados ficam intactos, e a ausência de um bloco não o exclui. O SHA-256 impede importar sobre mudanças feitas no projeto depois da exportação.
- Para salvar um grupo de exercício como pacote portátil, use \`python3 artbook.py modelo salvar --grupo exercicio-a --nome "Exercício A" --saida modelos/exercicio-a.zip --simular\`; revise a prévia e repita sem \`--simular\`. O ZIP contém manifesto, configuração \`m.material.grupos\` e as imagens locais usadas pelo grupo. Vínculos de nota lateral para IDs fora do grupo são recusados: inclua o bloco de destino ou remova o vínculo antes de salvar.
- Para inserir uma cópia em outro projeto, use \`python3 artbook.py modelo inserir --arquivo modelos/exercicio-a.zip --depois ID --simular\`; revise IDs, grupo, etiquetas, imagens e configuração na prévia e repita sem \`--simular\` para gravar. A CLI verifica se os tipos são compatíveis com o template de destino, cria IDs, renomeia etiquetas em conflito e remapeia vínculos e referências internas. Imagens iguais são reutilizadas; uma imagem diferente nunca é sobrescrita. A gravação cria o backup normal do projeto.
- Para agrupar uma sequência de blocos num exercício, use \`python3 artbook.py agrupar --grupo exercicio-a --de ID_INICIAL --ate ID_FINAL\` (ou repita \`--id\`). O grupo é a UNIDADE: \`mover-grupo --grupo exercicio-a --depois ID\` move o exercício inteiro, \`duplicar --grupo exercicio-a\` cria uma cópia com IDs e etiquetas novos (vínculos internos remapeados, referências externas preservadas) e \`desagrupar --grupo exercicio-a\` só tira o nome — não apaga bloco nenhum. Para mover uma seção com todo o conteúdo, \`mover-secao --id ID_SECAO --fim\`; para um capítulo inteiro, \`mover-capitulo --numero 2 --depois ID\`.
- Operações estruturais: \`dividir --id ID\` quebra o parágrafo pelas linhas em branco; \`juntar --id ID1 --id ID2\` junta parágrafos consecutivos e as notas laterais do removido passam a apontar para o que ficou; \`converter-lista --id ID --marcada nao\` vira uma linha de texto em um item; \`vincular-nota --nota ID_NOTA --bloco ID_BLOCO\` e \`desvincular-nota --nota ID_NOTA\` alinham a nota lateral a um bloco (ou devolvem à posição automática).
- Diagramas a partir de JSON, sem IA e sem rede: \`python3 artbook.py diagrama --dados diagrama.json --largura-mm 80 --saida previa.tikz\` grava o TikZ para conferir; use \`--inserir-depois ID\` para criar a figura e \`--atualizar ID_FIGURA\` para regerar a existente (o ID do bloco não muda). \`--simular\` valida e rasteriza sem gravar. Tipos: cronograma, linha-do-tempo, passos, composição genérica, vetores, matriz, distribuição de trabalho e fluxograma. O JSON dos tipos comuns fica comentado no TikZ. Com \`--png\` (sem valor) o PNG local é anexado à Figura; isso requer TeX Live (xelatex, pdftoppm, standalone e TikZ).

- Para composições com imagens reutilizáveis, o JSON usa \`resources: [{id, imagem}]\`, \`instancias: [{id, recurso, rotulo, estado, x?, y?}]\` e \`setas: [{de, para, rotulo?, estilo?}]\`. Exemplo: \`resources\` aponta para \`imagens/pessoa.svg\`; duas instâncias podem reutilizar o mesmo recurso. Coordenadas \`x\` e \`y\` são centros em milímetros; sem elas a CLI distribui os cartões em grade. A CLI rejeita cortes, cartões sobrepostos e altura superior a 240 mm. SVG requer ImageMagick com delegate RSVG; só referências locais e fragmentos internos são aceitos. Ao inserir com \`--png\`, \`d.diagrama\` conserva a fonte estruturada e os SVGs originais; os PNGs relativos usados pelo TikZ também viajam em modelos. Para regerar depois de importar o modelo, exporte \`d.diagrama\` para JSON e use \`--atualizar ID_FIGURA --png\`.
- Conferência: \`conferir --alerta-titulos-vazios --alerta-paragrafos-repetidos --alerta-exercicio-sem-resolucao\` liga os alertas OPCIONAIS (informam, não reprovam) e \`--limite-codigo N\` troca o limite de colunas de código (padrão 37; a gravação RECUSA linha maior, sem truncar; 0 desliga).
- Linha do tempo (figura EDITÁVEL, \`"T":"L"\`): grave em linha.json e insira com \`python3 artbook.py inserir --tipo linha-do-tempo --depois ID --dados-arquivo linha.json --simular\` (repita sem \`--simular\` para gravar). Editar uma existente é \`alterar --id ID --dados-arquivo linha.json\`.
  {"eventos":"Início do projeto | 2024\nPrimeiro protótipo | 2025\nEntrega final | 2026 | marco","escala":"sequencia","orientacao":"horizontal","mostrarDatas":true,"legenda":"Linha do tempo do projeto.","credito":"Autoria Própria","etiqueta":"fig:tempo"}
  Em \`eventos\` vai UMA LINHA POR EVENTO, no formato \`Rótulo | data | marco\`: o terceiro campo é opcional e desenha o círculo cheio do marco (entrega, defesa, publicação); o mínimo é 2 e o máximo 12 eventos. \`escala\` é \`sequencia\` (posição pela ordem) ou \`proporcional\` (pela data, que entende \`2024\`, \`2025-1\`, \`2025-02-15\`, \`15/02/2025\`, \`mar/2025\`, \`2025-S2\` e \`08:30\`); sem data reconhecível a figura avisa e sai em sequência. \`orientacao\` é \`horizontal\`, \`vertical\` ou \`datas-a-esquerda\` (vertical com as datas numa coluna à esquerda), e \`mostrarDatas\` liga/desliga as datas. \`ocultarAviso\` (opcional) em \`true\` tira da figura o aviso de espaçamento ilustrativo. O Python NÃO desenha: o site gera o SVG da folha e o TikZ do \`.tex\` — não grave imagem nem TikZ neste bloco.
- \`python3 artbook.py tipos --tipo paragrafo\`: mostra campos e defaults.
- Para texto longo ou LaTeX, grave o texto literal em arquivo UTF-8 e use
  \`python3 artbook.py inserir --tipo paragrafo --depois ID --campo texto --texto-arquivo texto.txt\`.
- Para mudar campos de um bloco, use \`alterar --id ID --dados-arquivo dados.json\`;
  para mover/remover, use \`mover --id ID --depois OUTRO_ID\` ou
  \`remover --id ID\`. Faça \`conferir\` novamente ao terminar.
- Para mais de uma mudança que dependa das anteriores, componha um plano JSON
  com \`operacoes\` e rode \`python3 artbook.py aplicar --plano plano.json --simular\`.
  Se a simulação estiver correta, rode de novo sem \`--simular\`. Cada operação
  de inserção aceita \`alias\`, e as seguintes podem referenciar \`depois_ref\` ou
  \`antes_ref\`. O arquivo só é gravado quando o plano inteiro passa.
- A CLI cria \`projeto.ndjson.backup\` antes de gravar. A saída JSON informa o caminho em \`backup\` e oferece \`recuperacao.comando\`: ele copia o backup para um arquivo recuperado com nome único e valida a cópia com \`conferir\`, sem sobrescrever o projeto atual. Confira o arquivo recuperado antes de usá-lo.
  Não edite o código do editor Artbook; \`artbook.py\` é a interface deste projeto.

MATERIAL DO ALUNO E DO PROFESSOR
- Cada bloco pode levar \`_papel\` no \`d\`: "enunciado", "dica", "resolucao" ou "orientacao". A versão do aluno omite dica, resolução e orientação (configurável); NADA é deduzido do texto — sem marcação, o bloco entra em todas as versões.
- O exercício é um GRUPO, não um tipo de bloco: os blocos com o mesmo \`_grupo\` (ex.: "exercicio-a") formam a unidade que se move, duplica e oculta. Os atributos do grupo moram em \`m.material.grupos\`: {"tipo":"proposto","titulo":"","papel":null,"ocultoNaImpressao":false} (tipo: proposto, resolvido, dupla ou outro; \`outro\` não entra no recorte de exercícios).
- A configuração do documento mora no CABEÇALHO, em \`m.material\`: {"versao":"professor" ou "aluno","somenteExercicios":true ou false,"layout":"uma-coluna" ou "duas-colunas","ocultosNoAluno":["dica","resolucao","orientacao"],"grupos":{…}}. A CLI não reescreve o cabeçalho: use o site (Documento → Material) e preserve o que já existe ao montar o projeto.
- As atividades são respondidas NO PAPEL. Use o bloco "espaco-resposta" ("T":"R") com \`rotulo\`, \`linhas\` (1 a 30) e \`estilo\` ("linhas", "quadriculado" ou "caixa"). Não existe campo de resposta no site; o bloco imprime as linhas para o aluno escrever à mão.
- O campo opcional \`resposta\` do "espaco-resposta" é o GABARITO do professor: sai dentro do espaço e some na versão do aluno sem mudar a altura, então as duas versões ficam com o mesmo layout. Conta como resolução no alerta \`exercicio_sem_resolucao\`.
- "diagrama-cuda" (a linha usa \`"T":"diagrama-cuda"\`, sem chave curta) é uma figura configurável: grid/bloco em 1D–3D, \`n\` para a regra i < n, \`modo\` (estrutura, indices, trabalho), \`destaques\` (índices separados por vírgula) e textos de legenda/crédito/etiqueta. O desenho é derivado dos dados — nunca guarde só a imagem.

O ARQUIVO projeto.ndjson
- UTF-8, um objeto JSON por linha. Sem colchetes em volta e sem vírgula entre
  as linhas. Nunca reformate o arquivo inteiro.
- Linha 1 é o cabeçalho ({"f":"${FORMATO_NDJSON}",...,"p":{"id":"${perfil}",...}}).
  Não altere. (Projetos antigos podem trazer "artbook/ndjson/1"; também é válido.)
- Cada linha seguinte é um bloco, na ordem em que aparece no documento:
  {"i":"<id>","T":"<tipo>","d":{<campos>}}
  - "i": id único. A CLI gera IDs para blocos novos. Nunca mude o id de um bloco existente.
  - "T": o tipo, como na lista abaixo (ex.: "p" para parágrafo). Nunca escreva
    "tipo" e "dados" por extenso.
  - "d": os campos. Pode omitir os que não usar: o editor completa com o padrão.

TIPOS DE BLOCO DESTE TEMPLATE (copie a linha-modelo e troque os valores)
${listaDeTipos(perfil)}
${exemploNota}

RECEITAS
- Mudar um texto: use \`alterar\` com o ID e o campo; a CLI mantém "i" e "T".
- Inserir um bloco: use \`inserir\` e indique \`--depois ID\`, \`--antes ID\` ou \`--fim\`.
- Remover um bloco: use \`remover --id ID\`. Mover: use \`mover\` com o ID e destino.
- Capítulo ("T":"c") e seção ("T":"s") são blocos: o conteúdo deles são as
  linhas que vêm depois, até o próximo capítulo ou seção. A numeração é
  automática, na ordem do arquivo: o primeiro "T":"c" é o capítulo 1
  (normalmente a Introdução), o segundo é o capítulo 2, e assim por diante; as
  seções de cada capítulo são 1.1, 1.2… Quem fala em "capítulo 1" quer dizer o
  primeiro "T":"c" do arquivo, seja qual for o título dele.
- O nível do título vem do número: X é capítulo ("T":"c"), X.Y é seção
  ("T":"s"), X.Y.Z é subseção ("T":"subsecao") e X.Y.Z.W é subsubseção. Um
  título que o roteiro numera "3.4" é SEÇÃO, mesmo depois de outras seções.
  Não escreva o número no título: ele é automático.
- Referência bibliográfica (ABNT): um bloco "T":"r", em qualquer lugar do
  arquivo (a lista de Referências é montada sozinha, em ordem alfabética, só com
  as obras citadas). Preencha d.bibtex com a entrada BibTeX completa E os campos
  derivados dela, iguais ao exemplo: chave (a MESMA que vem depois de @book{ no
  BibTeX — troque as duas juntas ao copiar o exemplo — e única), autor
  ("Sobrenome, Nome"; vários separados por "; "), titulo, ano e detalhes
  (edição, "Local: Editora", volume, páginas, ano — separados por ". "):
  ${exemploDeReferencia(BIBTEX_LIVRO)}
  Norma técnica (autoria de uma instituição, entre chaves duplas no BibTeX):
  ${exemploDeReferencia(BIBTEX_NORMA)}
  Para citar, escreva \\cite{chave} (autor e ano entre parênteses, ou [1] se o
  template autoral estiver no sistema numérico) ou
  \\citeonline{chave} (autor no texto) dentro de um campo de texto. Não
  escreva a citação nem a lista de referências à mão.
- Texto acadêmico cita o que menciona: ao falar de uma norma, livro ou artigo
  ("segundo a NBR 6118…"), ponha \\cite{chave} ou \\citeonline{chave} ali
  mesmo. Se a obra ainda não estiver nas referências, crie o bloco "T":"r" dela
  na mesma edição. Não invente obras: use só as que você tem certeza de que
  existem, com os dados que o usuário deu ou que são de conhecimento comum.
- Não invente resultados: medições, ensaios, levantamentos, custos reais ou
  saídas de programas (FTOOL, SAP2000, Excel…) que ninguém rodou. Se o pedido
  precisar de um dado que você não tem, escreva o texto em volta e deixe o lugar
  marcado com [PREENCHER: o que falta] (na tabela, na célula), e avise o usuário
  no fim. Cálculos que você mesmo fez a partir dos dados do trabalho podem
  entrar — confira as contas e as unidades.
- Pedido de REVISÃO (revisar, conferir, corrigir, padronizar, "garantir que…"),
  e não de texto novo: não escreva nenhum parágrafo falando da revisão — mude os
  blocos que precisam. Para revisar citações e referências, rode a conferência
  (CONFERIR ANTES E DEPOIS) e trate cada linha que ela mostrar: NORMA
  MENCIONADA SEM CITAÇÃO → ponha \\citeonline{chave} ou \\cite{chave} naquele
  bloco; CHAVE DO BIBTEX DIFERENTE → troque a chave do BIBTEX (a que vem depois
  de @book{) pela de d.chave, que é a que o texto cita; CITAÇÃO SEM REFERÊNCIA →
  crie o "T":"r". Repita até a conferência não mostrar mais nada.
- Listas são um bloco próprio ("T":"l"): um item por linha em d.itens, sem "-"
  nem número no começo; "marcada":"sim" para marcadores, "nao" para lista
  numerada. Subitem é uma tabulação (\\t no JSON) no começo da linha, até 3.
  Nunca escreva "- item" ou "1. item" dentro de um parágrafo: divida
  em parágrafo, lista e parágrafo.
- FIGURAS E ARQUIVOS DE IMAGEM
  Quando a tarefa pedir ou se beneficiar claramente de uma imagem, você pode
  criar a pasta \`imagens/\` dentro da pasta do projeto (por exemplo, rode
  \`mkdir -p imagens\`), criar nela uma imagem pertinente e inserir a figura no
  documento. Prefira uma ilustração original feita por você ou por uma
  ferramenta de geração disponível. Salve-a como PNG ou JPEG com nome único e
  simples, por exemplo \`imagens/projeto-metodo-a7f2.png\`; nunca sobrescreva,
  renomeie nem apague uma imagem já usada pelo projeto. O caminho é relativo à
  pasta que contém \`projeto.ndjson\` e \`artbook.py\`: grave em
  \`<projeto>/imagens/arquivo.png\`, não em \`frontend/imagens/\`, na pasta-raiz
  do repositório ou na pasta atual do agente por engano. No campo \`d.imagem\`
  escreva exatamente \`imagens/arquivo.png\`: sem barra inicial, caminho absoluto,
  \`./\`, espaços ou subpastas extras. Use nomes únicos com letras ASCII,
  números, ponto, hífen ou sublinhado. A imagem precisa existir no disco antes
  de gravar o bloco com a CLI.
  Para imagens externas, use apenas material em domínio público ou com licença
  que permita o uso pretendido, e cite a fonte como manda CITAR A FONTE DE UMA
  FIGURA (abaixo). Se não conseguir confirmar os direitos, se houver dúvida
  sobre qual imagem ou representação científica usar, ou se a escolha envolver
  pessoa real, logotipo ou imagem institucional, pergunte ao usuário antes de
  escolher ou incluir. Não trate uma imagem encontrada publicamente na web como
  livre para reutilização.
  Na figura ("T":"f"), \`d.imagem\` é o caminho relativo, por exemplo
  \`imagens/diagrama-metodo.png\`; preencha \`d.legenda\` e \`d.credito\`. Para uma
  imagem criada pelo agente, indique autoria própria e que foi gerada por IA
  quando aplicável; para uma imagem externa, cite a fonte (CITAR A FONTE DE UMA
  FIGURA, abaixo).
  Exemplo completo, rodado na pasta do projeto (substitua \`ID\` por um bloco
  existente ou use \`--fim\`):
  \`mkdir -p imagens\`
  Crie/salve primeiro o arquivo \`imagens/projeto-metodo-a7f2.png\` e confirme
  que ele não está vazio: \`test -s imagens/projeto-metodo-a7f2.png\`.
  Grave \`figura.json\` como objeto JSON, sem cercas Markdown:
  \`{"imagem":"imagens/projeto-metodo-a7f2.png","figuraLargura":"","legenda":"Fluxo do método proposto.","credito":"Autoria própria (imagem gerada por IA)","etiqueta":"fig:metodo"}\`
  Valide antes e depois grave:
  \`python3 artbook.py inserir --tipo figura --fim --dados-arquivo figura.json --simular\`
  \`python3 artbook.py inserir --tipo figura --fim --dados-arquivo figura.json\`
  \`python3 artbook.py conferir\`
  Se a simulação disser \`imagem_ausente\`, pare: confirme a pasta atual com
  \`pwd\`, confirme o nome e rode \`test -s imagens/projeto-metodo-a7f2.png\`.
  Não contorne a validação usando caminho absoluto. Reabra/recarregue o projeto
  no site para ver a imagem; para projetos numa pasta local selecionada, o site
  lê os bytes de \`<projeto>/imagens/\` com a permissão da pasta escolhida. Ao
  exportar o pacote LaTeX pelo site, as imagens locais citadas também são
  incluídas no ZIP.
  d.etiqueta "fig:nome" permite citar com \\ref{fig:nome}.
${perfil === 'artbook' ? `- No Artbook, mantenha as pranchas de composição como páginas inteiras.` : `- Figuras com subfiguras (a), (b): use UM bloco Prancha ("T":"P") como figura composta.
  Na interface, use Inserir → Figuras, tabelas e código → Figura com subfiguras.
  O botão cria duas partes; + subfigura acrescenta outras. O título geral é um
  campo normal do inspetor, disponível também ao selecionar uma parte.
  Cada linha com figura vira uma parte, em ordem alfabética; preencha legendaFigura,
  credito e etiqueta em cada parte. Use d.titulo para o título geral. O sistema
  numera a figura e as letras automaticamente; não escreva (a)/(b) manualmente.
  Cada linha pode ter figura.tipo "imagem", "equacao", "tikz" ou "grafico".
  Para equações estáticas, preencha equacaoLatex. Para TikZ, grave figura.tikz
  com o fonte e figura.imagem vazio. Ao abrir/recarregar o projeto, o site
  compila o desenho automaticamente, salva o PNG e preenche figura.imagem.
  Se a pasta precisar de permissão, o bloco aguarda; em uma sala colaborativa,
  a compilação é manual. O usuário pode selecionar a parte, escolher "Desenho
  TikZ" e usar "Compilar TikZ e inserir na subfigura" no inspetor: Compilar,
  depois Inserir imagem. Para refazer um desenho com PNG existente, use esse
  editor ou altere o fonte e limpe figura.imagem para solicitar geração automática.
  A CLI Python grava/valida o fonte; ela não executa o compilador TikZ.
  Nunca invente caminho de PNG nem copie um caminho blob: para o documento.
  Para gráfico de equação, use figura.tipo "grafico", figura.equacaoLatex com
  uma expressão plotável e figura.grafico com tipo, altura e opções. Exemplo de
  mapa de contorno: {"tipo":"grafico","equacaoLatex":"z=x^2-y^2",
  "grafico":{"tipo":"contour_map","altura":60,"opcoes":{"showGrid":true,
  "palette":"viridis","enforce1to1":false}}}. O editor desenha o gráfico dinamicamente na página;
  a exportação LaTeX gera e guarda o PNG em figura.graficoPng. Não escreva
  figura.graficoPng manualmente nem substitua esse cache. Use etiqueta, legendaFigura
  e credito da própria parte; o número e a letra (a), (b)… são automáticos.
  figuraLargura é relativa à célula: "1" ocupa toda a largura disponível e
  "0.75" ocupa 75%. A composição acadêmica usa duas partes por fileira,
  centralizadas verticalmente; diminuir a largura não cria uma terceira coluna.
  enforce1to1: false libera a proporção dos eixos em contour_map para preencher
  o painel retangular; true mantém a escala 1:1. Essas opções são booleanos,
  não textos. O PNG exportado respeita a largura, altura e opções do gráfico.
`}- CITAR A FONTE DE UMA FIGURA (imagem tirada de site, artigo, livro, banco de
  imagens). A fonte é uma CITAÇÃO no crédito, e a obra é uma referência ABNT,
  que o editor põe sozinho na página de Referências (só entra lá obra citada):
  1. Crie a referência ("T":"r") da página ou obra, com a URL COMPLETA e a data
     de acesso no BibTeX (url e urldate no formato AAAA-MM-DD). Na lista ela
     sai "… Disponível em: <URL>. Acesso em: 9 out. 2026.". Página da web:
  ${exemploDeReferencia(BIBTEX_ONLINE)}
     Autoria institucional vai entre chaves duplas, como acima: o nome sai
     inteiro, mesmo com "and" ou "e" dentro.
  2. No crédito da figura (d.credito; numa subfigura da prancha,
     figura.credito), escreva \\citeonline{chave}, ou
     "Adaptado de \\citeonline{chave}" se a imagem foi modificada. Use
     \\citeonline, e não \\cite: o template já põe o crédito entre parênteses
     ou depois de "Fonte:", e \\cite daria "((AUTOR, 2024))".
  A URL mora SÓ na referência: não escreva URL, nome do site, "Fonte:" nem
  parênteses no crédito ou na legenda. Desenho feito por você: crédito
  "Autoria Própria", sem referência. A conferência e o artbook.py acusam
  CITAÇÃO SEM REFERÊNCIA (citacao_sem_referencia) se faltar o "T":"r".
- Número decimal dentro de LaTeX (bloco de equação ou entre $…$): a vírgula
  vai entre chaves, 0{,}8 — escrito 0,8 a fórmula mostra "0, 8".
- Equação como figura (gráfico): no bloco da equação ("T":"e") acrescente
  d.figura. O gráfico toma o lugar da equação, e ela vira a legenda da figura.
  Para desenhar, cada parte do latex separada por vírgula tem UMA igualdade,
  com números no lugar das constantes: "M(x) = 10x(5-x)" desenha;
  "M(x) = \\frac{q x (L-x)}{2} = 10x(5-x)" (duas igualdades na mesma parte,
  constantes q e L) e "y = 2x \\text{ kN}" (unidade) NÃO desenham. Ponha a
  fórmula geral numa equação comum logo antes, e a unidade no texto. Várias
  partes só existem quando o gráfico pede: uma por coordenada nas curvas
  paramétricas, e a equação mais as condições iniciais na EDO.
  O tipo (d.figura.tipo) depende da forma da equação. Cada exemplo abaixo
  desenha como está:
  explicit_2d            y = \\sin(x) + 0{,}5x   (curva implícita também: x^2 + y^2 = 4)
  polar                  r = 1 + \\cos\\theta
  parametric_2d          x(t) = \\cos t, y(t) = \\sin(2t)
  linear_constraint      3x + 2y \\le 12   (a região da inequação; \\ge também)
  definite_integral      \\int_0^2 x^2\\,dx   (a área sob a curva, sombreada)
  indefinite_integral    \\int \\cos(x)\\,dx   (a curva, com as partes positiva e negativa)
  ode_1st, ode_2nd       EDO com condição inicial (item seguinte)
  surface_3d             z = x^2 - y^2   (superfície 3D)
  contour_map            z = x^2 - y^2   (a mesma equação, como curvas de nível)
  surface_3d_pm          x^2 + y^2 + z^2 = 1   (as duas metades, ±: esfera, elipsoide)
  parametric_3d          x(t) = \\cos t, y(t) = \\sin t, z(t) = 0{,}2t   (curva no espaço)
  parametric_surface_3d  \\vec{r}(u,v) = (u, v, u^2 - v^2)
  vector_field_2d        \\vec{F}(x,y) = (-y, x)   (linhas de corrente, parado; animação opcional)
  vector_field_3d        \\vec{F}(x,y,z) = (y, -x, 0{,}5z)
  pde_heat               u_t = 0{,}1 u_{xx}   (equação do calor, u(x, t) como superfície)
  Nas integrais, a função vai com parênteses: \\sin(x)\\,dx desenha, \\sin x\\,dx não.
  "altura" é em mm (20 a 160; recomendado 40 a 80; padrão 60). Exemplo:
  "figura":{"tipo":"explicit_2d","altura":60,"opcoes":{"windowXMin":"0","windowXMax":"6","windowYMin":"0","windowYMax":"5","showGrid":true}}
  "opcoes" é opcional (o editor enquadra sozinho); números vão como texto ("6"):
  - 2D, integrais e EDOs: windowXMin, windowXMax, windowYMin, windowYMax
    enquadram o que já foi calculado;
  - superfícies, contorno, calor e campos vetoriais: domainXMin, domainXMax,
    domainYMin, domainYMax (e domainZMin, domainZMax no campo 3D) definem a
    região calculada;
  - showGrid, showAxisLabels, showLegend, showColorbar: true/false; palette nos
    coloridos: "viridis", "plasma", "inferno", "cividis", "jet", "spectral"…
    \`python3 artbook.py tipos --tipo equacao\` mostra tudo.
  - ANIMAÇÃO: só o vector_field_2d anima, e ele já vem PARADO (linhas de
    corrente, useStreamlines true), que é o certo para uma folha que se lê e se
    imprime. Não ponha useStreamlines no arquivo. Só se o pedido for
    explicitamente de animação, use "opcoes":{"useStreamlines":false}, e aí
    particleCount (100 a 4000), particleSpeed (0.1 a 3) e trailLength (0.5 a
    0.99) ajustam as partículas. Os outros tipos não animam (os 3D só giram
    quando o leitor arrasta).
  Troque d.etiqueta para "fig:nome" para citar com \\ref{fig:nome}. Para voltar
  a ser equação, apague d.figura.
- EDO com condição inicial e o gráfico da solução: UM bloco de equação, com a
  EDO e, depois de vírgula, a condição inicial, no mesmo latex. Com
  d.figura.tipo "ode_1st" (1ª ordem) ou "ode_2nd" (2ª ordem), o editor resolve
  a EDO e desenha a solução que passa pela condição, com o ponto inicial
  marcado; a equação vira a legenda. Regras:
  - derivada como y' e y'' ou \\frac{dy}{dt}; a variável pode ser outra
    (x'' + 4x = 0, \\frac{dN}{dt} = 0{,}3N). Na 1ª ordem, y' desenha y(x); para
    o eixo ser o tempo, escreva \\frac{dy}{dt} (no JSON, "\\\\frac{dy}{dt}");
  - 1ª ordem leva uma condição, y(0) = 1; 2ª ordem leva DUAS, y(0) = 1, y'(0) = 0;
    o instante pode não ser zero, y(2) = 3;
  - separe com vírgula: nunca \\quad, \\text nem uma equação para cada condição;
  - coeficientes são números (0{,}8y, não ky): ponha a EDO geral com letras
    numa equação comum logo antes, se quiser mostrá-la;
  - opcoes: windowXMin/windowXMax é o intervalo de tempo e windowYMin/windowYMax
    o de y (texto com número; opcional, o editor enquadra sozinho).
  Com a CLI, grave os dados em dados.json e rode
  \`python3 artbook.py inserir --tipo equacao --depois ID --dados-arquivo dados.json\`.
  1ª ordem (crescimento logístico):
  {"latex":"y' = 0{,}8y(1-y), y(0) = 0{,}1","numerada":"sim","etiqueta":"fig:logistica","figura":{"tipo":"ode_1st","altura":60,"opcoes":{"windowXMin":"0","windowXMax":"10","windowYMin":"0","windowYMax":"1.2"}}}
  2ª ordem (oscilador amortecido):
  {"latex":"y'' + 0{,}3y' + 4y = 0, y(0) = 1, y'(0) = 0","numerada":"sim","etiqueta":"fig:oscilador","figura":{"tipo":"ode_2nd","altura":60}}
  A CLI avisa edo_sem_condicao_inicial (falta a condição; na 2ª ordem, falta
  y'(0)) e equacao_figura_nao_desenha (sobrou mais de uma igualdade, \\quad ou
  \\text): corrija o latex até \`conferir\` não mostrar mais nada. Cite a figura
  no texto com \\ref{fig:logistica}.${camposDosPretextuais(perfil)}

${SINTAXE_INLINE}
COMO GRAVAR SEM PERDER NADA (o jeito recomendado)
Use Python para inserir e editar blocos: o script lê o arquivo inteiro, mexe só
no que foi pedido e grava de novo, e o json.dumps cuida das aspas e das barras
invertidas. Escreva os textos entre r"""...""" para o LaTeX ficar como está
(\\frac{a}{b}, \\cite{chave}, \\ref{fig:x}). Rode os scripts na pasta do projeto.

Inserir blocos depois de um bloco existente (DEPOIS_DE é o "i" dele; None
acrescenta no fim do arquivo):
python3 - <<'PY'
import json
ARQ, DEPOIS_DE = 'projeto.ndjson', 'id-do-bloco-anterior'
novos = [
    {"i": "bq7k2m9xa", "T": "p", "d": {"texto": r"""Texto com $\\frac{a}{b}$ e \\cite{chave}."""}},
]
linhas = open(ARQ, encoding='utf-8').read().splitlines()
pos = len(linhas) if DEPOIS_DE is None else 1 + next(n for n, l in enumerate(linhas) if json.loads(l).get('i') == DEPOIS_DE)
linhas[pos:pos] = [json.dumps(b, ensure_ascii=False, separators=(',', ':')) for b in novos]
open(ARQ, 'w', encoding='utf-8').write('\\n'.join(linhas) + '\\n')
PY

Mudar campos de um bloco existente (o "i" e o "T" ficam):
python3 - <<'PY'
import json
ARQ, ID = 'projeto.ndjson', 'id-do-bloco'
mudar = {"texto": r"""Texto novo."""}
linhas = open(ARQ, encoding='utf-8').read().splitlines()
for n, l in enumerate(linhas):
    o = json.loads(l)
    if o.get('i') == ID:
        o['d'].update(mudar)
        linhas[n] = json.dumps(o, ensure_ascii=False, separators=(',', ':'))
open(ARQ, 'w', encoding='utf-8').write('\\n'.join(linhas) + '\\n')
PY

Sem Python, editando à mão: nunca troque uma linha existente por linhas novas.
Para acrescentar depois de uma linha, o texto novo tem que conter a linha
antiga INTEIRA e, depois dela, as novas. Para revisar um bloco que você acabou
de escrever, mude a linha dele; não escreva outra com o mesmo "i". Nunca
reescreva o arquivo inteiro.${AVISO_PRETEXTUAL}

CONFERIR ANTES E DEPOIS
Rode na pasta do projeto ANTES de editar e anote o número de blocos; rode de
novo DEPOIS:
python3 - <<'PY'
import json, collections
objs = [json.loads(l) for l in open('projeto.ndjson', encoding='utf-8') if l.strip()]
assert objs[0].get('f') in ('${FORMATOS_NDJSON_ACEITOS.join("', '")}',), 'a linha 1 tem que ser o cabeçalho'
ids = collections.Counter(o.get('i') for o in objs[1:])
print(len(objs) - 1, 'blocos | ids repetidos:', [i for i, c in ids.items() if c > 1] or 'nenhum')
import re
chaves = {o['d'].get('chave') for o in objs[1:] if o.get('T') == 'r'}
for o in objs[1:]:
    d = o.get('d', {})
    texto = ' '.join([str(d.get(c, '')) for c in ('texto', 'itens', 'legenda', 'corpo', 'credito')] + [str((l.get('figura') or {}).get(c, '')) for l in (d.get('linhas') or []) if isinstance(l, dict) for c in ('credito', 'legendaFigura')])
    citadas = [k.strip() for g in re.findall(r'\\\\cite(?:online)?\\{([^}]*)\\}', texto) for k in g.split(',')]
    if [k for k in citadas if k not in chaves]: print('CITAÇÃO SEM REFERÊNCIA em', o['i'], [k for k in citadas if k not in chaves])
    if re.search(r'\\bNBR ?\\d', texto) and not citadas: print('NORMA MENCIONADA SEM CITAÇÃO em', o['i'])
    m = re.match(r'\\s*@\\w+\\s*\\{\\s*([^,\\s]+)', str(o.get('d', {}).get('bibtex', '')))
    if o.get('T') == 'r' and m and m.group(1) != o['d'].get('chave'): print('CHAVE DO BIBTEX DIFERENTE DE d.chave em', o['i'], m.group(1), o['d'].get('chave'))
    latex = str(o.get('d', {}).get('latex', ''))
    figura = o['d'].get('figura') if o.get('T') == 'e' else None
    tipo = str(figura.get('tipo', '')) if isinstance(figura, dict) else ''
    partes = re.split(r',(?![^{(]*[})])', latex)
    ci = len(re.findall(r"${REGEX_CONDICAO_INICIAL}", latex))
    if figura and (any(p.count('=') > 1 for p in partes) or '\\\\text' in latex or '\\\\quad' in latex or ('integral' in tipo and re.search(r'\\\\(?:sin|cos|tan|ln|log|exp)(?![a-zA-Z(^\\\\])', latex))): print('EQUAÇÃO-FIGURA QUE NÃO DESENHA em', o['i'])
    elif (tipo == 'ode_1st' and ci < 1) or (tipo == 'ode_2nd' and ci < 2): print('EDO SEM CONDIÇÃO INICIAL em', o['i'])
PY
Depois de editar, o total tem que ser o de antes + os blocos que você
acrescentou − os que o pedido mandou apagar, sem ids repetidos. Se não bater,
você apagou ou duplicou uma linha por engano: corrija antes de terminar.
Se aparecer CITAÇÃO SEM REFERÊNCIA, crie o bloco "T":"r" da obra; se aparecer
NORMA MENCIONADA SEM CITAÇÃO num bloco que você escreveu ou mudou, ponha o
\\citeonline{chave} (ou \\cite{chave}) da norma nele. Se aparecer CHAVE DO BIBTEX
DIFERENTE, troque a chave do BibTeX pela de d.chave (é a que o texto cita). Se
aparecer EQUAÇÃO-FIGURA QUE NÃO DESENHA, deixe uma só igualdade em cada parte
separada por vírgula, com números e sem unidade nem \\quad, e, nas integrais, a
função entre parênteses (\\sin(x)\\,dx). Se aparecer EDO SEM CONDIÇÃO
INICIAL, ponha a condição depois de vírgula: ", y(0) = 1" (2ª ordem:
", y(0) = 1, y'(0) = 0"). Rode de novo até sumirem.
Em JSON escrito à mão, aspas dentro de texto viram \\" e cada barra invertida do
LaTeX vira duas (ex.: "\\\\cite{chave}", "\\\\frac{a}{b}"): "\\frac" com uma barra
só vira um caractere de controle e estraga a fórmula.
Ao terminar, avise que o projeto deve ser recarregado no Artbook. Não edite
projeto.ndjson.backup nem apague arquivos de imagens/.`;
}

function conteudoDosArquivos(textoProjeto: string): Record<string, string> {
  const lido = parsear(textoProjeto);
  const perfil = lido.ok ? String(lido.projeto.estilo?.id || 'artbook') : 'artbook';
  const referencias = lido.ok
    ? (lido.projeto.blocks ?? []).filter((bloco) => bloco.tipo === 'referencia')
      .map((bloco) => String(bloco.dados?.chave || '')).filter(Boolean)
    : [];
  const refs = referencias.length ? referencias.join(', ') : '(nenhuma referência cadastrada)';
  const marcadorPerfil = `<!-- artbook-template: ${perfil} -->`;
  const regrasTemplate = montarRegrasDoTemplate(perfil);
  const agents = `<!-- ${MARCADOR} -->
${marcadorPerfil}
# Instruções para agentes de edição do Artbook

O template deste projeto é \`${perfil}\`. Não troque o template.

${guiaDoArquivo(perfil)}

REFERÊNCIAS JÁ CADASTRADAS (chaves para \\cite)
${refs}

REGRAS DO TEMPLATE
${regrasTemplate}

OUTROS ARQUIVOS
O schema de cada linha está em \`artbook.schema.json\`. A skill deste projeto fica em \`.claude/skills/editar-projeto-artbook/SKILL.md\` (e em \`.agents/skills/\`). O guia de uso dos recursos (exercícios, material do aluno/professor, resposta impressa, diagrama CUDA, diagramas por JSON e comandos da CLI) está em \`GUIA-RECURSOS.md\`, nesta mesma pasta. Não apague \`projeto.ndjson.backup\`: ele guarda a versão anterior ao último salvamento.
`;
  const skill = `---
name: editar-projeto-artbook
description: Editar o conteúdo deste projeto Artbook (texto, capítulos, tabelas, figuras, equações, gráficos de funções e de EDO com condição inicial, referências, páginas pré-textuais, apêndices) gravando direto em projeto.ndjson.
---
<!-- ${MARCADOR} -->
${marcadorPerfil}
# Skill: editar projeto Artbook

Template deste projeto: \`${perfil}\`. Chaves de referências já cadastradas: ${refs}.

${guiaDoArquivo(perfil)}

REGRAS DO TEMPLATE
${regrasTemplate}
`;
  const claude = `<!-- ${MARCADOR} -->\n${marcadorPerfil}\n@AGENTS.md\n@.claude/skills/editar-projeto-artbook/SKILL.md`;
  return {
    'AGENTS.md': agents,
    'CLAUDE.md': claude,
    // O guia de uso acompanha a pasta: é o que ensina o professor (e a IA) a
    // usar exercícios, material do aluno, resposta impressa e diagramas. O
    // marcador no topo é o que faz a próxima atualização regravá-lo.
    [NOME_DO_GUIA]: `<!-- ${MARCADOR} -->\n${GUIA_RECURSOS}`,
    'artbook.py': gerarCliPython(VERSAO_ARQUIVOS_INSTRUCOES),
    'artbook.schema.json': JSON.stringify({ ...gerarSchema(), $comment: MARCADOR }, null, 2) + '\n',
    '.claude/skills/editar-projeto-artbook/SKILL.md': skill,
    '.agents/skills/editar-projeto-artbook/SKILL.md': skill,
  };
}

/** Arquivos atuais da CLI e das instruções, prontos para baixar como atualização. */
export function arquivosDoAgente(textoProjeto: string): Record<string, string> {
  return conteudoDosArquivos(textoProjeto);
}

/** O nome da skill de um template (pasta e campo `name` do SKILL.md). */
export const nomeSkillDoTemplate = (perfil: string): string => `template-${perfil}`;

/**
 * A composição da página em UMA linha, para a skill do template. A folha de
 * composição livre tem duas colunas IGUAIS e o autor escolhe o lado de cada
 * bloco — não é o "nota e texto" do Artbook, e dizer o contrário confundiria a
 * IA que edita o projeto.
 */
function composicaoDaSkill(perfil: PerfilDocumento): string {
  if (perfil.composicao === 'poster') return 'pôster acadêmico em três colunas';
  if (perfil.colunasLivres) {
    return 'duas colunas IGUAIS (texto à esquerda, notas à direita); o campo '
      + '`coluna` do bloco escolhe o lado, e sem ele o bloco vai para a esquerda';
  }
  if (perfil.composicao === 'duas-colunas') return 'duas colunas independentes (nota e texto)';
  return 'uma coluna';
}

function skillDoTemplate(perfil: PerfilDocumento): string {
  const nome = nomeSkillDoTemplate(perfil.id);
  return `---
name: ${nome}
description: ${JSON.stringify(`Editar um projeto Artbook do template ${perfil.nome} (${perfil.descricao.replace(/\.$/u, '')}). Use quando o cabeçalho (primeira linha) de projeto.ndjson tiver "p":{"id":"${perfil.id}"}.`)}
---
<!-- ${MARCADOR} -->
<!-- artbook-template: ${perfil.id} -->
# Skill: template ${perfil.nome}

ESTE TEMPLATE
- Nome: ${perfil.nome} (id \`${perfil.id}\`).
- ${perfil.descricao}
  - Composição da página: ${composicaoDaSkill(perfil)}.

COMO RECONHECER O PROJETO
Cada projeto mora numa subpasta desta pasta: \`<projeto>/projeto.ndjson\`. A primeira
linha é o cabeçalho; o template é o campo \`p.id\` dele. Use esta skill só quando
ele for \`${perfil.id}\`; para outro valor, use a skill \`template-<id>\` correspondente.
Não troque o template de um projeto existente. Os caminhos abaixo são relativos
à pasta do projeto (\`<projeto>/\`).

${guiaDoArquivo(perfil.id)}

REGRAS DO TEMPLATE
${montarRegrasDoTemplate(perfil.id)}

ARQUIVOS DE CADA PROJETO
- \`<projeto>/projeto.ndjson\`: o documento; use a CLI para alterá-lo.
- \`<projeto>/artbook.schema.json\`: o schema de cada linha.
- \`<projeto>/AGENTS.md\`: o contexto do projeto, com as chaves de referências já cadastradas.
- \`<projeto>/projeto.ndjson.backup\`: a versão anterior ao último salvamento; não edite nem apague.
- \`<projeto>/imagens/\`: crie esta pasta quando necessário; pode acrescentar imagens pertinentes, preservando as existentes e seguindo as regras de direitos autorais em AGENTS.md.
`;
}

/** Uma skill por template, para a pasta escolhida (a que contém os projetos). */
function skillsDosTemplates(): Record<string, string> {
  const arquivos: Record<string, string> = {};
  for (const perfil of catalogoPadrao) {
    const skill = skillDoTemplate(perfil);
    const nome = nomeSkillDoTemplate(perfil.id);
    arquivos[`.claude/skills/${nome}/SKILL.md`] = skill;
    arquivos[`.agents/skills/${nome}/SKILL.md`] = skill;
  }
  return arquivos;
}

function marcadorVersao(arquivo: string, texto: string): number | null {
  let conteudo = texto;
  if (arquivo.endsWith('artbook.schema.json')) {
    try { conteudo = String((JSON.parse(texto) as { $comment?: unknown }).$comment ?? ''); }
    catch { return null; }
  }
  const versao = conteudo.match(/gerado pelo editor Artbook: instrucoes v(\d+)/u)?.[1];
  return versao ? Number(versao) : null;
}

function perfilMarcado(texto: string): string | null {
  return texto.match(/<!-- artbook-template: ([a-z0-9-]+) -->/u)?.[1] ?? null;
}

function nomeDoErro(erro: unknown): string {
  return String((erro as { name?: unknown } | null)?.name ?? '');
}

async function arquivoNaPasta(pasta: PastaLocal, caminho: string, criar: boolean): Promise<ArquivoLocal> {
  const partes = caminho.split('/');
  let atual = pasta;
  for (const parte of partes.slice(0, -1)) atual = await atual.getDirectoryHandle(parte, { create: criar });
  return atual.getFileHandle(partes[partes.length - 1], { create: criar });
}

/** Grava os arquivos gerados, sem tocar os personalizados pelo aluno. */
async function sincronizarArquivos(pasta: PastaLocal, arquivos: Record<string, string>): Promise<ResultadoInstrucoesPasta> {
  const resultado: ResultadoInstrucoesPasta = { criados: [], atualizados: [], preservados: [], erros: [] };
  for (const [nome, conteudo] of Object.entries(arquivos)) {
    let atual: string | null = null;
    try {
      const handle = await arquivoNaPasta(pasta, nome, false);
      atual = await (await handle.getFile()).text();
    } catch (erro) {
      if (nomeDoErro(erro) !== 'NotFoundError') {
        resultado.erros.push({ arquivo: nome, mensagem: String((erro as Error)?.message ?? erro) });
        continue;
      }
    }
    const versaoAtual = atual === null ? null : marcadorVersao(nome, atual);
    const perfilEsperado = perfilMarcado(conteudo);
    const perfilDiferente = atual !== null && perfilEsperado !== null
      && perfilMarcado(atual) !== null && perfilMarcado(atual) !== perfilEsperado;
    if (atual !== null && (versaoAtual === null || versaoAtual >= VERSAO_ARQUIVOS_INSTRUCOES)
      && !perfilDiferente) {
      resultado.preservados.push(nome);
      continue;
    }
    try {
      const saida = await (await arquivoNaPasta(pasta, nome, true)).createWritable();
      await saida.write(conteudo);
      await saida.close();
      (atual === null ? resultado.criados : resultado.atualizados).push(nome);
    } catch (erro) {
      resultado.erros.push({ arquivo: nome, mensagem: String((erro as Error)?.message ?? erro) });
    }
  }
  return resultado;
}

/** Atualiza instruções antigas sem tocar arquivos personalizados pelo aluno. */
export function sincronizarInstrucoesPasta(pasta: PastaLocal, textoProjeto: string): Promise<ResultadoInstrucoesPasta> {
  return sincronizarArquivos(pasta, conteudoDosArquivos(textoProjeto));
}

/**
 * Uma skill por template na pasta escolhida: um agente aberto nela (e não
 * dentro de um projeto) sabe trabalhar com qualquer um dos projetos.
 */
export function sincronizarSkillsDosTemplates(raiz: PastaLocal): Promise<ResultadoInstrucoesPasta> {
  return sincronizarArquivos(raiz, skillsDosTemplates());
}

/** Gera as skills dos templates e os arquivos de cada projeto já existente na pasta escolhida. */
export async function prepararInstrucoesProjetos(raiz: PastaLocal): Promise<void> {
  await sincronizarSkillsDosTemplates(raiz);
  for await (const entrada of raiz.values()) {
    if (entrada.kind !== 'directory' || entrada.name.startsWith('.')) continue;
    try {
      const arquivo = await entrada.getFileHandle('projeto.ndjson');
      await sincronizarInstrucoesPasta(entrada, await (await arquivo.getFile()).text());
    } catch { /* uma pasta sem projeto ou sem permissão não bloqueia a escolha */ }
  }
}
