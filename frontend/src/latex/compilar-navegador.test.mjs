import test from 'node:test';
import assert from 'node:assert/strict';
import { zipSync } from 'fflate';
import { compilarNavegador, encerrarCompilacaoLatex } from './compilar-navegador.mts';
import { classificarFalhaCompilacao, ehCancelamento, ErroCompilacao } from './falhas-compilacao.mts';

class WorkerFalso {
  static instancias = [];

  constructor(url) {
    this.url = url;
    this.terminado = false;
    this.mensagens = [];
    this.onmessage = null;
    this.onerror = null;
    this.onmessageerror = null;
    WorkerFalso.instancias.push(this);
  }

  postMessage(mensagem) { this.mensagens.push(mensagem); }
  terminate() { this.terminado = true; }
  responder(data) { this.onmessage?.({ data }); }
  erro(mensagem) { this.onerror?.({ message: mensagem }); }
  messageerror() { this.onmessageerror?.({}); }
}

const WorkerOriginal = globalThis.Worker;
test.beforeEach(() => {
  WorkerFalso.instancias.length = 0;
  globalThis.Worker = WorkerFalso;
  encerrarCompilacaoLatex();
});
test.afterEach(() => {
  encerrarCompilacaoLatex();
  if (WorkerOriginal === undefined) delete globalThis.Worker;
  else globalThis.Worker = WorkerOriginal;
});

function zipDe(arquivos = { 'main.tex': '\\documentclass{article}\\begin{document}Oi\\end{document}' }) {
  const bytes = zipSync(Object.fromEntries(Object.entries(arquivos).map(([nome, texto]) => [
    nome, new TextEncoder().encode(texto),
  ])));
  return new File([bytes], 'projeto.zip', { type: 'application/zip' });
}

function dadosDeSucesso(quantidade = 1) {
  return {
    pages: Array.from({ length: quantidade }, (_, indice) => ({
      lines: [{ x: 72, y: 72, size: 10, font: 'cmr10', text: 'Página ' + (indice + 1) }],
      figures: [],
      rules: [],
    })),
    medidas: { 'col-nota': 0, 'papel-w': 595, 'papel-h': 842, 'mancha-w': 455, 'mancha-h': 500,
      'col-texto': 455, corpo: 10, entrelinha: 12, 'nota-ent': 9.6 },
    fontes: {}, cores: {}, avisos: [],
  };
}

async function esperarQue(condicao, descricao = 'condição') {
  const limite = performance.now() + 2000;
  while (!condicao()) {
    if (performance.now() > limite) throw new Error('Tempo esgotado esperando: ' + descricao);
    await new Promise((resolve) => setImmediate(resolve));
  }
}

async function aguardarWorker(quantasMensagens = 1) {
  await esperarQue(() => {
    const atual = WorkerFalso.instancias.at(-1);
    return atual && !atual.terminado && atual.mensagens.length >= quantasMensagens;
  }, 'o worker receber a mensagem');
  return WorkerFalso.instancias.at(-1);
}

function falhaDe(erro) {
  return classificarFalhaCompilacao(erro);
}

test('compilação bem-sucedida devolve as páginas e reutiliza o worker na mesma sessão', async () => {
  const arquivo = zipDe();
  const controle = new AbortController();
  const primeira = compilarNavegador(arquivo, 'main.tex', controle.signal);
  const worker = await aguardarWorker();
  assert.equal(worker.url, '/busytex/compilar.js');
  assert.equal(worker.mensagens[0].main, 'main.tex');
  assert.equal(worker.mensagens[0].files[0].path, 'main.tex');
  worker.responder(dadosDeSucesso(2));
  const resultado = await primeira;
  assert.equal(resultado.pages.length, 2);
  assert.equal(resultado.entradas.has('main.tex'), true);
  assert.equal(worker.terminado, false);

  const segunda = compilarNavegador(arquivo, 'main.tex', controle.signal);
  await aguardarWorker(2);
  assert.equal(WorkerFalso.instancias.length, 1, 'reaproveita o worker da mesma sessão');
  worker.responder(dadosDeSucesso(1));
  const resultado2 = await segunda;
  assert.equal(resultado2.pages.length, 1);
});

