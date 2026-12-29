/** Converte os blocos neutros do parser LaTeX nos tipos de bloco do editor. */
import { COLUNA, TIPO_BLOCO } from '../constants.ts';
import { defaultsDoTipo } from '../blocks/catalogo.mts';
import { MODELO, largurasDasCelulas, modeloParaFiguras } from '../blocks/prancha.mts';
import type { LinhaPrancha } from '../blocks/prancha.mts';
import { tipoPretextualDoPerfil } from '../perfis/pretextual-do-perfil.mts';
import { esquemaPosTextual } from '../perfis/pos-textuais.mts';
import { PASTA_TIKZ } from './imagens.mts';
import { textoDeCampo } from './marcacao.mts';
import { CHAVE_SUMARIO_LATEX, extrairSumarioLatex, serializarSumarioLatex } from './sumario.mts';
import { LARGURA_DO_TEXTO_CM, percentualDaFracao } from './texto.mts';
import { normalizarRotuloLatex } from './rotulo.mts';
import { avisosDeCitacoes, referenciasDeBibTeX } from './bibliografia.mts';
import type { AvisoImportacaoLatex, BlocoComFonte, FonteLinha, ProjetoLatex } from './projeto.mts';
import type { BlocoLatex, DadosFigura } from './tipos.mts';

export interface BlocoImportado {
  id: string;
  tipo: string;
  dados: Record<string, unknown>;
  coluna?: string;
}

export interface ResultadoImportacaoLatex {
  blocks: BlocoImportado[];
  avisos: AvisoImportacaoLatex[];
  metadados?: Record<string, string>;
  origensBlocos: Record<string, FonteLinha>;
}

type GerarId = () => string;

const TIPOS_DE_TITULO = [
  TIPO_BLOCO.CAPITULO, TIPO_BLOCO.SECAO, TIPO_BLOCO.SUBSECAO, TIPO_BLOCO.SUBSUBSECAO,
];
const LINGUAGENS_DE_CODIGO: Record<string, string> = {
  python: 'Python', py: 'Python', julia: 'Julia', jl: 'Julia', c: 'C',
  sh: 'sh', bash: 'sh', shell: 'sh', r: 'R', matlab: 'Matlab',
};

/** Etiqueta pronta para o bloco, avisando quando ela não é segura para o TeX gerado. */
function etiquetaDoBloco(
  bruta: string, codigo: string, avisos: AvisoImportacaoLatex[],
): { etiqueta: string } | Record<string, never> {
  const etiqueta = normalizarRotuloLatex(bruta);
  if (bruta && !etiqueta) {
    avisos.push({ codigo, mensagem: 'A etiqueta contém caracteres não suportados e não foi exportada.', trecho: bruta.slice(0, 120) });
  }
  return etiqueta ? { etiqueta } : {};
}

/** A disposição que as larguras do LaTeX produzem: empilhadas quando duas não cabem na linha, três lado a lado quando cabem. */
function modeloDasSubfiguras(subfiguras: readonly DadosFigura[]): string {
  const larguras = subfiguras.map(({ largura }) => Number(largura) / 100);
  if (larguras.every((largura) => largura > 0)) {
    if (larguras.slice(1).every((largura, i) => largura + larguras[i] > 1)) return MODELO.FAIXAS;
    if (larguras.length === 3 && larguras[0] + larguras[1] + larguras[2] <= 1) return MODELO.GRADE_3X1;
  }
  return modeloParaFiguras(subfiguras.length, MODELO.UNICA);
}

