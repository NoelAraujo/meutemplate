// Regressão: $$ (display) não pode aparecer em texto corrido dos exemplos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exemploRadar } from '../exemplo.ts';
import { proibirDisplayNoTexto } from './montar.ts';

test('proibirDisplayNoTexto rejeita $$ e aceita $…$', () => {
  assert.equal(proibirDisplayNoTexto('a equação $k=2\\pi/\\lambda$ na frase', 't'), 'a equação $k=2\\pi/\\lambda$ na frase');
  assert.throws(() => proibirDisplayNoTexto('a $$k=1$$ frase', 'par()'), /não use \$\$/);
});

test('exemploRadar reparte o LaTeX em pastas que sobrevivem no documento', () => {
  const doc = exemploRadar();
  assert.ok(doc.blocks.every((bloco) => typeof bloco.arquivo === 'string' && !bloco.arquivo.includes('..')));
  assert.deepEqual(doc.extrasCabecalho.latexPastas, ['pretextuais', 'capitulos', 'figuras']);
});

test('exemploRadar não tem $$ em campos de texto corrido', () => {
  const doc = exemploRadar();
  const campos = ['texto', 'itens', 'titulo', 'corpo', 'legenda', 'resumo', 'abstract', 'glossario', 'dedicatoria', 'agradecimentos', 'epigrafe', 'conteudoApendice', 'conteudoAnexo'];
  for (const bloco of doc.blocks) {
    for (const campo of campos) {
      const v = bloco.dados?.[campo];
      if (typeof v === 'string') {
        assert.ok(!v.includes('$$'), `bloco ${bloco.id}.${campo} tem $$: ${v.slice(0, 80)}`);
      }
    }
  }
});
