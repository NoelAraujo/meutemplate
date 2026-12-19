import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { instalarDomFalso } from '../test-dom.mts';
import { resolverFigurasCompiladas } from './imagens.mts';

instalarDomFalso();
const { paginar } = await import('../paginar.ts');
const { blocks } = await import('../blocks/registry.ts');

test('uma figura expandida por macro respeita a pasta e a página do PDF', () => {
  const pdf = new TextEncoder().encode('%PDF-1.5');
  const arquivos = new Map([['a/img.pdf', pdf], ['b/img.pdf', pdf.slice()]]);
  const assets = {};
  const resolver = resolverFigurasCompiladas(arquivos, 'a/main.tex', assets);
  assert.equal(resolver('img.pdf'), 'a/img.pdf');
  const segunda = resolver('img.pdf', 2);
  assert.notEqual(segunda, 'a/img.pdf');
  assert.equal(assets[segunda].paginaPdf, 2);
  assert.equal(assets[segunda].dados, pdf);
  assert.equal(resolverFigurasCompiladas(arquivos, 'main.tex', assets)('img.pdf'), null);
});

test('inserir bloco preserva folhas vazias e coordenadas da compilação', () => {
  const resultado = paginar({
    metadadosAcademicos: { folhasLatex: '3' },
    blocks: [
      { id: 'a', tipo: 'paragrafo', dados: { texto: 'Original', posLatex: { pagina: 2, x: 54, y: 70, size: 10 } } },
      { id: 'b', tipo: 'paragrafo', dados: { texto: 'Novo' } },
    ],
  }, blocks, { composicao: 'pagina-limpa' });
  assert.equal(resultado.paginas.length, 4);
  assert.equal(resultado.paginas[0].htmlLatex, '');
  assert.match(resultado.paginas[2].htmlLatex, /left:54pt.*Original/);
  assert.equal(resultado.paginas[3].numero, 4);
});


const lerAtivo = caminho => readFileSync(new URL('../../' + caminho, import.meta.url), 'utf8');

function carregarWorker(extras = {}) {
  const contexto = {
    self: { location: { href: 'http://localhost/busytex/compilar.js' } },
    importScripts() {},
    URL, TextDecoder, TextEncoder, console,
    ...extras,
  };
  vm.createContext(contexto);
  vm.runInContext(lerAtivo('public/busytex/compilar.js'), contexto, { filename: 'compilar.js' });
  return contexto;
}

function criarFsEmMemoria(iniciais = {}) {
  const conteudo = new Map(Object.entries(iniciais));
  const dirs = new Set(['/', '/home/web_user/project_dir']);
  const marcarDirs = caminho => {
    const partes = caminho.split('/').filter(Boolean);
    let atual = '';
    for (let i = 0; i < partes.length - 1; i++) { atual += '/' + partes[i]; dirs.add(atual); }
  };
  for (const caminho of conteudo.keys()) marcarDirs(caminho);
  return {
    writeFile(caminho, dados) {
      const bytes = typeof dados === 'string' ? new TextEncoder().encode(dados) : dados;
      conteudo.set(caminho, bytes); marcarDirs(caminho);
    },
    readFile(caminho, opcoes) {
      const bytes = conteudo.get(caminho);
      if (!bytes) throw Error('ENOENT: ' + caminho);
      return opcoes?.encoding ? new TextDecoder().decode(bytes) : bytes;
    },
    analyzePath(caminho) { return { exists: conteudo.has(caminho) || dirs.has(caminho) }; },
    unlink(caminho) { conteudo.delete(caminho); },
    readdir(dir) {
      const nomes = new Set();
      for (const caminho of [...conteudo.keys(), ...dirs]) {
        if (!caminho.startsWith(dir + '/')) continue;
        const resto = caminho.slice(dir.length + 1);
        if (resto && !resto.includes('/')) nomes.add(resto);
      }
      return [...nomes, '.', '..'];
    },
    stat(caminho) { return { mode: dirs.has(caminho) ? 0o040000 : 0o100000 }; },
    isDir(mode) { return (mode & 0o040000) !== 0; },
  };
}

