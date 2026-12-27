import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sincronizarInstrucoesPasta, sincronizarSkillsDosTemplates, prepararInstrucoesProjetos, VERSAO_ARQUIVOS_INSTRUCOES,
} from './pasta-instrucoes.mts';

class ArquivoFalso {
  kind = 'file';
  constructor(name, pasta) { this.name = name; this.pasta = pasta; }
  async getFile() { return new Blob([this.pasta.arquivos.get(this.name) ?? '']); }
  async createWritable() {
    this.pasta.createWritableChamadas += 1;
    if (this.pasta.bloqueados.has(this.name)) throw Object.assign(new Error('sem permissão'), { name: 'NotAllowedError' });
    let conteudo = '';
    return {
      write: async (dados) => { conteudo = typeof dados === 'string' ? dados : await dados.text(); },
      close: async () => { this.pasta.arquivos.set(this.name, conteudo); },
    };
  }
}

class PastaFalsa {
  kind = 'directory';
  arquivos = new Map();
  pastas = new Map();
  bloqueados = new Set();
  createWritableChamadas = 0;
  constructor(name = 'projeto') { this.name = name; }
  async *values() {
    for (const pasta of this.pastas.values()) yield pasta;
    for (const arquivo of this.arquivos.keys()) yield new ArquivoFalso(arquivo, this);
  }
  async getDirectoryHandle(name, { create = false } = {}) {
    if (this.arquivos.has(name)) throw Object.assign(new Error('arquivo'), { name: 'TypeMismatchError' });
    if (!this.pastas.has(name)) {
      if (!create) throw Object.assign(new Error('não encontrado'), { name: 'NotFoundError' });
      this.pastas.set(name, new PastaFalsa(name));
    }
    return this.pastas.get(name);
  }
  async getFileHandle(name, { create = false } = {}) {
    if (this.pastas.has(name)) throw Object.assign(new Error('pasta'), { name: 'TypeMismatchError' });
    if (!this.arquivos.has(name) && !create) throw Object.assign(new Error('não encontrado'), { name: 'NotFoundError' });
    if (create && !this.arquivos.has(name)) this.arquivos.set(name, '');
    return new ArquivoFalso(name, this);
  }
  async removeEntry(name) { this.arquivos.delete(name); this.pastas.delete(name); }
}

const textoIta = JSON.stringify({
  f: 'artbook/ndjson/1', v: 4, l: false, n: false,
  p: { id: 'tg-ita', versao: 1 }, m: {},
}) + '\n';
const textoComReferencia = `${textoIta}${JSON.stringify({ i: 'b00000001', T: 'r', d: { chave: 'referencia-sintetica-2025' } })}\n`;
const marker = (versao = VERSAO_ARQUIVOS_INSTRUCOES) => `gerado pelo editor Artbook: instrucoes v${versao}`;
const arquivosSkill = [
  '.agents/skills/editar-projeto-artbook/SKILL.md',
  '.claude/skills/editar-projeto-artbook/SKILL.md',
];
async function guardarArquivo(pasta, caminho, conteudo) {
  const partes = caminho.split('/');
  let atual = pasta;
  for (const parte of partes.slice(0, -1)) atual = await atual.getDirectoryHandle(parte, { create: true });
  atual.arquivos.set(partes.at(-1), conteudo);
}

test('pasta vazia recebe instruções, importação Claude e schema com perfil', async () => {
  const pasta = new PastaFalsa();
  const resultado = await sincronizarInstrucoesPasta(pasta, textoIta);
  assert.deepEqual(resultado.criados.sort(), ['AGENTS.md', 'CLAUDE.md', 'GUIA-RECURSOS.md', 'artbook.py', 'artbook.schema.json', ...arquivosSkill].sort());
  assert.ok(pasta.arquivos.has('artbook.py'));
  assert.match(pasta.arquivos.get('artbook.py'), new RegExp(marker()));
  assert.match(pasta.arquivos.get('AGENTS.md'), /python3 artbook.py conferir/u);
  assert.deepEqual(resultado.erros, []);
  assert.match(pasta.arquivos.get('AGENTS.md'), new RegExp(marker()));
  assert.match(pasta.arquivos.get('AGENTS.md'), /template deste projeto é `tg-ita`/u);
  assert.match(pasta.arquivos.get('AGENTS.md'), /pretextuais-ita/u);
  assert.doesNotMatch(pasta.arquivos.get('AGENTS.md'), /pretextuais-unip/u);
  assert.match(pasta.arquivos.get('CLAUDE.md'), /@AGENTS\.md/u);
  assert.equal(JSON.parse(pasta.arquivos.get('artbook.schema.json')).$comment, marker());
});

