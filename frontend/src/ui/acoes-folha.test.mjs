import test from 'node:test';
import assert from 'node:assert/strict';
import {
  blocosDoGabarito, duplicarFolha, guardarModelo, inserirModeloSalvo, lerModelosSalvos, linhasDoGabarito,
  nomeDoModelo, palavrasDasLacunas, removerModelo,
} from './acoes-folha.mts';
import { ACOES, FORMATOS, PAPEIS, VERSOES, estadoDaBarra, valorParaGravar } from './barra-folha.mts';
import { itensPermitidos } from './area-folha.mts';

let n = 0;
const novoId = () => `n${++n}`;
const folha = (id, extra = {}) => ({ id, tipo: 'folha', dados: { titulo: 'Ciclo da água', modelo: 'caixas', ...extra } });
const bl = (id, tipo, dados) => ({ id, tipo, dados });
const doc = () => [
  bl('cap', 'capitulo', { titulo: 'Aula' }),
  folha('f1'),
  bl('t1', 'exercicio-titulo', { titulo: 'Evaporação' }),
  bl('q1', 'questao', { forma: 'multipla', itens: 'um\ndois\ntrês', resposta: 'B' }),
  bl('r1', 'espaco-resposta', { rotulo: 'Resposta', linhas: '3', resposta: 'A água sobe.' }),
  bl('t2', 'exercicio-titulo', { titulo: 'Condensação' }),
  bl('p1', 'paragrafo', { texto: 'A água {{condensa|letras}} e {{precipita}}.' }),
  folha('f2', { titulo: 'Outra' }),
  bl('p2', 'paragrafo', { texto: 'sem lacuna' }),
];

test('duplicar copia a folha e o conteúdo logo depois, com ids novos e sem tocar na original', () => {
  const antes = doc();
  const r = duplicarFolha(antes, 'f1', novoId);
  assert.equal(r.blocos.length, antes.length + 6);
  assert.deepEqual(r.blocos.slice(0, 8).map((b) => b.id).slice(0, 2), ['cap', 'f1']);
  const copia = r.blocos.slice(7, 13);
  assert.equal(copia[0].id, r.novaFolhaId);
  assert.deepEqual(copia.map((b) => b.tipo), ['folha', 'exercicio-titulo', 'questao', 'espaco-resposta', 'exercicio-titulo', 'paragrafo']);
  assert.equal(new Set(r.blocos.map((b) => b.id)).size, r.blocos.length);
  copia[1].dados.titulo = 'mudou';
  assert.equal(antes[2].dados.titulo, 'Evaporação');
  assert.equal(r.blocos[13].id, 'f2');
  assert.equal(duplicarFolha(antes, 'inexistente', novoId), null);
});

test('modelos salvos: guardar, ler, inserir com ids novos, remover e limpar lixo', () => {
  const blocos = doc();
  const lista = guardarModelo([], blocos, 'f1', '  Água   e   chuva ', novoId, 123);
  assert.equal(lista.length, 1);
  assert.equal(lista[0].nome, 'Água e chuva');
  assert.equal(lista[0].blocos.length, 6);
  assert.equal(Object.hasOwn(lista[0].blocos[0], 'id'), false);
  const lido = lerModelosSalvos(JSON.stringify(lista));
  assert.deepEqual(lido, lista);
  const r = inserirModeloSalvo(blocos, lido[0], 'f1', novoId);
  assert.equal(r.blocos.length, blocos.length + 6);
  assert.equal(r.blocos.find((b) => b.id === r.novaFolhaId).tipo, 'folha');
  assert.equal(new Set(r.blocos.map((b) => b.id)).size, r.blocos.length);
  assert.deepEqual(removerModelo(lista, lista[0].id), []);
  assert.deepEqual(lerModelosSalvos('lixo'), []);
  assert.deepEqual(lerModelosSalvos('{"a":1}'), []);
  assert.deepEqual(lerModelosSalvos(JSON.stringify([{ id: 'x', nome: 'n', blocos: [{ tipo: 'paragrafo', dados: {} }] }])), []);
  assert.equal(nomeDoModelo('   '), 'Modelo sem nome');
  assert.equal(guardarModelo([], blocos, 'nada', 'x', novoId), null);
  const cheio = Array.from({ length: 35 }, (_, i) => ({ id: `m${i}`, nome: 'm', criadoEm: 0, blocos: lista[0].blocos }));
  assert.equal(guardarModelo(cheio, blocos, 'f1', 'novo', novoId).length, 30);
});

