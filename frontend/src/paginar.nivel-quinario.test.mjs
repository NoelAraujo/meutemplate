// O 5.º nível de seção — a "seção quinária" da NBR 6024:2012 §4.1 b): "a
// numeração progressiva vai no máximo até a seção quinária (5 níveis)".
//
// Os dois modelos oficiais usam os cinco níveis (o sumário do `4.Modelo_TG.pdf`
// e o da UNIFESP chegam a `3.2.1.2.1`), e o vão entre o 4.º e o 5.º é o MESMO:
// medido no `Template_2` da UNIFESP (p.24), 15,22 mm depois do título quinário
// contra 15,23 mm do quaternário.
import test from 'node:test';
import assert from 'node:assert/strict';
import { instalarDomFalso, definirEscalaDeLinha } from './test-dom.mts';

instalarDomFalso();
definirEscalaDeLinha(1);
const { paginar, limparCacheDeMedidas } = await import('./paginar.ts');
const { blocks } = await import('./blocks/registry.ts');
const { TIPO_BLOCO } = await import('./constants.ts');

const bloco = (id, tipo, dados) => ({ id, tipo, dados });

const documento = () => [
  bloco('c1', 'capitulo', { numero: '1', prefixo: '', titulo: 'Introdução' }),
  bloco('s1', 'secao', { titulo: 'Um' }),
  bloco('ss1', 'subsecao', { titulo: 'Um e um' }),
  bloco('sss1', 'subsubsecao', { titulo: 'Um, um e um' }),
  bloco('ssss1', 'subsubsubsecao', { titulo: 'Um, um, um e um' }),
  bloco('ssss2', 'subsubsubsecao', { titulo: 'O segundo quinário' }),
  bloco('p1', 'paragrafo', { texto: 'Texto.' }),
];

test('o 5.º nível é numerado em cinco partes, como a NBR 6024 manda', () => {
  limparCacheDeMedidas();
  const r = paginar({ literal: false, nocite: false, estilo: { id: 'artbook', versao: 1 }, blocks: documento() }, blocks);
  assert.ok(r.rotulos, 'a paginação devolve os rótulos');
  const numeros = r.numeros ?? r.rotulos?.numeros;
  assert.ok(numeros, 'a paginação devolve os números por bloco');
  assert.equal(numeros.get('ssss1'), '1.1.1.1.1');
  assert.equal(numeros.get('ssss2'), '1.1.1.1.2', 'o contador do 5.º nível é próprio');
});

test('o 5.º nível entra no sumário dos perfis acadêmicos (o TG do ITA para na subseção)', () => {
  for (const perfil of ['tg-ita', 'tcc-unip', 'tese-ita', 'tese-unifesp']) {
    limparCacheDeMedidas();
    const r = paginar({
      literal: false, nocite: false, estilo: { id: perfil, versao: 1 },
      blocks: [bloco('pre', `pretextuais-${perfil === 'tese-unifesp' ? 'unifesp' : perfil === 'tcc-unip' ? 'unip' : 'ita'}`, {
        autores: ['Nome'], titulo: 'Título', ano: '2026', cidade: 'São Paulo',
        temListaFiguras: false, temListaTabelas: false, temAbreviaturas: false, temDeclaracaoIA: false,
      }), ...documento()],
    }, blocks, { composicao: 'uma-coluna' });
    const sumario = r.paginas.find((p) => String(p.paginaEspecial?.id || '').startsWith('sumario'));
    assert.ok(sumario, `${perfil}: sumário gerado`);
    if (perfil === 'tg-ita') {
      // ita.cls: `tocdepth` = 3, o sumário não passa da subseção.
      assert.doesNotMatch(sumario.paginaEspecial.html, /1\.1\.1\.1\.1/, 'tg-ita: sem o 5.º nível');
      continue;
    }
    assert.match(sumario.paginaEspecial.html, /1\.1\.1\.1\.1/,
      `${perfil}: o indicativo quinário tem de aparecer no sumário`);
    assert.match(sumario.paginaEspecial.html, /Um, um, um e um/,
      `${perfil}: o título quinário tem de aparecer no sumário`);
  }
});

test('a seção quinária é um tipo do catálogo, com o título obrigatório', () => {
  assert.equal(TIPO_BLOCO.SUBSUBSUBSECAO, 'subsubsubsecao');
  assert.ok(blocks.subsubsubsecao, 'o bloco está registrado');
  assert.deepEqual(blocks.subsubsubsecao.defaults, { titulo: 'Nova subsubsubseção' });
});
