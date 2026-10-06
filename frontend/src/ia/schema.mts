import { CATALOGO, type CampoCatalogo, type TipoCatalogo } from '../blocks/catalogo.mts';
import { FORMATOS_NDJSON_ACEITOS } from '../projeto.mts';
import { VERSAO_INSTRUCOES } from './instrucoes.mts';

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

function esquemaDeBloco(tipo: TipoCatalogo): EsquemaJSON {
  const propriedades = propriedadesDeObjeto(tipo.campos, tipo.defaults);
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
