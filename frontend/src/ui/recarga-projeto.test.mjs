import test from 'node:test';
import assert from 'node:assert/strict';
import { decidirRecarga } from '../ia/recarregar.mts';
import { comparar } from '../ia/comparar.mts';
import { aplicar } from '../ia/aplicar.mts';
import { paraNDJSON } from '../projeto.mts';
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