function converterBloco(bloco: BlocoComFonte, avisos: AvisoImportacaoLatex[], gerarId: GerarId): Omit<BlocoImportado, 'id'> {
  switch (bloco.tipo) {
    case 'titulo': {
      const tipo = TIPOS_DE_TITULO[Math.max(1, Math.min(4, bloco.nivel)) - 1];
      return {
        tipo,
        dados: {
          titulo: bloco.titulo,
          ...(bloco.semNumero ? { semNumero: true } : {}),
          ...(bloco.parte ? { parte: bloco.parte } : {}),
          ...etiquetaDoBloco(bloco.etiqueta, 'etiqueta_invalida', avisos),
        },
      };
    }
    case 'capa':
      return {
        tipo: TIPO_BLOCO.CAPA,
        dados: {
          etiqueta: bloco.etiqueta,
          titulo: bloco.titulo,
          subtitulo: bloco.subtitulo,
          descricao: bloco.descricao,
          data: bloco.data,
          ...bloco.tipografia,
        },
      };
    case 'paragrafo':
      return { tipo: TIPO_BLOCO.PARAGRAFO, dados: { texto: bloco.texto } };
    case 'equacao':
      return {
        tipo: TIPO_BLOCO.EQUACAO,
        dados: { latex: bloco.latex, numerada: bloco.numerada ? 'sim' : 'nao', ...etiquetaDoBloco(bloco.etiqueta, 'etiqueta_equacao_invalida', avisos) },
      };
    case 'lista':
      return { tipo: TIPO_BLOCO.LISTA, dados: { itens: bloco.itens, marcada: bloco.ordenada ? 'nao' : 'sim', ...(bloco.alfabetica ? { estiloNumeracao: 'alfabetica' } : {}) } };
    case 'codigo':
      return {
        tipo: TIPO_BLOCO.CODIGO,
        dados: { codigo: bloco.codigo, linguagem: LINGUAGENS_DE_CODIGO[bloco.linguagem.toLowerCase()] ?? '', credito: bloco.credito ?? '', ...(bloco.titulo ? { titulo: bloco.titulo } : {}) },
      };
    case 'citacao':
      // No LaTeX a citação fica no texto; sem a coluna, o editor a poria na margem.
      return { tipo: TIPO_BLOCO.CITACAO, coluna: COLUNA.TEXTO, dados: { texto: bloco.texto, autor: bloco.autor } };
    case 'nota':
      return {
        tipo: TIPO_BLOCO.NOTA_LATERAL,
        ...(bloco.titulo ? { coluna: COLUNA.TEXTO } : {}),
        dados: { titulo: bloco.titulo ?? '', corpo: bloco.texto },
      };
    case 'figura':
      return {
        tipo: TIPO_BLOCO.FIGURA,
        ...(bloco.lateral ? { coluna: COLUNA.NOTA } : {}),
        dados: {
          // Crédito vazio é explícito: sem o campo, o editor escreveria "Autoria Própria".
          imagem: bloco.imagem, legenda: bloco.legenda, credito: bloco.credito, figuraLargura: bloco.largura,
          ...(bloco.recorte ? { figuraRecorte: bloco.recorte } : {}),
          ...etiquetaDoBloco(bloco.etiqueta, 'etiqueta_figura_invalida', avisos),
        },
      };
    case 'prancha': {
      const modelo = modeloDasSubfiguras(bloco.subfiguras);
      const celulas = largurasDasCelulas(modelo, bloco.subfiguras.length);
      return {
        tipo: TIPO_BLOCO.PRANCHA,
        dados: {
          modelo,
          noTexto: true,
          tema: 'claro',
          titulo: bloco.titulo,
          credito: bloco.credito,
          ...etiquetaDoBloco(bloco.etiqueta, 'etiqueta_figura_invalida', avisos),
          linhas: bloco.subfiguras.map((sub, i): LinhaPrancha => ({
            id: gerarId(),
            figura: {
              tipo: 'imagem',
              imagem: sub.imagem,
              legendaFigura: sub.legenda,
              credito: sub.credito,
              // No LaTeX a largura é da página; no bloco, da célula.
              figuraLargura: sub.largura && percentualDaFracao(Number(sub.largura) / 100 / celulas[i]),
              ...etiquetaDoBloco(sub.etiqueta, 'etiqueta_figura_invalida', avisos),
            },
          })),
        },
      };
    }
    case 'tabela': {
      const colunas = Math.max(...bloco.linhas.map((linha) => linha.length));
      return {
        tipo: TIPO_BLOCO.TABELA,
        dados: {
          tabela: { linhas: bloco.linhas.map((linha) => Array.from({ length: colunas }, (_, i) => linha[i] ?? '')) },
          cabecalho: bloco.cabecalho, legenda: bloco.legenda, credito: bloco.credito, nota: bloco.nota,
          tipoTabela: bloco.quadro ? 'quadro' : 'tabela',
          ...etiquetaDoBloco(bloco.etiqueta, 'etiqueta_tabela_invalida', avisos),
        },
      };
    }
    case 'latex':
      return {
        tipo: TIPO_BLOCO.CODIGO, coluna: COLUNA.TEXTO,
        dados: { codigo: bloco.latex, linguagem: '', credito: '', titulo: `Ambiente LaTeX: ${bloco.ambiente}` },
      };
  }
}

