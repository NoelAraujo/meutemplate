// filepath: frontend/src/cola/reconexao.test.mjs
// ============================================================================
// AS QUATRO SITUAÇÕES EM QUE O REENCONTRO NÃO ACONTECE SOZINHO — e a solução
// de cada uma, provada aqui.
//
// O desenho normal não guarda NADA no servidor: o endereço da sala (id sorteado
// + senha) mora no `localStorage` de cada navegador, indexado pelo projeto, e o
// documento mora no `y-indexeddb`. O sinalizador só apresenta os pares.
// Isso funciona — e é o que estes testes confirmam — desde que o navegador
// ainda tenha o mapa local e os dois estejam online ao mesmo tempo.
//
// Quando uma dessas duas coisas falta, o reencontro precisa de outro caminho:
//
//   1. APARELHO NOVO      -> o arquivo `.artbook` leva o endereço da sala
//   2. DADOS LIMPOS /     -> o convite (`?cola=…`) leva o endereço
//      ABA ANÔNIMA
//   3. NUNCA ONLINE       -> a união de pacotes resolve, e o arquivo unido
//      AO MESMO TEMPO        continua levando o endereço
//   4. SALA COM SENHA     -> a senha viaja no convite, no fragmento
//
//   node --test src/cola/reconexao.test.mjs
// ============================================================================

import test from 'node:test';
import assert from 'node:assert/strict';

import {
    criarDoc,
    idsNaOrdem,
    inicializarMeta,
    inserirBloco,
    textoDe,
} from './doc.ts';
import { CHAVE_MAPA, conviteDe, lerConvite, mapaDeSalas } from './sala.ts';
import {
    abrirPacote,
    empacotar,
    lerPacote,
    serializarPacote,
    unirPacotes,
} from './pacote.mts';

/** Armazenamento de mentira, com a mesma cara do localStorage. */
const armazenamentoFalso = (inicial = null) => {
    const dados = new Map();
    if (inicial !== null) dados.set(CHAVE_MAPA, inicial);
    return {
        getItem: (chave) => (dados.has(chave) ? dados.get(chave) : null),
        setItem: (chave, valor) => dados.set(chave, String(valor)),
    };
};

const docDoProjeto = () => {
    const doc = criarDoc();
    inicializarMeta(doc, { projetoId: 'meu-tcc' });
    inserirBloco(doc, { id: 'p1', tipo: 'paragrafo', dados: { texto: 'Introdução.' } });
    return doc;
};

test('1. aparelho novo: o arquivo .artbook leva o endereço da sala', () => {
    // O problema: o endereço mora no localStorage, por projeto. Num computador
    // novo o armazenamento está vazio — e a sala NÃO pode ser adivinhada, porque
    // o id é sorteado de 16 bytes e não deriva do projeto (de propósito: assim o
    // sinalizador nunca aprende o nome do projeto).
    const mapa = mapaDeSalas(armazenamentoFalso());
    assert.equal(mapa.ler('meu-tcc'), null, 'sem nada guardado, não se sabe a sala');

    // A solução: o pacote carrega a sala e o sinalizador no manifesto.
    const pacote = empacotar(docDoProjeto(), {
        sala: 'sala-abc',
        sinalizacao: 'wss://sinal.example',
    });
    assert.equal(pacote.manifesto.sala, 'sala-abc');
    assert.equal(pacote.manifesto.sinalizacao, 'wss://sinal.example');

    // E sobrevive à ida e volta pelo arquivo.
    const lido = lerPacote(serializarPacote(pacote));
    assert.equal(lido.ok, true, lido.ok ? '' : lido.erro);
    assert.equal(lido.pacote.manifesto.sala, 'sala-abc', 'o endereço atravessou o arquivo');
    assert.equal(lido.pacote.manifesto.sinalizacao, 'wss://sinal.example');

    // Ao abrir o arquivo, o app grava o endereço no mapa: da próxima vez já
    // reconecta sozinho, sem arquivo nenhum.
    mapa.gravar('meu-tcc', { sala: lido.pacote.manifesto.sala });
    assert.deepEqual(mapa.ler('meu-tcc'), { sala: 'sala-abc', senha: null });
});

