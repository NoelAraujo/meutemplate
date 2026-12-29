import { semTipografia } from './inline.ts';
import { permiteTamanhoInline } from './tamanhos-inline.mts';
import { permiteFonteInline } from './fontes-inline.mts';
// filepath: web/src/exportar.ts
// ============================================================================
// EXPORTAÇÃO — o `.tex` e o `.bib` que o usuário baixa.
//
// Este módulo NÃO toca no DOM: recebe o documento e devolve texto. Duas
// consequências práticas:
//   * roda no Node, então dá para testar o arquivo gerado (exportar.test.mjs);
//   * a dependência do documento virou PARÂMETRO em vez de estado de módulo
//     escondido (`st.doc`), o que deixa explícito de onde sai cada caractere.
//
// O `.tex` é montado com a MESMA estrutura do `artbook.cls`: a grade
// (`\gridstart` … `\gridmid` … `\gridend`) cerca o corpo de cada capítulo nas
// duas colunas, e o que está fora da grade (a prancha) sai entre capítulos.
// ============================================================================

import { textosSemRevisoes } from './revisoes/conteudo.mts';
import { blocks } from './blocks/registry.ts';
import { TEX_RECORTE, recorteAtivo } from './blocks/prancha.mts';
import { recorteDaFigura } from './blocks/registry/desenho.ts';
import { linhasComFigura } from './blocks/prancha.mts';
import { bibtexDe, chavesCitadas, compararReferencias, type Referencia } from './bibliografia.ts';
import { COLUNA, TIPO_BLOCO } from './constants.ts';
import { numerarBlocos } from './paginar/numeracao.ts';
import { blocoVisivel, gabaritoImpresso, grupoDoMaterial, materialDoDocumento, nomeDoGrupo, type Material } from './material.mts';
import { TIPOS_PRETEXTUAIS, tipoPretextualDoPerfil } from './perfis/pretextual-do-perfil.mts';
import { texDosPosTextuais } from './perfis/pos-textuais-tex.mts';
import { esquemaPosTextual } from './perfis/pos-textuais.mts';
import { normalizarEtiquetaLatex } from './blocks/registry/comum.ts';
import { geradorPosTextual } from './perfis/paginas-pos-textuais.mts';
import { texDaFolhaDeRegistro } from './perfis/pretextuais-ita-tex.mts';
import { documentoTemConteudo } from './paginar/capitulos.ts';
import {
  PERFIL_DO_PACOTE_PADRAO, opcoesDaClasse, pacoteDoPerfil, type PacoteDePerfil,
} from './perfis/exportacao-latex.mts';
import { catalogoPadrao, resolverPerfil } from './perfis/documento.mts';
import { escolhaDeCitacao, estiloDeCitacao, perfilEscolheCitacao } from './perfis/estilo-citacao.mts';
import type { ContextoBloco } from './blocks/registry/comum.ts';
import { ehLimiteDaFolha, type ItemTeXDaFolha } from './blocks/folha-atividade.mts';

/** Um bloco cru do documento: os dados variam por tipo. */
export interface BlocoExportavel {
  id: string;
  tipo: string;
  coluna?: string;
  dados: Record<string, unknown>;
}

export interface DocumentoExportavel {
  blocks: BlocoExportavel[];
  estilo?: { id?: string } | null;
  /** Com `\nocite{*}`, todas as referências declaradas entram na lista. */
  nocite?: unknown;
  /** `m` do cabeçalho: é onde mora a configuração do material (`m.material`). */
  metadadosAcademicos?: unknown;
}

/**
 * A versão do material decide o que entra: a do aluno omite dica, resolução e
 * orientação; "somente exercícios" deixa o texto corrido fora. O que fica fora
 * continua no `.tex`, dentro de `comment` — a exportação não apaga conteúdo.
 */
function materialDoDoc(doc: DocumentoExportavel): Material {
  return materialDoDocumento(doc.metadadosAcademicos);
}

/** A numeração decidida pelo paginador, por id de bloco. */
export type NumerosDaExportacao = Map<string, unknown>;

/** O modo lado a lado marca cada bloco com um comentário. O `.tex` baixado não usa isso. */
export interface OpcoesTeX {
  marcarBlocos?: boolean;
}

