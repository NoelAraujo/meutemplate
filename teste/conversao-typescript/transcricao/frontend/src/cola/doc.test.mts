// filepath: web/src/cola/doc.test.mjs
// Testes do esquema do documento compartilhado (os casos Node do bloco 1 do
// checklist). Só o módulo puro: `doc.js` não toca no DOM, então roda no Node.
//
// O que estes testes têm de provar, e não apenas exercitar:
//   1. conteúdo e ORDEM convergem entre dois documentos;
//   2. inserções concorrentes no mesmo ponto do Y.Text são determinísticas —
//      os dois lados chegam à MESMA string, sem duplicar nem perder caractere;
//   3. inserção e reordenação concorrentes de blocos terminam na mesma ordem,
//      com ids estáveis;
//   4. aplicar os updates em ORDEM INVERTIDA dá o mesmo resultado (é o que
//      separa convergência de coincidência);
//   5. a hidratação é idempotente por id — não duplica bloco.
//
//   node src/cola/doc.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';

import { Y } from '../../vendor/cola/cola.mjs';
import {
    CAMPOS_TEXTO_PADRAO,
    VERSAO_FORMATO,
    blocos,
    conferirCompatibilidade,
    criarDoc,
    idsNaOrdem,
    inicializarMeta,
    inserirBloco,
    lerBloco,
    lerBlocks,
    moverBloco,
    migrarFormatoLegado,
    meta,
    ordem,
    removerBloco,
    sincronizar,
    textoDe,
} from './doc.ts';

/** Dois documentos com a mesma semente: o cenário de dois pares. */
const doisPares = () => {
    const a = criarDoc();
    const b = criarDoc();
    inicializarMeta(a, { projetoId: 'projeto-teste' });
    sincronizar(a, b);
    return { a, b };
};

/** Grava todo update emitido, para poder reaplicar em outra ordem. */
const gravador = (doc: { on: (arg0: string, arg1: (u: Uint8Array, origem: unknown) => number) => void; }) => {
    const updates: { u: Uint8Array; origem: unknown; }[] = [];
    doc.on('update', (u, origem) => updates.push({ u, origem }));
    return updates;
};

test('conteúdo e ordem convergem quando os dois pares inserem', () => {
    const { a, b } = doisPares();

    inserirBloco(a, { id: 'a1', tipo: 'paragrafo', dados: { texto: 'primeiro de A' } });
    inserirBloco(a, { id: 'a2', tipo: 'paragrafo', dados: { texto: 'segundo de A' } });
    inserirBloco(b, { id: 'b1', tipo: 'codigo', dados: { texto: 'print(1)', linguagem: 'julia' } });

    sincronizar(a, b);

    assert.deepEqual(idsNaOrdem(a), idsNaOrdem(b), 'a ordem tem de ser a mesma nos dois');
    assert.deepEqual(lerBlocks(a), lerBlocks(b), 'o conteúdo tem de ser o mesmo nos dois');
    assert.equal(idsNaOrdem(a).length, 3, 'nenhum bloco pode ter sumido nem dobrado');
});

test('inserções concorrentes no mesmo ponto do Y.Text convergem para a mesma string', () => {
    const { a, b } = doisPares();
    inserirBloco(a, { id: 'p1', tipo: 'paragrafo', dados: { texto: 'base' } });
    sincronizar(a, b);

    const textoA = textoDe(a, 'p1');
    const textoB = textoDe(b, 'p1');
    assert.ok(textoA && textoB, 'os dois lados têm de ter o Y.Text');

    const updatesA = gravador(a);
    const updatesB = gravador(b);

    // Os dois digitam no MESMO ponto (índice 4, o fim de "base"), ao mesmo tempo.
    a.transact(() => textoA.insert(4, 'AAA'), 'teste');
    b.transact(() => textoB.insert(4, 'BBB'), 'teste');

    // Aplicação CRUZADA e em ORDEM INVERTIDA de um dos lados: é o que prova que
    // a convergência não depende da ordem de chegada dos updates.
    for (const { u } of [...updatesB].reverse()) Y.applyUpdate(a, u);
    for (const { u } of updatesA) Y.applyUpdate(b, u);

    const finalA = textoDe(a, 'p1')!.toString();
    const finalB = textoDe(b, 'p1')!.toString();

    assert.equal(finalA, finalB, 'os dois lados têm de terminar com a mesma string');
    assert.ok(finalA.startsWith('base'), `a base tem de continuar inteira: ${finalA}`);
    assert.ok(finalA.includes('AAA') && finalA.includes('BBB'),
        `as duas edições concorrentes têm de estar presentes: ${finalA}`);
    assert.equal([...finalA].filter((c) => c === 'A').length, 3, 'não pode duplicar caractere');
    assert.equal([...finalA].filter((c) => c === 'B').length, 3, 'não pode duplicar caractere');
    assert.equal(finalA.length, 10, 'nem perder nem duplicar: 4 + 3 + 3');
});

