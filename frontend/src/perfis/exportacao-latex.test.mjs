// ============================================================================
// O contrato do pacote LaTeX por perfil (`exportacao-latex.json`).
//
// Este arquivo é lido pelos DOIS lados (o frontend monta o preâmbulo, o backend
// monta o .zip). O que se prova aqui:
//
//   1. o manifesto cobre o catálogo INTEIRO — nem perfil sem pacote, nem pacote
//      órfão (foi uma lista de perfis duplicada que fez o card da USP não
//      aplicar nada: ver `app.ts::sincronizarOpcoesDoEstilo`);
//   2. todo caminho que o manifesto cita EXISTE no disco (classe e adaptador);
//   3. o `\documentclass` sai com a classe e as opções do perfil;
//   4. o GRAU do ITA sai do documento (a `ita.cls` exige `tg`/`msc`/`dsc`).
// ============================================================================

import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { instalarDomFalso } from '../test-dom.mts';

instalarDomFalso();

const { catalogoPadrao } = await import('./documento.mts');
const {
  PERFIL_DO_PACOTE_PADRAO, opcoesDaClasse, pacoteDoPerfil, perfisComPacote,
} = await import('./exportacao-latex.mts');
const { gerarTeX } = await import('../exportar.ts');

/** A raiz do repositório: daqui (`frontend/src/perfis/`) são três níveis. */
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

/** O `.tex` de um documento mínimo, para ler só o preâmbulo. */
function preambuloDo(perfil, blocos = []) {
  return gerarTeX({ blocks: blocos }, new Map(), pacoteDoPerfil(perfil));
}

test('o manifesto cobre os documentos; pôsteres ainda estão na etapa visual', () => {
  assert.deepEqual(
    perfisComPacote().sort(),
    catalogoPadrao.filter((perfil) => perfil.familia !== 'poster').map((perfil) => perfil.id).sort(),
  );
  assert.equal(PERFIL_DO_PACOTE_PADRAO, 'artbook');
  assert.ok(pacoteDoPerfil('artbook'));
  assert.equal(pacoteDoPerfil('perfil-que-nao-existe'), null);
  // Sem argumento, o pacote é o do Artbook — é o que os chamadores antigos querem.
  assert.equal(pacoteDoPerfil(undefined).perfil, 'artbook');
});

test('todo caminho citado no manifesto existe no disco', () => {
  for (const id of perfisComPacote()) {
    const pacote = pacoteDoPerfil(id);
    const pasta = path.join(RAIZ, pacote.arquivosDeClasse.pasta);
    assert.ok(existsSync(pasta) && statSync(pasta).isDirectory(), `${id}: pasta ${pasta} não existe`);
    if (pacote.arquivosDeClasse.todos) {
      assert.ok(readdirSync(pasta).length > 0, `${id}: pasta da classe vazia`);
    } else {
      for (const nome of pacote.arquivosDeClasse.arquivos || []) {
        assert.ok(existsSync(path.join(pasta, nome)), `${id}: falta ${nome} em ${pasta}`);
      }
    }
    for (const nome of pacote.adaptadores) {
      const caminho = path.join(RAIZ, 'referencia', 'adaptadores', `${nome}.sty`);
      assert.ok(existsSync(caminho), `${id}: falta o adaptador ${caminho}`);
      // Todo adaptador de perfil carrega o núcleo — e o núcleo tem de existir,
      // porque é ele que vai junto no .zip.
      assert.ok(existsSync(path.join(RAIZ, 'referencia', 'adaptadores', 'meutemplate-academico.sty')),
        `${id}: falta o núcleo meutemplate-academico.sty`);
    }
  }
});

