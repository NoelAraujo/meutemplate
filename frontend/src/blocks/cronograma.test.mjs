import test from 'node:test';
import assert from 'node:assert/strict';
import { modeloCronograma, alternarPeriodo } from './cronograma.mts';
import { instalarDomFalso } from '../test-dom.mts';
instalarDomFalso();
const { cronograma } = await import('./registry/blocos/cronograma.ts');
const { numerarBlocos } = await import('../paginar/numeracao.ts');
const { gerarTeX } = await import('../exportar.ts');
const { pacoteDoPerfil } = await import('../perfis/exportacao-latex.mts');
test('intervalos e períodos separados reproduzem as células, sem duplicação', () => {
  const m = modeloCronograma({ periodos: '12', atividades: 'Revisão | 1-5, 3\nRelatórios | 4, 8, 12' });
  assert.deepEqual(m.atividades[0].periodos, [1,2,3,4,5]);
  assert.deepEqual(m.atividades[1].periodos, [4,8,12]);
});
test('marcação preserva nomes, aceita períodos descontínuos e é reversível', () => {
  const d = { periodos: '12', atividades: 'Relatórios | 4, 8, 12' };
  const marcado = alternarPeriodo(d, 0, 6);
  assert.deepEqual(modeloCronograma({...d, atividades: marcado}).atividades[0].periodos, [4,6,8,12]);
  assert.equal(alternarPeriodo({...d, atividades: marcado}, 0, 6), d.atividades);
  assert.equal(alternarPeriodo(d, 5, 1), null);
  assert.deepEqual(modeloCronograma({periodos: '2', atividades: 'X | 0-1000000000, lixo'}).atividades[0].periodos, [1,2]);
});
test('cronograma participa da contagem de tabelas e das referências cruzadas', () => {
  const d = { blocks: [{id:'t',tipo:'tabela',dados:{}},{id:'g',tipo:'cronograma',dados:{etiqueta:'tab:plano'}}] };
  const { numeros, rotulos } = numerarBlocos(d);
  assert.equal(numeros.get('g'), 'Tabela 2');
  assert.equal(rotulos.get('tab:plano').numero, '2');
});
test('exportação inclui pacotes e células cinza; nomes são escapados na grade', () => {
  const b = {id:'g',tipo:'cronograma',dados:{...cronograma.defaults,atividades:'<script> | 4, 8, 12'}};
  const fatias = cronograma.fatias(b,{numeros:new Map([['g','Tabela 3']])});
  assert.match(fatias[0].html, /&lt;script&gt;/);
  const tex = gerarTeX({blocks:[b]}, new Map(), pacoteDoPerfil('fapesp-bolsas'));
  assert.match(tex, /usepackage\{colortbl\}/);
  assert.match(tex, /usepackage\{supertabular\}/);
  assert.equal((tex.match(/cellcolor/g)||[]).length, 3);
});
test('edição direta renomeia e ordena sem perder marcações', async () => {
  const { renomearAtividade, editarAtividades } = await import('./cronograma.mts');
  const dados = {periodos:'12',atividades:'Revisão | 1-3\nRelatórios | 4, 8, 12'};
  const nome = renomearAtividade(dados, 1, 'Relatórios anuais');
  assert.deepEqual(modeloCronograma({...dados,atividades:nome}).atividades[1], {nome:'Relatórios anuais',periodos:[4,8,12]});
  const subida = editarAtividades({...dados,atividades:nome}, 'subir', 1);
  assert.equal(modeloCronograma({...dados,atividades:subida.atividades}).atividades[0].nome,'Relatórios anuais');
  const nova = editarAtividades(dados, 'adicionar');
  assert.equal(nova.foco,2);
  assert.deepEqual(modeloCronograma({...dados,atividades:nova.atividades}).atividades[2].periodos,[]);
  assert.equal(editarAtividades({atividades:'Única | 1'},'remover',0),null);
});
test('descrições acompanham a atividade ao mover, remover e adicionar', async () => {
  const { editarAtividades } = await import('./cronograma.mts');
  const dados = {atividades:'Revisão | 1\nRelatórios | 4',descricoes:['Consultar artigos científicos.','Redigir resultados e conclusões.']};
  const movida=editarAtividades(dados,'subir',1);
  assert.deepEqual(movida.descricoes,['Redigir resultados e conclusões.','Consultar artigos científicos.']);
  assert.deepEqual(editarAtividades(dados,'remover',0).descricoes,['Redigir resultados e conclusões.']);
  assert.deepEqual(editarAtividades(dados,'adicionar').descricoes,[...dados.descricoes,'']);
});
test('descrições usam parágrafos divisíveis e aparecem no LaTeX', () => {
  const b={id:'g',tipo:'cronograma',dados:{...cronograma.defaults,atividades:'Revisão | 1',descricoes:['Pesquisar artigos e **comparar resultados**.']}};
  const fatias=cronograma.fatias(b,{});
  assert.ok(fatias.some(f=>f.html.includes('data-campo="descricoes.0"') && typeof f.fatiar==='function'));
  assert.match(cronograma.toTeX(b,{}), /Pesquisar artigos/);
  assert.match(cronograma.toTeX(b,{}), /textbf\{comparar resultados\}/);
});