test('inserção e reordenação concorrentes de blocos terminam na mesma ordem', () => {
    const { a, b } = doisPares();
    for (const id of ['b1', 'b2', 'b3']) {
        inserirBloco(a, { id, tipo: 'paragrafo', dados: { texto: id } });
    }
    sincronizar(a, b);

    const updatesA = gravador(a);
    const updatesB = gravador(b);

    // A insere no meio; B move o último para o começo. Ao mesmo tempo.
    inserirBloco(a, { id: 'a-novo', tipo: 'paragrafo', dados: { texto: 'novo' } }, 1);
    moverBloco(b, 'b3', 0);

    for (const { u } of [...updatesB].reverse()) Y.applyUpdate(a, u);
    for (const { u } of updatesA) Y.applyUpdate(b, u);

    const ordemA = idsNaOrdem(a);
    const ordemB = idsNaOrdem(b);
    assert.deepEqual(ordemA, ordemB, 'a ordem final tem de ser idêntica nos dois');
    assert.equal(ordemA.length, 4, 'nenhum bloco a mais nem a menos');
    assert.deepEqual([...ordemA].sort(), ['a-novo', 'b1', 'b2', 'b3'],
        'os ids têm de ser estáveis e sem duplicata');
});

test('a ordem de aplicação dos updates não muda o resultado', () => {
    // Constrói o documento uma vez, guarda a lista de updates, e reconstrói esse
    // documento duas vezes a partir do vazio: uma na ordem e outra na ordem
    // invertida. Os dois resultados têm de ser o documento original. Sem isto,
    // "convergiu" poderia ser só sorte de ordem de chegada.
    const origem = criarDoc();
    // O gravador entra ANTES de qualquer escrita: uma lista de updates só é
    // autossuficiente se começar do documento vazio. Faltando o primeiro update
    // do cliente, os seguintes ficam pendentes esperando as structs anteriores,
    // e reconstruir dá um documento vazio.
    const updates = gravador(origem);
    inicializarMeta(origem, { projetoId: 'projeto-teste' });

    inserirBloco(origem, { id: 'a1', tipo: 'paragrafo', dados: { texto: 'um' } });
    inserirBloco(origem, { id: 'a2', tipo: 'paragrafo', dados: { texto: 'dois' } }, 0);
    moverBloco(origem, 'a2', 2);
    inserirBloco(origem, { id: 'a3', tipo: 'codigo', dados: { texto: 'print(1)', linguagem: 'julia' } }, 1);

    const lista = updates.map(({ u }) => u);
    assert.ok(lista.length >= 4, `o cenário tem de gerar vários updates (gerou ${lista.length})`);

    const emOrdem = criarDoc();
    const invertido = criarDoc();
    for (const u of lista) Y.applyUpdate(emOrdem, u);
    for (const u of [...lista].reverse()) Y.applyUpdate(invertido, u);

    assert.deepEqual(lerBlocks(emOrdem), lerBlocks(origem),
        'aplicar na ordem tem de reconstruir o documento');
    assert.deepEqual(lerBlocks(invertido), lerBlocks(origem),
        'aplicar na ordem invertida tem de reconstruir o MESMO documento');
    assert.deepEqual(idsNaOrdem(invertido), idsNaOrdem(emOrdem));
});

test('a hidratação é idempotente por id: não duplica bloco', () => {
    const { a, b } = doisPares();
    assert.equal(inserirBloco(a, { id: 'p1', tipo: 'paragrafo', dados: { texto: 'uma vez' } }), true);

    // Segunda inserção do mesmo id (o que a hidratação de uma cópia local
    // faria): devolve false e não mexe no documento.
    assert.equal(inserirBloco(a, { id: 'p1', tipo: 'paragrafo', dados: { texto: 'outra' } }), false,
        'id repetido não pode inserir de novo');
    assert.equal(idsNaOrdem(a).length, 1, 'não pode duplicar na ordem');
    assert.equal(lerBloco(a, 'p1')!.dados.texto, 'uma vez', 'não pode sobrescrever o que já havia');

    sincronizar(a, b);
    assert.equal(idsNaOrdem(b).length, 1, 'o par também não pode ver bloco duplicado');
});

