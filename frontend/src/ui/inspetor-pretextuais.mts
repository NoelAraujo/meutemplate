// filepath: web/src/ui/inspetor-pretextuais.mts
// ============================================================================
// PRÉ-TEXTUAIS NO INSPETOR — catálogos, UNIP, UNIFESP e ITA em HTML puro.
//
// O perfil do documento, os destaques e as seções abertas chegam no contexto.
// Nada aqui lê o DOM, `state` ou o perfil por conta própria.
// ============================================================================

import { TITULACOES_ORIENTADOR } from '../perfis/orientacao-ita.mts';
import { esc } from '../esc.ts';
import { TIPO_BLOCO } from '../constants.ts';
import { podeGerarAbstract } from '../perfis/traducao-resumo.mts';
import {
  temCoorientadorAtivo, paginaOpcionalAtiva,
  LISTAS_OPCIONAIS_ITA, listaOpcionalAtiva, entradasListasIta, PAGINAS_POS_TEXTUAIS_ITA,
} from '../perfis/pretextuais-ita.mts';
import { especializacaoDoCurso } from '../perfis/pretextuais-ita-folhas.mts';
import { catalogoDeCurso, catalogosDoPerfil, itensVisiveis } from '../perfis/cursos.mts';
import type { CatalogoDeCursos } from '../perfis/cursos.mts';
import type { BlocoInspetor, DadosInspetor } from './inspetor-campos.mts';

/**
 * Os cursos de graduação da UNIP, da FONTE ÚNICA dos catálogos
 * (`perfis/cursos.mts`). O inspetor da UNIP tem um seletor próprio, mais rico
 * (com o campo de curso personalizado); ele lê a lista daqui para não haver
 * duas cópias — as demais telas usam o seletor genérico de `htmlDosCatalogos`.
 */
export const itensDoCursoUnip: readonly string[] = catalogoDeCurso('tcc-unip', 'curso')?.itens ?? [];
export const catalogoCursoUnip = catalogoDeCurso('tcc-unip', 'curso');
export const catalogoCidadeUnip = catalogoDeCurso('tcc-unip', 'cidade');

export function opcoesUnip(catalogo: CatalogoDeCursos | null, atual: string, filtro = ''): string {
  if (!catalogo) return '';
  const chave = (texto: string): string => texto.normalize('NFD')
    .replace(/[\u0300-\u036f]/gu, '').trim().replace(/\s+/gu, ' ').toLocaleLowerCase('pt-BR');
  const visiveis = itensVisiveis(catalogo, filtro);
  const foraDaLista = Boolean(atual) && !visiveis.some((item) => chave(item) === chave(atual));
  const preservada = foraDaLista
    ? `<option value="${esc(atual)}" selected>${catalogo.itens.includes(atual) ? esc(atual) : `Personalizado: ${esc(atual)}`}</option>`
    : '';
  const opcoes = visiveis.map((item) => `<option value="${esc(item)}"${chave(item) === chave(atual) ? ' selected' : ''}>${esc(item)}</option>`).join('');
  return `<option value=""${atual ? '' : ' selected'}>— Selecione —</option>${preservada}${opcoes}`;
}

/** Rótulo do campo, para o formulário do catálogo. */
const ROTULO_DO_CATALOGO: Record<string, string> = {
  curso: 'Curso',
  programa: 'Programa de pós-graduação',
  area: 'Área de concentração',
  opcao: 'Opção',
  unidade: 'Unidade / campus',
};

/**
 * O formulário de um campo que tem CATÁLOGO OFICIAL (curso, programa, área,
 * opção, unidade). O `<select>` leva `data-key`, então quem grava é o mesmo
 * caminho de todo campo do inspetor — não há handler novo.
 *
 * A PROCEDÊNCIA do catálogo (unidade, cidade, fonte e data da conferência) NÃO
 * é mostrada: ela é registro nosso, mora em `perfis/cursos.mts` e em
 * `docs/arquitetura/CURSOS-E-PROGRAMAS.md`. O autor do trabalho quer escolher o
 * curso, não ler a nossa nota de manutenção.
 */
/**
 * As `<option>` de um catálogo — com a cascata aplicada e o valor atual
 * preservado.
 *
 * Exportada porque é usada em DOIS momentos: ao montar o formulário e ao
 * ATUALIZAR as opções na hora em que o campo que filtra muda (ver
 * `atualizarCascata`). Duas montagens diferentes divergiriam.
 */
