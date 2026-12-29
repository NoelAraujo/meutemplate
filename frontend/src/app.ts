import { editarCssLatex } from './ui/editar-css-latex.ts';
import { aplicarCssLatex } from './latex/estilo.mts';
import '../css/latex-importado.css';
import { medir } from './perf.mts';
import { permiteTamanhoInline } from './tamanhos-inline.mts';
import { permiteFonteInline } from './fontes-inline.mts';
import { pintarRealceIA } from './ui/realce-ia.mts';
import { criarIndicadorLimiteFapesp } from './ui/limite-fapesp.ts';
import { secoesFapespAusentes, indiceDaSecaoFapesp, primeiraSecaoFapesp } from './perfis/roteiro-fapesp.mts';
// filepath: web/src/app.js
// ============================================================================
// BANCADA — monta a paleta, a lista, o inspetor e desenha as folhas paginadas.
//
// Divisão de trabalho:
//   paginar.js  decide o que cai em cada página (mede e distribui)
//   registry.js descreve cada tipo de bloco e como virar HTML/LaTeX
//   state.js    guarda os blocos, a seleção e o desfazer
//   app.js      (este) liga tudo à tela
//
// Duas armadilhas que valem saber:
//  * o inspetor NÃO é redesenhado enquanto se digita (perderia o foco). Por
//    isso `renderizar()` recebe `{ inspetor: true }` só quando a seleção muda.
//  * as medidas só valem depois que a TeX Gyre Heros carregou. Medir com a
//    fonte de fallback daria páginas erradas — daí o `document.fonts.load`.
// ============================================================================

import { blocks } from './blocks/registry.ts';
import { carregarPacoteCuda, configurarEditorCuda } from './blocks/cuda-loader.mts';
import { normalizarPrancha } from './blocks/prancha.mts';
import { modeloDaTabela } from './blocks/tabela.mts';
import { frenteVersoAtivo } from './paginar/regras-capitulos.mts';
import { paginar, limparCacheDeMedidas } from './paginar.ts';
import { criarControleDeZoom } from './ui/zoom.ts';
import { criarReguasDePagina } from './ui/reguas-pagina.ts';
import * as st from './state.ts';
import { definirAtualizadorDaInterface } from './ui/aplicar-resposta-ia.mts';
import { criarEditor } from './editar.ts';
import { criarServicoRevisoes } from './revisoes/servico.ts';
import { criarFluxoRevisao } from './ui/fluxo-revisao.ts';
import { criarModoSugerir } from './ui/modo-sugerir.ts';
import { tipoPretextualDoPerfil, TIPOS_PRETEXTUAIS } from './perfis/pretextual-do-perfil.mts';
import { aoCarregarMatematica, criarEditorMatematico, documentoTemMatematica, prepararMatematica } from './matematica.ts';
import { criarBarraDeFormato } from './formatar.ts';
import { criarPopoverLacuna } from './ui/lacuna-popover.ts';
import { criarBarraDaFolha } from './ui/barra-folha.ts';
import { criarAreaDaFolha } from './ui/area-folha.ts';
import { criarArrastarBlocos } from './ui/arrastar-blocos.ts';
import { arrastarFiguras } from './ui/figura-arrasto.ts';
import { encaixarFigura, posicionarFigura } from './ui/encaixe-figura.mts';
import { tiposDoPerfil } from './blocks/catalogo.mts';
import { criarPaleta } from './ui/palette.ts';
import { dadosDaNotaLateral } from './ui/nota-lateral.ts';
import { criarInspetor } from './ui/inspetor.ts';
import { criarInserterInline, dividirParagrafoNaBorda, destinoDaPaleta } from './ui/inserter-inline.ts';
import type { DestinoPosTextual, DivisaDeParagrafo, PosicaoDePoster } from './ui/inserter-inline.ts';
import { TIPO_BLOCO } from './constants.ts';
import { inicializarPersistencia, agendarAutoSalvar, avisoRapido, novoProjetoComTemplate } from './ui/persistencia.mts';
import type { DocumentoSerializavel } from './projeto.mts';
import type { BlocoEstado } from './state.ts';
import { inicializarMidia } from './ui/midia.ts';
import { instalarColarExterno } from './ui/colar-externo.mts';
import { instalarRevelarPaginaOpcional } from './ui/revelar-pagina-opcional.mts';
import { criarGeradorDeFiguras } from './ui/figura-gerador-painel.ts';
import { ORIGEM_LOCAL, meta as metaCola } from './cola/doc.ts';
import { definirModoColaborativo, noModoColaborativo } from './cola/modo.ts';
import { catalogoPadrao, resolverPerfil, estiloDoPerfil } from './perfis/documento.mts';
import type { PerfilDocumento } from './perfis/documento.mts';
import { criarAtivadorPerfis } from './perfis/ativacao.mts';
import { criarSeletorDeTemplates } from './ui/templates-modal.mts';
import { atualizarRotuloTemplate } from './ui/menus-barra.mts';
import { registrarDiagnostico } from './diagnostico.mts';
import { criarRetratista } from './ui/retrato.mts';
import { estado } from './app/estado.ts';
import { diagnosticarInsercao, ehAvisoDeLayout, mostrarErro, status } from './app/diagnostico.ts';
import { criarColaboracao } from './app/colaboracao.ts';
import { criarFolhas } from './app/folhas.ts';
import { criarImagens } from './app/imagens.ts';
import { criarTikzAutomatico } from './tikz/automatico.ts';
import { criarLista } from './app/lista.ts';
import { criarMaterialDoDocumento } from './ui/material.ts';
import { criarCitacaoDoDocumento } from './ui/citacao.ts';
import { criarCompararVersoes } from './ui/comparar-versoes.ts';
import {
  TIPO_GRUPO, comMaterial, materialDoDocumento, modeloDeExercicio, nomeDeGrupoLivre,
  prefixoDoGrupo, type TipoGrupo,
  indiceForaDoGrupo,
} from './material.mts';
import { criarEditorEtiquetas } from './ui/editor-etiquetas.ts';
import { criarSeletorComBusca } from './ui/seletor-com-busca.ts';
import { criarRolagemFolha } from './ui/rolagem-folha.ts';
import { paragrafoInicialDeAnalise } from './referencias/paragrafo-analise.mts';
import { criarBarra } from './app/barra.ts';
import { completarFolha } from './ui/completar-folha.ts';
import { editarFigura } from './ui/figura-edicao.ts';
import { clicarNoFim } from './ui/clicar-no-fim.ts';
import { criarEdicaoFluida } from './ui/edicao-fluida.ts';
import { iniciarModoLatex } from './ui/modo-latex-painel.ts';
import { alvosDoBloco, marcarSelecao, definirCelulaPrancha, marcarCelulasPrancha, pintarArrastoNaFolha, rolarAteBloco, revelarBloco, garantirNaVista } from './app/selecao.ts';
import { $, elAbaBlocos, elArea, elBanner, elEstilo, elInspetor, elLista, elLiteral, elPaginas, elPaleta, elVazio } from './app/dom.ts';


st.observarDados(({ bloco, campo, escopo }) => colaboracao.publicarAlteracaoLocal(bloco!, campo, escopo));

if (estado.conviteColaboracao) definirModoColaborativo(true);

let controleDeZoom: ReturnType<typeof criarControleDeZoom> | null = null;


function diagnosticarPerfil(evento: { modulo?: string; etapa?: string; perfil?: unknown; [x: string]: unknown }) {
  const fila = window.__artbookPerfisDiagnostico ||= [];
  fila.push({ instante: new Date().toISOString(), ...evento });
  if (fila.length > 100) fila.splice(0, fila.length - 100);
  const { modulo, etapa, perfil, ...detalhes } = evento;
  registrarDiagnostico(modulo || 'perfil-documento', etapa || 'evento', { perfil, ...detalhes });
  const metodo = evento.etapa?.startsWith('falha') ? 'warn' : 'info';
  console[metodo]?.('[perfil-documento]', evento);
}

function fixarTamanhoDePaginaDoPerfil() {
  const raiz = document.documentElement;
  const estilos = getComputedStyle(raiz);
  const largura = estilos.getPropertyValue('--papel-w').trim();
  const altura = estilos.getPropertyValue('--papel-h').trim();
  if (!largura || !altura) return;

  // O shell Svelte pré-carrega academico.css até para o Artbook. Como `@page`
  // não pode ser condicionado por seletores HTML, a regra A4 sem escopo dessa
  // folha acabava vencendo a medida 176x240mm do Artbook. Escreva a medida do
  // perfil ativo por último, lendo os mesmos tokens usados para desenhar a folha.
  let regra = document.getElementById('perfil-pagina-impressao') as HTMLStyleElement | null;
  if (!regra) {
    regra = document.createElement('style');
    regra.id = 'perfil-pagina-impressao';
    document.head.appendChild(regra);
  }
  regra.textContent = `@page { size: ${largura} ${altura}; margin: 0; }`;
}

function fixarPerfilNaTela(perfil: PerfilDocumento) {
  const familiaAnterior = document.documentElement.dataset.familiaTemplate;
  document.documentElement.dataset.perfilDocumento = perfil.id;
  document.documentElement.dataset.fontesInline = permiteFonteInline(perfil.id) ? 'sim' : 'nao';
  document.documentElement.dataset.tamanhosInline = permiteTamanhoInline(perfil.id) ? 'sim' : 'nao';
  document.documentElement.dataset.familiaTemplate = perfil.familia;
  // O pôster continua usando os componentes tipográficos de uma coluna; o
  // paginador recebe `poster` diretamente pelo perfil para montar três colunas.
  document.documentElement.dataset.composicao = perfil.composicao === 'poster' ? 'uma-coluna' : perfil.composicao;
  fixarTamanhoDePaginaDoPerfil();
  const trocouFamiliaDePoster = familiaAnterior !== perfil.familia
    && (familiaAnterior === 'poster' || perfil.familia === 'poster');
  if (trocouFamiliaDePoster) controleDeZoom?.encaixar('largura');
  else controleDeZoom?.encaixar();
  if (elEstilo) elEstilo.value = perfil.id;
  atualizarRotuloTemplate(perfil.nome);
  paleta?.desenhar();
}

