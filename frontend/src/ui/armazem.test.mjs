// filepath: web/src/ui/armazem.test.mjs
//
// O armazém em pasta local é lógica sobre handles do File System Access: dá
// para provar no Node com uma pasta em memória que tem a mesma forma (e lança
// os mesmos DOMException). O que só o navegador diz — o seletor, a permissão,
// o IndexedDB — fica em pasta-local.mts e precisa de teste de navegador.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

import {
  ARQUIVO_COPIA, ARQUIVO_PROJETO, ErroArmazem, criarArmazemPasta, idDeNome, imagensCitadas, revisaoDe,
} from './armazem.mts';

// ---------------------------------------------------------------------------
// Pasta em memória
// ---------------------------------------------------------------------------

const erro = (name) => Object.assign(new Error(name), { name });

class ArquivoFalso {
  kind = 'file';
  constructor(name, bytes = new Uint8Array()) { this.name = name; this.bytes = bytes; this.modificado = Date.now(); }
  async getFile() {
    const blob = new Blob([this.bytes]);
    return Object.assign(blob, { lastModified: this.modificado });
  }
  async createWritable() {
    const partes = [];
    return {
      write: async (dados) => { partes.push(dados); },
      // Como o navegador: só troca o conteúdo no close().
      close: async () => {
        this.bytes = new Uint8Array(await new Blob(partes).arrayBuffer());
        this.modificado = Date.now();
      },
    };
  }
}

class PastaFalsa {
  kind = 'directory';
  constructor(name) { this.name = name; this.itens = new Map(); }
  async *values() { yield* [...this.itens.values()]; }
  async getDirectoryHandle(nome, { create = false } = {}) {
    const item = this.itens.get(nome);
    if (item?.kind === 'directory') return item;
    if (item) throw erro('TypeMismatchError');
    if (!create) throw erro('NotFoundError');
    const nova = new PastaFalsa(nome);
    this.itens.set(nome, nova);
    return nova;
  }
  async getFileHandle(nome, { create = false } = {}) {
    const item = this.itens.get(nome);
    if (item?.kind === 'file') return item;
    if (item) throw erro('TypeMismatchError');
    if (!create) throw erro('NotFoundError');
    const novo = new ArquivoFalso(nome);
    this.itens.set(nome, novo);
    return novo;
  }
  async removeEntry(nome) {
    if (!this.itens.delete(nome)) throw erro('NotFoundError');
  }
  // Atalhos dos testes.
  texto(...caminho) {
    let item = this;
    for (const parte of caminho) item = item?.itens.get(parte);
    return item ? new TextDecoder().decode(item.bytes) : null;
  }
  async escreverTexto(caminho, texto) {
    const partes = caminho.split('/');
    let pasta = this;
    for (const parte of partes.slice(0, -1)) pasta = await pasta.getDirectoryHandle(parte, { create: true });
    const arquivo = await pasta.getFileHandle(partes.at(-1), { create: true });
    arquivo.bytes = new TextEncoder().encode(texto);
  }
}

const CABECALHO = '{"f":"artbook/ndjson/1","v":4,"l":false,"n":false,"p":{"id":"artbook","versao":1},"m":{}}';
const ndjson = (...blocos) => [CABECALHO, ...blocos].join('\n') + '\n';
const PARAGRAFO = '{"i":"p1","T":"p","d":{"texto":"Olá"}}';

async function rejeita(promessa, status) {
  await assert.rejects(promessa, (e) => e instanceof ErroArmazem && e.status === status);
}

// ---------------------------------------------------------------------------

test('a revisão é a mesma do serve.py: sha256 dos bytes, 16 hex', async () => {
  const texto = ndjson(PARAGRAFO);
  const esperado = createHash('sha256').update(texto, 'utf8').digest('hex').slice(0, 16);
  assert.equal(await revisaoDe(texto), esperado);
  assert.equal(await revisaoDe(new TextEncoder().encode(texto)), esperado);
});

test('idDeNome espelha o _id_de_nome do serve.py', () => {
  assert.equal(idDeNome('Física Moderna — Cap. 1'), 'Fisica-Moderna-Cap-1');
  assert.equal(idDeNome('  __TCC__  '), 'TCC');
  assert.equal(idDeNome('!!!'), '');
});

