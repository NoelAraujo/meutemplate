// Cobertura do mapa de símbolos, ícones Phosphor Duotone e cores do ribbon.
// Garante que todo comando do ribbon tem ícone não vazio, cor própria e contraste
// adequado nos temas claro e escuro, e que a cor fica só no SVG do ícone.
//
//   node --test frontend/src/ui/ribbon-icones-cores.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MENUS, itensPlanos } from '../../svelte/src/menus/menus-da-barra.ts';
import { ordemDaPaleta } from '../blocks/registry/paleta.ts';
import {
  ACOES_MAPEADAS, ALVOS_MAPEADOS, CONTRASTE_MINIMO_DO_ICONE, FUNDO_CLARO_DO_RIBBON,
  FUNDO_ESCURO_DO_RIBBON, INSERCOES_MAPEADAS, SIMBOLOS_RIBBON, SIMBOLO_PADRAO,
  contrasteDeCores, corDoComando, desenhoDoSimbolo, desenhoUnicoDoSimbolo, iconeColorido,
  simboloDoComando, tomEscuroDoIcone, tonsDoComando,
} from './ribbon-icones.mts';

const fonte = (caminho) => readFileSync(new URL(caminho, import.meta.url), 'utf8');
const HEX = /^#[0-9A-F]{6}$/;

function comandosDasAcoes() {
  return ACOES_MAPEADAS.map((chave) => {
    if (chave.startsWith('clipboard:')) return { clipboard: chave.slice(10) };
    if (chave.startsWith('painel:')) return { painel: chave.slice(7) };
    if (chave.startsWith('tipografia:')) return { tipografia: chave.slice(11) };
    return { aparencia: true };
  });
}

function todosOsComandos() {
  return [
    ...ALVOS_MAPEADOS.map((seletor) => ({ seletor })),
    ...INSERCOES_MAPEADAS.map((insercao) => ({ insercao })),
    ...comandosDasAcoes(),
  ];
}

function idsDeMenu() {
  return MENUS.flatMap((menu) => itensPlanos(menu.itens))
    .filter((item) => item && typeof item === 'object' && 'id' in item && 'icone' in item)
    .map((item) => '#' + item.id);
}

function idsDeInsercao() {
  const foco = fonte('./foco-inserir.ts');
  const catalogo = foco.match(/catalogoInserirFoco[\s\S]*?\n\];/)?.[0] ?? '';
  const diretos = [...catalogo.matchAll(/id:'([\w-]+)'/g)].map((m) => m[1]);
  const extras = ['pretextuais', 'apendice', 'anexo', 'cientifico', 'exercicio-proposto', 'exercicio-resolvido'];
  return [...new Set([...diretos, ...ordemDaPaleta, ...extras])];
}

test('todo comando do ribbon tem entrada no mapa de ícones e cores', () => {
  const menus = idsDeMenu();
  assert.ok(menus.length >= 50, 'a extração dos itens de menu deixou de achar os comandos');
  assert.deepEqual(menus.filter((id) => !ALVOS_MAPEADOS.includes(id)), []);

  const editor = fonte('./ribbon-editor.ts');
  const seletores = [...editor.matchAll(/seletor: '([^']+)'/g)].map((m) => m[1]);
  assert.ok(seletores.length >= 4);
  assert.deepEqual(seletores.filter((s) => !ALVOS_MAPEADOS.includes(s)), []);

  const acoes = [
    ...[...editor.matchAll(/clipboard: '(\w+)'/g)].map((m) => 'clipboard:' + m[1]),
    ...[...editor.matchAll(/painel: '(\w+)'/g)].map((m) => 'painel:' + m[1]),
    ...[...editor.matchAll(/tipografia: '(\w+)'/g)].map((m) => 'tipografia:' + m[1]),
    ...(editor.includes('aparencia: true') ? ['aparencia'] : []),
  ];
  assert.deepEqual(acoes.filter((chave) => !ACOES_MAPEADAS.includes(chave)), []);

  const insercoes = idsDeInsercao();
  assert.ok(insercoes.length >= 28, 'a extração das inserções deixou de achar os comandos');
  const normalizar = (id) => (id.startsWith('pretextuais-') ? 'pretextuais' : id);
  assert.deepEqual(insercoes.filter((id) => !INSERCOES_MAPEADAS.includes(normalizar(id))), []);
});