function comMarca(id: string, tex: string, marcar: boolean): string {
  if (!marcar) return tex;
  const miolo = String(tex ?? '').trim();
  if (!miolo) return tex;
  return `% meutemplate:bloco id=${id}\n${miolo}\n% meutemplate:fim id=${id}`;
}

/** A entrada de referência que a lista usa: os dados do bloco mais o id. */
export type ReferenciaDoDocumento = Referencia & { id: string };

/** O que a exportação precisa de cada tipo do catálogo (os blocos são JS). */
interface BlocoDoCatalogo {
  toTeX: (b: BlocoExportavel, ctx: ContextoBloco) => string;
  foraDaGrade?: boolean;
  colunaPadrao?: string;
}

/**
 * Referências que entram na lista, na ordem alfabética da ABNT: as citadas e,
 * com `\nocite{*}`, todas as declaradas.
 */
export function referenciasCitadas(doc: DocumentoExportavel): ReferenciaDoDocumento[] {
  const material = materialDoDoc(doc);
  const refs = doc.blocks
    .filter((b) => b.tipo === TIPO_BLOCO.REFERENCIA && blocoVisivel(b, material))
    .map((b) => ({ ...b.dados, id: b.id } as ReferenciaDoDocumento));
  const citadas = new Set(chavesCitadas(doc.blocks
    .filter((b) => b.tipo !== TIPO_BLOCO.REFERENCIA && blocoVisivel(b, material))
    .flatMap((b) => textosSemRevisoes(b.dados))));
  return refs
    .filter((r) => doc.nocite || citadas.has(String(r.chave || '').trim()))
    .sort(compararReferencias);
}

/** O `.bib` com as referências que a lista usa. */
export function gerarBib(doc: DocumentoExportavel): string {
  const bibAtivoCompleto = bibtexDe(referenciasCitadas(doc));
  const material = materialDoDoc(doc);
  const refsOcultas = doc.blocks
    .filter((b) => b.tipo === TIPO_BLOCO.REFERENCIA && !blocoVisivel(b, material));
  if (!refsOcultas.length) return bibAtivoCompleto;
  const bibAtivo = bibAtivoCompleto.trimEnd();
  const comentarios = refsOcultas.map((b) => {
    const original = String(b.dados.bibtex ?? '').trim();
    const entrada = original || bibtexDe([b.dados as unknown as Referencia])
      .match(/^@[\s\S]*/mu)?.[0]?.trim() || '';
    if (!entrada) return '';
    return '% Referência oculta no editor. Reexiba o bloco para voltar a usar esta entrada.\n'
      + entrada.split(/\r?\n/u).map((linha) => `% ${linha}`).join('\n');
  }).filter(Boolean);
  return `${bibAtivo}\n\n${comentarios.join('\n\n')}\n`;
}

/**
 * Preâmbulo: a classe DO PERFIL (com as opções que ele exige), os adaptadores
 * nossos e os pacotes que o corpo vai exigir.
 *
 * O pacote vem do contrato `perfis/exportacao-latex.mts` (o mesmo JSON que o
 * backend usa para montar o `.zip`): a classe, as opções, o que entra logo
 * depois dela e quais adaptadores carregar. Sem pacote, vale o do Artbook — é o
 * que os chamadores antigos esperam.
 */
