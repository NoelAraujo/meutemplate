// Folha de atividade: edição direta no cabeçalho, área vazia, ARIA e estado
// de página no rodapé. O HTML é o do próprio registry (`fatias`), como o app
// recebe.
import test from 'node:test';
import assert from 'node:assert/strict';
import { instalarDomFalso } from './test-dom.mts';

const MEDIDAS_DO_LIVRO = {
  '--papel-w': '176mm',
  '--papel-h': '240mm',
  '--mancha-w': '136mm',
  '--mancha-h': '196mm',
  '--col-nota': '38.76mm',
  '--col-texto': '90.44mm',
  '--entrelinha': '12.24pt',
  '--nota-ent': '8.74pt',
  '--abaixo-capitulo': '11.5pt',
};
instalarDomFalso(MEDIDAS_DO_LIVRO);

const { blocks } = await import('./blocks/registry.ts');
const { paraMarcacao } = await import('./editar.ts');
const {
  TEXTO_AREA_VAZIA, TEXTO_ESTADO_FOLHA,
  rotuloAcessivelDaArea, rotuloAcessivelDaFolha, textoEstadoDaFolha,
} = await import('./blocks/folha-atividade.mts');

const def = blocks.folha;

const folha = (dados = {}) => ({
  id: 'f1',
  tipo: 'folha',
  dados: { titulo: 'Ciclo da água', subtitulo: 'Leia e responda.', modelo: 'caixas',
    papel: 'branco', densidade: 'normal', cabecalho: true, ...dados },
});

/** Renderiza a folha direto pelo registry, com o conteúdo já montado. */
function renderFolha(dados = {}, conteudo = []) {
  const ctx = {
    contadorNotas: { prox: 1 },
    contadorLacunas: { prox: 1 },
    folhaConteudo: conteudo,
  };
  return def.fatias(folha(dados), ctx)[0].prancha.html;
}

const paragrafo = (id, html, area) => ({
  id, tipo: 'paragrafo', html: `<p class="par">${html}</p>`, ...(area ? { dados: { _area: area } } : {}),
});

// --- mini leitor de HTML para o vaivém DOM -> marcação ----------------------
// O Node não tem DOM: o mínimo que `paraMarcacao` lê de um nó (tag, atributos,
// dataset, classList e filhos) é o que este parser monta a partir do HTML real.
function desescapar(valor) {
  return valor
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
}

function noTexto(valor) {
  return { nodeType: 3, nodeValue: valor };
}

function elementoDe(tag, atributos) {
  const attrs = Object.fromEntries([...atributos.matchAll(/([\w-]+)="([^"]*)"/g)]
    .map((m) => [m[1], desescapar(m[2])]));
  return {
    nodeType: 1,
    tagName: tag.toUpperCase(),
    childNodes: [],
    hasAttribute: (nome) => nome in attrs,
    getAttribute: (nome) => attrs[nome] ?? null,
    dataset: Object.fromEntries(Object.entries(attrs)
      .filter(([nome]) => nome.startsWith('data-'))
      .map(([nome, valor]) => [nome.slice(5).replace(/-([a-z])/g, (_, letra) => letra.toUpperCase()), valor])),
    classList: {
      contains: (classe) => String(attrs.class || '').split(/\s+/).includes(classe),
    },
  };
}

function parseHtml(html) {
  const raiz = { nodeType: 1, tagName: 'DIV', childNodes: [] };
  const pilha = [raiz];
  const token = /<(\/)?([a-z][\w-]*)([^>]*)>|([^<]+)/gi;
  let achado;
  while ((achado = token.exec(html)) !== null) {
    const [, fecha, tag, atributos, texto] = achado;
    if (texto != null) {
      pilha.at(-1).childNodes.push(noTexto(desescapar(texto)));
      continue;
    }
    if (fecha) { pilha.pop(); continue; }
    const el = elementoDe(tag, atributos);
    pilha.at(-1).childNodes.push(el);
    if (!/^(?:br|img|input|hr|meta|link)$/i.test(tag)) pilha.push(el);
  }
  return raiz;
}

function htmlInternoDe(html, classe, fechaTag) {
  const inicioTag = html.indexOf(`class="${classe}"`);
  assert.ok(inicioTag >= 0, `não achei .${classe}`);
  const abre = html.indexOf('>', inicioTag) + 1;
  const fecha = html.indexOf(`</${fechaTag}>`, abre);
  assert.ok(fecha >= 0, `não achei </${fechaTag}>`);
  return html.slice(abre, fecha);
}

test('a folha é um section role=group com aria-label do título', () => {
  const html = renderFolha({ titulo: 'Ciclo da água' });
  assert.match(html, /^<section class="folha-atividade" role="group" aria-label="Folha de atividade: Ciclo da água"/u);
  assert.match(html, /<\/section>$/u);
  // Título com marcação inline: o rótulo acessível não vaza os asteriscos.
  const marcado = renderFolha({ titulo: 'A *água* e {{evaporação}}' });
  assert.match(marcado, /aria-label="Folha de atividade: A água e \[…\]"/u);
  assert.equal(rotuloAcessivelDaFolha('  '), 'Folha de atividade');
  assert.equal(rotuloAcessivelDaFolha('Prova 1'), 'Folha de atividade: Prova 1');
});