test('criar grava <pasta>/<id>/projeto.ndjson e devolve a revisão do conteúdo', async () => {
  const raiz = new PastaFalsa('Meus TCCs');
  const armazem = criarArmazemPasta(raiz);
  const texto = ndjson(PARAGRAFO);
  const { id, revisao } = await armazem.criar('Meu TCC', texto);
  assert.equal(id, 'Meu-TCC');
  assert.equal(raiz.texto('Meu-TCC', ARQUIVO_PROJETO), texto);
  assert.equal(revisao, await revisaoDe(texto));
  assert.equal(armazem.tipo, 'pasta');
  assert.equal(armazem.nome, 'Meus TCCs');
});

test('criar recusa nome vazio (400) e projeto que já existe (409), inclusive arquivo com o nome', async () => {
  const raiz = new PastaFalsa('raiz');
  const armazem = criarArmazemPasta(raiz);
  await rejeita(armazem.criar('***', ndjson()), 400);
  await armazem.criar('tcc', ndjson());
  await rejeita(armazem.criar('tcc', ndjson()), 409);
  await raiz.escreverTexto('notas', 'um arquivo solto');
  await rejeita(armazem.criar('notas', ndjson()), 409);
});

test('ler devolve o texto e a revisão; projeto inexistente é 404', async () => {
  const raiz = new PastaFalsa('raiz');
  const armazem = criarArmazemPasta(raiz);
  const texto = ndjson(PARAGRAFO);
  await armazem.criar('tcc', texto);
  assert.deepEqual(await armazem.ler('tcc'), { texto, revisao: await revisaoDe(texto) });
  await rejeita(armazem.ler('nao-existe'), 404);
  await rejeita(armazem.ler('../fora'), 404);
  await rejeita(armazem.ler('.oculta'), 404);
});

test('gravar guarda a versão anterior em projeto.ndjson.backup', async () => {
  const raiz = new PastaFalsa('raiz');
  const armazem = criarArmazemPasta(raiz);
  const v1 = ndjson();
  const v2 = ndjson(PARAGRAFO);
  const { revisao } = await armazem.criar('tcc', v1);
  const nova = await armazem.gravar('tcc', v2, revisao);
  assert.equal(nova, await revisaoDe(v2));
  assert.equal(raiz.texto('tcc', ARQUIVO_PROJETO), v2);
  assert.equal(raiz.texto('tcc', ARQUIVO_COPIA), v1);
});

test('reparar arquivo alterado por fora preserva os bytes inválidos no backup', async () => {
  const raiz = new PastaFalsa('raiz');
  const armazem = criarArmazemPasta(raiz);
  await armazem.criar('tcc', ndjson());
  const arquivoQuebrado = `${ndjson()}{"i":"p1","T":"p","d":{"texto":"quebrado"`;
  await raiz.escreverTexto('tcc/projeto.ndjson', arquivoQuebrado);
  const lido = await armazem.ler('tcc');
  const reparado = ndjson(PARAGRAFO);

  await armazem.gravar('tcc', reparado, lido.revisao);

  assert.equal(raiz.texto('tcc', ARQUIVO_COPIA), arquivoQuebrado);
  assert.equal(raiz.texto('tcc', ARQUIVO_PROJETO), reparado);
});

test('gravar com revisão antiga é conflito (409) e não toca no arquivo — é a edição por fora (IA, editor de texto)', async () => {
  const raiz = new PastaFalsa('raiz');
  const armazem = criarArmazemPasta(raiz);
  const { revisao } = await armazem.criar('tcc', ndjson());
  const daIa = ndjson(PARAGRAFO, '{"i":"p2","T":"p","d":{"texto":"escrito pela IA"}}');
  await raiz.escreverTexto('tcc/projeto.ndjson', daIa);

  await rejeita(armazem.gravar('tcc', ndjson(), revisao), 409);
  assert.equal(raiz.texto('tcc', ARQUIVO_PROJETO), daIa);

  // A revisão lida agora é a que o editor passa a esperar: grava sem conflito.
  const lido = await armazem.ler('tcc');
  assert.equal(lido.texto, daIa);
  await armazem.gravar('tcc', ndjson(), lido.revisao);
});

test('gravar com esperada null sobrescreve (o "manter a minha" do conflito)', async () => {
  const raiz = new PastaFalsa('raiz');
  const armazem = criarArmazemPasta(raiz);
  await armazem.criar('tcc', ndjson());
  await raiz.escreverTexto('tcc/projeto.ndjson', ndjson(PARAGRAFO));
  await armazem.gravar('tcc', ndjson(), null);
  assert.equal(raiz.texto('tcc', ARQUIVO_PROJETO), ndjson());
  assert.equal(raiz.texto('tcc', ARQUIVO_COPIA), ndjson(PARAGRAFO));
});

