import test from 'node:test';
import assert from 'node:assert/strict';
import { SECOES_FAPESP_BOLSAS, secoesFapespAusentes } from './roteiro-fapesp.mts';
test('roteiro de bolsas cria todos os títulos na ordem oficial, inclusive com identificação já existente', () => {
  assert.deepEqual(secoesFapespAusentes('fapesp-bolsas', [{tipo:'pretextuais-fapesp',dados:{resumo:'Texto já escrito.'}}]), [...SECOES_FAPESP_BOLSAS]);
});
test('completar o roteiro preserva seções existentes sem duplicar títulos', () => {
  const blocos=SECOES_FAPESP_BOLSAS.map(titulo=>({tipo:'secao',dados:{titulo}}));
  assert.deepEqual(secoesFapespAusentes('fapesp-bolsas',blocos),[]);
  assert.deepEqual(secoesFapespAusentes('fapesp-bolsas',blocos.slice(0,3)),['Material e métodos','Forma de análise dos resultados']);
  assert.deepEqual(secoesFapespAusentes('artbook',[]),[]);
});
test('seção ausente entra antes da próxima seção obrigatória e antes da bibliografia', async () => {
  const { indiceDaSecaoFapesp } = await import('./roteiro-fapesp.mts');
  const blocos=[{tipo:'pretextuais-fapesp'},{tipo:'secao',dados:{titulo:'Objetivos'}},{tipo:'paragrafo',dados:{texto:'Objetivo já redigido.'}},{tipo:'referencia'}];
  assert.equal(indiceDaSecaoFapesp('fapesp-bolsas','Introdução e justificativa',blocos),1);
  assert.equal(indiceDaSecaoFapesp('fapesp-bolsas','Material e métodos',blocos),3);
});
