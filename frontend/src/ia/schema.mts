import { CATALOGO, type CampoCatalogo, type TipoCatalogo } from '../blocks/catalogo.mts';
import { FORMATOS_NDJSON_ACEITOS } from '../projeto.mts';
import { PALETAS, TIPOS_DE_FIGURA } from '../math/figuras-opcoes.mts';
import { VERSAO_INSTRUCOES } from './instrucoes.mts';
import { PAPEIS } from '../material.mts';

export type EsquemaJSON = Record<string, unknown>;

const propriedadesDeObjeto = (campos: readonly CampoCatalogo[], defaults: Record<string, unknown>): EsquemaJSON => {
  const propriedades: Record<string, EsquemaJSON> = {};
  for (const campo of campos) {
    propriedades[campo.chave] = esquemaDoCampo(campo, defaults[campo.chave]);
  }
  return propriedades;
};

function esquemaDoCampo(campo: CampoCatalogo, padrao: unknown): EsquemaJSON {
  const defaultSchema = structuredClone(padrao);
  let esquema: EsquemaJSON;
  switch (campo.tipo) {
    case 'texto':
    case 'area':
      // Alguns campos acadêmicos, como autores, são listas de linhas apesar de
      // serem editados em uma área de texto no inspetor.
      esquema = Array.isArray(padrao) && padrao.every((item) => typeof item === 'string')
        ? { type: 'array', items: { type: 'string' } }
        : { type: 'string' };
      if (campo.valores) esquema.enum = [...campo.valores];
      break;
    case 'imagem':
      esquema = { type: 'string' };
      break;
    case 'simnao':
      esquema = { type: 'string', enum: campo.valores ?? ['sim', 'nao'] };
      break;
    case 'booleano':
      esquema = campo.anulavel ? { anyOf: [{ type: 'boolean' }, { type: 'null' }] } : { type: 'boolean' };
      break;
    case 'numero':
      esquema = { type: 'number' };
      break;
    case 'tabela':
      esquema = {
        type: 'object',
        properties: { linhas: { type: 'array', items: { type: 'array', items: { type: 'string' } } } },
        required: ['linhas'],
        additionalProperties: false,
      };
      break;
    case 'linhas':
      esquema = {
        type: 'array',
        items: campo.campos?.length
          ? {
            type: 'object',
            properties: Object.fromEntries(campo.campos.map((filho) => [filho.chave, esquemaDoCampo(filho, undefined)])),
            required: campo.campos.filter(({ obrigatorio }) => obrigatorio).map(({ chave }) => chave),
            additionalProperties: false,
          }
          : { type: 'object' },
      };
      break;
    case 'livre':
      esquema = {};
      break;
  }
  if (padrao !== undefined) esquema.default = defaultSchema;
  if (campo.descricao) esquema.description = campo.descricao;
  return esquema;
}

/**
 * O `figura` da equação é "livre" no catálogo (o inspetor tem painel próprio),
 * mas quem edita o arquivo precisa da forma exata: é a mesma que o
 * `normalizarFigura` lê. Sem isto o `artbook.py` aceitava qualquer coisa, e a
 * IA não tinha de onde saber que EDO é `ode_1st`/`ode_2nd`.
 */