test('o meta é escrito uma única vez e o formato incompatível é recusado', () => {
    const a = criarDoc();
    assert.equal(inicializarMeta(a, { projetoId: 'p1' }), true, 'a primeira escrita acontece');
    assert.equal(inicializarMeta(a, { projetoId: 'outro' }), false, 'a segunda não sobrescreve');
    assert.equal(a.getMap('meta').get('projetoId'), 'p1', 'o projetoId não pode ter mudado');
    assert.deepEqual(conferirCompatibilidade(a), { ok: true, motivo: `formato ${VERSAO_FORMATO}` });

    // Um par com formato de outra versão não pode ser aceito em silêncio.
    const outro = criarDoc();
    inicializarMeta(outro, { projetoId: 'p1', versaoFormato: VERSAO_FORMATO + 1 });
    const veredito = conferirCompatibilidade(outro);
    assert.equal(veredito.ok, false, 'formato diferente tem de ser recusado');
    assert.match(veredito.motivo, /formato/);
});

test('digitar um caractere produz um update pequeno, não a string inteira', () => {
    // O item 10 do checklist exige aplicar DELTA, não reescrever o texto todo. A
    // prova no nível do esquema: um caractere inserido num texto longo gera um
    // update de dezenas de bytes — se o binder reescrevesse a string inteira, o
    // update cresceria com o tamanho do texto.
    const doc = criarDoc();
    const longo = 'a'.repeat(5000);
    inserirBloco(doc, { id: 'p1', tipo: 'paragrafo', dados: { texto: longo } });

    const updates = gravador(doc);
    doc.transact(() => textoDe(doc, 'p1')!.insert(2500, 'X'), 'teste');

    const bytes = updates.reduce((soma, { u }) => soma + u.byteLength, 0);
    assert.equal(updates.length, 1, 'uma tecla deve gerar um update');
    assert.ok(bytes < 200,
        `um caractere num texto de 5000 não pode custar ${bytes} bytes — seria reescrita inteira`);
    assert.equal(textoDe(doc, 'p1')!.toString().length, 5001);
});

test('remoção concorrente com edição converge e não deixa bloco órfão', () => {
    const { a, b } = doisPares();
    inserirBloco(a, { id: 'p1', tipo: 'paragrafo', dados: { texto: 'vai sumir' } });
    inserirBloco(a, { id: 'p2', tipo: 'paragrafo', dados: { texto: 'fica' } });
    sincronizar(a, b);

    const updatesA = gravador(a);
    const updatesB = gravador(b);

    removerBloco(a, 'p1');
    b.transact(() => textoDe(b, 'p1')!.insert(0, 'editado por B'), 'teste');

    for (const { u } of [...updatesB].reverse()) Y.applyUpdate(a, u);
    for (const { u } of updatesA) Y.applyUpdate(b, u);

    assert.deepEqual(idsNaOrdem(a), idsNaOrdem(b), 'a ordem tem de convergir');
    assert.deepEqual(idsNaOrdem(a), ['p2'], 'o bloco removido sai dos dois');
    assert.equal(lerBloco(a, 'p1'), null, 'não pode sobrar bloco órfão no mapa');
});

test('texto de parágrafo e código são Y.Text; metadados continuam simples', () => {
    const doc = criarDoc();
    inserirBloco(doc, {
        id: 'c1', tipo: 'codigo',
        dados: { codigo: 'print(1)', linguagem: 'julia', linhas: 1 },
    });
    assert.ok(textoDe(doc, 'c1', 'codigo') instanceof Y.Text, 'o código tem de ser Y.Text');
    assert.equal((blocos(doc).get('c1')!.get('dados') as Y.Map<unknown>).get('linguagem'), 'julia');
    assert.deepEqual(Object.keys(lerBloco(doc, 'c1')!.dados).sort(), ['codigo', 'linguagem', 'linhas']);
    assert.ok(CAMPOS_TEXTO_PADRAO.includes('titulo'));
    assert.equal(lerBloco(doc, 'c1')!.dados.codigo, 'print(1)');
    assert.equal(ordem(doc).length, 1);
});

test('movimentos concorrentes do mesmo bloco não criam IDs duplicados', () => {
    const { a, b } = doisPares();
    for (const id of ['x', 'y', 'z']) {
        inserirBloco(a, { id, tipo: 'paragrafo', dados: { texto: id } });
    }
    sincronizar(a, b);
    const updatesA = gravador(a);
    const updatesB = gravador(b);

    moverBloco(a, 'y', 0);
    moverBloco(b, 'y', 2);
    for (const { u } of [...updatesB].reverse()) Y.applyUpdate(a, u);
    for (const { u } of [...updatesA].reverse()) Y.applyUpdate(b, u);

    assert.deepEqual(idsNaOrdem(a), idsNaOrdem(b), 'os dois peers convergem');
    assert.equal(ordem(a).length, 3, 'o estado autoritativo mantém uma posição por ID');
    assert.equal(new Set(idsNaOrdem(a)).size, 3, 'a ordem lógica não duplica IDs');
    assert.deepEqual([...idsNaOrdem(a)].sort(), ['x', 'y', 'z']);
});