test('AGENTS.md inclui somente as chaves bibliográficas do projeto', async () => {
  const pasta = new PastaFalsa();
  await sincronizarInstrucoesPasta(pasta, textoComReferencia);
  assert.match(pasta.arquivos.get('AGENTS.md'), /referencia-sintetica-2025/u);
});

test('marcador de versão anterior é atualizado', async () => {
  const pasta = new PastaFalsa();
  pasta.arquivos.set('AGENTS.md', `<!-- ${marker(0)} -->\nversão antiga`);
  pasta.arquivos.set('CLAUDE.md', `<!-- ${marker(0)} -->\n@AGENTS.md`);
  pasta.arquivos.set('GUIA-RECURSOS.md', `<!-- ${marker(0)} -->\nguia antigo`);
  pasta.arquivos.set('artbook.schema.json', JSON.stringify({ $comment: marker(0) }));
  pasta.arquivos.set('artbook.py', `# ${marker(0)}\ncli antiga`);
  for (const arquivo of arquivosSkill) await guardarArquivo(pasta, arquivo, `<!-- ${marker(0)} -->\nskill antiga`);
  const resultado = await sincronizarInstrucoesPasta(pasta, textoIta);
  assert.deepEqual(resultado.atualizados.sort(), ['AGENTS.md', 'CLAUDE.md', 'GUIA-RECURSOS.md', 'artbook.py', 'artbook.schema.json', ...arquivosSkill].sort());
  assert.ok(pasta.arquivos.get('artbook.py').includes(marker()));
  assert.ok(pasta.arquivos.get('AGENTS.md').includes(marker()));
});

test('marcador da versão atual não regrava arquivos', async () => {
  const pasta = new PastaFalsa();
  pasta.arquivos.set('AGENTS.md', `<!-- ${marker()} -->\npersonalização dentro do arquivo gerado`);
  pasta.arquivos.set('CLAUDE.md', `<!-- ${marker()} -->\n@AGENTS.md`);
  pasta.arquivos.set('GUIA-RECURSOS.md', `<!-- ${marker()} -->\nguia personalizado`);
  pasta.arquivos.set('artbook.schema.json', JSON.stringify({ $comment: marker() }));
  pasta.arquivos.set('artbook.py', `# ${marker()}\ncli personalizada`);
  for (const arquivo of arquivosSkill) await guardarArquivo(pasta, arquivo, `<!-- ${marker()} -->\nskill atual`);
  const resultado = await sincronizarInstrucoesPasta(pasta, textoIta);
  assert.deepEqual(resultado.preservados.sort(), ['AGENTS.md', 'CLAUDE.md', 'GUIA-RECURSOS.md', 'artbook.py', 'artbook.schema.json', ...arquivosSkill].sort());
  assert.equal(pasta.arquivos.get('artbook.py'), `# ${marker()}\ncli personalizada`);
  assert.equal(pasta.createWritableChamadas, 0);
});

test('arquivo sem marcador é preservado e os outros arquivos são gerados', async () => {
  const pasta = new PastaFalsa();
  pasta.arquivos.set('AGENTS.md', '# Instruções personalizadas pelo aluno');
  const resultado = await sincronizarInstrucoesPasta(pasta, textoIta);
  assert.deepEqual(resultado.preservados, ['AGENTS.md']);
  assert.deepEqual(resultado.criados.sort(), ['CLAUDE.md', 'GUIA-RECURSOS.md', 'artbook.py', 'artbook.schema.json', ...arquivosSkill].sort());
  assert.ok(pasta.arquivos.has('artbook.py'));
  assert.equal(pasta.arquivos.get('AGENTS.md'), '# Instruções personalizadas pelo aluno');
});

