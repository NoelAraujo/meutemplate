// FOLHAS PÓS-TEXTUAIS só existem depois de o trabalho começar.
//
// Um template recém-inserido não mostra referências, apêndice, anexo, glossário,
// índice nem folha de registro. Elas entram quando o documento tem CONTEÚDO (a
// pré-textual não conta) e o bloco pré-textual está no documento. Antes disto o
// comportamento mudava de perfil para perfil: a folha de registro (a última do
// TG ITA e da Tese ITA) aparecia num documento em branco, porque nascia ligada.
import test from 'node:test';
import assert from 'node:assert/strict';
import { instalarDomFalso, definirEscalaDeLinha } from './test-dom.mts';

instalarDomFalso({
  '--papel-w': '210mm', '--papel-h': '297mm', '--mancha-w': '160mm', '--mancha-h': '238mm',
  '--col-nota': '0mm', '--col-texto': '160mm', '--entrelinha': '20.7pt', '--nota-ent': '13.8pt',
});
definirEscalaDeLinha(1);
const { paginar, limparCacheDeMedidas } = await import('./paginar.ts');
const { blocks } = await import('./blocks/registry.ts');

const PERFIS = [
  ['tg-ita', 'pretextuais-ita'],
  ['tcc-unip', 'pretextuais-unip'],
  ['tese-ita', 'pretextuais-ita'],
  ['tese-unifesp', 'pretextuais-unifesp'],
  // Os DOIS templates da USP compartilham o bloco pré-textual e o mecanismo de
  // apêndice por LETRA (o mesmo da UNIP).
  ['usp-ifsc', 'pretextuais-usp-ifsc'],
  ['usp-ifsc-en', 'pretextuais-usp-ifsc'],
];

const bloco = (id, tipo, dados) => ({ id, tipo, dados });
const pre = (tipo, dados = {}) => bloco('pre', tipo, { ...structuredClone(blocks[tipo].defaults), ...dados });
const conteudo = () => [
  bloco('c1', 'capitulo', { numero: '1', prefixo: '', titulo: 'Introdução' }),
  bloco('p1', 'paragrafo', { texto: 'Um parágrafo qualquer.' }),
];

function paginarDoc(perfil, doc) {
  limparCacheDeMedidas();
  return paginar({ literal: false, nocite: false, estilo: { id: perfil, versao: 1 }, blocks: doc },
    blocks, { composicao: 'uma-coluna' });
}

/** Os ids das folhas pós-textuais que saíram (as pré-textuais não entram). */
const posTextuais = (r) => r.paginas
  .map((p) => p.paginaEspecial?.id || p.capituloId || '')
  .filter((id) => id.startsWith('__') || id === 'idx');

for (const [perfil, tipoPre] of PERFIS) {
  test(`${perfil}: template recém-inserido não mostra NENHUMA folha pós-textual`, () => {
    const r = paginarDoc(perfil, [pre(tipoPre)]);
    assert.deepEqual(posTextuais(r), [],
      'só o bloco pré-textual não produz pós-textual: o trabalho ainda não começou');
    // As pré-textuais continuam saindo: é a ficha que o aluno preenche.
    assert.ok(r.paginas.length > 0, 'as folhas pré-textuais continuam aparecendo');
  });

  test(`${perfil}: com conteúdo, a REFERÊNCIA entra — e só ela`, () => {
    const r = paginarDoc(perfil, [pre(tipoPre), ...conteudo()]);
    const pos = posTextuais(r);
    assert.equal(pos.includes('__referencias'), true, 'a referência é obrigatória');
    assert.deepEqual(pos.filter((id) => id !== '__referencias'), [],
      'as demais pós-textuais nascem DESLIGADAS');
  });

  test(`${perfil}: conteúdo SEM o bloco pré-textual também não abre as pós-textuais`, () => {
    const r = paginarDoc(perfil, conteudo());
    assert.deepEqual(posTextuais(r), [],
      'a pós-textual depende das pré-textuais ativas (o bloco precisa estar no documento)');
  });
}

test('as pós-textuais opcionais aparecem quando o interruptor é ligado', () => {
  const r = paginarDoc('tg-ita', [
    pre('pretextuais-ita', { temApendice: true, temGlossario: true, temFolhaRegistro: true }),
    ...conteudo(),
  ]);
  // O apêndice do ITA saiu da folha única de texto livre e entrou no mecanismo
  // compartilhado: ele agora tem LETRA (__apendice-ita), como na UNIP e na USP.
  assert.deepEqual(posTextuais(r), ['__referencias', '__apendice-ita', '__glossario', '__registro']);
  // A folha de registro é a ÚLTIMA folha do documento, como o modelo do ITA pede.
  assert.equal(r.paginas[r.paginas.length - 1].paginaEspecial?.id, '__registro');
});

test('a folha de registro nasce desligada também na Tese ITA', () => {
  const sem = paginarDoc('tese-ita', [pre('pretextuais-ita'), ...conteudo()]);
  assert.equal(posTextuais(sem).includes('__registro'), false, 'o padrão do catálogo é desligada');
  const com = paginarDoc('tese-ita', [pre('pretextuais-ita', { temFolhaRegistro: true }), ...conteudo()]);
  assert.equal(posTextuais(com).includes('__registro'), true, 'ligada no inspetor, ela sai');
});

