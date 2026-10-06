// A COERÊNCIA DO MECANISMO DE APÊNDICE/ANEXO entre os três lugares que o usam.
//
// Este teste existe por causa de uma divergência real: o `artbook.py` gravado na
// pasta do projeto só conhecia a UNIP e RECUSAVA o `_posTextual` que a skill da
// UNIFESP mandava usar. A skill e o script eram entregues juntos, e diziam coisas
// diferentes. Agora o esquema tem FONTE ÚNICA (`perfis/pos-textuais.mts`), e é
// esta a verificação de que ninguém voltou a escrever a lista em separado:
//
//   catálogo (os campos do bloco) ⇄ fonte única ⇄ regras da skill ⇄ artbook.py
//
// Um template novo com apêndice no modelo oficial só passa quando as quatro
// pontas concordam.
import test from 'node:test';
import assert from 'node:assert/strict';
import { perfisBase } from '../perfis/documento.mts';
import { tiposDoPerfil } from '../blocks/catalogo.mts';
import { POS_TEXTUAIS_POR_PERFIL } from '../perfis/pos-textuais.mts';
import { montarRegrasDoTemplate } from './instrucoes.mts';
import { gerarCliPython } from './cli-python.mts';

/** A tabela que o `artbook.py` gerado carrega, lida do próprio arquivo. */
function tabelaDaCli() {
  const fonte = gerarCliPython(1);
  const bruto = /POS_TEXTUAIS = json\.loads\(r'''(.*?)'''\)/su.exec(fonte);
  assert.ok(bruto, 'a CLI gerada precisa carregar POS_TEXTUAIS');
  return JSON.parse(bruto[1]);
}

test('a CLI gerada carrega exatamente os perfis da fonte única', () => {
  const cli = tabelaDaCli();
  assert.deepEqual(Object.keys(cli).sort(), Object.keys(POS_TEXTUAIS_POR_PERFIL).sort(),
    'a tabela do artbook.py e perfis/pos-textuais.mts divergiram');
  for (const [perfil, esquema] of Object.entries(POS_TEXTUAIS_POR_PERFIL)) {
    assert.deepEqual(cli[perfil], { ...esquema }, `${perfil}: o esquema da CLI difere da fonte única`);
  }
});

test('a fonte única aponta para um bloco pré-textual que existe no perfil', () => {
  for (const [perfil, esquema] of Object.entries(POS_TEXTUAIS_POR_PERFIL)) {
    const tipos = tiposDoPerfil(perfil);
    const ancora = tipos.find((t) => (t.chaveCurta ?? t.tipo) === esquema.tipo);
    assert.ok(ancora, `${perfil}: o esquema ancora em "${esquema.tipo}", que o perfil não tem`);
    const campos = Object.keys(ancora.defaults);
    assert.ok(campos.includes('temApendice'), `${perfil}: o bloco ${ancora.tipo} não tem os campos de apêndice`);
    assert.ok(campos.includes('temAnexo'), `${perfil}: o bloco ${ancora.tipo} não tem os campos de anexo`);
  }
});

test('todo template com apêndice no bloco ensina o mecanismo — e nenhum sem ele ensina', () => {
  for (const perfil of perfisBase) {
    const bloco = tiposDoPerfil(perfil.id).find((t) => t.tipo.startsWith('pretextuais-'));
    if (!bloco) continue;
    const temMecanismo = Object.keys(bloco.defaults).includes('temApendice');
    const regras = montarRegrasDoTemplate(perfil.id);
    const esquema = POS_TEXTUAIS_POR_PERFIL[perfil.id];
    if (temMecanismo) {
      assert.ok(esquema, `${perfil.id}: o bloco tem apêndice e o perfil ficou fora de perfis/pos-textuais.mts`);
      assert.equal(esquema.tipo, bloco.chaveCurta ?? bloco.tipo,
        `${perfil.id}: o esquema precisa ancorar no bloco pré-textual do perfil`);
      assert.match(regras, /_posTextual/u, `${perfil.id}: a skill precisa ensinar o _posTextual`);
      assert.ok(regras.includes(esquema.apendice), `${perfil.id}: a skill precisa citar o grupo ${esquema.apendice}`);
      assert.ok(regras.includes(esquema.anexo), `${perfil.id}: a skill precisa citar o grupo ${esquema.anexo}`);
      assert.ok(regras.includes('temApendice') && regras.includes('temAnexo'),
        `${perfil.id}: a skill precisa citar os interruptores temApendice/temAnexo`);
    } else {
      assert.equal(esquema, undefined,
        `${perfil.id}: não tem apêndice no bloco pré-textual, não pode estar na fonte única`);
      assert.doesNotMatch(regras, /__apendice-/u,
        `${perfil.id}: sem o mecanismo, a skill não pode dar a receita de apêndice`);
    }
  }
});

test('o perfil com apêndice cita o rótulo do próprio esquema', () => {
  // USP e UNIP usam LETRA; a UNIFESP usa NÚMERO. A skill tem de dizer o mesmo
  // que o validador cobra, senão o agente escreve `"letra":"1"` onde se espera
  // `"letra":"A"` (ou o contrário).
  assert.match(montarRegrasDoTemplate('usp-ifsc'), /LETRA/u);
  assert.match(montarRegrasDoTemplate('tcc-unip'), /letra/iu);
  assert.match(montarRegrasDoTemplate('tese-unifesp'), /NÚMEROS consecutivos/u);
});
