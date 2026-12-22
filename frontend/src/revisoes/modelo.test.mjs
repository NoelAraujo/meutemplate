import test from 'node:test';
import assert from 'node:assert/strict';
import { criarRevisao, aplicarRevisao, reancorarRevisao, listarRevisoes } from './modelo.mts';
const autor = { id: 'ana', nome: 'Ana' };
const criar = (texto, inicio, fim, tipo = 'substituicao', novo = 'novo') => criarRevisao({ blocoId: 'b1', campo: 'texto', texto, inicio, fim, tipo, novo, autor });
test('adição, remoção e substituição conservam fonte até aceitar', () => {
  const texto = 'texto original';
  const r = criar(texto, 6, 14);
  assert.equal(r.original, 'original'); assert.equal(r.status, 'pendente');
  assert.deepEqual(aplicarRevisao(r, texto), { ok: true, texto: 'texto novo' });
  assert.equal(aplicarRevisao(criar(texto, 6, 14, 'remocao'), texto).texto, 'texto ');
  assert.equal(aplicarRevisao(criar(texto, 5, 5, 'adicao', '!'), texto).texto, 'texto! original');
  assert.equal(texto, 'texto original');
});
test('comentário não muda texto; encerrada não pode ser aplicada novamente', () => {
  const r = criar('abc', 0, 3, 'comentario');
  assert.equal(aplicarRevisao(r, 'abc').texto, 'abc');
  assert.equal(aplicarRevisao({ ...r, status: 'aceita' }, 'abc').ok, false);
});
test('transporta posições após edições fora do alvo, inclusive ocorrências repetidas', () => {
  const original = 'um alvo outro alvo fim';
  const r = criar(original, 14, 18);
  const atual = 'prefixo ' + original;
  const transportada = reancorarRevisao(r, original, atual);
  assert.equal(transportada.inicio, 22);
  assert.equal(aplicarRevisao(transportada, atual).texto, 'prefixo um alvo outro novo fim');
  const depois = reancorarRevisao(r, original, original + '!');
  assert.equal(aplicarRevisao(depois, original + '!').ok, true);
});
test('alteração no trecho cria conflito e não troca original', () => {
  const r = criar('antes original depois', 6, 14);
  const atual = 'antes alterado depois';
  const conflito = reancorarRevisao(r, 'antes original depois', atual);
  assert.equal(conflito.conflito, true); assert.equal(conflito.original, 'original');
  assert.equal(aplicarRevisao(conflito, atual).ok, false);
  assert.equal(aplicarRevisao(r, atual).ok, false);
});
test('contexto completo reancora quando edições dos dois lados não tocam alvo', () => {
  const original = 'A'.repeat(80) + ' alvo ' + 'Z'.repeat(80);
  const atual = 'B' + original.slice(1, -1) + 'Y';
  const r = criar(original, 81, 85);
  assert.equal(aplicarRevisao(reancorarRevisao(r, original, atual), atual).ok, true);
});
test('trechos ambíguos e pontos de inserção alterados são recusados', () => {
  const original = 'x'.repeat(60) + 'alvo' + 'y'.repeat(60);
  const r = criar(original, 60, 64);
  const atual = '!' + original + original + '?';
  assert.equal(reancorarRevisao(r, original, atual).conflito, true);
  const insercao = criar('abc', 1, 1, 'adicao');
  assert.equal(reancorarRevisao(insercao, 'abc', 'aZbc').conflito, true);
});
test('coordenadas fonte respeitam pares UTF-16 e markup inline', () => {
  const fonte = '**Olá 😀** e @fig-1';
  const i = fonte.indexOf('😀');
  assert.throws(() => criar(fonte, i + 1, i + 2), RangeError);
  const r = criar(fonte, i, i + 2, 'substituicao', '🌍');
  assert.equal(aplicarRevisao(r, fonte).texto, '**Olá 🌍** e @fig-1');
  assert.equal(aplicarRevisao(reancorarRevisao(r, fonte, '🎈' + fonte), '🎈' + fonte).ok, true);
});
test('listagem lê campos independentes e une respostas', () => {
  const a = criar('abc', 0, 1), b = criar('abc', 2, 3);
  const resposta = { id: 'r', revisaoId: a.id, autor, mensagem: 'Concordo', criadaEm: a.criadaEm };
  const lista = listarRevisoes([{ id: 'b1', dados: { ['_revisao_' + a.id]: a, ['_revisao_' + b.id]: b, _revisaoResposta_r: resposta, lixo: {} } }]);
  assert.equal(lista.length, 2);
  assert.deepEqual(lista.find(r => r.id === a.id).respostas, [resposta]);
  assert.notEqual(a.id, b.id);
});
test('votos separados determinam estado com aceite dominante e sem alterar registro', () => {
  const r = criar('abc', 0, 1);
  const dados = {['_revisao_'+r.id]:r,['_revisaoRecusada_'+r.id]:{id:r.id},['_revisaoResolvida_'+r.id]:{id:r.id}};
  assert.equal(listarRevisoes([{id:'b1',dados}])[0].status,'resolvida');
  dados['_revisaoAceita_'+r.id]={id:r.id};
  assert.equal(listarRevisoes([{id:'b1',dados}])[0].status,'aceita');
  assert.equal(r.status,'pendente');
});
import { criarRevisaoBloco, prioridadeDe, alvoDe, anexarAudio, validarAudio, removerAudio } from './modelo.mts';
import { corDoAutor, coresDosAutores, PALETA_REVISORES } from './autores.mts';
import { CARIMBOS_PADRAO, aplicarCarimboBloco, aplicarCarimboTrecho } from './carimbos.mts';
import { hashConteudo, aprovarCapitulo, estadoAprovacao, estadosPorCapitulo } from './aprovacao.mts';
import { criarRodada, lerRodadas, blocoEmFoco, proximoNumeroRodada } from './rodada.mts';
test('comentário em bloco inteiro: lista, aplica e reancora sem conflito', () => {
  const r = criarRevisaoBloco({ blocoId: 'fig1', autor, mensagem: 'Ilegível', prioridade: 'obrigatorio' });
  assert.equal(alvoDe(r), 'bloco'); assert.equal(prioridadeDe(r), 'obrigatorio');
  assert.equal(reancorarRevisao(r, 'a', 'b').conflito, undefined);
  assert.deepEqual(aplicarRevisao(r, ''), { ok: true, texto: '' });
  const lista = listarRevisoes([{ id: 'fig1', dados: { _revisao_x: r } }]);
  assert.equal(lista.length, 1); assert.equal(lista[0].alvo, 'bloco');
});
test('documento antigo sem campos novos tem defaults', () => {
  const r = criar('abc', 0, 3, 'comentario');
  assert.equal(alvoDe(r), 'trecho'); assert.equal(prioridadeDe(r), 'sugestao'); assert.equal(r.audio, undefined);
  assert.deepEqual(lerRodadas(undefined), []);
  assert.equal(estadoAprovacao(undefined, 'x'), 'nao-aprovado');
});
test('cor do autor é estável e dentro da paleta; autores distintos não colidem', () => {
  assert.equal(corDoAutor(autor), corDoAutor({ id: 'ANA', nome: 'outro' }));
  assert.ok(PALETA_REVISORES.includes(corDoAutor(autor)));
  const m = coresDosAutores([{ id: 'a', nome: 'A' }, { id: 'b', nome: 'B' }, { id: 'c', nome: 'C' }]);
  assert.equal(new Set(m.values()).size, 3);
});
test('carimbos criam comentário pronto', () => {
  assert.ok(CARIMBOS_PADRAO.some(c => c.rotulo === 'Falta citação'));
  const b = aplicarCarimboBloco('sem-unidade', { blocoId: 't1', autor });
  assert.equal(b.mensagem, 'Faltou informar a unidade de medida.'); assert.equal(b.prioridade, 'obrigatorio'); assert.equal(b.alvo, 'bloco');
  const t = aplicarCarimboTrecho('fonte', { blocoId: 'b1', campo: 'texto', texto: 'Dado importante', inicio: 0, fim: 4, autor });
  assert.equal(t.original, 'Dado'); assert.equal(t.tipo, 'comentario'); assert.equal(t.carimbo, 'fonte');
  assert.throws(() => aplicarCarimboBloco('nao-existe', { blocoId: 'x', autor }));
});
test('selo de aprovação: aprovado → editado após aprovação', () => {
  const h1 = hashConteudo({ a: 'texto', _revisao_x: 1 }), selo = aprovarCapitulo('cap1', h1, 'prof');
  assert.equal(hashConteudo({ _revisao_x: 2, a: 'texto' }), h1);
  assert.equal(estadoAprovacao(selo, h1), 'aprovado');
  const h2 = hashConteudo({ a: 'texto!' });
  assert.equal(estadoAprovacao(selo, h2), 'editado-apos-aprovacao');
  assert.deepEqual(estadosPorCapitulo([selo], { cap1: h2, cap2: h1 }), { cap1: 'editado-apos-aprovacao', cap2: 'nao-aprovado' });
});
test('rodada: recado e foco', () => {
  const r = criarRodada({ numero: 2, autor, recado: ' revisem ', alvos: [{ tipo: 'capitulo', id: 'c1' }, { tipo: 'capitulo', id: 'c1' }, { tipo: 'bloco', id: 'b9' }] });
  assert.equal(r.recado, 'revisem'); assert.equal(r.alvos.length, 2);
  assert.ok(blocoEmFoco(r, 'x', 'c1')); assert.ok(blocoEmFoco(r, 'b9')); assert.ok(!blocoEmFoco(r, 'x', 'c2'));
  assert.ok(blocoEmFoco(undefined, 'x')); assert.equal(proximoNumeroRodada([r]), 3);
  assert.equal(lerRodadas([r, { lixo: 1 }]).length, 1);
});
test('áudio anexo: ≤40s e URL de áudio', () => {
  const r = criar('abc', 0, 3, 'comentario'), a = { url: 'data:audio/webm;base64,AAAA', mime: 'audio/webm', duracaoSeg: 25 };
  assert.equal(anexarAudio(r, a).audio.duracaoSeg, 25);
  assert.equal(removerAudio(anexarAudio(r, a)).audio, undefined);
  assert.throws(() => anexarAudio(r, { ...a, duracaoSeg: 41 }));
  assert.equal(validarAudio({ ...a, url: 'javascript:x' }), false);
});