function preambulo(doc: DocumentoExportavel, pacote: PacoteDePerfil): string {
  const material = materialDoDoc(doc);
  const folhaA4 = material.somenteExercicios && pacote.perfil === 'artbook';
  const layoutFolha = folhaA4
    ? material.layout === 'duas-colunas'
      ? '\\geometry{paperwidth=210mm,paperheight=297mm,top=14mm,bottom=14mm,left=16mm,right=16mm}\n'
        + '\\columnratio{.5}\\setlength{\\columnsep}{8mm}\n'
      : '\\geometry{paperwidth=210mm,paperheight=297mm,top=14mm,bottom=14mm,left=16mm,right=16mm}\n'
        + '\\renewcommand{\\gridstart}{}\\renewcommand{\\gridmid}{}\\renewcommand{\\gridend}{}\n'
    : '';
  const blocosVisiveis = doc.blocks.filter((b) => blocoVisivel(b, material));
  const temTabela = blocosVisiveis.some((b) => b.tipo === TIPO_BLOCO.TABELA || b.tipo === TIPO_BLOCO.CRONOGRAMA);
  const temDiagramaCuda = blocosVisiveis.some((b) => b.tipo === TIPO_BLOCO.DIAGRAMA_CUDA);
  const temCapa = blocosVisiveis.some((b) => b.tipo === TIPO_BLOCO.CAPA);
  const temListrada = blocosVisiveis.some((b) => (b.tipo === TIPO_BLOCO.TABELA && b.dados.listrada) || b.tipo === TIPO_BLOCO.CRONOGRAMA);
  // O recorte automático das pranchas precisa do `trimclip` e da macro
  // `\pranchacobrir` — só entram quando alguma prancha pede recorte.
  const temRecorte = pacote.perfil === 'artbook' && blocosVisiveis.some((b) => b.tipo === TIPO_BLOCO.PRANCHA && recorteAtivo(b.dados));
  // O recorte de uma figura é um `trim` relativo (`0.1\width`): só o adjustbox,
  // com `export`, o entende dentro do `\includegraphics`.
  const temRecorteFigura = blocosVisiveis.some((b) => b.tipo === TIPO_BLOCO.FIGURA && recorteDaFigura(b.dados));
  // No Artbook a prancha só vira figura composta quando está no fluxo do texto.
  const temSubfiguras = blocosVisiveis.some((b) => b.tipo === TIPO_BLOCO.PRANCHA && (pacote.perfil !== 'artbook' || b.dados.noTexto) && linhasComFigura(b.dados).length > 1);
  // O pacote `atividade-lacunas` só é carregado no preâmbulo quando o
  // documento realmente usa as macros dele (lacuna `{{...}}` ou caixa de
  // resposta com os campos novos). Assim o `.tex` antigo sai idêntico e os
  // perfis cujo adaptador não o carrega (ITA, UNIP, UNIFESP, USP, FAPESP)
  // também compilam; no artbook e na página limpa o `\RequirePackage` da
  // classe/adaptador já o carregou (o segundo `\usepackage` é ignorado).
  const usaAtividade = blocosVisiveis.some((b) => {
    if (JSON.stringify(b.dados ?? {}).includes('{{')) return true;
    if (b.tipo !== TIPO_BLOCO.ESPACO_RESPOSTA) return false;
    const d = b.dados ?? {};
    const ligado = (v: unknown) => v === true || v === 'sim' || v === 'true' || v === 1 || v === '1';
    return ligado(d.rotuloFlutuante) || ligado(d.desenho)
      || String(d.alturaMm ?? '').trim() !== ''
      || String(d.lado ?? '').trim() !== ''
      || ['branco', 'pautado', 'quadriculado'].includes(String(d.papel ?? '').trim());
  });
  const opcoes = opcoesDaClasse(pacote, doc);
  // Citação numérica escolhida num template autoral: o artbook recebe a opção
  // da classe; os perfis de adaptador, a macro que o adaptador procura.
  const citacaoNumerica = perfilEscolheCitacao(pacote.perfil)
    && estiloDeCitacao(pacote.perfil, escolhaDeCitacao(doc.metadadosAcademicos)) === 'numerico-colchetes';
  if (citacaoNumerica && pacote.citacao === 'na-classe') opcoes.push('citnum');
  return `% Gerado pelo editor. Perfil: ${pacote.perfil}. Compila com ${pacote.motor}`
    + ' (ver README.md do pacote).\n'
    + `\\documentclass${opcoes.length ? `[${opcoes.join(',')}]` : ''}{${pacote.classe}}\n`
    + pacote.posClasse.map((linha) => `${linha}\n`).join('')
    + (citacaoNumerica && pacote.citacao === 'adaptador' ? '\\newcommand{\\mtoCitacaoNumerica}{}\n' : '')
    + (permiteFonteInline(doc.estilo?.id ?? 'artbook') && JSON.stringify(doc.blocks).includes('\\\\fonte{') ? '\\newcommand{\\meutemplateFontesLivres}{}\n' : '')
    + pacote.adaptadores.map((nome) => `\\usepackage{${nome}}\n`).join('')
    + (usaAtividade ? '\\usepackage{atividade-lacunas}\n' : '')
    + (temDiagramaCuda || temCapa ? '\\usepackage{tikz}\n' : '')
    + layoutFolha
    + (doc.blocks.some((b) => b.tipo !== TIPO_BLOCO.REFERENCIA && !blocoVisivel(b, material))
      ? '\\usepackage{comment}\n' : '')
    // `supertabular` é quem deixa a tabela PARTIR entre páginas repetindo o
    // cabeçalho — o `tabular` era uma caixa só, e o `longtable` não compila
    // dentro do `paracol` do artbook.cls.
    + (temTabela ? '\\usepackage{array}\n\\usepackage{seqsplit}\n\\usepackage{supertabular}\n' : '')
    + (temListrada ? '\\usepackage{colortbl}\n' : '')
    + (temRecorte ? TEX_RECORTE : '')
    + (temRecorteFigura ? '\\usepackage[export]{adjustbox}\n' : '')
    + (temSubfiguras ? '\\newcounter{mtoSubfigura}[figure]\n\\renewcommand{\\themtoSubfigura}{\\thefigure(\\alph{mtoSubfigura})}\n' : '');
}