test('todo comando resolvido tem desenho, cor válida e cor própria', () => {
  const comandos = todosOsComandos();
  const cores = new Set();
  for (const comando of comandos) {
    const simbolo = simboloDoComando(comando);
    const desenho = desenhoDoSimbolo(simbolo);
    assert.ok(desenho && /^<(path|g|rect|circle)\b/.test(desenho), `sem desenho para ${JSON.stringify(comando)}`);
    const cor = corDoComando(comando);
    assert.match(cor, HEX, `cor inválida para ${JSON.stringify(comando)}`);
    const tons = tonsDoComando(comando);
    assert.match(tons.escuro, HEX);
    assert.ok(contrasteDeCores(cor, FUNDO_CLARO_DO_RIBBON) >= CONTRASTE_MINIMO_DO_ICONE,
      `contraste claro baixo em ${JSON.stringify(comando)}: ${cor}`);
    assert.ok(contrasteDeCores(tons.escuro, FUNDO_ESCURO_DO_RIBBON) >= CONTRASTE_MINIMO_DO_ICONE,
      `contraste escuro baixo em ${JSON.stringify(comando)}: ${tons.escuro}`);
    assert.ok(contrasteDeCores(tons.escuro, '#202833') >= CONTRASTE_MINIMO_DO_ICONE,
      `contraste escuro (outros temas) baixo em ${JSON.stringify(comando)}: ${tons.escuro}`);
    cores.add(cor);
  }
  assert.equal(cores.size, comandos.length, 'cada comando deve ter cor própria');
});

const MAPA_VIVA = [
  ['#abrir-templates', 'layout', '#23538B'],
  ['#literal', 'text-aa', '#4B298E'],
  ['#modo-latex', 'code', '#1E7080'],
  ['#exemplo', 'file-arrow-down', '#228142'],
  ['#exemplo-atividades', 'drop', '#577E20'],
  ['#limpar', 'eraser', '#93271F'],
  ['#citacao-autor-data', 'quotes', '#22776F'],
  ['#citacao-numerico', 'list-numbers', '#2C2989'],
  ['#material-professor', 'chalkboard-teacher', '#855319'],
  ['#material-aluno', 'graduation-cap', '#1E6685'],
  ['#comparar-versoes', 'git-diff', '#862D86'],
  ['#material-somente-exercicios', 'list-checks', '#347B23'],
  ['#material-somente-texto-principal', 'file-text', '#2B4282'],
  ['#material-layout-uma-coluna', 'article', '#6F7C18'],
  ['#material-layout-duas-colunas', 'two-cols', '#8C4521'],
  ['#material-aluno-dica', 'lightbulb', '#847115'],
  ['#material-aluno-resolucao', 'check-square', '#237B5E'],
  ['#material-aluno-orientacao', 'chat-text', '#682E8A'],
  ['#material-aluno-enunciado', 'question', '#8D2551'],
];

test('os 19 comandos principais mantêm símbolos distintos e cores do esquema viva', () => {
  for (const [seletor, simbolo, cor] of MAPA_VIVA) {
    assert.ok(ALVOS_MAPEADOS.includes(seletor));
    assert.equal(simboloDoComando({ seletor }), simbolo, seletor);
    assert.equal(corDoComando({ seletor }), cor, seletor);
  }
});

test('desenhoUnicoDoSimbolo isola IDs de gradiente entre instâncias do mesmo ícone', () => {
  const colorido = SIMBOLOS_RIBBON.find((s) => iconeColorido(s));
  assert.ok(colorido, 'deve haver ícones Fluent Color');
  const a = desenhoUnicoDoSimbolo(colorido, 1);
  const b = desenhoUnicoDoSimbolo(colorido, 2);
  assert.notEqual(a, b);
  assert.match(a, new RegExp(`id="fc-${colorido}-1-g0"`));
  assert.match(b, new RegExp(`id="fc-${colorido}-2-g0"`));
});

test('pré-textuais de qualquer perfil usam o mesmo ícone e a mesma cor', () => {
  const base = { insercao: 'pretextuais' };
  for (const perfil of ['ita', 'fapesp', 'unip', 'unifesp', 'usp-ifsc']) {
    const c = { insercao: `pretextuais-${perfil}` };
    assert.equal(simboloDoComando(c), simboloDoComando(base));
    assert.equal(corDoComando(c), corDoComando(base));
  }
});

