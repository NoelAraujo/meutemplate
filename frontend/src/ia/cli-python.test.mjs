import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { gerarCliPython } from './cli-python.mts';
import { gerarSchema } from './schema.mts';
import { defaultsDoTipo } from '../blocks/catalogo.mts';

test('CLI Python valida, aplica operações em lote e preserva o projeto em falhas', (t) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'artbook-cli-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const projeto = path.join(dir, 'projeto.ndjson');
  const cli = path.join(dir, 'artbook.py');
  writeFileSync(cli, gerarCliPython(5));
  writeFileSync(path.join(dir, 'artbook.schema.json'), JSON.stringify(gerarSchema()));
  const cabecalho = { f: 'artbook/ndjson/1', v: 4, l: false, n: false, p: { id: 'artbook', versao: 1 }, m: {} };
  const capitulo = { i: 'b00000001', T: 'c', d: { numero: '', prefixo: '', titulo: 'Introdução' } };
  const paragrafo = { i: 'b00000002', T: 'p', d: { texto: 'Texto inicial.' } };
  const original = [cabecalho, capitulo, paragrafo].map((x) => JSON.stringify(x)).join('\n');
  writeFileSync(projeto, original); // sem newline final: cobre o caso de append.
  const run = (...args) => spawnSync('python3', [cli, '--projeto', projeto, ...args], { encoding: 'utf8' });
  const json = (resultado) => {
    assert.equal(resultado.stderr, '', resultado.stderr);
    let valor;
    try { valor = JSON.parse(resultado.stdout); } catch { assert.fail(`saída JSON inválida: ${resultado.stdout}`); }
    return { resultado, valor };
  };
  const conferido = json(run('conferir'));
  assert.equal(conferido.resultado.status, 0);
  assert.equal(conferido.valor.blocos, 2);
  assert.match(conferido.valor.sha256, /^[a-f0-9]{64}$/u);
  assert.equal(json(run('tipos', '--tipo', 'paragrafo')).valor.T, 'p');

  const texto = path.join(dir, 'texto.txt');
  const latex = String.raw`A equação preserva \ref{eq:modelo}, \cite{livro2020} e \textbf{acentuação}.`;
  writeFileSync(texto, latex);
  const inserido = json(run('inserir', '--tipo', 'paragrafo', '--depois', 'b00000001', '--campo', 'texto', '--texto-arquivo', texto));
  assert.equal(inserido.resultado.status, 0, inserido.resultado.stdout);
  const atual = readFileSync(projeto, 'utf8').splitLines?.() ?? readFileSync(projeto, 'utf8').trimEnd().split('\n');
  const blocos = atual.map((linha) => JSON.parse(linha));
  const novo = blocos.find((bloco) => bloco.i === inserido.valor.operacoes[0].id);
  assert.equal(novo.d.texto, latex);
  assert.equal(blocos.at(-1).i, 'b00000002');
  assert.equal(readFileSync(path.join(dir, 'projeto.ndjson.backup'), 'utf8'), original);

  const plano = path.join(dir, 'plano.json');
  writeFileSync(plano, JSON.stringify({ operacoes: [
    { op: 'inserir', tipo: 'paragrafo', depois: 'b00000002', alias: 'primeiro', dados: { texto: 'Bloco A' } },
    { op: 'inserir', tipo: 'paragrafo', depois_ref: 'primeiro', dados: { texto: 'Bloco B' } },
  ] }));
  const antesSimulacao = readFileSync(projeto);
  const simulacao = json(run('aplicar', '--plano', plano, '--simular'));
  assert.equal(simulacao.resultado.status, 0, simulacao.resultado.stdout);
  assert.equal(simulacao.valor.simulado, true);
  assert.deepEqual(readFileSync(projeto), antesSimulacao);
  const aplicada = json(run('aplicar', '--plano', plano));
  assert.equal(aplicada.resultado.status, 0, aplicada.resultado.stdout);
  assert.equal(aplicada.valor.operacoes.length, 2);

  const antesErro = readFileSync(projeto);
  writeFileSync(plano, JSON.stringify({ operacoes: [
    { op: 'alterar', id: 'b00000002', dados: { texto: 'Mudaria' } },
    { op: 'inserir', tipo: 'paragrafo', dados: { campoInexistente: true } },
  ] }));
  const falha = json(run('aplicar', '--plano', plano));
  assert.equal(falha.resultado.status, 2);
  assert.equal(falha.valor.ok, false);
  assert.deepEqual(readFileSync(projeto), antesErro);

  const idA = aplicada.valor.operacoes[0].id;
  const idB = aplicada.valor.operacoes[1].id;
  const movido = json(run('mover', '--id', idA, '--fim'));
  assert.equal(movido.resultado.status, 0, movido.resultado.stdout);
  const linhasDepoisMover = readFileSync(projeto, 'utf8').trimEnd().split('\n').map((linha) => JSON.parse(linha));
  assert.equal(linhasDepoisMover.at(-1).i, idA);
  const removido = json(run('remover', '--id', idB));
  assert.equal(removido.resultado.status, 0, removido.resultado.stdout);
  const final = json(run('conferir'));
  assert.equal(final.resultado.status, 0);
  // 2 iniciais + 1 do inserir + 2 do plano − 1 removido (idB) = 4.
  assert.equal(final.valor.blocos, 4);

  const schemaInvalido = path.join(dir, 'schema-invalido.json');
  writeFileSync(schemaInvalido, '{}');
  const bytesAntes = readFileSync(projeto);
  const falhaSchema = spawnSync('python3', [cli, '--projeto', projeto, '--schema', schemaInvalido, 'remover', '--id', 'b00000001'], { encoding: 'utf8' });
  assert.equal(falhaSchema.status, 2);
  assert.deepEqual(readFileSync(projeto), bytesAntes);
});

