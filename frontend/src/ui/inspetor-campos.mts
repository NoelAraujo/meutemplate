// filepath: web/src/ui/inspetor-campos.mts
// ============================================================================
// CONSTRUTORES DE HTML DO INSPETOR — funções puras, sem DOM.
//
// Os campos, as miniaturas dos modelos da prancha, a configuração do gráfico e
// o aviso do modelo saem daqui como string. O inspetor continua dono do estado
// (documento, seções abertas, cartão de imagem) e passa um CONTEXTO explícito:
// este módulo não lê `state`, não registra listeners e roda no Node.
// ============================================================================

import { infoDe } from './inspetor-info.mts';
import { esc } from '../esc.ts';
import { COLUNA, TIPO_BLOCO, TIPO_CAMPO, TIPO_LINHA_PRANCHA } from '../constants.ts';
import {
  MODELOS, capacidadeDoModelo, gradeDoModelo, linhasComFigura, modeloAceitaRecorte, modeloPorId,
} from '../blocks/prancha.mts';
import type { EntradaPrancha } from '../blocks/prancha.mts';
import {
  PALETAS, TIPOS_DE_FIGURA, camposDoTipo, opcoesEfetivas,
} from '../math/figuras-opcoes.mts';
import { normalizarFigura } from '../math/figuras.ts';
import { GRUPO, agruparEmSecoes } from './grupos.ts';
import type { IdGrupo } from './grupos.ts';
import type { DefinicaoBloco } from '../blocks/registry/comum.ts';
import type { TipoBloco } from '../constants.ts';
import type { PerfilDocumento } from '../perfis/documento.mts';
import type { Material } from '../material.mts';
import type { CartaoDeImagem } from './inspetor-imagem.ts';

/** Os controles de composição que só o Livro Editorial entende. */
function camposEditoriais(tipo: string, estiloId: string | undefined): any[] {
  if (!estiloId?.startsWith('rose-editorial-')) return [];
  const escolha = (key: string, label: string, opcoes: string[][]) => ({ key, label, tipo: TIPO_CAMPO.ESCOLHA, opcoes });
  const texto = (key: string, label: string, dica: string) => ({ key, label, tipo: TIPO_CAMPO.TEXTO, dica });
  const a4 = estiloId === 'rose-editorial-a4';
  const quadro = a4 ? [
    escolha('posicaoEditorial', 'Posição na página', [['', 'no texto'], ['faixa', 'quadro ao pé'], ['lateral', 'coluna lateral']]),
    texto('quadro', 'Quadro', 'blocos vizinhos com o mesmo nome formam um quadro'),
    texto('quadroPeso', 'Largura do quadro', 'proporção em relação aos vizinhos; vazio = 1'),
  ] : [];
  if (tipo === TIPO_BLOCO.CAPITULO) {
    const abertura = [
      texto('tituloCorrente', 'Título no cabeçalho', 'vazio = o título do capítulo'),
      escolha('semCabecalho', 'Cabeçalho na abertura', [['', 'mostrar'], ['sim', 'ocultar']]),
      escolha('semFolio', 'Número na abertura', [['', 'mostrar'], ['sim', 'ocultar']]),
    ];
    return a4 ? [
      texto('larguraLateral', 'Coluna lateral (mm)', 'vazio = sem coluna lateral'),
      escolha('ladoLateral', 'Lado da coluna', [['', 'esquerda'], ['direita', 'direita']]),
      escolha('colunas', 'Colunas do texto', [['', 'padrão'], ['1', 'uma']]),
      escolha('retratoAbertura', 'Retrato da abertura', [['', 'padrão'], ['grande', 'grande']]),
      ...abertura,
    ] : abertura;
  }
  if (tipo === TIPO_BLOCO.FIGURA) {
    return [
      escolha('figuraPosicao', 'Texto em volta', [['', 'sem contorno'], ['esquerda', 'foto à esquerda'], ['direita', 'foto à direita'],
        ...(a4 ? [['larga', 'largura da página']] : [])]),
      texto('galeria', 'Fileira de fotos', 'figuras vizinhas com o mesmo nome ficam lado a lado'),
      texto('galeriaAltura', 'Altura da fileira (mm)', ''),
      texto('focoFoto', 'Enquadramento no corte', 'horizontal e vertical, ex.: 50% 20% (vazio = centro)'),
      ...quadro,
    ];
  }
  return tipo === TIPO_BLOCO.PARAGRAFO || tipo === TIPO_BLOCO.CITACAO ? quadro : [];
}