/** O corpo: cada capítulo cercado pela grade, e o que fica fora dela. */
function blocoEmComentario(b: BlocoExportavel, def: BlocoDoCatalogo, ctx: ContextoBloco): string {
  const conteudo = def.toTeX(b, ctx).trim();
  return `\\begin{comment}\n${conteudo}\n\\end{comment}`;
}

function corpo(doc: DocumentoExportavel, ctx: ContextoBloco, ctxOculto: ContextoBloco): string[] {
  const material = materialDoDoc(doc);
  const folhaUmaColuna = material.somenteExercicios && doc.estilo?.id === 'artbook'
    && material.layout === 'uma-coluna';
  // Composição de UMA coluna (perfis acadêmicos, página limpa de uma coluna e
  // pôster): a coluna do bloco é ignorada, como o paginador faz. Sem isto, um
  // bloco marcado como "nota" (projeto convertido) saía ANTES do texto no PDF.
  const composicaoDoPerfil = resolverPerfil(catalogoPadrao, doc as { estilo?: unknown })?.composicao;
  const umaColuna = composicaoDoPerfil === 'uma-coluna' || composicaoDoPerfil === 'poster';
  const partes: string[] = [];
  let capitulo: { nota: string[]; texto: string[] } | null = null;

  const fecharCapitulo = (): void => {
    if (!capitulo) return;
    const vazio = !capitulo.nota.length && !capitulo.texto.length;
    if (!vazio) {
      if (capitulo.nota.length) partes.push('\\gridstart', ...capitulo.nota);
      else partes.push('\\gridstart');
      partes.push('\\gridmid', ...capitulo.texto, '\\gridend', '');
    }
    capitulo = null;
  };

  // O bloco pré-textual de OUTRO perfil não aparece na folha (o Artbook não tem
  // pré-textuais; o TG ITA não desenha as folhas da UNIP) e não pode ir para o
  // `.tex`: saía a capa do ITA, com comandos que a classe não conhece.
  const pretextualDoPerfil = tipoPretextualDoPerfil(ctx.perfil);
  // A folha de atividade consome os blocos seguintes (até o próximo folha ou
  // capítulo VISÍVEL, como o filtro do paginador) e os entrega ao `toTeX` dela
  // já separados: os visíveis com o contexto normal e os ocultos com o
  // contexto da numeração oculta, dentro de `comment` (nada é apagado).
  const conteudoTeXDaFolha = (indiceFolha: number): { fim: number; itens: ItemTeXDaFolha[] } => {
    const itens: ItemTeXDaFolha[] = [];
    let fim = indiceFolha + 1;
    while (fim < doc.blocks.length) {
      const filho = doc.blocks[fim];
      if (ehLimiteDaFolha(filho) && blocoVisivel(filho, material)) break;
      fim += 1;
      if (TIPOS_PRETEXTUAIS.has(filho.tipo) && filho.tipo !== pretextualDoPerfil) continue;
      const defFilho: BlocoDoCatalogo | undefined = (blocks as Record<string, BlocoDoCatalogo | undefined>)[filho.tipo];
      if (!defFilho) continue;
      const visivel = blocoVisivel(filho, material);
      if (filho.tipo === TIPO_BLOCO.REFERENCIA && !visivel) continue;
      if (!visivel) {
        itens.push({ bloco: filho, tex: blocoEmComentario(filho, defFilho, ctxOculto) });
        continue;
      }
      // A questão precisa da folha dona e da versão: embaralha igual à tela.
      const folhaDona = doc.blocks[indiceFolha];
      const tex = defFilho.toTeX(filho, { ...ctx, folhaId: folhaDona.id, folhaVersao: folhaDona.dados?.versao ?? '' }).trim();
      if (tex) itens.push({ bloco: filho, tex });
    }
    return { fim, itens };
  };
  for (let indiceBloco = 0; indiceBloco < doc.blocks.length; indiceBloco += 1) {
    const b = doc.blocks[indiceBloco];
    if (TIPOS_PRETEXTUAIS.has(b.tipo) && b.tipo !== pretextualDoPerfil) continue;
    const def: BlocoDoCatalogo | undefined = (blocks as Record<string, BlocoDoCatalogo | undefined>)[b.tipo];
    if (!def) continue;
    // Referências vivem no `.bib`, fora do fluxo do `.tex`; as ocultas são
    // preservadas como comentários nesse arquivo por `gerarBib`.
    if (b.tipo === TIPO_BLOCO.REFERENCIA && !blocoVisivel(b, material)) continue;
    if (!blocoVisivel(b, material)) {
      const comentario = blocoEmComentario(b, def, ctxOculto);
      // O comentário não abre nem fecha capítulo: ao ocultar um cabeçalho, o
      // restante do texto segue no capítulo que o LaTeX realmente verá.
      const marcado = comMarca(b.id, comentario, ctx.marcarBlocos === true);
      if (capitulo) capitulo.texto.push(marcado, '');
      else partes.push(marcado, '');
      continue;
    }
    const grupo = nomeDoGrupo(b);
    const configGrupo = grupo ? grupoDoMaterial(material, grupo) : null;
    const grupoAnterior = nomeDoGrupo(doc.blocks[indiceBloco - 1]);
    if (configGrupo?.paginaPropria && grupo && grupoAnterior !== grupo) {
      fecharCapitulo();
      partes.push('\\clearpage', '');
    }
    // Capítulo e o que está fora da grade fecham o capítulo corrente e saem
    // sozinhos, sem coluna.
    if (b.tipo === TIPO_BLOCO.FOLHA) {
      // A folha é página inteira fora da grade: fecha o capítulo corrente e
      // leva os blocos de conteúdo para dentro do ambiente LaTeX.
      fecharCapitulo();
      const { fim, itens } = conteudoTeXDaFolha(indiceBloco);
      partes.push(comMarca(b.id, def.toTeX(b, { ...ctx, folhaTeX: itens }), ctx.marcarBlocos === true), '');
      indiceBloco = fim - 1;
      continue;
    }
    if (b.tipo === TIPO_BLOCO.CAPITULO) {
      fecharCapitulo();
      partes.push(comMarca(b.id, def.toTeX(b, ctx), ctx.marcarBlocos === true), '');
      capitulo = { nota: [], texto: [] };
      continue;
    }
    if (def.foraDaGrade) {
      fecharCapitulo();
      partes.push(comMarca(b.id, def.toTeX(b, ctx), ctx.marcarBlocos === true), '');
      continue;
    }
    if (!capitulo) capitulo = { nota: [], texto: [] };
    const col = folhaUmaColuna || umaColuna ? COLUNA.TEXTO : (b.coluna || def.colunaPadrao);
    (col === COLUNA.NOTA ? capitulo.nota : capitulo.texto).push(
      comMarca(b.id, def.toTeX(b, ctx), ctx.marcarBlocos === true), '');
    if (configGrupo?.paginaPropria && grupo) {
      const proximoMesmoGrupo = doc.blocks.slice(indiceBloco + 1)
        .find((proximo) => blocoVisivel(proximo, material));
      if (!proximoMesmoGrupo || nomeDoGrupo(proximoMesmoGrupo) !== grupo) {
        fecharCapitulo();
        partes.push('\\clearpage', '');
      }
    }
  }
  fecharCapitulo();
  return partes;
}

