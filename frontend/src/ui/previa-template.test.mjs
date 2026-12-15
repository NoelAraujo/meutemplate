import test from 'node:test';
import assert from 'node:assert/strict';
import { instalarDomFalso } from '../test-dom.mts';
import { catalogoPadrao } from '../perfis/documento.mts';
import { tipoPretextualDoPerfil } from '../perfis/pretextual-do-perfil.mts';

instalarDomFalso();
const { gerarPrevia } = await import('./previa-template.mts');

for (const perfil of catalogoPadrao) {
  test(`Prévia de ${perfil.nome}`, () => {
    const miolo = gerarPrevia(perfil, false);
    assert.ok(miolo.includes(`data-perfil-documento="${perfil.id}"`));
    for (const css of perfil.css) assert.ok(miolo.includes(`href="${css}"`));
    assert.match(miolo, /class="par"/);
    if (tipoPretextualDoPerfil(perfil.id)) {
      const capa = gerarPrevia(perfil, true);
      assert.match(capa, /class="pagina-pretextual /);
      assert.match(capa, /Áreas verdes|Urban green spaces/);
    } else {
      assert.equal(gerarPrevia(perfil, true), miolo);
    }
  });
}