test('captura de auxiliares ignora fontes e encontra arquivos em subpastas', () => {
  const worker = carregarWorker();
  const fs = criarFsEmMemoria({
    '/proj/main.tex': new Uint8Array([1]),
    '/proj/main.aux': new Uint8Array([2]),
    '/proj/sub/main.toc': new Uint8Array([3]),
    '/proj/sub/figura.pdf': new Uint8Array([4]),
    '/proj/outro.run.xml': new Uint8Array([5]),
  });
  const achados = worker.capturarAuxiliares(fs, '/proj', new Map([['main.tex', new Uint8Array([1])]]));
  assert.deepEqual([...achados.keys()].sort(), ['main.aux', 'outro.run.xml', 'sub/main.toc']);
  assert.deepEqual([...achados.get('main.aux')], [2]);
});

test('só o aviso do rerunfilecheck pede nova passagem', () => {
  const { logPediuRerun } = carregarWorker();
  const padroes = ['Rerun to get', 'rerunfilecheck'];
  assert.equal(logPediuRerun('Package rerunfilecheck Info: carregado', padroes), false);
  assert.equal(logPediuRerun('Package rerunfilecheck Warning: Label(s) may have changed', padroes), true);
  assert.equal(logPediuRerun('Rerun to get cross-references right.', padroes), true);
  assert.equal(logPediuRerun('nada', ['rerunfilecheck']), false);
});

test('auxiliares estáveis não pedem nova passagem; run.xml é metadado', () => {
  const { auxiliaresMudaram } = carregarWorker();
  assert.equal(auxiliaresMudaram(new Map([['a.aux', new Uint8Array([1])]]), null), true);
  assert.equal(auxiliaresMudaram(new Map([['a.aux', new Uint8Array([1])]]), new Map([['a.aux', new Uint8Array([1])]])), false);
  assert.equal(auxiliaresMudaram(new Map([['a.run.xml', new Uint8Array([2])]]), new Map([['a.run.xml', new Uint8Array([1])]])), false);
  assert.equal(auxiliaresMudaram(new Map([['a.aux', new Uint8Array([2])]]), new Map([['a.aux', new Uint8Array([1])]])), true);
});

test('cores MC e MP (rg, g, k) são normalizadas como no backend', () => {
  const { lerCores } = carregarWorker();
  const cores = lerCores(['MC:corpo=AbCdEf', 'MP:nota=1 0 0 rg', 'MP:pequeno=0.5 g',
    'MP:preto=0 0 0 1 k', 'MP:ruim=2 0 0 rg', 'MP:malformado=abc'].join('\n'));
  assert.deepEqual({ ...cores }, { corpo: 'AbCdEf', nota: 'FF0000', pequeno: '808080', preto: '000000' });
});

test('medidas derivadas e equações em bloco preservam o contrato', () => {
  const worker = carregarWorker();
  const medidas = worker.lerMedidas('MT:corpo=655360\nMT:mancha-w=-100\nMT:col-texto=50');
  assert.equal(medidas.corpo, 9.9626);
  assert.equal(medidas['mancha-w'], Number((-100 * 72 / 72.27 / 65536).toFixed(4)));
  const base = () => ({ 'col-texto': 100, 'mancha-w': 100, 'col-nota': 20, gutter: 5,
    'papel-h': 800, 'm-topo': 40, 'mancha-h': 700, 'corpo-ent': 12 });
  const comMargem = worker.completarMedidas(base(), '\\marginnote{nota}');
  assert.equal(comMargem['mancha-w'], 125);
  assert.equal(comMargem['col-nota'], 20);
  assert.equal(comMargem.entrelinha, 12);
  assert.equal(comMargem['m-base'], 60);
  const semMargem = worker.completarMedidas(base(), 'texto');
  assert.equal(semMargem.gutter, 0);
  assert.equal(semMargem['col-nota'], 0);
  assert.equal(worker.completarMedidas(base(), '\\begin{marginfigure}')['mancha-w'], 125);
  const pages = [{ lines: [{ text: 'x' }, { text: '= 1' }] }];
  worker.aplicarEquacoesNasLinhas(pages, 'Veja $x = 1$ aqui.');
  assert.equal(pages[0].lines[1].latex, 'x = 1');
});

