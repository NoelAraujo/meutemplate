import test from 'node:test';
import assert from 'node:assert/strict';
import { criarAtivadorPerfis } from './ativacao.mts';
import { criarCatalogoPerfis } from './documento.mts';

const catalogo = criarCatalogoPerfis([
  { id: 'artbook', nome: 'Artbook', css: ['a.css'], composicao: 'duas-colunas' },
  { id: 'tg-ita', nome: 'TG ITA', css: ['ita.css'], composicao: 'uma-coluna' },
  { id: 'tg-ufx', nome: 'TG UFX', css: ['ufx.css'], composicao: 'uma-coluna' },
]);

const espera = () => {
  let resolver!: (v: unknown) => void;
  const promessa = new Promise((r) => { resolver = r; });
  return { promessa, resolver };
};

test('ativa perfil depois de preparar seus estilos; mantém o anterior se a preparação falha', async () => {
  let atual = 'artbook';
  const aplicados: string[] = [];
  const falhas: Record<string, unknown>[] = [];
  const ativar = criarAtivadorPerfis({
    catalogo,
    preparar: async (perfil) => { if (perfil.id === 'tg-ufx') throw Error('CSS indisponível'); return { id: perfil.id }; },
    lerAtual: () => ({ id: atual }),
    aplicar: (perfil) => { atual = perfil.id; aplicados.push(perfil.id); },
    registrar: (evento) => falhas.push(evento),
  });
  assert.deepEqual(await ativar('tg-ita'), { ok: true, perfil: 'tg-ita' });
  assert.deepEqual(await ativar('tg-ufx'), { ok: false, perfil: 'tg-ita', erro: 'CSS indisponível' });
  assert.deepEqual(aplicados, ['tg-ita']);
  assert.ok(falhas.some((evento) => evento.etapa === 'falha-preparacao'));
});

test('cliques rápidos só deixam aplicar a seleção mais recente', async () => {
  let atual = 'artbook';
  const gates = new Map<string, { promessa: Promise<unknown>; resolver: (v: unknown) => void }>();
  const aplicados: string[] = [];
  const ativar = criarAtivadorPerfis({
    catalogo,
    preparar: (perfil) => { const gate = espera(); gates.set(perfil.id, gate); return gate.promessa; },
    lerAtual: () => ({ id: atual }),
    aplicar: (perfil) => { atual = perfil.id; aplicados.push(perfil.id); },
  });
  const ita = ativar('tg-ita');
  const ufx = ativar('tg-ufx');
  gates.get('tg-ufx')!.resolver({ id: 'tg-ufx' });
  assert.deepEqual(await ufx, { ok: true, perfil: 'tg-ufx' });
  gates.get('tg-ita')!.resolver({ id: 'tg-ita' });
  assert.deepEqual(await ita, { ok: false, obsoleta: true, perfil: 'tg-ufx' });
  assert.deepEqual(aplicados, ['tg-ufx']);
});

test('falha ao aplicar restaura estado visual anterior e emite diagnóstico sem dados do documento', async () => {
  let atual = 'artbook';
  const erros: Record<string, unknown>[] = [];
  const ativar = criarAtivadorPerfis({
    catalogo,
    preparar: async (perfil) => ({ id: perfil.id }),
    lerAtual: () => ({ id: atual }),
    aplicar: (perfil) => { atual = perfil.id; if (perfil.id === 'tg-ita') throw Error('falha no desenho'); },
    restaurar: (anterior) => { atual = anterior!.id!; },
    registrar: (evento) => erros.push(evento),
  });
  assert.deepEqual(await ativar('tg-ita'), { ok: false, perfil: 'artbook', erro: 'falha no desenho' });
  assert.equal(atual, 'artbook');
  assert.equal(erros.at(-1)!.etapa, 'falha-aplicacao');
  assert.equal(JSON.stringify(erros).includes('texto secreto do projeto'), false);
});