export interface DadosInspetor extends Record<string, unknown> {
  figura?: unknown;
  latex?: unknown;
  texto?: unknown;
  linhas?: LinhaPrancha[];
  modelo?: string;
  bibtex?: unknown;
  chave?: unknown;
  imagem?: unknown;
  curso?: unknown;
  resumo?: unknown;
  palavrasChave?: unknown;
  abstract?: unknown;
  keywords?: unknown;
  [campo: string]: unknown;
}
export interface LinhaPrancha extends Record<string, unknown> {
  id: string;
  figura?: Record<string, unknown>;
  codigo?: Record<string, unknown>;
}
export interface BlocoInspetor {
  id: string;
  tipo: TipoBloco;
  dados: DadosInspetor;
  coluna?: string;
}
export interface CelulaPrancha { id: string; linha: string; tipo: 'figura' | 'codigo' }
export interface CampoInspetor {
  key: string;
  label: string;
  tipo: string;
  dica?: string;
  inline?: boolean;
  opcoes?: Array<[string, string]>;
  min?: number;
  max?: number;
  passo?: number;
  /** Valor mostrado pela faixa com o campo vazio; sem ele, o máximo. */
  padrao?: number;
}
export interface DefinicaoInspetor extends Omit<DefinicaoBloco, 'fields'> {
  fields?: CampoInspetor[] | ((bloco: BlocoInspetor) => CampoInspetor[]);
  camposCelula?: Partial<Record<'figura' | 'codigo', CampoInspetor[]>>;
}
export interface RotuloDocumento { nome: string; numero: string }

export interface PerfilDoInspetor {
  id: string;
  composicao: PerfilDocumento['composicao'];
  colunasLivres?: boolean;
}
export interface MaterialDoInspetor {
  somenteExercicios: boolean;
  layout: Material['layout'];
}
export interface ContextoDoPerfil {
  perfil: PerfilDoInspetor | null;
  material: MaterialDoInspetor;
}
export interface ContextoDeEstilo { estiloId: string | undefined }
export interface ContextoDoDocumento extends ContextoDoPerfil, ContextoDeEstilo {}
export interface ContextoDeImagem { cartaoDeImagem: Pick<CartaoDeImagem, 'html'> }
export interface ContextoDaCelula extends ContextoDoDocumento, ContextoDeImagem {
  numeros: ReadonlyMap<string, string>;
  rotulos: () => ReadonlyMap<string, RotuloDocumento>;
  lerDados(bloco: BlocoInspetor, caminho: string): unknown;
  abertos: ReadonlySet<string>;
}

export function gruposAbertosConhecidos(abertos: ReadonlySet<string>): IdGrupo[] {
  return Object.values(GRUPO).filter((grupo) => abertos.has(grupo));
}

export function usaUmaColuna({ perfil, material }: ContextoDoPerfil): boolean {
  if (perfil?.id === 'artbook' && material.somenteExercicios) return material.layout === 'uma-coluna';
  return perfil?.composicao !== 'duas-colunas';
}

/** A escolha de coluna só existe nas apresentações com duas colunas. */
export function campoColuna(def: DefinicaoInspetor, b: BlocoInspetor, contexto: ContextoDoPerfil): string {
  // Nas folhas de composição livre ("Página limpa · 2 colunas") QUALQUER bloco
  // pode ir para qualquer coluna — é o usuário que monta a página. Nos demais
  // perfis, só os tipos que declaram `trocaColuna` (citação, nota, figura…).
  const { perfil, material } = contexto;
  const colunasLivres = perfil?.colunasLivres === true;
  if ((!def.trocaColuna && !colunasLivres) || usaUmaColuna(contexto)) return '';
  const atual = b.coluna || def.colunaPadrao;
  const materialExercicios = perfil?.id === 'artbook' && material.somenteExercicios;
  const iguais = materialExercicios || colunasLivres;
  return `<div class="campo"><label>${materialExercicios ? 'Coluna do exercício' : 'Coluna'}</label><div class="colunas">`
    + `<button data-coluna="texto" aria-pressed="${atual === COLUNA.TEXTO}">${iguais ? 'esquerda' : 'texto principal'}</button>`
    + `<button data-coluna="nota" aria-pressed="${atual === COLUNA.NOTA}">${iguais ? 'direita' : 'notas laterais'}</button>`
    + '</div></div>';
}

/**
 * O mini-desenho de um modelo, montado a partir da própria especificação: as
 * células saem com a proporção dos spans e as colunas com a largura real. É o
 * "mockup" que o autor escolhe — o desenho não pode divergir da grade.
 */
