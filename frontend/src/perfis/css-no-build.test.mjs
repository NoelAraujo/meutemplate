import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { catalogoPadrao } from './documento.mts';

// O perfil cita o caminho do fonte (`css/x.css`), que só existe no servidor de
// desenvolvimento. No build o arquivo tem hash no nome, e quem sabe a URL é o
// editorCompleto.ts: CSS fora da lista dele dá 404 e o documento não abre.
test('todo CSS de perfil tem a URL do build registrada no editor', () => {
  const editor = readFileSync(new URL('../../svelte/src/motor/editorCompleto.ts', import.meta.url), 'utf8');
  const caminhos = new Set(catalogoPadrao.flatMap((perfil) => perfil.css));
  assert.ok(caminhos.size > 5);
  for (const caminho of caminhos) {
    // Registrado com URL, ou a base que já vem no CSS do app (`import '…';`).
    const registrado = editor.includes(`'${caminho}', `) || editor.includes(`import '../../../${caminho}';`);
    assert.ok(registrado, `${caminho} não está registrado em editorCompleto.ts`);
  }
});
