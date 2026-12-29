#!/usr/bin/env node
/**
 * Verificação da fronteira aberto × nuvem (docs/arquitetura/PLANO-OPEN-CORE.md §6).
 *
 * Este repositório é o lado ABERTO do produto. Contas, cobrança, cotas e
 * execução de servidor moram no repo privado. Este script é o que impede a
 * erosão dessa divisão: sem ele, em poucos meses aparece um
 * `if (plano === 'pro')` aqui dentro.
 *
 * Uso:
 *   node scripts/verificar-fronteira.mjs                # as cinco regras
 *   node scripts/verificar-fronteira.mjs --publicacao    # + o portão de publicação
 *
 * Sai com código != 0 se qualquer regra reprovar.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join, relative, extname, sep } from 'node:path';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));

/** Diretórios que não são código nosso ou não são versionados. */
const IGNORADOS = new Set([
  '.git', 'node_modules', 'dist', '.vite', 'testes', 'output',
  'imagens', 'projetos', 'docs/privado', 'vendor',
  // `legado/` e `mockup-tcc/` saíram da raiz (o material foi para `testes/`,
  // que é local e não versionado) — não precisam mais constar aqui.
]);

const EXTENSOES_CODIGO = new Set([
  '.js', '.mjs', '.cjs', '.ts', '.mts', '.tsx', '.jsx', '.svelte', '.py', '.html', '.css',
]);

/** O próprio verificador cita os padrões que procura: não se audita. */
const VERIFICADOR = 'scripts/verificar-fronteira.mjs';

function* arquivos(diretorio = RAIZ) {
  for (const nome of readdirSync(diretorio)) {
    const caminho = join(diretorio, nome);
    const relativo = relative(RAIZ, caminho).split(sep).join('/');
    if (IGNORADOS.has(nome) || IGNORADOS.has(relativo)) continue;
    if (relativo === VERIFICADOR) continue;
    if (relativo === 'frontend/vendor' || relativo.startsWith('frontend/vendor/')) continue;
    if (statSync(caminho).isDirectory()) yield* arquivos(caminho);
    else yield relativo;
  }
}

const codeExt = (caminho) => EXTENSOES_CODIGO.has(extname(caminho));
const ler = (caminho) => readFileSync(join(RAIZ, caminho), 'utf8');

const contrato = JSON.parse(ler('contracts/capabilities.json'));
const CAPACIDADES = new Set([...contrato.local, ...contrato.templates, ...contrato.nuvem]);

const problemas = [];
const anotar = (arquivo, linha, texto) => problemas.push({ arquivo, linha, texto });

// ---------------------------------------------------------------------------
// 1. fronteira — nada importa o lado privado, e capacidade citada existe
//
// Só o namespace `cloud.` é verificado automaticamente, porque é o único
// INEQUÍVOCO neste código. Duas tentativas anteriores deste verificador
// falharam por heurística, e as duas lições ficam registradas:
//
//   a) "parece um nome com ponto" não serve: `dados.figura` é chave de campo e
//      `exportar.js` é nome de arquivo — os nomes de capacidade colidem com o
//      vocabulário do domínio;
//   b) "está dentro de .tem()/.has()" também não serve: `.has()` é o `Set` e
//      `tem()` aparece no domínio (`"cola"`, `"tcc"`, `"velho"`).
//
// Para incluir outro namespace, acrescente-o a NAMESPACOS_VERIFICADOS — e só
// depois de conferir que ele não é palavra do domínio. Enquanto isso, a lista
// completa em contracts/capabilities.json continua sendo o contrato que o repo
// privado consome; o que o gate garante é que ninguém cite `cloud.<x>` que não
// exista, que é onde mora o risco (capacidade de servidor é a que se cobra).
// ---------------------------------------------------------------------------
const NAMESPACOS_VERIFICADOS = ['cloud'];
/** Marcador de linha para fixtures negativas — ver o uso no laço abaixo. */
const ESCAPE_FRONTEIRA = 'fronteira-ok';
const LITERAL_DE_CAPACIDADE = new RegExp(
  // `_` entra no conjunto: o vocabulário usa underscore (`cloud.foo_bar` seria
  // ignorado em silêncio sem isto) — é a mesma forma do teste de capacidades.
  `['"\`]((?:${NAMESPACOS_VERIFICADOS.join('|')})\\.[a-z0-9_-]+(?:\\.[a-z0-9_-]+)*)['"\`]`, 'g');