test('worker que morre (onerror) encerra a sessão e o próximo import funciona', async () => {
  const arquivo = zipDe();
  const controle = new AbortController();
  const primeira = compilarNavegador(arquivo, 'main.tex', controle.signal);
  const worker = await aguardarWorker();
  worker.erro('Uncaught Error: falha simulada do compilador');
  await assert.rejects(primeira, (erro) => {
    const falha = falhaDe(erro);
    assert.equal(falha.tipo, 'motor');
    assert.equal(falha.detalhe.includes('at '), false);
    return true;
  });
  assert.equal(worker.terminado, true);
  assert.equal(worker.onmessage, null);
  assert.equal(worker.onerror, null);

  const segunda = compilarNavegador(arquivo, 'main.tex', controle.signal);
  const novoWorker = await aguardarWorker();
  assert.notEqual(novoWorker, worker);
  assert.equal(WorkerFalso.instancias.length, 2);
  novoWorker.responder(dadosDeSucesso());
  const resultado = await segunda;
  assert.equal(resultado.pages.length, 1);
});

test('onmessageerror e resultado malformado são falhas de saída e liberam o worker', async () => {
  const arquivo = zipDe();
  const controle = new AbortController();

  const primeira = compilarNavegador(arquivo, 'main.tex', controle.signal);
  const worker = await aguardarWorker();
  worker.messageerror();
  await assert.rejects(primeira, (erro) => falhaDe(erro).tipo === 'saida-invalida');
  assert.equal(worker.terminado, true);

  const segunda = compilarNavegador(arquivo, 'main.tex', controle.signal);
  const worker2 = await aguardarWorker();
  worker2.responder({ pages: [{ lines: [] }] });
  await assert.rejects(segunda, (erro) => {
    assert.equal(falhaDe(erro).tipo, 'saida-invalida');
    return true;
  });
  assert.equal(worker2.terminado, true);

  const terceira = compilarNavegador(arquivo, 'main.tex', controle.signal);
  const worker3 = await aguardarWorker();
  worker3.responder({ ...dadosDeSucesso(), pages: [] });
  await assert.rejects(terceira, (erro) => {
    assert.equal(falhaDe(erro).tipo, 'sem-paginas');
    return true;
  });
  assert.equal(worker3.terminado, true);
});

test('erro real de LaTeX devolvido pelo worker é classificado e a próxima compilação funciona', async () => {
  const arquivo = zipDe();
  const controle = new AbortController();
  const primeira = compilarNavegador(arquivo, 'main.tex', controle.signal);
  const worker = await aguardarWorker();
  worker.responder({
    erro: 'Error: ! Undefined control sequence.\nl.7 \\comandoindefinido\n\n    at compilar (http://127.0.0.1:5273/busytex/compilar.js:187:15)',
  });
  await assert.rejects(primeira, (erro) => {
    const falha = falhaDe(erro);
    assert.equal(falha.tipo, 'latex');
    assert.equal(falha.subtipo, 'comando');
    assert.match(falha.resumo, /comando/);
    assert.doesNotMatch(falha.detalhe, /at compilar/);
    return true;
  });
  assert.equal(worker.terminado, true);

  const segunda = compilarNavegador(arquivo, 'main.tex', controle.signal);
  const novoWorker = await aguardarWorker();
  novoWorker.responder(dadosDeSucesso());
  const resultado = await segunda;
  assert.equal(resultado.pages.length, 1);
});

