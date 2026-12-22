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
import { analisarResumos } from '../analise/resumo.mts';
import {
  revisarSiglas, siglasARevisar, conflitosPendentes,
  type DadosSiglas, type DadosSimbolos,
} from '../analise/siglas-revisao.mts';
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
  const { abertos, perfilDocumento } = contexto;
  const destacado = contexto.destaques === 'todos';
  const ehItaPretextual = b.tipo === TIPO_BLOCO.PRETEXTUAIS_ITA && ['tg-ita', 'tese-ita'].includes(perfilDocumento);
  // No ITA, "Realçar" e "Remover" vão para o rodapé do mapa das páginas.
  let html = ehItaPretextual ? '' : `<div class="campo pretextual-destaques"><button type="button" class="pretextual-destaque-toggle" data-pretextual-destacar aria-pressed="${destacado}">${destacado ? 'Ocultar realce adicional' : 'Realçar campos editáveis'}</button>`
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
  if (ehItaPretextual) {
    html += htmlMapaDasPaginasIta(b, contexto);
  }
  return html;
}

const ICONE_CADEADO = '<svg class="pm-cadeado" viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" focusable="false"><path fill="currentColor" d="M5 7V5a3 3 0 1 1 6 0v2h.5A1.5 1.5 0 0 1 13 8.5v5a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 3 13.5v-5A1.5 1.5 0 0 1 4.5 7H5Zm1.5 0h3V5a1.5 1.5 0 0 0-3 0v2Z"/></svg>';

/** Uma linha do mapa: miniatura, nome (com selo/legenda) e, à direita, cadeado ou interruptor. */
function linhaDePagina(opcoes: {
  id: string; nome: string; extra?: string; legenda?: string;
  chave?: string; ligada?: boolean; subtela?: string;
}): string {
  const { id, nome, extra = '', legenda = '', chave, ligada = true, subtela } = opcoes;
  const fim = chave
    ? `<label class="pm-sw" title="${esc(nome)}"><input type="checkbox" data-key="${chave}"${ligada ? ' checked' : ''} aria-label="Incluir ${esc(nome)}"><span></span></label>`
    : `<span class="pm-trava" title="Obrigatória">${ICONE_CADEADO}</span>`;
  return `<div class="pm-pagina${ligada ? '' : ' pm-desligada'}" data-pagina="${esc(id)}">`
    // Página com tela própria (siglas, símbolos): a miniatura vira o botão de abrir, em azul.
    + (subtela && ligada
      ? `<button type="button" class="pm-mini pm-mini-abrir" data-abrir-subtela="${esc(subtela)}" title="Abrir ${esc(nome)}" aria-label="Abrir ${esc(nome)}"></button>`
      : '<span class="pm-mini" aria-hidden="true"></span>')
    + `<span class="pm-nome">${esc(nome)}${extra}${legenda ? `<span class="pm-legenda">${legenda}</span>` : ''}</span>`
    + `${fim}</div>`;
}

const selo = (tom: 'ok' | 'aviso', texto: string): string => `<span class="pm-selo pm-selo-${tom}">${esc(texto)}</span>`;
const chaveTem = (chave: string): string => `tem${chave[0].toUpperCase()}${chave.slice(1)}`;
const linhaProp = (rotulo: string, valor: string, extra = ''): string => (
  `<div class="pm-chave">${esc(rotulo)}</div><div class="pm-valor${extra}">${valor}</div>`
);

/**
 * Orientação do mapa ITA: UM menu, no mesmo padrão do Curso. Titulação e gênero
 * juntos, agrupados ("Orientador": Prof. Dr.… / "Orientadora": Profa. Dra.…).
 * O valor é "titulacao|genero"; `data-genero-key` diz ao inspetor que grava os dois.
 */
function menuDeOrientacao(dados: DadosInspetor, pessoa: 'orientador' | 'coorientador'): string {
  const co = pessoa === 'coorientador';
  const generoKey = co ? 'coorientadorGenero' : 'orientadorGenero';
  const titulacaoKey = co ? 'coorientadorTitulacao' : 'orientadorTitulacao';
  const generoAtual = dados[generoKey] === 'feminino' ? 'feminino' : 'masculino';
  const titulacaoAtual = String(dados[titulacaoKey] || '');
  const nome = co ? 'Coorientador' : 'Orientador';
  const grupo = (genero: 'masculino' | 'feminino'): string => {
    const fem = genero === 'feminino';
    const opcoes = TITULACOES_ORIENTADOR.map((t) => {
      const forma = (fem ? t.feminino : t.masculino) || 'Sem título';
      const sel = t.valor === titulacaoAtual && genero === generoAtual ? ' selected' : '';
      return `<option value="${esc(t.valor)}|${genero}"${sel}>${esc(forma)}</option>`;
    }).join('');
    return `<optgroup label="${fem ? `${nome}a` : nome}">${opcoes}</optgroup>`;
  };
  return `<select id="${titulacaoKey}" data-key="${titulacaoKey}" data-genero-key="${generoKey}" aria-label="${nome}(a): titulação">`
    + grupo('masculino') + grupo('feminino') + '</select>';
}

