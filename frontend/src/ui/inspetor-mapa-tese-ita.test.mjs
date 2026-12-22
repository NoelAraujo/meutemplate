import test from 'node:test';
import assert from 'node:assert/strict';
import { instalarDomFalso } from '../test-dom.mts';
instalarDomFalso();
const { htmlDosPretextuais } = await import('./inspetor-pretextuais.mts');

const montar = (dados = {}, perfilDocumento = 'tese-ita') => htmlDosPretextuais(
  { id: 'p1', tipo: 'pretextuais-ita', dados },
  { abertos: new Set(), perfilDocumento, destaques: undefined, blocos: [], numeros: () => new Map() },
);
const ordem = (h) => [...h.matchAll(/data-pagina="([^"]+)"/g)].map((m) => m[1]);

test('mapa da tese: sem capa/ficha/aprovação, na ordem da ita.cls', () => {
  const h = montar({ temErrata: true, temListaSiglas: true, temListaSimbolos: true });
  assert.deepEqual(ordem(h), ['rosto', 'verso', 'dedicatoria', 'agradecimentos', 'epigrafe', 'resumo', 'abstract',
    'lista-figuras', 'lista-tabelas', 'lista-siglas', 'lista-simbolos', 'sumario', 'errata',
    'apendice', 'anexo', 'glossario', 'registro']);
  for (const chave of ['curso', 'temDedicatoria', 'temEpigrafe', 'temErrata', 'temListaSiglas', 'temFolhaRegistro', 'frenteVerso']) {
    assert.match(h, new RegExp(`data-key="${chave}"`), chave);
  }
  assert.match(h, /Programa/);
  assert.match(h, /data-abrir-subtela="siglas"/);
});

test('mapa da tese: opcionais nascem desligadas, como o gerador (só `=== true` liga)', () => {
  const desligada = montar({});
  assert.match(desligada, /pm-desligada[^>]*data-pagina="dedicatoria"/);
  assert.match(montar({ temDedicatoria: true }), /class="pm-pagina" data-pagina="dedicatoria"/);
});

test('mapa: o link de traduzir fica na linha do Abstract, com o status vazio', () => {
  for (const perfil of ['tese-ita', 'tg-ita']) {
    const h = montar({}, perfil);
    assert.match(h, /data-gerar-abstract title="[^"]+"/);
    assert.match(h, /data-traducao-status aria-live="polite"><\/span>/);
  }
});

test('o TG segue com capa', () => {
  assert.equal(ordem(montar({}, 'tg-ita'))[0], 'capa');
});