test('reconexão e replay de updates não duplicam movimentos concorrentes', () => {
    const { a, b } = doisPares();
    for (const id of ['x', 'y', 'z']) {
        inserirBloco(a, { id, tipo: 'paragrafo', dados: { texto: id } });
    }
    sincronizar(a, b);
    const updatesA = gravador(a);
    const updatesB = gravador(b);

    // Os peers movem o mesmo bloco enquanto desconectados.
    moverBloco(a, 'y', 0);
    moverBloco(b, 'y', 2);
    for (const { u } of [...updatesB].reverse()) Y.applyUpdate(a, u);
    for (const { u } of [...updatesA].reverse()) Y.applyUpdate(b, u);

    // Modelo de entrega repetida durante reconexão: Yjs precisa ser idempotente.
    for (const { u } of updatesA) Y.applyUpdate(b, u);
    for (const { u } of updatesB) Y.applyUpdate(a, u);

    assert.deepEqual(idsNaOrdem(a), idsNaOrdem(b), 'a ordem reconectada converge');
    assert.equal(ordem(a).length, 3, 'não existe slot estrutural duplicado');
    assert.equal(new Set(idsNaOrdem(a)).size, 3, 'o replay não duplica IDs');
});

test('remoção concorrente com movimento não deixa posição órfã', () => {
    const { a, b } = doisPares();
    for (const id of ['x', 'y', 'z']) {
        inserirBloco(a, { id, tipo: 'paragrafo', dados: { texto: id } });
    }
    sincronizar(a, b);
    const updatesA = gravador(a);
    const updatesB = gravador(b);

    removerBloco(a, 'y');
    moverBloco(b, 'y', 2);
    for (const { u } of updatesB) Y.applyUpdate(a, u);
    for (const { u } of updatesA) Y.applyUpdate(b, u);

    assert.deepEqual(idsNaOrdem(a), idsNaOrdem(b));
    assert.deepEqual(idsNaOrdem(a).sort(), ['x', 'z']);
    assert.equal(blocos(a).has('y'), false);
    assert.equal(blocos(b).has('y'), false);
});

test('migra cópia local v1 para o formato atual sem perder texto e limpa IDs repetidos', () => {
    const doc = criarDoc();
    doc.getMap('meta').set('projetoId', 'legado-1');
    doc.getMap('meta').set('versaoFormato', 1);
    const mapa = blocos(doc);
    for (const [id, texto] of [['b', 'texto B'], ['a', 'texto A'], ['c', 'órfão']]) {
        const dados = new Y.Map();
        const ytext = new Y.Text();
        ytext.insert(0, texto);
        dados.set('texto', ytext);
        mapa.set(id, new Y.Map([['id', id], ['tipo', 'paragrafo'], ['dados', dados]]));
    }
    doc.getArray('ordem').insert(0, ['b', 'a', 'b']);

    assert.equal(migrarFormatoLegado(doc), true);
    assert.equal(conferirCompatibilidade(doc).ok, true);
    assert.deepEqual(idsNaOrdem(doc), ['b', 'a', 'c']);
    assert.deepEqual(lerBlocks(doc).map((bloco) => bloco.dados.texto), ['texto B', 'texto A', 'órfão']);
    assert.equal(doc.getMap('meta').get('migradoDeFormato'), 1);
    assert.equal(doc.getArray('ordem').length, 3, 'histórico legado permanece intacto');
    assert.equal(migrarFormatoLegado(doc), false, 'a migração é idempotente');
});

test('migra o campo codigo legado de string atômica para Y.Text no formato atual', () => {
    const doc = criarDoc();
    const m = meta(doc);
    m.set('projetoId', 'legado-codigo');
    m.set('versaoFormato', 2);
    const dados = new Y.Map([['codigo', 'println(1)'], ['linguagem', 'julia']]);
    blocos(doc).set('c1', new Y.Map([
    ['id', 'c1'], ['tipo', 'codigo'], ['posicao', 0], ['dados', dados],
]));

    assert.equal(migrarFormatoLegado(doc), true);
    assert.ok(textoDe(doc, 'c1', 'codigo') instanceof Y.Text);
    assert.equal(textoDe(doc, 'c1', 'codigo')!.toString(), 'println(1)');
    assert.equal(lerBloco(doc, 'c1')!.dados.linguagem, 'julia');
    assert.equal(m.get('migradoDeFormato'), 2);
    assert.equal(conferirCompatibilidade(doc).ok, true);
});

test('formato desconhecido não é migrado automaticamente', () => {
    const doc = criarDoc();
    inicializarMeta(doc, { projetoId: 'futuro', versaoFormato: VERSAO_FORMATO + 1 });
    assert.equal(migrarFormatoLegado(doc), false);
    assert.equal(conferirCompatibilidade(doc).ok, false);
    assert.equal(meta(doc).get('versaoFormato'), VERSAO_FORMATO + 1);
});
