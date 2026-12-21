import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHAVES_CORES, TEMAS_EDITOR, aparenciaPadrao, importarAparencia,
  lerAparenciaSalva, serializarAparenciaLocal, cssDaAparencia, temaDaPaleta, temaDoPerfil, aparenciaDoPerfil, coresEscurasDoTema,
} from './aparencia-editor-modelo.mts';

test('todos os temas sobrevivem ao JSON sem perder contraste, cores ou raios', () => {
  assert.equal(new Set(TEMAS_EDITOR.map(t => t.id)).size, TEMAS_EDITOR.length);
  for (const tema of TEMAS_EDITOR) {
    const estado = { version: 1, colors: tema.colors, cardRadius: 0, pageRadius: 16 };
    assert.deepEqual(importarAparencia(JSON.stringify(estado)), estado);
    assert.equal(temaDaPaleta(estado.colors), tema.id);
    assert.deepEqual(Object.keys(estado.colors).sort(), [...CHAVES_CORES].sort());
  }
});

test('paleta parcial preserva ajustes locais e não importa a cor do papel do mockup', () => {
  const anterior = { ...aparenciaPadrao(), cardRadius: 3, pageRadius: 0 };
  const next = importarAparencia({ colors: { accent: '#ABCDEF', paper: '#000000', ink: '#ffffff' } }, anterior);
  assert.equal(next.colors.accent, '#abcdef');
  assert.equal(next.colors.canvas, anterior.colors.canvas);
  assert.equal(next.cardRadius, 3);
  assert.equal(next.pageRadius, 0);
  assert.equal('paper' in next.colors, false);
  assert.equal('ink' in next.colors, false);
  assert.equal(anterior.colors.accent, '#1456cc');
});

test('rejeita entradas inválidas atomicamente, inclusive raios e versões', () => {
  const anterior = aparenciaPadrao();
  const original = structuredClone(anterior);
  for (const payload of [null, [], 'null', '{', { colors: {} }, { colors: [] }, { accent: 'red' }, { accent: '#fff' }, { accent: '#000000; color:red' }, { accent: '#000000', version: 2 }, ...[-1, 17, 2.5, '4', null].map(cardRadius => ({ colors: { accent: '#123456' }, cardRadius }))]) {
    assert.throws(() => importarAparencia(payload, anterior));
    assert.deepEqual(anterior, original);
  }
});

test('preferências corrompidas voltam ao padrão sem bloquear o boot', () => {
  assert.deepEqual(lerAparenciaSalva('{'), aparenciaPadrao());
  assert.deepEqual(lerAparenciaSalva(null), aparenciaPadrao());
});

test('CSS exportado contém só tokens da interface e raios da prévia', () => {
  const css = cssDaAparencia(aparenciaPadrao());
  assert.match(css, /--editor-accent: #1456cc;/);
  assert.match(css, /--editor-raio-paginas: 0px;/);
  assert.doesNotMatch(css, /--papel|--ink|--paper|\.papel|@page/);
});

function contraste(a, b) {
  const luminancia = cor => {
    const [r,g,b] = cor.match(/[a-f0-9]{2}/gi).map(v => parseInt(v,16)/255)
      .map(v => v <= .04045 ? v/12.92 : ((v+.055)/1.055)**2.4);
    return .2126*r + .7152*g + .0722*b;
  };
  const [clara,escura] = [luminancia(a),luminancia(b)].sort((a,b)=>b-a);
  return (clara+.05)/(escura+.05);
}

test('temas institucionais cobrem os templates e preservam escolhas manuais até a troca', () => {
  assert.deepEqual(TEMAS_EDITOR.map(t => t.id), ['meutemplate','ita','usp','unip','unifesp','fapesp']);
  for (const [perfil,id] of [['artbook','meutemplate'],['pagina-limpa','meutemplate'],['tg-ita','ita'],['tese-ita','ita'],['usp-ifsc','usp'],['usp-ifsc-en','usp'],['tcc-unip','unip'],['tese-unifesp','unifesp'],['fapesp-regular','fapesp'],['fapesp-bolsas','fapesp']]) {
    assert.equal(temaDoPerfil(perfil).id,id);
  }
  const ita = aparenciaDoPerfil(aparenciaPadrao(), 'tg-ita');
  assert.deepEqual(ita.colors, aparenciaPadrao().colors);
  const manual = { ...ita, colors: { ...temaDoPerfil('usp-ifsc').colors } };
  const salvo = lerAparenciaSalva(JSON.stringify(manual));
  assert.deepEqual(aparenciaDoPerfil(salvo, 'tg-ita').colors, manual.colors);
  assert.deepEqual(aparenciaDoPerfil(salvo, 'tese-ita').colors, ita.colors);
  assert.equal(aparenciaDoPerfil(salvo, 'tcc-unip').temaTemplate, 'meutemplate');
});

test('todos os temas claros e escuros têm contraste legível nos controles e na estrutura', () => {
  for (const tema of TEMAS_EDITOR) for (const c of [tema.colors,coresEscurasDoTema(tema)]) {
    for (const [texto,fundo] of [['titleText','title'],['text','ribbon'],['muted','ribbon'],['text','panel'],['muted','panel'],['text','selected'],['onAccent','accent']]) {
      assert.ok(contraste(c[texto],c[fundo]) >= 4.5, `${tema.id}: ${texto}/${fundo}`);
    }
  }
});

test('a antiga paleta USP é atualizada sem apagar cores personalizadas', () => {
  const antiga = { ...aparenciaPadrao(), colors: {
    title: '#1b3a6b', titleText: '#ffffff', ribbon: '#ffffff', panel: '#eef6f7',
    canvas: '#163c47', text: '#183c48', muted: '#496773', border: '#c9dde1',
    accent: '#007884', onAccent: '#ffffff', selected: '#d8eef0',
  } };
  assert.deepEqual(lerAparenciaSalva(JSON.stringify(antiga)).colors, temaDoPerfil('usp-ifsc').colors);
  const personalizada = { ...antiga, colors: { ...antiga.colors, accent: '#123456' } };
  assert.deepEqual(lerAparenciaSalva(JSON.stringify(personalizada)), personalizada);
});

test('migra o antigo raio padrão somente no armazenamento local anterior à interface curva', () => {
  const antigo = { ...aparenciaPadrao(), cardRadius: 5, pageRadius: 3 };
  antigo.colors.accent = '#123456';
  assert.deepEqual(lerAparenciaSalva(JSON.stringify(antigo)), { ...antigo, cardRadius: 16 });
  assert.deepEqual(lerAparenciaSalva(serializarAparenciaLocal(antigo)), antigo);
  assert.deepEqual(importarAparencia(antigo), antigo);
  for (const cardRadius of [0, 3, 12]) {
    assert.equal(lerAparenciaSalva(JSON.stringify({ ...antigo, cardRadius })).cardRadius, cardRadius);
  }
});
