// LaTeX das lacunas e das caixas de resposta das atividades (Tarefa L).
// Prova: o `.tex` por caso, aluno × professor, o legado byte a byte, o pacote
// copiado/compilado e o PDF de verdade com o artbook.cls.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { instalarDomFalso } from './test-dom.mts';

instalarDomFalso();

const { escaparLaTeX, paraLaTeX } = await import('./inline.ts');
const { blocks } = await import('./blocks/registry.ts');
const { gerarTeX } = await import('./exportar.ts');
const { pacoteDoPerfil, perfisComPacote } = await import('./perfis/exportacao-latex.mts');

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const def = blocks['espaco-resposta'];
const tabela = blocks['tabela'];
const paragrafo = blocks['paragrafo'];
const lista = blocks['lista'];
const figura = blocks['figura'];

const material = (versao) => ({
  versao,
  ocultosNoAluno: ['dica', 'resolucao', 'orientacao'],
});

// --- paraLaTeX: macros das lacunas -------------------------------------------

test('paraLaTeX emite as macros das lacunas; a resposta passa por escaparLaTeX', () => {
  assert.equal(paraLaTeX('A {{água}} sobe'), 'A \\mtoLacuna{água}{1}{30mm} sobe');
  assert.equal(paraLaTeX('A {{água|40}} sobe'), 'A \\mtoLacuna{água}{1}{40mm} sobe');
  assert.equal(paraLaTeX('A {{água|letras}} sobe'), 'A \\mtoLacunaLetras{água}{1} sobe');
  assert.equal(paraLaTeX('{{um}} e {{dois|30}}'),
    '\\mtoLacuna{um}{1}{30mm} e \\mtoLacuna{dois}{2}{30mm}');
  // `%`, `&`, `_`, `{` e `}` não podem quebrar o argumento da macro.
  assert.equal(paraLaTeX('{{50% de & água_morna}}'),
    '\\mtoLacuna{50\\% de \\& água\\_morna}{1}{30mm}');
  assert.equal(paraLaTeX('{{a{b}c}}'), '\\mtoLacuna{a\\{b\\}c}{1}{30mm}');
  assert.equal(paraLaTeX('{{a\\b}}'), '\\mtoLacuna{a\\textbackslash{}b}{1}{30mm}');
  // Fora da lacuna, o `.tex` das marcas continua o mesmo.
  assert.equal(paraLaTeX('**forte**'), '\\textbf{forte}');
});

test('gabarito: aluno envolve a lacuna em \\mtoGabaritoNao; professor usa o padrão', () => {
  assert.equal(paraLaTeX('A {{água}} sobe', escaparLaTeX, { gabarito: false }),
    'A {\\mtoGabaritoNao\\mtoLacuna{água}{1}{30mm}} sobe');
  assert.equal(paraLaTeX('A {{água|letras}} sobe', escaparLaTeX, { gabarito: false }),
    'A {\\mtoGabaritoNao\\mtoLacunaLetras{água}{1}} sobe');
  assert.equal(paraLaTeX('A {{água}} sobe', escaparLaTeX, { gabarito: true }),
    'A \\mtoLacuna{água}{1}{30mm} sobe');
  // A opção desce para a nota de rodapé (o miolo é reescaneado por paraLaTeX).
  assert.equal(paraLaTeX('~Veja {{água}}~', escaparLaTeX, { gabarito: false }),
    '\\footnote{Veja {\\mtoGabaritoNao\\mtoLacuna{água}{1}{30mm}}}');
});

// --- espaço de resposta -----------------------------------------------------

test('legado: bloco sem campos novos continua gerando EXATAMENTE o .tex de antes', () => {
  assert.equal(def.toTeX({ id: 'r', dados: { rotulo: 'Resposta', linhas: '4' } }),
    '\\par\\noindent{\\small Resposta}\\par\n\\vspace{3mm}\n'
    + '\\vspace{6mm}\\noindent\\rule{\\linewidth}{0.4pt}\\par\n'
    + '\\vspace{6mm}\\noindent\\rule{\\linewidth}{0.4pt}\\par\n'
    + '\\vspace{6mm}\\noindent\\rule{\\linewidth}{0.4pt}\\par\n'
    + '\\vspace{6mm}\\noindent\\rule{\\linewidth}{0.4pt}\\par');

  assert.equal(def.toTeX({ id: 'r', dados: { rotulo: '', linhas: '2', estilo: 'caixa' } }),
    '\\par\\noindent\\noindent\\fbox{\\parbox[t][18mm][t]{.98\\linewidth}{\\small\\strut }}\\par');

  assert.equal(def.toTeX({ id: 'r', dados: { rotulo: '', linhas: '3', estilo: 'quadriculado' } }),
    '\\par\\noindent\\noindent\\begin{tabular*}{\\linewidth}'
    + '{@{\\extracolsep{\\fill}}|c|c|c|c|c|c|c|c|c|c|c|c|c|c|c|c|c|c|c|c|}\\hline\n'
    + '\\rule{0pt}{9mm} & & & & & & & & & & & & & & & & & & & \\\\ \\hline\n'
    + '\\rule{0pt}{9mm} & & & & & & & & & & & & & & & & & & & \\\\ \\hline\n'
    + '\\rule{0pt}{9mm} & & & & & & & & & & & & & & & & & & & \\\\ \\hline\n'
    + '\\end{tabular*}\\par');
});

