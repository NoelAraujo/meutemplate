import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MODELOS_FOLHA, camposDoCabecalho, caixaDoFormato, embaralharComSemente, formatoDaFolha, ordemDeExibicaoDaFolha,
  papelDaFolha, pontosDoBloco, sementeDaVersao, textoDePontos, totalDePontos, versaoDaFolha, versaoEmbaralha,
} from './folha-atividade.mts';
import { montarQuestao, itensDaQuestao, indicesDeLetras, respostasDeVerdadeiroOuFalso } from './questao.mts';

test('os papéis novos são aceitos e o resto cai em branco', () => {
  for (const p of ['caligrafia', 'milimetrado', 'pontilhado', 'pautado', 'quadriculado']) assert.equal(papelDaFolha(p), p);
  assert.equal(papelDaFolha('xadrez'), 'branco');
});

test('formato e versão têm padrões seguros', () => {
  assert.equal(formatoDaFolha('duas'), 'duas');
  assert.equal(formatoDaFolha('a5'), 'a5');
  assert.equal(formatoDaFolha('x'), 'pagina');
  assert.equal(versaoDaFolha('b'), 'B');
  assert.equal(versaoDaFolha('Z'), '');
  assert.equal(versaoEmbaralha('A'), false);
  assert.equal(versaoEmbaralha('B'), true);
  assert.equal(versaoEmbaralha('C'), true);
  assert.equal(versaoEmbaralha(undefined), false);
});

test('duas por página divide a altura; A5 limita a caixa', () => {
  const mancha = { largura: 640, altura: 960 };
  assert.deepEqual(caixaDoFormato('pagina', mancha), mancha);
  const duas = caixaDoFormato('duas', mancha);
  assert.equal(duas.largura, 640);
  assert.ok(duas.altura < 480 && duas.altura > 440, `altura ${duas.altura}`);
  const a5 = caixaDoFormato('a5', mancha);
  assert.ok(Math.abs(a5.largura - 148 * 96 / 25.4) < 0.01);
  assert.ok(a5.altura <= 960);
});

test('campos do cabeçalho: padrão, limpeza, repetidos e limite de 6', () => {
  assert.deepEqual(camposDoCabecalho({}), ['Nome', 'Turma', 'Data']);
  assert.deepEqual(camposDoCabecalho({ camposCabecalho: '  ' }), ['Nome', 'Turma', 'Data']);
  assert.deepEqual(camposDoCabecalho({ camposCabecalho: 'Aluno:, nº; aluno, Professor' }), ['Aluno', 'nº', 'Professor']);
  assert.equal(camposDoCabecalho({ camposCabecalho: 'a,b,c,d,e,f,g,h' }).length, 6);
});

test('pontos: vírgula ou ponto, inválido é zero, soma por bloco', () => {
  assert.equal(pontosDoBloco({ pontos: '2,5' }), 2.5);
  assert.equal(pontosDoBloco({ pontos: 3 }), 3);
  assert.equal(pontosDoBloco({ pontos: 'x' }), 0);
  assert.equal(pontosDoBloco({ pontos: '-1' }), 0);
  assert.equal(pontosDoBloco({}), 0);
  assert.equal(totalDePontos([{ dados: { pontos: '1' } }, { dados: { pontos: '0,5' } }, { dados: {} }]), 1.5);
  assert.equal(textoDePontos(1), '1 ponto');
  assert.equal(textoDePontos(2.5), '2,5 pontos');
  assert.equal(textoDePontos(1, true), '1 pt');
  assert.equal(textoDePontos(2, true), '2 pts');
});

test('o embaralhamento é estável por semente, muda a ordem e não mexe na lista original', () => {
  const lista = ['a', 'b', 'c', 'd', 'e'];
  const x = embaralharComSemente(lista, 's1');
  assert.deepEqual(x, embaralharComSemente(lista, 's1'));
  assert.deepEqual([...x].sort(), lista);
  assert.notDeepEqual(x, lista);
  assert.deepEqual(lista, ['a', 'b', 'c', 'd', 'e']);
  assert.deepEqual(embaralharComSemente(['só'], 's'), ['só']);
  // duas sementes diferentes costumam dar ordens diferentes
  const ordens = new Set(['s1', 's2', 's3', 's4', 's5'].map((s) => embaralharComSemente(lista, s).join('')));
  assert.ok(ordens.size > 1);
  // nunca devolve a ordem original quando há mais de um item
  for (let i = 0; i < 40; i += 1) assert.notDeepEqual(embaralharComSemente(['x', 'y'], `k${i}`), ['x', 'y']);
});

const t = (id) => ({ id, tipo: 'exercicio-titulo', dados: { titulo: id } });
const p = (id) => ({ id, tipo: 'paragrafo', dados: { texto: id } });