const ESQUEMA_DA_FIGURA: EsquemaJSON = {
  type: 'object',
  description: 'Transforma a equação em gráfico: ele toma o lugar da equação, que vira a legenda. '
    + 'Cada parte do latex separada por vírgula tem uma igualdade só, com números no lugar das '
    + 'constantes; várias partes só nas paramétricas (uma por coordenada) e na EDO (a equação e as '
    + 'condições iniciais: "y\' = -2y, y(0) = 1"; 2ª ordem: "y\'\' + 4y = 0, y(0) = 1, y\'(0) = 0").',
  required: ['tipo'],
  properties: {
    tipo: {
      enum: [...TIPOS_DE_FIGURA],
      description: 'Pela forma da equação. explicit_2d: y = \\sin(x) (ou curva implícita, x^2 + y^2 = 4); '
        + 'polar: r = 1 + \\cos\\theta; parametric_2d: x(t) = \\cos t, y(t) = \\sin(2t); '
        + 'linear_constraint: 3x + 2y \\le 12; definite_integral: \\int_0^2 x^2\\,dx; '
        + 'indefinite_integral: \\int \\cos(x)\\,dx (função sempre com parênteses); '
        + 'ode_1st: y\' = -2y, y(0) = 1; ode_2nd: y\'\' + 4y = 0, y(0) = 1, y\'(0) = 0; '
        + 'surface_3d e contour_map (curvas de nível): z = x^2 - y^2; '
        + 'surface_3d_pm: x^2 + y^2 + z^2 = 1; parametric_3d: x(t) = \\cos t, y(t) = \\sin t, z(t) = 0{,}2t; '
        + 'parametric_surface_3d: \\vec{r}(u,v) = (u, v, u^2 - v^2); vector_field_2d: \\vec{F}(x,y) = (-y, x); '
        + 'vector_field_3d: \\vec{F}(x,y,z) = (y, -x, 0{,}5z); pde_heat: u_t = 0{,}1 u_{xx}.',
    },
    altura: { type: 'number', description: 'Altura do gráfico em mm, de 20 a 160; recomendado 40 a 80 (padrão 60).' },
    opcoes: {
      type: 'object',
      properties: {
        enforce1to1: { type: 'boolean', description: 'true mantém escala igual dos eixos; false libera a proporção do quadro, inclusive em contour_map.' },
      },
      description: 'Opcional; números vão como texto ("10"). 2D, integrais e EDOs: windowXMin, '
        + 'windowXMax, windowYMin, windowYMax (enquadram; na EDO o eixo x é o tempo). Superfícies, '
        + 'contorno, calor e campos vetoriais: domainXMin, domainXMax, domainYMin, domainYMax (e '
        + 'domainZMin, domainZMax no campo 3D: a região calculada). showGrid, showAxisLabels, '
        + `showLegend, showColorbar, enforce1to1: true/false. palette (nos coloridos): ${PALETAS.map((p) => p.valor).join(', ')}. `
        + 'Animação: só o vector_field_2d anima, e ele já vem parado (linhas de corrente); '
        + 'para animar de propósito, useStreamlines: false (e particleCount, particleSpeed, '
        + 'trailLength ajustam as partículas). Chave que o tipo não usa é ignorada.',
    },
  },
  additionalProperties: false,
};

/** Configuração de conteúdo de uma subfigura em uma linha de Prancha. */
const ESQUEMA_DA_SUBFIGURA: EsquemaJSON = {
  type: 'object',
  properties: {
    tipo: { enum: ['imagem', 'equacao', 'tikz', 'grafico'] },
    imagem: { type: 'string' },
    tikz: { type: 'string' },
    equacaoLatex: { type: 'string' },
    grafico: ESQUEMA_DA_FIGURA,
    graficoPng: { type: 'object', properties: {
      assinatura: { type: 'string' }, caminho: { type: 'string' }, largura: { type: 'number' },
      altura: { type: 'number' }, dpi: { type: 'number' },
    }, additionalProperties: false },
    figuraLargura: { anyOf: [{ type: 'string' }, { type: 'number' }] },
    legendaFigura: { type: 'string' },
    credito: { type: 'string' },
    etiqueta: { type: 'string' },
    imagemLargura: { type: 'number' },
    imagemAltura: { type: 'number' },
  },
  additionalProperties: false,
};