test('suplementos só buscam nomes fixos do catálogo e respeitam arquivos presentes', async () => {
  const pedidos = [];
  const contexto = {
    URL, TextDecoder, TextEncoder,
    fetch: async endereco => {
      pedidos.push(String(endereco));
      return { ok: true, arrayBuffer: async () => new Uint8Array([1]).buffer };
    },
  };
  vm.createContext(contexto);
  vm.runInContext(lerAtivo('public/busytex/suplementos.js'), contexto, { filename: 'suplementos.js' });
  const files = [{ path: 'sub/FiraMono-Regular.otf', contents: new Uint8Array([1]) }];
  await contexto.adicionarSuplementos(files, '\\usepackage{FiraMono}\n% \\usepackage{Cabin}\n\\usepackage{EBGaramond}', 'sub/',
    nome => 'https://exemplo/' + nome.replace(/^(\.\.\/)+/, ''));
  const nomes = pedidos.map(endereco => endereco.split('/').pop()).sort();
  assert.deepEqual(nomes, ['EBGaramond-Bold.otf', 'EBGaramond-BoldItalic.otf', 'EBGaramond-Italic.otf',
    'EBGaramond-Regular.otf', 'FiraMono-Bold.otf', 'FiraMono-BoldOblique.otf', 'FiraMono-Oblique.otf']);
  assert.ok(pedidos.every(endereco => endereco.includes('/tex-suplementos/catalogo/')));
  assert.equal(files.length, 8);
  assert.equal(files.some(f => f.path.includes('Cabin')), false);
  assert.equal(ArrayBuffer.isView(files.find(f => f.path === 'sub/EBGaramond-Bold.otf').contents), true);
});

test('biber preserva subpastas e recusa caminhos fora do diretório de trabalho', async () => {
  const escritos = new Map();
  const fs = {
    chdir() {}, mkdirTree() {},
    writeFile(caminho, conteudo) { escritos.set(caminho, conteudo); },
    analyzePath() { return { exists: true }; },
    readFile() { return 'bbl'; },
  };
  class BusytexBiberFalso {
    constructor() {
      this.work_dir = '/home/web_user/biber';
      this.bin_biber = '/opt/perl-wasm/bin/biber';
      this.last_output = '';
      this.prints = [];
      this.print = texto => this.prints.push(texto);
    }
    async instantiate() { return { FS: fs, callMain() { return 0; } }; }
  }
  const contexto = {
    self: {}, importScripts() {}, URL, TextDecoder, TextEncoder, console,
    BusytexBiber: BusytexBiberFalso,
  };
  vm.createContext(contexto);
  vm.runInContext(lerAtivo('public/busytex/compilar.js'), contexto, { filename: 'compilar.js' });
  const biber = new BusytexBiberFalso();
  const bbl = await biber.run('/proj/main.bcf', [
    { path: 'refs/a.bib', contents: '@article{x}' },
    { path: 'main.bcf', contents: '<bcf/>' },
  ], []);
  assert.equal(bbl, 'bbl');
  assert.equal(escritos.get('/home/web_user/biber/refs/a.bib'), '@article{x}');
  assert.equal(escritos.get('/home/web_user/biber/main.bcf'), '<bcf/>');
  assert.equal(biber.prints.length, 1);
  await assert.rejects(biber.run('/proj/main.bcf', [{ path: '../fora.bib', contents: 'x' }]),
    /Caminho de bibliografia inválido/);
  await assert.rejects(biber.run('/proj/main.bcf', [{ path: '/abs.bib', contents: 'x' }]),
    /Caminho de bibliografia inválido/);
});

const LOG_BASE = ['MT:papel-w=43909120', 'MT:papel-h=57000000', 'MT:m-topo=9000000',
  'MT:mancha-h=40000000', 'MT:mancha-w=25000000', 'MT:col-texto=25000000', 'MT:col-nota=10000000',
  'MT:gutter=500000', 'MT:corpo=655360', 'MT:corpo-ent=786432', 'MF:corpo=cmr,m,n',
  'MC:corpo=000000', 'Package rerunfilecheck Info: carregado'].join('\n');