test('CLI visualiza estrutura, filtra busca e pré-visualiza substituição segura', (t) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'artbook-cli-busca-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const projeto = path.join(dir, 'projeto.ndjson');
  const cli = path.join(dir, 'artbook.py');
  writeFileSync(cli, gerarCliPython(5));
  writeFileSync(path.join(dir, 'artbook.schema.json'), JSON.stringify(gerarSchema()));
  const documento = [
    { f: 'artbook/ndjson/1', v: 4, l: false, n: false, p: { id: 'artbook', versao: 1 }, m: {} },
    { i: 'cap-1', T: 'c', d: { numero: '', prefixo: '', titulo: 'Introdução' } },
    { i: 'sec-1', T: 's', d: { ...defaultsDoTipo('secao'), titulo: 'Contexto' } },
    { i: 'banana-id', T: 'p', d: { texto: 'banana banana' } },
    { i: 'cap-2', T: 'c', d: { numero: '', prefixo: '', titulo: 'Resultados' } },
    { i: 'par-2', T: 'p', d: { texto: 'Banana distante' } },
    { i: 'tab-1', T: 't', d: { ...defaultsDoTipo('tabela'), tabela: { linhas: [['banana']] } } },
  ];
  const original = documento.map((bloco) => JSON.stringify(bloco)).join('\n') + '\n';
  writeFileSync(projeto, original);
  const run = (...args) => spawnSync('python3', [cli, '--projeto', projeto, ...args], { encoding: 'utf8' });
  const json = (resultado) => {
    assert.equal(resultado.stderr, '', resultado.stderr);
    let valor;
    try { valor = JSON.parse(resultado.stdout); } catch { assert.fail(`saída JSON inválida: ${resultado.stdout}`); }
    return { resultado, valor };
  };

  const estruturaRun = run('estrutura');
  assert.equal(estruturaRun.status, 0, estruturaRun.stdout);
  const estrutura = json(estruturaRun).valor;
  const ajuda = run('--help');
  assert.equal(ajuda.status, 0, ajuda.stderr);
  for (const comando of ['estrutura', 'mostrar', 'buscar', 'substituir']) assert.match(ajuda.stdout, new RegExp(comando, 'u'));
  assert.equal(estrutura.capitulos.length, 2);
  assert.equal(estrutura.capitulos[0].id, 'cap-1');
  assert.equal(estrutura.capitulos[0].secoes[0].id, 'sec-1');
  assert.equal(estrutura.capitulos[0].secoes[0].blocos, 2);
  const mostrar = json(run('mostrar', '--capitulo', '1')).valor;
  assert.deepEqual(mostrar.blocos.map((bloco) => bloco.id), ['cap-1', 'sec-1', 'banana-id']);
  const busca = json(run('buscar', 'banana', '--capitulo', '1', '--tipo', 'paragrafo', '--campo', 'texto')).valor;
  assert.equal(busca.total, 2);
  assert.equal(busca.ocorrencias[0].id, 'banana-id');
  const literal = json(run('buscar', 'ban.na', '--capitulo', '1')).valor;
  assert.equal(literal.total, 0);
  const regex = json(run('buscar', 'ban.na', '--capitulo', '1', '--regex')).valor;
  assert.equal(regex.total, 2);
  const celula = json(run('buscar', 'banana', '--tipo', 'tabela', '--campo', 'tabela.linhas.0.0')).valor;
  assert.equal(celula.total, 1);
  assert.equal(celula.ocorrencias[0].campo, 'tabela.linhas.0.0');

  const antes = readFileSync(projeto);
  const previa = json(run('substituir', 'banana', 'mamão', '--capitulo', '1', '--campo', 'texto', '--simular')).valor;
  assert.equal(previa.simulado, true);
  assert.deepEqual(readFileSync(projeto), antes);
  assert.deepEqual(previa.alteracoes.map((a) => a.id), ['banana-id']);
  assert.equal(previa.alteracoes[0].campos[0].ocorrencias, 2);
  const latexLiteral = json(run('substituir', 'banana', String.raw`\frac{a}{b}`, '--capitulo', '1', '--campo', 'texto', '--simular')).valor;
  assert.equal(latexLiteral.alteracoes[0].campos[0].depois, String.raw`\frac{a}{b} \frac{a}{b}`);
  const aplicada = json(run('substituir', 'banana', 'mamão', '--capitulo', '1', '--campo', 'texto', '--aplicar')).valor;
  assert.equal(aplicada.gravado, true);
  assert.equal(readFileSync(path.join(dir, 'projeto.ndjson.backup'), 'utf8'), original);
  const final = readFileSync(projeto, 'utf8').trimEnd().split('\n').map((linha) => JSON.parse(linha));
  assert.equal(final.find((bloco) => bloco.i === 'banana-id').d.texto, 'mamão mamão');
  assert.equal(final.find((bloco) => bloco.i === 'banana-id').i, 'banana-id');
  assert.equal(final.find((bloco) => bloco.i === 'cap-1').i, 'cap-1');
  assert.equal(final.find((bloco) => bloco.i === 'par-2').d.texto, 'Banana distante');
});

