import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classificarFalhaCompilacao,
  ehCancelamento,
  ErroCompilacao,
} from './falhas-compilacao.mts';

const pilhaJs = '\n    at compilar (http://127.0.0.1:5273/busytex/compilar.js:187:15)'
  + '\n    at async self.onmessage (http://127.0.0.1:5273/busytex/compilar.js:80:5)';

test('erro real de LaTeX (comando indefinido) tem resumo específico e não vaza stack', () => {
  const erro = new Error(`Error: ! Undefined control sequence.\nl.7 \\comandoindefinido${pilhaJs}`);
  const falha = classificarFalhaCompilacao(erro, { fase: 'compilacao' });
  assert.equal(falha.tipo, 'latex');
  assert.equal(falha.subtipo, 'comando');
  assert.match(falha.titulo, /LaTeX não conseguiu compilar/);
  assert.match(falha.resumo, /\\comandoindefinido/);
  assert.match(falha.resumo, /linha 7/);
  assert.match(falha.detalhe, /Undefined control sequence/);
  assert.doesNotMatch(falha.resumo, /at compilar|compilar\.js/);
  assert.doesNotMatch(falha.detalhe, /at compilar|compilar\.js|self\.onmessage/);
  assert.equal(falha.retentavel, true);
  assert.equal(falha.simplificavel, true);

  const noMeioDaLinha = classificarFalhaCompilacao(new Error(
    `Error: ! Undefined control sequence.\nl.51 Ola \\comandoindefinido\n                           \\end{document}${pilhaJs}`,
  ));
  assert.equal(noMeioDaLinha.subtipo, 'comando');
  assert.match(noMeioDaLinha.resumo, /\\comandoindefinido/);
  assert.match(noMeioDaLinha.resumo, /linha 51/);
});

