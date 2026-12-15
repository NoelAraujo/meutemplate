// Acabamento visual da Folha de atividade: papel só nas caixas de resposta,
// texto à esquerda, número legível da lacuna, densidade compacta, impressão,
// tela estreita e foco acessível. Lê os CSS de verdade (sem navegador).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ler = (nome) => readFileSync(new URL(`../css/${nome}`, import.meta.url), 'utf8');
const semComentarios = (css) => css.replace(/\/\*[\s\S]*?\*\//gu, '');

const FOLHA = ler('atividade-folha.css');
const LACUNAS = ler('atividade.css');
const RESPOSTA = ler('atividade-resposta.css');
const FOLHA_LIMPO = semComentarios(FOLHA);
const LACUNAS_LIMPO = semComentarios(LACUNAS);

/** O corpo da primeira regra cujo trecho aparece no CSS. */
function regra(css, trecho) {
  const indice = css.indexOf(trecho);
  assert.ok(indice >= 0, `regra não encontrada: ${trecho}`);
  const inicio = css.indexOf('{', indice);
  assert.ok(inicio > indice, `regra sem bloco: ${trecho}`);
  let profundidade = 0;
  for (let i = inicio; i < css.length; i++) {
    if (css[i] === '{') profundidade += 1;
    else if (css[i] === '}') {
      profundidade -= 1;
      if (!profundidade) return css.slice(inicio + 1, i);
    }
  }
  assert.fail(`regra sem fechamento: ${trecho}`);
}

/** Bloco @media a partir da sua condição (inclui o conteúdo interno). */
function midia(css, condicao) {
  const indice = css.indexOf(`@media ${condicao}`);
  assert.ok(indice >= 0, `mídia não encontrada: @media ${condicao}`);
  const inicio = css.indexOf('{', indice);
  let profundidade = 0;
  for (let i = inicio; i < css.length; i++) {
    if (css[i] === '{') profundidade += 1;
    else if (css[i] === '}') {
      profundidade -= 1;
      if (!profundidade) return css.slice(inicio + 1, i);
    }
  }
  assert.fail(`mídia sem fechamento: @media ${condicao}`);
}

/** Contraste WCAG de duas cores hexadecimais. */
function contraste(a, b) {
  const luminancia = (hex) => {
    const cor = hex.replace('#', '');
    const canais = [0, 2, 4].map((i) => parseInt(cor.slice(i, i + 2), 16) / 255)
      .map((c) => (c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4));
    return .2126 * canais[0] + .7152 * canais[1] + .0722 * canais[2];
  };
  const [claro, escuro] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (claro + .05) / (escuro + .05);
}

test('CSS da folha e das lacunas fica na camada componentes, sem !important nem :global', () => {
  for (const [nome, css] of [['folha', FOLHA], ['lacunas', LACUNAS], ['resposta', RESPOSTA]]) {
    assert.match(css, /@layer componentes\s*\{/u, `${nome}: camada componentes`);
    assert.doesNotMatch(semComentarios(css), /!important|:global\(/u, `${nome}: proibidos`);
  }
});

test('a pauta vale só nas caixas de resposta; a área da folha fica em branco', () => {
  // A área mantém o fundo branco e NÃO repete mais o gradiente da folha.
  const area = regra(FOLHA_LIMPO, '.folha-atividade-area {');
  assert.match(area, /background-color:\s*#fff/u);
  assert.doesNotMatch(area, /background-image/u);
  assert.doesNotMatch(FOLHA_LIMPO, /\.folha-atividade\[data-papel="pautado"\]\s+\.folha-atividade-area/u);
  assert.doesNotMatch(FOLHA_LIMPO, /\.folha-atividade\[data-papel="quadriculado"\]\s+\.folha-atividade-area/u);

  // Pautado e quadriculado caem nas caixas com o estilo correspondente.
  assert.match(FOLHA_LIMPO,
    /\.folha-atividade\[data-papel="pautado"\]\s+\.espaco-resposta\[data-estilo="linhas"\]/u);
  assert.match(FOLHA_LIMPO,
    /\.folha-atividade\[data-papel="quadriculado"\]\s+\.espaco-resposta\[data-estilo="quadriculado"\]/u);
  assert.match(FOLHA_LIMPO,
    /data-estilo="linhas"\]\s*\{\s*background-image:\s*repeating-linear-gradient/u);
  assert.match(FOLHA_LIMPO,
    /data-estilo="quadriculado"\]\s*\{\s*background-image:\s*linear-gradient/u);
  assert.match(FOLHA_LIMPO, /background-size:\s*var\(--folha-quadro-passo\)/u);

  // Na tela o fundo é a pauta e o vetor fica escondido; no print o vetor volta.
  assert.match(FOLHA_LIMPO,
    /@media screen\s*\{[\s\S]*?data-estilo="linhas"\]\s+\.pauta-svg[\s\S]*?display:\s*none/u);
});

test('dentro da folha o texto é alinhado à esquerda e sem hifenização automática', () => {
  assert.doesNotMatch(FOLHA_LIMPO, /text-align:\s*justify/u);
  const base = regra(FOLHA_LIMPO, '\n  .folha-atividade {');
  assert.match(base, /text-align:\s*left/u);
  assert.match(base, /hyphens:\s*manual/u);
  for (const seletor of ['.par', '.lista li', '.nota-lateral > .conteudo', '.citacao',
    '.legenda', '.credito-programa', '.rodape', '.tabela-grade', '.espaco-resposta .gabarito']) {
    assert.ok(FOLHA_LIMPO.includes(`.folha-atividade ${seletor}`), `falta o seletor ${seletor}`);
  }
  const herdeiros = regra(FOLHA_LIMPO, '.folha-atividade .par,');
  assert.match(herdeiros, /text-align:\s*left/u);
  assert.match(herdeiros, /hyphens:\s*manual/u);
});

test('o número da lacuna fica legível (~.65em) e fora do traço/caixinha', () => {
  const numero = regra(LACUNAS_LIMPO, '.lacuna-n {');
  assert.match(numero, /font-size:\s*\.65em/u);
  assert.match(numero, /top:\s*-\.[6789]\d*em/u);
  assert.match(numero, /line-height:\s*1/u);
  // Nas caixinhas de letra sobe mais para não encostar na borda da célula.
  const letras = regra(LACUNAS_LIMPO, '.lacuna-em-letras > .lacuna-n {');
  assert.match(letras, /top:\s*-(?:\.9\d*|1(?:\.\d+)?)em/u);
});

test('densidade compacta reduz tipografia, margens, vãos, tabelas e caixinhas de letra', () => {
  const compacta = regra(FOLHA_LIMPO, '.folha-atividade[data-densidade="compacta"] {');
  assert.match(compacta, /font-size:\s*calc\(var\(--corpo\)\s*\*\s*0?\.8\)/u);
  assert.match(compacta, /--folha-colunas-vao:\s*6mm/u);
  assert.match(compacta, /--folha-matriz-vao-coluna:\s*8pt/u);
  assert.match(compacta, /--folha-mista-vao:\s*8pt/u);

  // Letra 18px/10px, como `.compact-sheet .letter-cell` da referência.
  const letra = regra(FOLHA_LIMPO, '.folha-atividade[data-densidade="compacta"] .lacuna-letra {');
  assert.match(letra, /width:\s*18px/u);
  assert.match(letra, /height:\s*18px/u);
  assert.match(letra, /font-size:\s*10px/u);

  // Tabela 10px e caixas com padding menor.
  const tabela = regra(FOLHA_LIMPO, '.folha-atividade[data-densidade="compacta"] .tabela-grade {');
  assert.match(tabela, /font-size:\s*10px/u);
  const caixa = regra(FOLHA_LIMPO, '.folha-atividade[data-densidade="compacta"] .espaco-resposta {');
  assert.match(caixa, /padding:\s*3pt 5pt 2pt/u);
  const area = regra(FOLHA_LIMPO, '.folha-atividade[data-densidade="compacta"] .folha-atividade-area {');
  assert.match(area, /padding:\s*calc\(var\(--corpo\)\s*\*\s*0?\.35\)/u);
});

test('impressão: sem sombra, tinta preta/cinza na pauta e bordas, aviso visível e sem fundo essencial', () => {
  const print = midia(FOLHA_LIMPO, 'print');
  assert.match(print, /\.paginas \.papel-prancha:has\(\.folha-atividade\)[\s\S]*?box-shadow:\s*none/u);
  assert.match(print, /break-after:\s*page/u);
  assert.match(print, /border-color:\s*#555/u);
  assert.match(print, /\.pauta-svg path\s*\{\s*stroke:\s*#555/u);
  assert.match(print, /\.folha-atividade-aviso\s*\{[\s\S]*?border:\s*1pt solid #000[\s\S]*?background:\s*transparent/u);
  // O aviso não é escondido na impressão (só existe no HTML quando estoura).
  const aviso = regra(print, '.folha-atividade-aviso {');
  assert.doesNotMatch(aviso, /display:\s*none/u);
  // O fundo da pauta da tela sai no papel; o vetor `.pauta-svg` é quem imprime.
  assert.match(print,
    /\.folha-atividade\[data-papel="pautado"\]\s+\.espaco-resposta\[data-estilo="linhas"\][\s\S]*?background-image:\s*none/u);
  assert.doesNotMatch(print, /\.pauta-svg\s*\{\s*display:\s*none/u);
});

test('tela estreita: a folha não cria largura além da página e o shell escala', () => {
  const estreita = midia(FOLHA_LIMPO, 'screen and (max-width: 600px)');
  assert.match(estreita, /\.folha-atividade[\s\S]*?min-width:\s*0[\s\S]*?max-width:\s*100%/u);
  assert.match(estreita, /table, img, svg, pre, code/u);
});

test('foco visível usa um azul escuro com contraste no papel branco, mesmo no tema escuro', () => {
  const folha = regra(FOLHA_LIMPO, '\n  .folha-atividade {');
  const cor = /--folha-foco:\s*(#[0-9a-fA-F]{6})/u.exec(folha)?.[1];
  assert.ok(cor, '--folha-foco precisa ser um hex fixo');
  assert.ok(contraste(cor, '#ffffff') >= 4.5, `contraste insuficiente: ${contraste(cor, '#ffffff').toFixed(2)}`);
  const foco = regra(FOLHA_LIMPO, '.paginas .folha-atividade [data-campo]:focus-visible,');
  assert.match(foco, /outline:\s*2px solid var\(--folha-foco\)/u);
  assert.doesNotMatch(foco, /--ui-acento/u, 'o acento do tema escuro é claro e some no papel');
  assert.match(FOLHA_LIMPO, /\.paginas \.folha-atividade \[contenteditable="true"\]:focus-visible/u);
});
