import { infoDe } from './inspetor-info.mts';
import { abrirEditorTikz } from '../tikz/editor.ts';
// filepath: web/src/ui/inspetor.js
// ============================================================================
// O INSPETOR — o formulário do bloco selecionado.
//
// Ele é montado a partir de `def.fields` no registry: cada tipo de bloco declara
// seus campos e o inspetor só sabe desenhar cinco formas (texto, área, escolha,
// alternância, arquivo). Tipo novo no registry não exige mexer aqui.
//
// ARMADILHA: o inspetor NÃO pode ser redesenhado enquanto se digita — o campo
// perderia o foco e o cursor. Por isso a digitação só chama `agendar()` (o
// redesenho adiado do app); `desenhar()` é chamado quando a SELEÇÃO muda.
//
// O estado do documento vem do `state.js` direto. O que é do app — a lista de
// etiquetas, o redesenho adiado e o envio de imagem — chega pronto.
//
// Os campos saem em SEÇÕES DOBRÁVEIS (Conteúdo / Aparência / Crédito /
// Referência). Quem decide a seção de cada campo é o `./grupos.js`, pela chave:
// nenhum bloco do registry precisa declarar grupo. Bloco de um campo só sai
// plano, sem cabeçalho.
//
// A PRANCHA é o único tipo com campos aninhados: quando o clique na folha cai
// numa célula (figura ou código), o inspetor troca o formulário da prancha pelo
// da célula — os campos vêm de `def.camposCelula`. Quem sabe qual célula está
// escolhida é o `app.js`; aqui ela chega pela função `celulaPrancha()`.
// ============================================================================

import * as st from '../state.ts';
import { catalogoPadrao, resolverPerfil } from '../perfis/documento.mts';
import { analisarBibTeX, dadosDaEntradaBibTeX } from '../bibtex.mts';
import { entradaABNT } from '../bibliografia.ts';
import type { Referencia } from '../bibliografia.ts';
import {
  TIPOS_REFERENCIA, modoDaReferencia, entradaDaReferencia,
  bibtexDoFormulario, pendenciasReferencia,
} from './referencia-controles.mts';
import { blocks } from '../blocks/registry.ts';
import {
  comMaterial, duplicarGrupo, grupoDoMaterial, materialDoDocumento, moverGrupo, nomeDoGrupo,
  normalizarMaterial,
} from '../material.mts';
import { modeloPorId } from '../blocks/prancha.mts';
import { MODELOS_FOLHA, modeloDaFolha } from '../blocks/folha-atividade.mts';
import {
  folhaDoBloco, htmlDaAreaDaFolha, htmlDoSeletorDeModeloDaFolha,
} from './inspetor-folha.mts';
import { COLUNA, DATA_ATTR, TIPO_BLOCO, TIPO_CAMPO, TIPO_LINHA_PRANCHA } from '../constants.ts';
import { esc } from '../esc.ts';
import { TIPOS_DE_FIGURA } from '../math/figuras-opcoes.mts';
import {
  gerarAbstract, podeGerarAbstract, traduzirResumoLocal,
} from '../perfis/traducao-resumo.mts';
import { catalogoDeCurso, catalogosDoPerfil, itensVisiveis } from '../perfis/cursos.mts';
import { GRUPOS_ABERTOS_PADRAO, agruparEmSecoes } from './grupos.ts';
import {
  ajudaEtiquetas, avisoDoModeloDaPrancha, campoColuna, campoHTML, camposDoFormulario,
  gruposAbertosConhecidos, htmlDaCelula, usaUmaColuna as usaUmaColunaNoContexto,
} from './inspetor-campos.mts';
import type {
  BlocoInspetor, CelulaPrancha, ContextoDoDocumento, DefinicaoInspetor, RotuloDocumento,
} from './inspetor-campos.mts';
import { htmlDoMaterial } from './inspetor-material.mts';
import { blocoReferencia, htmlDaReferencia } from './inspetor-referencia.mts';
import {
  catalogoCidadeUnip, catalogoCursoUnip, htmlDosPretextuais, itensDoCursoUnip,
  opcoesDoCatalogo, opcoesUnip,
} from './inspetor-pretextuais.mts';
export { htmlDoCatalogoDeCursos, opcoesDoCatalogo } from './inspetor-pretextuais.mts';
import { ACOES_INLINE, calcularEstatisticasTexto, htmlEstatisticas, htmlBarraSintaxe } from './inspetor-stats.mts';
import { criarCartaoDeImagem } from './inspetor-imagem.ts';
import { htmlDasLacunas, removerLacuna, trocarLacuna } from './inspetor-lacunas.mts';
import {
  acaoDoEvento, aoMudarEquacao, figuraDaAcao, htmlDoControle, opcoesPara, tipoEscolhido,
} from './figura-controles.mts';
import type { AcaoFigura, OpcaoFigura } from './figura-controles.mts';

export function sincronizarCatalogos(painel: HTMLElement, perfil: string, bloco: BlocoInspetor, campoMudado: string): void {
  for (const select of painel.querySelectorAll<HTMLSelectElement>('[data-catalogo-campo]')) {
    const campo = select.dataset.catalogoCampo ?? '';
    const catalogo = catalogoDeCurso(perfil, campo);
    if (!catalogo || (campoMudado && campo !== campoMudado && catalogo.filtro?.campo !== campoMudado)) continue;
    const atual = String(bloco.dados?.[campo] ?? '').trim();
    select.innerHTML = opcoesDoCatalogo(catalogo, atual,
      catalogo.filtro ? bloco.dados?.[catalogo.filtro.campo] : '');
  }
  if (perfil === 'tcc-unip' && (!campoMudado || campoMudado === 'cidade')) {
    const cidade = String(bloco.dados?.cidade ?? '').trim();
    const selectCidade = painel.querySelector<HTMLSelectElement>('[data-unip-cidade-select]');
    if (selectCidade && catalogoCidadeUnip) {
      selectCidade.innerHTML = opcoesUnip(catalogoCidadeUnip, cidade);
    }
    const curso = String(bloco.dados?.curso ?? '').trim();
    const selectCurso = painel.querySelector<HTMLSelectElement>('[data-unip-curso-select]');
    if (selectCurso) {
      selectCurso.innerHTML = opcoesUnip(catalogoCursoUnip, itensDoCursoUnip.includes(curso) ? curso : '', cidade)
        + `<option value="__outro__"${curso && !itensDoCursoUnip.includes(curso) ? ' selected' : ''}>Outro curso…</option>`;
      selectCurso.value = curso && !itensDoCursoUnip.includes(curso) ? '__outro__' : curso;
    }
  }
}

export function limparCatalogosIncompativeis(perfil: string, bloco: BlocoInspetor, campoMudado: string): string[] {
  const limpos: string[] = [];
  for (const { campo, catalogo } of catalogosDoPerfil(perfil)) {
    if (catalogo.filtro?.campo !== campoMudado) continue;
    const atual = String(bloco.dados?.[campo] ?? '').trim();
    if (atual && !itensVisiveis(catalogo, bloco.dados?.[campoMudado]).includes(atual)) {
      limpos.push(campo);
    }
  }
  return limpos;
}

type CargaFiguraInspetor =
  | { estado: 'carregando'; latex?: string }
  | { estado: 'erro'; mensagem: string; latex?: string }
  | { estado: 'pronto'; opcoes?: OpcaoFigura[]; motivo?: string; latex?: string };