test('pacote ausente e fonte ausente são identificados pelo nome', () => {
  const pacote = classificarFalhaCompilacao(new Error(
    `Error: ! LaTeX Error: File \`naoexiste.sty' not found.\n\nl.3 \\usepackage{naoexiste}${pilhaJs}`,
  ));
  assert.equal(pacote.tipo, 'latex');
  assert.equal(pacote.subtipo, 'pacote');
  assert.match(pacote.resumo, /naoexiste\.sty/);
  assert.match(pacote.detalhe, /File \`naoexiste\.sty' not found/);
  assert.doesNotMatch(pacote.detalhe, /at compilar/);

  const fonte = classificarFalhaCompilacao(new Error(
    `! Package fontspec Error: The font "Minion Pro" cannot be found.${pilhaJs}`,
  ));
  assert.equal(fonte.tipo, 'latex');
  assert.equal(fonte.subtipo, 'fonte');
  assert.match(fonte.resumo, /Minion Pro/);
});

test('erro de sintaxe do LaTeX e documento sem \\begin{document}', () => {
  const sintaxe = classificarFalhaCompilacao(new Error(
    '! LaTeX Error: \\begin{itemize} on input line 7 ended by \\end{document}.' + pilhaJs,
  ));
  assert.equal(sintaxe.tipo, 'latex');
  assert.equal(sintaxe.subtipo, 'sintaxe');
  assert.match(sintaxe.resumo, /linha 7/);

  const estrutura = classificarFalhaCompilacao(new Error('Error: Não encontrei o início do documento em main.tex'));
  assert.equal(estrutura.tipo, 'latex');
  assert.equal(estrutura.subtipo, 'estrutura');
  assert.match(estrutura.resumo, /begin\{document\}/);
});

test('worker que não carrega, falha de rede e timeout são distinguidos', () => {
  const motor = classificarFalhaCompilacao(new ErroCompilacao('Não foi possível carregar o compilador.', { codigo: 'motor' }));
  assert.equal(motor.tipo, 'motor');
  assert.equal(motor.retentavel, true);
  assert.match(motor.titulo, /não carregou/);

  const rede = classificarFalhaCompilacao(new Error('Error: Falha ao carregar mini/busytex.wasm' + pilhaJs));
  assert.equal(rede.tipo, 'rede');
  assert.match(rede.resumo, /rede ou cache/);
  assert.doesNotMatch(rede.detalhe, /at compilar/);

  const redeDoMotor = classificarFalhaCompilacao(new ErroCompilacao('Failed to fetch', { codigo: 'motor' }));
  assert.equal(redeDoMotor.tipo, 'rede');

  const tempo = classificarFalhaCompilacao(new ErroCompilacao('Tempo esgotado na compilação local.', { codigo: 'tempo' }));
  assert.equal(tempo.tipo, 'tempo');
  assert.match(tempo.resumo, /15 minutos/);
  assert.equal(tempo.retentavel, true);
});

test('limite de 500 páginas, nenhuma página e saída inválida', () => {
  const limite = classificarFalhaCompilacao(
    new Error('A paginação exata suporta até 500 páginas.'),
    { fase: 'pos-processamento' },
  );
  assert.equal(limite.tipo, 'limite-paginas');
  assert.match(limite.resumo, /500 páginas/);
  assert.match(limite.resumo, /sem compilar/i);

  const semPaginas = classificarFalhaCompilacao(new Error('Não foi possível extrair a paginação.'));
  assert.equal(semPaginas.tipo, 'sem-paginas');
  assert.match(semPaginas.titulo, /não gerou páginas/);

  const json = classificarFalhaCompilacao(new Error(`SyntaxError: Unexpected token '<' in JSON at position 0${pilhaJs}`));
  assert.equal(json.tipo, 'saida-invalida');
  assert.doesNotMatch(json.detalhe, /at compilar|JSON\.parse/);

  const incompleto = classificarFalhaCompilacao(
    new ErroCompilacao('O compilador devolveu um resultado incompleto.', { codigo: 'saida-invalida' }),
  );
  assert.equal(incompleto.tipo, 'saida-invalida');
});

test('pós-processamento e entrada não são confundidos com erro de LaTeX', () => {
  const pos = classificarFalhaCompilacao(new Error('Seletor indisponível: .desconhecido'), { fase: 'pos-processamento' });
  assert.equal(pos.tipo, 'pos-processamento');
  assert.match(pos.resumo, /CSS|figuras/);
  assert.match(pos.detalhe, /Seletor indisponível/);
  assert.equal(pos.fase, 'pos-processamento');

  const armazenamento = classificarFalhaCompilacao(new Error('QuotaExceededError'), { fase: 'armazenamento' });
  assert.equal(armazenamento.tipo, 'armazenamento');
  assert.equal(armazenamento.simplificavel, false);

  const entrada = classificarFalhaCompilacao(new ErroCompilacao('O arquivo não é um ZIP válido.', { codigo: 'entrada' }));
  assert.equal(entrada.tipo, 'entrada');
  assert.match(entrada.titulo, /inválido/);
});

test('cancelamento é reconhecido em DOMException e em erro com a mesma marca', () => {
  const cancelado = new DOMException('Importação cancelada.', 'AbortError');
  assert.equal(ehCancelamento(cancelado), true);
  assert.equal(ehCancelamento({ name: 'AbortError' }), true);
  assert.equal(ehCancelamento({ code: 'ABORT_ERR' }), true);
  assert.equal(ehCancelamento(new Error('outro')), false);
  const falha = classificarFalhaCompilacao(cancelado);
  assert.equal(falha.tipo, 'cancelada');
  assert.equal(falha.retentavel, false);
  assert.equal(falha.simplificavel, false);
});

test('erro desconhecido nunca lança e ainda gera texto utilizável', () => {
  for (const valor of [undefined, null, '', {}, { message: '' }, 42]) {
    const falha = classificarFalhaCompilacao(valor);
    assert.equal(falha.tipo, 'desconhecida');
    assert.ok(falha.titulo.length > 0);
    assert.ok(falha.resumo.length > 0);
    assert.ok(falha.detalhe.length >= 0);
    assert.equal(falha.retentavel, true);
  }
});
test('fase do erro e fase informada pelo chamador têm precedência', () => {
  const doErro = classificarFalhaCompilacao(new ErroCompilacao('Seletor indisponível: .x', { fase: 'pos-processamento' }));
  assert.equal(doErro.tipo, 'pos-processamento');
  assert.equal(doErro.fase, 'pos-processamento');

  const doChamador = classificarFalhaCompilacao(
    new ErroCompilacao('Falha ao gravar', { fase: 'compilacao' }),
    { fase: 'armazenamento' },
  );
  assert.equal(doChamador.tipo, 'armazenamento');
  assert.equal(doChamador.fase, 'armazenamento');
  assert.equal(doChamador.simplificavel, false);
});

test('ambiente LaTeX indefinido entra como comando e log sem detalhe cai no genérico', () => {
  const ambiente = classificarFalhaCompilacao(new Error(
    `! LaTeX Error: Environment tabelaX undefined.\n\nl.12 \\begin{tabelaX}${pilhaJs}`,
  ));
  assert.equal(ambiente.tipo, 'latex');
  assert.equal(ambiente.subtipo, 'comando');
  assert.match(ambiente.resumo, /ambiente/);
  assert.match(ambiente.resumo, /linha 12/);

  const generico = classificarFalhaCompilacao(new Error(`Fatal error occurred${pilhaJs}`));
  assert.equal(generico.tipo, 'latex');
  assert.equal(generico.subtipo, 'geral');
  assert.match(generico.resumo, /não conseguiu compilar/);
});

test('código desconhecido volta para a classificação pelo texto', () => {
  const falha = classificarFalhaCompilacao(new ErroCompilacao('Failed to fetch', { codigo: 'inventado' }));
  assert.equal(falha.tipo, 'rede');
});
