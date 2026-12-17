// Folha de atividade e lacunas: regras só nos templates autorais, schema
// aceitando F/R/_area/lacunas e o normalizar preservando as marcações.
import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogoPadrao } from '../perfis/documento.mts';
import { defaultsDoTipo } from '../blocks/catalogo.mts';
import { montarRegrasDoTemplate } from './instrucoes.mts';
import { montarPacote } from './pacote.mts';
import { gerarSchema } from './schema.mts';
import { extrair } from './extrair.mts';
import { normalizar } from './normalizar.mts';

const AUTORAIS = ['artbook', 'pagina-limpa', 'pagina-duas-colunas', 'nuwell-report'];
const OUTROS = catalogoPadrao.map((perfil) => perfil.id).filter((id) => !AUTORAIS.includes(id));

const CONCEITOS = [
  '"T":"F"', '"T":"R"', '_area', '_grupo', '_papel',
  '{{resposta}}', '{{resposta|letras}}', '{{resposta|40}}',
  'rotuloFlutuante', 'alturaMm', 'papel', 'desenho', 'lado', 'rotuloLado', 'respostaLado',
  'GABARITO', 'UMA página', 'universidade', 'conteúdo demais',
];

test('regras e pacote ensinam a folha e as lacunas só nos templates autorais', () => {
  assert.deepEqual(AUTORAIS, ['artbook', 'pagina-limpa', 'pagina-duas-colunas', 'nuwell-report']);
  assert.ok(OUTROS.length >= 8, 'o catálogo precisa ter os institucionais para a negação valer');
  for (const id of AUTORAIS) {
    const regras = montarRegrasDoTemplate(id);
    assert.match(regras, /FOLHA DE ATIVIDADE E LACUNAS/u, `regras de ${id}`);
    for (const conceito of CONCEITOS) {
      assert.ok(regras.includes(conceito), `${id}: regras sem ${conceito}`);
    }
    const pacote = montarPacote({ doc: { blocks: [] }, idsDoTrecho: [], perfil: id });
    assert.match(pacote, /FOLHA DE ATIVIDADE E LACUNAS/u, `pacote de ${id}`);
    for (const conceito of CONCEITOS) {
      assert.ok(pacote.includes(conceito), `${id}: pacote sem ${conceito}`);
    }
  }
  for (const id of OUTROS) {
    const regras = montarRegrasDoTemplate(id);
    assert.doesNotMatch(regras, /FOLHA DE ATIVIDADE E LACUNAS/u, `regras de ${id}`);
    assert.doesNotMatch(regras, /\{\{resposta/u, `lacunas fora do autoral: ${id}`);
    const pacote = montarPacote({ doc: { blocks: [] }, idsDoTrecho: [], perfil: id });
    assert.doesNotMatch(pacote, /FOLHA DE ATIVIDADE E LACUNAS/u, `pacote de ${id}`);
    assert.doesNotMatch(pacote, /\{\{resposta/u, `lacunas no pacote fora do autoral: ${id}`);
  }
});

const schema = gerarSchema();
const ramo = (chave) => schema.oneOf.find((item) => item.properties?.T?.const === chave);

function validar(valor, esquema) {
  if (esquema.oneOf) return esquema.oneOf.filter((alternativa) => validar(valor, alternativa)).length === 1;
  if (esquema.const !== undefined && valor !== esquema.const) return false;
  if (esquema.anyOf) return esquema.anyOf.some((alternativa) => validar(valor, alternativa));
  if (esquema.enum && !esquema.enum.includes(valor)) return false;
  if (esquema.type === 'object') {
    if (!valor || typeof valor !== 'object' || Array.isArray(valor)) return false;
    if ((esquema.required ?? []).some((chave) => !Object.hasOwn(valor, chave))) return false;
    const propriedades = esquema.properties ?? {};
    if (esquema.additionalProperties === false && Object.keys(valor).some((chave) => !Object.hasOwn(propriedades, chave))) return false;
    return Object.entries(propriedades).every(([chave, sub]) => !Object.hasOwn(valor, chave) || validar(valor[chave], sub));
  }
  if (esquema.type === 'array') return Array.isArray(valor) && valor.every((item) => validar(item, esquema.items));
  if (esquema.type === 'string') return typeof valor === 'string' && (esquema.minLength === undefined || valor.length >= esquema.minLength)
    && (esquema.pattern === undefined || new RegExp(esquema.pattern, 'u').test(valor));
  if (esquema.type === 'boolean') return typeof valor === 'boolean';
  if (esquema.type === 'integer') return Number.isInteger(valor);
  if (esquema.type === 'number') return typeof valor === 'number' && Number.isFinite(valor);
  if (esquema.type === 'null') return valor === null;
  return true;
}

test('schema aceita o bloco F com todos os modelos e campos', () => {
  const folha = ramo('F');
  assert.ok(folha, 'falta o ramo F no schema');
  const linha = (modelo, extra = {}) => ({
    i: 'f1', T: 'F',
    d: { titulo: 'Ciclo da água', subtitulo: 'Leia e responda.', modelo, papel: 'branco', densidade: 'normal', cabecalho: true, ...extra },
  });
  for (const modelo of ['caixas', 'colunas', 'leitura', 'investigacao', 'mista']) {
    assert.equal(validar(linha(modelo), folha), true, modelo);
  }
  assert.equal(validar(linha('mista', { papel: 'pautado', densidade: 'compacta', cabecalho: false }), folha), true);
  assert.equal(validar(linha('inexistente'), folha), false);
  assert.equal(validar(linha('mista', { papel: 'fantasma' }), folha), false);
  assert.equal(validar(linha('mista', { densidade: 'larga' }), folha), false);
  assert.equal(validar(linha('mista', { cabecalho: 'sim' }), folha), false);
  assert.equal(validar(linha('mista', { campoInventado: true }), folha), false);
});

test('schema aceita _area em bloco comum e recusa valor fora de a..d', () => {
  const paragrafo = ramo('p');
  for (const area of ['a', 'b', 'c', 'd']) {
    assert.equal(validar({ i: 'p1', T: 'p', d: { texto: 'Oi', _area: area } }, paragrafo), true, area);
  }
  assert.equal(validar({ i: 'p1', T: 'p', d: { texto: 'Oi', _area: 'z' } }, paragrafo), false);
  assert.equal(validar({ i: 'p1', T: 'p', d: { texto: 'Oi', _area: 1 } }, paragrafo), false);
  // O pré-textual é estrutural: não recebe marcação de folha/material.
  const ita = ramo('I');
  assert.equal(Object.hasOwn(ita.properties.d.properties, '_area'), false);
  const dadosIta = structuredClone(defaultsDoTipo('pretextuais-ita'));
  assert.equal(validar({ i: 'i1', T: 'I', d: { ...dadosIta, _area: 'a' } }, ita), false);
});

test('schema aceita os campos novos opcionais do espaço de resposta', () => {
  const espaco = ramo('R');
  const base = { i: 'r1', T: 'R', d: { rotulo: 'Resposta', linhas: '4' } };
  assert.equal(validar(base, espaco), true, 'projeto antigo sem os campos novos continua válido');
  assert.equal(validar({
    i: 'r1', T: 'R',
    d: {
      ...base.d,
      estilo: 'linhas',
      rotuloFlutuante: true,
      alturaMm: 45,
      papel: 'pautado',
      lado: 'sim',
      rotuloLado: 'Cálculo',
      respostasLado: 'não deve existir',
    },
  }, espaco), false, 'campo com erro de digitação não passa');
  const completo = {
    ...base,
    d: {
      ...base.d,
      estilo: 'linhas',
      rotuloFlutuante: true,
      alturaMm: 45,
      papel: 'pautado',
      lado: 'sim',
      rotuloLado: 'Cálculo',
      respostaLado: 'Q = m·L',
      desenho: false,
      resposta: 'Gabarito do professor',
    },
  };
  assert.equal(validar(completo, espaco), true);
  assert.equal(validar({ ...completo, d: { ...completo.d, alturaMm: '45' } }, espaco), false);
  assert.equal(validar({ ...completo, d: { ...completo.d, rotuloFlutuante: 'sim' } }, espaco), false);
  assert.equal(validar({ ...completo, d: { ...completo.d, papel: 'herdado' } }, espaco), false);
});

test('schema aceita lacunas no texto dos campos textuais', () => {
  const paragrafo = ramo('p');
  for (const texto of [
    'A água {{evapora}} ao receber calor.',
    'A água {{evaporação|letras}} sobe.',
    'Complete com {{condensação|40}} e {{precipitação|letras|32}}.',
  ]) {
    assert.equal(validar({ i: 'p1', T: 'p', d: { texto } }, paragrafo), true, texto);
  }
});

const contexto = () => {
  let proximo = 0;
  return { perfil: 'artbook', novoId: () => `novo-${++proximo}` };
};

test('normalizar preserva _papel, _grupo, _oculto e _area no vaivém da IA', () => {
  const F = {
    i: 'f1', T: 'F',
    d: { ...defaultsDoTipo('folha'), titulo: 'Ciclo da água', subtitulo: 'Leia e responda.', modelo: 'mista', papel: 'pautado', densidade: 'compacta' },
  };
  const P = {
    i: 'p1', T: 'p',
    d: {
      texto: 'A água {{evapora}} e forma {{nuvens|letras|30}}.',
      _papel: 'enunciado', _grupo: 'exercicio-agua', _oculto: false, _area: 'b',
    },
  };
  const R = {
    i: 'r1', T: 'R',
    d: {
      rotulo: 'Resposta', linhas: '4', estilo: 'linhas', rotuloFlutuante: true, alturaMm: 45,
      papel: 'pautado', lado: 'sim', rotuloLado: 'Cálculo', respostaLado: 'Q = m·L',
      resposta: 'Vapor de água.', desenho: false, _area: 'a',
    },
  };
  const entrada = [F, P, R].map((item) => JSON.stringify(item)).join('\n');
  const extraido = extrair(entrada);
  assert.deepEqual(extraido.problemas, []);
  const saida = normalizar(extraido, contexto());
  assert.deepEqual(saida.erros, []);
  assert.deepEqual(saida.reparos, []);
  assert.deepEqual(saida.avisos, []);
  assert.deepEqual(saida.blocos.map(({ dados }) => dados), [F.d, P.d, R.d]);
});

test('normalizar recusa _papel/_area fora do schema sem descartar silenciosamente', () => {
  const entrada = JSON.stringify({
    i: 'p1', T: 'p', d: { texto: 'Oi', _papel: 'resposta', _area: 'z' },
  });
  const saida = normalizar(extrair(entrada), contexto());
  assert.equal(saida.blocos.length, 0);
  const invalidos = saida.erros.filter(({ codigo }) => codigo === 'N9-campo-invalido');
  assert.equal(invalidos.length, 2);
  assert.ok(invalidos.some(({ paraIA }) => paraIA.includes('enunciado')));
  assert.ok(invalidos.some(({ paraIA }) => paraIA.includes('a, b, c, d')));
});