export function desenhoDoModelo(m: ReturnType<typeof modeloPorId>): string {
  const celulas = (quantas: number, proporcoes?: number[]) => Array.from({ length: quantas },
    (_, i) => `<span class="md-celula" style="flex:${proporcoes ? proporcoes[i] : 1}"></span>`).join('');
  const grupo = (dentro: string, largura?: number) => `<span class="md-grupo"${largura ? ` style="flex:${largura}"` : ''}>${dentro}</span>`;
  if (m.tipo === 'grade' || m.tipo === 'faixas') {
    // O `faixas` cresce com as figuras; na miniatura vale o desenho de duas.
    return '<span class="modelo-desenho md-grade">'
      + gradeDoModelo(m, 2).map((spans) => grupo(celulas(spans.length, spans))).join('')
      + '</span>';
  }
  if (m.tipo === 'colunas') {
    return '<span class="modelo-desenho md-colunas">'
      + (m.colunas ?? []).map((largura, i) => grupo(celulas(m.destaque && i === 0 ? 1 : 2), largura)).join('')
      + '</span>';
  }
  if (m.tipo === 'dobra') {
    return '<span class="modelo-desenho md-dobra">'
      + grupo(celulas(1)) + grupo(celulas(1)) + '</span>';
  }
  return '<span class="modelo-desenho md-livre">'
    + grupo(celulas(1)) + grupo(celulas(2)) + '</span>';
}

/** O rótulo do campo; com dica, ganha o "i" que abre o texto. */
export function rotuloDoCampo(f: CampoInspetor): string {
  return f.dica
    ? `<div class="rotulo-com-info"><label>${esc(f.label)}</label>${infoDe(String(f.dica))}</div>`
    : `<label>${esc(f.label)}</label>`;
}

/** O seletor visual de modelos: a "página mockup" da prancha. */
export function campoModelos(f: CampoInspetor, v: unknown): string {
  const atual = modeloPorId(v).id;
  return `<div class="campo">${rotuloDoCampo(f)}`
    + '<div class="modelos">'
    + MODELOS.map((m) => `<button type="button" class="modelo" data-modelo="${esc(m.id)}"`
      + ` aria-pressed="${m.id === atual}" title="${esc(m.dica || m.rotulo)}">`
      + desenhoDoModelo(m)
      + `<span class="modelo-nome">${esc(m.rotulo)}</span></button>`).join('')
    + '</div></div>';
}

/** O HTML de UM campo, conforme o `tipo` declarado no registry.
 *
 *  `chave` é o caminho no documento (`data-key`): num bloco é a própria
 *  `f.key`; numa célula de prancha é `linhas.<id>.<tipo>.<key>`, que é o
 *  caminho que o `updateDados` do state já entende. */
export function campoHTML(
  f: CampoInspetor, v: unknown, contexto: ContextoDeImagem, chave = f.key,
): string {
  if (f.tipo === 'modelos') return campoModelos(f, v);
  if (f.tipo === 'area') {
    const linhas = Math.min(24, Math.max(4, String(v).split('\n').length + 1));
    return `<div class="campo">${rotuloDoCampo(f)}`
      + `<textarea data-key="${esc(chave)}" rows="${linhas}">${esc(v)}</textarea></div>`;
  }
  if (f.tipo === 'escolha') {
    return `<div class="campo">${rotuloDoCampo(f)}`
      + `<select class="campo" data-key="${esc(chave)}">`
      + (f.opcoes || []).map(([val, rot]) => `<option value="${esc(val)}"${String(v) === String(val) ? ' selected' : ''}>${esc(rot)}</option>`).join('')
      + '</select></div>';
  }
  if (f.tipo === 'alternancia') {
    return '<div class="campo campo-com-info"><label class="campo-opcao">'
      + `<input type="checkbox" data-key="${esc(chave)}"${(chave === 'cabecalho' ? v !== false : v === true) ? ' checked' : ''}> ${esc(f.label)}`
      + `</label>${f.dica ? infoDe(String(f.dica)) : ''}</div>`;
  }
  if (f.tipo === 'arquivo') {
    return `<div class="campo">${rotuloDoCampo(f)}`
      + (v ? contexto.cartaoDeImagem.html(String(v), chave)
        : `<button type="button" data-upload-select="${esc(chave)}">Escolher imagem</button>`)
      + `<button type="button" data-tikz="${esc(chave)}">${chave.startsWith('linhas.') ? 'Compilar TikZ e inserir na subfigura' : 'Criar / editar TikZ'}</button>`
      + `<input type="file" accept="image/*" hidden data-upload-key="${esc(chave)}">`
      + (v ? `<div class="ajuda">${esc(v)}</div>` : '')
      + '</div>';
  }
  if (f.tipo === 'faixa') {
    const min = f.min ?? 1;
    const max = f.max ?? 100;
    const passo = f.passo ?? 1;
    const bruto = Number(String(v ?? '').replace(',', '.'));
    const percentual = Number.isFinite(bruto) && bruto > 0
      ? Math.max(min, Math.min(max, bruto <= 1 ? bruto * 100 : bruto))
      : f.padrao ?? max;
    const valor = Number(percentual.toFixed(2));
    return `<div class="campo">${rotuloDoCampo(f)}`
      + `<div class="controle-faixa-numero" data-faixa-pareada>`
      + `<input type="range" min="${min}" max="${max}" step="${passo}" value="${valor}"`
      + ` data-key="${esc(chave)}" aria-label="Ajustar ${esc(f.label)}">`
      + '<div class="controle-faixa-numero-valor">'
      + `<input type="number" min="${min}" max="${max}" step="${passo}" value="${valor}"`
      + ` data-key="${esc(chave)}" aria-label="Digitar ${esc(f.label)}">`
      + '<span aria-hidden="true">%</span></div></div>'
      + '</div>';
  }
  return `<div class="campo">${rotuloDoCampo(f)}`
    + `<input type="text" data-key="${esc(chave)}" value="${esc(v)}"></div>`;
}