function esquemaDeBloco(tipo: TipoCatalogo): EsquemaJSON {
  const propriedades = propriedadesDeObjeto(tipo.campos, tipo.defaults);
  if (tipo.tipo === 'equacao' && propriedades.figura) propriedades.figura = ESQUEMA_DA_FIGURA;
  if (tipo.tipo === 'prancha') {
    const linhas = propriedades.linhas as { items?: { properties?: Record<string, EsquemaJSON> } } | undefined;
    if (linhas?.items?.properties?.figura) {
      linhas.items.properties.figura = { anyOf: [ESQUEMA_DA_SUBFIGURA, { type: 'null' }] };
    }
  }
  if (!tipo.tipo.startsWith('pretextuais-')) {
    // Marcações do MATERIAL — valem em todo bloco comum e são a única fonte da
    // versão do aluno e do material de exercícios (`src/material.mts`). Sem
    // elas aqui, o `artbook.py` recusaria um projeto com um bloco marcado: o
    // `_oculto` já era recusado antes desta entrada existir.
    propriedades._oculto = {
      type: 'boolean',
      description: 'O bloco continua no projeto, mas não aparece na folha nem na impressão.',
    };
    propriedades._papel = {
      enum: [...PAPEIS],
      description: 'Categoria marcada pelo autor: enunciado, dica, resolução ou orientação ao professor. '
        + 'A versão do aluno omite dica, resolução e orientação, conforme m.material.ocultosNoAluno.',
    };
    propriedades._grupo = {
      type: 'string',
      description: 'Nome do grupo a que o bloco pertence (ex.: exercicio-banquete). Os blocos do grupo '
        + 'formam uma unidade de exercício; os atributos ficam em m.material.grupos.',
    };
    propriedades._area = {
      enum: ['a', 'b', 'c', 'd'],
      description: 'Área do modelo da Folha de atividade em que o bloco de conteúdo entra '
        + '(a letra é a área declarada pelo modelo; área ausente ou desconhecida cai na padrão).',
    };
  }
  if (!tipo.tipo.startsWith('pretextuais-')) propriedades._posTextual = {
    type: 'object',
    description: 'Metadados internos de posição, usados pelo template TCC UNIP em apêndices e anexos.',
    required: ['id', 'campo', 'grupo', 'letra', 'tipoElemento'],
    properties: {
      id: { type: 'string', minLength: 1 },
      campo: { enum: ['conteudoApendice', 'conteudoAnexo'] },
      grupo: { type: 'string', minLength: 1 },
      // Letra na UNIP (`A`, `B`…) e NÚMERO na UNIFESP (`1`, `2`…), que numera os
      // apêndices em arábico por exigência da norma 4.3.1 — o mesmo campo serve
      // aos dois, e o esquema aceita as duas formas.
      letra: { type: 'string', pattern: '^[A-Z0-9]+$' },
      tipoElemento: { enum: ['apendice', 'anexo'] },
      marcador: { const: true },
    },
    additionalProperties: false,
    oneOf: [
      { properties: { campo: { const: 'conteudoApendice' }, tipoElemento: { const: 'apendice' } } },
      { properties: { campo: { const: 'conteudoAnexo' }, tipoElemento: { const: 'anexo' } } },
    ],
  };
  return {
    type: 'object',
    required: ['i', 'T', 'd'],
    properties: {
      i: { type: 'string', minLength: 1 },
      T: { const: tipo.chaveCurta ?? tipo.tipo },
      d: {
        type: 'object',
        properties: propriedades,
        required: tipo.campos.filter(({ obrigatorio }) => obrigatorio).map(({ chave }) => chave),
        additionalProperties: false,
      },
      C: { enum: ['texto', 'nota'] },
    },
    additionalProperties: false,
  };
}

const esquemaDeCabecalho: EsquemaJSON = {
  type: 'object',
  required: ['f', 'v', 'l', 'n', 'p', 'm'],
  properties: {
    f: { enum: [...FORMATOS_NDJSON_ACEITOS] },
    v: { type: 'integer' },
    l: { type: 'boolean' },
    n: { type: 'boolean' },
    p: {
      anyOf: [
        { type: 'null' },
        {
          type: 'object',
          required: ['id', 'versao'],
          properties: { id: { type: 'string' }, versao: { type: 'integer' } },
          additionalProperties: false,
        },
      ],
    },
    m: { anyOf: [{ type: 'null' }, { type: 'object' }] },
  },
  additionalProperties: false,
};

/** Gera o schema de uma linha do projeto NDJSON (cabeçalho ou bloco). */
export function gerarSchema(catalogo: readonly TipoCatalogo[] = CATALOGO): EsquemaJSON {
  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    $comment: `gerado pelo editor Artbook: ${VERSAO_INSTRUCOES}`,
    title: 'Linha do projeto Artbook NDJSON',
    description: 'Valide cada linha do projeto.ndjson individualmente.',
    oneOf: [esquemaDeCabecalho, ...catalogo.map(esquemaDeBloco)],
  };
}