test('carimbo muda quando o arquivo muda por fora, sem ler o conteúdo; projeto inexistente é null', async () => {
  const raiz = new PastaFalsa('raiz');
  const armazem = criarArmazemPasta(raiz);
  const { id } = await armazem.criar('tcc', ndjson());
  const antes = await armazem.carimbo(id);
  assert.equal(typeof antes, 'string');
  assert.equal(await armazem.carimbo(id), antes, 'sem mudança, o carimbo é o mesmo');
  // A IA reescreve o arquivo (outro tamanho e outra data).
  const arquivo = raiz.itens.get(id).itens.get(ARQUIVO_PROJETO);
  arquivo.bytes = new TextEncoder().encode(ndjson(PARAGRAFO));
  arquivo.modificado += 1000;
  assert.notEqual(await armazem.carimbo(id), antes);
  assert.equal(await armazem.carimbo('nao-existe'), null);
});

test('gravar em projeto que sumiu é 404', async () => {
  const armazem = criarArmazemPasta(new PastaFalsa('raiz'));
  await rejeita(armazem.gravar('sumiu', ndjson(), null), 404);
});

test('listar mostra as subpastas com projeto.ndjson (as que não abrem, marcadas), com blocos e data em segundos', async () => {
  const raiz = new PastaFalsa('raiz');
  const armazem = criarArmazemPasta(raiz);
  await armazem.criar('a', ndjson(PARAGRAFO));
  await armazem.criar('b', ndjson());
  await raiz.escreverTexto('quebrado/projeto.ndjson', '{isto não é json');
  await raiz.escreverTexto('sem-projeto/leia-me.txt', 'oi');
  await raiz.escreverTexto('.oculta/projeto.ndjson', ndjson());
  await raiz.escreverTexto('solto.txt', 'oi');

  const itens = (await armazem.listar()).sort((x, y) => x.id.localeCompare(y.id));
  assert.deepEqual(itens.map((i) => [i.id, i.blocos]), [['a', 1], ['b', 0], ['quebrado', 0]]);
  // O que não abre fica na lista, com o motivo, em vez de sumir sem aviso.
  assert.equal(itens.find((i) => i.id === 'quebrado').erro?.includes('JSON'), true);
  assert.equal(itens.find((i) => i.id === 'a').erro, undefined);
  assert.ok(itens.every((i) => i.modificado > 1e9 && i.modificado < 1e11), 'modificado em segundos');
});

test('renomear leva a pasta inteira (imagens e cópia) e recusa nome ocupado', async () => {
  const raiz = new PastaFalsa('raiz');
  const armazem = criarArmazemPasta(raiz);
  const { revisao } = await armazem.criar('velho', ndjson());
  await armazem.gravar('velho', ndjson(PARAGRAFO), revisao);
  await raiz.escreverTexto('velho/imagens/abc.png', 'PNG');
  await armazem.criar('ocupado', ndjson());

  await rejeita(armazem.renomear('velho', 'ocupado'), 409);
  assert.equal(await armazem.renomear('velho', 'Novo Nome'), 'Novo-Nome');
  assert.equal(raiz.itens.has('velho'), false);
  assert.equal(raiz.texto('Novo-Nome', ARQUIVO_PROJETO), ndjson(PARAGRAFO));
  assert.equal(raiz.texto('Novo-Nome', ARQUIVO_COPIA), ndjson());
  assert.equal(raiz.texto('Novo-Nome', 'imagens', 'abc.png'), 'PNG');
  assert.equal(await armazem.renomear('Novo-Nome', 'Novo-Nome'), 'Novo-Nome');
  await rejeita(armazem.renomear('nao-existe', 'x'), 404);
});

test('renomear só a capitalização preserva o documento e os arquivos', async () => {
  const raiz = new PastaFalsa('raiz');
  const armazem = criarArmazemPasta(raiz);
  const texto = ndjson(PARAGRAFO);
  await armazem.criar('fapesp-2026', texto);
  await raiz.escreverTexto('fapesp-2026/imagens/abc.png', 'PNG');
  assert.equal(await armazem.renomear('fapesp-2026', 'FAPESP-2026'), 'FAPESP-2026');
  assert.equal(raiz.itens.has('fapesp-2026'), false);
  assert.equal(raiz.texto('FAPESP-2026', ARQUIVO_PROJETO), texto);
  assert.equal(raiz.texto('FAPESP-2026', 'imagens', 'abc.png'), 'PNG');
  assert.deepEqual((await armazem.listar()).map(p => p.id), ['FAPESP-2026']);
});

