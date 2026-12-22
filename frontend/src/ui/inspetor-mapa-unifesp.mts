// filepath: web/src/ui/inspetor-mapa-unifesp.mts
// Mapa das páginas da Tese UNIFESP (bloco `pretextuais-unifesp`).
import { esc } from '../esc.ts';
import { analisarResumos } from '../analise/resumo.mts';
import {
  revisarSiglas, siglasARevisar, conflitosPendentes,
  type DadosSiglas, type DadosSimbolos,
} from '../analise/siglas-revisao.mts';
import { entradasListasIta, temCoorientadorAtivo } from '../perfis/pretextuais-ita.mts';
import {
  itensDaListaCombinada, listaAbreviaturasAtiva, listaFigurasTabelasAtiva,
} from '../perfis/pretextuais-tese-unifesp.mts';
import { catalogoDeCurso, itensVisiveis, valorDoFiltro } from '../perfis/cursos.mts';
import type { BlocoInspetor } from './inspetor-campos.mts';
import type { ContextoDosPretextuais } from './inspetor-pretextuais.mts';
import type { MapaDoPerfil } from './inspetor-mapas.mts';
import { linhaDePagina, selo, linhaProp } from './inspetor-mapa.mts';

const ROTULOS: Record<string, string> = { cidade: 'Cidade', unidade: 'Unidade', programa: 'Programa' };
const ROTULO_ARIA: Record<string, string> = {
  cidade: 'Cidade do campus', unidade: 'Unidade ou escola', programa: 'Programa de pós-graduação',
};

/** O menu de um catálogo (cidade/unidade/programa), com a cascata e o valor atual preservados. */
function menuDeCatalogo(b: BlocoInspetor, campo: string): string {
  const catalogo = catalogoDeCurso('tese-unifesp', campo);
  if (!catalogo) {
    return `<input type="text" class="campo" data-key="${campo}" value="${esc(String(b.dados[campo] ?? ''))}" aria-label="${ROTULO_ARIA[campo]}">`;
  }
  const atual = String(b.dados[campo] ?? '').trim();
  const visiveis = itensVisiveis(catalogo, valorDoFiltro(catalogo, b.dados));
  const personalizado = atual && !visiveis.includes(atual)
    ? `<option value="${esc(atual)}" selected>${catalogo.itens.includes(atual) ? esc(atual) : `Personalizado: ${esc(atual)}`}</option>`
    : '';
  const opcoes = visiveis.map((i) => `<option value="${esc(i)}" title="${esc(i)}"${i === atual ? ' selected' : ''}>${esc(i)}</option>`).join('');
  return `<select id="pretextual-${campo}-select" data-key="${campo}" data-catalogo-campo="${campo}" title="${esc(catalogo.titulo)}" aria-label="${ROTULO_ARIA[campo]}">`
    + `<option value=""${atual ? '' : ' selected'}>— Selecione —</option>${personalizado}${opcoes}</select>`;
}

