import { tiposDoPerfil } from '../blocks/catalogo.mts';
import { analisarBibTeX, dadosDaEntradaBibTeX } from '../bibtex.mts';
import { catalogoPadrao, type PerfilDocumento } from '../perfis/documento.mts';
import { parsear } from '../projeto.mts';
import type { ArquivoLocal, PastaLocal } from '../ui/armazem.mts';
import { gerarSchema } from './schema.mts';
import { montarRegrasDoTemplate, SINTAXE_INLINE } from './instrucoes.mts';

/**
 * Versão dos arquivos gerados na pasta (AGENTS.md, skills, schema). É própria,
 * e não a das instruções do pacote colado: o texto daqui é outro (edição do
 * arquivo, não resposta no chat). Subir este número regrava os arquivos que
 * ainda têm o marcador de uma versão anterior.
 */
export const VERSAO_ARQUIVOS_INSTRUCOES = 4;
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
function exemploDeReferencia(): string {
  const bibtex = '@book{silva2020,\n  author = {Maria Silva and João Souza},\n  title = {Frutos do Brasil},\n'
    + '  edition = {2},\n  address = {São Paulo},\n  publisher = {Editora Exemplo},\n  year = {2020}\n}';
  const d = { bibtex, ...dadosDaEntradaBibTeX(analisarBibTeX(bibtex)) };
  return JSON.stringify({ i: 'bxxxxxxxx', T: 'r', d });
}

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
  temDedicatoria e dedicatoria). Campos: ${campos.join(', ')}.`;
}

/** Como editar o projeto.ndjson à mão: o formato, as receitas e a conferência. */
function guiaDoArquivo(perfil: string): string {
  return `COMO EDITAR UM PROJETO
Você edita o arquivo projeto.ndjson direto, com a ferramenta de editar arquivos.
Não responda com o conteúdo no chat: grave no arquivo. A pasta tem o documento,
não o código do editor Artbook.

O ARQUIVO projeto.ndjson
- UTF-8, um objeto JSON por linha. Sem colchetes em volta e sem vírgula entre
  as linhas. Nunca reformate o arquivo inteiro.
- Linha 1 é o cabeçalho ({"f":"artbook/ndjson/1",...,"p":{"id":"${perfil}",...}}).
  Não altere.
- Cada linha seguinte é um bloco, na ordem em que aparece no documento:
  {"i":"<id>","T":"<tipo>","d":{<campos>}}
  - "i": id único. Nunca mude o id de um bloco que já existe. Para um bloco
    novo, invente um id: "b" seguido de 8 letras minúsculas ou algarismos (ex.:
    "bq7k2m9xa"), que não exista no arquivo.
  - "T": o tipo, como na lista abaixo (ex.: "p" para parágrafo). Nunca escreva
    "tipo" e "dados" por extenso.
  - "d": os campos. Pode omitir os que não usar: o editor completa com o padrão.

TIPOS DE BLOCO DESTE TEMPLATE (copie a linha-modelo e troque os valores)
${listaDeTipos(perfil)}

RECEITAS
- Mudar um texto: ache a linha pelo texto atual e troque só o valor do campo
  (ex.: d.texto); mantenha "i" e "T".
- Inserir um bloco: escreva uma linha nova logo depois do bloco que deve vir
  antes dele.
- Remover um bloco: apague a linha inteira. Mover: recorte a linha e cole no
  lugar novo.
- Capítulo ("T":"c") e seção ("T":"s") são blocos: o conteúdo deles são as
  linhas que vêm depois, até o próximo capítulo ou seção. A numeração é
  automática, na ordem do arquivo: o primeiro "T":"c" é o capítulo 1
  (normalmente a Introdução), o segundo é o capítulo 2, e assim por diante; as
  seções de cada capítulo são 1.1, 1.2… Quem fala em "capítulo 1" quer dizer o
  primeiro "T":"c" do arquivo, seja qual for o título dele.
- Referência bibliográfica (ABNT): um bloco "T":"r", em qualquer lugar do
  arquivo (a lista de Referências é montada sozinha, em ordem alfabética, só com
  as obras citadas). Preencha d.bibtex com a entrada BibTeX completa E os campos
  derivados dela, iguais ao exemplo: chave (a mesma do BibTeX, única), autor
  ("Sobrenome, Nome"; vários separados por "; "), titulo, ano e detalhes
  (edição, "Local: Editora", volume, páginas, ano — separados por ". "):
  ${exemploDeReferencia()}
  Para citar, escreva \\cite{chave} (autor e ano entre parênteses) ou
  \\citeonline{chave} (autor no texto) dentro de um campo de texto. Não
  escreva a citação nem a lista de referências à mão.
- Figura ("T":"f"): d.imagem é o caminho de uma imagem que já está em
  imagens/ (ex.: "imagens/arquivo.png"). Não invente arquivos: sem a imagem,
  peça que ela seja adicionada pelo editor. d.etiqueta "fig:nome" permite
  citar com \\ref{fig:nome}.
- Equação como figura (gráfico): no bloco da equação ("T":"e") acrescente
  d.figura. O gráfico toma o lugar da equação, e ela vira a legenda da figura.
  O tipo depende da forma da equação: "explicit_2d" para y = f(x), "polar" para
  r = f(θ), "parametric_2d" para x(t) e y(t), "surface_3d" para z = f(x, y).
  "altura" é em mm (40 a 80). Exemplo:
  "figura":{"tipo":"explicit_2d","altura":60,"opcoes":{"windowXMin":"0","windowXMax":"6","windowYMin":"0","windowYMax":"5","showGrid":true}}
  "opcoes" é opcional. Troque d.etiqueta para "fig:nome" para citar com
  \\ref{fig:nome}. Para voltar a ser equação, apague d.figura.${camposDosPretextuais(perfil)}

${SINTAXE_INLINE}
CONFERIR ANTES DE TERMINAR
Rode, na pasta do projeto:
python3 -c "import json; [json.loads(l) for l in open('projeto.ndjson', encoding='utf-8') if l.strip()]; print('ok')"
Se der erro, corrija a linha indicada. No JSON, aspas dentro de texto viram \\"
e uma barra invertida do LaTeX vira \\\\ (ex.: "\\\\cite{chave}"). Depois avise
que o projeto deve ser recarregado no Artbook. Não edite projeto.ndjson.backup
nem apague arquivos de imagens/.`;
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