function sincronizarPerfilDoDocumento() {
  const perfil = resolverPerfil(catalogoPadrao, st.doc.estilo) || catalogoPadrao[0];
  if (document.documentElement.dataset.perfilDocumento === perfil.id) return;
  fixarPerfilNaTela(perfil);
  limparCacheDeMedidas();
}

/** O layout de exercícios vira A4 só no recorte dedicado do perfil Artbook. */
function sincronizarLayoutFolhaDeExercicios() {
  const perfil = resolverPerfil(catalogoPadrao, st.doc.estilo) || catalogoPadrao[0];
  const material = materialDoDocumento(st.doc.metadadosAcademicos);
  const ativo = perfil.id === 'artbook' && material.somenteExercicios
    ? material.layout : '';
  const atual = document.documentElement.dataset.folhaExercicios || '';
  if (ativo === atual) return;
  if (ativo) document.documentElement.dataset.folhaExercicios = ativo;
  else delete document.documentElement.dataset.folhaExercicios;
  fixarTamanhoDePaginaDoPerfil();
  limparCacheDeMedidas();
  controleDeZoom?.encaixar();
}

async function prepararEstilosDoPerfil(perfil: PerfilDocumento) {
  const links: Promise<void>[] = [];
  for (const css of perfil.css) {
    if (css === 'css/artbook.css') continue; // já é a folha base do editor
    let link = document.querySelector<HTMLLinkElement>(`link[data-perfil-css="${css}"]`);
    if (link?.dataset.carregado === 'sim') continue;
    if (!link) {
      link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = css;
      link.dataset.perfilCss = css;
      document.head.appendChild(link);
    }
    const folha = link;
    links.push(new Promise<void>((resolve, reject) => {
      folha.addEventListener('load', () => { folha.dataset.carregado = 'sim'; resolve(); }, { once: true });
      folha.addEventListener('error', () => {
        folha.remove();
        reject(new Error(`não foi possível carregar ${css}`));
      }, { once: true });
      // A folha pode ter terminado de carregar entre a consulta e os listeners.
      if ([...document.styleSheets].some((s) => s.href === folha.href)) {
        folha.dataset.carregado = 'sim'; resolve();
      }
    }));
  }
  await Promise.all(links);
  if (perfil.id.startsWith('rose-editorial-')) {
    await Promise.all(['normal', 'italic', 'bold', 'italic bold'].map(
      estilo => document.fonts.load(`${estilo} 10pt "Livro Editorial Serif"`),
    ).concat(['normal', 'bold'].map(
      estilo => document.fonts.load(`${estilo} 10pt "Livro Editorial Sans"`))));
  }
  return perfil;
}

/**
 * O bloco pré-textual de cada perfil acadêmico — a mesma correspondência usada
 * pelo botão "Inserir páginas pré-textuais" da paleta e pela semeadura que um
 * documento em branco recebe ao ganhar um template (ver `aplicar` abaixo).
 */
// O mapa perfil → bloco pré-textual mora em `perfis/pretextual-do-perfil.mts`.

/**
 * Campos que identificam a instituição, o curso e a cidade do template. Na
 * CONVERSÃO entre pré-textuais de perfis diferentes eles não podem vazar: o
 * `local` "São José dos Campos" herdado do ITA num documento da USP São Carlos
 * estaria errado — então voltam ao padrão do template NOVO, que já sabe a
 * cidade certa ("São Carlos", "São Paulo"…) ou deixa vazio para o usuário
 * preencher. Campos de conteúdo (autores, título, resumo, orientador…) e
 * campos que o esquema novo não tem continuam preservados.
 */
const CAMPOS_DO_TEMPLATE = [
  'local', 'cidade', 'curso', 'programa', 'unidade', 'universidade',
  'tituloObtido', 'grauGraduacao', 'tituloGraduacao',
  'tipoTrabalho', 'tipoTrabalhoIngles', 'natureza', 'naturezaCip',
  'area', 'opcao', 'preambulo', 'notaFolhaRosto', 'notaFicha',
  'linhaAprovacao', 'orientadorVinculo', 'coorientadorVinculo',
  'reitor', 'reitorVinculo', 'chefeDepartamento', 'coordenadorCurso',
  'fichaAreaConcentracao', 'fichaNatureza', 'enderecoAutor',
  'banca0Instituicao', 'banca1Instituicao', 'banca2Instituicao',
  'banca3Instituicao', 'banca4Instituicao',
];

const ativarPerfilInterno = criarAtivadorPerfis({
  catalogo: catalogoPadrao,
  preparar: prepararEstilosDoPerfil,
  lerAtual: () => resolverPerfil(catalogoPadrao, document.documentElement.dataset.perfilDocumento)
    || catalogoPadrao.find((p) => p.id === 'artbook'),
  aplicar: (perfil: PerfilDocumento) => {
    const anterior = resolverPerfil(catalogoPadrao, document.documentElement.dataset.perfilDocumento)
      || catalogoPadrao.find((p) => p.id === 'artbook');
    fixarPerfilNaTela(perfil);
    // A troca de template precisa SER VISTA: todo perfil com pré-textuais
    // garante o bloco dele no documento — insere no topo quando não há, e
    // converte o bloco pré-textual de outro perfil quando há (preserva o id,
    // âncora dos `_posTextual`, e os campos que os esquemas têm em comum).
    // Documento em branco ganha ainda o capítulo "Introdução" e um parágrafo
    // vazio que recebe o cursor. A semeadura toda é UM passo de desfazer.
    const podeEscrever = !noModoColaborativo() || !!estado.salaColaborativa?.editavel;
    const pretextual = tipoPretextualDoPerfil(perfil.id);
    const preExistente = st.doc.blocks.find((bloco) => TIPOS_PRETEXTUAIS.has(bloco.tipo));
    const docVazio = !st.doc.blocks.length;
    let secoesAusentes = secoesFapespAusentes(perfil.id, st.doc.blocks);
    // O documento em branco do template genérico começa com um capítulo
    // chamado “Introdução”. No FAPESP, os títulos do roteiro são seções
    // irmãs, e um capítulo ali faria o menu Estrutura aninhar todas elas sob
    // um título que não existe no roteiro (além de quebrar a página).
    const primeiraSecao = primeiraSecaoFapesp(perfil.id);
    const introducaoGenerica = primeiraSecao
      ? st.doc.blocks.find((bloco) => bloco.tipo === TIPO_BLOCO.CAPITULO
        && String(bloco.dados?.titulo ?? '').trim().toLocaleLowerCase('pt-BR') === 'introdução')
      : undefined;
    const migrarIntroducaoGenerica = !!introducaoGenerica
      && !st.doc.blocks.some((bloco) => (bloco.tipo === TIPO_BLOCO.SECAO || bloco.tipo === TIPO_BLOCO.CAPITULO)
        && String(bloco.dados?.titulo ?? '').trim().toLocaleLowerCase('pt-BR') === primeiraSecao!.toLocaleLowerCase('pt-BR'));
    const semear = perfil.familia !== 'poster' && podeEscrever
      && (docVazio || secoesAusentes.length > 0 || migrarIntroducaoGenerica || (!!pretextual && preExistente?.tipo !== pretextual));
    if (semear) st.checkpoint();
    st.definirEstilo(estiloDoPerfil(perfil));
    let paragrafoInicial: string | null = null;
    let comPretextuais = false;
    let pretextuaisConvertidas = false;
    if (semear) {
      const inserir = () => {
        if (migrarIntroducaoGenerica && introducaoGenerica && primeiraSecao) {
          introducaoGenerica.tipo = TIPO_BLOCO.SECAO;
          introducaoGenerica.dados.titulo = primeiraSecao;
          secoesAusentes = secoesFapespAusentes(perfil.id, st.doc.blocks);
        }
        if (pretextual) {
          if (preExistente && preExistente.tipo !== pretextual) {
            const alvo = (blocks as Record<string, { defaults: Record<string, any> }>)[pretextual].defaults;
            preExistente.tipo = pretextual;
            preExistente.dados = {
              ...structuredClone(alvo),
              ...preExistente.dados,
            };
            // Curso, cidade e o que é da instituição anterior voltam ao padrão
            // do template novo — o usuário escolhe de novo em vez de herdar o
            // valor errado (e a USP ganha "São Carlos" sem precisar digitar).
            for (const campo of CAMPOS_DO_TEMPLATE) {
              if (campo in alvo) preExistente.dados[campo] = structuredClone(alvo[campo]);
            }
            comPretextuais = true;
            pretextuaisConvertidas = true;
          } else if (!preExistente) {
            comPretextuais = !!st.insertBlockAt({ indice: 0, tipo: pretextual,
              dados: structuredClone((blocks as Record<string, { defaults: Record<string, any> }>)[pretextual].defaults),
              semHistorico: true });
          }
        }
        if (secoesAusentes.length) {
          for (const titulo of secoesAusentes) {
            const indice = indiceDaSecaoFapesp(perfil.id, titulo, st.doc.blocks);
            st.insertBlockAt({ indice, tipo: TIPO_BLOCO.SECAO, dados: { titulo }, semHistorico: true });
            const id = st.insertBlockAt({ indice: indice + 1, tipo: TIPO_BLOCO.PARAGRAFO, dados: { texto: '' }, semHistorico: true });
            paragrafoInicial ||= id;
            if (titulo.toLowerCase().includes('cronograma')) {
              st.insertBlockAt({ indice: indice + 2, tipo: TIPO_BLOCO.CRONOGRAMA,
                dados: structuredClone(blocks.cronograma.defaults!), semHistorico: true });
            }
          }
        } else if (docVazio) {
          st.insertBlockAt({ indice: st.doc.blocks.length, tipo: TIPO_BLOCO.CAPITULO,
            dados: { numero: '', prefixo: '', titulo: 'Introdução' }, semHistorico: true });
          paragrafoInicial = st.insertBlockAt({ indice: st.doc.blocks.length, tipo: TIPO_BLOCO.PARAGRAFO,
            dados: { texto: '' }, semHistorico: true });
        }
      };
      if (noModoColaborativo()) {
        estado.salaColaborativa!.sessao!.doc.transact(inserir, ORIGEM_LOCAL);
        colaboracao.publicarEstruturaColaborativa();
      } else inserir();
    }
    limparCacheDeMedidas();
    if (!renderizar({ inspetor: true })) {
      st.undo();
      fixarPerfilNaTela(anterior!);
      limparCacheDeMedidas();
      renderizar({ inspetor: true });
      throw new Error('a composição rejeitou o perfil solicitado');
    }
    if (estado.salaColaborativa?.editavel) {
      estado.salaColaborativa.sessao!.doc.transact(() => {
        metaCola(estado.salaColaborativa!.sessao!.doc).set('estilo', estiloDoPerfil(perfil));
      }, ORIGEM_LOCAL);
    }
    st.agendarSalvar();
    agendarAutoSalvar();
    status(perfil.nome, 'ok', `Formatação: ${perfil.nome}`);
    if (paragrafoInicial) {
      const alvo = alvosDoBloco(paragrafoInicial)[0];
      if (alvo) revelarBloco(alvo);
      elPaginas.querySelector<HTMLElement>(`[data-id="${paragrafoInicial}"][data-campo][contenteditable="true"]`)
        ?.focus({ preventScroll: true });
      avisoRapido(perfil.id.startsWith('fapesp-')
        ? 'Roteiro FAPESP criado. Preencha a identificação e os resumos no inspetor. Confira o limite de páginas e os anexos da modalidade no SAGe.'
        : comPretextuais
        ? 'Estrutura criada: páginas pré-textuais, capítulo "Introdução" e uma página em branco para escrever.'
        : 'Documento iniciado com o capítulo "Introdução" e uma página em branco para escrever.', 6000);
    } else if (comPretextuais) {
      // Doc com conteúdo: mostra a capa no topo para a troca ser percebida.
      const blocoPre = st.doc.blocks.find((bloco) => bloco.tipo === pretextual);
      const alvo = blocoPre ? alvosDoBloco(blocoPre.id)[0] : null;
      if (alvo) revelarBloco(alvo); else elArea.scrollTo({ top: 0, behavior: 'smooth' });
      avisoRapido(pretextuaisConvertidas
        ? `Páginas pré-textuais convertidas para o modelo ${perfil.nome}.`
        : 'Páginas pré-textuais inseridas no início do documento.', 6000);
    }
  },
  restaurar: (anterior) => {
    const perfil = resolverPerfil(catalogoPadrao, anterior?.id) || catalogoPadrao[0];
    fixarPerfilNaTela(perfil);
    limparCacheDeMedidas();
    renderizar({ inspetor: true });
  },
  registrar: diagnosticarPerfil,
});