/** Folhas pré-textuais do modelo reconhecido ou, sem modelo, título e autores antes do corpo. */
function blocosDeCabecalho(projeto: ProjetoLatex): Array<Omit<BlocoImportado, 'id'>> {
  const pretextual = projeto.modelo && tipoPretextualDoPerfil(projeto.modelo.perfil);
  if (projeto.modelo && pretextual) {
    return [{ tipo: pretextual, coluna: COLUNA.TEXTO, dados: { ...defaultsDoTipo(pretextual), ...projeto.modelo.dados } }];
  }
  const { titulo, autores } = projeto.meta;
  if (projeto.meta.capa && titulo && projeto.blocos[0]?.tipo !== 'capa') {
    return [{
      tipo: TIPO_BLOCO.CAPA, coluna: COLUNA.TEXTO,
      dados: { etiqueta: autores ?? '', titulo, subtitulo: projeto.meta.data ?? '', descricao: projeto.meta.editora ?? '', data: '' },
    }];
  }
  const primeiro = projeto.blocos[0];
  const tituloJaNoCorpo = !!titulo && primeiro?.tipo === 'titulo' && primeiro.titulo === titulo;
  return [
    // Sem número: o título do trabalho como capítulo 1 empurrava a Introdução para 2.
    ...(titulo && !tituloJaNoCorpo ? [{ tipo: TIPO_BLOCO.CAPITULO, dados: { numero: '', prefixo: '', titulo, semNumero: true } }] : []),
    ...(autores ? [{ tipo: TIPO_BLOCO.PARAGRAFO, dados: { texto: autores } }] : []),
  ];
}

/** `1` → `A`, `27` → `AA`: a letra do apêndice ou anexo. */
function letraDoElemento(ordem: number): string {
  const resto = (ordem - 1) % 26;
  const anteriores = Math.floor((ordem - 1) / 26);
  return (anteriores ? letraDoElemento(anteriores) : '') + String.fromCharCode(65 + resto);
}

/**
 * Leva cada capítulo escrito depois de `\appendix`/`\annex`, com tudo o que vem dentro dele, para
 * o apêndice ou anexo do modelo. O primeiro de cada tipo mora no bloco pré-textual (`temApendice`,
 * `tituloApendice`); os seguintes são capítulos marcados com a própria letra.
 */
function criarDestinoPosTextual(pretextual: BlocoImportado | undefined, perfil: string | undefined) {
  const esquema = esquemaPosTextual(perfil);
  const ordem = { apendice: 0, anexo: 0 };
  let destino: Record<string, unknown> | null = null;
  /** O bloco no lugar certo; `null` quando ele abriu o elemento A, que não é um bloco. */
  return (bloco: BlocoImportado, origem: BlocoComFonte): BlocoImportado | null => {
    if (!pretextual || !esquema?.marcador) return bloco;
    if (origem.tipo === 'titulo' && origem.nivel === 1) {
      destino = null;
      const { elemento } = origem;
      if (!elemento) return bloco;
      const sufixo = elemento === 'apendice' ? 'Apendice' : 'Anexo';
      const titulo = textoDeCampo(origem.titulo);
      ordem[elemento] += 1;
      const primeiro = ordem[elemento] === 1;
      destino = {
        id: pretextual.id, campo: `conteudo${sufixo}`, grupo: primeiro ? esquema[elemento] : bloco.id,
        letra: letraDoElemento(ordem[elemento]), tipoElemento: elemento,
      };
      if (!primeiro) return { ...bloco, dados: { ...bloco.dados, titulo, _posTextual: { ...destino, marcador: true } } };
      Object.assign(pretextual.dados, {
        [`tem${sufixo}`]: true, [`titulo${sufixo}`]: titulo,
        ...(bloco.dados.etiqueta ? { [`etiqueta${sufixo}`]: bloco.dados.etiqueta } : {}),
      });
      return null;
    }
    return destino ? { ...bloco, dados: { ...bloco.dados, _posTextual: { ...destino } } } : bloco;
  };
}

/** Um bloco neutro do parser vira um bloco do editor, com o id pedido. */
export function importarBlocoLatex(bloco: BlocoLatex, id: string): BlocoImportado {
  const convertido = converterBloco({ ...bloco, fonte: null }, [], () => `${id}-p`);
  return { id, ...convertido };
}