test('falha de permissão ao gravar instruções não é lançada ao chamador', async () => {
  const pasta = new PastaFalsa();
  pasta.bloqueados.add('AGENTS.md');
  const resultado = await sincronizarInstrucoesPasta(pasta, textoIta);
  assert.equal(resultado.erros.length, 1);
  assert.equal(resultado.erros[0].arquivo, 'AGENTS.md');
  assert.ok(pasta.arquivos.has('CLAUDE.md'));
  assert.ok(pasta.arquivos.has('artbook.schema.json'));
});

test('prepara instruções para os projetos existentes na pasta escolhida', async () => {
  const raiz = new PastaFalsa('minhas-pastas');
  const projeto = await raiz.getDirectoryHandle('trabalho', { create: true });
  projeto.arquivos.set('projeto.ndjson', textoIta);
  await prepararInstrucoesProjetos(raiz);
  assert.ok(projeto.arquivos.has('AGENTS.md'));
  assert.ok(projeto.arquivos.has('CLAUDE.md'));
  assert.ok(projeto.arquivos.has('artbook.schema.json'));
  assert.ok(projeto.arquivos.has('artbook.py'));
});

// Do CATÁLOGO, e não uma lista à mão: um template novo (a USP, por exemplo)
// ganha skill sozinho, e o teste não vira uma lista paralela que envelhece.
const { perfisBase } = await import('../perfis/documento.mts');
const TEMPLATES = perfisBase.map((perfil) => perfil.id);
const skillsDosTemplates = TEMPLATES.flatMap((id) => [
  `.claude/skills/template-${id}/SKILL.md`, `.agents/skills/template-${id}/SKILL.md`,
]);
async function lerArquivo(pasta, caminho) {
  const partes = caminho.split('/');
  let atual = pasta;
  for (const parte of partes.slice(0, -1)) atual = await atual.getDirectoryHandle(parte);
  return atual.arquivos.get(partes.at(-1));
}

test('a pasta escolhida recebe uma skill por template, para Claude e para os outros agentes', async () => {
  const raiz = new PastaFalsa('minhas-pastas');
  const resultado = await sincronizarSkillsDosTemplates(raiz);
  assert.deepEqual(resultado.criados.sort(), [...skillsDosTemplates].sort());
  assert.deepEqual(resultado.erros, []);
  for (const id of TEMPLATES) {
    const skill = await lerArquivo(raiz, `.claude/skills/template-${id}/SKILL.md`);
    assert.equal(skill, await lerArquivo(raiz, `.agents/skills/template-${id}/SKILL.md`));
    assert.match(skill, new RegExp(`^---\nname: template-${id}\ndescription: `, 'u'));
    const descricao = JSON.parse(skill.match(/^description: (.+)$/mu)[1]);
    assert.ok(descricao.includes(`"p":{"id":"${id}"}`));
    assert.match(skill, new RegExp(marker()));
    assert.match(skill, new RegExp(`<!-- artbook-template: ${id} -->`));
  }
});

test('cada skill traz só os tipos e as regras do próprio template', async () => {
  const raiz = new PastaFalsa('minhas-pastas');
  await sincronizarSkillsDosTemplates(raiz);
  const ita = await lerArquivo(raiz, '.claude/skills/template-tg-ita/SKILL.md');
  const unip = await lerArquivo(raiz, '.claude/skills/template-tcc-unip/SKILL.md');
  const artbook = await lerArquivo(raiz, '.claude/skills/template-artbook/SKILL.md');
  assert.match(ita, /bloco pretextuais-ita que já existe/u);
  assert.doesNotMatch(ita, /pretextuais-unip/u);
  // O TG ITA entrou no mecanismo compartilhado: a skill dele agora ensina o
  // `_posTextual` e cita os grupos do PRÓPRIO perfil (antes ela dizia que o
  // apêndice não aceitava blocos).
  assert.match(ita, /_posTextual/u);
  assert.match(ita, /__apendice-ita/u);
  assert.match(ita, /__anexo-ita/u);
  assert.match(ita, /"temApendice":true/u);
  assert.match(unip, /bloco pretextuais-unip que já existe/u);
  assert.match(unip, /"grupo":"__apendice-unip","letra":"A"/u);
  assert.match(artbook, /O template Artbook não tem apêndice/u);
  assert.match(artbook, /duas colunas independentes/u);
  assert.match(artbook, /Compilar TikZ e inserir na subfigura/u);
  assert.match(artbook, /"tipo":"contour_map"/u);
});