test('excluir apaga a pasta do projeto; inexistente é 404', async () => {
  const raiz = new PastaFalsa('raiz');
  const armazem = criarArmazemPasta(raiz);
  await armazem.criar('tcc', ndjson());
  await armazem.excluir('tcc');
  assert.equal(raiz.itens.has('tcc'), false);
  await rejeita(armazem.excluir('tcc'), 404);
});

test('sem permissão do navegador vira 403, para a persistência explicar', async () => {
  const raiz = new PastaFalsa('raiz');
  raiz.getDirectoryHandle = async () => { throw erro('NotAllowedError'); };
  await rejeita(criarArmazemPasta(raiz).ler('tcc'), 403);
});

test('imagensCitadas acha os nomes de imagens/<nome> no NDJSON, sem repetir', () => {
  const texto = ndjson(
    '{"i":"f1","T":"f","d":{"imagem":"imagens/aaa111.png","legenda":""}}',
    '{"i":"f2","T":"f","d":{"imagem":"imagens/bbb222.jpg","legenda":"de novo imagens/aaa111.png"}}',
  );
  assert.deepEqual(imagensCitadas(texto), ['aaa111.png', 'bbb222.jpg']);
});

test('sincronizarImagens traz para <id>/imagens/ só as que faltam, e conta as que não achou', async () => {
  const raiz = new PastaFalsa('raiz');
  const pedidas = [];
  const armazem = criarArmazemPasta(raiz, {
    buscarImagem: async (nome) => {
      pedidas.push(nome);
      return nome === 'sumida.png' ? null : new Blob([`bytes de ${nome}`]);
    },
  });
  const texto = ndjson(
    '{"i":"f1","T":"f","d":{"imagem":"imagens/nova.png","legenda":""}}',
    '{"i":"f2","T":"f","d":{"imagem":"imagens/ja-tem.png","legenda":""}}',
    '{"i":"f3","T":"f","d":{"imagem":"imagens/sumida.png","legenda":""}}',
  );
  await armazem.criar('tcc', texto);
  await raiz.escreverTexto('tcc/imagens/ja-tem.png', 'antiga');

  const r = await armazem.sincronizarImagens('tcc', texto);
  assert.deepEqual(r, { trazidas: ['nova.png'], faltando: ['sumida.png'] });
  assert.deepEqual(pedidas, ['nova.png', 'sumida.png']);
  assert.equal(raiz.texto('tcc', 'imagens', 'nova.png'), 'bytes de nova.png');
  assert.equal(raiz.texto('tcc', 'imagens', 'ja-tem.png'), 'antiga');
});

// Pasta falsa que conta as escritas nas imagens e pode truncar a gravação.
async function armazemComImagens(opcoes = {}, truncar = false) {
  const raiz = new PastaFalsa('raiz');
  const armazem = criarArmazemPasta(raiz, opcoes);
  await armazem.criar('tcc', ndjson());
  const imagens = await (await raiz.getDirectoryHandle('tcc')).getDirectoryHandle('imagens', { create: true });
  const contagem = { escritas: 0 };
  const original = imagens.getFileHandle.bind(imagens);
  imagens.getFileHandle = async (nome, o) => {
    const arq = await original(nome, o);
    if (!arq.__envolvido) {
      arq.__envolvido = true;
      const cw = arq.createWritable.bind(arq);
      arq.createWritable = async () => {
        contagem.escritas++;
        const w = await cw();
        if (!truncar) return w;
        return { write: (d) => w.write(d.slice(0, Math.max(0, d.size - 1))), close: () => w.close() };
      };
    }
    return arq;
  };
  return { raiz, armazem, imagens, contagem };
}

test('gravarImagem: vazio e tamanho diferente são reescritos; igual é mantido; forcar reescreve', async () => {
  const { raiz, armazem, contagem } = await armazemComImagens();
  await raiz.escreverTexto('tcc/imagens/a.png', '');
  await armazem.gravarImagem('tcc', 'a.png', new Blob(['abc']));
  assert.equal(raiz.texto('tcc', 'imagens', 'a.png'), 'abc');
  assert.equal(contagem.escritas, 1);

  await armazem.gravarImagem('tcc', 'a.png', new Blob(['abc']));
  assert.equal(contagem.escritas, 1);

  await armazem.gravarImagem('tcc', 'a.png', new Blob(['abcdef']));
  assert.equal(raiz.texto('tcc', 'imagens', 'a.png'), 'abcdef');
  assert.equal(contagem.escritas, 2);

  await armazem.gravarImagem('tcc', 'a.png', new Blob(['abcdef']), { forcar: true });
  assert.equal(contagem.escritas, 3);
});