/** Impede conversões entre famílias; o seletor inicia um projeto ao cruzá-las. */
async function ativarPerfil(valor: unknown): ReturnType<typeof ativarPerfilInterno> {
  const alvo = resolverPerfil(catalogoPadrao, valor);
  const atual = resolverPerfil(catalogoPadrao, document.documentElement.dataset.perfilDocumento);
  if (alvo && atual && alvo.familia !== atual.familia) {
    return {
      ok: false,
      perfil: atual.id,
      erro: 'Este formato precisa ser iniciado em um projeto separado; conversões só são permitidas entre modelos da mesma família.',
    };
  }
  return ativarPerfilInterno(valor);
}

/**
 * As opções do `<select>` escondido saem do CATÁLOGO, não do HTML.
 *
 * O select é a ponte da formatação: quem escolhe um template no modal escreve
 * nele e dispara `change` (ver o `aoEscolher` do seletor, abaixo). Com a lista
 * fixa no HTML, um perfil novo ficava sem `<option>`; `elEstilo.value = 'usp-ifsc'`
 * então virava `''` e a escolha do card da USP morria em
 * `perfil "" indisponível` — bug real, visto no navegador, com o documento
 * intacto. Reconstruir a partir do catálogo fecha a classe inteira: um perfil
 * novo entra sozinho.
 */
function sincronizarOpcoesDoEstilo(): void {
  if (!elEstilo) return;
  const ids = catalogoPadrao.map((perfil) => perfil.id);
  const atuais = [...elEstilo.options].map((opcao) => opcao.value);
  if (atuais.length === ids.length && atuais.every((id, i) => id === ids[i])) return;
  elEstilo.replaceChildren(...catalogoPadrao.map((perfil) => {
    const opcao = document.createElement('option');
    opcao.value = perfil.id;
    opcao.textContent = perfil.nome;
    return opcao;
  }));
}

elEstilo?.addEventListener('change', async () => {
  elEstilo.disabled = true;
  const pedido = elEstilo.value;
  diagnosticarPerfil({ modulo: 'perfil-documento', etapa: 'selecao', perfil: pedido });
  const resultado = await ativarPerfil(pedido);
  elEstilo.disabled = noModoColaborativo() && !estado.salaColaborativa?.editavel;
  if (!resultado.ok) {
    const anterior = resolverPerfil(catalogoPadrao, document.documentElement.dataset.perfilDocumento);
    elEstilo.value = anterior?.id || 'artbook';
    avisoRapido(resultado.obsoleta ? 'A seleção foi substituída por uma mais recente.'
      : `Não foi possível mudar a formatação: ${resultado.erro || resultado.perfil}.`, 6000);
  }
});

// O item "Template…" do menu Documento abre este modal. A escolha feita nele
// entra pela MESMA ativação do `<select>` escondido — que continua sendo o
// dono do estado da formatação, junto com o perfil do documento.
const seletorDeTemplates = criarSeletorDeTemplates({
  aoEscolher: async (id) => {
    const destino = resolverPerfil(catalogoPadrao, id);
    const atual = resolverPerfil(catalogoPadrao, document.documentElement.dataset.perfilDocumento);
    if (destino && atual && destino.familia !== atual.familia) {
      await novoProjetoComTemplate({ id: destino.id, nome: destino.nome });
      return;
    }
    if (elEstilo.value === id && !secoesFapespAusentes(id, st.doc.blocks).length) {
      avisoRapido(`O template ${resolverPerfil(catalogoPadrao, id)?.nome || id} já está em uso.`);
      return;
    }
    elEstilo.value = id;
    elEstilo.dispatchEvent(new Event('change', { bubbles: true }));
  },
});
$('#abrir-templates').addEventListener('click', () => {
  const atual = resolverPerfil(catalogoPadrao, document.documentElement.dataset.perfilDocumento);
  seletorDeTemplates.abrir(atual?.id);
});

// ---------------------------------------------------------------------------
// Diagnóstico
// ---------------------------------------------------------------------------

// A colaboração em tempo real vive em `app/colaboracao.ts`; aqui só se ligam as
// pontas que são do orquestrador (redesenho, seleção, formatação).
/** Serviço do modo Sugerir; criado junto do editor, lido pelo `renderizar()`. */
let revisoes: ReturnType<typeof criarServicoRevisoes> | null = null;
const colaboracao = criarColaboracao({
  renderizar,
  revelarBloco,
  atualizarBotaoLiteral,
  desenharInspetor: () => inspetorUI.desenhar(),
  diagnosticarPerfil,
  fixarPerfilNaTela,
  prepararEstilosDoPerfil,
  mostrarErro,
});

/**
 * Aviso de layout do navegador, não falha do editor.
 *
 * "ResizeObserver loop completed with undelivered notifications" nasce quando um
 * observador gera novas medições enquanto entrega as anteriores. Aqui quem faz
 * isso é o `ResizeObserver` INTERNO do MathLive, medindo o teclado virtual
 * enquanto ele abre — medido no navegador, a `.area` e o `--zoom` não mudam
 * nesse momento, então o encaixe do editor não tem culpa. Vai para o console
 * como aviso e NÃO acende o banner de erro.
 */

window.addEventListener('error', (e) => {
  const msg = `${e.message || e} (${e.filename || '?'}:${e.lineno || '?'})`;
  if (ehAvisoDeLayout(msg)) { console.warn('[artbook]', msg); return; }
  mostrarErro(msg);
});
window.addEventListener('unhandledrejection', (e) => mostrarErro(`Promise rejeitada: ${e.reason?.message || e.reason}`));
$('#erro-fechar')?.addEventListener('click', () => { elBanner.hidden = true; });

// ---------------------------------------------------------------------------
// Paleta
// ---------------------------------------------------------------------------

// A captura permite reconhecer um clique que não chegou ao handler do botão.
elPaleta.addEventListener('click', (e) => {
  const botao = (e.target as HTMLElement).closest<HTMLElement>('button');
  if (botao) diagnosticarInsercao('clique-paleta', {
    tipo: botao.dataset.tipo || TIPO_BLOCO.PRETEXTUAIS_ITA,
  });
}, true);