/** O inspetor do TG/Tese ITA no formato "Mapa das páginas": propriedades + a lista das folhas na ordem de impressão. */
function htmlMapaDasPaginasIta(b: BlocoInspetor, contexto: ContextoDosPretextuais): string {
  const { blocos, numeros, destaques } = contexto;
  const destacado = destaques === 'todos';

  const catalogoIta = catalogoDeCurso('tg-ita', 'curso');
  const itensIta: readonly string[] = catalogoIta?.itens ?? [];
  const cursoAtual = String(b.dados.curso || '').trim();
  const opcoesCurso = itensIta.map((c) => (
    `<option value="${esc(c)}" title="${esc(c)}"${c === cursoAtual ? ' selected' : ''}>${esc(especializacaoDoCurso(c))}</option>`
  )).join('');
  const opcaoPersonalizada = (!itensIta.includes(cursoAtual) && cursoAtual)
    ? `<option value="${esc(cursoAtual)}" data-custom="true" title="Digitado na folha" selected>${esc(cursoAtual)}</option>`
    : '';
  const opcaoVazia = `<option value=""${!cursoAtual ? ' selected' : ''}>— Selecione um curso do ITA —</option>`;

  const temCoorientador = temCoorientadorAtivo(b.dados);
  const interruptor = (chave: string, ligado: boolean, rotulo: string): string => (
    `<label class="pm-sw"><input type="checkbox" data-key="${chave}"${ligado ? ' checked' : ''} aria-label="${esc(rotulo)}"><span></span></label>`
  );

  let html = '<div class="pm-mapa">'
    + '<div class="pm-props">'
    + linhaProp('Curso',
      '<select id="pretextual-curso-select" data-key="curso" data-pretextual-curso aria-label="Curso de graduação">'
      + `${opcaoVazia}${opcoesCurso}${opcaoPersonalizada}</select>`)
    + linhaProp('Orientação', menuDeOrientacao(b.dados, 'orientador'))
    + linhaProp('Coorientação',
      (temCoorientador ? menuDeOrientacao(b.dados, 'coorientador') : '<span class="pm-estado">Nenhuma</span>')
      + interruptor('temCoorientador', temCoorientador, 'Incluir coorientador(a)'))
    + linhaProp('Impressão',
      `<span class="pm-estado" title="Cada elemento pré-textual e cada seção primária passa a começar no anverso, com a folha em branco que faltar.">Frente e verso</span>${interruptor('frenteVerso', b.dados.frenteVerso === true, 'Frente e verso (anverso)')}`)
    + '</div>';

  // ---- Páginas, na ordem em que saem (a de `gerarPaginasPretextuaisIta`) ----
  const listas = entradasListasIta({ blocks: blocos, dados: b.dados, numeros: numeros() });
  const ligadaDaLista = (chave: string): boolean => listaOpcionalAtiva(b.dados, chave, listas[chave]);
  const resumos = analisarResumos([b]);
  const seloResumo = (idioma: 'resumo' | 'abstract'): string => {
    const r = resumos.find((x) => x.idioma === idioma);
    if (!r) return '';
    return ` ${selo(r.status === 'dentro' ? 'ok' : 'aviso', r.status === 'vazio' ? 'vazio' : `${r.palavras} palavras`)}`;
  };
  const elegivel = podeGerarAbstract({ ...b.dados });
  const traducao = '<span class="pm-traducao">'
    + `<button type="button" class="pm-link" data-gerar-abstract${elegivel ? '' : ' disabled'}>Traduzir do resumo</button>`
    + `<span class="pm-traducao-status" data-traducao-status aria-live="polite">${elegivel
      ? 'Traduz Resumo e Palavras-chave neste navegador; na primeira vez, o modelo será baixado.'
      : 'Preencha o Resumo ou as Palavras-chave para habilitar a tradução.'}</span></span>`;
  const nSiglas = siglasARevisar(revisarSiglas(blocos, b.dados as DadosSiglas)).length;
  const nSimbolos = conflitosPendentes(blocos, b.dados as DadosSimbolos).length;
  // O selo de pendências também abre a tela (alvo maior que a miniatura).
  const seloAbrir = (qual: 'siglas' | 'simbolos', texto: string): string => (
    ` <button type="button" class="pm-selo pm-selo-aviso pm-selo-abrir" data-abrir-subtela="${qual}">${esc(texto)}</button>`
  );

  const paginas: string[] = [
    linhaDePagina({ id: 'capa', nome: 'Capa' }),
    linhaDePagina({ id: 'rosto', nome: 'Folha de rosto' }),
    linhaDePagina({ id: 'ficha', nome: 'Ficha catalográfica' }),
    linhaDePagina({ id: 'aprovacao', nome: 'Folha de aprovação' }),
    linhaDePagina({ id: 'dedicatoria', nome: 'Dedicatória', chave: 'temDedicatoria', ligada: paginaOpcionalAtiva(b.dados, 'dedicatoria') }),
    linhaDePagina({ id: 'agradecimentos', nome: 'Agradecimentos', chave: 'temAgradecimentos', ligada: paginaOpcionalAtiva(b.dados, 'agradecimentos') }),
    linhaDePagina({ id: 'epigrafe', nome: 'Epígrafe', chave: 'temEpigrafe', ligada: paginaOpcionalAtiva(b.dados, 'epigrafe') }),
    linhaDePagina({ id: 'resumo', nome: 'Resumo', extra: seloResumo('resumo') }),
    linhaDePagina({ id: 'abstract', nome: 'Abstract', extra: seloResumo('abstract'), legenda: traducao }),
  ];
  for (const lista of LISTAS_OPCIONAIS_ITA) {
    const ligada = ligadaDaLista(lista.chave);
    let extra = '';
    let subtela: 'siglas' | 'simbolos' | undefined;
    if (lista.chave === 'listaSiglas') {
      subtela = 'siglas';
      if (ligada && nSiglas > 0) extra = seloAbrir('siglas', `${nSiglas} a revisar`);
    } else if (lista.chave === 'listaSimbolos') {
      subtela = 'simbolos';
      if (ligada && nSimbolos > 0) extra = seloAbrir('simbolos', `${nSimbolos} a confirmar`);
    }
    paginas.push(linhaDePagina({
      id: lista.id, nome: lista.titulo, extra, chave: chaveTem(lista.chave), ligada, subtela,
    }));
  }
  paginas.push(linhaDePagina({ id: 'sumario', nome: 'Sumário' }));
  // Errata: o ÚLTIMO elemento pré-textual do ITA (Tabela 3.1 do modelo), depois do Sumário.
  paginas.push(linhaDePagina({ id: 'errata', nome: 'Errata', chave: 'temErrata', ligada: b.dados.temErrata === true }));

  html += '<div class="pm-grupo">Páginas, na ordem em que saem</div>'
    + `<div class="pm-paginas">${paginas.join('')}</div>`;

  // ---- Depois do texto ----
  // O 1º apêndice/anexo liga o elemento A (neste bloco); do 2º em diante nasce um
  // capítulo com `_posTextual` e a letra seguinte (ver `app/colaboracao.ts`).
  const pos = PAGINAS_POS_TEXTUAIS_ITA.map((pagina) => linhaDePagina({
    id: pagina.chave, nome: pagina.titulo, chave: chaveTem(pagina.chave), ligada: b.dados[chaveTem(pagina.chave)] === true,
  }));
  // A Folha de Registro nasce DESLIGADA: obrigatória só na versão final.
  pos.push(linhaDePagina({
    id: 'registro', nome: 'Folha de registro', legenda: 'obrigatória na versão final',
    chave: 'temFolhaRegistro', ligada: b.dados.temFolhaRegistro === true,
  }));
  html += '<div class="pm-grupo">Depois do texto'
    + '<span class="pm-grupo-acoes"><button type="button" class="pm-link" data-adicionar-pos-textual="apendice">+ Apêndice</button>'
    + '<button type="button" class="pm-link" data-adicionar-pos-textual="anexo">+ Anexo</button></span></div>'
    + `<div class="pm-paginas">${pos.join('')}</div>`;

  // ---- Rodapé discreto ----
  html += '<div class="pm-rodape">'
    + `<button type="button" class="pm-link" data-pretextual-destacar aria-pressed="${destacado}">${destacado ? 'Ocultar realce adicional' : 'Realçar campos editáveis'}</button>`
    + '<button type="button" class="pm-link pm-perigo" data-pretextual-remover>Remover páginas pré-textuais</button>'
    + '</div></div>';
  return html;
}
