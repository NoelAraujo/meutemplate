import assert from 'node:assert/strict';
import test from 'node:test';
import { pretextuaisGerados } from './pretextuais-gerados.mts';
import { htmlDasFolhasLatex } from '../paginar/folhas-latex.ts';

const fonte = String.raw`% \listoffigures
\maketitle
\tableofcontents
\listoffigures
\listoftables
\caption{Mesma legenda}
\begin{verbatim}
\listoffigures
\end{verbatim}`;
const arquivo = { id: 'arquivo', tipo: 'arquivo', dados: { caminho: 'cap/inicio.tex', texto: fonte } };
const linha = (id, texto, nome, numero) => ({
  id, tipo: 'paragrafo', dados: { texto, posLatex: {
    x: 72, y: 120, width: 120, size: 10, pagina: 0, fonte: [nome, numero, numero],
  } },
});
const blocos = [
  arquivo, linha('capa', 'Meu título', './cap/inicio.tex', 2),
  linha('sumario', 'Introdução', './main.toc', 1),
  linha('titulo', 'List of Figures', './cap/inicio.tex', 6),
  linha('entrada', 'Mesma legenda', './main.lof', 1),
  linha('tabela', 'Dados', './main.lot', 2),
  linha('legenda', 'Mesma legenda', './cap/inicio.tex', 6),
];

test('a cópia aponta para o comando do arquivo incluído, sem capturar a legenda original', () => {
  const gerados = pretextuaisGerados(blocos);
  for (const [id, nome] of Object.entries({
    capa: 'maketitle', sumario: 'tableofcontents', titulo: 'listoffigures',
    entrada: 'listoffigures', tabela: 'listoftables',
  })) {
    const trecho = gerados.get(id);
    assert.equal(trecho.arquivo, 'cap/inicio.tex');
    assert.equal(fonte.slice(trecho.de, trecho.ate), '\\' + nome);
  }
  assert.equal(gerados.has('legenda'), false);
  assert.equal(gerados.get('entrada').linha, 4);
});

test('o HTML protege os gerados e mantém a legenda editável na mesma página', () => {
  const [html] = htmlDasFolhasLatex(blocos, 1, '', { contadorNotas: { prox: 0 } }, { paragrafo: { label: 'Parágrafo' } });
  assert.match(html, /data-id="entrada"[^>]*data-gerado-latex contenteditable="false"/u);
  assert.match(html, /data-id="legenda"[^>]*data-campo="texto" contenteditable="true"/u);
  assert.equal(html.match(/data-gerado-latex/gu).length, 5);
});

test('duas chamadas possíveis não autorizam apontar para uma legenda por aproximação', () => {
  const outra = { ...arquivo, dados: { ...arquivo.dados, caminho: 'outro.tex' } };
  assert.equal(pretextuaisGerados([arquivo, outra, blocos[4]]).get('entrada'), null);
});

test('listas personalizadas na mesma página usam as declarações do pacote, inclusive com extensão arbitrária', () => {
  const pacote = String.raw`\newcommand{\mapas}{\section*{Mapas}\@starttoc{xyz}}
\newlistof{quadro}{loq}{Quadros}
\newfloat{grafico}{htp}{logr}
\DeclareFloatingEnvironment[fileext=los]{schema}
\DeclareNewTOC{lod}
% \newlistof{falso}{falso}{Ignorar}`;
  const chamadas = {
    xyz: '\\mapas', loq: '\\listofquadro', logr: '\\listof{grafico}{Gráficos}',
    los: '\\listofschemas', lod: '\\listoflod', lol: '\\listoflistings',
    acr: '\\printglossary[type=acronym]', nls: '\\printnomenclature',
  };
  const texto = Object.values(chamadas).join('\n');
  const gerados = pretextuaisGerados([
    { ...arquivo, dados: { caminho: 'main.tex', texto } },
    { ...arquivo, dados: { caminho: 'local.sty', texto: pacote } },
    ...Object.keys(chamadas).flatMap((ext, i) => [
      linha('titulo-' + ext, 'Título', './main.tex', i + 1),
      linha(ext, 'Entrada', './main.' + ext, 1),
    ]),
    linha('normal', 'Original', './main.falso', 1),
  ]);
  assert.equal(gerados.has('normal'), false);
  for (const [ext, chamada] of Object.entries(chamadas)) {
    const trecho = gerados.get(ext);
    assert.deepEqual(gerados.get('titulo-' + ext), trecho);
    assert.equal(texto.slice(trecho.de, trecho.ate), chamada);
  }
});

test('uma definição no preâmbulo não conta como chamada da lista', () => {
  const texto = String.raw`\newcommand{\listadequadros}{\@starttoc{loq}}
\begin{document}
\listadequadros`;
  const gerados = pretextuaisGerados([
    { ...arquivo, dados: { caminho: 'main.tex', texto } },
    linha('quadro', 'Quadro', './main.loq', 1),
  ]);
  assert.equal(gerados.get('quadro').linha, 3);
});
