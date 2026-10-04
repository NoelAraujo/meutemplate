import test from 'node:test';
import assert from 'node:assert/strict';
import { instalarDomFalso } from '../test-dom.mts';
import { Y } from '../../vendor/cola/cola.mjs';
import { criarDoc, inserirBloco, lerBloco, sincronizar, textoDe, meta, blocos,
    migrarFormatoLegado, VERSAO_FORMATO } from './doc.ts';
import { publicarCampo, publicarColuna } from './dados.ts';
import * as st from '../state.ts';

instalarDomFalso();
const { blocks } = await import('../blocks/registry.ts');

for (const [tipo, definicao] of Object.entries(blocks)) {
    test(`${tipo}: todos os campos de dados são publicados e aplicados no outro documento`, () => {
        const a = criarDoc(); const b = criarDoc();
        const bloco = { id: tipo, tipo, dados: structuredClone(definicao.defaults) };
        inserirBloco(a, bloco); sincronizar(a, b);
        for (const [campo, valor] of Object.entries(bloco.dados)) {
            (bloco.dados as Record<string, any>)[campo] = typeof valor === 'string' ? `${valor} teste`
    : typeof valor === 'boolean' ? !valor
        : typeof valor === 'number' ? valor + 1
            : Array.isArray(valor) ? [...valor, { teste: campo }]
                : { ...valor, teste: campo };
            assert.ok(publicarCampo(a, bloco, campo) > 0, campo);
            sincronizar(a, b);
            assert.deepEqual((lerBloco(b, tipo)!.dados as Record<string, any>)[campo], (bloco.dados as Record<string, any>)[campo], campo);
            assert.equal(publicarCampo(a, bloco, campo), 0, `${campo}: sem eco`);
        }
        a.destroy(); b.destroy();
    });
}

test('migra formato 3 preservando textos existentes e convertendo títulos e resumo', () => {
    const doc = criarDoc();
    meta(doc).set('versaoFormato', 3);
    const texto = new Y.Text('corpo original');
    const dados = new Y.Map([['texto', texto], ['titulo', 'título original'],
    ['resumo', 'resumo original'], ['autores', ['Ana']], ['ano', '2026']]);
    blocos(doc).set('p', new Y.Map([['tipo', 'pretextuais-ita'], ['dados', dados], ['posicao', 0]]));
    assert.equal(migrarFormatoLegado(doc), true);
    assert.equal(textoDe(doc, 'p', 'texto'), texto);
    assert.equal(textoDe(doc, 'p', 'titulo')!.toString(), 'título original');
    assert.equal(textoDe(doc, 'p', 'resumo')!.toString(), 'resumo original');
    assert.deepEqual(lerBloco(doc, 'p')!.dados.autores, ['Ana']);
    assert.equal(meta(doc).get('versaoFormato'), VERSAO_FORMATO);
    assert.equal(migrarFormatoLegado(doc), false);
    doc.destroy();
});

test('edições concorrentes de título preservam as duas inserções', () => {
    const a = criarDoc(); const b = criarDoc();
    inserirBloco(a, { id: 'p', tipo: 'pretextuais-ita', dados: { titulo: 'base' } });
    sincronizar(a, b);
    publicarCampo(a, { id: 'p', dados: { titulo: 'base Ana' } }, 'titulo');
    publicarCampo(b, { id: 'p', dados: { titulo: 'base Beto' } }, 'titulo');
    sincronizar(a, b);
    const titulo = textoDe(a, 'p', 'titulo')!.toString();
    assert.equal(titulo, textoDe(b, 'p', 'titulo')!.toString());
    assert.ok(titulo.includes('Ana') && titulo.includes('Beto'));
    a.destroy(); b.destroy();
});

test('autores e células de prancha publicam seu campo de topo sem criar chaves espúrias', () => {
    const a = criarDoc(); const b = criarDoc();
    const bloco = { id: 'p', tipo: 'prancha', dados: {
        autores: ['Ana'], linhas: [{ id: 'l0', codigo: { codigo: 'inicial' } }],
    } };
    inserirBloco(a, bloco); sincronizar(a, b);
    bloco.dados.autores[0] = 'Ana Maria';
    bloco.dados.linhas[0].codigo.codigo = 'print(2)';
    publicarCampo(a, bloco, 'autores.0');
    publicarCampo(a, bloco, 'linhas.l0.codigo.codigo');
    sincronizar(a, b);
    assert.deepEqual(lerBloco(b, 'p')!.dados, bloco.dados);
    assert.deepEqual(Object.keys(lerBloco(b, 'p')!.dados).sort(), ['autores', 'linhas']);
    a.destroy(); b.destroy();
});

test('o estado notifica edição local aninhada e suprime publicação de hidratação remota', () => {
    st.carregarDocumento({ blocks: [{ id: 'p', tipo: 'pretextuais-ita', dados: { autores: ['Ana'] } }] });
    const eventos: string[] = [];
    const sair = st.observarDados(({ campo }) => eventos.push(campo));
    try {
        st.updateDados('p', 'autores.0', 'Ana Maria');
        assert.equal(st.lerDados(st.blocoPorId('p')!, 'autores.0'), 'Ana Maria');
        st.updateDados('p', 'titulo', 'remoto', { remoto: true });
        assert.deepEqual(eventos, ['autores.0']);
    } finally { sair(); }
});

test('campo de texto opcional e mudança de coluna são persistidos e sincronizados', () => {
    const a = criarDoc(); const b = criarDoc();
    const bloco = { id: 'p', tipo: 'equacao', dados: { latex: 'x=1' } };
    inserirBloco(a, bloco); sincronizar(a, b);
    (bloco.dados as Record<string, any>).legenda = 'Legenda nova';
    assert.equal(publicarCampo(a, bloco, 'legenda'), 1);
    assert.ok(textoDe(a, 'p', 'legenda') instanceof Y.Text);
    (bloco as Record<string, any>).coluna = 'nota';
    assert.equal(publicarColuna(a, bloco), 1);
    sincronizar(a, b);
    assert.deepEqual(lerBloco(b, 'p'), bloco);
    a.destroy(); b.destroy();
});

test('hidratação devolve dados compostos independentes do Y.Doc', () => {
    const a = criarDoc(); const b = criarDoc();
    inserirBloco(a, { id: 'p', tipo: 'pretextuais-ita', dados: { autores: ['Ana'] } });
    sincronizar(a, b);
    const local = lerBloco(a, 'p');
    local!.dados.autores[0] = 'Ana Maria';
    assert.deepEqual(lerBloco(a, 'p')!.dados.autores, ['Ana']);
    assert.equal(publicarCampo(a, local!, 'autores.0'), 1);
    sincronizar(a, b);
    assert.deepEqual(lerBloco(b, 'p')!.dados.autores, ['Ana Maria']);
    a.destroy(); b.destroy();
});

test('campos opcionais da ficha e dos cinco autores também usam Y.Text', () => {
    const doc = criarDoc();
    const bloco = { id: 'p', tipo: 'pretextuais-ita', dados: {} };
    inserirBloco(doc, bloco);
    for (const campo of ['folhas', 'assuntosCip', 'enderecoAutor1', 'localAutor5']) {
        (bloco.dados as Record<string, any>)[campo] = 'teste';
        publicarCampo(doc, bloco, campo);
        assert.ok(textoDe(doc, 'p', campo) instanceof Y.Text, campo);
    }
    doc.destroy();
});
