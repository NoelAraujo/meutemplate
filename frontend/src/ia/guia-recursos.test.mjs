// filepath: web/src/ia/guia-recursos.test.mjs
// O GUIA DE USO que vai para a pasta do projeto tem fonte única em
// `guia-recursos.mts`; o `docs/guias/...md` do repositório é o espelho. Se os
// dois divergirem, quem abre a pasta e quem lê o repositório aprendem coisas
// diferentes — este teste impede isso.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GUIA_RECURSOS, NOME_DO_GUIA } from './guia-recursos.mts';

const CAMINHO_DO_ESPELHO = new URL('../../../docs/guias/GUIA-RECURSOS-EXERCICIOS-DIAGRAMAS.md', import.meta.url);

test('o guia da pasta e o espelho do repositório são o MESMO texto', () => {
  const espelho = readFileSync(CAMINHO_DO_ESPELHO, 'utf8');
  assert.equal(GUIA_RECURSOS, espelho,
    'edite `frontend/src/ia/guia-recursos.mts` e regenere o .md (ou vice-versa) — os dois têm de bater');
});

test('o nome do arquivo na pasta é o que o servidor permite gravar', () => {
  assert.equal(NOME_DO_GUIA, 'GUIA-RECURSOS.md');
  const servidor = readFileSync(new URL('../../../backend/serve.py', import.meta.url), 'utf8');
  const bloco = servidor.match(/ARQUIVOS_AGENTE_PERMITIDOS = \{([\s\S]*?)\n\}/u)?.[1] ?? '';
  assert.ok(bloco.includes(`'${NOME_DO_GUIA}'`), 'ARQUIVOS_AGENTE_PERMITIDOS precisa listar o guia');
});

test('o guia ensina os recursos novos de verdade', () => {
  // Cada termo é uma ferramenta que o professor precisa descobrir sozinho.
  for (const termo of [
    'Espaço para resposta', 'espaco-resposta', 'Exercício proposto',
    'Documento → Material', 'Somente exercícios', 'diagrama-cuda',
    'artbook.py diagrama', 'exportar-texto', 'importar-texto', 'agrupar',
    'mover-grupo', 'duplicar', 'modelo salvar', '--limite-codigo',
    '--alerta-exercicio-sem-resolucao', 'dependencia_ausente',
  ]) {
    assert.ok(GUIA_RECURSOS.includes(termo), `o guia não menciona ${termo}`);
  }
  // Um exemplo de JSON por família de diagrama.
  for (const tipo of ['cronograma', 'linha-do-tempo', 'vetores', 'matriz', 'distribuicao-trabalho', 'fluxograma', 'passos']) {
    assert.ok(GUIA_RECURSOS.includes(`"tipo": "${tipo}"`), `sem exemplo do tipo ${tipo}`);
  }
});

test('o guia não promete o que não existe (sem campo de resposta no site)', () => {
  // Normaliza quebras e marcadores de citação: a frase pode estar partida em
  // duas linhas do Markdown.
  const texto = GUIA_RECURSOS.replace(/\n>\s?/gu, ' ').replace(/\s+/gu, ' ');
  assert.match(texto, /não existe campo de resposta no site/iu);
  assert.match(texto, /respondem \*\*no papel\*\*/u);
});