interface DocumentoInspetor {
  blocks: BlocoInspetor[];
  estilo?: { id?: string } | null;
}
interface EstadoInspetor {
  doc: DocumentoInspetor;
  selecao: string | null;
  blocoPorId(id: string | null): BlocoInspetor | null;
  checkpoint(): void;
  updateDados(id: string, campo: string, valor: unknown): void;
  lerDados(bloco: BlocoInspetor, caminho: string): unknown;
  salvar(): void;
  setColuna(id: string, coluna: string | undefined): void;
}
interface OpcoesInspetor {
  elInspetor: HTMLElement;
  paginas: HTMLElement;
  rotulos: () => Map<string, RotuloDocumento>;
  numeros?: () => Map<string, string>;
  /** Avisa que a ordem ou a quantidade de blocos mudou (a colaboração publica a estrutura). */
  aoMudarEstrutura?: () => void;
  celulaPrancha?: () => CelulaPrancha | null;
  aoVoltarParaPrancha?: () => void;
  agendar: () => void;
  redesenhar: (opcoes?: { inspetor?: boolean }) => void;
  aoEscolherImagem: (id: string, campo: string, input: HTMLInputElement, propagarErro?: boolean) => void | Promise<void>;
  aoAdicionarPosTextual?: (tipo: string | undefined) => void;
  registrarDiagnostico?: RegistrarDiagnostico;
}
interface RegistrarDiagnostico {
  (modulo: string, etapa: string, detalhes?: Record<string, unknown>): void;
  (evento: Record<string, unknown>): void;
}

const estado = st as unknown as EstadoInspetor;

/** O estado do documento que os construtores puros de HTML recebem pronto. */
function contextoDoDocumento(): ContextoDoDocumento {
  return {
    perfil: resolverPerfil(catalogoPadrao, estado.doc),
    material: materialDoDocumento(st.doc.metadadosAcademicos),
    estiloId: estado.doc.estilo?.id,
  };
}

function usaUmaColuna(): boolean {
  return usaUmaColunaNoContexto(contextoDoDocumento());
}

function referenciaBibliografica(bloco: BlocoInspetor): Referencia {
  const referencia = blocoReferencia(bloco).dados;
  return {
    autor: referencia.autor,
    titulo: referencia.titulo,
    detalhes: referencia.detalhes,
    ano: referencia.ano,
    bibtex: referencia.bibtex,
    chave: referencia.chave,
  };
}

function tipoDaFigura(figura: unknown): unknown {
  if (typeof figura !== 'object' || figura === null || !('tipo' in figura)) return undefined;
  return figura.tipo;
}

/**
 * @param {object} opts
 * @param {HTMLElement} opts.elInspetor
 * @param {HTMLElement} opts.paginas       folhas editáveis
 * @param {() => Map} opts.rotulos       etiquetas do documento (do paginador)
 * @param {() => Map} opts.numeros       números do documento (do paginador)
 * @param {() => object|null} opts.celulaPrancha  célula escolhida na folha
 * @param {() => void} opts.aoVoltarParaPrancha   solta a célula escolhida
 * @param {() => void} opts.agendar      redesenho adiado, para a digitação
 * @param {(opts?: object) => void} opts.redesenhar
 * @param {(id: string, campo: string, input: HTMLElement) => void} opts.aoEscolherImagem
 * @param {(evento: object) => void} opts.registrarDiagnostico
 * @returns {{desenhar: () => void}}
 */