test('o preâmbulo sai com a classe, as opções e os adaptadores do PERFIL', () => {
  for (const id of perfisComPacote()) {
    const pacote = pacoteDoPerfil(id);
    const tex = preambuloDo(id);
    const opcoes = pacote.opcoes.length ? `[${pacote.opcoes.join(',')}]` : '';
    assert.ok(tex.includes(`\\documentclass${opcoes}{${pacote.classe}}`),
      `${id}: esperava \\documentclass${opcoes}{${pacote.classe}}\n${tex.split('\n').slice(0, 4).join('\n')}`);
    for (const linha of pacote.posClasse) {
      assert.ok(tex.includes(linha), `${id}: falta a linha pós-classe ${linha}`);
    }
    for (const adaptador of pacote.adaptadores) {
      assert.ok(tex.includes(`\\usepackage{${adaptador}}`), `${id}: falta o adaptador ${adaptador}`);
    }
    // O artbook é o único sem adaptador: a classe dele é a do editor.
    assert.equal(pacote.adaptadores.length === 0, id === 'artbook', `${id}: adaptadores inesperados`);
    assert.ok(['pdflatex', 'xelatex'].includes(pacote.motor), `${id}: motor desconhecido ${pacote.motor}`);
  }
});

test('o GRAU do ITA sai do documento (a ita.cls exige tg/msc/dsc na opção)', () => {
  const tese = pacoteDoPerfil('tese-ita');
  const comCampo = (tipoTrabalho) => opcoesDaClasse(tese, {
    blocks: [{ dados: { tipoTrabalho } }],
  });
  assert.deepEqual(comCampo('Tese'), ['dsc']);
  assert.deepEqual(comCampo('TESE DE DOUTORADO'), ['dsc']);
  assert.deepEqual(comCampo('Dissertação'), ['msc']);
  assert.deepEqual(comCampo('dissertacao de mestrado'), ['msc']);
  // Sem o campo (ou com um valor que não diz o grau), fica o padrão do manifesto.
  assert.deepEqual(comCampo(''), ['msc']);
  assert.deepEqual(opcoesDaClasse(tese, { blocks: [] }), ['msc']);
  // E o grau aparece no preâmbulo, não só na função.
  const tex = preambuloDo('tese-ita', [{ dados: { tipoTrabalho: 'Tese' } }]);
  assert.ok(tex.includes('\\documentclass[dsc]{ita}'), tex.split('\n')[1]);

  // Quem NÃO tem regra de grau não perde as opções do manifesto.
  assert.deepEqual(opcoesDaClasse(pacoteDoPerfil('tg-ita'), { blocks: [{ dados: { tipoTrabalho: 'Tese' } }] }),
    ['tg']);
  assert.deepEqual(opcoesDaClasse(pacoteDoPerfil('usp-ifsc'), { blocks: [] }),
    ['12pt', 'openright', 'twoside', 'a4paper', 'chapter=TITLE', 'brazil']);
});

test('TCC UNIP alterna twoside no \\documentclass conforme frenteVerso', () => {
  const unip = pacoteDoPerfil('tcc-unip');
  assert.deepEqual(opcoesDaClasse(unip, { blocks: [{ dados: { frenteVerso: true } }] }), ['12pt', 'a4paper', 'twoside']);
  assert.deepEqual(opcoesDaClasse(unip, { blocks: [{ dados: { frenteVerso: false } }] }), ['12pt', 'a4paper']);
  const texSoFrente = preambuloDo('tcc-unip', [{ tipo: 'pretextuais-unip', dados: { frenteVerso: false } }]);
  assert.ok(texSoFrente.includes('\\documentclass[12pt,a4paper]{article}'), texSoFrente.split('\n')[1]);
  assert.ok(!texSoFrente.includes('\\mtoFrenteVerso'));
  const texFrenteVerso = preambuloDo('tcc-unip', [{ tipo: 'pretextuais-unip', dados: { frenteVerso: true } }]);
  assert.ok(texFrenteVerso.includes('\\documentclass[12pt,a4paper,twoside]{article}'), texFrenteVerso.split('\n')[1]);
  assert.ok(texFrenteVerso.includes('\\mtoFrenteVerso'));
});