function criarPipelineFalso(controle) {
  return class BusytexPipeline {
    static ScriptLoaderWorker = 'worker';
    constructor() {
      this.project_dir = '/home/web_user/project_dir';
      this.rerun_patterns = ['Rerun to get', 'Rerun LaTeX', 'rerunfilecheck',
        'Label(s) may have changed', 'There were undefined references', 'run LaTeX again'];
      this.Module = Promise.resolve(controle.module);
    }
    _rodar(cmd) { return this._run_cmd(controle.module, controle.module.FS, cmd, null); }
    async _run_biber() { return 0; }
    async compile(files, main, bibtex, biber, makeindex, rerun) {
      let resultado = this._rodar(['luahblatex', '--interaction=nonstopmode', 'main.tex']);
      if (controle.usarBiber) await this._run_biber(controle.module.FS, 'main.tex', [], [], []);
      if (controle.usarIndice) this._run_cmd(controle.module, controle.module.FS, ['makeindex', 'main.idx'], null);
      if (rerun === false || resultado.exit_code !== 0) {
        return { exit_code: resultado.exit_code, logs: [{ log: resultado.log }], pdf: new Uint8Array(0) };
      }
      for (let passagem = 0; passagem < 3; passagem++) {
        const final = passagem === 2;
        resultado = this._rodar(['luahblatex', '--interaction=nonstopmode',
          ...(final ? ['--output-format=pdf'] : []), 'main.tex']);
        if (resultado.exit_code !== 0) break;
        if (!this._needs_rerun(resultado.log)) {
          if (!final) resultado = this._rodar(['luahblatex', '--interaction=nonstopmode', '--output-format=pdf', 'main.tex']);
          break;
        }
      }
      return { exit_code: resultado.exit_code, logs: [{ log: resultado.log }], pdf: new Uint8Array(0) };
    }
    _run_cmd(_mod, fs, cmd) {
      controle.execucoes++;
      if (controle.escreverAux) {
        const aux = typeof controle.conteudoAux === 'function' ? controle.conteudoAux(controle.execucoes) : controle.conteudoAux;
        fs.writeFile(controle.aux, aux ?? 'v1');
      }
      const captura = fs.readFile('/capture.lua', { encoding: 'utf8' });
      if (captura.includes('CAPTURA REAL')) {
        fs.writeFile('arvore.json', JSON.stringify({ pages: [{ width: 100, height: 100, figures: [], rules: [],
          lines: [{ x: 1, y: 1, width: 1, size: 10, color: '000000', font: 'cmr10', fontName: 'CMR10', text: 'Oi' }] }] }));
      }
      return { exit_code: 0, log: controle.log ? controle.log(cmd, controle.execucoes) : LOG_BASE };
    }
  };
}

function criarWorkerComPipeline(controle) {
  const mensagens = [];
  controle.module = { FS: criarFsEmMemoria() };
  controle.execucoes = 0;
  const BusytexPipeline = criarPipelineFalso(controle);
  const contexto = {
    self: { location: { href: 'http://localhost/busytex/compilar.js' } },
    importScripts() {}, URL, TextDecoder, TextEncoder, console,
    postMessage: mensagem => mensagens.push(mensagem),
    fetch: async endereco => {
      const caminho = new URL(endereco).pathname;
      const respostas = {
        '/busytex/captura.tex': '\\input{medidas.tex}CAPTURA',
        '/busytex/capture.lua': 'CAPTURA REAL',
        '/busytex/ornamentos.lua': 'ORNAMENTOS',
        '/busytex/medidas.tex': 'SONDA',
      };
      if (!Object.hasOwn(respostas, caminho)) throw Error('URL inesperada: ' + caminho);
      return { ok: true, text: async () => respostas[caminho] };
    },
    BusytexPipeline,
  };
  vm.createContext(contexto);
  vm.runInContext(lerAtivo('public/busytex/suplementos.js'), contexto, { filename: 'suplementos.js' });
  vm.runInContext(lerAtivo('public/busytex/compilar.js'), contexto, { filename: 'compilar.js' });
  return { contexto, mensagens };
}

test('worker compila em duas passagens e reutiliza auxiliares na próxima compilação', async () => {
  const controle = {
    escreverAux: true,
    aux: '/home/web_user/project_dir/main.aux',
    conteudoAux: 'v1',
  };
  const { contexto, mensagens } = criarWorkerComPipeline(controle);
  const criarArquivos = () => [{ path: 'main.tex',
    contents: new TextEncoder().encode('\\documentclass{article}\\begin{document}Oi\\end{document}') }];
  await contexto.compilar({ files: criarArquivos(), main: 'main.tex', id: 7 });
  assert.equal(controle.execucoes, 2, 'a passagem estável já capturou; a final é reaproveitada');
  const resultado = mensagens.filter(m => m.pages).at(-1);
  assert.equal(resultado.id, 7);
  assert.equal(resultado.pages.length, 1);
  const passagens = mensagens.filter(m => m.progressoEstruturado?.etapa === 'passagem');
  assert.equal(passagens.at(-1).progresso, 'Compondo as páginas · passagem 2');

  controle.execucoes = 0;
  await contexto.compilar({ files: criarArquivos(), main: 'main.tex', id: 8 });
  assert.equal(controle.execucoes, 1);
  const incremental = mensagens.filter(m => m.pages).at(-1);
  assert.equal(incremental.id, 8);
  assert.ok(mensagens.some(m => m.progresso === 'Recompilando com as referências anteriores…'));

  controle.execucoes = 0;
  const comComando = criarArquivos();
  comComando[0].contents = new TextEncoder().encode(
    '\\documentclass{article}\\begin{document}Oi \\textbf{forte}\\end{document}');
  await contexto.compilar({ files: comComando, main: 'main.tex', id: 9 });
  assert.equal(controle.execucoes, 2, 'comando novo exige recompilação completa');
  assert.equal(mensagens.filter(m => m.pages).at(-1).id, 9);
});