test('versão B embaralha as questões, mantém o que vem antes do 1º título e cada questão unida', () => {
  const modelo = MODELOS_FOLHA[0];
  const itens = [p('intro'), t('t1'), p('e1'), t('t2'), p('e2'), t('t3'), p('e3'), t('t4'), p('e4')];
  assert.deepEqual(ordemDeExibicaoDaFolha(itens, modelo, 'f1', 'A').map((i) => i.id), itens.map((i) => i.id));
  assert.deepEqual(ordemDeExibicaoDaFolha(itens, modelo, 'f1', '').map((i) => i.id), itens.map((i) => i.id));
  const b = ordemDeExibicaoDaFolha(itens, modelo, 'f1', 'B').map((i) => i.id);
  assert.equal(b[0], 'intro');
  assert.equal(b.length, itens.length);
  assert.notDeepEqual(b, itens.map((i) => i.id));
  // cada enunciado continua logo depois do seu título
  for (let i = 1; i < b.length; i += 2) assert.equal(b[i + 1], `e${b[i].slice(1)}`);
  assert.deepEqual(b, ordemDeExibicaoDaFolha(itens, modelo, 'f1', 'B').map((i) => i.id));
  assert.notDeepEqual(b, ordemDeExibicaoDaFolha(itens, modelo, 'f1', 'C').map((i) => i.id));
});

test('questão: múltipla escolha, letras e gabarito acompanham a versão', () => {
  const dados = { forma: 'multipla', itens: 'um\ndois\ntrês\nquatro', resposta: 'C' };
  const a = montarQuestao(dados, { id: 'q', folhaId: 'f', versao: 'A' });
  assert.deepEqual(a.itens.map((i) => i.marca), ['A', 'B', 'C', 'D']);
  assert.equal(a.gabarito, 'C');
  assert.equal(a.itens[2].texto, 'três');
  const b = montarQuestao(dados, { id: 'q', folhaId: 'f', versao: 'B' });
  assert.deepEqual([...b.itens.map((i) => i.texto)].sort(), ['dois', 'quatro', 'três', 'um']);
  const certa = b.itens.find((i) => i.correto);
  assert.equal(certa.texto, 'três');
  assert.equal(b.gabarito, certa.marca);
  assert.notEqual(b.itens.map((i) => i.texto).join(), a.itens.map((i) => i.texto).join());
});

test('questão: verdadeiro ou falso, ligar, banco e ordenar', () => {
  const vf = montarQuestao({ forma: 'vf', itens: 'x\ny\nz', resposta: 'V F V' });
  assert.equal(vf.gabarito, 'V, F, V');
  assert.deepEqual(vf.itens.map((i) => i.correto), [true, false, true]);
  const vfB = montarQuestao({ forma: 'vf', itens: 'x\ny\nz', resposta: 'V F V' }, { id: 'q', folhaId: 'f', versao: 'B' });
  for (const i of vfB.itens) assert.equal(i.correto, { x: true, y: false, z: true }[i.texto]);

  const li = montarQuestao({ forma: 'ligar', itens: 'Sol = Estrela\nLua = Satélite\nTerra = Planeta' }, { id: 'q', folhaId: 'f' });
  assert.equal(li.itens.length, 3);
  assert.equal(li.direita.length, 3);
  for (const e of li.itens) {
    const par = { Sol: 'Estrela', Lua: 'Satélite', Terra: 'Planeta' }[e.texto];
    assert.equal(li.direita.find((d) => d.marca === e.par).texto, par);
  }
  assert.match(li.gabarito, /^1-[a-c], 2-[a-c], 3-[a-c]$/);

  const banco = montarQuestao({ forma: 'banco', itens: 'a\nb\nc' }, { id: 'q', folhaId: 'f' });
  assert.deepEqual(banco.itens.map((i) => i.texto).sort(), ['a', 'b', 'c']);
  assert.equal(banco.gabarito, '');

  const ord = montarQuestao({ forma: 'ordenar', itens: 'primeiro\nsegundo\nterceiro' }, { id: 'q', folhaId: 'f' });
  const ordem = ord.gabarito.split(', ').map(Number);
  assert.deepEqual([...ordem].sort(), [1, 2, 3]);
  ord.itens.forEach((item, i) => assert.equal(['primeiro', 'segundo', 'terceiro'][ordem[i] - 1], item.texto));
});

test('leitura dos itens e das respostas', () => {
  assert.deepEqual(itensDaQuestao(' a \n\n b \r\n c'), ['a', 'b', 'c']);
  assert.equal(itensDaQuestao(Array.from({ length: 20 }, (_, i) => `i${i}`).join('\n')).length, 12);
  assert.deepEqual(indicesDeLetras('b, D'), [1, 3]);
  assert.deepEqual(respostasDeVerdadeiroOuFalso('v,f vf'), [true, false, true, false]);
  assert.equal(montarQuestao({ forma: 'desconhecida', itens: 'a\nb' }).forma, 'multipla');
});
