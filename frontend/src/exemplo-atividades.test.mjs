// Exemplo de atividades: carrega/valida no formato do projeto, tem uma folha
// de cada modelo e passa no schema sem erros. Também confere o item do menu.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOGO } from './blocks/catalogo.mts';
import { conteudoDepoisDaFolha } from './blocks/folha-atividade.mts';
import { exemploAtividades } from './exemplo.ts';
import { abrir, paraNDJSON, serializar, validar } from './projeto.mts';
import { gerarSchema } from './ia/schema.mts';
import { ALVOS_MAPEADOS } from './ui/ribbon-icones.mts';
import { MENUS } from '../svelte/src/menus/menus-da-barra.ts';

const registry = Object.fromEntries(CATALOGO.map(({ tipo, defaults }) => [tipo, { defaults }]));
const MODELOS = ['caixas', 'colunas', 'leitura', 'investigacao', 'mista'];

test('o exemplo de atividades carrega e valida no projeto (abrir/validar)', () => {
  const doc = exemploAtividades();
  const v = validar({ ...serializar(doc), estilo: doc.estilo }, registry);
  assert.equal(v.ok, true, v.erros.join('; '));
  assert.deepEqual(v.avisos, []);

  const texto = paraNDJSON(serializar(doc));
  const aberto = abrir(texto, registry);
  assert.equal(aberto.ok, true, aberto.erros.join('; '));
  assert.deepEqual(aberto.migracoes, []);
  assert.equal(aberto.doc.estilo.id, 'artbook');
  assert.equal(aberto.doc.blocks.length, doc.blocks.length);
});

test('o exemplo tem uma folha de cada modelo, com conteúdo e lacunas', () => {
  const doc = exemploAtividades();
  const folhas = doc.blocks.filter(({ tipo }) => tipo === 'folha');
  assert.equal(folhas.length, 5);
  assert.deepEqual(folhas.map(({ dados }) => dados.modelo), MODELOS);
  for (const [indice, folha] of doc.blocks.entries()) {
    if (folha.tipo !== 'folha') continue;
    const { blocos } = conteudoDepoisDaFolha(doc.blocks, indice);
    assert.ok(blocos.length > 0, `${folha.id} ficou sem conteúdo`);
    assert.ok(blocos.some(({ dados }) => Object.values(dados).some((valor) => typeof valor === 'string' && /\{\{[^}]+\}\}/u.test(valor))),
      `${folha.id} precisa de lacunas no conteúdo`);
    assert.ok(blocos.some(({ tipo, dados }) => tipo === 'espaco-resposta' && String(dados.resposta ?? '').trim()),
      `${folha.id} precisa de espaço de resposta com gabarito`);
  }
  const respostas = doc.blocks.filter(({ tipo }) => tipo === 'espaco-resposta');
  assert.ok(respostas.some(({ dados }) => dados.rotuloFlutuante === true));
  assert.ok(respostas.some(({ dados }) => dados.alturaMm === 28 || dados.alturaMm === 35));
  assert.ok(respostas.some(({ dados }) => dados.lado === 'sim'));
  assert.ok(respostas.some(({ dados }) => dados.desenho === true));
});

function validarSchema(valor, esquema) {
  if (esquema.oneOf) return esquema.oneOf.filter((alternativa) => validarSchema(valor, alternativa)).length === 1;
  if (esquema.const !== undefined && valor !== esquema.const) return false;
  if (esquema.anyOf) return esquema.anyOf.some((alternativa) => validarSchema(valor, alternativa));
  if (esquema.enum && !esquema.enum.includes(valor)) return false;
  if (esquema.type === 'object') {
    if (!valor || typeof valor !== 'object' || Array.isArray(valor)) return false;
    if ((esquema.required ?? []).some((chave) => !Object.hasOwn(valor, chave))) return false;
    const propriedades = esquema.properties ?? {};
    if (esquema.additionalProperties === false && Object.keys(valor).some((chave) => !Object.hasOwn(propriedades, chave))) return false;
    return Object.entries(propriedades).every(([chave, sub]) => !Object.hasOwn(valor, chave) || validarSchema(valor[chave], sub));
  }
  if (esquema.type === 'array') return Array.isArray(valor) && valor.every((item) => validarSchema(item, esquema.items));
  if (esquema.type === 'string') return typeof valor === 'string' && (esquema.minLength === undefined || valor.length >= esquema.minLength)
    && (esquema.pattern === undefined || new RegExp(esquema.pattern, 'u').test(valor));
  if (esquema.type === 'boolean') return typeof valor === 'boolean';
  if (esquema.type === 'integer') return Number.isInteger(valor);
  if (esquema.type === 'number') return typeof valor === 'number' && Number.isFinite(valor);
  if (esquema.type === 'null') return valor === null;
  return true;
}

test('o exemplo de atividades não tem erro de schema em nenhuma linha', () => {
  const schema = gerarSchema();
  const linhas = paraNDJSON(serializar(exemploAtividades())).trimEnd().split('\n').map((linha) => JSON.parse(linha));
  assert.ok(linhas.length > 10);
  for (const [indice, linha] of linhas.entries()) {
    assert.equal(validarSchema(linha, schema), true, `linha ${indice + 1} fora do schema: ${JSON.stringify(linha).slice(0, 120)}`);
  }
});

test('o exemplo de atividades tem item próprio no menu Documento e ícone no ribbon', () => {
  const documento = MENUS.find(({ id }) => id === 'menu-documento');
  assert.ok(documento);
  // Os exemplos moram no submenu "Exemplos" do menu Documento.
  const entradas = documento.itens.flatMap((entrada) => (typeof entrada === 'object' && Array.isArray(entrada.itens) ? entrada.itens : [entrada]));
  const item = entradas.find((entrada) => typeof entrada === 'object' && entrada.id === 'exemplo-atividades');
  assert.ok(item, 'falta o item de exemplo de atividades no menu Documento');
  assert.equal(item.rotulo, 'Exemplo de atividades');
  assert.ok(ALVOS_MAPEADOS.includes('#exemplo-atividades'));
  // O exemplo TG ITA continua no menu.
  assert.ok(entradas.some((entrada) => typeof entrada === 'object' && entrada.id === 'exemplo'));
});
