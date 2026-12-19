interface Medicao {
  medidas: Record<string, number>;
  fontes: Record<string, string>;
  cores: Record<string, string>;
  /** Níveis de título cujo número o LaTeX não imprime. */
  semNumero?: string[];
  alinhamentos?: Record<string, 'left' | 'center' | 'right'>;
}

const elementos = {
  corpo: '.papel', capitulo: '.capitulo', parte: '.parte', 'rotulo-parte': '.rotulo-parte', secao: '.secao', subsecao: '.subsecao', subsubsecao: '.subsubsecao',
  nota: '.coluna-nota', titulo: '.capa-titulo', autor: '.capa-etiqueta',
  data: '.capa-subtitulo', editora: '.capa-descricao',
};
const NIVEIS_NUMERADOS: Record<string, string> = {
  capitulo: '.capitulo', secao: '.secao', subsecao: '.subsecao', subsubsecao: '.subsubsecao',
};
const ROTULO_DA_PARTE = '.rotulo-parte';
const dimensoes = [
  'papel-w', 'papel-h', 'm-lat', 'm-topo', 'm-base', 'mancha-h', 'mancha-w',
  'col-texto', 'col-nota', 'gutter', 'corpo', 'entrelinha', 'parskip', 'recuo',
  'nota', 'nota-ent', 'pequeno', 'pequeno-ent', 'capitulo', 'capitulo-ent',
  'capitulo-antes', 'abaixo-capitulo', 'parte', 'parte-ent', 'parte-antes', 'parte-direita', 'rotulo-parte', 'rotulo-parte-ent', 'rotulo-parte-depois',
  'secao', 'secao-ent', 'subsecao', 'subsecao-ent', 'subsubsecao', 'subsubsecao-ent', 'titulo', 'titulo-ent',
  'autor', 'autor-ent', 'data', 'data-ent', 'editora', 'editora-ent',
];

/** Aceita o nome do NFSS (`ppl`), o do arquivo (`lmroman10-bold`) e o do sistema (`TeXGyrePagella(0)`). */
function familia(bruto: string): string {
  const nome = bruto.replace(/\s+/gu, '');
  if (/^(ppl|qpl|zpl)|palatino|palladio|pagella|pazo/i.test(nome)) return '"TeX Gyre Pagella", "P052", Palatino, serif';
  if (/^qhv|heros|helvetica|nimbussan/i.test(nome)) return '"TeX Gyre Heros", Helvetica, Arial, sans-serif';
  if (/latinmodernsans|lmsans/i.test(nome)) return '"MT Sans", sans-serif';
  if (/cursor/i.test(nome)) return '"TeX Gyre Cursor", monospace';
  if (/latinmodernmono|lmmono|mono/i.test(nome)) return 'monospace';
  if (/^(cmbx|cmti|cmsl|cmcsc|cmu)|latinmodernroman|lmroman|computermodern/i.test(nome)) {
    return '"MT Roman", "Latin Modern Roman", "Computer Modern", serif';
  }
  if (/^(cmss|lmss)/i.test(nome)) return '"MT Sans", sans-serif';
  if (/^(phv|qhv|pxss|ua1|arial)/i.test(nome)) return '"Liberation Sans", Arial, sans-serif';
  if (/^(cmtt|lmtt|pcr)/i.test(nome)) return 'monospace';
  if (/^(cmr|lmr)/i.test(nome)) return '"MT Roman", "Latin Modern Roman", "Computer Modern", serif';
  return '"Liberation Serif", serif';
}

export function gerarCss({ medidas, fontes, cores, semNumero = [], alinhamentos = {} }: Medicao): string {
  const regras = dimensoes.filter(nome => Number.isFinite(medidas[nome]))
    .map(nome => '  --' + nome + ': ' + medidas[nome] + 'pt;');
  const css = [':root {', ...regras, '}', '.par { text-indent: var(--recuo); }'];
  for (const [nome, seletor] of Object.entries(elementos)) {
    if (!fontes[nome]) continue;
    const [fonte, peso, forma] = fontes[nome].split(',');
    const linha = nome === 'corpo' ? 'entrelinha' : nome + '-ent';
    css.push(seletor + ' {',
      '  font-family: ' + familia(fonte) + ';',
      '  font-size: var(--' + nome + ');',
      '  line-height: var(--' + linha + ');',
      '  font-weight: ' + (peso.startsWith('b') ? '700' : '400') + ';',
      '  font-style: ' + (['it', 'sl'].includes(forma) ? 'italic' : 'normal') + ';',
      '  color: #' + (cores[nome] || '111111') + ';');
    if (forma === 'sc') css.push('  font-variant: small-caps;');
    css.push('}');
  }
  if (Number.isFinite(medidas['capitulo-antes'])) css.push('.capitulo {', '  padding-top: var(--capitulo-antes);', '}');
  if (Number.isFinite(medidas.parte)) {
    css.push('.parte {', '  padding-top: ' + (Number.isFinite(medidas['parte-antes']) ? 'var(--parte-antes)' : '0pt') + ';',
      ...(Number.isFinite(medidas['parte-direita']) ? ['  padding-right: var(--parte-direita);'] : []),
      '  text-align: ' + (alinhamentos.parte ?? 'left') + ';', '}', '.parte .tit {', '  margin-left: 0pt;', '}');
  }
  if (Number.isFinite(medidas['rotulo-parte-depois'])) {
    css.push(ROTULO_DA_PARTE + ' {', '  margin-bottom: var(--rotulo-parte-depois);', '}');
  }
  if (semNumero.includes('parte')) css.push(ROTULO_DA_PARTE + ' {', '  display: none;', '}');
  for (const nome of semNumero) {
    const seletor = NIVEIS_NUMERADOS[nome];
    if (seletor) css.push(seletor + ' .num {', '  display: none;', '}', seletor + ' .tit {', '  margin-left: 0pt;', '}');
  }
  return css.join('\n');
}