/** A página de Referências, quando há referência para listar. */
function rodapeDeReferencias(doc: DocumentoExportavel): string {
  if (!referenciasCitadas(doc).length) return '';
  return `${doc.nocite ? '\\nocite{*}\n' : ''}`
    + `\n% Só entram na lista as obras citadas com \\cite{}. O arquivo\n`
    + `% referencias.bib tem de estar ao lado deste .tex.\n`
    + `\\referencias{referencias}\n`;
}

/**
 * A classe enfileira pranchas para o próximo shipout. Se o documento contém
 * APENAS pranchas, não há página de texto que dispare a fila; descarregá-la
 * aqui permite exportar uma prancha isolada sem criar uma folha em branco.
 */
function descargaDePranchas(doc: DocumentoExportavel): string {
  if (!doc.blocks.some((b) => b.tipo === TIPO_BLOCO.PRANCHA && b.dados._oculto !== true)) return '';
  return '\n\\clearpage\n\\makeatletter\n'
    + '\\ifx\\prancha@pendentes\\@empty\\else\n'
    + '  \\global\\prancha@emitindotrue\n'
    + '  \\let\\reserved@a\\prancha@pendentes\n'
    + '  \\global\\let\\prancha@pendentes\\@empty\n'
    + '  \\reserved@a\n'
    + '  \\global\\prancha@emitindofalse\n'
    + '\\fi\n\\makeatother\n';
}