// A paleta nasce antes do gerador de nuvem, então o botão dela chama por esta
// alça, preenchida logo abaixo. Antes de preencher, o clique não faz nada —
// e a paleta só é redesenhada depois do boot.
let abrirNuvem: (() => void) | null = null;
configurarEditorCuda(() => renderizar({ inspetor: true }));
const paleta = criarPaleta({
  elPaleta,
  podeInserir: () => !noModoColaborativo() || !!estado.salaColaborativa?.editavel,
  guardarImagem: (arquivo) => imagens.guardarImagem(arquivo),
  aoPrepararCuda: carregarPacoteCuda,
  aoAbrirNuvem: () => abrirNuvem?.(),
  pretextuaisAtivo: () => !!tipoPretextualDoPerfil(document.documentElement.dataset.perfilDocumento),
  perfilPretextual: () => document.documentElement.dataset.perfilDocumento ?? 'artbook',
  aoAdicionarPosTextual: colaboracao.adicionarElementoPosTextual,
  aoInserirPretextuais() {
    diagnosticarInsercao('pretextuais-iniciados');
    const perfil = document.documentElement.dataset.perfilDocumento;
    const tipo = tipoPretextualDoPerfil(perfil) || TIPO_BLOCO.PRETEXTUAIS_ITA;
    const existente = st.doc.blocks.find((bloco) => bloco.tipo === tipo);
    if (existente) {
      st.selecionar(existente.id);
      renderizar({ inspetor: true });
      avisoRapido('A estrutura pré-textual já está no documento; listas e sumário foram atualizados.');
      return;
    }
    let id;
    if (noModoColaborativo()) {
      id = colaboracao.inserirBlocoEstrutural(tipo, 0);
    } else {
      id = st.insertBlockAt(0, tipo, structuredClone((blocks as Record<string, { defaults: Record<string, any> }>)[tipo].defaults));
    }
    if (!id) return;
    st.agendarSalvar();
    agendarAutoSalvar();
    renderizar({ inspetor: true });
    diagnosticarPerfil({ modulo: tipo, etapa: 'insercao-lote', perfil: perfil ?? 'artbook',
      paginas: elPaginas.querySelectorAll('.papel-pretextual').length,
      listasFiguras: elPaginas.querySelectorAll('.papel-pretextual-lista-figuras').length,
      listasTabelas: elPaginas.querySelectorAll('.papel-pretextual-lista-tabelas').length });
    avisoRapido(perfil === 'tcc-unip' || perfil === 'tese-unifesp'
      ? 'Elementos pré-textuais inseridos. Preencha os campos diretamente nas folhas.'
      : 'Páginas pré-textuais inseridas. Preencha os campos no painel à direita.');
  },
  /**
   * Insere um MODELO de exercício no ponto em que a paleta inseriria um bloco.
   * O grupo entra em `m.material.grupos` com o tipo escolhido, então a versão
   * do aluno e o "somente exercícios" já sabem o que ele é.
   */
  aoInserirExercicio(tipo: 'proposto' | 'resolvido') {
    if (noModoColaborativo() && !estado.salaColaborativa?.editavel) return;
    const destino = destinoDaPaleta({ paginas: elPaginas, area: elArea,
      blocos: st.doc.blocks, selecao: st.selecao });
    const tipoDoGrupo: TipoGrupo = tipo === 'resolvido' ? TIPO_GRUPO.RESOLVIDO : TIPO_GRUPO.PROPOSTO;
    const grupo = nomeDeGrupoLivre(st.doc.blocks, prefixoDoGrupo(tipoDoGrupo));
    const modelo = modeloDeExercicio(tipoDoGrupo, grupo);
    const inicio = indiceForaDoGrupo(st.doc.blocks, destino.indice);
    st.checkpoint();
    const ids: string[] = [];
    modelo.forEach((bloco, i) => {
      const id = st.insertBlockAt({
        indice: inicio + i, tipo: bloco.tipo,
        dados: structuredClone(bloco.dados), semHistorico: true,
      });
      if (id) ids.push(id);
    });
    if (!ids.length) return;
    const material = materialDoDocumento(st.doc.metadadosAcademicos);
    st.doc.metadadosAcademicos = comMaterial(st.doc.metadadosAcademicos, {
      ...material,
      grupos: { ...material.grupos, [grupo]: { tipo: tipoDoGrupo, titulo: '', papel: null, ocultoNaImpressao: false, paginaPropria: false } },
    });
    st.selecionar(ids[0]);
    st.agendarSalvar();
    renderizar({ inspetor: true });
    agendarAutoSalvar();
    avisoRapido(`Modelo inserido (${grupo}). Preencha o título, o enunciado e o gabarito na folha.`);
  },
  aoAdicionar(tipo, defaults) {
    if (noModoColaborativo() && !estado.salaColaborativa?.editavel) return;
    diagnosticarInsercao('adicao-iniciada', { tipo });
    try {
      const destino = destinoDaPaleta({ paginas: elPaginas, area: elArea,
        blocos: st.doc.blocks, selecao: st.selecao });
      defaults = dadosDaNotaLateral(tipo, defaults, destino.ancora, st.doc.blocks);
      diagnosticarInsercao('destino-na-vista', { tipo, ...destino, scrollAntes: elArea.scrollTop });
      if (colaboracao.inserirBlocoNoPosTextual(tipo, destino.indice, destino.posTextual, defaults)) return;
      const corte = dividirParagrafoNaBorda({ paginas: elPaginas, blocos: st.doc.blocks,
        divisao: tipo === TIPO_BLOCO.NOTA_LATERAL ? null : destino.divisao, notas: estado.tela.notas, literal: st.doc.literal });
      st.checkpoint();
      let id: string | null = null;
      const inserir = () => {
        if (corte) {
          st.updateDados(corte.bloco.id, 'texto', corte.antes);
          st.insertBlockAt({ indice: destino.indice, tipo: TIPO_BLOCO.PARAGRAFO,
            dados: { ...structuredClone(corte.bloco.dados), texto: corte.depois },
            coluna: corte.bloco.coluna, semHistorico: true });
        }
        id = st.insertBlockAt({ indice: destino.indice, tipo, dados: defaults, semHistorico: true });
        const objetoInserido = st.doc.blocks.find((bloco) => bloco.id === id);
        const textoInicial = objetoInserido
          ? paragrafoInicialDeAnalise(tipo, String(objetoInserido.dados.etiqueta || ''))
          : null;
        if (textoInicial && id) {
          // O parágrafo vem imediatamente antes do objeto; a referência usa a
          // etiqueta do documento para continuar válida se o autor a renomear.
          st.insertBlockAt({ indice: destino.indice, tipo: TIPO_BLOCO.PARAGRAFO,
            dados: { texto: textoInicial }, semHistorico: true });
          st.selecionar(id);
        }
        if (noModoColaborativo()) colaboracao.publicarEstruturaColaborativa();
      };
      if (noModoColaborativo()) estado.salaColaborativa!.sessao!.doc.transact(inserir, ORIGEM_LOCAL);
      else inserir();
      estado.piscada = null;
      const renderizado = renderizar({ inspetor: true });
      elLista.querySelector(`li[data-id="${st.selecao}"]`)?.scrollIntoView({ block: 'nearest' });
      // A bibliografia é desenhada no fim; adicioná-la não muda a página lida.
      const alvo = tipo !== TIPO_BLOCO.REFERENCIA ? alvosDoBloco(id)[0] : null;
      if (alvo) revelarBloco(alvo);
      elPaginas.querySelector<HTMLElement>(`[data-id="${id}"][data-campo][contenteditable="true"]`)?.focus({ preventScroll: true });
      diagnosticarInsercao(renderizado ? 'adicao-concluida' : 'falha-renderizacao', {
        tipo, id, scrollDepois: elArea.scrollTop,
      });
    } catch (erro) {
      diagnosticarInsercao('falha-adicao', { tipo, erro: String((erro as Error | null)?.message || erro) });
      throw erro;
    }
  },
});
paleta.desenhar();
diagnosticarInsercao('paleta-pronta', { botoes: elPaleta.querySelectorAll('button').length });

// ---------------------------------------------------------------------------
// Render
// ---------------------------------------------------------------------------

/**
 * Redesenha em 120 ms (digitar não precisa paginar a cada tecla).
 *
 * SEMPRE pelo `redesenharComCaret` do editor: este caminho também atende às
 * edições do inspetor, e um redesenho pendente pode cair bem no instante em que
 * o usuário começou a digitar na folha. Redesenhar sem guardar o cursor ali
 * destruiria o campo em edição — e o texto digitado depois disso se perderia.
 */
function agendar() {
  clearTimeout(estado.agendado);
  estado.agendado = setTimeout(() => {
    if (estado.editor) estado.editor.redesenharComCaret();
    else renderizar();
  }, 120);
}

const atualizarLimiteFapesp = criarIndicadorLimiteFapesp();

// O menu Documento → Material reflete o projeto aberto. A ponte é preenchida
// depois de `renderizar` existir; o redesenho a chama para o menu nunca mentir
// sobre a versão que está na folha.
let sincronizarMaterial: (() => void) | null = null;
let sincronizarCitacao: (() => void) | null = null;
let sincronizarCompararVersoes: (() => void) | null = null;

// Composição IME no modo Sugerir: o texto em composição vive só no DOM até o
// `compositionend`. Redesenhar a folha no meio dela (um update remoto, o
// autossalvamento) apagaria o que o IME está montando. O desenho fica
// pendente e sai uma vez quando a composição termina.
let sugestaoCompondo = false;
let renderPendenteDaComposicao: { inspetor: boolean } | null = null;
document.addEventListener('artbook:sugestao-composicao', (evento) => {
  sugestaoCompondo = !!(evento as CustomEvent<{ ativo?: boolean }>).detail?.ativo;
  if (sugestaoCompondo || !renderPendenteDaComposicao) return;
  const pendente = renderPendenteDaComposicao;
  renderPendenteDaComposicao = null;
  renderizar(pendente);
});

/** O primeiro trecho de bloco visível no topo da área e a distância dele ao topo. */
function ancoraDaVista(): { id: string; nth: number; topo: number } | null {
  const area = elArea.getBoundingClientRect();
  for (const el of elPaginas.querySelectorAll<HTMLElement>('[data-id][data-nome]')) {
    const r = el.getBoundingClientRect();
    if (r.height === 0 || r.bottom <= area.top + 4) continue;
    if (r.top > area.bottom) return null;
    const id = el.dataset.id!;
    const mesmos = [...elPaginas.querySelectorAll<HTMLElement>(`[data-id="${CSS.escape(id)}"][data-nome]`)];
    return { id, nth: mesmos.indexOf(el), topo: r.top - area.top };
  }
  return null;
}

/** Devolve a âncora ao mesmo lugar da tela se o redesenho a empurrou. */
function restaurarAncora(ancora: { id: string; nth: number; topo: number } | null): void {
  if (!ancora) return;
  const mesmos = [...elPaginas.querySelectorAll<HTMLElement>(`[data-id="${CSS.escape(ancora.id)}"][data-nome]`)];
  const el = mesmos[ancora.nth] ?? mesmos[0];
  if (!el || !el.getClientRects().length) return;   // foi para uma folha recolhida: não há lugar a devolver
  const delta = el.getBoundingClientRect().top - elArea.getBoundingClientRect().top - ancora.topo;
  if (Math.abs(delta) > 2) elArea.scrollTop += delta;
}

/** Largura da mancha na última paginação; vazia até o primeiro desenho. */
let manchaPaginada = '';
const manchaAtual = (): string =>
  getComputedStyle(document.documentElement).getPropertyValue('--mancha-w').trim();

// 1 página × lado a lado: na Página limpa a margem direita muda com o modo, e o
// texto tem de ser repaginado. Nos outros templates a mancha é a mesma: nada a fazer.
window.addEventListener('artbook:geometria-da-folha', () => {
  if (manchaPaginada && manchaAtual() !== manchaPaginada) renderizar();
});