// O `_posTextual` NÃO é uma particularidade da UNIP: a UNIFESP usa o mesmo
// mecanismo com outro grupo e outro rótulo. A skill da UNIFESP manda usar
// `__apendice-unifesp`, e o `artbook.py` recusava — o script contradizia a
// instrução que ele mesmo entrega na pasta do projeto.
test('a CLI aceita o _posTextual da UNIFESP e recusa o grupo da UNIP nele', (t) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'artbook-cli-pos-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const cli = path.join(dir, 'artbook.py');
  writeFileSync(cli, gerarCliPython(6));
  writeFileSync(path.join(dir, 'artbook.schema.json'), JSON.stringify(gerarSchema()));
  const projeto = path.join(dir, 'projeto.ndjson');

  const pretextual = structuredClone(defaultsDoTipo('pretextuais-unifesp'));
  pretextual.temApendice = true;
  pretextual.tituloApendice = 'Questionário inicial';
  const tabela = structuredClone(defaultsDoTipo('tabela'));
  const cabecalho = { f: 'artbook/ndjson/1', v: 4, l: false, n: false, p: { id: 'tese-unifesp', versao: 1 }, m: {} };
  const posTextual = (grupo, letra) => ({
    id: 'bpre00001', campo: 'conteudoApendice', grupo, letra, tipoElemento: 'apendice',
  });
  const escrever = (pos) => writeFileSync(projeto, [
    cabecalho,
    { i: 'bpre00001', T: 'U', d: pretextual },
    { i: 'btab00001', T: 't', d: { ...tabela, _posTextual: pos } },
  ].map((linha) => JSON.stringify(linha)).join('\n') + '\n');

  escrever(posTextual('__apendice-unifesp', '1'));
  const aceito = spawnSync('python3', [cli, '--projeto', projeto, 'conferir'], { encoding: 'utf8' });
  assert.equal(aceito.status, 0, aceito.stdout + aceito.stderr);
  assert.equal(JSON.parse(aceito.stdout).perfil, 'tese-unifesp');

  // O grupo da UNIP no perfil da UNIFESP continua sendo erro: o que mudou foi a
  // CLI conhecer os DOIS mecanismos, não aceitar qualquer grupo.
  escrever(posTextual('__apendice-unip', '1'));
  const recusado = spawnSync('python3', [cli, '--projeto', projeto, 'conferir'], { encoding: 'utf8' });
  assert.equal(recusado.status, 2);
  assert.equal(JSON.parse(recusado.stdout).erro, 'grupo_pos_textual_invalido');
});