for (const arquivo of arquivos()) {
  if (!codeExt(arquivo) || arquivo === VERIFICADOR) continue;
  const conteudo = ler(arquivo);
  conteudo.split('\n').forEach((linha, indice) => {
    const numero = indice + 1;
    // Escotilha explícita e auditável: fixtures NEGATIVAS (um teste que prova
    // que capacidade inventada é descartada precisa ESCREVER uma capacidade
    // inventada). O marcador fica visível no diff, então quem revisa vê que a
    // exceção foi deliberada — ao contrário de ignorar arquivos inteiros de
    // teste, que esconderia violações reais neles.
    if (linha.includes(ESCAPE_FRONTEIRA)) return;
    if (/from\s+['"`]@meutemplate\/enterprise-/.test(linha)) {
      anotar(arquivo, numero, 'importa o lado privado (@meutemplate/enterprise-*)');
    }
    for (const [, nome] of linha.matchAll(LITERAL_DE_CAPACIDADE)) {
      if (!CAPACIDADES.has(nome)) {
        anotar(arquivo, numero, `capacidade "${nome}" não existe em contracts/capabilities.json`);
      }
    }
  });
}

// ---------------------------------------------------------------------------
// 2. sem-cobranca — plano, preço ou gateway NÃO entram em código
//    (documento pode: é assim que o plano descreve a fronteira)
//
// Só entram termos INEQUÍVOCOS. "Assinatura" está fora de propósito: neste
// produto ela é assinatura de hash e o bloco de assinatura da folha de
// aprovação do TG — 148 ocorrências legítimas. Idem "plano" e "preço", que são
// palavras comuns em português. Um gate que grita errado é um gate desligado.
// ---------------------------------------------------------------------------
const COBRANCA = [
  [/R\$/, 'valor em reais em código'],
  [/\bStripe\b/i, 'gateway Stripe'],
  [/\bPix\b/, 'gateway Pix'],
  [/\bcheckout\b/i, 'checkout'],
  [/PLANO_PRO|PLANO_FREE|\bisPro\b|\bplanoPro\b/, 'nome de plano no cliente'],
];
for (const arquivo of arquivos()) {
  if (!codeExt(arquivo)) continue;
  ler(arquivo).split('\n').forEach((linha, indice) => {
    if (linha.includes(ESCAPE_FRONTEIRA)) return;   // a mesma escotilha da regra 1
    for (const [padrao, oque] of COBRANCA) {
      if (padrao.test(linha)) anotar(arquivo, indice + 1, `cobrança em código: ${oque}`);
    }
  });
}

// ---------------------------------------------------------------------------
// 3. sem-segredo — chave, token ou .env de verdade
//
// Os padrões são inequívocos de propósito. Uma regra genérica do tipo
// "atribuído a uma variável chamada TOKEN" reprovava
// `TOKEN: 'artbook_auth_token'` — que é NOME de chave do localStorage, não
// segredo. Para o caso genérico, exigimos um valor com cara de segredo
// (maiúsculas E dígitos, ≥16 caracteres), que `artbook_auth_token` não tem.
// ---------------------------------------------------------------------------
const SEGREDOS = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'chave privada'],
  [/\bsk_live_[A-Za-z0-9]{10,}/, 'chave secreta Stripe (live)'],
  [/\bsk_test_[A-Za-z0-9]{10,}/, 'chave secreta Stripe (test)'],
  [/AKIA[0-9A-Z]{16}/, 'chave AWS'],
];
const ATRIBUICAO_SUSPEITA = /(SECRET|TOKEN|PASSWORD|SENHA|API_KEY|CHAVE)\s*[:=]\s*['"]([^'"\s]{16,})['"]/;
/** Valor com cara de segredo: maiúsculas e dígitos misturados a minúsculas. */
const PARECE_SEGREDO = (valor) => /[A-Z]/.test(valor) && /\d/.test(valor);
for (const arquivo of arquivos()) {
  if (!codeExt(arquivo)) continue;
  ler(arquivo).split('\n').forEach((linha, indice) => {
    for (const [padrao, oque] of SEGREDOS) {
      if (padrao.test(linha)) anotar(arquivo, indice + 1, `possível segredo: ${oque}`);
    }
    const atribuicao = linha.match(ATRIBUICAO_SUSPEITA);
    if (atribuicao && PARECE_SEGREDO(atribuicao[2])) {
      anotar(arquivo, indice + 1, `possível segredo: valor atribuído a ${atribuicao[1]}`);
    }
  });
}