function renderizar({ inspetor = false, documentoTemporario = null, seguir = null }: { inspetor?: boolean; documentoTemporario?: BlocoEstado[] | null; seguir?: string | null } = {}) {
  const previa = documentoTemporario !== null;
  if (sugestaoCompondo && !previa) {
    // Adiado, não recusado: o documento está íntegro e o desenho sai no fim
    // da composição. Devolver `false` faria quem chamou desfazer a mudança.
    renderPendenteDaComposicao = { inspetor: inspetor || !!renderPendenteDaComposicao?.inspetor };
    return true;
  }
  // Um desenho explícito já resolve o que o editor tinha agendado.
  estado.editor?.cancelarPendente();
  // Nada de reconstruir o DOM com um arrasto em andamento: o Sortable perde o
  // elemento que está na mão dele. A prévia redesenha só as FOLHAS — com o
  // documento que o arrasto está propondo, blocos novos inclusive; ao soltar, o
  // arrasto grava e faz o desenho completo.
  if (lista.listas.estaArrastando() && !previa) return false;
  if (!previa) {
    sincronizarLayoutFolhaDeExercicios();
    if (aplicarCssLatex(st.doc.estilo.id, st.doc.metadadosAcademicos)) {
      fixarTamanhoDePaginaDoPerfil();
      limparCacheDeMedidas();
      controleDeZoom?.encaixar();
    }
  }
  let resultado;
  try {
    // A prévia desenha o documento PROPOSTO; o documento de verdade só é tocado
    // na soltura (o plano do arrasto o aplica de uma vez).
    if (!previa) imagens.aplicarMedidasConhecidas();
    const fonteDesenho = previa ? { ...st.doc, blocks: documentoTemporario } : st.doc;
    const docDoDesenho = {
      ...fonteDesenho,
      blocks: estado.figurasP2P.prepararBlocos(fonteDesenho.blocks),
    };
    docDoDesenho.blocks.forEach(normalizarPrancha);
    docDoDesenho.blocks.forEach((bloco) => {
      if (bloco.tipo === TIPO_BLOCO.TABELA && typeof bloco.dados.tabela === 'string') {
        bloco.dados.tabela = modeloDaTabela(bloco.dados.tabela);
      }
    });
    // ANTES de paginar: as imagens que esta sessão já mediu ganham o seu
    // `width`/`height` no documento. O paginador mede cada bloco antes de a
    // imagem carregar, e sem as dimensões um `<img>` mede 46px (a legenda)
    // enquanto a folha desenha 613px — a última figura da página saía cortada.
    const perfil = resolverPerfil(catalogoPadrao, st.doc.estilo) || catalogoPadrao[0];
    if (!previa) document.documentElement.dataset.frenteVerso = frenteVersoAtivo(docDoDesenho) ? 'sim' : 'nao';
    manchaPaginada = manchaAtual();
    resultado = medir('render.paginar', () => paginar(docDoDesenho, blocks, { composicao: perfil.composicao }));
    if (resultado?.avisos?.length) diagnosticarPerfil({
      modulo: 'composicao', etapa: 'avisos-paginacao', perfil: perfil.id,
      paginas: resultado.paginas.length, avisos: resultado.avisos.slice(0, 8),
    });
  } catch (err) {
    // A paginação falhou (bloco quebrado, por exemplo). Os painéis ainda são
    // desenhados: sem isso o usuário não teria como chegar ao bloco culpado
    // para consertá-lo, porque o inspetor ficaria vazio.
    const perfil = resolverPerfil(catalogoPadrao, st.doc.estilo) || catalogoPadrao[0];
    diagnosticarPerfil({ modulo: 'composicao', etapa: 'falha-composicao', perfil: perfil.id,
    erro: String((err as Error | null)?.message || err).slice(0, 180) });
    mostrarErro(`paginação (${perfil.nome}): ${err && (err as Error).message || err}`);
    if (!previa) {
      lista.listas.desenhar();
      if (inspetor) inspetorUI.desenhar();
    }
    return false;
  }
  if (!previa) atualizarLimiteFapesp(resultado.limiteFapesp);
  estado.tela.numeros = resultado.numeros;
  estado.tela.rotulos = resultado.rotulos || new Map();
  if (resultado.avisos.length) {
    console.warn('[artbook]', ...resultado.avisos);
    avisarPaginacao(resultado.avisos);
  }
  // Gancho de depuração: o comparar.py e o console do navegador leem daqui o
  // que o paginador decidiu (alturas medidas, vãos, capacidade de cada folha).
  window.__artbook = resultado;

  // Quem está com uma linha na MÃO manda mais que o "olhe aqui" da piscada: ela
  // é de um clique anterior (a da lista acende por 1,9 s) e, reaplicada a cada
  // desenho, puxaria a folha de volta para o bloco clicado — no meio do arrasto e
  // na soltura, justamente quando o autor está olhando para onde o bloco vai.
  if (previa) estado.piscada = null;

  // O redesenho troca as páginas e muda alturas acima do que está na tela
  // (apagar uma imagem, por exemplo). Sem âncora, a vista fica no mesmo pixel
  // e passa a mostrar páginas adiante: guarda o bloco do topo e o devolve ao lugar.
  const ancora = previa || estado.piscada ? null : ancoraDaVista();
  medir('render.desenharFolhas', () => {
    if (estado.editor) estado.editor.executarRedesenho(() => folhas.desenharFolhas(resultado.paginas));
    else folhas.desenharFolhas(resultado.paginas);
  });
  restaurarAncora(ancora);
  pintarArrastoNaFolha();
  // Prévia do arrasto: o desenho já está na folha, mas quem está com o bloco na
  // mão pode tê-lo levado para outra página — e a vista ficaria na de origem.
  if (previa) {
    const alvo = seguir ? alvosDoBloco(seguir)[0] : null;
    if (alvo) garantirNaVista(alvo);
    return;
  }
  estado.editor?.reposicionarCursoresRemotos();
  colaboracao.atualizarBotoesSala();
  estado.editor?.atualizarLeitura();
  lista.marcarCelulasTabela();
  estado.tela.paginas = resultado.paginas;
  folhas.desenharPainelReferencias();
  // O painel de equação aponta para um nó que acabou de ser trocado: reancora
  // (ou fecha, se a equação sumiu) em vez de deixar a caixa apontando para o
  // nada. Ele NÃO fecha a cada tecla digitada no texto, só quando a âncora some.
  estado.editorMat?.reancorar();
  medir('render.lista', () => lista.listas.desenhar());
  if (inspetor) medir('render.inspetor', () => inspetorUI.desenhar());
  elVazio.hidden = st.doc.blocks.length > 0;
  const quantidadeBlocosEditaveis = st.doc.blocks.filter((bloco) =>
    bloco.tipo !== TIPO_BLOCO.PRETEXTUAIS_ITA && bloco.tipo !== TIPO_BLOCO.PRETEXTUAIS_UNIP).length;
  elAbaBlocos.title = quantidadeBlocosEditaveis ? `Blocos (${quantidadeBlocosEditaveis})` : 'Blocos';
  st.agendarSalvar();
  // Grava o projeto aberto se o documento mudou (ui/persistencia.mjs compara).
  agendarAutoSalvar();
  // Depois de desenhar: aprende o tamanho das imagens que ainda não têm, para a
  // PRÓXIMA paginação já contar com elas.
  imagens.observarImagens();
  pintarRealceIA();
  sincronizarMaterial?.();
  sincronizarCitacao?.();
  sincronizarCompararVersoes?.();
  medir('render.tikz', () => { void tikzAutomatico.verificar(); });
  // Revisões chegam por update remoto sem passar pelo observador local de
  // dados: o render é o ponto em que a folha nova existe para receber marcas.
  revisoes?.sincronizar();
  medir('render.ouvintes(documento-renderizado)', () => document.dispatchEvent(new CustomEvent('artbook:documento-renderizado')));
  return true;
}

/** Confirma uma substituição completa aplicada por uma ferramenta da interface. */
definirAtualizadorDaInterface(() => {
  if (renderizar({ inspetor: true })) return;
  st.undo();
  renderizar({ inspetor: true });
  throw new Error('a composição rejeitou a resposta da IA');
});

// ---------------------------------------------------------------------------
// O tamanho das imagens (e por que ele importa para a paginação)
// ---------------------------------------------------------------------------
// O paginador mede cada bloco num `#medidor` invisível, ANTES de a imagem
// carregar. Sem dimensões conhecidas, um `<img>` não tem altura: a Figura mede
// 46px (a legenda) e desenha 613px. O paginador então acha que tudo coube, e a
// última figura da página aparece CORTADA no pé — foi o defeito relatado.
//
// A defesa é escrever `width`/`height` no `<img>` (o navegador reserva a
// proporção antes de carregar). As dimensões vêm de dois lugares:
//   1. do ARQUIVO, na hora de subir a imagem (`imagens.guardarImagem`) — o caminho
//      normal, que já deixa a primeira paginação certa;
//   2. do PRÓPRIO desenho, quando a imagem carrega — é o que conserta documento
//      antigo (ou vindo de outro lugar), com UM redesenho.
// `src` identifica a imagem: o servidor grava com nome derivado do conteúdo, e
// o mesmo arquivo vale para todo bloco que o use.

/** Dimensões já conhecidas nesta sessão: `src` → { largura, altura }. */

/** O desenho já pediu um redesenho para aprender este `src`? (evita laço) */

/** Guarda as dimensões de uma imagem que a sessão acabou de conhecer. */

/**
 * Avisa na tela o que a paginação reclamou (bloco mais alto que a coluna, por
 * exemplo). Antes isso ia só para o console, e o autor descobria o problema
 * vendo a figura cortada na folha. Repetição do MESMO aviso não vira spam: só a
 * mensagem nova aparece.
 */
function avisarPaginacao(avisos: string[]) {
  const texto = avisos.join(' · ');
  if (!texto || texto === estado.ultimoAvisoDePaginacao) return;
  estado.ultimoAvisoDePaginacao = texto;
  avisoRapido(`Paginação: ${texto}`, 8000);
}