const NOME_CELULA = {
  [TIPO_LINHA_PRANCHA.FIGURA]: 'Figura da prancha',
  [TIPO_LINHA_PRANCHA.CODIGO]: 'Código da prancha',
};

/** Num mockup a legenda não é desenhada na folha: o campo sai do painel da
 *  célula (senão o painel prometeria um texto que não aparece). */
export function camposDaCelula(
  b: BlocoInspetor, def: DefinicaoInspetor, celula: CelulaPrancha,
  modelo: ReturnType<typeof modeloPorId>, contexto: ContextoDeEstilo,
): CampoInspetor[] {
  const campos = def.camposCelula?.[celula.tipo] ?? [];
  const base = contexto.estiloId !== 'artbook' || modelo.tipo === 'livre' ? campos : campos.filter((f) => f.key !== 'legendaFigura');
  if (celula.tipo !== TIPO_LINHA_PRANCHA.FIGURA) return base;
  const linha = b.dados.linhas?.find((l) => l.id === celula.linha);
  const conteudo = String(linha?.figura?.tipo || 'imagem');
  return base.filter((f) => {
    if (f.key === 'imagem') return conteudo === 'imagem' || conteudo === 'tikz';
    if (f.key === 'equacaoLatex') return conteudo === 'equacao' || conteudo === 'grafico';
    return true;
  }).map((f) => f.key === 'imagem' && conteudo === 'tikz'
    ? { ...f, label: 'Imagem do desenho TikZ', dica: 'Use Criar / editar TikZ para compilar o código e salvar o retrato que aparece na página e no PDF.' }
    : f);
}