test('legado: gabarito do professor e do aluno (comentado) também ficam iguais ao de antes', () => {
  const b = { id: 'r', dados: { rotulo: '', linhas: '2', resposta: 'Linha **forte**\n\nLinha dois' } };
  const prof = def.toTeX(b, { material: material('professor') });
  assert.equal(prof,
    '\\par\\noindent\\par\\dimen0=\\prevdepth\\nointerlineskip\\vbox to 0pt'
    + '{\\hsize=\\linewidth\\parindent=0pt\\small Linha \\textbf{forte}\\par Linha dois\\vss}'
    + '\\prevdepth=\\dimen0\\relax\n\\vspace{3mm}\n'
    + '\\vspace{6mm}\\noindent\\rule{\\linewidth}{0.4pt}\\par\n'
    + '\\vspace{6mm}\\noindent\\rule{\\linewidth}{0.4pt}\\par');
  const aluno = def.toTeX(b, { material: material('aluno') });
  assert.equal(aluno,
    '% Gabarito, fora desta versão:\n% Linha **forte**\n% \n% Linha dois\n'
    + '\\par\\noindent\\vspace{3mm}\n'
    + '\\vspace{6mm}\\noindent\\rule{\\linewidth}{0.4pt}\\par\n'
    + '\\vspace{6mm}\\noindent\\rule{\\linewidth}{0.4pt}\\par');
});

test('campos novos: rótulo flutuante, altura em mm, papel, desenho e par lado a lado', () => {
  const prof = { material: material('professor') };
  assert.match(def.toTeX({ id: 'r', dados: { rotulo: 'Cálculo', linhas: '3', rotuloFlutuante: true } }, prof),
    /\\mtoRespostaCaixa\{\\linewidth\}\{27mm\}\{3\}\{linhas\}\{s\}\{Cálculo\}\{\}/u);

  assert.match(def.toTeX({ id: 'r', dados: { rotulo: '', linhas: '3', alturaMm: 60, papel: 'branco' } }, prof),
    /\\mtoRespostaCaixa\{\\linewidth\}\{60mm\}\{3\}\{caixa\}\{n\}\{\}\{\}/u);

  // `papel` vence `estilo` (branco vira caixa, pautado vira linhas).
  assert.match(def.toTeX({ id: 'r', dados: { rotulo: '', linhas: '3', estilo: 'caixa', papel: 'pautado' } }, prof),
    /\\mtoRespostaCaixa\{\\linewidth\}\{27mm\}\{3\}\{linhas\}\{n\}/u);
  assert.match(def.toTeX({ id: 'r', dados: { rotulo: '', linhas: '3', estilo: 'linhas', papel: 'quadriculado' } }, prof),
    /\\mtoRespostaCaixa\{\\linewidth\}\{27mm\}\{3\}\{quadriculado\}\{n\}/u);

  // Desenho é caixa em branco (60 mm por padrão), mesmo com papel explícito.
  const desenho = def.toTeX({ id: 'r', dados: { rotulo: '', linhas: '4', desenho: true, papel: 'pautado' } }, prof);
  assert.match(desenho, /\\mtoRespostaCaixa\{\\linewidth\}\{60mm\}\{4\}\{caixa\}\{n\}/u);
  assert.match(def.toTeX({ id: 'r', dados: { rotulo: '', linhas: '4', desenho: true, alturaMm: 90 } }, prof),
    /\\mtoRespostaCaixa\{\\linewidth\}\{90mm\}\{4\}\{caixa\}/u);

  // Gabarito dentro da caixa com formatação inline e escape.
  assert.match(def.toTeX({ id: 'r', dados: { rotulo: '', linhas: '2', rotuloFlutuante: true, resposta: '6 = **3** & 2' } }, prof),
    /\{6 = \\textbf\{3\} \\& 2\}/u);

  // Lado a lado: duas caixas, cada uma com seu rótulo e gabarito.
  const duplo = { id: 'r', dados: {
    rotulo: 'A', linhas: '3', lado: 'sim', rotuloLado: 'B',
    resposta: 'gab A', respostaLado: 'gab B',
  } };
  const duploProf = def.toTeX(duplo, prof);
  assert.equal((duploProf.match(/\\mtoRespostaCaixa\{\.48\\linewidth\}/gu) ?? []).length, 2);
  assert.match(duploProf, /\\mtoRespostaCaixa\{\.48\\linewidth\}\{27mm\}\{3\}\{linhas\}\{n\}\{A\}\{gab A\}\\hfill/u);
  assert.match(duploProf, /\\mtoRespostaCaixa\{\.48\\linewidth\}\{27mm\}\{3\}\{linhas\}\{n\}\{B\}\{gab B\}\\par/u);

  const duploAluno = def.toTeX(duplo, { material: material('aluno') });
  assert.match(duploAluno, /^% Gabarito, fora desta versão:\n% gab A\n/u);
  assert.match(duploAluno, /% Gabarito, fora desta versão:\n% gab B\n/u);
  assert.match(duploAluno, /\{A\}\{\}\\hfill\\mtoRespostaCaixa\{\.48\\linewidth\}\{27mm\}\{3\}\{linhas\}\{n\}\{B\}\{\}\\par/u);
});