const imagens = criarImagens({ renderizar, colaboracao });
// Subfiguras TikZ com código e sem imagem: compiladas depois do desenho.
const tikzAutomatico = criarTikzAutomatico({ guardarImagem: imagens.guardarImagem, renderizar: () => renderizar(), status });

// ---------------------------------------------------------------------------
// Folhas de papel
// ---------------------------------------------------------------------------
/**
 * O fólio (régua + número) de uma folha. Página sem número sai sem nada.
 *
 * Os DOIS textos vão para o DOM e o CSS mostra o que o modo pede (ver `.folio`
 * no `artbook.css`): no modo página simples vale o PRÓPRIO número
 * (`folioSimples`); no revista, o fólio de abertura (`folio`). Assim alternar o
 * modo não custa uma repaginação.
 */

const folhas = criarFolhas({ renderizar });

// ---------------------------------------------------------------------------
// Lista de blocos
// ---------------------------------------------------------------------------
// O desenho das duas listas, o clique de seleção/mover/duplicar/excluir e o
// arrasto ficam em `ui/lista.listas.js`. Aqui só se ligam as pontas que são do app:
// a numeração (que vem do paginador), quais referências estão citadas, e o
// redesenho/realce da folha.
const lista = criarLista({
  renderizar, agendar, colaboracao, folhas, imagens,
  desenharInspetor: () => inspetorUI.desenhar(),
  diagnosticarPerfil,
});
criarEditorEtiquetas({ paginas: elPaginas, aoAgendar: agendar });
criarRolagemFolha(elPaginas);

// ---------------------------------------------------------------------------
// Inspetor
// ---------------------------------------------------------------------------
// O formulário do bloco selecionado (campos declarados no registry), a digitação
// que só AGENDA o redesenho, e os botões de coluna/upload ficam em
// `ui/inspetor.js`. Aqui se ligam as pontas que são do app.
// Menus do inspetor com a lista do editor (e busca quando há muitas opções).
criarSeletorComBusca(elInspetor);
const inspetorUI = criarInspetor({
  elInspetor,
  paginas: elPaginas,
  rotulos: () => estado.tela.rotulos,
  numeros: () => estado.tela.numeros,
  celulaPrancha: () => estado.celulaPrancha,
  aoVoltarParaPrancha() {
    if (!definirCelulaPrancha(null)) return;
    marcarCelulasPrancha();
    inspetorUI.desenhar();
  },
  agendar,
  redesenhar: (opts) => renderizar(opts),
  aoEscolherImagem: imagens.aoEscolherImagem,
  registrarDiagnostico: (evento: unknown) => diagnosticarPerfil(evento as { [x: string]: unknown }),
  aoAdicionarPosTextual: colaboracao.adicionarElementoPosTextual,
  aoMudarEstrutura: colaboracao.publicarEstruturaColaborativa,
});

// ---------------------------------------------------------------------------
// Arrastar para reordenar
// ---------------------------------------------------------------------------
// O SortableJS e a trava de "arrasto termina com um clique" vivem em
// `ui/lista.listas.js`, junto com as listas que ele reordena.


// ---------------------------------------------------------------------------
// Modo literal: preserva espaços e quebras de linha como digitados
// ---------------------------------------------------------------------------

function atualizarBotaoLiteral() {
  const ligado = !!st.doc.literal;
  elLiteral.setAttribute('aria-pressed', String(ligado));
  elLiteral.setAttribute('aria-checked', String(ligado));
  $('#valor-literal').textContent = ligado ? 'Quebras exatas' : 'Parágrafos LaTeX';
  elLiteral.title = ligado
    ? 'Texto literal LIGADO: espaços múltiplos e quebras de linha ficam onde você digitou. '
        + 'Clique para compor como o LaTeX (espaços colapsam, linha em branco separa parágrafos).'
    : 'Texto literal DESLIGADO: compõe como o LaTeX — espaços colapsam e linha em branco '
        + 'separa parágrafos. Clique para preservar o que você digita, com espaços e quebras.';
}

elLiteral.addEventListener('click', () => {
  st.alternarLiteral();
  atualizarBotaoLiteral();
  renderizar({ inspetor: true });
});

// ---------------------------------------------------------------------------
// Edição na folha (editar.js): clique no texto e digite
// ---------------------------------------------------------------------------
completarFolha(elPaginas, elArea, () => estado.tela.rotulos,
  () => !noModoColaborativo() && estado.modoSugerir?.modo !== 'suggest');
clicarNoFim(elPaginas, () => !noModoColaborativo() || !!estado.salaColaborativa?.editavel);
const podeMexerNaFigura = () => !noModoColaborativo()
  ? estado.modoSugerir?.modo !== 'suggest' : !!estado.salaColaborativa?.editavel;
const formatoDoLivro = (): 'a4' | '14x21' | null => {
  const perfil = st.doc.estilo?.id;
  return perfil === 'rose-editorial-a4' ? 'a4' : perfil === 'rose-editorial-14x21' ? '14x21' : null;
};
/** Uma mudança de posição é um passo só do desfazer. */
function aplicarNaOrdem(blocos: ReturnType<typeof posicionarFigura>, id: string) {
  if (!blocos) return;
  st.aplicarBlocos(blocos as typeof st.doc.blocks, { selecao: id });
  renderizar({ inspetor: true });
  agendarAutoSalvar();
}
arrastarFiguras(elPaginas, elArea, {
  formato: formatoDoLivro,
  permitido: podeMexerNaFigura,
  encaixar: (id, encaixe) => aplicarNaOrdem(encaixarFigura(st.doc.blocks, id, encaixe), id),
  enquadrar: (id, foco) => {
    st.checkpoint();
    st.updateDados(id, 'focoFoto', foco);
    renderizar();
    agendarAutoSalvar();
  },
});
editarFigura(elPaginas, elArea, {
  permitido: podeMexerNaFigura,
  formato: formatoDoLivro,
  posicionar: (id, posicao) => aplicarNaOrdem(posicionarFigura(st.doc.blocks, id, posicao), id),
  temLateral: (id) => {
    const ate = st.doc.blocks.findIndex((b) => b.id === id);
    const capitulo = st.doc.blocks.slice(0, ate + 1).reverse().find((b) => b.tipo === 'capitulo');
    return !!capitulo?.dados?.larguraLateral;
  },
  aoRedimensionar: (id, fracao) => {
    if (st.selecao !== id) return;
    const pct = String(Math.round(fracao * 100));
    for (const campo of elInspetor.querySelectorAll<HTMLInputElement>('input[data-key="figuraLargura"]')) campo.value = pct;
  },
  aplicar: (id, campos) => {
    st.checkpoint();
    for (const [campo, valor] of Object.entries(campos)) st.updateDados(id, campo, valor);
    renderizar();
    agendarAutoSalvar();
  },
});
estado.editor = criarEditor({
  paginas: elPaginas,
  redesenhar: () => renderizar(),
  avisar: avisoRapido,
  aoEditar: () => agendarAutoSalvar(),
  notas: () => estado.tela.notas,
  aoSelecionar: lista.selecionarDoEditor,
  aoIniciarComposicao: colaboracao.iniciarComposicaoColaborativa,
  aoFinalizarComposicao: colaboracao.finalizarComposicaoColaborativa,
  aoSelecao: colaboracao.publicarCursorColaborativo,
  podeEditar: () => !noModoColaborativo() || !!estado.salaColaborativa?.editavel,
});

// ---------------------------------------------------------------------------
// Modo Sugerir: revisões que só alteram o texto quando aceitas
// ---------------------------------------------------------------------------
// O serviço guarda revisões, respostas e votos como metadados `_revisao*` do
// bloco (sincronizados como qualquer dado); a UI desenha as marcas sobre a
// folha já paginada e intercepta a digitação quando o modo Sugerir está ativo.
function autorDaRevisao() {
  const sessao = estado.salaColaborativa?.sessao;
  const nome = sessao?.provider.awareness.getLocalState()?.usuario?.nome;
  return { id: sessao ? String(sessao.doc.clientID) : 'local', nome: typeof nome === 'string' && nome ? nome : 'Você' };
}
const podeRevisar = () => !noModoColaborativo() || !!estado.salaColaborativa?.editavel;
revisoes = criarServicoRevisoes({
  renderizar: () => renderizar(),
  agendar,
  podeEditar: podeRevisar,
  autor: autorDaRevisao,
  docCompartilhado: colaboracao.docCompartilhado,
  // Só quem criou a sala prepara o update de aceite das revisões vindas de
  // pares sem doc compartilhado; assim dois pares não geram structs rivais.
  podePrepararCompartilhadas: () => !!estado.salaColaborativa?.criar && !!estado.salaColaborativa?.editavel,
});
const editorAtual = estado.editor;
estado.modoSugerir = criarModoSugerir({
  paginas: elPaginas,
  // À direita dos menus, como no Foco; sem a barra de menus, vai para a área.
  ancoraBarra: document.getElementById('mobile-editor-menus'),
  servico: revisoes,
  renderizar: () => renderizar(),
  podeEditar: podeRevisar,
  mapeamento: {
    contexto: (range) => editorAtual.obterContextoFonte(range),
    ranges: (id, campo, inicio, fim) => editorAtual.rangesFonte(id, campo, inicio, fim),
    caret: (id, campo, pos) => editorAtual.caretFonte(id, campo, pos),
  },
});

estado.fluxoRevisao = criarFluxoRevisao({
  paginas: elPaginas,
  area: elArea,
  servico: revisoes,
  estado: st,
  renderizar: () => renderizar(),
  agendar,
  podeEditar: podeRevisar,
  revelarBloco: (id) => { const alvo = elPaginas.querySelector(`[data-id="${CSS.escape(id)}"]`); if (alvo) revelarBloco(alvo); },
  contextoTrecho: () => editorAtual.obterContextoFonte(),
  rangesFonte: (id, campo, inicio, fim) => editorAtual.rangesFonte(id, campo, inicio, fim),
  colaborativo: noModoColaborativo,
  aoOrientador: (ativo) => { if (ativo) estado.modoSugerir?.definirModo('suggest', { silencioso: true }); },
});