test('gravarImagem: falha se a releitura mostra gravação truncada', async () => {
  const { armazem } = await armazemComImagens({}, true);
  await rejeita(armazem.gravarImagem('tcc', 'b.png', new Blob(['abcd'])), 500);
});

test('auditarImagens classifica ok/ausentes/vazias, sem duplicatas, e tolera a falta da pasta imagens', async () => {
  const raiz = new PastaFalsa('raiz');
  const armazem = criarArmazemPasta(raiz);
  const texto = ndjson(
    '{"i":"f1","T":"f","d":{"imagem":"imagens/ok.png","legenda":"imagens/ok.png"}}',
    '{"i":"f2","T":"f","d":{"imagem":"imagens/vazia.png","legenda":""}}',
    '{"i":"f3","T":"f","d":{"imagem":"imagens/falta.png","legenda":""}}',
  );
  await armazem.criar('tcc', texto);
  assert.deepEqual(await armazem.auditarImagens('tcc', texto), {
    ok: [], ausentes: ['ok.png', 'vazia.png', 'falta.png'], vazias: [],
  });
  await raiz.escreverTexto('tcc/imagens/ok.png', 'x');
  await raiz.escreverTexto('tcc/imagens/vazia.png', '');
  assert.deepEqual(await armazem.auditarImagens('tcc', texto), {
    ok: ['ok.png'], ausentes: ['falta.png'], vazias: ['vazia.png'],
  });
  assert.equal(raiz.texto('tcc', 'imagens', 'vazia.png'), '');
});

test('sincronizarImagens repara arquivo vazio via buscarImagem', async () => {
  const { raiz, armazem } = await armazemComImagens({ buscarImagem: async (n) => new Blob([`v ${n}`]) });
  await raiz.escreverTexto('tcc/imagens/z.png', '');
  const r = await armazem.sincronizarImagens('tcc', ndjson('{"i":"f","T":"f","d":{"imagem":"imagens/z.png"}}'));
  assert.deepEqual(r, { trazidas: ['z.png'], faltando: [] });
  assert.equal(raiz.texto('tcc', 'imagens', 'z.png'), 'v z.png');
});

test('lerImagem: null se ausente ou vazia, Blob se tem conteúdo', async () => {
  const { raiz, armazem } = await armazemComImagens();
  assert.equal(await armazem.lerImagem('tcc', 'nada.png'), null);
  await raiz.escreverTexto('tcc/imagens/v.png', '');
  assert.equal(await armazem.lerImagem('tcc', 'v.png'), null);
  await raiz.escreverTexto('tcc/imagens/c.png', 'oi');
  const b = await armazem.lerImagem('tcc', 'c.png');
  assert.equal(await b.text(), 'oi');
});

test('a pasta de UM projeto vira a única entrada: abre e salva nela, sem criar nada ao redor', async () => {
  const pasta = new PastaFalsa('meu-trabalho');
  await pasta.escreverTexto(ARQUIVO_PROJETO, ndjson(PARAGRAFO));
  await (await pasta.getDirectoryHandle('vazio', { create: true })).escreverTexto(ARQUIVO_PROJETO, ndjson());
  const armazem = criarArmazemPasta(pasta);

  await armazem.prepararInstrucoes();
  assert.deepEqual([...pasta.itens.keys()], [ARQUIVO_PROJETO, 'vazio']);
  assert.deepEqual((await armazem.listar()).map((p) => p.id), ['meu-trabalho']);

  const { revisao } = await armazem.ler('meu-trabalho');
  await armazem.gravar('meu-trabalho', ndjson(), revisao);
  assert.equal(pasta.texto(ARQUIVO_PROJETO), ndjson());
  assert.equal(pasta.texto(ARQUIVO_COPIA), ndjson(PARAGRAFO));
  assert.equal(pasta.itens.has('meu-trabalho'), false);
  assert.equal(pasta.itens.has('.claude') && pasta.itens.get('.claude').itens.get('skills').itens.has('template-artbook'), false);

  await rejeita(armazem.criar('outro', ndjson()), 400);
  await rejeita(armazem.renomear('meu-trabalho', 'outro'), 400);
  await rejeita(armazem.excluir('meu-trabalho'), 400);
  assert.equal(pasta.texto(ARQUIVO_PROJETO), ndjson());
  assert.equal(pasta.itens.has('outro'), false);
});