/** A página (número impresso na folha) em que o bloco aparece primeiro, ou null se ainda não foi desenhado. */
function paginaDoBlocoNaTela(id: string): string | null {
  const valor = id.replace(/["\\\n]/g, '\\$&');
  const el = document.querySelector(`#paginas [data-id="${valor}"][data-nome]`);
  return el?.closest<HTMLElement>('.papel')?.dataset.pagina ?? null;
}

export function criarInspetor({
  elInspetor, paginas, rotulos, numeros = () => new Map(),
  celulaPrancha = () => null, aoVoltarParaPrancha = () => {},
  agendar, redesenhar, aoEscolherImagem, aoAdicionarPosTextual = () => {}, registrarDiagnostico = () => {},
  aoMudarEstrutura = () => {},
}: OpcoesInspetor): { desenhar: () => void } {
  let versaoImagem = 0;
  const cartaoDeImagem = criarCartaoDeImagem({
    elInspetor,
    baseURI: () => document.baseURI,
  });

  // -------------------------------------------------------------------------
  // Figura da equação (Plotly) — ver ui/figura-controles.mts
  // -------------------------------------------------------------------------
  // O bloco Equação é o ÚNICO que oferece figura, e só ele: `$...$` no meio do
  // texto e `$$...$$` dentro de um parágrafo não ganham a opção.
  //
  // A lista de figuras vem do motor (6 MB, carregado na primeira vez), então o
  // desenho é em duas etapas: a caixa sai já com "procurando…" e, quando a
  // resposta chega, troca-se SÓ a caixa — nunca o inspetor inteiro, que pode
  // estar com o cursor num campo.
  const cargasDaFigura = new Map<string, CargaFiguraInspetor>();
  const buscandoFigura = new Set<string>();

  function alvoDaFigura(): BlocoInspetor | null {
    const b = estado.blocoPorId(estado.selecao);
    return b && b.tipo === TIPO_BLOCO.EQUACAO ? b : null;
  }

  function caixaDaFigura(b: BlocoInspetor): string {
    return htmlDoControle({
      figura: b.dados.figura,
      latex: String(b.dados.latex ?? ''),
      carga: cargasDaFigura.get(b.id) || { estado: 'carregando' },
    });
  }

  function repintarCaixaDaFigura(): void {
    const caixa = elInspetor.querySelector('[data-figura-caixa]');
    const b = alvoDaFigura();
    if (!caixa || !b) return;
    caixa.outerHTML = caixaDaFigura(b);
  }

  /** Busca (uma vez por LaTeX) as figuras que a equação aceita. */
  function buscarFigurasDaEquacao(b: BlocoInspetor | null): void {
    if (!b) return;
    const latex = String(b.dados.latex ?? '').trim();
    const chave = `${b.id}\u0000${latex}`;
    if (buscandoFigura.has(chave)) return;
    buscandoFigura.add(chave);
    const anterior = cargasDaFigura.get(b.id);
    if (anterior?.latex !== latex) {
      cargasDaFigura.set(b.id, { estado: 'carregando', latex });
      repintarCaixaDaFigura();
    }
    opcoesPara(latex).then((resultado) => {
      buscandoFigura.delete(chave);
      // A equação pode ter mudado (ou o bloco sumido) enquanto o motor carregava.
      const atual = estado.blocoPorId(b.id);
      if (!atual || String(atual.dados.latex ?? '').trim() !== latex) return;
      cargasDaFigura.set(b.id, resultado.erro
        ? { estado: 'erro', mensagem: resultado.erro, latex }
        : { estado: 'pronto', opcoes: resultado.opcoes, motivo: resultado.motivo, latex });
      repintarCaixaDaFigura();
    });
  }

  /** O candidato do tipo escolhido: é dele que sai o padrão do `enforce1to1` e
   *  o nome das variáveis dos campos de janela/domínio. */
  function candidatoDaFigura(b: BlocoInspetor, tipo: unknown): OpcaoFigura['candidate'] | null {
    const carga = cargasDaFigura.get(b.id);
    return carga?.estado === 'pronto'
      ? carga.opcoes?.find((opcao) => opcao.id === tipo)?.candidate ?? null
      : null;
  }

  /** Grava a figura decidida pela ação e redesenha a folha — e a caixa, quando
   *  a ação muda o que ela mostra (gerar, trocar de tipo, remover, altura). Uma
   *  CONFIGURAÇÃO não remonta a caixa: os controles já mostram o que o usuário
   *  acabou de mexer, e remontar tiraria o foco de quem alterna várias
   *  caixinhas seguidas. */
  function aplicarAcaoDeFigura(b: BlocoInspetor, acao: AcaoFigura): void {
    const decisao = figuraDaAcao({
      acao: acao.acao,
      altura: acao.altura,
      tipo: tipoEscolhido(elInspetor),
      figura: b.dados.figura,
      chave: acao.chave,
      valor: acao.valor,
      candidate: candidatoDaFigura(b, tipoDaFigura(b.dados.figura)),
    });
    if (!decisao.mudou) return;
    estado.checkpoint();
    estado.updateDados(b.id, 'figura', decisao.figura);
    redesenhar(decisao.repintar ? { inspetor: true } : undefined);
  }

  function atualizarEstatisticas(): void {
    const b = estado.blocoPorId(estado.selecao);
    const cartao = elInspetor.querySelector('.inspetor-stats');
    if (cartao && b && (b.tipo === TIPO_BLOCO.PARAGRAFO || b.tipo === TIPO_BLOCO.CITACAO)) {
      cartao.outerHTML = htmlEstatisticas(calcularEstatisticasTexto(b.dados.texto));
    }
  }
  /**
   * Reconstrói só a lista de lacunas do inspetor, sem mexer no resto do painel.
   * O bloco muda por fora do formulário (desfazer, edição direta na folha, um
   * update remoto), e a lista precisa acompanhar sem perder o cursor de quem
   * está digitando nem a rolagem do painel.
   */
  function atualizarLacunas(): void {
    const b = estado.blocoPorId(estado.selecao);
    if (!b) return;
    const def = blocks[b.tipo] as unknown as DefinicaoInspetor;
    // A referência retorna antes da lista no `htmlDoBloco` (e o BibTeX tem
    // chaves duplas de verdade); não inventa uma seção que o desenho não tem.
    if (b.tipo === TIPO_BLOCO.REFERENCIA || celulaEscolhida(b, def)) return;
    const atuais = [...elInspetor.querySelectorAll<HTMLElement>('.inspetor-lacunas')];
    // Quem está digitando a resposta já vê o valor no próprio campo; trocar o nó
    // agora tiraria o foco e o cursor a cada pausa do redesenho adiado.
    const foco = document.activeElement;
    if (foco && atuais.some((secao) => secao.contains(foco))) return;
    const { definicaoCampos } = camposDoFormulario(b, def, contextoDoDocumento());
    let html = '';
    for (const f of definicaoCampos) {
      if (f.tipo === TIPO_CAMPO.TEXTO || f.tipo === TIPO_CAMPO.AREA) html += htmlDasLacunas(f.key, b.dados[f.key]);
    }
    const primeiro = atuais[0] ?? null;
    const barra = elInspetor.querySelector('.barra-sintaxe-inline');
    const pai = primeiro?.parentNode ?? barra?.parentNode ?? elInspetor;
    const referencia = primeiro ?? barra;
    const modelo = document.createElement('div');
    modelo.innerHTML = html;
    for (const nova of [...modelo.children]) pai.insertBefore(nova, referencia);
    for (const secao of atuais) secao.remove();
  }

  /** A célula de prancha sob o cursor, se este bloco for a prancha dela e a
   *  célula (linha + figura/código) ainda existir. */
  function celulaEscolhida(b: BlocoInspetor, def: DefinicaoInspetor): CelulaPrancha | null {
    const celula = celulaPrancha?.();
    if (!celula || celula.id !== b.id || !def.camposCelula?.[celula.tipo]) return null;
    const linha = b.dados.linhas?.find((l) => l.id === celula.linha);
    return linha?.[celula.tipo] ? celula : null;
  }

  /** O formulário do bloco inteiro (o caminho de sempre). */
  function htmlDoBloco(b: BlocoInspetor, def: DefinicaoInspetor): string {
    const { definicaoCampos, campos, temInline, figuraComposta } = camposDoFormulario(b, def, contextoDoDocumento());
    const pagina = paginaDoBlocoNaTela(b.id);
    const posicao = estado.doc.blocks.findIndex((x) => x.id === b.id);
    const total = estado.doc.blocks.length;
    let html = '<div class="insp-cabecalho">'
      + `<div class="insp-titulo"><span class="insp-nome"><b>${esc(figuraComposta ? 'Figura composta' : def.label)}</b>`
      + (temInline && def.dicaInline && !figuraComposta ? infoDe(String(def.dicaInline)) : '') + '</span>'
      + `<span class="insp-meta">${pagina ? `Página ${esc(pagina)} · ` : ''}bloco ${posicao + 1} de ${total}</span></div>`
      + '<div class="insp-acoes" role="group" aria-label="Ações do bloco">'
      + `<button type="button" data-ins-bloco="up" title="Mover o bloco para cima" aria-label="Mover o bloco para cima"${posicao <= 0 ? ' disabled' : ''}>↑</button>`
      + `<button type="button" data-ins-bloco="down" title="Mover o bloco para baixo" aria-label="Mover o bloco para baixo"${posicao >= total - 1 ? ' disabled' : ''}>↓</button>`
      + '<button type="button" data-ins-bloco="dup" title="Duplicar o bloco" aria-label="Duplicar o bloco">⧉</button>'
      + '<button type="button" data-ins-bloco="del" class="insp-perigo" title="Excluir o bloco" aria-label="Excluir o bloco">✕</button>'
      + '</div></div>';
    html += '<div class="campo ocultar-bloco-opcao">'
      + `<label class="rotulo-checkbox campo-opcao"><input type="checkbox" data-key="_oculto"${b.dados._oculto === true ? ' checked' : ''}>`
      + '<span>Ocultar este bloco da impressão</span></label>'
      + infoDe('O bloco continua salvo e editável. No LaTeX, fica dentro de <code>comment</code>; referências ficam comentadas no <code>.bib</code>.')
      + '</div>';

    html += htmlDoMaterial(b, {
      abertos,
      blocos: estado.doc.blocks,
      metadadosAcademicos: st.doc.metadadosAcademicos,
    });

    // Só a dica PRÓPRIA do bloco (a da Prancha, a da Tabela…): a linha genérica
    // "o texto é editado na folha" se repetia em todo bloco e foi removida — não
    // valia uma vez por bloco, e o manual já diz isso.
    // O bloco de conteúdo dentro de uma folha escolhe em qual área do modelo
    // daquela folha entra — a mesma regra do paginador (`folhaDoBloco`).
    const folhaDona = folhaDoBloco(st.doc.blocks, b.id);
    if (folhaDona) html += htmlDaAreaDaFolha(folhaDona, b);
    if (b.tipo === TIPO_BLOCO.PRETEXTUAIS_ITA || b.tipo === TIPO_BLOCO.PRETEXTUAIS_UNIP
      || b.tipo === TIPO_BLOCO.PRETEXTUAIS_UNIFESP || b.tipo === TIPO_BLOCO.PRETEXTUAIS_USP_IFSC) {
      html += htmlDosPretextuais(b, {
        abertos,
        destaques: document.documentElement.dataset.pretextualDestaques,
        perfilDocumento: document.documentElement.dataset.perfilDocumento ?? '',
        blocos: estado.doc.blocks,
        numeros,
      });
    }
    if (b.tipo === TIPO_BLOCO.PARAGRAFO || b.tipo === TIPO_BLOCO.CITACAO) {
      html += htmlEstatisticas(calcularEstatisticasTexto(b.dados.texto));
    }
    if (b.tipo === TIPO_BLOCO.REFERENCIA) {
      return html + htmlDaReferencia(b, def, { cartaoDeImagem });
    }
    if (b.tipo === TIPO_BLOCO.PRANCHA) html += avisoDoModeloDaPrancha(b, { estiloId: estado.doc.estilo?.id });
    // Itens na ordem em que devem aparecer DENTRO da seção; o agrupador só
    // distribui. A ajuda das etiquetas é do campo `etiqueta`, por isso entra
    // como item dele em vez de solta no topo.
    const itens: Array<{ chave: string; html: string }> = [];
    if (definicaoCampos.some((f) => f.key === 'etiqueta')) {
      itens.push({ chave: 'etiqueta', html: ajudaEtiquetas(rotulos()) });
    }
    const coluna = campoColuna(def, b, contextoDoDocumento());
    if (coluna) itens.push({ chave: 'coluna', html: coluna });
    if (b.tipo === TIPO_BLOCO.NOTA_LATERAL && !usaUmaColuna() && (b.coluna || def.colunaPadrao) === COLUNA.NOTA) {
      const opcoes = estado.doc.blocks.filter(alvo => alvo.id !== b.id
        && (alvo.coluna || blocks[alvo.tipo]?.colunaPadrao) === COLUNA.TEXTO
        && !blocks[alvo.tipo]?.foraDoFluxo)
        .map((alvo, i) => {
          const definicao = blocks[alvo.tipo];
          const resumo = alvo.dados.titulo || alvo.dados.texto || alvo.dados.legenda || definicao?.label || alvo.tipo;
          return `<option value="${esc(alvo.id)}"${b.dados.blocoLateral === alvo.id ? ' selected' : ''}>${i + 1}. ${esc(String(resumo).slice(0, 90))}</option>`;
        }).join('');
      itens.push({ chave: 'coluna', html: '<div class="campo"><label for="nota-bloco-lateral">Ao lado do bloco</label>'
        + `<select id="nota-bloco-lateral" data-nota-bloco><option value="">Posição automática</option>${opcoes}</select>`
        + '<div class="ajuda">A nota acompanha o bloco quando o texto muda.</div></div>' });
    }
    for (const f of campos) {
      // O campo `figura` é o único COMPOSTO (dois `<select>` e dois botões, com
      // estado de carregamento): não cabe no `campoHTML`, que desenha um
      // controle por vez. A referência (incluindo o `bibtex`) já retornou acima.
      const valor = f.key === 'anoFonte' ? (b.dados.anoFonte || String(new Date().getFullYear()))
        : (b.dados[f.key] ?? '');
      itens.push({
        chave: f.key,
        html: b.tipo === TIPO_BLOCO.FOLHA && f.key === 'modelo'
          ? htmlDoSeletorDeModeloDaFolha(f, valor)
          : f.tipo === TIPO_CAMPO.FIGURA
            ? caixaDaFigura(b)
            : campoHTML(f, valor, { cartaoDeImagem }),
      });
    }

    html += agruparEmSecoes(itens, gruposAbertosConhecidos(abertos));
    // Lacunas de atividade: o texto do bloco pode trazer várias; a lista edita
    // cada uma. Vale para os campos `inline` também, porque é no texto escrito
    // direto na folha que elas costumam aparecer.
    for (const f of definicaoCampos) {
      if (f.tipo === TIPO_CAMPO.TEXTO || f.tipo === TIPO_CAMPO.AREA) html += htmlDasLacunas(f.key, b.dados[f.key]);
    }
    const textoComAtalhos = b.tipo === TIPO_BLOCO.PARAGRAFO || b.tipo === TIPO_BLOCO.CITACAO || b.tipo === TIPO_BLOCO.NOTA_LATERAL;
    if (textoComAtalhos) {
      html += htmlBarraSintaxe();
    }
    return html;
  }

  function desenhar() {
    const versao = ++versaoImagem;
    const b = estado.blocoPorId(estado.selecao);
    if (!b) {
      elInspetor.innerHTML = '<p class="vazio">Clique num bloco da lista (ou numa folha) para editar.</p>';
      return;
    }
    const def = blocks[b.tipo] as unknown as DefinicaoInspetor;
    const celula = celulaEscolhida(b, def);
    elInspetor.innerHTML = celula
      ? htmlDaCelula(b, def, celula, {
        ...contextoDoDocumento(),
        numeros: numeros(),
        rotulos,
        lerDados: (bloco, caminho) => estado.lerDados(bloco, caminho),
        abertos,
        cartaoDeImagem,
      })
      : htmlDoBloco(b, def);
    if (b.tipo === TIPO_BLOCO.REFERENCIA) atualizarResumoReferencia(b);
    // A caixa da figura já saiu (com "procurando…" ou com o que estava em
    // cache); aqui se dispara a busca das opções, se ainda não houver.
    if (!celula && b.tipo === TIPO_BLOCO.EQUACAO) buscarFigurasDaEquacao(b);
    if (celula) {
      const imagem = celula.tipo === TIPO_LINHA_PRANCHA.FIGURA
        ? String(estado.lerDados(b, `linhas.${celula.linha}.figura.imagem`) || '') : '';
      if (imagem) cartaoDeImagem.carregarMetadados(imagem, versao, () => versaoImagem);
    } else if (b.tipo === TIPO_BLOCO.FIGURA && b.dados.imagem) {
      cartaoDeImagem.carregarMetadados(String(b.dados.imagem), versao, () => versaoImagem);
    }
  }

  function valoresReferencia(): Record<string, string> {
    return Object.fromEntries([...elInspetor.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('[data-referencia-campo]')]
      .map(campo => [campo.dataset.referenciaCampo ?? '', campo.value]));
  }

  function atualizarResumoReferencia(b: BlocoInspetor): void {
    const previa = elInspetor.querySelector('[data-referencia-previa]');
    if (previa) previa.textContent = entradaABNT(referenciaBibliografica(b)).replace(/\*\*/gu, '');
    const pendencias = elInspetor.querySelector('[data-referencia-pendencias]');
    const tipo = TIPOS_REFERENCIA.find(t => t.id === modoDaReferencia(blocoReferencia(b)));
    if (pendencias && tipo) {
      pendencias.textContent = pendenciasReferencia({ tipo, valores: valoresReferencia(),
      chaves: estado.doc.blocks.filter(outro => outro.tipo === TIPO_BLOCO.REFERENCIA && outro.id !== b.id)
          .map(outro => entradaDaReferencia(blocoReferencia(outro)).chave) });
    }
  }

  function editarReferenciaGuiada(e: Event): boolean {
    const alvo = e.target instanceof Element ? e.target : null;
    if (!alvo?.closest('[data-referencia-campo], [data-referencia-autoria]')) return false;
    const b = estado.blocoPorId(estado.selecao);
    if (!b || b.tipo !== TIPO_BLOCO.REFERENCIA) return false;
    const referencia = blocoReferencia(b);
    const tipo = TIPOS_REFERENCIA.find(t => t.id === modoDaReferencia(referencia));
    if (!tipo) return false;
    const institucional = elInspetor.querySelector<HTMLSelectElement>('[data-referencia-autoria]')?.value === 'entidade';
    const bibtex = bibtexDoFormulario({ entrada: entradaDaReferencia(referencia), tipo,
      valores: valoresReferencia(), institucional });
    if (bibtex) {
      estado.updateDados(b.id, 'modoReferencia', tipo.id);
      estado.updateDados(b.id, 'autoriaInstitucional', institucional);
      estado.updateDados(b.id, 'bibtex', bibtex);
      const entrada = analisarBibTeX(bibtex);
      if (entrada) {
        for (const [chave, valor] of Object.entries(dadosDaEntradaBibTeX(entrada) ?? {})) estado.updateDados(b.id, chave, valor);
        const resumo = elInspetor.querySelector('[data-bibtex-resumo]');
        if (resumo) resumo.innerHTML = `<code>\\cite{${esc(entrada.chave)}}</code>`;
      }
      agendar();
    }
    atualizarResumoReferencia(b);
    return true;
  }

  /**
   * Refaz as opções dos seletores que têm CASCATA, sem reconstruir o painel.
   *
   * O `desenhar()` roda quando a SELEÇÃO muda; uma troca de campo não o chama.
   * Trocar a cidade, então, deixava a lista de programas como estava, e o filtro
   * só valia na primeira montagem. Aqui as opções são refeitas na hora, com o
   * resto do painel (e o foco de quem está mexendo) intacto.
   */
  function atualizarCascata(b: BlocoInspetor, campoMudado = ''): void {
    const perfil = document.documentElement.dataset.perfilDocumento ?? '';
    // Ao trocar a cidade, descarte escolhas de unidade/programa que pertencem
    // a outro campus. Preservar essas opções fazia a lista nova continuar
    // mostrando a anterior como se ainda fosse válida.
    if (campoMudado) {
      for (const campo of limparCatalogosIncompativeis(perfil, b, campoMudado)) {
        estado.updateDados(b.id, campo, '');
      }
    }
    // Sincroniza também o próprio campo: uma escolha na folha não pode deixar
    // a cidade anterior aparecendo no inspetor.
    sincronizarCatalogos(elInspetor, perfil, b, campoMudado);
  }

  /** A figura da folha acompanha o slider na hora (o redesenho vem depois, adiado). */
  function larguraAoVivo(id: string, valor: number): void {
    if (!Number.isFinite(valor) || valor <= 0) return;
    const fig = paginas.querySelector<HTMLElement>(`figure.figura[data-id="${CSS.escape(id)}"]:not([data-celula-tipo])`);
    const moldura = fig?.querySelector<HTMLElement>('.figura-moldura');
    if (!fig || !moldura) return;
    moldura.style.maxWidth = `${Math.min(100, valor <= 1 ? valor * 100 : valor).toFixed(2)}%`;
    fig.querySelector('.figura-imagem-wrap')?.classList.add('figura-escalada');
    paginas.dispatchEvent(new CustomEvent('figura-largura-ao-vivo'));
  }

  function aoEditarCampo(e: Event): void {
    if (editarReferenciaGuiada(e)) return;
    const alvo = e.target instanceof Element ? e.target : null;
    const campo = alvo?.closest<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('[data-key]');
    if (!campo) return;
    const b = estado.blocoPorId(estado.selecao);
    if (!b) return;
    const input = campo instanceof HTMLInputElement ? campo : null;
    const chave = campo.dataset.key;
    if (!chave) return;
    const faixaPareada = campo.closest<HTMLElement>('[data-faixa-pareada]');
    if (faixaPareada && input) {
      for (const par of faixaPareada.querySelectorAll<HTMLInputElement>('input[data-key]')) {
        if (par !== input) par.value = input.value;
      }
    }
    if (input?.type === 'checkbox') estado.checkpoint();
    const valor = input?.type === 'checkbox' ? input.checked
      : campo.type === 'number' || campo.type === 'range' ? Number(campo.value) : campo.value;
    registrarDiagnostico('inspetor', 'campo-alterado', {
      blocoId: b.id,
      tipo: b.tipo,
      chave,
      tipoInput: campo.type,
      valor,
    });
    estado.updateDados(b.id, chave, valor);
    if (chave === 'figuraLargura' && typeof valor === 'number') larguraAoVivo(b.id, valor);
    if (chave.endsWith('.figura.tipo')) {
      estado.salvar();
      redesenhar({ inspetor: true });
      return;
    }
    // A CASCATA precisa reagir NA HORA: o `desenhar()` só acontece quando a
    // SELEÇÃO muda, então trocar a cidade não refazia a lista de programas.
    atualizarCascata(b, chave);
    if (b.tipo === TIPO_BLOCO.REFERENCIA && chave === 'bibtex') {
      const entrada = analisarBibTeX(campo.value);
      const resumo = elInspetor.querySelector('[data-bibtex-resumo]');
      if (entrada) {
        const dados = dadosDaEntradaBibTeX(entrada) ?? {};
        for (const [chave, reconhecido] of Object.entries(dados)) estado.updateDados(b.id, chave, reconhecido);
        if (resumo) resumo.innerHTML = `<code>\\cite{${esc(entrada.chave)}}</code> · ${esc(entrada.tipo)}`;
      } else if (resumo) {
        resumo.textContent = 'BibTeX incompleto ou inválido';
      }
      atualizarResumoReferencia(b);
    }
    if (input?.type === 'checkbox') {
      estado.salvar();
      redesenhar({ inspetor: true });
    } else {
      agendar();
    }
  }

  // Seções abertas. Precisa sobreviver ao `desenhar()`, senão trocar de bloco
  // fecharia tudo de novo. `toggle` NÃO borbulha: o ouvinte é na captura.
  let abertos = new Set<string>(GRUPOS_ABERTOS_PADRAO);
  elInspetor.addEventListener('toggle', () => {
    abertos = new Set(
      [...elInspetor.querySelectorAll<HTMLElement>('.grupo-campos[open]')]
        .map((d) => d.dataset.grupo)
        .filter((id): id is string => id !== undefined),
    );
  }, true);

  /** Muda um atributo do GRUPO (natureza, papel, ocultar) em `m.material`. */
  function aoEditarGrupo(e: Event): boolean {
    const alvo = e.target instanceof Element ? e.target : null;
    const campo = alvo?.closest<HTMLInputElement | HTMLSelectElement>('[data-material-grupo]');
    const b = estado.blocoPorId(estado.selecao);
    const grupo = nomeDoGrupo(b);
    if (!campo || !grupo) return false;
    const material = materialDoDocumento(st.doc.metadadosAcademicos);
    const config = grupoDoMaterial(material, grupo);
    const chave = campo.dataset.materialGrupo!;
    const valor = campo instanceof HTMLInputElement && campo.type === 'checkbox' ? campo.checked : campo.value;
    const novo = normalizarMaterial({
      ...material,
      grupos: {
        ...material.grupos,
        [grupo]: {
          ...config,
          [chave]: chave === 'papel' ? (valor || null) : valor,
        },
      },
    });
    st.checkpoint();
    st.doc.metadadosAcademicos = comMaterial(st.doc.metadadosAcademicos, novo);
    st.salvar();
    redesenhar({ inspetor: true });
    return true;
  }

  /** Edita uma lacuna pela lista do inspetor: reescreve só a marcação dela no campo. */
  function aoEditarLacuna(e: Event): boolean {
    const alvo = e.target instanceof Element ? e.target : null;
    const item = alvo?.closest<HTMLElement>('[data-lacuna-indice]');
    const b = estado.blocoPorId(estado.selecao);
    if (!alvo || !item || !b) return false;
    const campo = item.dataset.lacunaCampo ?? '';
    const indice = Number(item.dataset.lacunaIndice);
    const atual = String(b.dados[campo] ?? '');
    let novo = atual;
    if (alvo.closest('[data-lacuna-remover]')) {
      if (e.type !== 'click') return true;
      novo = removerLacuna(atual, indice);
    } else if (alvo instanceof HTMLInputElement && alvo.hasAttribute('data-lacuna-resposta')) {
      novo = trocarLacuna(atual, indice, { resposta: alvo.value });
    } else if (alvo instanceof HTMLInputElement && alvo.hasAttribute('data-lacuna-letras')) {
      novo = trocarLacuna(atual, indice, { letras: alvo.checked });
    } else if (alvo instanceof HTMLInputElement && alvo.hasAttribute('data-lacuna-largura')) {
      const mm = alvo.value === '' ? null : Math.max(5, Math.min(170, Number(alvo.value)));
      novo = trocarLacuna(atual, indice, { largura: mm });
    } else return false;
    if (novo === atual) return true;
    if (e.type !== 'input' || alvo instanceof HTMLInputElement && alvo.type === 'checkbox') estado.checkpoint();
    estado.updateDados(b.id, campo, novo);
    if (e.type === 'input' && alvo instanceof HTMLInputElement && alvo.type === 'text') agendar();
    else { estado.salvar(); redesenhar({ inspetor: true }); }
    return true;
  }
  elInspetor.addEventListener('click', (e: Event) => { aoEditarLacuna(e); });
  elInspetor.addEventListener('change', (e: Event) => {
    const alvo = e.target instanceof Element ? e.target : null;
    if (alvo?.closest('[data-lacuna-indice]') && alvo.matches('input[type=checkbox], input[type=number]')) aoEditarLacuna(e);
  });

  elInspetor.addEventListener('input', (e: Event) => {
    const alvo = e.target instanceof Element ? e.target : null;
    if (alvo?.closest('[data-lacuna-indice]')) {
      if (alvo.matches('input[type=text]')) aoEditarLacuna(e);
      return;
    }
    if (aoEditarGrupo(e)) return;
    aoEditarCampo(e);
  });
  // O desenho do documento também pode ter mudado o texto do bloco (desfazer,
  // update remoto, edição na folha). A lista de lacunas é refeita por inteiro
  // no `desenhar()`, mas o render comum não chama o inspetor; aqui ela se
  // atualiza sozinha, sem tocar nos outros campos.
  document.addEventListener('artbook:documento-renderizado', atualizarLacunas);

  // O texto da folha atualiza o state sem reconstruir o inspetor. Atualizamos
  // apenas este cartão, depois do listener de input do editor em #paginas.
  document.addEventListener('input', (e: Event) => {
    const alvo = e.target instanceof HTMLElement ? e.target : null;
    if (!alvo) return;
    if (paginas.contains(alvo) && alvo.closest<HTMLElement>('[data-id]')?.dataset.id === estado.selecao) {
      atualizarEstatisticas();
      atualizarLacunas();
    }
    const campoPretextual = alvo.closest<HTMLElement>('[data-pretextual-direct]');
    if (!campoPretextual || !paginas.contains(campoPretextual)
        || campoPretextual.dataset.id !== estado.selecao) return;

    // Editar a CIDADE na própria folha também refaz a lista de programas do
    // inspetor: a cascata não pode depender de ONDE o campo foi mexido.
    const blocoNaFolha = estado.blocoPorId(estado.selecao);
    if (blocoNaFolha) atualizarCascata(blocoNaFolha, campoPretextual.dataset.campo ?? '');

    if (campoPretextual.dataset.campo === 'curso') {
      const selectCurso = elInspetor.querySelector<HTMLSelectElement>('[data-pretextual-curso], [data-unip-curso-select]');
      if (selectCurso) {
        const bloco = estado.blocoPorId(estado.selecao);
        const valorAtual = String(bloco?.dados?.curso || '').trim();
        if (selectCurso.hasAttribute('data-unip-curso-select')) {
          const personalizado = elInspetor.querySelector<HTMLElement>('.unip-curso-personalizado');
          const entradaPersonalizada = personalizado?.querySelector<HTMLInputElement>('[data-key="curso"]');
          const conhecido = itensDoCursoUnip.includes(valorAtual);
          selectCurso.value = conhecido ? valorAtual : (valorAtual ? '__outro__' : '');
          if (entradaPersonalizada) entradaPersonalizada.value = conhecido ? '' : valorAtual;
          if (personalizado) personalizado.hidden = conhecido || !valorAtual;
          return;
        }
        const opt = [...selectCurso.options].find((o) => o.value === valorAtual);
        if (!opt && valorAtual) {
          let optCustom = selectCurso.querySelector<HTMLOptionElement>('option[data-custom]');
          if (!optCustom) {
            optCustom = document.createElement('option');
            optCustom.dataset.custom = 'true';
            selectCurso.appendChild(optCustom);
          }
          optCustom.value = valorAtual;
          optCustom.textContent = `Personalizado: ${valorAtual}`;
          selectCurso.value = valorAtual;
        } else if (opt) {
          selectCurso.value = valorAtual;
        } else {
          selectCurso.value = '';
        }
      }
      return;
    }

    if (!['resumo', 'palavrasChave', 'abstract'].includes(campoPretextual.dataset.campo ?? '')) return;
    const botao = elInspetor.querySelector<HTMLButtonElement>('[data-gerar-abstract]');
    const bloco = estado.blocoPorId(estado.selecao);
    if (!botao || !bloco || botao.dataset.busy === 'true') return;
    const dadosAtuais = estado.blocoPorId(estado.selecao)?.dados || bloco.dados;
    const elegivel = podeGerarAbstract({ ...dadosAtuais });
    botao.disabled = !elegivel;
    const status = elInspetor.querySelector('[data-traducao-status]');
    if (status) status.textContent = elegivel
      ? 'Clique para traduzir novamente os campos preenchidos; os resultados existentes serão atualizados.'
      : 'Preencha o Resumo ou as Palavras-chave para habilitar a tradução.';
  });

  // Preserva o caret da folha no clique dos atalhos, como a barra de formato.
  elInspetor.addEventListener('mousedown', (e: MouseEvent) => {
    const alvo = e.target instanceof Element ? e.target : null;
    if (alvo?.closest('button[data-ins-acao]')) e.preventDefault();
  });

  /**
   * Mover/duplicar o GRUPO (o exercício inteiro). A conta é do `material.mts`
   * — o inspetor só entrega o documento e o nome do grupo. Um clique é um
   * passo do desfazer (`aplicarBlocos` faz o checkpoint).
   */
  function acaoDoGrupo(acao: string | undefined): void {
    const b = estado.blocoPorId(estado.selecao);
    const grupo = nomeDoGrupo(b);
    if (!b || !grupo) return;
    if (acao === 'grupo-dup') {
      const resultado = duplicarGrupo(st.doc.blocks, grupo, st.novoIdBloco);
      if (!resultado) return;
      st.aplicarBlocos(resultado.blocos, { selecao: resultado.ids[0] });
    } else if (acao === 'grupo-up' || acao === 'grupo-down') {
      const novos = moverGrupo(estado.doc.blocks, grupo, acao === 'grupo-up' ? -1 : 1);
      if (!novos) return;
      st.aplicarBlocos(novos, { selecao: st.selecao });
    } else {
      return;
    }
    estado.salvar();
    redesenhar({ inspetor: true });
  }

  /** Mover, duplicar e excluir o bloco aberto — os mesmos gestos da lista, um passo do desfazer cada. */
  function acaoDoBloco(acao: string | undefined): void {
    const b = estado.blocoPorId(estado.selecao);
    if (!b) return;
    if (acao === 'up') st.moveBlock(b.id, -1);
    else if (acao === 'down') st.moveBlock(b.id, +1);
    else if (acao === 'dup') st.duplicateBlock(b.id);
    else if (acao === 'del') {
      st.removeBlock(b.id);
    } else return;
    aoMudarEstrutura();
    redesenhar({ inspetor: true });
  }

  elInspetor.addEventListener('click', (e: MouseEvent) => {
    const alvo = e.target instanceof Element ? e.target : null;
    if (!alvo) return;
    const acaoMaterial = alvo.closest<HTMLElement>('[data-material-acao]');
    if (acaoMaterial) { acaoDoGrupo(acaoMaterial.dataset.materialAcao); return; }
    const acaoBloco = alvo.closest<HTMLButtonElement>('[data-ins-bloco]');
    if (acaoBloco && !acaoBloco.disabled) { acaoDoBloco(acaoBloco.dataset.insBloco); return; }
    const adicionarPosTextual = alvo.closest<HTMLElement>('[data-adicionar-pos-textual]');
    if (adicionarPosTextual) {
      aoAdicionarPosTextual(adicionarPosTextual.dataset.adicionarPosTextual);
      return;
    }
    const tipoReferencia = alvo.closest<HTMLElement>('[data-referencia-tipo]');
    if (tipoReferencia) {
      const b = estado.blocoPorId(estado.selecao);
      const modo = tipoReferencia.dataset.referenciaTipo;
      if (!b || b.tipo !== TIPO_BLOCO.REFERENCIA
          || !(modo === 'bibtex' || TIPOS_REFERENCIA.some(t => t.id === modo))) return;
      estado.checkpoint();
      estado.updateDados(b.id, 'modoReferencia', modo);
      estado.salvar();
      redesenhar({ inspetor: true });
      return;
    }
    // A volta é do app (ele é quem guarda a célula escolhida); ele redesenha.
    if (alvo.closest('[data-voltar-prancha]')) { aoVoltarParaPrancha(); return; }
    const botaoAbstract = alvo.closest<HTMLButtonElement>('[data-gerar-abstract]');
    if (botaoAbstract) {
      const b = estado.blocoPorId(estado.selecao);
      if (!b || (b.tipo !== TIPO_BLOCO.PRETEXTUAIS_ITA && b.tipo !== TIPO_BLOCO.PRETEXTUAIS_UNIP)) return;
      const perfilTraducao = b.tipo === TIPO_BLOCO.PRETEXTUAIS_UNIP ? 'tcc-unip' : 'tg-ita';
      const id = b.id;
      const resumo = String(b.dados.resumo ?? '').trim();
      const palavrasChave = String(b.dados.palavrasChave ?? '').trim();
      const status = elInspetor.querySelector('[data-traducao-status]');
      if (!podeGerarAbstract({ ...b.dados, resumo, palavrasChave })) return;
      botaoAbstract.dataset.busy = 'true';
      botaoAbstract.disabled = true;
      if (status) status.textContent = 'Preparando o modelo local e traduzindo… Na primeira vez, o download pode demorar.';
      registrarDiagnostico({ modulo: 'traducao-resumo', etapa: 'inicio', perfil: perfilTraducao, motor: 'bergamot', caracteres: resumo.length + palavrasChave.length });
      const inicioTraducao = performance.now();
      gerarAbstract({
        resumo,
        abstract: b.dados.abstract,
        palavrasChave,
        keywords: b.dados.keywords,
        getDados: () => estado.blocoPorId(id)?.dados ?? {},
        traduzir: (texto) => traduzirResumoLocal(texto, {
          progresso: (() => {
            let ultimoPct = -2, ultimoToque = 0;
            return (evento) => {
              if (!status?.isConnected) return;
              if (evento.status === 'download') {
                const baixados = evento.baixados ?? 0;
                const total = evento.total ?? 0;
                const pct = total
                  ? Math.min(100, Math.round(100 * baixados / total)) : -1;
                // Os chunks chegam dezenas de vezes por segundo; a barra só
                // redesenha quando o percentual muda (ou a cada 150 ms).
                const agora = performance.now();
                if (pct === ultimoPct && agora - ultimoToque < 150) return;
                ultimoPct = pct; ultimoToque = agora;
                const mb = baixados
                  ? ` ${(baixados / 1048576).toFixed(1)} de ${(total / 1048576).toFixed(0)} MB` : '';
                status.innerHTML = 'Baixando o modelo local de tradução…'
                  + `<span class="traducao-progresso${pct < 0 ? ' indeterminado' : ''}" role="progressbar" aria-valuemin="0" aria-valuemax="100"${pct >= 0 ? ` aria-valuenow="${pct}"` : ''}><i${pct >= 0 ? ` style="width:${pct}%"` : ''}></i></span>`
                  + `<span class="traducao-progresso-num">${pct >= 0 ? pct + '%' : ''}${mb}</span>`;
              } else {
                ultimoPct = -2;
                status.innerHTML = 'Traduzindo neste navegador…'
                  + '<span class="traducao-progresso indeterminado" role="progressbar"><i></i></span>'
                  + '<span class="traducao-progresso-num">O resultado precisará de revisão humana.</span>';
              }
            };
          })(),
        }),
        gravar(texto, keywordsTraduzidas) {
          estado.checkpoint();
          if (texto) estado.updateDados(id, 'abstract', texto);
          if (keywordsTraduzidas) estado.updateDados(id, 'keywords', keywordsTraduzidas);
          registrarDiagnostico({ modulo: 'traducao-resumo', etapa: 'concluida', perfil: perfilTraducao, motor: 'bergamot', caracteres: texto.length + keywordsTraduzidas.length, duracaoMs: Math.round(performance.now() - inicioTraducao) });
          redesenhar({ inspetor: true });
        },
      }).then((resultado) => {
        if (resultado.gerado) return;
        const mensagem = resultado.motivo === 'resumo-alterado'
          ? 'O Resumo mudou durante a tradução. Gere novamente para usar a versão atual.'
          : resultado.motivo === 'palavras-chave-alteradas'
            ? 'As palavras-chave mudaram durante a tradução. Gere novamente para usar a versão atual.'
            : resultado.motivo === 'abstract-preenchido'
              ? 'O Abstract foi preenchido durante a tradução; o seu texto foi preservado.'
              : resultado.motivo === 'keywords-preenchidos'
                ? 'As Keywords foram preenchidas durante a tradução; o seu texto foi preservado.'
                : 'A tradução não retornou texto. Tente novamente.';
        registrarDiagnostico({ modulo: 'traducao-resumo', etapa: 'nao-aplicada', perfil: perfilTraducao, motivo: resultado.motivo });
        if (status?.isConnected) status.textContent = mensagem;
        if (botaoAbstract.isConnected) {
          delete botaoAbstract.dataset.busy;
          botaoAbstract.disabled = !podeGerarAbstract({
            resumo: estado.blocoPorId(id)?.dados.resumo,
            palavrasChave: estado.blocoPorId(id)?.dados.palavrasChave,
          });
        }
      }).catch((erro) => {
        registrarDiagnostico({ modulo: 'traducao-resumo', etapa: 'falha-modelo', perfil: perfilTraducao, motor: 'bergamot', erro: String(erro?.message || erro).slice(0, 240) });
        if (status?.isConnected) status.textContent = 'Não foi possível carregar o tradutor. Verifique a conexão e tente novamente.';
        if (botaoAbstract.isConnected) {
          delete botaoAbstract.dataset.busy;
          botaoAbstract.disabled = !podeGerarAbstract({
            resumo: estado.blocoPorId(id)?.dados.resumo,
            palavrasChave: estado.blocoPorId(id)?.dados.palavrasChave,
          });
        }
      });
      return;
    }
    // Modelo da prancha/folha: troca o mockup e REPAGINA (a folha muda de desenho).
    const btnModelo = alvo.closest<HTMLButtonElement>('button[data-modelo]');
    if (btnModelo) {
      const bloco = estado.blocoPorId(estado.selecao);
      if (!bloco) return;
      const escolhido = btnModelo.dataset.modelo;
      if (bloco.tipo === TIPO_BLOCO.PRANCHA) {
        if (modeloPorId(bloco.dados.modelo).id === escolhido) return;
        estado.checkpoint();
        estado.updateDados(bloco.id, 'modelo', escolhido);
        redesenhar({ inspetor: true });
        return;
      }
      if (bloco.tipo === TIPO_BLOCO.FOLHA) {
        if (!escolhido || !MODELOS_FOLHA.some((m) => m.id === escolhido)) return;
        if (modeloDaFolha(bloco.dados.modelo).id === escolhido) return;
        estado.checkpoint();
        estado.updateDados(bloco.id, 'modelo', escolhido);
        redesenhar({ inspetor: true });
        return;
      }
      return;
    }
    // Figura da equação: gerar, trocar ou remover.
    const acaoFigura = acaoDoEvento(e);
    if (acaoFigura) {
      const b = alvoDaFigura();
      if (b) aplicarAcaoDeFigura(b, acaoFigura);
      return;
    }
    const atalho = alvo.closest<HTMLButtonElement>('button[data-ins-acao]');
    if (atalho) {
      const acao = ACOES_INLINE.find((item) => item.id === atalho.dataset.insAcao);
      const selecao = window.getSelection();
      const range = selecao?.rangeCount ? selecao.getRangeAt(0) : null;
      const inicio = range
        ? range.startContainer instanceof Element
          ? range.startContainer : range.startContainer.parentElement
        : null;
      const campo = inicio?.closest<HTMLElement>('[data-campo][contenteditable="true"]');
      if (!acao || !selecao || !range || !campo || !paginas.contains(campo) || campo.dataset.id !== estado.selecao
          || !campo.contains(range.endContainer) || campo.hasAttribute(DATA_ATTR.TEX)) return;

      const prefixo = document.createTextNode(acao.prefixo);
      const sufixo = document.createTextNode(acao.sufixo);
      const conteudo = range.collapsed ? document.createTextNode(acao.exemplo) : range.extractContents();
      const trecho = document.createDocumentFragment();
      trecho.append(prefixo, conteudo, sufixo);
      range.insertNode(trecho);
      const novaSelecao = document.createRange();
      novaSelecao.setStartAfter(prefixo);
      novaSelecao.setEndBefore(sufixo);
      selecao.removeAllRanges();
      selecao.addRange(novaSelecao);
      campo.focus({ preventScroll: true });
      campo.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }
    const tikz = alvo.closest<HTMLElement>('[data-tikz]');
    if (tikz) {
      const b = estado.blocoPorId(estado.selecao);
      const campo = tikz.dataset.tikz;
      if (!b || !campo) return;
      const campoCodigo = campo.replace(/[^.]+$/, 'tikz');
      abrirEditorTikz({
        codigo: String(estado.lerDados(b, campoCodigo) || ''),
        inserir: async (arquivo, codigo) => {
          if (!estado.blocoPorId(b.id)) throw new Error('A figura foi removida do documento.');
          const input = document.createElement('input');
          input.type = 'file';
          const arquivos = new DataTransfer();
          arquivos.items.add(arquivo);
          input.files = arquivos.files;
          await aoEscolherImagem(b.id, campo, input, true);
          estado.updateDados(b.id, campoCodigo, codigo);
          estado.salvar();
          redesenhar({ inspetor: true });
        },
      });
      return;
    }
    const escolher = alvo.closest<HTMLElement>('[data-upload-select]');
    if (escolher) {
      elInspetor.querySelector<HTMLElement>(`[data-upload-key="${escolher.dataset.uploadSelect}"]`)?.click();
      return;
    }
    const btn = alvo.closest<HTMLButtonElement>('button[data-coluna]');
    if (!btn || usaUmaColuna()) return;
    const b = estado.blocoPorId(estado.selecao);
    if (!b) return;
    estado.setColuna(b.id, btn.dataset.coluna);
    redesenhar({ inspetor: true });
  });

  elInspetor.addEventListener('change', (e: Event) => {
    const alvo = e.target instanceof Element ? e.target : null;
    if (!alvo) return;
    if (alvo instanceof HTMLSelectElement && alvo.hasAttribute('data-nota-bloco')) {
      const b = estado.blocoPorId(estado.selecao);
      if (!b || b.tipo !== TIPO_BLOCO.NOTA_LATERAL) return;
      estado.checkpoint();
      estado.updateDados(b.id, 'blocoLateral', alvo.value);
      estado.salvar();
      redesenhar({ inspetor: true });
      return;
    }
    const controleGrafico = alvo.closest<HTMLElement>('[data-grafico-config]');
    if (controleGrafico) {
      const bloco = estado.blocoPorId(estado.selecao);
      const path = controleGrafico.dataset.graficoPath;
      const chave = controleGrafico.dataset.graficoConfig;
      if (!bloco || !path || !chave) return;
      const atual = (estado.lerDados(bloco, path) as Record<string, unknown> | undefined)
        || { tipo: 'contour_map', altura: 60, opcoes: {} };
      const proximo = structuredClone(atual);
      if (chave === 'tipo') proximo.tipo = TIPOS_DE_FIGURA.includes((alvo as HTMLSelectElement).value)
        ? (alvo as HTMLSelectElement).value : 'contour_map';
      else if (chave === 'altura') proximo.altura = Math.max(20, Math.min(160, Number((alvo as HTMLInputElement).value) || 60));
      else {
        const opcoes = (proximo.opcoes && typeof proximo.opcoes === 'object' ? proximo.opcoes : {}) as Record<string, unknown>;
        opcoes[chave] = alvo instanceof HTMLInputElement && alvo.type === 'checkbox' ? alvo.checked : (alvo as HTMLSelectElement).value;
        proximo.opcoes = opcoes;
      }
      estado.checkpoint();
      estado.updateDados(bloco.id, path, proximo);
      agendar();
      return;
    }
    const cidadeUnip = alvo.closest<HTMLSelectElement>('[data-unip-cidade-select]');
    if (cidadeUnip) {
      const bloco = estado.blocoPorId(estado.selecao);
      if (bloco && String(bloco.dados.cidade ?? '') !== cidadeUnip.value) aoEditarCampo(e);
      return;
    }
    const catalogo = alvo.closest<HTMLSelectElement>('select[data-catalogo-campo]');
    if (catalogo) {
      const bloco = estado.blocoPorId(estado.selecao);
      const chave = catalogo.dataset.key;
      // O input normalmente já gravou a escolha. Aceita change sozinho sem
      // duplicar gravação e agendamento quando os dois eventos chegam.
      if (bloco && chave && String(bloco.dados[chave] ?? '') !== catalogo.value) aoEditarCampo(e);
      return;
    }
    const grauUnip = alvo.closest<HTMLSelectElement>('[data-unip-grau-select]');
    if (grauUnip) {
      const outro = grauUnip.value === 'outro';
      const campoOutro = elInspetor.querySelector<HTMLElement>('.unip-grau-personalizado');
      if (campoOutro) campoOutro.hidden = !outro;
      const bloco = estado.blocoPorId(estado.selecao);
      if (bloco) {
        estado.updateDados(bloco.id, 'grauGraduacao', grauUnip.value);
        agendar();
      }
      if (outro) campoOutro?.querySelector('input')?.focus();
      return;
    }
    const cursoUnip = alvo.closest<HTMLSelectElement>('[data-unip-curso-select]');
    if (cursoUnip) {
      const outro = cursoUnip.value === '__outro__';
      const campoOutro = elInspetor.querySelector<HTMLElement>('.unip-curso-personalizado');
      if (campoOutro) campoOutro.hidden = !outro;
      if (outro) {
        campoOutro?.querySelector('input')?.focus();
        return;
      }
      const bloco = estado.blocoPorId(estado.selecao);
      if (bloco) {
        estado.updateDados(bloco.id, 'curso', cursoUnip.value);
        agendar();
      }
      return;
    }
    if (alvo.closest('[data-referencia-autoria]')) {
      estado.checkpoint();
      editarReferenciaGuiada(e);
      return;
    }
    // Altura do quadro da figura: aplica na hora (é ajuste de desenho, não
    // escolha de conteúdo).
    const acaoFigura = acaoDoEvento(e);
    if (acaoFigura) {
      const b = alvoDaFigura();
      if (b) aplicarAcaoDeFigura(b, acaoFigura);
      return;
    }
    const input = alvo.closest<HTMLInputElement>('[data-upload-key]');
    if (input?.dataset.uploadKey && estado.selecao) aoEscolherImagem(estado.selecao, input.dataset.uploadKey, input);
    if (alvo.closest('[data-key]')) aoEditarCampo(e);
  });

  // A equação (ou a figura dela) pode ter sido mexida no painel flutuante: as
  // opções — e o botão — são outros. Refaz só a caixa, sem tocar no resto do
  // inspetor (o cursor pode estar num campo).
  aoMudarEquacao(() => {
    const b = alvoDaFigura();
    if (!b) return;
    repintarCaixaDaFigura();
    const latex = String(b.dados.latex ?? '').trim();
    if (cargasDaFigura.get(b.id)?.latex === latex) return;
    cargasDaFigura.delete(b.id);
    buscarFigurasDaEquacao(b);
  });

  return { desenhar };
}