const podeEditarAgora = () => !noModoColaborativo() || !!estado.salaColaborativa?.editavel;
// Barra de formato na seleção (negrito, itálico, sublinhado, riscado…).
criarBarraDeFormato({ paginas: elPaginas, area: elArea, aoTrocarFonte: limparCacheDeMedidas });
// Fonte e tamanho escolhidos no ribbon com o cursor na capa.
document.addEventListener('meutemplate:tipografia-da-capa', (e) => {
  const { id, texto, campo, valor } = (e as CustomEvent<{ id: string; texto: string; campo: string; valor: string }>).detail;
  if (!podeEditarAgora()) return;
  st.checkpoint();
  st.updateDados(id, campo, valor);
  renderizar({ inspetor: true });
  agendarAutoSalvar();
  // O redesenho troca a folha: o cursor volta ao texto, para experimentar outro tamanho.
  elPaginas.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"][data-campo="${CSS.escape(texto)}"]`)?.focus({ preventScroll: true });
});
criarPopoverLacuna({ paginas: elPaginas });
criarBarraDaFolha({ paginas: elPaginas, area: elArea, renderizar: (opts) => renderizar(opts) });
criarArrastarBlocos({ paginas: elPaginas, renderizar: (opts) => renderizar(opts), podeEditar: podeEditarAgora });
criarAreaDaFolha({
  paginas: elPaginas,
  tiposPermitidos: () => new Set(tiposDoPerfil(document.documentElement.dataset.perfilDocumento || '').map((t) => t.tipo)),
  inserir: (tipo, indice) => inserirNaFolha(tipo, indice, null, null, undefined),
  renderizar: (opts) => renderizar(opts),
});

// Editor de equação (MathLive): clique numa equação da folha abre o painel.
estado.editorMat = criarEditorMatematico({
  paginas: elPaginas,
  redesenhar: () => renderizar(),
  aoSelecionar: lista.selecionarDoEditor,
  aoFalhar: avisoRapido,
});
// Uma equação inserida antes de o MathLive chegar saiu crua e foi medida assim.
aoCarregarMatematica(() => { limparCacheDeMedidas(); renderizar(); });

// A inserção na folha, do "+" e do menu "/". No "/", o bloco novo toma o lugar
// do parágrafo que o chamou (`substituir`), no mesmo passo de desfazer.
function inserirNaFolha(tipo: string | undefined, indice: number, divisao: DivisaDeParagrafo | null | undefined, posTextual: DestinoPosTextual | null | undefined, ancora: string | undefined, posicaoPoster?: PosicaoDePoster, substituir?: string) {
    if (!tipo) return;
    if (noModoColaborativo() && !estado.salaColaborativa?.editavel) return;
    if (colaboracao.inserirBlocoNoPosTextual(tipo, indice, posTextual, (blocks as Record<string, { defaults: Record<string, any> }>)[tipo]?.defaults || {})) return;
    diagnosticarInsercao('inline-iniciada', { origem: 'inline', tipo, indice, divisao,
    anterior: st.doc.blocks[indice - 1]?.id ?? null,
    posterior: st.doc.blocks[indice]?.id ?? null, scrollAntes: elArea.scrollTop });
    const corte = dividirParagrafoNaBorda({ paginas: elPaginas, blocos: st.doc.blocks,
      divisao, notas: estado.tela.notas, literal: st.doc.literal });
    diagnosticarInsercao('inline-corte', { tipo, divisao, corteAplicado: !!corte });
    st.checkpoint();
    let id: string | null | undefined;
    const inserir = () => {
      if (corte) {
        st.updateDados(corte.bloco.id, 'texto', corte.antes);
        const dadosRestantes: Record<string, unknown> = { ...structuredClone(corte.bloco.dados), texto: corte.depois };
        delete dadosRestantes._posterPosicao;
        st.insertBlockAt({ indice, tipo: TIPO_BLOCO.PARAGRAFO,
          dados: dadosRestantes,
          coluna: corte.bloco.coluna, semHistorico: true });
      }
      const dados = dadosDaNotaLateral(tipo, structuredClone((blocks as Record<string, { defaults: Record<string, any> }>)[tipo!].defaults), ancora, st.doc.blocks);
      if (posicaoPoster) dados._posterPosicao = posicaoPoster;
      id = st.insertBlockAt({ indice, tipo, dados, semHistorico: true });
      const objetoInserido = st.doc.blocks.find((bloco) => bloco.id === id);
      const textoInicial = objetoInserido
        ? paragrafoInicialDeAnalise(tipo, String(objetoInserido.dados.etiqueta || ''))
        : null;
      if (textoInicial && id) {
        st.insertBlockAt({ indice, tipo: TIPO_BLOCO.PARAGRAFO,
          dados: { texto: textoInicial, ...(posicaoPoster ? { _posterPosicao: posicaoPoster } : {}) }, semHistorico: true });
        if (posicaoPoster && objetoInserido) delete objetoInserido.dados._posterPosicao;
        st.selecionar(id);
      }
      if (substituir) st.removeBlock(substituir, { semHistorico: true });
      if (noModoColaborativo()) colaboracao.publicarEstruturaColaborativa();
    };
    if (noModoColaborativo()) estado.salaColaborativa!.sessao!.doc.transact(inserir, ORIGEM_LOCAL);
    else inserir();
    estado.piscada = null;
    renderizar({ inspetor: true });
    const bloco = elPaginas.querySelector(`[data-id="${id}"][data-nome]`);
    if (bloco) revelarBloco(bloco);
    const posicao = st.doc.blocks.findIndex((b) => b.id === id);
    diagnosticarInsercao('inline-concluida', { origem: 'inline', tipo, id, indice: posicao,
    anterior: st.doc.blocks[posicao - 1]?.id ?? null,
    posterior: st.doc.blocks[posicao + 1]?.id ?? null,
    pagina: (bloco?.closest('.papel') as HTMLElement | null)?.dataset.pagina ?? null,
    scrollDepois: elArea.scrollTop });
    if (tipo === TIPO_BLOCO.EQUACAO) { estado.editorMat?.abrirBloco(id!); return; }
    const campo = (tipo === TIPO_BLOCO.NOTA_LATERAL
      ?
        elPaginas.querySelector(`[data-id="${id}"][data-campo="corpo"][contenteditable="true"]`)
      : null) || elPaginas.querySelector(`[data-id="${id}"][data-campo][contenteditable="true"]`);
    if (campo) {
      (campo as HTMLElement).focus({ preventScroll: true });
      const selecao = window.getSelection();
      const faixa = document.createRange();
      faixa.selectNodeContents(campo);
      selecao?.removeAllRanges();
      selecao?.addRange(faixa);
    } else {
      elInspetor.querySelector<HTMLElement>('input[data-key], textarea[data-key]')?.focus({ preventScroll: true });
    }
}

// Depois do editor da folha: os `input` daqui leem o estado já atualizado.
const edicaoFluida = criarEdicaoFluida({
  paginas: elPaginas,
  renderizar: () => renderizar(),
  notas: () => estado.tela.notas,
  podeEditar: () => !noModoColaborativo() || !!estado.salaColaborativa?.editavel,
  colaborando: () => noModoColaborativo(),
  sugerindo: () => estado.modoSugerir?.modo === 'suggest',
  selecionar: (id) => { lista.selecionarDoEditor(id); marcarSelecao(); },
  inserir: (tipo, indice, ancora, substituir) =>
    inserirNaFolha(tipo, indice, null, null, ancora, undefined, substituir),
  abrirEquacao: (id) => estado.editorMat?.abrirBloco(id),
  avisar: (mensagem) => avisoRapido(mensagem, 5000),
});

// O guia vive fora da folha para não afetar a paginação. A posição vem do
// bloco desenhado, mas a inserção usa a ordem real de st.doc.blocks.
estado.inserterInline = criarInserterInline({
  paginas: elPaginas,
  area: elArea,
  blocos: () => st.doc.blocks,
  ocultar: edicaoFluida.dispensaGuia,
  aoAdicionar: inserirNaFolha,
});

// O zoom mantém seu estado, persistência e listeners isolados da orquestração
// da tela. A criação continua no ponto original: antes do boot e do primeiro
// desenho, para aplicar imediatamente uma ampliação salva em modo livre.
controleDeZoom = criarControleDeZoom({
  area: elArea,
  paginas: elPaginas,
  document,
  window,
  obterStorage: () => window.localStorage,
});

criarReguasDePagina({
  area: elArea,
  paginas: elPaginas,
  document,
  window,
  obterStorage: () => window.localStorage,
});

sincronizarMaterial = criarMaterialDoDocumento({ renderizar }).sincronizar;
sincronizarCitacao = criarCitacaoDoDocumento({ renderizar }).sincronizar;
sincronizarCompararVersoes = criarCompararVersoes({
  paginarOutra(doc) {
    // Mesmo caminho do `renderizar()`: perfil/composição e resolução das
    // figuras P2P — só o material da cópia mudou de versão.
    const perfil = resolverPerfil(catalogoPadrao, doc.estilo) || catalogoPadrao[0];
    const docDoDesenho = { ...doc, blocks: estado.figurasP2P.prepararBlocos(doc.blocks) };
    docDoDesenho.blocks.forEach(normalizarPrancha);
    docDoDesenho.blocks.forEach((bloco) => {
      if (bloco.tipo === TIPO_BLOCO.TABELA && typeof bloco.dados.tabela === 'string') {
        bloco.dados.tabela = modeloDaTabela(bloco.dados.tabela);
      }
    });
    return paginar(docDoDesenho, blocks, { composicao: perfil.composicao });
  },
}).sincronizar;

const barra = criarBarra({
  renderizar, agendar, colaboracao, imagens, status, mostrarErro,
  atualizarBotaoLiteral, sincronizarPerfilDoDocumento, diagnosticarPerfil,
  prepararDocumento,
});

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------
async function carregarFontes() {
  const cargas = [
    '10pt "TeX Gyre Heros"',
    '700 10pt "TeX Gyre Heros"',
    'italic 10pt "TeX Gyre Heros"',
    '700 italic 10pt "TeX Gyre Heros"',
  ].map((f) => document.fonts.load(f).catch(() => {}));
  await Promise.all(cargas);
  await document.fonts.ready;
}

/**
 * Retorna o documento atual para o módulo de persistência.
 */
function getDoc() {
  return st.doc;
}

/**
 * Retorna o contexto atual (números, rótulos) para exportação.
 */
