import test from 'node:test';
import assert from 'node:assert/strict';
import { decidirRecarga } from '../ia/recarregar.mts';
import { comparar } from '../ia/comparar.mts';
import { aplicar } from '../ia/aplicar.mts';
import { defaultsDoTipo } from '../blocks/catalogo.mts';
import { serializar, abrir, paraNDJSON } from '../projeto.mts';
import { ARQUIVO_COPIA, ARQUIVO_PROJETO, criarArmazemPasta } from './armazem.mts';

class Arquivo {
  kind = 'file';
  constructor(name, texto = '') { this.name = name; this.bytes = new TextEncoder().encode(texto); }
  async getFile() { return new Blob([this.bytes]); }
  async createWritable() {
    const partes = [];
    return {
      write: async (dados) => partes.push(dados),
      close: async () => { this.bytes = new Uint8Array(await new Blob(partes).arrayBuffer()); },
    };
  }
}
class Pasta {
  kind = 'directory';
  constructor(name) { this.name = name; this.itens = new Map(); }
  async *values() { yield* this.itens.values(); }
  async getDirectoryHandle(name, { create = false } = {}) {
    let item = this.itens.get(name);
    if (!item && create) { item = new Pasta(name); this.itens.set(name, item); }
    if (item?.kind !== 'directory') throw Object.assign(new Error('NotFoundError'), { name: 'NotFoundError' });
    return item;
  }
  async getFileHandle(name, { create = false } = {}) {
    let item = this.itens.get(name);
    if (!item && create) { item = new Arquivo(name); this.itens.set(name, item); }
    if (item?.kind !== 'file') throw Object.assign(new Error('NotFoundError'), { name: 'NotFoundError' });
    return item;
  }
  async removeEntry(name) { this.itens.delete(name); }
  async lerTexto(...caminho) {
    let item = this;
    for (const nome of caminho) item = item.itens.get(nome);
    return item ? new TextDecoder().decode(item.bytes) : null;
  }
  async escreverTexto(caminho, texto) {
    const partes = caminho.split('/');
    const pasta = await this.getDirectoryHandle(partes[0], { create: true });
    const arquivo = await pasta.getFileHandle(partes[1], { create: true });
    arquivo.bytes = new TextEncoder().encode(texto);
  }
}

const CABECALHO = JSON.stringify({ f: 'artbook/ndjson/1', v: 4, l: false, n: false, p: { id: 'artbook', versao: 1 }, m: {} });
const originalDisco = `${CABECALHO}\n${JSON.stringify({ id: 'recuperado', tipo: 'paragraph', dados: { texto: 'Texto recuperável' } })}\n`;

test('revisão da recuperação preserva a tela até aplicar e grava deixando o original em backup', async () => {
  const raiz = new Pasta('raiz');
  const armazem = criarArmazemPasta(raiz);
  await armazem.criar('tcc', `${CABECALHO}\n`);
  await raiz.escreverTexto('tcc/projeto.ndjson', originalDisco);
  const lido = await armazem.ler('tcc');
  const recuperacao = decidirRecarga(lido.texto, {
    perfil: 'artbook', novoId: () => 'novo-id-001',
  });
  assert.equal(recuperacao.tipo, 'reparo');
  if (recuperacao.tipo !== 'reparo') return;

  const tela = [{ id: 'rascunho', tipo: 'paragrafo', dados: { texto: 'Documento atual' } }];
  const telaAntesDaConfirmacao = structuredClone(tela);
  const diferencas = comparar(tela, recuperacao.blocos);
  assert.deepEqual(diferencas.removidos, ['rascunho']);
  assert.deepEqual(tela, telaAntesDaConfirmacao, 'abrir a revisão ou cancelá-la não altera a tela');
  assert.equal(await raiz.lerTexto('tcc', ARQUIVO_PROJETO), originalDisco, 'o disco não muda antes de Aplicar');

  const aplicados = aplicar(tela, ['rascunho'], recuperacao.blocos);
  const canonico = paraNDJSON({ blocks: aplicados });
  await armazem.gravar('tcc', canonico, lido.revisao);

  assert.equal((await armazem.ler('tcc')).texto, canonico);
  assert.equal(await raiz.lerTexto('tcc', ARQUIVO_COPIA), originalDisco, 'a gravação conserva a versão externa original');
});


test('armazém salva edição de parágrafo com UNIP no Artbook e preserva dados e backup', async () => {
  const raiz = new Pasta('raiz');
  const armazem = criarArmazemPasta(raiz);
  const blocks = [
    { id: 'u1', tipo: 'pretextuais-unip', dados: { ...defaultsDoTipo('pretextuais-unip'), titulo: 'Título intacto' } },
    { id: 'p1', tipo: 'paragrafo', dados: { texto: 'Antes.' } },
    { id: 'p2', tipo: 'paragrafo', dados: { texto: 'Preservado.' }, coluna: 'nota' },
  ];
  const original = paraNDJSON({ versao: 4, estilo: { id: 'artbook', versao: 1 }, metadadosAcademicos: {}, blocks });
  await armazem.criar('misto', original);
  const lido = await armazem.ler('misto');
  const recarga = decidirRecarga(lido.texto, { perfil: 'artbook', novoId: () => { throw new Error('Não deve criar IDs'); } });
  assert.equal(recarga.tipo, 'direto');
  assert.equal(recarga.avisos[0].codigo, 'tipo_fora_do_perfil');
  recarga.doc.blocks[1].dados.texto = 'Depois.';
  await armazem.gravar('misto', paraNDJSON(serializar(recarga.doc)), lido.revisao);
  const salvo = await armazem.ler('misto');
  const registry = Object.fromEntries(['pretextuais-unip', 'paragrafo'].map((tipo) => [tipo, { defaults: defaultsDoTipo(tipo) }]));
  const reaberto = abrir(salvo.texto, registry);
  assert.equal(reaberto.ok, true);
  const esperado = structuredClone(blocks);
  esperado[1].dados.texto = 'Depois.';
  assert.deepEqual(reaberto.doc.blocks, esperado);
  const cabecalho = JSON.parse(salvo.texto.split('\n')[0]);
  assert.equal(cabecalho.f, 'meutemplate/ndjson/1');
  assert.deepEqual(cabecalho.p, { id: 'artbook', versao: 1 });
  assert.equal(await raiz.lerTexto('misto', ARQUIVO_COPIA), original);
});