/** Apêndices, anexos (com os blocos de dentro), glossário e folha de registro do perfil. */
function posTextuais(doc: DocumentoExportavel, perfil: string, corpoDosBlocos: (blocos: BlocoExportavel[]) => string): string {
  const tipo = tipoPretextualDoPerfil(perfil);
  const bloco = tipo ? doc.blocks.find((b) => b.tipo === tipo && b.dados._oculto !== true) : null;
  // A FAPESP não desenha apêndice/anexo na folha (o bloco dela só herda os
  // campos de outro perfil); o glossário só existe na folha do ITA.
  if (!bloco || tipo === 'pretextuais-fapesp') return '';
  const ita = perfil === 'tg-ita' || perfil === 'tese-ita';
  const esquema = esquemaPosTextual(perfil);
  const vistos = new Set<string>();
  const elementos = (geradorPosTextual(perfil)?.({ id: bloco.id, dados: bloco.dados, blocos: doc.blocks }) ?? [])
    .filter(({ grupo }) => !vistos.has(grupo) && vistos.add(grupo))
    .map(({ tipoElemento, grupo, textoTitulo, texto, blocoId, tituloDireto }) => ({
      tipoElemento, titulo: textoTitulo, texto,
      etiqueta: normalizarEtiquetaLatex(tituloDireto
        ? bloco.dados[tipoElemento === 'apendice' ? 'etiquetaApendice' : 'etiquetaAnexo']
        : doc.blocks.find((b) => b.id === blocoId)?.dados.etiqueta),
      blocos: corpoDosBlocos(doc.blocks.filter(({ dados }) => {
        const pos = dados._posTextual as { marcador?: unknown; grupo?: string; tipoElemento?: string } | undefined;
        return !!pos && !pos.marcador && (pos.grupo || esquema?.[pos.tipoElemento === 'anexo' ? 'anexo' : 'apendice']) === grupo;
      })),
    }));
  return texDosPosTextuais(elementos, bloco.dados, { glossario: ita })
    + (ita && documentoTemConteudo(doc) ? texDaFolhaDeRegistro(bloco.dados, perfil) : '');
}

/**
 * Referência cruzada com o NOME, como a folha: `A \\ref{fig:x}` aparece "A
 * Figura 2.1" na tela (`textoDaReferencia` em `inline.ts`), mas o `\\ref` do
 * LaTeX imprime só o número — o PDF dizia "A 2.1 apresenta". Aqui o nome vai
 * junto, ligado por espaço inseparável, e a equação ganha os parênteses da
 * folha. O número continua dinâmico (`\\ref`), só o nome é escrito.
 */
function comNomeNasReferencias(tex: string, doc: DocumentoExportavel, perfil: string): string {
  const { rotulos } = numerarBlocos({ ...doc, estilo: { ...(doc as { estilo?: object }).estilo, id: perfil } });
  return tex.replace(/(?<![A-Za-z@])\\ref\{([^}]*)\}/g, (inteiro, chave: string) => {
    const alvo = rotulos.get(chave.trim());
    if (!alvo) return inteiro;
    if (!alvo.nome) return inteiro;
    if (alvo.tipo === TIPO_BLOCO.EQUACAO) return `(\\ref{${chave}})`;
    return `${alvo.nome}~\\ref{${chave}}`;
  });
}