// A USP entrou depois, com o MESMO mecanismo da UNIP (letra) — e os dois
// templates dela compartilham o bloco pré-textual. A tabela `POS_TEXTUAIS` vem
// da fonte única (`perfis/pos-textuais.mts`), então a CLI e a skill não podem
// divergir; este teste prova o lado da CLI.
test('a CLI aceita o _posTextual da USP nos dois templates', (t) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'artbook-cli-usp-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const cli = path.join(dir, 'artbook.py');
  writeFileSync(cli, gerarCliPython(7));
  writeFileSync(path.join(dir, 'artbook.schema.json'), JSON.stringify(gerarSchema()));
  const projeto = path.join(dir, 'projeto.ndjson');

  const pretextual = structuredClone(defaultsDoTipo('pretextuais-usp-ifsc'));
  pretextual.temApendice = true;
  pretextual.tituloApendice = 'Questionário inicial';
  const tabela = structuredClone(defaultsDoTipo('tabela'));
  const tabelaNoApendice = {
    i: 'btab00001', T: 't',
    d: {
      ...tabela,
      _posTextual: {
        id: 'bpre00001', campo: 'conteudoApendice', grupo: '__apendice-usp', letra: 'A', tipoElemento: 'apendice',
      },
    },
  };

  for (const perfil of ['usp-ifsc', 'usp-ifsc-en']) {
    writeFileSync(projeto, [
      { f: 'artbook/ndjson/1', v: 4, l: false, n: false, p: { id: perfil, versao: 1 }, m: {} },
      { i: 'bpre00001', T: 'pretextuais-usp-ifsc', d: pretextual },
      tabelaNoApendice,
    ].map((linha) => JSON.stringify(linha)).join('\n') + '\n');
    const resultado = spawnSync('python3', [cli, '--projeto', projeto, 'conferir'], { encoding: 'utf8' });
    assert.equal(resultado.status, 0, `${perfil}: ${resultado.stdout}${resultado.stderr}`);
    assert.equal(JSON.parse(resultado.stdout).perfil, perfil);
  }

  // O grupo da UNIP num projeto da USP continua sendo erro.
  tabelaNoApendice.d._posTextual.grupo = '__apendice-unip';
  writeFileSync(projeto, [
    { f: 'artbook/ndjson/1', v: 4, l: false, n: false, p: { id: 'usp-ifsc', versao: 1 }, m: {} },
    { i: 'bpre00001', T: 'pretextuais-usp-ifsc', d: pretextual },
    tabelaNoApendice,
  ].map((linha) => JSON.stringify(linha)).join('\n') + '\n');
  const recusado = spawnSync('python3', [cli, '--projeto', projeto, 'conferir'], { encoding: 'utf8' });
  assert.equal(recusado.status, 2);
  assert.equal(JSON.parse(recusado.stdout).erro, 'grupo_pos_textual_invalido');
});