// Aceitar apenas regras de tipografia e geometria do documento, inclusive ao abrir NDJSON de terceiros.
const seletoresDeNumero = new Set([ROTULO_DA_PARTE, ...Object.values(NIVEIS_NUMERADOS).map(seletor => seletor + ' .num')]);
const seletores = new Set([':root', ...Object.values(elementos), ...seletoresDeNumero,
  ...Object.values(NIVEIS_NUMERADOS).map(seletor => seletor + ' .tit'), '.parte .tit', '.par', '.figura', '.tabela', '.codigo', '.legenda']);
const propriedades = /^(font-(family|size|weight|style|variant)|line-height|text-(align|indent|transform|decoration)|color|background-color|letter-spacing|word-spacing|margin(-top|-bottom|-left|-right)?|padding(-top|-bottom|-left|-right)?)$/;

export function escoparCss(css: string): string {
  const saida: string[] = [];
  const raiz = 'html[data-css-latex]';
  const medidas = new Set<string>();
  const resto = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/([^{}]+)\{([^{}]*)\}/g, (_, nome: string, bloco: string) => {
    const seletor = nome.trim();
    if (!seletores.has(seletor)) throw Error('Seletor indisponível: ' + seletor);
    for (const item of bloco.split(';')) {
      if (!item.trim()) continue;
      const chave = item.slice(0, item.indexOf(':')).trim();
      const valor = item.slice(item.indexOf(':') + 1).trim();
      if (seletor === ':root') {
        if (!chave.startsWith('--') || !dimensoes.includes(chave.slice(2)) || !/^-?\d+(?:\.\d+)?(?:pt|mm|cm|in|px)$/.test(valor)) {
          throw Error('Medida inválida: ' + item);
        }
        if (['--papel-w','--papel-h','--mancha-w','--mancha-h','--col-texto','--corpo','--entrelinha','--nota-ent'].includes(chave)) {
          if (parseFloat(valor) <= 0) throw Error('Use uma medida positiva para ' + chave);
          medidas.add(chave);
        }
      } else if (chave === 'display') {
        // Só para esconder o número que a classe não imprime; nada de sumir com o conteúdo.
        if (valor !== 'none' || !seletoresDeNumero.has(seletor)) throw Error('Declaração inválida: ' + item);
      } else if (!propriedades.test(chave) || !/^[\w\s#.,'"\-]+$|^var\(--[\w-]+\)$/.test(valor) || !CSS.supports(chave, valor)) {
        throw Error('Declaração inválida: ' + item);
      }
    }
    let destino = raiz;
    if (seletor === '.papel') destino += ' :is(.papel, #medidor)';
    else if (seletor !== ':root') destino += ' :is(.papel, #medidor) ' + seletor;
    saida.push(destino + '{' + bloco + '}');
    return '';
  });
  if (resto.trim() || medidas.size !== 8) throw Error('Confira as chaves e as medidas obrigatórias de :root.');
  return saida.join('\n');
}

export function aplicarCssLatex(perfil: string, meta: Record<string, unknown>): boolean {
  const origem = meta.importacaoLatex;
  const ativo = origem && typeof origem === 'object' && 'perfilCss' in origem && origem.perfilCss === perfil;
  const css = ativo && typeof meta.cssLatex === 'string' ? meta.cssLatex : '';
  let estilo = document.getElementById('css-latex');
  if (estilo?.dataset.fonte === css || (!css && !estilo)) return false;
  let regras = '';
  try { if (css) regras = escoparCss(css); }
  catch { regras = ''; }
  if (!regras) {
    estilo?.remove();
    delete document.documentElement.dataset.cssLatex;
    return !!estilo;
  }
  if (!estilo) {
    estilo = document.createElement('style');
    estilo.id = 'css-latex';
    document.head.append(estilo);
  }
  estilo.textContent = regras;
  estilo.dataset.fonte = css;
  document.documentElement.dataset.cssLatex = 'sim';
  return true;
}