function getCtx() {
  return {
    numeros: estado.tela.numeros,
    rotulos: estado.tela.rotulos,
  };
}

async function prepararDocumento(doc: DocumentoSerializavel) {
  const perfil = resolverPerfil(catalogoPadrao, doc?.estilo);
  if (!perfil) return false;
  try { await prepararEstilosDoPerfil(perfil); return true; }
  catch (erro) {
    diagnosticarPerfil({ modulo: 'perfil-documento', etapa: 'falha-carregamento-css', perfil: perfil.id,
    erro: String((erro as Error | null)?.message || erro).slice(0, 180) });
    return false;
  }
}

/**
 * Espera o MathLive se o documento tiver equação, para a primeira paginação já
 * sair certa. Sem ele o documento abre assim mesmo, com o LaTeX cru no lugar.
 */
async function esperarMatematica(doc: unknown) {
  if (!documentoTemMatematica(doc)) return;
  try { await prepararMatematica(); }
  catch (erro) {
    registrarDiagnostico('matematica', 'falha-carregamento');
    avisoRapido(`As equações não puderam ser desenhadas: ${(erro as Error).message || erro}`);
  }
}

/**
 * Troca o documento da tela por um projeto aberto do disco. O histórico de
 * desfazer recomeça: Ctrl+Z não pode trazer de volta o projeto anterior.
 */
async function carregarDocumento(doc: DocumentoSerializavel) {
  if (doc.blocks?.some((bloco) => bloco.tipo === TIPO_BLOCO.DIAGRAMA_CUDA)) {
    try { await carregarPacoteCuda(); }
    catch (erro) {
      mostrarErro(`Não foi possível carregar o pacote CUDA: ${(erro as Error).message || erro}`);
      return false;
    }
  }
  const perfil = resolverPerfil(catalogoPadrao, doc.estilo);
  if (!perfil) {
    diagnosticarPerfil({ modulo: 'perfil-documento', etapa: 'abertura-recusada', perfil: doc.estilo?.id || 'desconhecido' });
    return false;
  }
  try {
    await prepararEstilosDoPerfil(perfil);
  } catch (erro) {
    diagnosticarPerfil({ modulo: 'perfil-documento', etapa: 'falha-carregamento-css', perfil: perfil.id,
    erro: String((erro as Error | null)?.message || erro).slice(0, 180) });
    return false;
  }
  await esperarMatematica(doc);
  const anterior = structuredClone(st.doc);
  const perfilAnterior = resolverPerfil(catalogoPadrao, st.doc.estilo) || catalogoPadrao[0];
  const trocouFamiliaDePoster = perfilAnterior.familia !== perfil.familia
    && (perfilAnterior.familia === 'poster' || perfil.familia === 'poster');
  st.carregarDocumento(doc as Parameters<typeof st.carregarDocumento>[0]);
  fixarPerfilNaTela(perfil);
  limparCacheDeMedidas();
  atualizarBotaoLiteral();
  if (!renderizar({ inspetor: true })) {
    st.carregarDocumento(anterior);
    fixarPerfilNaTela(perfilAnterior);
    limparCacheDeMedidas();
    renderizar({ inspetor: true });
    diagnosticarPerfil({ modulo: 'perfil-documento', etapa: 'falha-abertura-composicao', perfil: perfil.id });
    return false;
  }
  if (trocouFamiliaDePoster) elArea.scrollTo({ top: 0 });
  return true;
}

(async function boot() {
  try {
    // O registry contém só um stub leve. Instalar o renderer antes da
    // hidratação impede que `state.carregar` descarte diagramas salvos.
    try {
      const salvo = localStorage.getItem('artbook-doc-v2');
      const blocosSalvos = salvo ? JSON.parse(salvo)?.blocks : null;
      if (Array.isArray(blocosSalvos)
        && blocosSalvos.some((bloco) => bloco?.tipo === TIPO_BLOCO.DIAGRAMA_CUDA)) {
        await carregarPacoteCuda();
      }
    } catch (erro) {
      if (erro instanceof SyntaxError) {
        // `state.carregar` mantém sua validação e recuperação usual de JSON.
      } else throw erro;
    }
    st.carregar(blocks);
    const matematica = esperarMatematica(st.doc); // baixa junto com o CSS e as fontes
    const perfilPersistido = resolverPerfil(catalogoPadrao, st.doc.estilo);
    const perfilInicial = perfilPersistido || catalogoPadrao[0];
    // ANTES do `fixarPerfilNaTela`: é ele que escreve o id do perfil no select.
    sincronizarOpcoesDoEstilo();
    await prepararEstilosDoPerfil(perfilInicial);
    fixarPerfilNaTela(perfilInicial);
    if (!perfilPersistido) {
      diagnosticarPerfil({ modulo: 'perfil-documento', etapa: 'perfil-indisponivel', perfil: st.doc.estilo?.id || 'desconhecido' });
      avisoRapido('Este documento pede uma formatação que não está instalada. Selecione Artbook, TG ITA ou TCC UNIP para continuar.');
    }
    // Sem isso, a primeira paginação mediria com Arial/DejaVu e as páginas
    // sairiam com alturas erradas.
    await Promise.all([carregarFontes(), matematica]);
    limparCacheDeMedidas();
    atualizarBotaoLiteral();
    controleDeZoom?.encaixar();
    lista.listas.ligarArrasto();
    renderizar({ inspetor: true });
    // O desenho pode ter pedido uma fonte que o `carregarFontes` não conhece (a
    // Latin Modern do ITA, por exemplo): o que foi medido com a de fallback tem
    // altura errada. Sem fonte pendente não há o que refazer, e paginar um TCC
    // inteiro de novo é caro.
    void elPaginas.offsetHeight; // a folha só pede a fonte dela no layout
    if (document.fonts.status === 'loading') {
      await document.fonts.ready;
      limparCacheDeMedidas();
      renderizar();
    }
    status('ok', 'ok', `${perfilInicial.nome} · ${st.doc.blocks.length} bloco(s)`);
    // As primeiras folhas ficam guardadas para a próxima abertura mostrar algo
    // enquanto o motor baixa. No celular e na revista a folha tem outra
    // geometria; no pôster, o encaixe de zoom depende da família ainda não fixada.
    criarRetratista({
      area: elArea,
      paginas: elPaginas,
      textoSalvo: st.textoSalvo,
      css: () => (resolverPerfil(catalogoPadrao, st.doc.estilo) || catalogoPadrao[0]).css,
      permitido: () => {
        const { familiaTemplate, revista, mobileMode, compararVersoes } = document.documentElement.dataset;
        return !noModoColaborativo() && !lista.listas.estaArrastando() && familiaTemplate !== 'poster'
          && revista !== 'sim' && !mobileMode && !compararVersoes;
      },
    });
    // Com a folha já na tela, o MathLive vem em segundo plano: a primeira
    // equação não espera rede e o editor segue completo se ela cair depois.
    const emFolga = window.requestIdleCallback ?? ((f: () => void) => setTimeout(f, 1500));
    emFolga(() => { prepararMatematica().catch(() => { /* tenta de novo na primeira equação */ }); });
    // Inicializar UI de persistência
    await inicializarPersistencia({
      getDoc, getCtx, carregar: carregarDocumento, preparar: prepararDocumento,
      garantirFiguras: barra.garantirFigurasParaExportar,
      restaurar: !estado.conviteColaboracao,
    });
    if (estado.conviteColaboracao) {
      try { await colaboracao.entrarPeloConvite(); }
      catch (erro) { status('falha na sala', 'erro', (erro as Error).message || String(erro)); }
    }
    // Gestão de mídia: colar (Ctrl+V) e arrastar/soltar imagens
    inicializarMidia({
      area: elArea,
      st,
      renderizar,
      rolarAteBloco,
      guardarImagem: imagens.guardarImagem,
      avisoRapido,
    });
    // Colar tabela (Excel/Sheets/CSV) e imagem direto na folha (O2.6)
    instalarColarExterno({ paginas: elPaginas, st, renderizar, guardarImagem: imagens.guardarImagem, avisoRapido });
    instalarRevelarPaginaOpcional(elPaginas);
    // Gerador de figuras de nuvem: busca no catálogo, chama a capacidade e
    // insere o resultado como bloco Figura. Em self-host o backend fecha
    // `/api/cloud/v1/*` e o painel só avisa — o editor segue completo.
    abrirNuvem = criarGeradorDeFiguras({
      st,
      renderizar,
      rolarAteBloco,
      guardarImagem: imagens.guardarImagem,
      avisoRapido,
      aoInserirCuda: async () => {
        if (noModoColaborativo() && !estado.salaColaborativa?.editavel) return;
        await carregarPacoteCuda();
        const def = blocks['diagrama-cuda'];
        if (!def) return;
        const destino = destinoDaPaleta({
          paginas: elPaginas,
          area: elArea,
          blocos: st.doc.blocks,
          selecao: st.selecao,
        });
        const novoId = st.insertBlockAt(destino.indice, 'diagrama-cuda', structuredClone(def.defaults ?? {}));
        if (!novoId) return;
        st.selecionar(novoId);
        st.agendarSalvar();
        agendarAutoSalvar();
        renderizar({ inspetor: true });
        const elemento = document.querySelector(`[data-id="${novoId}"]`);
        if (elemento) rolarAteBloco(elemento, 'smooth');
        avisoRapido('Diagrama CUDA inserido no documento');
      },
    }).abrir;
    document.getElementById('css-do-projeto')?.addEventListener('click', () => {
      editarCssLatex(st.doc.metadadosAcademicos, (css) => {
        st.atualizarMetadadosAcademicos('cssLatex', css, { semHistorico: false });
        renderizar({ inspetor: true });
      }, avisoRapido);
    });
    iniciarModoLatex({
      ligarFormulas: (fonte) => estado.editorMat?.ligarFonte(fonte),
      renderizar: (opcoes) => renderizar(opcoes),
      numeros: () => estado.tela.numeros,
      mostrarSelecao: () => {
        lista.listas.atualizarSelecao();
        inspetorUI.desenhar();
        marcarSelecao();
      },
    });
  } catch (err) {
    mostrarErro(`Falha no boot: ${err && (err as Error).message || err}`);
  }
}());