test('2. dados limpos ou aba anônima: o convite basta para remontar o endereço', () => {
    // O problema: limpar os dados do site (ou usar aba anônima) apaga o mapa, e
    // com ele o endereço. Não há como perguntar ao servidor: ele nunca soube.
    const mapa = mapaDeSalas(armazenamentoFalso());
    assert.equal(mapa.ler('meu-tcc'), null);

    // A solução: o convite carrega o endereço inteiro. Ele é a própria URL que
    // o app já escreve com `history.replaceState`, então basta reabrir o link.
    const link = conviteDe({
        url: 'https://editor.example/',
        sala: 'sala-abc',
        projetoId: 'meu-tcc',
        urlSinalizacao: 'wss://sinal.example',
    });
    const convite = lerConvite(link);
    assert.deepEqual(convite, {
        sala: 'sala-abc',
        projetoId: 'meu-tcc',
        urlSinalizacao: 'wss://sinal.example',
        senha: null,
    });

    // E o app volta a gravar no mapa, então o acesso seguinte já é sozinho.
    mapa.gravar(convite.projetoId, { sala: convite.sala, senha: convite.senha });
    assert.deepEqual(mapa.ler('meu-tcc'), { sala: 'sala-abc', senha: null });

    // Sem convite, a resposta é "não sei" — nunca um palpite.
    assert.equal(lerConvite('https://editor.example/'), null);
    assert.equal(lerConvite('isso não é uma url'), null);
});

test('3. sem estarem online juntos: a união resolve, e leva o endereço consigo', () => {
    // O problema: o sinalizador não guarda recado. Se os dois nunca estiverem
    // online ao mesmo tempo, nada é trocado pela rede — em nenhum momento.
    const pacoteBase = empacotar(docDoProjeto(), {
        sala: 'sala-abc',
        sinalizacao: 'wss://sinal.example',
    });

    // Dia 1: a Ana edita e exporta.
    const dia1 = abrirPacote(pacoteBase);
    textoDe(dia1, 'p1').insert(11, ' Ana revisou.');
    const pacoteAna = empacotar(dia1, { sala: 'sala-abc', sinalizacao: 'wss://sinal.example' });

    // Dia 2: o Bruno edita sem nunca ter falado com ela.
    const dia2 = abrirPacote(pacoteBase);
    inserirBloco(dia2, { id: 'p2', tipo: 'paragrafo', dados: { texto: 'Método.' } });
    const pacoteBruno = empacotar(dia2, { sala: 'sala-abc', sinalizacao: 'wss://sinal.example' });

    // Dia 3: alguém une os dois arquivos, sem rede nenhuma e em qualquer ordem.
    const uniao = unirPacotes([pacoteAna, pacoteBruno]);
    const resultado = abrirPacote(uniao);
    assert.deepEqual(idsNaOrdem(resultado), ['p1', 'p2'], 'as duas contribuições estão lá');
    assert.equal(textoDe(resultado, 'p1').toString(), 'Introdução. Ana revisou.');

    // E o arquivo unido ainda carrega o endereço: depois de se juntarem por
    // arquivo, eles voltam para a MESMA sala.
    assert.equal(uniao.manifesto.sala, 'sala-abc');
    assert.equal(uniao.manifesto.sinalizacao, 'wss://sinal.example');
});

test('4. sala com senha: a senha viaja no convite, e no fragmento', () => {
    // O problema: a senha também é local. Num aparelho novo chega o endereço,
    // mas não a senha — e a entrada é recusada.
    const link = conviteDe({
        url: 'https://editor.example/',
        sala: 'sala-abc',
        projetoId: 'meu-tcc',
        urlSinalizacao: 'wss://sinal.example',
        senha: 'segredo do grupo',
    });

    // A senha vai no FRAGMENTO: o fragmento não é enviado ao servidor nem entra
    // no `Referer`, então o sinalizador nunca a vê.
    const url = new URL(link);
    assert.equal(url.searchParams.get('senha'), null, 'a senha não pode ir na query');
    assert.match(url.hash, /senha=/, 'a senha vai no fragmento');

    const convite = lerConvite(link);
    assert.equal(convite.senha, 'segredo do grupo', 'a senha volta inteira, com espaços');

    // E o mapa passa a lembrar dela: na próxima vez ninguém precisa do link.
    const mapa = mapaDeSalas(armazenamentoFalso());
    mapa.gravar('meu-tcc', { sala: convite.sala, senha: convite.senha });
    assert.deepEqual(mapa.ler('meu-tcc'), { sala: 'sala-abc', senha: 'segredo do grupo' });

    // Convite sem senha continua sendo convite — sala aberta é o caso comum.
    const aberto = lerConvite(conviteDe({ url: 'https://editor.example/', sala: 'sala-abc' }));
    assert.equal(aberto.senha, null);
    assert.equal(aberto.sala, 'sala-abc');
});