test('tabela: a célula com lacuna segue o material (professor mostra, aluno fica em branco)', () => {
  const bloco = { id: 't1', dados: {
    legenda: 'Dados', credito: '', etiqueta: '', listrada: false,
    tabela: { linhas: [['Pergunta', 'Resposta'], ['A água', '{{evaporação}}']] },
  } };
  const prof = tabela.toTeX(bloco, { material: material('professor') });
  assert.match(prof, /\\mtoLacuna\{evaporação\}\{1\}\{30mm\}/u);
  const aluno = tabela.toTeX(bloco, { material: material('aluno') });
  assert.match(aluno, /\{\\mtoGabaritoNao\\mtoLacuna\{evaporação\}\{1\}\{30mm\}\}/u);
  // Célula sem lacuna não recebe os comandos.
  const sem = tabela.toTeX({ id: 't2', dados: { ...bloco.dados, tabela: { linhas: [['A', 'B']] } } },
    { material: material('aluno') });
  assert.doesNotMatch(sem, /\\mtoLacuna/u);
});

test('parágrafo, lista e legenda também passam o gabarito do material', () => {
  const texto = 'A {{água}} sobe.';
  const aluno = { material: material('aluno') };
  const professor = { material: material('professor') };

  assert.match(paragrafo.toTeX({ dados: { texto } }, professor), /\\mtoLacuna\{água\}\{1\}\{30mm\}/u);
  assert.match(paragrafo.toTeX({ dados: { texto } }, aluno), /\{\\mtoGabaritoNao\\mtoLacuna\{água\}\{1\}\{30mm\}\}/u);

  const item = lista.toTeX({ dados: { itens: 'A {{água}} sobe.' } }, aluno);
  assert.match(item, /\\item A \{\\mtoGabaritoNao\\mtoLacuna\{água\}\{1\}\{30mm\}\} sobe\./u);

  const fig = figura.toTeX({ dados: { legenda: 'Veja {{água}}', imagem: '' } }, aluno);
  assert.match(fig, /Veja \{\\mtoGabaritoNao\\mtoLacuna\{água\}\{1\}\{30mm\}\}/u);
  const figProf = figura.toTeX({ dados: { legenda: 'Veja {{água}}', imagem: '' } }, professor);
  assert.match(figProf, /Veja \\mtoLacuna\{água\}\{1\}\{30mm\}/u);
});

// --- pacote, preâmbulo e manifesto ------------------------------------------

test('artbook.cls e o adaptador limpo carregam atividade-lacunas', () => {
  assert.match(readFileSync(path.join(RAIZ, 'referencia/artbook.cls'), 'utf8'),
    /\\RequirePackage\{atividade-lacunas\}/u);
  assert.match(readFileSync(path.join(RAIZ, 'referencia/adaptadores/meutemplate-limpo.sty'), 'utf8'),
    /\\RequirePackage\{atividade-lacunas\}/u);
});

test('o pacote atividade-lacunas.sty vai junto em TODOS os perfis (como o backend copia)', () => {
  const manifesto = JSON.parse(readFileSync(path.join(RAIZ, 'frontend/exportacao-latex.json'), 'utf8'));
  for (const id of perfisComPacote()) {
    const bruto = manifesto.perfis[id];
    const origem = bruto.arquivosDeClasse || {};
    const pasta = path.join(RAIZ, origem.pasta);
    const arquivos = [];
    if (origem.todos) {
      arquivos.push(...readdirSync(pasta));
      // `todos` é recursivo no backend; para o pacote compartilhado interessa
      // que ele esteja na raiz da pasta da classe.
    }
    for (const nome of origem.arquivos || []) arquivos.push(path.basename(nome));
    for (const nome of bruto.adaptadores || []) {
      const caminho = path.join(RAIZ, 'referencia/adaptadores', `${nome}.sty`);
      if (existsSync(caminho)) arquivos.push(path.basename(caminho));
    }
    assert.ok(arquivos.includes('atividade-lacunas.sty'), `${id}: falta atividade-lacunas.sty no pacote (${arquivos})`);
    // O `../atividade-lacunas` do manifesto é só para o backend copiar o
    // arquivo; não pode vazar como `\usepackage` quebrado no preâmbulo.
    const pacote = pacoteDoPerfil(id);
    for (const adaptador of pacote.adaptadores) {
      assert.ok(!adaptador.startsWith('../'), `${id}: adaptador inválido ${adaptador}`);
    }
  }
});