test('título e subtítulo são editáveis na folha; Nome/Turma/Data não', () => {
  const html = renderFolha();
  assert.match(html,
    /<h2 class="folha-atividade-titulo" data-id="f1" data-campo="titulo" contenteditable="true" spellcheck="false" data-placeholder="Título da atividade">/u);
  assert.match(html,
    /<p class="folha-atividade-subtitulo" data-id="f1" data-campo="subtitulo" contenteditable="true" spellcheck="false" data-placeholder="Subtítulo ou orientação">/u);
  const identificacao = html.slice(
    html.indexOf('class="folha-atividade-identificacao"'),
    html.indexOf('</div>', html.indexOf('class="folha-atividade-identificacao"')),
  );
  assert.match(identificacao, /Nome:/u);
  assert.match(identificacao, /Turma:/u);
  assert.match(identificacao, /Data:/u);
  assert.doesNotMatch(identificacao, /contenteditable|data-campo|data-id/u,
    'a linha de identificação é para preencher no papel, não para editar no site');
  const semIdentificacao = renderFolha({ cabecalho: false });
  assert.doesNotMatch(semIdentificacao, /folha-atividade-identificacao/u);
  assert.match(semIdentificacao, /data-sem-identificacao="sim"/u);
});

test('vaivém DOM -> marcação do título com itálico e lacuna volta à marcação original', () => {
  const original = '*itálico* e {{resposta}}';
  const html = renderFolha({ titulo: original });
  const titulo = htmlInternoDe(html, 'folha-atividade-titulo', 'h2');
  assert.match(titulo, /<em>itálico<\/em>/u);
  assert.match(titulo, /data-lacuna="resposta"/u);
  assert.match(titulo, /contenteditable="false"/u, 'a lacuna é uma peça só dentro do título');
  const devolvido = paraMarcacao(parseHtml(titulo), new Map());
  assert.equal(devolvido, original);
});

test('área sem conteúdo recebe data-vazia e a dica discreta; área com conteúdo não', () => {
  const html = renderFolha({ modelo: 'investigacao' }, [paragrafo('p1', 'Hipótese pronta.', 'a')]);
  const areas = [...html.matchAll(/<section class="folha-atividade-area"[^>]*>[\s\S]*?<\/section>/g)]
    .map((m) => m[0]);
  assert.equal(areas.length, 4);
  assert.doesNotMatch(areas[0], /data-vazia|folha-atividade-area-vazia/u);
  assert.match(areas[0], /Hipótese pronta\./u);
  for (const vazia of areas.slice(1)) {
    assert.match(vazia, /data-vazia="sim"/u);
    assert.match(vazia, /class="folha-atividade-area-vazia"/u);
    assert.ok(vazia.includes(TEXTO_AREA_VAZIA));
    assert.ok(vazia.includes('Área vazia — insira blocos aqui'));
  }
  // Folha inteira vazia (modelo caixas): a única área também mostra a dica.
  const semConteudo = renderFolha();
  assert.match(semConteudo, /data-area="a"[^>]*data-vazia="sim"/u);
  assert.match(semConteudo, /<p class="folha-atividade-area-vazia">Área vazia — insira blocos aqui<\/p>/u);
});

test('áreas têm role=group e aria-label "Área: <rótulo>"; o rótulo visível fica em data-rotulo', () => {
  const html = renderFolha({ modelo: 'investigacao' }, [paragrafo('p1', 'Texto', 'b')]);
  for (const [area, rotulo] of [['a', 'Hipótese'], ['b', 'Procedimento'], ['c', 'Registro'], ['d', 'Conclusão']]) {
    assert.match(html,
      new RegExp(`<section class="folha-atividade-area" data-area="${area}" role="group" aria-label="Área: ${rotulo}" data-rotulo="${rotulo}"`, 'u'));
  }
  assert.equal(rotuloAcessivelDaArea('Hipótese'), 'Área: Hipótese');
});

test('rodapé mostra "1 página" quando cabe, em .folha-atividade-estado com aria-live', () => {
  const html = renderFolha();
  assert.match(html,
    /<span class="folha-atividade-estado" aria-live="polite">1 página<\/span>/u);
  assert.doesNotMatch(html, /Conteúdo maior que a página/u);
  assert.doesNotMatch(html, /data-transbordou/u);
  assert.match(html, /class="folha-atividade-numero" aria-hidden="true"/u,
    'o número de página é só repetição visual: fica fora do leitor de tela');
  assert.doesNotMatch(html, /<footer class="folha-atividade-rodape"[^>]*aria-hidden/u,
    'o rodapé carrega o estado ao vivo, então não pode ser aria-hidden inteiro');
  assert.equal(textoEstadoDaFolha(false), TEXTO_ESTADO_FOLHA.UMA_PAGINA);
  assert.equal(textoEstadoDaFolha(true), TEXTO_ESTADO_FOLHA.TRANSBORDOU);
});

test('quando o conteúdo estoura: aviso role=status e estado do rodapé "Conteúdo maior que a página"', () => {
  const grande = `<p class="par">${'palavra '.repeat(2500)}fim</p>`;
  const html = renderFolha({ titulo: 'Grande' }, [{ id: 'p1', tipo: 'paragrafo', html: grande }]);
  assert.match(html, /data-transbordou="sim"/u);
  assert.match(html,
    /<div class="folha-atividade-aviso" role="status" aria-live="polite">Conteúdo maior que a página<\/div>/u);
  assert.match(html,
    /<span class="folha-atividade-estado" aria-live="polite">Conteúdo maior que a página<\/span>/u);
  assert.doesNotMatch(html, /folha-atividade-estado[^>]*>1 página/u);
});
