import { test } from 'node:test';
import assert from 'node:assert/strict';
import { zipSync, strToU8 } from 'fflate';
import { empacotarProjeto, abrirPacote } from './arquivo-projeto.mts';

const texto = '{"d":{"imagem":"imagens/foto-1.jpg"}}\n{"d":{"texto":"veja imagens/foto-2.png."}}\n';

test('o arquivo leva o projeto e as fotos, byte a byte, e volta igual', async () => {
  const fotos = { 'foto-1.jpg': new Uint8Array([1, 2, 3]), 'foto-2.png': new Uint8Array([4, 5]) };
  const { bytes, faltando } = await empacotarProjeto(texto, async (nome) => fotos[nome] ?? null);
  assert.deepEqual(faltando, []);
  const aberto = await abrirPacote(bytes);
  assert.equal(aberto.texto, texto);
  assert.deepEqual([...aberto.imagens.keys()].sort(), ['foto-1.jpg', 'foto-2.png']);
  assert.deepEqual([...aberto.imagens.get('foto-1.jpg')], [1, 2, 3]);
});

test('foto que não se encontra é avisada', async () => {
  const { faltando } = await empacotarProjeto(texto, async () => null);
  assert.deepEqual(faltando, ['foto-1.jpg', 'foto-2.png']);
});

test('um ZIP qualquer é recusado, e nada fora de imagens/ entra', async () => {
  await assert.rejects(abrirPacote(zipSync({ 'a.txt': strToU8('oi') })), /não é um projeto/);
  const aberto = await abrirPacote(zipSync({ 'projeto.ndjson': strToU8('{}'), 'outro/x.jpg': strToU8('x'), 'imagens/a/b.jpg': strToU8('x') }));
  assert.equal(aberto.imagens.size, 0);
});
