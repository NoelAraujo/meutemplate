import test from 'node:test';
import assert from 'node:assert/strict';
import { sincronizarInstrucoesPasta, prepararInstrucoesProjetos, VERSAO_ARQUIVOS_INSTRUCOES } from './pasta-instrucoes.mts';

class ArquivoFalso {
  kind = 'file';
  constructor(name, pasta) { this.name = name; this.pasta = pasta; }
  async getFile() { return new Blob([this.pasta.arquivos.get(this.name) ?? '']); }
  async createWritable() {
    this.pasta.createWritableChamadas += 1;
    if (this.pasta.bloqueados.has(this.name)) throw Object.assign(new Error('sem permissão'), { name: 'NotAllowedError' });
    let conteudo = '';
    return {
      write: async (dados) => { conteudo = typeof dados === 'string' ? dados : await dados.text(); },
      close: async () => { this.pasta.arquivos.set(this.name, conteudo); },
    };
  }
}

class PastaFalsa {
  kind = 'directory';
  arquivos = new Map();
  pastas = new Map();
  bloqueados = new Set();
  createWritableChamadas = 0;
  constructor(name = 'projeto') { this.name = name; }
  async *values() {
    for (const pasta of this.pastas.values()) yield pasta;
    for (const arquivo of this.arquivos.keys()) yield new ArquivoFalso(arquivo, this);
  }
  async getDirectoryHandle(name, { create = false } = {}) {
    if (this.arquivos.has(name)) throw Object.assign(new Error('arquivo'), { name: 'TypeMismatchError' });
    if (!this.pastas.has(name)) {
      if (!create) throw Object.assign(new Error('não encontrado'), { name: 'NotFoundError' });
      this.pastas.set(name, new PastaFalsa(name));
    }
    return this.pastas.get(name);
  }
  async getFileHandle(name, { create = false } = {}) {
    if (this.pastas.has(name)) throw Object.assign(new Error('pasta'), { name: 'TypeMismatchError' });
    if (!this.arquivos.has(name) && !create) throw Object.assign(new Error('não encontrado'), { name: 'NotFoundError' });
    if (create && !this.arquivos.has(name)) this.arquivos.set(name, '');
    return new ArquivoFalso(name, this);
  }
  async removeEntry(name) { this.arquivos.delete(name); this.pastas.delete(name); }
}

const textoIta = JSON.stringify({
  f: 'artbook/ndjson/1', v: 4, l: false, n: false,
  p: { id: 'tg-ita', versao: 1 }, m: {},
}) + '\n';
const textoComReferencia = `${textoIta}${JSON.stringify({ i: 'b00000001', T: 'r', d: { chave: 'referencia-sintetica-2025' } })}\n`;
const marker = (versao = VERSAO_ARQUIVOS_INSTRUCOES) => `gerado pelo editor Artbook: instrucoes v${versao}`;
const arquivosSkill = [
  '.agents/skills/editar-projeto-artbook/SKILL.md',
  '.claude/skills/editar-projeto-artbook/SKILL.md',
];
async function guardarArquivo(pasta, caminho, conteudo) {
  const partes = caminho.split('/');
  let atual = pasta;
  for (const parte of partes.slice(0, -1)) atual = await atual.getDirectoryHandle(parte, { create: true });
  atual.arquivos.set(partes.at(-1), conteudo);
}

test('pasta vazia recebe instruções, importação Claude e schema com perfil', async () => {
  const pasta = new PastaFalsa();
  const resultado = await sincronizarInstrucoesPasta(pasta, textoIta);
  assert.deepEqual(resultado.criados.sort(), ['AGENTS.md', 'CLAUDE.md', 'artbook.schema.json', ...arquivosSkill].sort());
  assert.deepEqual(resultado.erros, []);
  assert.match(pasta.arquivos.get('AGENTS.md'), new RegExp(marker()));
  assert.match(pasta.arquivos.get('AGENTS.md'), /perfil ativo é `tg-ita`/u);
  assert.match(pasta.arquivos.get('AGENTS.md'), /pretextuais-ita/u);
  assert.doesNotMatch(pasta.arquivos.get('AGENTS.md'), /pretextuais-unip/u);
  assert.match(pasta.arquivos.get('CLAUDE.md'), /@AGENTS\.md/u);
  assert.equal(JSON.parse(pasta.arquivos.get('artbook.schema.json')).$comment, marker());
});

