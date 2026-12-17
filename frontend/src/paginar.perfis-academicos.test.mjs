// Os DOIS templates da USP (IFSC, português e inglês) — e a regra que impede um
// perfil acadêmico novo de ficar de fora das listas que o paginador usa.
//
// O que este arquivo prova:
//   1. os dois perfis existem no catálogo, compartilham o CSS e são `uma-coluna`;
//   2. todo perfil de composição `uma-coluna` com bloco pré-textual está em
//      `PERFIS_ACADEMICOS` — sem isso a página de REFERÊNCIAS de uma tese da USP
//      só sairia se houvesse citação no texto (o `montarCapitulos` pergunta
//      `academico && posTextuaisAtivas`);
//   3. as medidas da USP estão DECLARADAS no CSS, com o número que saiu do
//      exemplo oficial compilado — a mancha espelhada (anverso 30/20, verso
//      20/30), o corpo a 12 pt com entrelinha de 1,5, o recuo de 1,3 cm e o
//      fólio no alto à direita a 18,48 mm;
//   4. as fontes que o CSS pede existem em `frontend/fonts/`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// O DOM falso vem ANTES dos imports: o `capitulos.ts` alcança o registry, que
// alcança o MathLive, e o MathLive pede `HTMLElement` na avaliação.
const { instalarDomFalso } = await import('./test-dom.mts');
instalarDomFalso({
  '--papel-w': '210mm', '--papel-h': '297mm', '--mancha-w': '160mm', '--mancha-h': '247mm',
  '--col-nota': '0mm', '--col-texto': '160mm', '--entrelinha': '17.9327pt', '--nota-ent': '11.9552pt',
});
const { perfisBase, catalogoPadrao } = await import('./perfis/documento.mts');
const { tipoPretextualDoPerfil } = await import('./perfis/pretextual-do-perfil.mts');
const { PERFIS_ACADEMICOS } = await import('./paginar/capitulos.ts');

const raiz = fileURLToPath(new URL('..', import.meta.url));
const ler = (caminho) => readFileSync(new URL(caminho, `file://${raiz}/`), 'utf8');

const USP = ['usp-ifsc', 'usp-ifsc-en'];

test('os dois templates da USP estão no catálogo, um por língua', () => {
  for (const id of USP) {
    const perfil = catalogoPadrao.find((p) => p.id === id);
    assert.ok(perfil, `o perfil ${id} tem de estar no catálogo`);
    assert.equal(perfil.grupo, 'USP', 'os dois ficam no grupo USP');
    assert.equal(perfil.composicao, 'uma-coluna');
    assert.deepEqual([...perfil.css], ['css/academico.css', 'css/usp-ifsc.css'],
      'os dois compartilham o MESMO CSS: o layout é o mesmo, muda a língua');
  }
  const nomes = USP.map((id) => catalogoPadrao.find((p) => p.id === id)?.nome);
  assert.match(nomes[0], /português/, 'o primeiro é o modelo em português');
  assert.match(nomes[1], /inglês/, 'o segundo é o modelo em inglês');
});

test('todo perfil `uma-coluna` com pré-textual é acadêmico no paginador', () => {
  // O Artbook é editorial (duas colunas) e por isso NÃO entra; as páginas
  // limpas e o Nuwell-Report são uma coluna mas NÃO são trabalho acadêmico: sem
  // pré-textuais, as Referências saem só quando há citação — e, na lista, o
  // índice deles nunca sairia (`posTextuaisAtivas` exige o bloco pré-textual).
  const academicos = perfisBase
    .filter((p) => p.composicao === 'uma-coluna' && tipoPretextualDoPerfil(p.id))
    .map((p) => p.id);
  assert.ok(academicos.length >= 6, `esperava os seis perfis acadêmicos, veio ${academicos.length}`);
  for (const id of academicos) {
    assert.ok(PERFIS_ACADEMICOS.includes(id),
      `o perfil ${id} é uma-coluna e ficou de fora de PERFIS_ACADEMICOS: a Referências dele não sairia sem citação`);
  }
  for (const id of ['artbook', 'pagina-limpa', 'nuwell-report']) {
    assert.equal(PERFIS_ACADEMICOS.includes(id), false, `${id} não é trabalho acadêmico`);
  }
});

test('notas acadêmicas usam algarismo sobrescrito sem badge circular do Artbook', () => {
  const css = ler('css/academico.css');
  assert.match(css, /\.fnmark,[\s\S]*?\.rodape \.badge\s*\{[\s\S]*?vertical-align:\s*super/u);
  assert.match(css, /\.rodape \.badge\s*\{[\s\S]*?border-radius:\s*0;[\s\S]*?background:\s*transparent/u);
});

test('as medidas da USP estão no CSS, com o número medido no exemplo oficial', () => {
  const css = ler('css/usp-ifsc.css');
  // Margem interna de 3 cm no anverso e no verso ela passa para a direita.
  assert.match(css, /--m-lat:\s*30mm/, 'anverso: interna de 3 cm à esquerda');
  assert.match(css, /--m-lat-verso:\s*20mm/, 'verso: a interna passa para a direita');
  assert.match(css, /\[data-paridade="par"\]\s*\.mancha/, 'a mancha espelha pela paridade da folha');
  assert.match(css, /--mancha-w:\s*160mm/, 'a mancha tem 160 mm nas duas paridades');
  // Corpo 12 pt com entrelinha de 1,5 (18 pt) e recuo de parágrafo de 1,3 cm.
  assert.match(css, /--corpo:\s*11\.9552pt/, '12 pt de TeX');
  assert.match(css, /--entrelinha:\s*17\.9327pt/, 'entrelinha de 1,5 = 18 pt de TeX');
  assert.match(css, /--usp-indent:\s*13mm/, 'recuo de parágrafo de 1,3 cm (o .tex)');
  assert.match(css, /--usp-parskip:\s*5\.6693pt/, 'parskip de 0,2 cm (o .tex)');
  // Fólio no alto à direita, 10,91 pt, a 18,48 mm do topo.
  assert.match(css, /--folio-topo:\s*18\.48mm/, 'medido no exemplo oficial');
  assert.match(css, /--usp-folio:\s*10\.9091pt/, 'o `\\small` do abntex2');
  // O título é a SANS do Latin Modern, em caixa alta e a 12 pt em todos os níveis.
  assert.match(css, /--usp-font-titulo:\s*'Latin Modern Sans'/, 'os títulos são LMSans');
  assert.match(css, /text-transform:\s*uppercase/, '`chapter=TITLE` da classe');
});

test('as fontes que o CSS da USP pede estão versionadas', () => {
  const css = ler('css/usp-ifsc.css');
  const arquivos = [...css.matchAll(/url\('\.\.\/fonts\/([^']+)'\)/g)].map((m) => m[1]);
  assert.ok(arquivos.length >= 6, `esperava as seis faces, veio ${arquivos.length}`);
  for (const arquivo of arquivos) {
    assert.ok(existsSync(`${raiz}/fonts/${arquivo}`), `falta a fonte ${arquivo}`);
  }
  // As duas famílias: o corpo em Latin Modern Roman e o título em Latin Modern Sans.
  assert.ok(arquivos.some((a) => a.startsWith('lmroman12')), 'falta o corpo (LMRoman12)');
  assert.ok(arquivos.some((a) => a.startsWith('lmsans10-bold')), 'falta o título (LMSans10-Bold)');
});