test('gabarito: lacunas, respostas, questões e a ordem da versão', () => {
  assert.deepEqual(palavrasDasLacunas('a {{x|letras}} b {{y|40}} {{z}} {{}}'), ['x', 'y', 'z']);
  const linhas = linhasDoGabarito(doc(), 'f1');
  assert.deepEqual(linhas.map((l) => l.rotulo), ['01 / Evaporação', '02 / Condensação']);
  assert.deepEqual(linhas[0].respostas, ['B', 'A água sobe.']);
  assert.deepEqual(linhas[1].respostas, ['lacunas: condensa, precipita']);
  assert.deepEqual(linhasDoGabarito(doc(), 'f2'), []);
  const b = linhasDoGabarito(doc().map((x) => (x.id === 'f1' ? folha('f1', { versao: 'B' }) : x)), 'f1');
  assert.equal(b.length, 2);
  // A pergunta ainda é a mesma, mesmo embaralhada.
  assert.ok(b.some((l) => l.respostas.includes('A água sobe.')));
});

test('a folha de gabarito entra depois do conteúdo e some na versão do aluno', () => {
  const antes = doc();
  const r = blocosDoGabarito(antes, 'f1', novoId);
  assert.equal(r.blocos.length, antes.length + 2);
  const nova = r.blocos.find((b) => b.id === r.novaFolhaId);
  assert.equal(r.blocos.indexOf(nova), 7);
  assert.equal(nova.dados._papel, 'resolucao');
  assert.equal(nova.dados.titulo, 'Gabarito: Ciclo da água');
  assert.equal(r.blocos[8].tipo, 'lista');
  assert.equal(r.blocos[8].dados._papel, 'resolucao');
  assert.match(r.blocos[8].dados.itens, /\*\*01 \/ Evaporação\*\* — B · A água sobe\./);
  const sem = blocosDoGabarito(antes, 'f2', novoId);
  assert.equal(sem.novaFolhaId, '');
  assert.equal(sem.blocos.length, antes.length);
});

test('a barra aceita só valores válidos e conhece as ações', () => {
  assert.equal(PAPEIS.length, 6);
  assert.equal(valorParaGravar('papel', 'milimetrado'), 'milimetrado');
  assert.equal(valorParaGravar('papel', 'x'), null);
  assert.equal(valorParaGravar('formato', 'duas'), 'duas');
  assert.equal(valorParaGravar('versao', 'B'), 'B');
  assert.equal(valorParaGravar('versao', ''), '');
  assert.equal(valorParaGravar('versao', 'Z'), null);
  assert.equal(FORMATOS.length, 3);
  assert.equal(VERSOES.length, 4);
  assert.deepEqual(ACOES.map((a) => a.id), ['duplicar', 'gabarito', 'salvar-modelo', 'inserir-modelo']);
  assert.equal(estadoDaBarra({ formato: 'a5', versao: 'c' }).formato, 'a5');
  assert.equal(estadoDaBarra({ formato: 'a5', versao: 'c' }).versao, 'C');
});

test('o menu "+ Adicionar aqui" oferece as questões prontas e o título numerado', () => {
  const todos = new Set(['paragrafo', 'espaco-resposta', 'tabela', 'lista', 'figura', 'questao', 'exercicio-titulo']);
  const rotulos = itensPermitidos(todos).map((i) => i.rotulo);
  for (const r of ['Múltipla escolha', 'Verdadeiro ou falso', 'Ligar colunas', 'Banco de palavras', 'Ordenar passos', 'Título de questão (numerado)']) {
    assert.ok(rotulos.includes(r), r);
  }
  assert.ok(!itensPermitidos(new Set(['paragrafo'])).some((i) => i.id === 'questao'));
});
