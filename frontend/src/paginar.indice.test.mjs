// O ÍNDICE como elemento pós-textual (NBR 6034:2004 + NBR 14724:2024, Esquema 1:
// é o ÚLTIMO elemento). O autor escreve os termos e o editor acha as páginas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { instalarDomFalso, definirEscalaDeLinha } from './test-dom.mts';

// Mancha baixa: é o que faz a tabela comprida partir entre folhas e dar páginas
// consecutivas para a faixa do §6.12 a) sair de verdade.
instalarDomFalso({
  '--papel-w': '210mm', '--papel-h': '297mm', '--mancha-w': '160mm', '--mancha-h': '90mm',
  '--col-nota': '0mm', '--col-texto': '160mm', '--entrelinha': '20.7pt', '--nota-ent': '13.8pt',
});
definirEscalaDeLinha(1);
const { paginar, limparCacheDeMedidas } = await import('./paginar.ts');
const { blocks } = await import('./blocks/registry.ts');

const bloco = (id, tipo, dados) => ({ id, tipo, dados });

function documento({ termos = 'cupim\ntérmita, ver cupim\nzinco' } = {}) {
  return [
    bloco('c1', 'capitulo', { numero: '1', prefixo: '', titulo: 'Introdução' }),
    bloco('p1', 'paragrafo', { texto: 'O cupim ataca a madeira. O cupim volta sempre.' }),
    bloco('p2', 'paragrafo', { texto: 'A térmita também ataca.' }),
    bloco('idx', 'indice', { titulo: 'Índice de assunto', termos }),
  ];
}

const paginarDoc = (opcoes) => {
  limparCacheDeMedidas();
  return paginar({
    literal: false, nocite: false, estilo: { id: 'artbook', versao: 1 },
    blocks: documento(opcoes),
  }, blocks);
};

test('o índice é a última folha, com o título do autor e as entradas em ordem', () => {
  const r = paginarDoc({});
  const ultima = r.paginas[r.paginas.length - 1];
  assert.equal(ultima.capituloId, 'idx', 'o índice fecha o documento');
  assert.match(String(ultima.capitulo), /Índice de assunto/);
  const html = ultima.texto.itens.map((i) => i.f?.html ?? '').join('');
  const termos = [...html.matchAll(/indice-termo[^>]*>([^<]+)</g)].map((m) => m[1]);
  assert.deepEqual(termos, ['cupim', 'térmita', 'zinco'], 'ordem alfabética, sem acento e sem caixa');
});