test('CLI escreve descrições FAPESP como array e confere suas citações', (t) => {
  const dir=mkdtempSync(path.join(os.tmpdir(),'fapesp-cli-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const cli=path.join(dir,'artbook.py'),projeto=path.join(dir,'projeto.ndjson');
  writeFileSync(cli,gerarCliPython(7));
  writeFileSync(path.join(dir,'artbook.schema.json'),JSON.stringify(gerarSchema()));
  const registros=[{f:'artbook/ndjson/1',v:4,l:false,n:false,p:{id:'fapesp-bolsas',versao:1},m:{}},
    {i:'gantt',T:'cronograma',d:{...defaultsDoTipo('cronograma')}}];
  writeFileSync(projeto,registros.map(r=>JSON.stringify(r)).join('\n')+'\n');
  const dados={descricoes:['Comparar os métodos de \\cite{fonte-ainda-a-cadastrar}.','Preparar os dados e documentar os critérios.'],mostrarDetalhes:true};
  const patch=path.join(dir,'cronograma.json');writeFileSync(patch,JSON.stringify(dados));
  const r=spawnSync('python3',[cli,'--projeto',projeto,'alterar','--id','gantt','--dados-arquivo',patch],{encoding:'utf8'});
  assert.equal(r.status,0,r.stdout+r.stderr);
  const resultado=JSON.parse(r.stdout);
  assert.ok(resultado.avisos.some(a=>a.codigo==='citacao_sem_referencia'&&a.chave==='fonte-ainda-a-cadastrar'));
  const salvo=JSON.parse(readFileSync(projeto,'utf8').trim().split('\n')[1]);
  assert.deepEqual(salvo.d.descricoes,dados.descricoes);
  assert.equal(salvo.d.atividades,registros[1].d.atividades);
});

test('CLI insere EDO com condição inicial como gráfico e avisa a que não desenha', (t) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'artbook-cli-edo-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const projeto = path.join(dir, 'projeto.ndjson');
  const cli = path.join(dir, 'artbook.py');
  writeFileSync(cli, gerarCliPython(8));
  writeFileSync(path.join(dir, 'artbook.schema.json'), JSON.stringify(gerarSchema()));
  const cabecalho = { f: 'meutemplate/ndjson/1', v: 4, l: false, n: false, p: { id: 'artbook', versao: 1 }, m: {} };
  writeFileSync(projeto, `${JSON.stringify(cabecalho)}\n${JSON.stringify({ i: 'b00000001', T: 'p', d: { texto: 'Modelo.' } })}\n`);
  const dados = path.join(dir, 'dados.json');
  const inserir = (d) => {
    writeFileSync(dados, JSON.stringify(d));
    const r = spawnSync('python3', [cli, '--projeto', projeto, 'inserir', '--tipo', 'equacao', '--fim',
      '--dados-arquivo', dados, '--simular'], { encoding: 'utf8' });
    return { status: r.status, saida: JSON.parse(r.stdout) };
  };
  const avisos = (r) => r.saida.avisos.map((a) => a.codigo);

  // O exemplo do AGENTS.md: 1ª e 2ª ordem, com condição inicial, desenham.
  const logistica = inserir({ latex: "y' = 0{,}8y(1-y), y(0) = 0{,}1", etiqueta: 'fig:logistica',
    figura: { tipo: 'ode_1st', altura: 60, opcoes: { windowXMin: '0', windowXMax: '10' } } });
  assert.equal(logistica.status, 0, JSON.stringify(logistica.saida));
  assert.deepEqual(avisos(logistica), []);
  const oscilador = inserir({ latex: String.raw`\frac{d^2y}{dt^2} + 4y = 0,\ y(0) = 1, y'(0) = 0`,
    figura: { tipo: 'ode_2nd' } });
  assert.deepEqual(avisos(oscilador), []);

  // Sem condição, ou a 2ª ordem com uma só: não há UMA solução para desenhar.
  assert.deepEqual(avisos(inserir({ latex: "y' = -2y", figura: { tipo: 'ode_1st' } })), ['edo_sem_condicao_inicial']);
  assert.deepEqual(avisos(inserir({ latex: "y'' + 4y = 0, y(0) = 1", figura: { tipo: 'ode_2nd' } })),
    ['edo_sem_condicao_inicial']);
  // \quad no lugar da vírgula: o motor não acha a condição, e sobram duas igualdades.
  assert.deepEqual(avisos(inserir({ latex: String.raw`y' = -2y \quad y(0) = 1`, figura: { tipo: 'ode_1st' } })),
    ['equacao_figura_nao_desenha']);

  // O schema dá forma ao figura: tipo inventado e chave desconhecida não entram.
  const inventado = inserir({ latex: "y' = -2y, y(0) = 1", figura: { tipo: 'edo' } });
  assert.notEqual(inventado.status, 0);
  assert.equal(inventado.saida.ok, false);
  assert.notEqual(inserir({ latex: "y' = -2y, y(0) = 1", figura: { tipo: 'ode_1st', cor: 'azul' } }).status, 0);
});

test('CLI confere e edita Artbook com pré-textual UNIP preservando linhas, dados, ordem e IDs', (t) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'artbook-cli-perfil-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const projeto = path.join(dir, 'projeto.ndjson');
  writeFileSync(path.join(dir, 'artbook.py'), gerarCliPython(20));
  writeFileSync(path.join(dir, 'artbook.schema.json'), JSON.stringify(gerarSchema()));
  const objetos = [
    { f: 'meutemplate/ndjson/1', v: 4, l: false, n: false, p: { id: 'artbook', versao: 1 }, m: {} },
    { i: 'unip1', T: 'pretextuais-unip', d: { ...defaultsDoTipo('pretextuais-unip'), titulo: 'Título intacto', resumo: 'Acentuação e texto original.' } },
    { i: 'c1', T: 'c', d: { numero: '', prefixo: '', titulo: 'Introdução' } },
    { i: 'p1', T: 'p', d: { texto: 'Antes.' } },
    { i: 'p2', T: 'p', d: { texto: 'Preservado.' }, C: 'nota' },
  ];
  const linhas = objetos.map((obj) => JSON.stringify(obj, null, 0).replaceAll(':', ': '));
  const original = linhas.join('\n') + '\n';
  writeFileSync(projeto, original);
  const run = (...args) => spawnSync('python3', ['artbook.py', ...args], { cwd: dir, encoding: 'utf8' });
  const conferir = run('conferir');
  assert.equal(conferir.status, 0, conferir.stdout);
  const aviso = JSON.parse(conferir.stdout).avisos.find((a) => a.codigo === 'tipo_fora_do_perfil');
  assert.equal(aviso.id, 'unip1');
  assert.equal(aviso.perfil, 'artbook');
  assert.match(aviso.mensagem, /preservados/);
  assert.equal(run('listar').status, 0);
  writeFileSync(path.join(dir, 'texto.txt'), 'Depois.');
  const argumentos = ['alterar', '--id', 'p1', '--campo', 'texto', '--texto-arquivo', 'texto.txt'];
  const simulado = run(...argumentos, '--simular');
  assert.equal(simulado.status, 0, simulado.stdout);
  assert.equal(readFileSync(projeto, 'utf8'), original);
  const alterado = run(...argumentos);
  assert.equal(alterado.status, 0, alterado.stdout);
  assert.ok(JSON.parse(alterado.stdout).avisos.some((a) => a.codigo === 'tipo_fora_do_perfil'));
  const salvas = readFileSync(projeto, 'utf8').trimEnd().split('\n');
  for (const i of [0, 1, 2, 4]) assert.equal(salvas[i], linhas[i], `linha ${i} deve permanecer byte a byte`);
  const esperado = structuredClone(objetos);
  esperado[3].d.texto = 'Depois.';
  assert.deepEqual(salvas.map(JSON.parse), esperado);
  assert.equal(readFileSync(projeto + '.backup', 'utf8'), original);
  assert.equal(run('conferir').status, 0);

  const invalidos = [
    [original + '{quebrado}\n', 'json_invalido'],
    [original + linhas[3] + '\n', 'id_duplicado'],
    [original + JSON.stringify({ i: 'x', T: 'nao-existe', d: {} }) + '\n', 'tipo_desconhecido'],
    [objetos.map((b, i) => JSON.stringify(i === 1 ? { ...b, d: [] } : b)).join('\n'), 'bloco_invalido'],
    [objetos.map((b, i) => JSON.stringify(i === 1 ? { ...b, d: { ...b.d, titulo: 42 } } : b)).join('\n'), 'bloco_invalido'],
  ];
  for (const [texto, codigo] of invalidos) {
    writeFileSync(projeto, texto);
    for (const args of [['conferir'], argumentos]) {
      const r = run(...args);
      assert.equal(r.status, 2, r.stdout);
      assert.equal(JSON.parse(r.stdout).erro, codigo);
      assert.equal(readFileSync(projeto, 'utf8'), texto);
    }
  }
  writeFileSync(projeto, original);
  const inserir = run('inserir', '--tipo', 'pretextuais-unip', '--set', 'titulo="Novo"');
  assert.equal(inserir.status, 2);
  assert.equal(JSON.parse(inserir.stdout).erro, 'tipo_fora_do_perfil');
  assert.equal(readFileSync(projeto, 'utf8'), original);
});