// ---------------------------------------------------------------------------
// 4. sem-pii — esquema de usuário, sessão ou pagamento
// ---------------------------------------------------------------------------
const TABELAS_PROIBIDAS = /\b(users|sessions|password_reset_tokens|login_attempts|audit_logs|customers|subscriptions|invoices|payments)\b/;
const DDL = /CREATE\s+TABLE|createTable\(|db\.exec\(/i;
for (const arquivo of arquivos()) {
  if (!/\.(py|ts|mts|js|mjs|sql)$/.test(arquivo)) continue;
  const conteudo = ler(arquivo);
  if (DDL.test(conteudo) && TABELAS_PROIBIDAS.test(conteudo)) {
    anotar(arquivo, 0, 'esquema/migração com tabela de usuário, sessão ou pagamento');
  }
}

// ---------------------------------------------------------------------------
// 5. sem-preco-doc — valor em reais em documento público
//    (o catálogo de preços vive em docs/privado/, que não é publicado)
// ---------------------------------------------------------------------------
for (const arquivo of arquivos()) {
  if (!arquivo.endsWith('.md')) continue;
  ler(arquivo).split('\n').forEach((linha, indice) => {
    if (/R\$\s?\d/.test(linha)) anotar(arquivo, indice + 1, 'valor em reais em documento');
  });
}

// ---------------------------------------------------------------------------
// 6. publicacao — o portão de virar repositório público
//
// A pergunta certa é "o que SERIA publicado", e isso é o que está versionado —
// não o que está no disco. `docs/privado/` é ignorado pelo git de propósito
// (ver .gitignore): o material de preço fica no disco e fora do HISTÓRICO,
// porque histórico publicado não se limpa com `git rm`.
//
// O portão pede revisão de procedência para documentos e logotipos versionados.
// Materiais com procedência registrada podem ter exceção específica abaixo.
// ---------------------------------------------------------------------------
const publicacao = process.argv.includes('--publicacao');
if (publicacao) {
  let versionados = [];
  try {
    versionados = execFileSync('git', ['ls-files', '-z'], { cwd: RAIZ, encoding: 'utf8' })
      .split('\0').filter(Boolean);
  } catch (erro) {
    anotar('(git)', 0, `não consegui listar os arquivos versionados: ${erro.message}`);
  }

  for (const arquivo of versionados) {
    if (arquivo.startsWith('docs/privado/') && arquivo !== 'docs/privado/README.md') {
      anotar(arquivo, 0, 'material privado versionado no repo público');
    }
  }

  // Documentos e marcas precisam de procedência registrada; a extensão sozinha
  // não determina se a redistribuição é permitida.
  //
  // ARQUIVOS COMPACTADOS entram na lista de propósito: um `.zip` do template da
  // faculdade passa batido por uma varredura que só olha a extensão final, e foi
  // exatamente o que aconteceu — `testes/TemplateTCC_Unip_Noel.zip` ficou
  // versionado com o wallpaper e o fluxograma institucionais dentro, sem que o
  // gate reclamasse. Quem esconde o arquivo num arquivo contorna o gate.
  const TERCEIROS = /\.(pdf|docx?|pptx?|xlsx?|zip|tar\.gz|tgz|7z|rar)$|logo.*\.(png|jpe?g|svg)$/i;
  // Confirmação do responsável em 2026-10-30: Wikipedia, licença livre.
  // Procedência e distinção das variantes: referencia/classes/ita/LEIA-ME.md.
  // O hash limita a revisão a este asset; uma substituição pede nova revisão.
  const MARCA_ITA_REVISADA = '7cb2e1a8c4eb96cb037c022979511b8b3b839bfa189fc244226424a95733cff1';
  for (const arquivo of versionados) {
    if (arquivo === 'referencia/classes/ita/Cap0/ita_logo.jpg'
        && createHash('sha256').update(readFileSync(join(RAIZ, arquivo))).digest('hex') === MARCA_ITA_REVISADA) continue;
    if (TERCEIROS.test(arquivo)) {
      anotar(arquivo, 0, 'material de terceiros versionado: confirmar licença ou remover antes de publicar');
    }
  }
  // artbook.cls é implementação autoral do responsável pelo projeto,
  // confirmada em 2026-10-30; ver referencia/README.md e NOTICE.
}

// ---------------------------------------------------------------------------
// Relatório
// ---------------------------------------------------------------------------
const regras = [
  ['fronteira', /importa o lado privado|não existe em contracts/],
  ['sem-cobranca', /cobrança em código/],
  ['sem-segredo', /possível segredo/],
  ['sem-pii', /tabela de usuário/],
  ['sem-preco-doc', /valor em reais em documento/],
  ...(publicacao ? [['publicacao', /material privado|material de terceiros/]] : []),
];

let reprovou = 0;
for (const [nome, filtro] of regras) {
  const achados = problemas.filter((p) => filtro.test(p.texto));
  if (!achados.length) {
    console.log(`  OK       ${nome}`);
    continue;
  }
  reprovou += 1;
  console.log(`  FALHA    ${nome} — ${achados.length} ocorrência(s)`);
  for (const { arquivo, linha, texto } of achados.slice(0, 40)) {
    console.log(`             ${arquivo}${linha ? `:${linha}` : ''} — ${texto}`);
  }
  if (achados.length > 40) console.log(`             … e mais ${achados.length - 40}`);
}

console.log('');
console.log(reprovou
  ? `fronteira: ${reprovou} regra(s) reprovada(s). Isto é o gate do plano — ver docs/arquitetura/PLANO-OPEN-CORE.md §6.`
  : 'fronteira: tudo certo.');
process.exit(reprovou ? 1 : 0);