/** O inspetor da Tese UNIFESP no formato "Mapa das páginas", na ordem de impressão (norma 4.1). */
export function htmlMapaDasPaginasUnifesp(b: BlocoInspetor, contexto: ContextoDosPretextuais): string {
  const { blocos, numeros, destaques } = contexto;
  const destacado = destaques === 'todos';
  const temCoorientador = temCoorientadorAtivo(b.dados);
  const interruptor = (chave: string, ligado: boolean, rotulo: string): string => (
    `<label class="pm-sw"><input type="checkbox" data-key="${chave}"${ligado ? ' checked' : ''} aria-label="${esc(rotulo)}"><span></span></label>`
  );

  let html = '<div class="pm-mapa"><div class="pm-props">'
    + linhaProp(ROTULOS.cidade, menuDeCatalogo(b, 'cidade'))
    + linhaProp(ROTULOS.unidade, menuDeCatalogo(b, 'unidade'))
    + linhaProp(ROTULOS.programa, menuDeCatalogo(b, 'programa'))
    + linhaProp('Coorientação',
      `<span class="pm-estado">${temCoorientador ? 'Incluída' : 'Nenhuma'}</span>${interruptor('temCoorientador', temCoorientador, 'Incluir coorientador(a)')}`)
    + linhaProp('Impressão',
      `<span class="pm-estado" title="Cada elemento pré-textual e cada seção primária passa a começar no anverso, com a folha em branco que faltar.">Frente e verso</span>${interruptor('frenteVerso', b.dados.frenteVerso === true, 'Frente e verso (anverso)')}`)
    + '</div>';

  // ---- Páginas, na ordem em que saem (a de `gerarPaginasPretextuaisTeseUnifesp`) ----
  const resumos = analisarResumos([b]);
  const seloResumo = (idioma: 'resumo' | 'abstract'): string => {
    const r = resumos.find((x) => x.idioma === idioma);
    if (!r) return '';
    return ` ${selo(r.status === 'dentro' ? 'ok' : 'aviso', r.status === 'vazio' ? 'vazio' : `${r.palavras} palavras`)}`;
  };
  const listas = entradasListasIta({ blocks: blocos, dados: b.dados, numeros: numeros() });
  const figuras = listaFigurasTabelasAtiva(b.dados, 'temListaFiguras', listas.listaFiguras.length);
  const tabelas = listaFigurasTabelasAtiva(b.dados, 'temListaTabelas', listas.listaTabelas.length);
  const abreviaturas = listaAbreviaturasAtiva(b.dados, itensDaListaCombinada(blocos, b.dados).length);
  const nSiglas = siglasARevisar(revisarSiglas(blocos, b.dados as DadosSiglas)).length;
  const nSimbolos = conflitosPendentes(blocos, b.dados as DadosSimbolos).length;
  const seloAbrir = (qual: 'siglas' | 'simbolos', texto: string): string => (
    ` <button type="button" class="pm-selo pm-selo-aviso pm-selo-abrir" data-abrir-subtela="${qual}">${esc(texto)}</button>`
  );
  const seloListas = abreviaturas
    ? (nSiglas > 0 ? seloAbrir('siglas', `${nSiglas} a revisar`) : '')
      + (nSimbolos > 0 ? seloAbrir('simbolos', `${nSimbolos} a confirmar`) : '')
    : '';
  const norma15 = 'A norma 4.1.15 pede a lista quando houver cinco ou mais; sem escolha sua, segue a contagem automática.';

  const paginas: string[] = [
    linhaDePagina({ id: 'capa', nome: 'Capa' }),
    linhaDePagina({ id: 'rosto', nome: 'Folha de rosto' }),
    linhaDePagina({ id: 'ficha', nome: 'Ficha catalográfica', legenda: 'no verso da folha de rosto' }),
    linhaDePagina({ id: 'errata', nome: 'Errata', chave: 'temErrata', ligada: b.dados.temErrata === true }),
    linhaDePagina({ id: 'folha-de-identificacao', nome: 'Folha de identificação' }),
    linhaDePagina({ id: 'aprovacao', nome: 'Folha de aprovação' }),
    linhaDePagina({ id: 'dedicatoria', nome: 'Dedicatória', chave: 'temDedicatoria', ligada: b.dados.temDedicatoria === true }),
    linhaDePagina({ id: 'agradecimentos', nome: 'Agradecimentos', chave: 'temAgradecimentos', ligada: b.dados.temAgradecimentos === true }),
    linhaDePagina({
      id: 'declaracao-ia', nome: 'Declaração de uso de IA', legenda: 'obrigatória (norma 4.1.10); traz a declaração de uso e a negativa',
      chave: 'temDeclaracaoIA', ligada: b.dados.temDeclaracaoIA !== false,
    }),
    linhaDePagina({ id: 'epigrafe', nome: 'Epígrafe', chave: 'temEpigrafe', ligada: b.dados.temEpigrafe === true }),
    linhaDePagina({ id: 'resumo', nome: 'Resumo estruturado', extra: seloResumo('resumo') }),
    linhaDePagina({ id: 'abstract', nome: 'Abstract estruturado', extra: seloResumo('abstract') }),
    linhaDePagina({ id: 'sumario', nome: 'Sumário' }),
    linhaDePagina({ id: 'lista-de-figuras', nome: 'Lista de figuras', legenda: esc(norma15), chave: 'temListaFiguras', ligada: figuras }),
    linhaDePagina({ id: 'lista-de-tabelas', nome: 'Lista de tabelas', legenda: esc(norma15), chave: 'temListaTabelas', ligada: tabelas }),
    linhaDePagina({
      id: 'lista-de-abreviaturas', nome: 'Lista de abreviaturas, siglas e símbolos', extra: seloListas,
      chave: 'temAbreviaturas', ligada: abreviaturas, subtela: 'siglas',
    }),
  ];

  html += '<div class="pm-grupo">Páginas, na ordem em que saem</div>'
    + `<div class="pm-paginas">${paginas.join('')}</div>`;

  html += '<div class="pm-rodape">'
    + `<button type="button" class="pm-link" data-pretextual-destacar aria-pressed="${destacado}">${destacado ? 'Ocultar realce adicional' : 'Realçar campos editáveis'}</button>`
    + '<button type="button" class="pm-link pm-perigo" data-pretextual-remover>Remover páginas pré-textuais</button>'
    + '</div></div>';
  return html;
}

export const mapaUnifesp: MapaDoPerfil = {
  perfis: ['tese-unifesp'],
  ativo: true,
  html: htmlMapaDasPaginasUnifesp,
};