test('fallback continua válido e a sobrescrita de símbolo não troca a cor do destino', () => {
  const desconhecido = { seletor: '#comando-inexistente' };
  assert.equal(simboloDoComando(desconhecido), SIMBOLO_PADRAO);
  assert.match(desenhoDoSimbolo(SIMBOLO_PADRAO), /^<(path|g|rect|circle)\b/);
  assert.match(corDoComando(desconhecido), HEX);
  assert.match(tonsDoComando(desconhecido).escuro, HEX);
  const base = { insercao: 'secao' };
  const comSobrescrita = { insercao: 'secao', simbolo: 'type-h1' };
  assert.equal(simboloDoComando(comSobrescrita), 'type-h1');
  assert.equal(corDoComando(comSobrescrita), corDoComando(base));
});

test('todos os desenhos são SVG puro (Fluent Color / Fluent Filled), sem script nem recurso externo', () => {
  assert.ok(SIMBOLOS_RIBBON.length >= 60);
  let coloridos = 0;
  for (const simbolo of SIMBOLOS_RIBBON) {
    const desenho = desenhoDoSimbolo(simbolo);
    assert.match(desenho, /^<(path|g|rect|circle)\b/, simbolo);
    assert.doesNotMatch(desenho, /<script|href=|https?:/i, simbolo);
    if (iconeColorido(simbolo)) coloridos++;
  }
  assert.ok(coloridos >= 50, `esperava maioria Fluent Color, achei ${coloridos}`);
});

test('o ribbon usa viewBox 24, pinta só o SVG do ícone e neutraliza a cor no desabilitado', () => {
  const editor = fonte('./ribbon-editor.ts');
  const linhaDoIcone = editor.split('\n').find((linha) => linha.includes('desenhoUnicoDoSimbolo('));
  assert.ok(linhaDoIcone, 'o template do ícone do ribbon deve usar o viewBox 24');
  assert.match(linhaDoIcone, /<svg viewBox="0 0 24 24"[^>]*style="--ribbon-icone-cor:/);
  assert.doesNotMatch(linhaDoIcone, /style="--ribbon-icone:/, 'a cor não pode sombrear a variável de tamanho --ribbon-icone');
  assert.doesNotMatch(editor, /b\.style\.setProperty\(['"]--ribbon-icone-cor/);

  const css = fonte('../../css/ribbon-editor.css');
  assert.match(css, /\.ribbon-ferramenta svg\{[^}]*color:var\(--ribbon-icone-cor,currentColor\)/);
  assert.match(css, /\.ribbon-ferramenta:disabled svg\{color:inherit\}/);
  assert.match(css, /\.ribbon-ferramenta:disabled svg\[data-icone-colorido="sim"\]\{filter:grayscale\(1\) opacity\(\.52\)\}/);
  assert.match(css, /:root\[data-tema="escuro"\] \.ribbon-editor \.ribbon-ferramenta svg\{color:var\(--ribbon-icone-cor-escuro/);
  assert.match(css, /:root\[data-tema="escuro"\] \.ribbon-editor \.ribbon-ferramenta:disabled svg\{color:inherit\}/);
});

test('a atribuição MIT da Microsoft Fluent UI está registrada', () => {
  const licenca = fonte('../../icones/fluentui-MIT.txt');
  assert.match(licenca, /MIT License/);
  assert.match(licenca, /Copyright \(c\) Microsoft Corporation/);
  const notice = fonte('../../../NOTICE');
  assert.match(notice, /frontend\/src\/ui\/ribbon-icones\.mts\s+desenhos dos Microsoft Fluent UI System Icons/);
  assert.match(notice, /frontend\/icones\/fluentui-MIT\.txt/);
});

test('o tom escuro sobe o contraste sem reaproveitar o tom claro', () => {
  for (const comando of todosOsComandos()) {
    const cor = corDoComando(comando);
    const escuro = tomEscuroDoIcone(cor);
    assert.notEqual(escuro, cor, `o tema escuro reaproveitou o tom claro em ${cor}`);
    assert.ok(contrasteDeCores(escuro, FUNDO_ESCURO_DO_RIBBON) >= 4.5);
  }
});