/** Modelo normativo: o tamanho dado a um trecho em outro modelo não sai no `.tex`. */
function semTamanhos(doc: DocumentoExportavel): DocumentoExportavel {
  const limpar = (v: unknown): unknown => {
    if (typeof v === 'string') return v.includes('\\tamanho{') ? semTipografia(v, 'tamanho') : v;
    if (Array.isArray(v)) return v.map(limpar);
    return v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, limpar(x)])) : v;
  };
  if (!JSON.stringify(doc.blocks).includes('\\\\tamanho{')) return doc;
  return { ...doc, blocks: doc.blocks.map((b) => ({ ...b, dados: limpar(b.dados) as typeof b.dados })) };
}

/**
 * O `.tex` completo.
 *
 * O `pacote` é o do perfil do documento (`pacoteDoPerfil`); sem ele, sai o do
 * Artbook, como antes de a exportação virar por perfil.
 */
export function gerarTeX(
  original: DocumentoExportavel,
  numeros: NumerosDaExportacao,
  pacote: PacoteDePerfil | null = null,
  opcoes: OpcoesTeX = {},
): string {
  const escolhido = pacote || pacoteDoPerfil(PERFIL_DO_PACOTE_PADRAO);
  if (!escolhido) throw new Error('o manifesto não tem o pacote do perfil padrão');
  const doc = permiteTamanhoInline(escolhido.perfil) ? original : semTamanhos(original);
  const docDoPerfil = { ...doc, estilo: { ...(doc as { estilo?: object }).estilo, id: escolhido.perfil } };
  const material = materialDoDoc(docDoPerfil);
  const docVisivel = {
    ...docDoPerfil,
    blocks: doc.blocks.filter((b) => blocoVisivel(b, material)),
  };
  const numerosOcultos = numerarBlocos(docDoPerfil).numeros;
  const gabarito = gabaritoImpresso(material);
  const ctx = { numeros, perfil: escolhido.perfil, material, gabarito, marcarBlocos: opcoes.marcarBlocos === true };
  const ctxOculto = { numeros: numerosOcultos, perfil: escolhido.perfil, material, gabarito, marcarBlocos: opcoes.marcarBlocos === true };
  // O que o autor pôs num apêndice ou anexo sai com ele, depois das referências.
  const foraDosPosTextuais = geradorPosTextual(escolhido.perfil)
    ? doc.blocks.filter((b) => !b.dados._posTextual) : doc.blocks;
  const corpoDosBlocos = (blocos: BlocoExportavel[]): string =>
    corpo({ ...docDoPerfil, blocks: blocos }, ctx, ctxOculto).join('\n').trim();
  const tex = preambulo(doc, escolhido)
    + '\n\\begin{document}\n\n'
    + comNomeNasReferencias(corpo({ ...docDoPerfil, blocks: foraDosPosTextuais }, ctx, ctxOculto).join('\n'), docVisivel, escolhido.perfil)
    + rodapeDeReferencias(docVisivel)
    + comNomeNasReferencias(posTextuais(docVisivel, escolhido.perfil, corpoDosBlocos), docVisivel, escolhido.perfil)
    + (escolhido.perfil === 'artbook' ? descargaDePranchas(docVisivel) : '')
    + '\n\\end{document}\n';
  return escolhido.perfil === 'usp-ifsc-en' ? rotulosEmIngles(tex) : tex;
}

/**
 * Template em inglês: as legendas dos blocos são escritas em português
 * ("Figura \\thefigure"), e a folha mostra "Figure 1" (a numeração nomeia pelo
 * idioma). Só o rótulo seguido do contador é trocado — texto do autor não.
 */
function rotulosEmIngles(tex: string): string {
  const nomes: Record<string, string> = { Figura: 'Figure', Tabela: 'Table', Quadro: 'Chart', Programa: 'Program' };
  return tex.replace(/\b(Figura|Tabela|Quadro|Programa)(~| )(\\the[a-zA-Z]+)/g,
    (_, nome: string, espaco: string, contador: string) => `${nomes[nome]}${espaco}${contador}`);
}
