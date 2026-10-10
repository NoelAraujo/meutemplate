import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { arquivosDoAgente, VERSAO_ARQUIVOS_INSTRUCOES } from './pasta-instrucoes.mts';
import { opcoesDaEquacao } from '../math/figuras.ts';

test('exemplo misto das skills baixadas é executável com a CLI em cada template', async (t) => {
  for (const perfil of ['artbook', 'fapesp-regular', 'fapesp-bolsas', 'tg-ita', 'tese-ita', 'tcc-unip', 'tese-unifesp', 'usp-ifsc', 'usp-ifsc-en']) {
    await t.test(perfil, async (t) => {
      const dir = mkdtempSync(path.join(os.tmpdir(), 'meutemplate-exemplo-misto-'));
      t.after(() => rmSync(dir, { recursive: true, force: true }));
      const original = [
        { f: 'meutemplate/ndjson/1', v: 4, l: false, n: false, p: { id: perfil, versao: 1 }, m: {} },
        { i: 'b-original', T: 'p', d: { texto: 'Preservar este parágrafo.' } },
      ].map(JSON.stringify).join('\n') + '\n';
      const arquivos = arquivosDoAgente(original);
      const skill = arquivos['.agents/skills/editar-projeto-artbook/SKILL.md'];
      assert.equal(skill, arquivos['.claude/skills/editar-projeto-artbook/SKILL.md']);
      assert.match(arquivos['artbook.py'], new RegExp(`instrucoes v${VERSAO_ARQUIVOS_INSTRUCOES}`));
      const exemplo = skill.split('\n').find((linha) => linha.startsWith('{"modelo":"livre","tema":"claro","titulo":'));
      assert.ok(exemplo, 'a skill baixada precisa trazer o exemplo completo');
      const dados = JSON.parse(exemplo);
      assert.deepEqual(dados.linhas.map((linha) => linha.figura.tipo), ['imagem', 'equacao', 'grafico', 'tikz']);
      assert.equal(new Set(dados.linhas.map((linha) => linha.id)).size, 4);
      for (const [nome, conteudo] of Object.entries(arquivos)) {
        const destino = path.join(dir, nome);
        mkdirSync(path.dirname(destino), { recursive: true });
        writeFileSync(destino, conteudo);
      }
      mkdirSync(path.join(dir, 'imagens'));
      writeFileSync(path.join(dir, 'imagens/metodo-a.png'), Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/gT8AAAAASUVORK5CYII=', 'base64'));
      writeFileSync(path.join(dir, 'projeto.ndjson'), original);
      writeFileSync(path.join(dir, 'figura-composta.json'), exemplo);
      const rodar = (...args) => {
        const r = spawnSync('python3', ['artbook.py', ...args], { cwd: dir, encoding: 'utf8' });
        assert.equal(r.stderr, '', r.stderr);
        return { status: r.status, saida: JSON.parse(r.stdout) };
      };
      const args = ['inserir', '--tipo', 'prancha', '--fim', '--dados-arquivo', 'figura-composta.json'];
      const simulada = rodar(...args, '--simular');
      assert.equal(simulada.status, 0, JSON.stringify(simulada.saida));
      assert.deepEqual(simulada.saida.avisos, []);
      assert.equal(readFileSync(path.join(dir, 'projeto.ndjson'), 'utf8'), original);
      const inserida = rodar(...args);
      assert.equal(inserida.status, 0, JSON.stringify(inserida.saida));
      assert.deepEqual(inserida.saida.avisos, []);
      const salvo = readFileSync(path.join(dir, 'projeto.ndjson'), 'utf8');
      assert.ok(salvo.startsWith(original), 'a CLI preserva o conteúdo que já existia');
      const prancha = salvo.trim().split('\n').map(JSON.parse).find((bloco) => bloco.T === 'P');
      assert.equal(prancha.d.linhas[2].figura.grafico.opcoes.enforce1to1, false);
      assert.equal(prancha.d.linhas[3].figura.imagem, '', 'o agente não fabrica o PNG do TikZ');
      assert.equal(prancha.d.linhas[3].figura.tikz, dados.linhas[3].figura.tikz);
      assert.deepEqual(rodar('conferir').saida.avisos, []);
      const opcoes = await opcoesDaEquacao(prancha.d.linhas[2].figura.equacaoLatex);
      assert.ok(opcoes.opcoes.some((opcao) => opcao.id === 'contour_map'), 'a equação do exemplo produz contornos');

      // "false" textual é inválido; não pode ser gravado silenciosamente.
      dados.linhas[2].figura.grafico.opcoes.enforce1to1 = 'false';
      writeFileSync(path.join(dir, 'figura-composta.json'), JSON.stringify(dados));
      const alterar = ['alterar', '--id', prancha.i, '--dados-arquivo', 'figura-composta.json', '--simular'];
      const invalida = rodar(...alterar);
      assert.notEqual(invalida.status, 0);
      assert.equal(readFileSync(path.join(dir, 'projeto.ndjson'), 'utf8'), salvo);

      // A conferência de equações também alcança os painéis aninhados.
      dados.linhas[2].figura.grafico.opcoes.enforce1to1 = false;
      dados.linhas[2].figura.equacaoLatex = 'z=x=y';
      writeFileSync(path.join(dir, 'figura-composta.json'), JSON.stringify(dados));
      const naoDesenha = rodar(...alterar);
      assert.equal(naoDesenha.status, 0, JSON.stringify(naoDesenha.saida));
      assert.deepEqual(naoDesenha.saida.avisos.map(({ codigo, linha }) => ({ codigo, linha })),
        [{ codigo: 'equacao_figura_nao_desenha', linha: 'l-grafico' }]);
      assert.equal(readFileSync(path.join(dir, 'projeto.ndjson'), 'utf8'), salvo);
    });
  }
});