test('timeout encerra o worker e libera a sessão (fake timer)', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const arquivo = zipDe();
    const controle = new AbortController();
    const compilacao = compilarNavegador(arquivo, 'main.tex', controle.signal);
    const worker = await aguardarWorker();
    t.mock.timers.tick(900_000);
    await assert.rejects(compilacao, (erro) => {
      const falha = falhaDe(erro);
      assert.equal(falha.tipo, 'tempo');
      assert.match(falha.resumo, /15 minutos/);
      return true;
    });
    assert.equal(worker.terminado, true);

    const segunda = compilarNavegador(arquivo, 'main.tex', controle.signal);
    const novoWorker = await aguardarWorker();
    assert.notEqual(novoWorker, worker);
    novoWorker.responder(dadosDeSucesso());
    const resultado = await segunda;
    assert.equal(resultado.pages.length, 1);
  } finally {
    encerrarCompilacaoLatex();
    t.mock.timers.reset();
  }
});

test('cancelamento encerra o worker, rejeita com AbortError e não quebra o próximo import', async () => {
  const arquivo = zipDe();
  const controle = new AbortController();
  const compilacao = compilarNavegador(arquivo, 'main.tex', controle.signal);
  const worker = await aguardarWorker();
  controle.abort();
  await assert.rejects(compilacao, (erro) => {
    assert.equal(ehCancelamento(erro), true);
    assert.equal(erro.name, 'AbortError');
    assert.equal(falhaDe(erro).tipo, 'cancelada');
    return true;
  });
  assert.equal(worker.terminado, true);
  assert.equal(worker.onmessage, null);

  const segunda = compilarNavegador(arquivo, 'main.tex', new AbortController().signal);
  const novoWorker = await aguardarWorker();
  novoWorker.responder(dadosDeSucesso());
  const resultado = await segunda;
  assert.equal(resultado.pages.length, 1);
});

test('segundo cancelamento com motivo customizado ainda vira AbortError', async () => {
  const arquivo = zipDe();
  const controle = new AbortController();
  const compilacao = compilarNavegador(arquivo, 'main.tex', controle.signal);
  const worker = await aguardarWorker();
  controle.abort('motivo qualquer');
  await assert.rejects(compilacao, (erro) => ehCancelamento(erro) && erro.name === 'AbortError');
  assert.equal(worker.terminado, true);
});

test('ZIP inválido e arquivo principal ausente viram falha de entrada sem criar worker', async () => {
  const controle = new AbortController();
  await assert.rejects(
    compilarNavegador(new File([new Uint8Array([1, 2, 3])], 'ruim.zip'), 'main.tex', controle.signal),
    (erro) => {
      assert.ok(erro instanceof ErroCompilacao);
      assert.equal(falhaDe(erro).tipo, 'entrada');
      return true;
    },
  );
  const arquivo = zipDe({ 'outro.tex': 'oi' });
  await assert.rejects(
    compilarNavegador(arquivo, 'main.tex', controle.signal),
    (erro) => falhaDe(erro).tipo === 'entrada',
  );
  assert.equal(WorkerFalso.instancias.length, 0);
});

test('sinal já cancelado rejeita antes de ler o ZIP', async () => {
  const controle = new AbortController();
  controle.abort();
  await assert.rejects(
    compilarNavegador(zipDe(), 'main.tex', controle.signal),
    (erro) => ehCancelamento(erro),
  );
  assert.equal(WorkerFalso.instancias.length, 0);
});

test('encerrar a sessão com compilação em andamento rejeita a espera e libera o próximo import', async () => {
  const arquivo = zipDe();
  const controle = new AbortController();
  const compilacao = compilarNavegador(arquivo, 'main.tex', controle.signal);
  const worker = await aguardarWorker();
  encerrarCompilacaoLatex();
  await assert.rejects(compilacao, (erro) => ehCancelamento(erro) && erro.name === 'AbortError');
  assert.equal(worker.terminado, true);
  assert.equal(worker.onmessage, null);

  const segunda = compilarNavegador(arquivo, 'main.tex', new AbortController().signal);
  const novoWorker = await aguardarWorker();
  controle.abort();
  novoWorker.responder(dadosDeSucesso());
  const resultado = await segunda;
  assert.equal(resultado.pages.length, 1);
  assert.equal(novoWorker.terminado, false);
});