test('cada cabeçalho recebe as páginas onde aparece; a folha do índice não conta', () => {
  const r = paginarDoc({});
  const ultima = r.paginas[r.paginas.length - 1];
  const html = ultima.texto.itens.map((i) => i.f?.html ?? '').join('');
  // "cupim" está na folha 1 (e na do índice, que fica de fora).
  assert.match(html, /data-indice-termo="cupim">1<\/b>|indice-paginas">1<\/b>/);
  assert.match(html, /indice-termo[^>]*>cupim<\/span>[\s\S]*?indice-paginas">1</);
  // "zinco" não aparece no texto: sai sem página nenhuma.
  assert.match(html, /indice-termo[^>]*>zinco<\/span>[\s\S]*?indice-paginas"><\/b>/);
});

test('a remissiva remete a outro cabeçalho, sem páginas', () => {
  const r = paginarDoc({});
  const html = r.paginas[r.paginas.length - 1].texto.itens.map((i) => i.f?.html ?? '').join('');
  assert.match(html, /indice-entrada indice-remissiva/);
  assert.match(html, /indice-remissiva-ligacao">ver</);
  assert.match(html, /indice-alvo">cupim</);
});

test('páginas consecutivas do mesmo termo saem em faixa, como no §6.12 a)', () => {
  // Dois capítulos: cada um abre folha nova, então o termo que aparece nos dois
  // sai "1-2" (a faixa do §6.12 a)), e não "1, 2".
  limparCacheDeMedidas();
  const r = paginar({
    literal: false, nocite: false, estilo: { id: 'artbook', versao: 1 },
    blocks: [
      bloco('c1', 'capitulo', { numero: '1', prefixo: '', titulo: 'Introdução' }),
      bloco('p1', 'paragrafo', { texto: 'O cupim aparece aqui.' }),
      bloco('c2', 'capitulo', { numero: '2', prefixo: '', titulo: 'Métodos' }),
      bloco('p2', 'paragrafo', { texto: 'E o cupim aparece de novo aqui.' }),
      bloco('idx', 'indice', { titulo: 'Índice', termos: 'cupim' }),
    ],
  }, blocks, { composicao: 'uma-coluna' });
  const html = r.paginas[r.paginas.length - 1].texto.itens.map((i) => i.f?.html ?? '').join('');
  const paginas = /indice-paginas">([^<]*)</.exec(html)?.[1] ?? '';
  assert.equal(paginas, '1-2', `esperava a faixa "1-2", veio ${JSON.stringify(paginas)}`);
});

test('sem termos escritos o índice sai vazio, e o bloco não inventa entrada', () => {
  const r = paginarDoc({ termos: '' });
  const html = r.paginas[r.paginas.length - 1].texto.itens.map((i) => i.f?.html ?? '').join('');
  assert.match(html, /indice-vazio/);
  assert.equal(/indice-entrada/.test(html), false);
});

test('o subcabeçalho sai com o nível no DOM e só acha as folhas do assunto — §6.7', () => {
  limparCacheDeMedidas();
  const r = paginar({
    literal: false, nocite: false, estilo: { id: 'artbook', versao: 1 },
    blocks: [
      bloco('c1', 'capitulo', { numero: '1', prefixo: '', titulo: 'Introdução' }),
      // A folha 1 fala do cupim E do combate; a folha 2 (capítulo novo) fala do
      // cupim mas NÃO do combate.
      bloco('p1', 'paragrafo', { texto: 'O cupim ataca; o combate ao cupim é caro.' }),
      bloco('c2', 'capitulo', { numero: '2', prefixo: '', titulo: 'Métodos' }),
      bloco('p2', 'paragrafo', { texto: 'O cupim volta no zinco, sem inseticida nenhum.' }),
      bloco('idx', 'indice', { titulo: 'Índice', termos: 'Cupim\n- Combate' }),
    ],
  }, blocks, { composicao: 'uma-coluna' });
  const html = r.paginas[r.paginas.length - 1].texto.itens.map((i) => i.f?.html ?? '').join('');
  // O nível vira classe: é o gancho do recuo progressivo.
  assert.match(html, /<li class="indice-entrada indice-nivel-1">/);
  assert.match(html, /indice-termo[^>]*>Combate<\/span>/);
  // O cabeçalho acha as duas folhas; o subcabeçalho, só a que traz o assunto.
  assert.match(html, /indice-termo[^>]*>Cupim<\/span>[\s\S]*?indice-paginas">1-2</);
  assert.match(html, /indice-termo[^>]*>Combate<\/span>[\s\S]*?indice-paginas">1</);
});

test('o índice que continua em outra folha repete o cabeçalho e diz "continuação" — §6.8', () => {
  limparCacheDeMedidas();
  const termos = Array.from({ length: 80 }, (_, i) => `Termo ${i + 1} assunto`).join('\n');
  const r = paginar({
    literal: false, nocite: false, estilo: { id: 'artbook', versao: 1 },
    blocks: [
      bloco('c1', 'capitulo', { numero: '1', prefixo: '', titulo: 'Introdução' }),
      bloco('p1', 'paragrafo', { texto: 'Texto qualquer.' }),
      bloco('idx', 'indice', { titulo: 'Índice de assunto', termos }),
    ],
  }, blocks, { composicao: 'uma-coluna' });
  // A folha DO ÍNDICE é a que carrega um pedaço dele. O `capituloId` não serve:
  // o paginador só o marca na folha de abertura do capítulo.
  const htmlDe = (p) => p.texto.itens.map((i) => i.f?.html ?? '').join('');
  const folhas = r.paginas.filter((p) => htmlDe(p).includes('data-id="idx"'));
  assert.ok(folhas.length > 1, `o índice de prova tinha de ocupar mais de uma folha (ocupou ${folhas.length})`);
  assert.equal(/indice-continuacao/.test(htmlDe(folhas[0])), false, 'a 1.ª folha é a do título: não se continua');
  for (const folha of folhas.slice(1)) {
    assert.match(htmlDe(folha), /<p class="indice-continuacao">Índice de assunto \(continuação\)<\/p>/);
  }
});
