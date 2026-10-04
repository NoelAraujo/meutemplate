import test from 'node:test';
import assert from 'node:assert/strict';
import {
  podeGerarAbstract, extrairTraducao, gerarAbstract,
} from './traducao-resumo.mts';

test('só permite gerar quando o resumo tem conteúdo e o abstract está vazio', () => {
  assert.equal(podeGerarAbstract({ resumo: 'Texto', abstract: '' }), true);
  assert.equal(podeGerarAbstract({ resumo: '  ', abstract: '' }), false);
  assert.equal(podeGerarAbstract({ resumo: 'Texto', abstract: 'Already written' }), false);
});

test('extrai a resposta da pipeline de tradução sem aceitar retorno vazio', () => {
  assert.equal(extrairTraducao([{ translation_text: 'A translated text.' }]), 'A translated text.');
  assert.equal(extrairTraducao([]), '');
  assert.equal(extrairTraducao([{ translation_text: '  ' }]), '');
});

test('gera texto sem alterar os dados quando a tradução estiver vazia', async () => {
  const atualizacoes: string[] = [];
  const resultado = await gerarAbstract({
    resumo: 'Texto em português', abstract: '',
    traduzir: async () => '',
    gravar: (texto: string) => atualizacoes.push(texto),
  });
  assert.deepEqual(resultado, { gerado: false, motivo: 'traducao-vazia' });
  assert.deepEqual(atualizacoes, []);
});

test('não substitui o abstract preenchido durante uma tradução assíncrona', async () => {
  let concluir!: (v: string) => void;
  const atualizacoes: string[] = [];
  const dados = { resumo: 'Texto em português', abstract: '' };
  const pendente = gerarAbstract({
    getDados: () => dados,
    resumo: dados.resumo,
    abstract: dados.abstract,
    traduzir: () => new Promise((resolve) => { concluir = resolve; }),
    gravar: (texto: string) => atualizacoes.push(texto),
  });
  dados.abstract = 'Written by the author.';
  concluir('Translated text.');
  assert.deepEqual(await pendente, { gerado: false, motivo: 'abstract-preenchido' });
  assert.deepEqual(atualizacoes, []);
});

test('grava a tradução somente se o resumo continuar igual e o abstract vazio', async () => {
  let concluir!: (v: string) => void;
  const atualizacoes: string[] = [];
  const dados = { resumo: 'Original summary', abstract: '' };
  const pendente = gerarAbstract({
    getDados: () => dados,
    resumo: dados.resumo,
    abstract: dados.abstract,
    traduzir: () => new Promise((resolve) => { concluir = resolve; }),
    gravar: (texto: string) => atualizacoes.push(texto),
  });
  dados.resumo = 'Edited while translating';
  concluir('A translation of the old summary.');
  assert.deepEqual(await pendente, { gerado: false, motivo: 'resumo-alterado' });
  assert.deepEqual(atualizacoes, []);
});

test('grava a resposta quando os campos seguem elegíveis', async () => {
  const atualizacoes: string[] = [];
  const dados = { resumo: 'Resumo válido', abstract: '' };
  const resultado = await gerarAbstract({
    getDados: () => dados,
    resumo: dados.resumo,
    abstract: dados.abstract,
    traduzir: async () => 'A valid abstract.',
    gravar: (texto: string) => atualizacoes.push(texto),
  });
  assert.deepEqual(resultado, { gerado: true, texto: 'A valid abstract.' });
  assert.deepEqual(atualizacoes, ['A valid abstract.']);
});