export function opcoesDoCatalogo(catalogo: CatalogoDeCursos, atual: string, valorDoFiltro: unknown): string {
  const visiveis = itensVisiveis(catalogo, valorDoFiltro);
  const conhecido = catalogo.itens.includes(atual);
  // O valor que já está no bloco NUNCA some do formulário: se o filtro o esconde
  // (é de outra cidade), ele entra como a primeira opção.
  const foraDoFiltro = Boolean(atual) && !visiveis.includes(atual);
  const personalizado = foraDoFiltro
    ? `<option value="${esc(atual)}" selected>${conhecido ? esc(atual) : `Personalizado: ${esc(atual)}`}</option>`
    : '';
  const opcoes = visiveis
    .map((item) => `<option value="${esc(item)}"${item === atual ? ' selected' : ''}>${esc(item)}</option>`)
    .join('');
  return `<option value=""${atual ? '' : ' selected'}>— Selecione —</option>${personalizado}${opcoes}`;
}

export function htmlDoCatalogoDeCursos({ bloco, campo, catalogo, aberto }: {
  bloco: BlocoInspetor;
  campo: string;
  catalogo: CatalogoDeCursos;
  aberto: boolean;
}): string {
  const atual = String(bloco.dados?.[campo] ?? '').trim();
  const rotulo = ROTULO_DO_CATALOGO[campo] ?? campo;
  // CASCATA: se o catálogo depende de outro campo (na UNIFESP, a cidade), só os
  // itens daquele valor aparecem. Escolher São José dos Campos tira da lista os
  // programas da Escola Paulista de Medicina.
  const filtro = catalogo.filtro ? bloco.dados?.[catalogo.filtro.campo] : '';
  return `<details class="grupo-campos" data-grupo="catalogo-${esc(campo)}"${aberto ? ' open' : ''}>`
    + `<summary>${esc(catalogo.titulo)}</summary>`
    + '<div class="grupo-corpo">'
    + `<div class="campo"><label for="catalogo-${esc(campo)}">${esc(rotulo)}</label>`
    + `<select id="catalogo-${esc(campo)}" class="campo" data-key="${esc(campo)}" data-catalogo-campo="${esc(campo)}">`
    + opcoesDoCatalogo(catalogo, atual, filtro)
    + '</select></div>'
    + '</div></details>';
}

function controlesOrientador(dados: DadosInspetor, pessoa: 'orientador' | 'coorientador'): string {
  const co = pessoa === 'coorientador';
  const pessoaLabel = co ? 'coorientador' : 'orientador';
  const generoKey = co ? 'coorientadorGenero' : 'orientadorGenero';
  const titulacaoKey = co ? 'coorientadorTitulacao' : 'orientadorTitulacao';
  const genero = dados[generoKey] === 'feminino' ? 'feminino' : 'masculino';
  return '<div class="campo">'
    + `<label for="${generoKey}">Gênero do ${pessoaLabel}</label>`
    + `<select id="${generoKey}" class="campo" data-key="${generoKey}">`
    + `<option value="masculino"${genero === 'masculino' ? ' selected' : ''}>Masculino — ${co ? 'Coorientador' : 'Orientador'}</option>`
    + `<option value="feminino"${genero === 'feminino' ? ' selected' : ''}>Feminino — ${co ? 'Coorientadora' : 'Orientadora'}</option>`
    + '</select></div>'
    + `<div class="campo"><label for="${titulacaoKey}">Titulação do ${pessoaLabel}</label>`
    + `<select id="${titulacaoKey}" class="campo" data-key="${titulacaoKey}">`
    + TITULACOES_ORIENTADOR.map(t => `<option value="${esc(t.valor)}"${t.valor === (dados[titulacaoKey] || '') ? ' selected' : ''}>${esc(t.label)}</option>`).join('')
    + '</select></div>';
}

export interface ContextoDosPretextuais {
  abertos: ReadonlySet<string>;
  perfilDocumento: string;
  destaques: string | undefined;
  blocos: BlocoInspetor[];
  numeros: () => Map<string, string>;
}