test('AGENTS.md inclui somente as chaves bibliográficas do projeto', async () => {
  const pasta = new PastaFalsa();
  await sincronizarInstrucoesPasta(pasta, textoComReferencia);
  assert.match(pasta.arquivos.get('AGENTS.md'), /referencia-sintetica-2025/u);
});

test('marcador de versão anterior é atualizado', async () => {
  const pasta = new PastaFalsa();
  pasta.arquivos.set('AGENTS.md', `<!-- ${marker(0)} -->\nversão antiga`);
  pasta.arquivos.set('CLAUDE.md', `<!-- ${marker(0)} -->\n@AGENTS.md`);
  pasta.arquivos.set('artbook.schema.json', JSON.stringify({ $comment: marker(0) }));
  for (const arquivo of arquivosSkill) await guardarArquivo(pasta, arquivo, `<!-- ${marker(0)} -->\nskill antiga`);
  const resultado = await sincronizarInstrucoesPasta(pasta, textoIta);
  assert.deepEqual(resultado.atualizados.sort(), ['AGENTS.md', 'CLAUDE.md', 'artbook.schema.json', ...arquivosSkill].sort());
  assert.ok(pasta.arquivos.get('AGENTS.md').includes(marker()));
});

test('marcador da versão atual não regrava arquivos', async () => {
  const pasta = new PastaFalsa();
  pasta.arquivos.set('AGENTS.md', `<!-- ${marker()} -->\npersonalização dentro do arquivo gerado`);
  pasta.arquivos.set('CLAUDE.md', `<!-- ${marker()} -->\n@AGENTS.md`);
  pasta.arquivos.set('artbook.schema.json', JSON.stringify({ $comment: marker() }));
  for (const arquivo of arquivosSkill) await guardarArquivo(pasta, arquivo, `<!-- ${marker()} -->\nskill atual`);
  const resultado = await sincronizarInstrucoesPasta(pasta, textoIta);
  assert.deepEqual(resultado.preservados.sort(), ['AGENTS.md', 'CLAUDE.md', 'artbook.schema.json', ...arquivosSkill].sort());
  assert.equal(pasta.createWritableChamadas, 0);
});

test('arquivo sem marcador é preservado e os outros arquivos são gerados', async () => {
  const pasta = new PastaFalsa();
  pasta.arquivos.set('AGENTS.md', '# Instruções personalizadas pelo aluno');
  const resultado = await sincronizarInstrucoesPasta(pasta, textoIta);
  assert.deepEqual(resultado.preservados, ['AGENTS.md']);
  assert.deepEqual(resultado.criados.sort(), ['CLAUDE.md', 'artbook.schema.json', ...arquivosSkill].sort());
  assert.equal(pasta.arquivos.get('AGENTS.md'), '# Instruções personalizadas pelo aluno');
});

test('falha de permissão ao gravar instruções não é lançada ao chamador', async () => {
  const pasta = new PastaFalsa();
  pasta.bloqueados.add('AGENTS.md');
  const resultado = await sincronizarInstrucoesPasta(pasta, textoIta);
  assert.equal(resultado.erros.length, 1);
  assert.equal(resultado.erros[0].arquivo, 'AGENTS.md');
  assert.ok(pasta.arquivos.has('CLAUDE.md'));
  assert.ok(pasta.arquivos.has('artbook.schema.json'));
});

test('prepara instruções para os projetos existentes na pasta escolhida', async () => {
  const raiz = new PastaFalsa('minhas-pastas');
  const projeto = await raiz.getDirectoryHandle('trabalho', { create: true });
  projeto.arquivos.set('projeto.ndjson', textoIta);
  await prepararInstrucoesProjetos(raiz);
  assert.ok(projeto.arquivos.has('AGENTS.md'));
  assert.ok(projeto.arquivos.has('CLAUDE.md'));
  assert.ok(projeto.arquivos.has('artbook.schema.json'));
});