/** Blocos do editor, avisos e origem (arquivo:linha) de um projeto LaTeX analisado. */
export function blocosDoProjeto(projeto: ProjetoLatex, gerarId: GerarId): ResultadoImportacaoLatex {
  const resultado: ResultadoImportacaoLatex = { blocks: [], avisos: [...projeto.avisos], origensBlocos: {} };
  const { titulo, autores, data } = projeto.meta;
  if (titulo || autores || data) {
    resultado.metadados = { ...(titulo ? { titulo } : {}), ...(autores ? { autores } : {}), ...(data ? { data } : {}) };
  }
  for (const bloco of blocosDeCabecalho(projeto)) resultado.blocks.push({ id: gerarId(), ...bloco });

  const posicionar = criarDestinoPosTextual(resultado.blocks[0], projeto.modelo?.perfil);
  for (const bloco of projeto.blocos) {
    const avisosDoBloco: AvisoImportacaoLatex[] = [];
    const convertido = posicionar({ id: gerarId(), ...converterBloco(bloco, avisosDoBloco, gerarId) }, bloco);
    if (convertido) resultado.blocks.push(convertido);
    if (bloco.fonte) {
      if (convertido) resultado.origensBlocos[convertido.id] = bloco.fonte;
      for (const aviso of avisosDoBloco) { aviso.arquivo = bloco.fonte.arquivo; aviso.linha = bloco.fonte.linha; }
    }
    resultado.avisos.push(...avisosDoBloco);
  }

  const bibliografia = referenciasDeBibTeX(projeto.bibliografias, gerarId);
  resultado.blocks.push(...bibliografia.referencias);
  Object.assign(resultado.origensBlocos, bibliografia.origens);
  resultado.avisos.push(
    ...bibliografia.avisos,
    ...avisosDeCitacoes(projeto.citacoes, bibliografia.referencias, projeto.nociteTodos),
  );
  // A importação compilada troca estes blocos por parágrafos posicionais; guardar
  // os títulos aqui é o que permite ao Sumário/Contorno reencontrá-los depois.
  const sumario = extrairSumarioLatex(resultado.blocks, resultado.origensBlocos);
  // Sempre grava a chave (mesmo vazia): ao importar por cima de outro projeto, o
  // metadado antigo não pode sobrar no documento novo.
  resultado.metadados = { ...(resultado.metadados ?? {}), [CHAVE_SUMARIO_LATEX]: serializarSumarioLatex(sumario) };
  return resultado;
}

/** O desenho em TikZ vira PNG a 300 dpi: os pixels dizem o tamanho que ele tem no PDF. */
const PIXELS_DO_TEXTO = LARGURA_DO_TEXTO_CM / 2.54 * 300;

/** Aponta cada figura para a URL da imagem já guardada (ou '' quando a imagem não veio no ZIP). */
export function apontarImagens(
  blocos: readonly BlocoImportado[],
  urlPorArquivoZip: ReadonlyMap<string, string>,
  dimensoesPorArquivoZip?: ReadonlyMap<string, { largura: number; altura: number }>,
): BlocoImportado[] {
  const resolver = (caminhoBruto: unknown, largura: unknown, celula = 1) => {
    const caminho = String(caminhoBruto ?? '');
    const url = urlPorArquivoZip.get(caminho) ?? '';
    const dim = url ? dimensoesPorArquivoZip?.get(caminho) : undefined;
    // Sem largura declarada, o TikZ sai no tamanho natural; senão, seria esticado até a margem.
    const natural = dim && !largura && caminho.startsWith(PASTA_TIKZ)
      ? percentualDaFracao(dim.largura / PIXELS_DO_TEXTO / celula) : '';
    return {
      imagem: url,
      ...(dim ? { imagemLargura: dim.largura, imagemAltura: dim.altura } : {}),
      ...(natural ? { figuraLargura: natural } : {}),
    };
  };
  return blocos.map((bloco) => {
    if (bloco.tipo === TIPO_BLOCO.FIGURA) {
      return { ...bloco, dados: { ...bloco.dados, ...resolver(bloco.dados.imagem, bloco.dados.figuraLargura) } };
    }
    if (bloco.tipo === TIPO_BLOCO.PRANCHA && Array.isArray(bloco.dados.linhas)) {
      const celulas = largurasDasCelulas(bloco.dados.modelo, bloco.dados.linhas.length);
      const linhas = (bloco.dados.linhas as LinhaPrancha[]).map((linha, i) => (
        linha.figura
          ? { ...linha, figura: { ...linha.figura, ...resolver(linha.figura.imagem, linha.figura.figuraLargura, celulas[i]) } }
          : linha
      ));
      return { ...bloco, dados: { ...bloco.dados, linhas } };
    }
    return bloco;
  });
}