test('skill de template personalizada pelo aluno é preservada', async () => {
  const raiz = new PastaFalsa('minhas-pastas');
  await guardarArquivo(raiz, '.claude/skills/template-tg-ita/SKILL.md', '# minha versão');
  const resultado = await sincronizarSkillsDosTemplates(raiz);
  assert.deepEqual(resultado.preservados, ['.claude/skills/template-tg-ita/SKILL.md']);
  assert.equal(await lerArquivo(raiz, '.claude/skills/template-tg-ita/SKILL.md'), '# minha versão');
});

test('escolher a pasta gera as skills dos templates mesmo sem nenhum projeto nela', async () => {
  const raiz = new PastaFalsa('vazia');
  await prepararInstrucoesProjetos(raiz);
  for (const caminho of skillsDosTemplates) assert.ok(await lerArquivo(raiz, caminho), caminho);
});

test('as skills ensinam a editar o arquivo, com linhas-modelo no formato curto', async () => {
  const raiz = new PastaFalsa('minhas-pastas');
  await sincronizarSkillsDosTemplates(raiz);
  const unip = await lerArquivo(raiz, '.claude/skills/template-tcc-unip/SKILL.md');
  assert.doesNotMatch(unip, /Responda somente com NDJSON/u, 'não é o pacote de copiar e colar');
  assert.match(unip, /\{"i":"bxxxxxxxx","T":"t","d":\{"legenda"/u);
  assert.match(unip, /\{"i":"bxxxxxxxx","T":"r","d":\{"bibtex":"@book\{silva2020.*"chave":"silva2020","autor":"Silva, Maria; Souza, João"/u);
  assert.match(unip, /"figura":\{"tipo":"explicit_2d"/u);
  assert.match(unip, /ids repetidos/u);
  assert.match(unip, /json.dumps\(b, ensure_ascii=False/u);
  for (const linha of unip.split('\n').filter((l) => l.trim().startsWith('{"i":"b'))) {
    assert.doesNotThrow(() => JSON.parse(linha.trim()), linha);
  }
});

// --- Paridade entre os templates ------------------------------------------
//
// A pergunta que originou estes testes: "todos os templates têm as mesmas
// opções?". O que se pode cobrar por teste é a COERÊNCIA entre o que a skill
// MANDA editar e o que o catálogo OFERECE — um bloco nomeado que não existe no
// perfil manda o agente editar uma linha que nunca vai estar no projeto.
//
// Era exatamente o defeito do `BLOCO_PRETEXTUAL`, que caía no bloco do ITA para
// qualquer perfil fora do mapa: a skill da USP (que não tinha bloco nenhum)
// mandava editar `"T":"I"`.
const { tiposDoPerfil } = await import('../blocks/catalogo.mts');
const { blocoPretextualDoTemplate, montarRegrasDoTemplate } = await import('./instrucoes.mts');
const { montarPacote } = await import('./pacote.mts');

test('todo template acadêmico tem bloco pré-textual; o Artbook e as páginas limpas não têm', () => {
  // Templates SEM folhas pré-textuais: o Artbook (editorial), os pôsteres e as
  // duas folhas de composição livre ("Página limpa"), que nascem em branco.
  const semPretextual = new Set(['artbook', 'pagina-limpa', 'pagina-duas-colunas', 'nuwell-report', 'rose-editorial-a4', 'rose-editorial-14x21']);
  for (const id of TEMPLATES) {
    const bloco = blocoPretextualDoTemplate(id);
    if (semPretextual.has(id) || perfisBase.find((p) => p.id === id)?.familia === 'poster') {
      assert.equal(bloco, null, `${id} não tem folhas pré-textuais`);
      continue;
    }
    assert.ok(bloco, `o template ${id} ficou sem bloco pré-textual`);
    // O nome tem de ser um tipo DISPONÍVEL no perfil — não basta o mapa ter uma
    // entrada: ela precisa apontar para um bloco que o perfil aceita.
    const tipos = tiposDoPerfil(id).map((tipo) => tipo.tipo);
    assert.ok(tipos.includes(bloco.nome),
      `${id}: a skill manda editar ${bloco.nome}, que não pertence ao perfil`);
    assert.match(montarRegrasDoTemplate(id), new RegExp(bloco.chave.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')),
      `${id}: as regras precisam trazer a chave ${bloco.chave}`);
  }
});

test('a skill não manda criar o bloco pré-textual de outro template', async () => {
  const raiz = new PastaFalsa('minhas-pastas');
  await sincronizarSkillsDosTemplates(raiz);
  const blocos = TEMPLATES.map((id) => blocoPretextualDoTemplate(id)).filter(Boolean).map((b) => b.nome);
  for (const id of TEMPLATES) {
    const skill = await lerArquivo(raiz, `.claude/skills/template-${id}/SKILL.md`);
    const proprio = blocoPretextualDoTemplate(id)?.nome ?? null;
    for (const outro of new Set(blocos)) {
      if (outro === proprio) continue;
      // Citar o bloco alheio só é aceitável para MANDAR NÃO USAR (a limpeza de
      // sobra de troca de modelo). O que não pode é "edite o bloco <alheio>".
      assert.doesNotMatch(skill, new RegExp(`edite (o bloco|os campos do bloco) ${outro}`, 'u'),
        `${id}: a skill manda editar ${outro}, que é de outro template`);
    }
  }
});

test('as regras do perfil no pacote não caem no genérico para nenhum template do catálogo', async () => {
  const { perfisBase: perfis } = await import('../perfis/documento.mts');
  const vistas = new Map();
  for (const perfil of perfis) {
    const pacote = montarPacote({
      doc: { blocks: [{ id: 'p1', tipo: 'paragrafo', dados: { texto: 'Texto' } }] },
      perfil: perfil.id,
    });
    const regras = pacote.slice(pacote.indexOf('REGRAS DO PERFIL\n'), pacote.indexOf('\n\nREFERÊNCIAS DO PROJETO'));
    assert.doesNotMatch(regras, /não invente regras de apresentação/u,
      `${perfil.id}: o pacote caiu nas regras genéricas — falta um ramo em regrasDoPerfil`);
    assert.ok(regras.trim().split('\n').length >= 3, `${perfil.id}: regras curtas demais`);
    // Duas regras idênticas significam ramo copiado sem ajuste: as normas de
    // figura/tabela e os apêndices divergem entre as instituições.
    const anterior = vistas.get(regras);
    assert.equal(anterior, undefined, `${perfil.id} e ${anterior} têm as MESMAS regras`);
    vistas.set(regras, perfil.id);
  }
});

test('todo exemplo de gráfico do AGENTS.md passa no artbook.py e no conferidor sem aviso', async (t) => {
  const { mkdtempSync, rmSync, writeFileSync } = await import('node:fs');
  const { spawnSync } = await import('node:child_process');
  const os = await import('node:os');
  const path = await import('node:path');
  const { TIPOS_DE_FIGURA } = await import('../math/figuras-opcoes.mts');

  const pasta = new PastaFalsa();
  await sincronizarInstrucoesPasta(pasta, textoIta);
  const agentes = pasta.arquivos.get('AGENTS.md');
  // A tabela "tipo   latex   (comentário)" e as linhas JSON prontas da EDO.
  const exemplos = [...agentes.matchAll(/^ {2}([a-z0-9_]+) {2,}(.+?)(?: {3}\(.*\))?$/gmu)]
    .filter(([, tipo]) => TIPOS_DE_FIGURA.includes(tipo))
    .map(([, tipo, latex]) => ({ tipo, latex }));
  for (const linha of agentes.matchAll(/^ {2}(\{"latex":.*\})$/gmu)) {
    const dados = JSON.parse(linha[1]);
    exemplos.push({ tipo: dados.figura.tipo, latex: dados.latex });
  }
  // Os 16 tipos têm exemplo (a EDO vem das linhas JSON, não da tabela).
  assert.deepEqual([...new Set(exemplos.map((e) => e.tipo))].sort(), [...TIPOS_DE_FIGURA].sort());

  const dir = mkdtempSync(path.join(os.tmpdir(), 'artbook-graficos-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(path.join(dir, 'artbook.py'), pasta.arquivos.get('artbook.py'));
  writeFileSync(path.join(dir, 'artbook.schema.json'), pasta.arquivos.get('artbook.schema.json'));
  const conferidor = [...agentes.matchAll(/<<'PY'\n([\s\S]*?)\nPY\n/gu)].map((m) => m[1]).find((s) => s.includes('collections'));
  writeFileSync(path.join(dir, 'conferidor.py'), conferidor);
  const projeto = (lista) => writeFileSync(path.join(dir, 'projeto.ndjson'), [textoIta.trim(), ...lista.map((e, n) => JSON.stringify(
    { i: `b${String(n).padStart(8, '0')}`, T: 'e', d: { latex: e.latex, numerada: 'nao', anoFonte: '2026', etiqueta: '', figura: { tipo: e.tipo, altura: 60 } } }))].join('\n') + '\n');
  const rodar = (...args) => spawnSync('python3', args, { cwd: dir, encoding: 'utf8' });

  projeto(exemplos);
  const cli = JSON.parse(rodar('artbook.py', 'conferir').stdout);
  assert.deepEqual(cli.avisos, [], `artbook.py acusou exemplo documentado: ${JSON.stringify(cli.avisos)}`);
  const saida = rodar('conferidor.py');
  assert.equal(saida.stderr, '');
  assert.doesNotMatch(saida.stdout, /NÃO DESENHA|SEM CONDIÇÃO/u, saida.stdout);

  // E as escritas que não desenham são acusadas pelos dois.
  const ruins = [
    { tipo: 'explicit_2d', latex: String.raw`M(x) = \frac{qx}{2} = 10x` },
    { tipo: 'definite_integral', latex: String.raw`\int_0^1 \sin x\,dx` },
    { tipo: 'ode_1st', latex: String.raw`y' = -2y \quad y(0) = 1` },
    { tipo: 'ode_1st', latex: "y' = -2y" },
  ];
  projeto(ruins);
  const avisos = JSON.parse(rodar('artbook.py', 'conferir').stdout).avisos.map((a) => a.codigo);
  assert.deepEqual(avisos, ['equacao_figura_nao_desenha', 'equacao_figura_nao_desenha',
    'equacao_figura_nao_desenha', 'edo_sem_condicao_inicial']);
  const linhas = rodar('conferidor.py').stdout.split('\n').filter((l) => /NÃO DESENHA|SEM CONDIÇÃO/u.test(l));
  assert.equal(linhas.length, ruins.length, linhas.join('\n'));
});

test('a figura composta do AGENTS.md do TG ITA entra pelo artbook.py, e a fonte citada no crédito é conferida', async (t) => {
  const { mkdtempSync, mkdirSync, rmSync, writeFileSync, readFileSync } = await import('node:fs');
  const { spawnSync } = await import('node:child_process');
  const os = await import('node:os');
  const path = await import('node:path');
  const { defaultsDoTipo } = await import('../blocks/catalogo.mts');

  const pasta = new PastaFalsa();
  await sincronizarInstrucoesPasta(pasta, textoIta);
  const agentes = pasta.arquivos.get('AGENTS.md');
  assert.match(agentes, /FIGURA COM SUBFIGURAS \(a\), \(b\)/u);
  assert.match(agentes, /Compilar TikZ e inserir na subfigura/u);
  assert.match(agentes, /figura\.graficoPng/u);
  assert.match(agentes, /"tipo":"contour_map"/u);
  assert.doesNotMatch(agentes, /este template não tem figura composta/u);
  const exemplo = agentes.split('\n').find((l) => l.startsWith('{"titulo":'));
  const referencia = agentes.split('\n').map((l) => l.trim()).find((l) => l.startsWith('{"i":"bxxxxxxxx","T":"r"') && l.includes('urldate'));
  assert.ok(exemplo && referencia, 'o AGENTS.md traz o exemplo da prancha e o da referência online');

  const dir = mkdtempSync(path.join(os.tmpdir(), 'artbook-composta-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(path.join(dir, 'artbook.py'), pasta.arquivos.get('artbook.py'));
  writeFileSync(path.join(dir, 'artbook.schema.json'), pasta.arquivos.get('artbook.schema.json'));
  mkdirSync(path.join(dir, 'imagens'));
  for (const imagem of JSON.parse(exemplo).linhas.map((l) => l.figura.imagem)) writeFileSync(path.join(dir, imagem), 'png');
  const cabecalho = textoIta.trim();
  const pre = JSON.stringify({ i: 'bpre00001', T: 'I', d: defaultsDoTipo('pretextuais-ita') });
  const rodar = (...args) => JSON.parse(spawnSync('python3', ['artbook.py', ...args], { cwd: dir, encoding: 'utf8' }).stdout);

  // Sem a referência, a citação do crédito da subfigura é acusada.
  writeFileSync(path.join(dir, 'projeto.ndjson'), `${cabecalho}\n${pre}\n`);
  writeFileSync(path.join(dir, 'dados.json'), exemplo);
  const sem = rodar('inserir', '--tipo', 'prancha', '--fim', '--dados-arquivo', 'dados.json');
  assert.equal(sem.ok, true, JSON.stringify(sem));
  assert.deepEqual(sem.avisos.map((a) => [a.codigo, a.chave]), [['citacao_sem_referencia', 'nasa2024terra']]);
  // Também no crédito de uma figura comum.
  writeFileSync(path.join(dir, 'fig.json'), JSON.stringify({ imagem: 'imagens/metodo-a.png', legenda: 'Arranjo',
    credito: String.raw`Adaptado de \citeonline{outra2020}` }));
  const figura = rodar('inserir', '--tipo', 'figura', '--fim', '--dados-arquivo', 'fig.json');
  assert.ok(figura.avisos.some((a) => a.codigo === 'citacao_sem_referencia' && a.chave === 'outra2020'), JSON.stringify(figura.avisos));

  // Com a referência online do AGENTS.md, a subfigura fica sem aviso, e a
  // referência leva a URL e a data de acesso no BibTeX.
  const ref = JSON.parse(referencia);
  assert.match(ref.d.bibtex, /url = \{https:\/\//u);
  assert.match(ref.d.bibtex, /urldate = \{\d{4}-\d{2}-\d{2}\}/u);
  assert.equal(ref.d.autor, 'National Aeronautics and Space Administration');
  writeFileSync(path.join(dir, 'projeto.ndjson'), `${cabecalho}\n${pre}\n${JSON.stringify({ ...ref, i: 'bref00001' })}\n`);
  const com = rodar('inserir', '--tipo', 'prancha', '--fim', '--dados-arquivo', 'dados.json');
  assert.deepEqual(com.avisos, [], JSON.stringify(com.avisos));
  const prancha = readFileSync(path.join(dir, 'projeto.ndjson'), 'utf8').trim().split('\n').map(JSON.parse).find((b) => b.T === 'P');
  assert.equal(prancha.d.linhas.length, 2);

  // No Artbook, as pranchas continuam sendo páginas inteiras.
  const outra = new PastaFalsa();
  await sincronizarInstrucoesPasta(outra, textoIta.replace('"tg-ita"', '"artbook"'));
  assert.match(outra.arquivos.get('AGENTS.md'), /Artbook.*pranchas de composição como páginas inteiras/u);
  assert.doesNotMatch(outra.arquivos.get('AGENTS.md'), /FIGURA COM SUBFIGURAS/u);
});