test('o preâmbulo carrega atividade-lacunas só quando o documento usa atividade', () => {
  const bloco = { id: 'p', tipo: 'paragrafo', dados: { texto: 'A {{água}} sobe.' } };
  const com = gerarTeX({ blocks: [bloco] }, new Map(), pacoteDoPerfil('usp-ifsc'));
  assert.match(com, /^\\usepackage\{atividade-lacunas\}$/mu);
  assert.ok(com.includes('\\mtoLacuna{água}{1}{30mm}'));
  const sem = gerarTeX({ blocks: [{ id: 'p', tipo: 'paragrafo', dados: { texto: 'Sem lacuna.' } }] },
    new Map(), pacoteDoPerfil('artbook'));
  assert.doesNotMatch(sem, /usepackage\{atividade-lacunas\}/u);
});

// --- compilação real ---------------------------------------------------------

const temPdfLatex = spawnSync('pdflatex', ['--version'], { encoding: 'utf8' }).status === 0;

test('o .tex gerado por gerarTeX compila com o artbook.cls nas versões aluno e professor', {
  skip: !temPdfLatex && 'pdflatex ausente',
}, () => {
  const documento = (versao) => ({
    blocks: [
      { id: 'c1', tipo: 'capitulo', dados: { numero: '1', prefixo: '', titulo: 'Atividade' } },
      { id: 'p1', tipo: 'paragrafo', dados: {
        texto: 'A água {{evaporação}} sobe e vira {{nuvem|letras}}; o gelo {{derrete|40}} depois.',
      } },
      { id: 'r1', tipo: 'espaco-resposta', dados: {
        rotulo: 'Cálculo', linhas: '3', rotuloFlutuante: true, alturaMm: 40, papel: 'pautado',
        resposta: '6 = **3** x 2', lado: 'sim', rotuloLado: 'Desenho', respostaLado: 'rascunho',
      } },
      { id: 'r2', tipo: 'espaco-resposta', dados: { rotulo: '', linhas: '3', desenho: true } },
      { id: 'r3', tipo: 'espaco-resposta', dados: { rotulo: '', linhas: '3', papel: 'quadriculado' } },
      { id: 't1', tipo: 'tabela', dados: {
        legenda: 'Tabela com {{gelo}}', credito: '', etiqueta: '', listrada: false,
        tabela: { linhas: [['Pergunta', 'Resposta'], ['A água', '{{evaporação}}']] },
      } },
    ],
    metadadosAcademicos: { material: material(versao) },
  });
  const pasta = mkdtempSync(path.join(tmpdir(), 'mto-atividade-tex-'));
  try {
    copyFileSync(path.join(RAIZ, 'referencia/artbook.cls'), path.join(pasta, 'artbook.cls'));
    copyFileSync(path.join(RAIZ, 'referencia/atividade-lacunas.sty'), path.join(pasta, 'atividade-lacunas.sty'));
    copyFileSync(path.join(RAIZ, 'referencia/atividade-folha.sty'), path.join(pasta, 'atividade-folha.sty'));
    for (const versao of ['professor', 'aluno']) {
      writeFileSync(path.join(pasta, `capitulo-${versao}.tex`),
        gerarTeX(documento(versao), new Map([['c1', '1']])), 'utf8');
      const feito = spawnSync('pdflatex', ['-interaction=nonstopmode', `capitulo-${versao}.tex`], {
        cwd: pasta, encoding: 'utf8', timeout: 60000, input: '',
      });
      const saida = `${feito.stdout || ''}\n${feito.stderr || ''}`;
      const erros = saida.split('\n').filter((linha) => linha.startsWith('!'));
      assert.equal(erros.length, 0, `${versao}: ${erros.slice(0, 4).join(' | ')}\n${saida.slice(-1500)}`);
      assert.equal(feito.status, 0, `${versao}: pdflatex saiu ${feito.status}\n${saida.slice(-1500)}`);
      assert.ok(existsSync(path.join(pasta, `capitulo-${versao}.pdf`)), `${versao}: sem PDF`);
    }
  } finally {
    rmSync(pasta, { recursive: true, force: true });
  }
});