test('worker cai para compilação completa quando a tentativa incremental falha', async () => {
  const controle = { escreverAux: true, aux: '/home/web_user/project_dir/main.aux', conteudoAux: 'v1' };
  const { contexto, mensagens } = criarWorkerComPipeline(controle);
  const criarArquivos = () => [{ path: 'main.tex',
    contents: new TextEncoder().encode('\\documentclass{article}\\begin{document}Oi\\end{document}') }];
  await contexto.compilar({ files: criarArquivos(), main: 'main.tex', id: 1 });
  controle.execucoes = 0;
  controle.conteudoAux = 'mudou';
  // O auxiliar muda em relação ao anterior, então a tentativa incremental é rejeitada.
  await contexto.compilar({ files: criarArquivos(), main: 'main.tex', id: 2 });
  assert.equal(controle.execucoes, 3, 'uma tentativa incremental + duas passagens completas');
  assert.equal(mensagens.filter(m => m.pages).at(-1).id, 2);
});

test('worker envia progresso estruturado das passagens e das etapas de apoio', async () => {
  const controle = {
    escreverAux: true,
    aux: '/home/web_user/project_dir/main.aux',
    conteudoAux: 'v1',
    usarBiber: true,
    usarIndice: true,
  };
  const { contexto, mensagens } = criarWorkerComPipeline(controle);
  const criarArquivos = () => [{ path: 'main.tex',
    contents: new TextEncoder().encode('\\documentclass{article}\\begin{document}Oi\\end{document}') }];
  await contexto.compilar({ files: criarArquivos(), main: 'main.tex', id: 31 });
  const estruturados = mensagens.map(m => m.progressoEstruturado).filter(Boolean);
  assert.equal(estruturados[0].etapa, 'preparacao');
  assert.equal(estruturados[0].fase, 'preparacao');
  assert.ok(estruturados.some(p => p.etapa === 'motor'));
  assert.ok(estruturados.some(p => p.etapa === 'compilacao'));
  assert.ok(estruturados.some(p => p.etapa === 'biber' && /Biber/.test(p.texto)));
  assert.ok(estruturados.some(p => p.etapa === 'indice' && /índice/.test(p.texto)));
  assert.ok(estruturados.some(p => p.etapa === 'captura'));
  assert.ok(estruturados.some(p => p.etapa === 'pos-processamento'));
  assert.ok(estruturados.some(p => p.etapa === 'finalizacao'));
  assert.ok(estruturados.every(p => typeof p.tempo === 'number' && p.tempo >= 0));
  const passagens = estruturados.filter(p => p.etapa === 'passagem');
  const ultima = passagens.at(-1);
  assert.deepEqual({
    etapa: ultima.etapa, fase: ultima.fase, texto: ultima.texto,
    passagem: ultima.passagem, limitePassagens: ultima.limitePassagens,
  }, {
    etapa: 'passagem', fase: 'compilacao', texto: 'Passagem 2 de até 4',
    passagem: 2, limitePassagens: 4,
  });
  assert.equal(mensagens.filter(m => m.progressoEstruturado?.etapa === 'passagem').at(-1).progresso,
    'Compondo as páginas · passagem 2');

  controle.usarBiber = false;
  controle.usarIndice = false;
  await contexto.compilar({ files: criarArquivos(), main: 'main.tex', id: 32 });
  const incremental = mensagens.filter(m => m.progressoEstruturado?.etapa === 'passagem' && m.id === 32).at(-1);
  assert.deepEqual({
    texto: incremental.progressoEstruturado.texto,
    passagem: incremental.progressoEstruturado.passagem,
    limitePassagens: incremental.progressoEstruturado.limitePassagens,
    legado: incremental.progresso,
  }, {
    texto: 'Recompilando com as referências anteriores…',
    passagem: 1,
    limitePassagens: 1,
    legado: 'Recompilando com as referências anteriores…',
  });
});