/** A parte selecionada mantém o título geral da composição no mesmo formulário. */
export function htmlDaCelula(
  b: BlocoInspetor, def: DefinicaoInspetor, celula: CelulaPrancha, contexto: ContextoDaCelula,
): string {
  const prefixo = `linhas.${celula.linha}.${celula.tipo}.`;
  const modelo = modeloPorId(b.dados.modelo);
  const campos = camposDaCelula(b, def, celula, modelo, contexto);
  const numero = contexto.numeros.get(`${b.id}:${celula.linha}:${celula.tipo}`);
  const escritos = campos.filter((f) => f.inline).map((f) => esc(f.label)).join(' e ');
  const compoeFigura = contexto.estiloId !== 'artbook';
  const notaModelo = compoeFigura || modelo.tipo === 'livre' ? ''
    : ` O modelo <b>${esc(modelo.rotulo)}</b> não desenha legendas — a etiqueta continua`
      + ' valendo para o <code>\\ref{}</code> no texto.';
  const nome = compoeFigura ? (celula.tipo === 'figura' ? 'Subfigura' : 'Código') : NOME_CELULA[celula.tipo];
  const html = `<p class="vazio"><b>${esc(nome || 'Célula da prancha')}</b>`
    + (numero ? ` — ${esc(numero)}` : '') + '</p>'
    + '<div class="ajuda" style="margin-bottom:8px">'
    + (escritos ? `O texto de <b>${escritos}</b> é escrito na folha. ` : '')
    + (compoeFigura ? '' : 'Este painel vale só para esta célula.') + notaModelo + '</div>'
    + (compoeFigura ? '' : '<div class="campo"><button type="button" data-voltar-prancha>← Opções da prancha</button></div>');
  const itens: Array<{ chave: string; html: string }> = [];
  if (compoeFigura) {
    itens.push({ chave: 'titulo', html: campoHTML(
      { key: 'titulo', label: 'Título da figura composta', tipo: TIPO_CAMPO.TEXTO },
      b.dados.titulo ?? '', contexto, 'titulo',
    ) });
  }
  if (campos.some((f) => f.key === 'etiqueta')) {
    itens.push({ chave: 'etiqueta', html: ajudaEtiquetas(contexto.rotulos()) });
  }
  for (const f of campos) {
    if (f.inline) continue;
    const chave = prefixo + f.key;
    itens.push({ chave: f.key, html: campoHTML(f, contexto.lerDados(b, chave) ?? '', contexto, chave) });
  }
  const configuracaoGrafico = celula.tipo === TIPO_LINHA_PRANCHA.FIGURA
    && String(b.dados.linhas?.find((l) => l.id === celula.linha)?.figura?.tipo || '') === 'grafico'
    ? htmlDaConfiguracaoGrafico(b, celula) : '';
  return html + agruparEmSecoes(itens, gruposAbertosConhecidos(contexto.abertos)) + configuracaoGrafico;
}

export function htmlDaConfiguracaoGrafico(b: BlocoInspetor, celula: CelulaPrancha): string {
  const linha = b.dados.linhas?.find((l) => l.id === celula.linha);
  const f = linha?.figura ?? {};
  const atual = normalizarFigura(f.grafico || { tipo: 'contour_map', altura: 60, opcoes: {} })!;
  const rotulos: Record<string, string> = {
    explicit_2d: 'Função explícita 2D', polar: 'Polar', parametric_2d: 'Paramétrica 2D',
    linear_constraint: 'Restrição linear', ode_1st: 'EDO de primeira ordem', ode_2nd: 'EDO de segunda ordem',
    definite_integral: 'Integral definida', indefinite_integral: 'Integral indefinida',
    surface_3d: 'Superfície 3D', surface_3d_pm: 'Superfície 3D (paramétrica)',
    parametric_3d: 'Curva paramétrica 3D', parametric_surface_3d: 'Superfície paramétrica 3D',
    contour_map: 'Mapa de contorno', pde_heat: 'Mapa de calor (EDP)',
    vector_field_2d: 'Campo vetorial 2D', vector_field_3d: 'Campo vetorial 3D',
  };
  const tipo = TIPOS_DE_FIGURA.includes(atual.tipo) ? atual.tipo : 'contour_map';
  const opcoes = opcoesEfetivas({ tipo, opcoes: atual.opcoes });
  const path = `linhas.${celula.linha}.figura.grafico`;
  const tipos = TIPOS_DE_FIGURA.map((id) => `<option value="${esc(id)}"${id === tipo ? ' selected' : ''}>${esc(rotulos[id] || id)}</option>`).join('');
  const checks = ['showGrid', 'showAxisLabels', 'showColorbar', 'enforce1to1']
    .filter((chave) => chave !== 'enforce1to1' || camposDoTipo(tipo).some((campo) => campo.chave === chave)).map((chave) => {
    const rotulo = chave === 'showGrid' ? 'Grade de fundo' : chave === 'showAxisLabels' ? 'Rótulos dos eixos'
      : chave === 'enforce1to1' ? 'Manter proporção 1:1 dos eixos' : 'Escala de cores';
    return `<label><input type="checkbox" data-grafico-config="${chave}" data-grafico-path="${esc(path)}"${opcoes[chave] !== false ? ' checked' : ''}> ${rotulo}</label>`;
  }).join('');
  const paletas = PALETAS.map((p) => `<option value="${esc(p.valor)}"${p.valor === opcoes.palette ? ' selected' : ''}>${esc(p.label)}</option>`).join('');
  return '<details class="campo figura-config" open><summary>Configuração do gráfico</summary><div class="figura-config-corpo">'
    + `<label class="campo-rotulo">Tipo de gráfico<select data-grafico-config="tipo" data-grafico-path="${esc(path)}">${tipos}</select></label>`
    + `<label class="campo-rotulo">Altura do gráfico (mm)<input type="number" min="20" max="160" step="5" value="${atual.altura}" data-grafico-config="altura" data-grafico-path="${esc(path)}"></label>`
    + `<div class="opcoes-coluna">${checks}</div>`
    + `<label class="campo-rotulo">Paleta de cores<select data-grafico-config="palette" data-grafico-path="${esc(path)}">${paletas}</select></label>`
    + '<p class="ajuda">O tipo precisa ser compatível com a expressão. Exemplo de mapa de contorno: <code>z=x^2-y^2</code>.</p>'
    + '</div></details>';
}

