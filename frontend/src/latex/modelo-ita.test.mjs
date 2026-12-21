/** Trabalho na `ita.cls`: o importador reconhece o modelo e preenche as folhas pré-textuais. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { instalarDomFalso } from '../test-dom.mts';
import { parseLatex } from './parser.mts';
import { analisarProjetoLatex } from './projeto.mts';
import { blocosDoProjeto } from './blocos.mts';
import { criarZip } from './fixtures/corpus.mjs';

instalarDomFalso();
const { gerarTeX } = await import('../exportar.ts');
const { pacoteDoPerfil } = await import('../perfis/exportacao-latex.mts');

const PREAMBULO = String.raw`
\course{Engenharia Eletrônica}
\area{Sistemas}
\authorgender{fem}
\author{Ana}{Silva Reis}
\itaauthoraddress{Rua Um, 10}{12.228-460}{São José dos Campos--SP}
\title{Controle \textit{robusto} de antenas}
\advisorgender{fem }
\advisor{Prof$^\textnormal{a}$.~Dra.}{Bia Costa}{ITA}
%\coadvisor{Prof.~Dr.}{Comentado}{ITA}
\boss{Prof.~Dr.}{Caio Lima}
\bosscourse{Prof.~Dr.}{Davi Nunes}
\kwcip{Antenas}
\kwcip{Controle}
\examiner{Prof. Dr.}{Eva Prado}{}{ITA}
\date{11}{Junho}{2026}
\cdu{681.3}
`;
const CORPO = String.raw`
\maketitle
\begin{itathanks}
Primeiro.

Segundo.
\end{itathanks}
\thispagestyle{empty}
\ifhyperref\pdfbookmark[0]{\nameepigraphe}{epigrafe}\fi
\begin{flushright}
\begin{spacing}{1}
\mbox{}\vfill
{\sffamily\itshape
${'``'}Linha um,\\
linha dois.''\\}
--- \textsc{Isaac~Newton}
\end{spacing}
\end{flushright}
\begin{abstract}
\noindent
Resumo com \textit{software} e $x^2$ \cite{obra}.
\end{abstract}
\begin{englishabstract}Plain abstract.\end{englishabstract}
\listoffigures
\listofabbreviations
\begin{longtable}{ll}
PID & proporcional integral \\
\end{longtable}
\tableofcontents
\mainmatter
\chapter{Introdução}
Texto do capítulo.
\FRDitapalavrasautor{Antena; Controle}
\FRDitaresumo{Resumo de novo}
\FRDitaOpcoes{N}{R}
\itaFRD
`;
const documento = (opcoes, corpo = CORPO, preambulo = PREAMBULO) =>
  `\\documentclass[${opcoes}]{ita}${preambulo}\\begin{document}${corpo}\\end{document}\n`;
const importar = async (tex) => {
  const projeto = await analisarProjetoLatex(criarZip({ 'tese.tex': tex }));
  let n = 0;
  return { projeto, convertido: blocosDoProjeto(projeto, () => `b${n++}`) };
};

test('TG: os dados da folha de rosto vão para os campos do bloco pré-textual', () => {
  const { perfil, dados } = parseLatex(documento('tg')).modelo;
  assert.equal(perfil, 'tg-ita');
  assert.deepEqual(dados.autores, ['Ana Silva Reis']);
  assert.equal(dados.titulo, 'Controle robusto de antenas', 'a folha é texto puro: a ênfase viraria asterisco');
  assert.deepEqual([dados.curso, dados.ano, dados.dataAprovacao], ['Engenharia Eletrônica', '2026', '11 de Junho']);
  assert.deepEqual([dados.orientador, dados.orientadorGenero, dados.orientadorTitulacao], ['Bia Costa', 'feminino', 'doutor']);
  assert.equal('coorientador' in dados, false, 'o coorientador está comentado');
  assert.deepEqual([dados.enderecoAutor1, dados.localAutor1], ['Rua Um, 10', '12.228-460, São José dos Campos–SP']);
  assert.equal(dados.assuntosCip, '1. Antenas. 2. Controle.');
});

test('TG: resumo, agradecimentos, epígrafe, siglas e registro saem do corpo', () => {
  const { modelo: { dados }, blocos, citacoes } = parseLatex(documento('tg'));
  assert.equal(dados.resumo, 'Resumo com *software* e $x^2$ \\cite{obra}.', 'o itálico do resumo fica como *x*');
  assert.deepEqual(citacoes, ['obra'], 'a citação do resumo continua contando para a bibliografia');
  assert.equal(dados.abstract, 'Plain abstract.');
  assert.equal(dados.agradecimentos, 'Primeiro.\n\nSegundo.');
  assert.deepEqual([dados.temEpigrafe, dados.epigrafe, dados.autorEpigrafe],
    [true, '“Linha um,\nlinha dois.”', 'Isaac Newton']);
  assert.equal(dados.siglas, 'PID — proporcional integral');
  assert.deepEqual([dados.temDedicatoria, dados.temListaFiguras, dados.temListaTabelas], [false, undefined, false]);
  assert.deepEqual([dados.temFolhaRegistro, dados.palavrasChave], [true, 'Antena; Controle']);
  assert.equal(dados.registroSigilo, '( ) OSTENSIVO     ( X ) RESERVADO     ( ) SECRETO');
  assert.deepEqual(blocos.map((b) => b.titulo ?? b.texto), ['Introdução', 'Texto do capítulo.']);
});

test('pós-graduação: o grau da classe decide a natureza do trabalho', () => {
  const dados = (opcoes) => parseLatex(documento(opcoes)).modelo;
  assert.equal(dados('msc').perfil, 'tese-ita');
  assert.equal(dados('mscfem').dados.tipoTrabalho, 'Dissertação');
  assert.equal(dados('dsc, eng').dados.tipoTrabalho, 'Tese');
  assert.match(dados('dscfem').dados.natureza, /^Tese apresentada .* Doutor em Ciências .* Engenharia Eletrônica, Área de Sistemas\.$/u);
  assert.equal(dados('msc').dados.orientador, 'Profa. Dra. Bia Costa', 'a folha da tese só tem o campo do nome');
  assert.equal(dados('msc').dados.orientadorVinculo, 'Orientadora');
  assert.equal(dados('msc').dados.reitor, 'Prof. Dr. Caio Lima');
});

test('o bloco pré-textual abre o documento e o que não tem campo vira aviso', async () => {
  const { projeto, convertido } = await importar(documento('tg'));
  assert.equal(projeto.modelo.perfil, 'tg-ita');
  assert.deepEqual(convertido.blocks.map((b) => b.tipo), ['pretextuais-ita', 'capitulo', 'paragrafo']);
  assert.equal(convertido.blocks[0].dados.temGlossario, false, 'campos não lidos ficam com o padrão do catálogo');
  const aviso = convertido.avisos.find((a) => a.codigo === 'dado_sem_campo');
  assert.equal(aviso.trecho, 'banca: Eva Prado');
  assert.equal(aviso.linha, 12);
  assert.equal(convertido.blocks[0].dados.coordenador, 'Prof. Dr. Davi Nunes');
  assert.equal(convertido.blocks[0].dados.cdu, '681.3');
});

test('outra classe não é ITA, mesmo com os mesmos comandos', async () => {
  const { projeto, convertido } = await importar('\\documentclass{article}\\title{T}\\author{A}\\begin{document}\\begin{abstract}R\\end{abstract}\\end{document}');
  assert.equal(projeto.modelo, null);
  assert.deepEqual(convertido.blocks.map((b) => b.tipo), ['capitulo', 'paragrafo', 'paragrafo']);
});

test('resumo com figura não cabe no campo e fica no texto', () => {
  const { modelo, blocos } = parseLatex(documento('tg', '\\begin{abstract}Veja \\includegraphics{a.png}\\end{abstract}\\chapter{Um}'));
  assert.equal('resumo' in modelo.dados, false);
  assert.ok(blocos.some((b) => b.tipo === 'figura'));
});

for (const [opcoes, perfil] of [['tg', 'tg-ita'], ['msc', 'tese-ita']]) {
  test(`ida e volta: o .tex exportado em ${perfil} é reconhecido com os mesmos dados`, async () => {
    const { convertido } = await importar(documento(opcoes));
    const tex = gerarTeX({ blocks: convertido.blocks, estilo: { id: perfil } }, new Map(), pacoteDoPerfil(perfil));
    assert.match(tex, /\\itaauthoraddress\{Rua Um, 10\}\{12\.228-460\}\{São José dos Campos–SP\}/u);
    assert.doesNotMatch(tex, /\\listoftables/u, 'lista desligada não sai no PDF');
    const volta = parseLatex(tex);
    assert.equal(volta.modelo.perfil, perfil);
    const antes = convertido.blocks[0].dados;
    for (const campo of ['autores', 'titulo', 'curso', 'resumo', 'abstract', 'agradecimentos', 'epigrafe', 'autorEpigrafe', 'ano', 'dataAprovacao']) {
      assert.deepEqual(volta.modelo.dados[campo], antes[campo], campo);
    }
  });
}

test('importação restrita aceita ITA e recusa um artigo genérico sem desativar a leitura de blocos', () => {
  assert.equal(parseLatex(documento('tg'), '', true).modelo?.perfil, 'tg-ita');
  const artigo = '\\documentclass{article}\\begin{document}Texto.\\end{document}';
  assert.throws(() => parseLatex(artigo, '', true), /ITA e da UNIP/u);
  assert.equal(parseLatex(artigo).blocos.length, 1);
});