test('progresso que lança não prende a compilação nem derruba o worker', async () => {
  const arquivo = zipDe();
  const controle = new AbortController();
  const compilacao = compilarNavegador(arquivo, 'main.tex', controle.signal, () => {
    throw new Error('interface indisponível');
  });
  const worker = await aguardarWorker();
  worker.responder({ progresso: 'Ainda compilando' });
  worker.responder(dadosDeSucesso());
  const resultado = await compilacao;
  assert.equal(resultado.pages.length, 1);
  assert.equal(worker.terminado, false);
});

test('progresso estruturado do worker é repassado ao callback', async () => {
  const arquivo = zipDe();
  const controle = new AbortController();
  const recebidos = [];
  const compilacao = compilarNavegador(arquivo, 'main.tex', controle.signal, (progresso) => {
    recebidos.push(progresso);
  });
  const worker = await aguardarWorker();
  worker.responder({
    progresso: 'Compondo as páginas · passagem 2',
    progressoEstruturado: {
      etapa: 'passagem', fase: 'compilacao', texto: 'Passagem 2 de até 4',
      passagem: 2, limitePassagens: 4, tempo: 1500,
    },
  });
  worker.responder({ progresso: 'Ainda compilando' });
  worker.responder(dadosDeSucesso());
  const resultado = await compilacao;
  assert.equal(resultado.pages.length, 1);
  assert.equal(recebidos[0].etapa, 'preparacao');
  assert.equal(recebidos[0].texto, 'Verificando componentes locais…');
  const passagem = recebidos.find((p) => p.etapa === 'passagem');
  assert.deepEqual(passagem, {
    etapa: 'passagem', fase: 'compilacao', texto: 'Passagem 2 de até 4',
    passagem: 2, limitePassagens: 4, tempo: 1500,
  });
  const legado = recebidos.find((p) => p.texto === 'Ainda compilando');
  assert.equal(legado.etapa, 'compilacao');
  assert.equal(legado.fase, 'compilacao');
});

test('trocar o arquivo encerra a sessão anterior e cria outro worker', async () => {
  const arquivo = zipDe();
  const controle = new AbortController();
  const primeira = compilarNavegador(arquivo, 'main.tex', controle.signal);
  const antigo = await aguardarWorker();
  antigo.responder(dadosDeSucesso());
  await primeira;

  const outro = new File([await arquivo.arrayBuffer()], 'outro.zip', { type: 'application/zip' });
  const segunda = compilarNavegador(outro, 'main.tex', controle.signal);
  await esperarQue(() => WorkerFalso.instancias.length === 2
    && WorkerFalso.instancias[1].mensagens.length >= 1, 'o novo worker receber a mensagem');
  const novo = WorkerFalso.instancias[1];
  assert.equal(antigo.terminado, true);
  assert.equal(WorkerFalso.instancias.length, 2);
  novo.responder(dadosDeSucesso());
  const resultado = await segunda;
  assert.equal(resultado.pages.length, 1);
  assert.equal(novo.terminado, false);
});

test('segunda compilação simultânea é recusada sem derrubar a primeira', async () => {
  const arquivo = zipDe();
  const controle = new AbortController();
  const primeira = compilarNavegador(arquivo, 'main.tex', controle.signal);
  const worker = await aguardarWorker();
  await assert.rejects(
    compilarNavegador(arquivo, 'main.tex', controle.signal),
    /Já existe uma compilação em andamento/,
  );
  worker.responder(dadosDeSucesso());
  const resultado = await primeira;
  assert.equal(resultado.pages.length, 1);
  assert.equal(worker.terminado, false);
});