/**
 * O que o modelo escolhido faz com o que está guardado na prancha: figuras
 * que não cabem no mockup e células de código (que só o modelo Livre desenha).
 * É aviso, não perda — nada é apagado do documento.
 */
export function avisoDoModeloDaPrancha(b: BlocoInspetor, contexto: ContextoDeEstilo): string {
  if (contexto.estiloId === 'tg-ita') return '';
  const modelo = modeloPorId(b.dados.modelo);
  const figuras = linhasComFigura(b.dados as EntradaPrancha).length;
  const capacidade = capacidadeDoModelo(modelo);
  const notas = [];
  if (capacidade !== null && figuras > capacidade) {
    notas.push(`<b>${esc(modelo.rotulo)}</b> desenha ${capacidade} figura(s) e a prancha tem `
      + `${figuras}: as que sobram ficam guardadas até você trocar o modelo.`);
  }
  const codigos = (b.dados.linhas || []).filter((l) => l?.codigo).length;
  if (codigos && modelo.tipo !== 'livre') {
    notas.push(`${codigos} célula(s) de código ficam guardadas — elas só aparecem no modelo Livre.`);
  }
  if (!notas.length) return '';
  return `<div class="ajuda" style="margin-bottom:8px">${notas.join(' ')}</div>`;
}

/** Os campos do formulário e os recortes que valem para o bloco. */
export function camposDoFormulario(b: BlocoInspetor, def: DefinicaoInspetor, contexto: ContextoDoDocumento) {
  // Campos com `inline: true` são editados na própria folha: aqui não aparecem,
  // para não existirem dois lugares dizendo a mesma coisa. O recorte só vale
  // nos mockups de célula fixa (grade e colunas), e o vão só nos mockups: no
  // Livre as linhas têm as proporções próprias, e os campos nem aparecem.
  const modelo = b.tipo === TIPO_BLOCO.PRANCHA ? modeloPorId(b.dados.modelo) : null;
  const figuraComposta = modelo && contexto.estiloId !== 'artbook';
  const definicaoCampos = (figuraComposta
    ? [{ key: 'titulo', label: 'Título da figura composta', tipo: TIPO_CAMPO.TEXTO }]
    : [...((typeof def.fields === 'function' ? def.fields(b) : def.fields) ?? []), ...camposEditoriais(b.tipo, contexto.estiloId)]);
  const campos = definicaoCampos.filter((f) => {
    if (f.inline) return false;
    // O CSS acadêmico mantém todas as células com fundo branco.
    if (b.tipo === TIPO_BLOCO.TABELA && f.key === 'listrada' && usaUmaColuna(contexto)) return false;
    if (f.key === 'recorte') return !!modelo && modeloAceitaRecorte(modelo);
    if (f.key === 'vao') return !!modelo && modelo.tipo !== 'livre';
    return true;
  });
  const temInline = definicaoCampos.some((f) => f.inline) || b.tipo === TIPO_BLOCO.PRANCHA;
  return { definicaoCampos, campos, temInline, figuraComposta };
}

/** Lista as etiquetas do documento, para copiar no `\\ref{}` do texto. */
export function ajudaEtiquetas(atuais: ReadonlyMap<string, RotuloDocumento>): string {
  if (!atuais.size) {
    return '<div class="campo"><label>Etiquetas</label><div class="ajuda">'
      + 'Nenhuma etiqueta ainda. Preencha a <b>Etiqueta</b> aqui e cite no texto com '
      + '<code>\\ref{fig:x}</code> (ou <code>\\eqref{eq:x}</code> em equação).</div></div>';
  }
  const lista = [...atuais.entries()]
    .map(([k, v]) => `<code>\\ref{${esc(k)}}</code> = ${esc(v.nome)} ${esc(v.numero)}`)
    .join('<br>');
  return `<div class="campo"><label>Etiquetas do documento</label><div class="ajuda">${lista}</div></div>`;
}