/** O painel de catálogos e opções dos blocos pré-textuais. */
export function htmlDosPretextuais(
  b: BlocoInspetor, contexto: ContextoDosPretextuais,
): string {
  const { abertos, perfilDocumento, blocos, numeros } = contexto;
  const destacado = contexto.destaques === 'todos';
  let html = `<div class="campo pretextual-destaques"><button type="button" class="pretextual-destaque-toggle" data-pretextual-destacar aria-pressed="${destacado}">${destacado ? 'Ocultar realce adicional' : 'Realçar campos editáveis'}</button>`
    + '<button type="button" class="pretextual-destaque-toggle" data-pretextual-remover>Remover páginas pré-textuais</button></div>';
  // Seletor dos campos que têm CATÁLOGO OFICIAL (curso, programa, área,
  // opção, unidade) — vale para TODO template com lista em
  // `perfis/cursos.mts`. A UNIP e o ITA ficam de fora porque já têm um grupo
  // próprio mais completo, que lê a MESMA lista (e mostra a procedência).
  if (!['tcc-unip', 'tg-ita', 'tese-ita'].includes(perfilDocumento)) {
    for (const { campo, catalogo } of catalogosDoPerfil(perfilDocumento)) {
      html += htmlDoCatalogoDeCursos({
        bloco: b, campo, catalogo, aberto: abertos.has(`catalogo-${campo}`),
      });
    }
  }
  if (b.tipo === TIPO_BLOCO.PRETEXTUAIS_UNIP && perfilDocumento === 'tcc-unip') {
    const opcao = (chave: string, rotulo: string) => `<label class="rotulo-checkbox"><input type="checkbox" data-key="${chave}"${b.dados[chave] ? ' checked' : ''}> <span>${rotulo}</span></label>`;
    const gruposUnip: string[] = ['unip-curso', 'unip-impressao', 'unip-orientacao', 'unip-ficha', 'unip-pre-textuais', 'unip-listas', 'unip-pos-textuais'];
    const grupoUnip = (id: string, nome: string, conteudo: string) => `<details class="grupo-campos" data-grupo="${id}"${abertos.has(id) || (id === 'unip-curso' && !gruposUnip.some((g) => abertos.has(g))) ? ' open' : ''}><summary>${nome}</summary><div class="grupo-corpo">${conteudo}</div></details>`;
    html += '<div class="ajuda">Os campos de capa, rosto, aprovação e resumo são editados diretamente nas folhas. A ficha catalográfica é montada automaticamente; informe a área de concentração e os assuntos para completar a catalogação.</div>';
    const cursoAtual = String(b.dados.curso || '').trim();
    const cursoConhecido = itensDoCursoUnip.includes(cursoAtual);
    const cidadeAtual = String(b.dados.cidade || '').trim();
    const opcoesCurso = opcoesUnip(catalogoCursoUnip, cursoConhecido ? cursoAtual : '', cidadeAtual);
    const outroSelecionado = !cursoConhecido && Boolean(cursoAtual);
    html += grupoUnip('unip-curso', 'Curso de graduação',
      '<div class="campo unip-cidade-seletor">'
      + '<label for="unip-cidade-select">Cidade ou localidade</label>'
      + `<select id="unip-cidade-select" class="campo" data-key="cidade" data-unip-cidade-select>`
      + `${opcoesUnip(catalogoCidadeUnip, cidadeAtual)}</select>`
      + '<div class="ajuda">As opções de curso consideram os campi e polos registrados para esta cidade.</div></div>'
      + '<div class="campo unip-curso-seletor">'
      + '<label for="unip-curso-select">Selecione o curso</label>'
      + `<select id="unip-curso-select" class="campo" data-unip-curso-select>`
      + `${opcoesCurso}`
      + `<option value="__outro__"${outroSelecionado ? ' selected' : ''}>Outro curso…</option></select>`
      + `<div class="unip-curso-personalizado"${outroSelecionado ? '' : ' hidden'}>`
      + '<label for="unip-curso-personalizado">Nome do curso</label>'
      + `<input id="unip-curso-personalizado" class="campo" type="text" data-key="curso" value="${esc(outroSelecionado ? cursoAtual : '')}" placeholder="Digite o nome do curso">`
      + '</div>'
      + '<div class="campo unip-grau-seletor">'
      + '<label for="unip-grau-select">Título de graduação</label>'
      + `<select id="unip-grau-select" class="campo" data-unip-grau-select>`
      + `<option value=""${!b.dados.grauGraduacao ? ' selected' : ''}>— Conforme o modelo UNIP —</option>`
      + `<option value="bacharelado"${b.dados.grauGraduacao === 'bacharelado' ? ' selected' : ''}>Bacharel</option>`
      + `<option value="licenciatura"${b.dados.grauGraduacao === 'licenciatura' ? ' selected' : ''}>Licenciado</option>`
      + `<option value="tecnologia"${b.dados.grauGraduacao === 'tecnologia' ? ' selected' : ''}>Tecnólogo</option>`
      + `<option value="outro"${b.dados.grauGraduacao === 'outro' ? ' selected' : ''}>Outro título…</option></select>`
      + `<div class="unip-grau-personalizado"${b.dados.grauGraduacao === 'outro' ? '' : ' hidden'}>`
      + '<label for="unip-titulo-graduacao">Título</label>'
      + `<input id="unip-titulo-graduacao" class="campo" type="text" data-key="tituloGraduacao" value="${esc(b.dados.tituloGraduacao || '')}" placeholder="Ex.: Engenheiro">`
      + '</div></div>'
      + '</div>');
    const frenteVersoUnip = b.dados.frenteVerso !== false;
    html += grupoUnip('unip-impressao', 'Impressão',
      '<div class="campo">'
      + '<label for="unip-impressao-select">Modelo de impressão</label>'
      + '<select id="unip-impressao-select" class="campo" data-key="frenteVerso" data-booleano>'
      + `<option value="sim"${frenteVersoUnip ? ' selected' : ''}>Frente e verso (margens espelhadas)</option>`
      + `<option value="nao"${!frenteVersoUnip ? ' selected' : ''}>Só frente (margens fixas, número à direita)</option>`
      + '</select>'
      + '<p class="ajuda">Em frente e verso, páginas pares espelham margens e numeração e seções primárias abrem no anverso. Em só frente, todas as páginas mantêm 3 cm à esquerda, 2 cm à direita e número no canto superior direito, sem folhas em branco.</p></div>');
    const temCoorientadorUnip = temCoorientadorAtivo(b.dados);
    html += grupoUnip('unip-orientacao', 'Orientação',
      `<div class="unip-orientador-campos"><h4>Orientador(a)</h4>${controlesOrientador(b.dados, 'orientador')}</div>`
      + '<div class="campo pretextual-coorientador-campo"><label class="rotulo-checkbox">'
      + `<input type="checkbox" data-key="temCoorientador"${temCoorientadorUnip ? ' checked' : ''}>`
      + ' <span>Incluir coorientador(a)</span></label></div>'
      + (temCoorientadorUnip ? `<div class="unip-orientador-campos"><h4>Coorientador(a)</h4>${controlesOrientador(b.dados, 'coorientador')}</div>` : ''));
    html += grupoUnip('unip-ficha', 'Ficha catalográfica',
      `<div class="campo"><label for="unip-ficha-area">Área de concentração</label><input id="unip-ficha-area" class="campo" type="text" data-key="fichaAreaConcentracao" value="${esc(b.dados.fichaAreaConcentracao || '')}" placeholder="Ex.: Tecnologia da Informação"></div>`
      + `<div class="campo"><label for="unip-ficha-assuntos">Assuntos</label><textarea id="unip-ficha-assuntos" class="campo" data-key="fichaAssuntos" rows="3" placeholder="Um assunto por linha ou separados por ponto e vírgula">${esc(b.dados.fichaAssuntos || '')}</textarea><div class="ajuda">Se deixar em branco, a ficha usa as palavras-chave do resumo.</div></div>`);
    const elegivelUnip = podeGerarAbstract({ ...b.dados });
    html += grupoUnip('unip-traducao', 'Tradução do resumo',
      '<div class="campo traducao-resumo">'
      + `<button type="button" data-gerar-abstract${elegivelUnip ? '' : ' disabled'}>Traduzir resumo e palavras-chave</button>`
      + `<p class="ajuda" data-traducao-status aria-live="polite">${elegivelUnip
        ? 'Traduz os campos preenchidos e atualiza Abstract e Keywords. A tradução roda neste navegador; na primeira vez, o modelo será baixado e guardado em cache.'
        : 'Preencha o Resumo ou as Palavras-chave para habilitar a tradução.'}</p></div>`);
    const paginasOpcionais = '<div class="unip-opcoes-grade">'
      + opcao('temDedicatoria', 'Dedicatória') + opcao('temAgradecimentos', 'Agradecimentos') + opcao('temEpigrafe', 'Epígrafe')
      + opcao('temErrata', 'Errata')
      + '</div>';
    html += grupoUnip('unip-pre-textuais', 'Páginas pré-textuais opcionais', paginasOpcionais);
    const listasOpcionais = '<div class="unip-opcoes-grade">'
      + opcao('temListaFiguras', 'Lista de ilustrações') + opcao('temListaTabelas', 'Lista de tabelas')
      + opcao('temAbreviaturas', 'Lista de abreviaturas') + opcao('temSiglas', 'Lista de siglas')
      + opcao('temSimbolos', 'Lista de símbolos') + '</div>';
    html += grupoUnip('unip-listas', 'Listas opcionais', listasOpcionais);
    html += grupoUnip('unip-pos-textuais', 'Elementos pós-textuais', '<div class="unip-opcoes-grade">'
      + opcao('temApendice', 'Apêndices') + opcao('temAnexo', 'Anexos') + '</div>'
      + '<div class="unip-acoes-pos-textuais"><button type="button" data-adicionar-pos-textual="apendice">+ Adicionar apêndice</button>'
      + '<button type="button" data-adicionar-pos-textual="anexo">+ Adicionar anexo</button></div>');
  }
  if (b.tipo === TIPO_BLOCO.PRETEXTUAIS_UNIFESP
    && perfilDocumento === 'tese-unifesp') {
    const opcaoU = (chave: string, rotulo: string) => `<label class="rotulo-checkbox"><input type="checkbox" data-key="${chave}"${b.dados[chave] === true ? ' checked' : ''}> <span>${rotulo}</span></label>`;
    html += '<div class="ajuda">Capa, folha de rosto, ficha, folha de identificação, aprovação e resumo estruturado são editados diretamente nas folhas.</div>';
    html += '<details class="grupo-campos" data-grupo="unifesp-pre-textuais" open><summary>Páginas opcionais</summary><div class="grupo-corpo">'
      + '<div class="opcoes-coluna" style="display:flex;flex-direction:column;gap:2px;margin:6px 0;">'
      + opcaoU('temErrata', 'Errata')
      + opcaoU('temDedicatoria', 'Dedicatória')
      + opcaoU('temAgradecimentos', 'Agradecimentos')
      + opcaoU('temEpigrafe', 'Epígrafe')
      + '</div>'
      + '<div class="campo">' + opcaoU('frenteVerso', 'Frente e verso (anverso)')
      + '<p class="ajuda">Marque para imprimir frente e verso: cada elemento pré-textual e cada seção '
      + 'primária passa a começar no anverso, com a folha em branco que faltar.</p></div>'
      + '</div></details>';
    html += '<details class="grupo-campos" data-grupo="unifesp-listas"><summary>Listas</summary><div class="grupo-corpo">'
      + '<div class="ajuda">A norma 4.1.15 pede a lista de figuras e a de tabelas quando houver cinco ou mais. Deixe desmarcado para seguir a contagem automática.</div>'
      + '<div class="opcoes-coluna" style="display:flex;flex-direction:column;gap:2px;margin:6px 0;">'
      + opcaoU('temListaFiguras', 'Lista de figuras')
      + opcaoU('temListaTabelas', 'Lista de tabelas')
      + opcaoU('temAbreviaturas', 'Lista de abreviaturas, siglas e símbolos')
      + '</div></div></details>';
    html += '<details class="grupo-campos" data-grupo="unifesp-ia"><summary>Declaração de uso de IA</summary><div class="grupo-corpo">'
      + '<div class="ajuda">A declaração é obrigatória (norma 4.1.10). A folha sai por padrão com as duas declarações — a de uso e a negativa; apague a que não se aplica.</div>'
      + `<label class="rotulo-checkbox"><input type="checkbox" data-key="temDeclaracaoIA"${b.dados.temDeclaracaoIA !== false ? ' checked' : ''}> <span>Incluir a folha de declaração</span></label>`
      + '</div></details>';
  }
  if (b.tipo === TIPO_BLOCO.PRETEXTUAIS_ITA
    && ['tg-ita', 'tese-ita'].includes(perfilDocumento)) {
    // Os grupos dobráveis usam o mesmo .grupo-campos da figura; o id entra
    // em `abertos` no toggle e sobrevive ao redesenho. Se nenhum grupo do
    // bloco estiver aberto, o primeiro abre — regra do agruparEmSecoes.
    const idsPretextual = ['pretextual-conteudo', 'pretextual-orientacao', 'pretextual-paginas', 'pretextual-traducao'];
    const grupoPretextual = (id: string, nome: string, corpo: string) => {
      const aberta = abertos.has(id)
        || (id === idsPretextual[0] && !idsPretextual.some((g) => abertos.has(g)));
      return `<details class="grupo-campos" data-grupo="${id}"${aberta ? ' open' : ''}>`
        + `<summary>${nome}</summary><div class="grupo-corpo">${corpo}</div></details>`;
    };

    const catalogoIta = catalogoDeCurso('tg-ita', 'curso');
    const itensIta: readonly string[] = catalogoIta?.itens ?? [];
    const cursoAtual = String(b.dados.curso || '').trim();
    const cursoConhecido = itensIta.includes(cursoAtual);
    const opcoesCurso = itensIta.map((c) => (
      `<option value="${esc(c)}" title="${esc(c)}"${c === cursoAtual ? ' selected' : ''}>${esc(especializacaoDoCurso(c))}</option>`
    )).join('');
    const opcaoPersonalizada = (!cursoConhecido && cursoAtual)
      ? `<option value="${esc(cursoAtual)}" data-custom="true" selected>Personalizado: ${esc(cursoAtual)}</option>`
      : '';
    const opcaoVazia = `<option value=""${!cursoAtual ? ' selected' : ''}>— Selecione um curso do ITA —</option>`;
    html += grupoPretextual('pretextual-conteudo', 'Conteúdo',
      '<div class="campo pretextual-curso-seletor">'
      + '<label for="pretextual-curso-select">Curso de Graduação</label>'
      + `<select id="pretextual-curso-select" class="campo" data-key="curso" data-pretextual-curso>`
      + `${opcaoVazia}${opcoesCurso}${opcaoPersonalizada}`
      + '</select>'
      + '</div>');

    const temCoorientador = temCoorientadorAtivo(b.dados);
    const temDedicatoria = paginaOpcionalAtiva(b.dados, 'dedicatoria');
    const temAgradecimentos = paginaOpcionalAtiva(b.dados, 'agradecimentos');
    const temEpigrafe = paginaOpcionalAtiva(b.dados, 'epigrafe');
    // Direto, e não `paginaOpcionalAtiva`: a errata nasce desligada.
    const temErrata = b.dados.temErrata === true;

    html += grupoPretextual('pretextual-orientacao', 'Orientação',
      controlesOrientador(b.dados, 'orientador')
      + '<div class="campo pretextual-coorientador-campo">'
      + '<label class="rotulo-checkbox">'
      + `<input type="checkbox" data-key="temCoorientador"${temCoorientador ? ' checked' : ''}>`
      + ' <span>Incluir coorientador(a)</span>'
      + '</label></div>'
      + (temCoorientador ? controlesOrientador(b.dados, 'coorientador') : ''));

    const listas = entradasListasIta({ blocks: blocos, dados: b.dados, numeros: numeros() });
    let opcoesPaginas = '<div class="campo pretextual-paginas-opcionais">'
      + '<label>Páginas Opcionais</label>'
      + '<div class="opcoes-coluna" style="display:flex;flex-direction:column;gap:2px;margin:6px 0;">'
      + `<label class="rotulo-checkbox"><input type="checkbox" data-key="temDedicatoria"${temDedicatoria ? ' checked' : ''}> <span>Dedicatória</span></label>`
      + `<label class="rotulo-checkbox"><input type="checkbox" data-key="temAgradecimentos"${temAgradecimentos ? ' checked' : ''}> <span>Agradecimentos</span></label>`
      + `<label class="rotulo-checkbox"><input type="checkbox" data-key="temEpigrafe"${temEpigrafe ? ' checked' : ''}> <span>Epígrafe</span></label>`
      + `<label class="rotulo-checkbox"><input type="checkbox" data-key="temErrata"${temErrata ? ' checked' : ''}> <span>Errata</span></label>`
      + '</div></div>'
      + '<div class="campo pretextual-listas-opcionais"><label>Listas opcionais</label>';
    for (const lista of LISTAS_OPCIONAIS_ITA) {
      const prop = `tem${lista.chave[0].toUpperCase()}${lista.chave.slice(1)}`;
      const ativa = listaOpcionalAtiva(b.dados, lista.chave, listas[lista.chave]);
      opcoesPaginas += `<label class="rotulo-checkbox"><input type="checkbox" data-key="${prop}"${ativa ? ' checked' : ''}> <span>${esc(lista.titulo)}</span></label>`;
    }
    opcoesPaginas += '<div class="pretextual-ajustes-listas">'
      + '<label for="pretextual-largura-simbolos">Largura da coluna de símbolos (mm)</label>'
      + `<input id="pretextual-largura-simbolos" type="number" min="8" max="50" step="0.5" data-key="larguraColunaSimbolosMm" value="${esc(b.dados.larguraColunaSimbolosMm ?? 12.5)}">`
      + '<label for="pretextual-fonte-siglas">Tamanho do texto de abreviaturas e siglas (pt)</label>'
      + `<input id="pretextual-fonte-siglas" type="number" min="8" max="20" step="0.5" data-key="tamanhoFonteSiglasPt" value="${esc(b.dados.tamanhoFonteSiglasPt ?? 12)}">`
      + '</div>';
    opcoesPaginas += '</div>';
    opcoesPaginas += '<div class="campo pretextual-pos-textuais"><label>Páginas pós-textuais</label>'
      + '<div class="opcoes-coluna" style="display:flex;flex-direction:column;gap:2px;margin:6px 0;">';
    for (const pagina of PAGINAS_POS_TEXTUAIS_ITA) {
      const prop = `tem${pagina.chave[0].toUpperCase()}${pagina.chave.slice(1)}`;
      const ativa = b.dados[prop] === true;
      opcoesPaginas += `<label class="rotulo-checkbox"><input type="checkbox" data-key="${prop}"${ativa ? ' checked' : ''}> <span>${esc(pagina.titulo)}</span></label>`;
    }
    // As MESMAS ações do bloco da UNIP: o primeiro apêndice/anexo liga o
    // elemento A (que mora neste bloco, editável na própria folha); do
    // segundo em diante nasce um capítulo com `_posTextual` e a letra
    // seguinte (ver `app/colaboracao.ts`).
    opcoesPaginas += '</div>'
      + '<div class="unip-acoes-pos-textuais"><button type="button" data-adicionar-pos-textual="apendice">+ Adicionar apêndice</button>'
      + '<button type="button" data-adicionar-pos-textual="anexo">+ Adicionar anexo</button></div>';
    // A Folha de Registro é a última folha do TG: obrigatória na versão
    // FINAL, mas nasce DESLIGADA, como as demais pós-textuais opcionais —
    // um trabalho em rascunho não precisa dela. Campo ausente vale
    // desligado, o mesmo que `folhaRegistroAtiva` responde.
    const registroAtivo = b.dados.temFolhaRegistro === true;
    opcoesPaginas += '<label class="rotulo-checkbox"><input type="checkbox" data-key="temFolhaRegistro"'
      + `${registroAtivo ? ' checked' : ''}> <span>Folha de Registro do Documento</span></label>`;
    opcoesPaginas += '</div>'
      + '<div class="campo" style="margin-top:8px">'
      + `<label class="rotulo-checkbox"><input type="checkbox" data-key="frenteVerso"${b.dados.frenteVerso === true ? ' checked' : ''}> <span>Frente e verso (anverso)</span></label>`
      + '<p class="ajuda">Marque para imprimir frente e verso: cada elemento pré-textual e cada seção '
      + 'primária passa a começar no anverso, com a folha em branco que faltar.</p></div>'
      + '</div>';
    html += grupoPretextual('pretextual-paginas', 'Páginas e listas', opcoesPaginas);

    const elegivel = podeGerarAbstract({ ...b.dados });
    html += grupoPretextual('pretextual-traducao', 'Tradução automática',
      '<div class="campo traducao-resumo">'
      + `<button type="button" data-gerar-abstract${elegivel ? '' : ' disabled'}>Traduzir Resumo e Palavras-chave</button>`
      + `<p class="ajuda" data-traducao-status aria-live="polite">${elegivel
        ? 'Traduz os campos preenchidos e atualiza Abstract e Keywords. A tradução roda neste navegador; na primeira vez, o modelo será baixado e guardado em cache.'
        : 'Preencha o Resumo ou as Palavras-chave para habilitar a tradução.'}</p></div>`);
  }
  return html;
}