test('o ÍNDICE do Artbook depende do conteúdo, e não de pré-textual', () => {
  // O Artbook não tem pré-textual nenhuma: lá a pós-textual é o índice, e ele
  // precisa continuar alcançável (senão o perfil perderia o bloco).
  const comTexto = paginarDoc('artbook', [
    ...conteudo(), bloco('idx', 'indice', { titulo: 'Índice', termos: 'cupim' }),
  ]);
  assert.equal(posTextuais(comTexto).includes('idx'), true);
  const vazio = paginarDoc('artbook', []);
  assert.deepEqual(posTextuais(vazio), [], 'documento sem bloco nenhum não tem pós-textual');
});

// --- USP: apêndice e anexo com blocos dentro ------------------------------
//
// O modelo do USPSC identifica cada apêndice por LETRA maiúscula consecutiva
// ("APÊNDICE A – Título") e aceita qualquer conteúdo dentro — é o mesmo
// mecanismo da UNIP. Antes disto a USP era o único template acadêmico em que
// uma tabela não podia morar num apêndice.
const posTextualDe = (grupo, letra, tipoElemento, campo = 'conteudoApendice') => ({
  id: 'pre', campo, grupo, letra, tipoElemento,
});
const tabelaDados = (pos) => ({ ...structuredClone(blocks.tabela.defaults), ...(pos ? { _posTextual: pos } : {}) });

/** A página (não o capítulo) que carrega aquele id de capítulo. */
const folha = (r, capituloId) => r.paginas.find((p) => (p.capituloId || p.paginaEspecial?.id) === capituloId);
/** O cabeçalho já é HTML pronto no objeto da página (`p.capitulo`). */
const cabecalhoDa = (pagina) => String(pagina?.capitulo ?? '');
const contemBloco = (pagina, id) => (pagina?.texto?.itens || []).some((item) => item.f?.id === id);

for (const perfil of ['usp-ifsc', 'usp-ifsc-en']) {
  test(`${perfil}: o apêndice A vem do bloco pré-textual e aceita bloco dentro`, () => {
    const r = paginarDoc(perfil, [
      pre('pretextuais-usp-ifsc', { temApendice: true, tituloApendice: 'Questionário inicial' }),
      ...conteudo(),
      bloco('t1', 'tabela', tabelaDados(posTextualDe('__apendice-usp', 'A', 'apendice'))),
    ]);
    const apendice = folha(r, '__apendice-usp');
    assert.ok(apendice, 'a folha do apêndice A precisa sair');
    assert.match(apendice.capitulo, /APÊNDICE A – /u, 'o rótulo é o do modelo (letra, travessão)');
    assert.match(apendice.capitulo, /data-pos-textual-grupo="__apendice-usp"/u);
    assert.equal(contemBloco(apendice, 't1'), true, 'a tabela mora DENTRO do apêndice');
    const noCorpo = r.paginas.some((p) => p !== apendice && (p.texto?.itens || []).some((i) => i.f?.id === 't1'));
    assert.equal(noCorpo, false, 'a tabela não pode aparecer também no corpo');
  });

  test(`${perfil}: o apêndice B extra vem do capítulo com marcador`, () => {
    const marcador = {
      id: 'capB', tipo: 'capitulo', dados: {
        numero: '', prefixo: '', titulo: 'Questionário de campo',
        _posTextual: { id: 'capB', campo: 'conteudoApendice', grupo: 'capB', letra: 'B', tipoElemento: 'apendice', marcador: true },
      },
    };
    const r = paginarDoc(perfil, [
      pre('pretextuais-usp-ifsc', { temApendice: true, tituloApendice: 'Questionário inicial' }),
      ...conteudo(),
      marcador,
      bloco('p2', 'paragrafo', { texto: 'Resposta do apêndice B.', _posTextual: posTextualDe('capB', 'B', 'apendice') }),
    ]);
    const b = folha(r, 'capB');
    assert.ok(b, 'o apêndice B precisa sair');
    assert.match(b.capitulo, /APÊNDICE B – /u);
    assert.equal(contemBloco(b, 'p2'), true, 'os blocos que apontam para o grupo entram dentro');
  });

  test(`${perfil}: o anexo A usa o grupo e o rótulo próprios`, () => {
    const r = paginarDoc(perfil, [
      pre('pretextuais-usp-ifsc', { temAnexo: true, tituloAnexo: 'Norma técnica' }),
      ...conteudo(),
      bloco('p3', 'paragrafo', { texto: 'Trecho da norma.', _posTextual: posTextualDe('__anexo-usp', 'A', 'anexo', 'conteudoAnexo') }),
    ]);
    const anexo = folha(r, '__anexo-usp');
    assert.ok(anexo, 'a folha do anexo A precisa sair');
    assert.match(anexo.capitulo, /ANEXO A – /u);
    assert.match(anexo.capitulo, /data-pos-textual-tipo="anexo"/u);
    assert.equal(contemBloco(anexo, 'p3'), true);
  });
}
