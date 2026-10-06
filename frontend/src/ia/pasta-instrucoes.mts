import { tiposDoPerfil } from '../blocks/catalogo.mts';
import { analisarBibTeX, dadosDaEntradaBibTeX } from '../bibtex.mts';
import { catalogoPadrao, type PerfilDocumento } from '../perfis/documento.mts';
import { FORMATO_NDJSON, FORMATOS_NDJSON_ACEITOS, parsear } from '../projeto.mts';
import type { ArquivoLocal, PastaLocal } from '../ui/armazem.mts';
import { gerarSchema } from './schema.mts';
import { gerarCliPython } from './cli-python.mts';
import { montarRegrasDoTemplate, SINTAXE_INLINE } from './instrucoes.mts';

/**
 * Versão dos arquivos gerados na pasta (AGENTS.md, skills, schema). É própria,
 * e não a das instruções do pacote colado: o texto daqui é outro (edição do
 * arquivo, não resposta no chat). Subir este número regrava os arquivos que
 * ainda têm o marcador de uma versão anterior.
 */
export const VERSAO_ARQUIVOS_INSTRUCOES = 6;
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
  return `COMO EDITAR UM PROJETO
Edite o projeto com a CLI local \`python3 artbook.py\`, que valida cada mudança
antes de gravar. Requer Python 3.9 ou superior, sem pacotes externos. Rode os
comandos na pasta do projeto. Não edite projeto.ndjson diretamente nem responda
com o conteúdo no chat: use a CLI para gravar as mudanças.

COMANDOS DA CLI
- \`python3 artbook.py conferir\`: valida o arquivo e mostra seu SHA-256.
- \`python3 artbook.py listar\`: lista IDs e tipos existentes.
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
- A CLI cria um backup \`projeto.ndjson.backup\` antes de gravar. Preserve-o.
  Não edite o código do editor Artbook; \`artbook.py\` é a interface deste projeto.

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
  Para citar, escreva \\cite{chave} (autor e ano entre parênteses) ou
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
  numerada. Nunca escreva "- item" ou "1. item" dentro de um parágrafo: divida
  em parágrafo, lista e parágrafo.
- Figura ("T":"f"): d.imagem é o caminho de uma imagem que já está em
  imagens/ (ex.: "imagens/arquivo.png"). Não invente arquivos: sem a imagem,
  peça que ela seja adicionada pelo editor. d.etiqueta "fig:nome" permite
  citar com \\ref{fig:nome}.
- Número decimal dentro de LaTeX (bloco de equação ou entre $…$): a vírgula
  vai entre chaves, 0{,}8 — escrito 0,8 a fórmula mostra "0, 8".
- Equação como figura (gráfico): no bloco da equação ("T":"e") acrescente
  d.figura. O gráfico toma o lugar da equação, e ela vira a legenda da figura.
  Para desenhar, o latex tem de ser UMA igualdade com números no lugar das
  letras: "M(x) = 10x(5-x)" desenha; "M(x) = \\frac{q x (L-x)}{2} = 10x(5-x)"
  (duas igualdades, letras q e L) e "y = 2x \\text{ kN}" (unidade) NÃO desenham.
  Ponha a fórmula geral numa equação comum logo antes, e a unidade no texto.
  O tipo depende da forma da equação: "explicit_2d" para y = f(x), "polar" para
  r = f(θ), "parametric_2d" para x(t) e y(t), "surface_3d" para z = f(x, y).
  "altura" é em mm (40 a 80). Exemplo:
  "figura":{"tipo":"explicit_2d","altura":60,"opcoes":{"windowXMin":"0","windowXMax":"6","windowYMin":"0","windowYMax":"5","showGrid":true}}
  "opcoes" é opcional. Troque d.etiqueta para "fig:nome" para citar com
  \\ref{fig:nome}. Para voltar a ser equação, apague d.figura.${camposDosPretextuais(perfil)}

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
    texto = ' '.join(str(o.get('d', {}).get(c, '')) for c in ('texto', 'itens', 'legenda', 'corpo'))
    citadas = [k.strip() for g in re.findall(r'\\\\cite(?:online)?\\{([^}]*)\\}', texto) for k in g.split(',')]
    if [k for k in citadas if k not in chaves]: print('CITAÇÃO SEM REFERÊNCIA em', o['i'], [k for k in citadas if k not in chaves])
    if re.search(r'\\bNBR ?\\d', texto) and not citadas: print('NORMA MENCIONADA SEM CITAÇÃO em', o['i'])
    m = re.match(r'\\s*@\\w+\\s*\\{\\s*([^,\\s]+)', str(o.get('d', {}).get('bibtex', '')))
    if o.get('T') == 'r' and m and m.group(1) != o['d'].get('chave'): print('CHAVE DO BIBTEX DIFERENTE DE d.chave em', o['i'], m.group(1), o['d'].get('chave'))
    latex = str(o.get('d', {}).get('latex', ''))
    if o.get('T') == 'e' and o['d'].get('figura') and (latex.count('=') > 1 or '\\\\text' in latex): print('EQUAÇÃO-FIGURA QUE NÃO DESENHA em', o['i'])
PY
Depois de editar, o total tem que ser o de antes + os blocos que você
acrescentou − os que o pedido mandou apagar, sem ids repetidos. Se não bater,
você apagou ou duplicou uma linha por engano: corrija antes de terminar.
Se aparecer CITAÇÃO SEM REFERÊNCIA, crie o bloco "T":"r" da obra; se aparecer
NORMA MENCIONADA SEM CITAÇÃO num bloco que você escreveu ou mudou, ponha o
\\citeonline{chave} (ou \\cite{chave}) da norma nele. Se aparecer CHAVE DO BIBTEX
DIFERENTE, troque a chave do BibTeX pela de d.chave (é a que o texto cita). Se
aparecer EQUAÇÃO-FIGURA QUE NÃO DESENHA, deixe no latex dela uma só igualdade,
com números e sem unidade. Rode de novo até sumirem.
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
O schema de cada linha está em \`artbook.schema.json\`. A skill deste projeto fica em \`.claude/skills/editar-projeto-artbook/SKILL.md\` (e em \`.agents/skills/\`). Não apague \`projeto.ndjson.backup\`: ele guarda a versão anterior ao último salvamento.
`;
  const skill = `---
name: editar-projeto-artbook
description: Editar o conteúdo deste projeto Artbook (texto, capítulos, tabelas, figuras, referências, páginas pré-textuais, apêndices) gravando direto em projeto.ndjson.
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
    'artbook.py': gerarCliPython(VERSAO_ARQUIVOS_INSTRUCOES),
    'artbook.schema.json': JSON.stringify({ ...gerarSchema(), $comment: MARCADOR }, null, 2) + '\n',
    '.claude/skills/editar-projeto-artbook/SKILL.md': skill,
    '.agents/skills/editar-projeto-artbook/SKILL.md': skill,
  };
}

/** O nome da skill de um template (pasta e campo `name` do SKILL.md). */
export const nomeSkillDoTemplate = (perfil: string): string => `template-${perfil}`;

function skillDoTemplate(perfil: PerfilDocumento): string {
  const nome = nomeSkillDoTemplate(perfil.id);
  return `---
name: ${nome}
description: Editar um projeto Artbook do template ${perfil.nome} (${perfil.descricao.replace(/\.$/u, '')}). Use quando o cabeçalho (primeira linha) de projeto.ndjson tiver "p":{"id":"${perfil.id}"}.
---
<!-- ${MARCADOR} -->
<!-- artbook-template: ${perfil.id} -->
# Skill: template ${perfil.nome}

ESTE TEMPLATE
- Nome: ${perfil.nome} (id \`${perfil.id}\`).
- ${perfil.descricao}
- Composição da página: ${perfil.composicao === 'duas-colunas' ? 'duas colunas independentes (nota e texto)' : 'uma coluna'}.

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
- \`<projeto>/projeto.ndjson\`: o documento (o único arquivo a editar).
- \`<projeto>/artbook.schema.json\`: o schema de cada linha.
- \`<projeto>/AGENTS.md\`: o contexto do projeto, com as chaves de referências já cadastradas.
- \`<projeto>/projeto.ndjson.backup\`: a versão anterior ao último salvamento; não edite nem apague.
- \`<projeto>/imagens/\`: as imagens citadas pelo projeto; não renomeie nem apague.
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
