// filepath: web/src/ui/inspetor-mapa-ita.mts
// Mapa das páginas do TG/Tese ITA (bloco `pretextuais-ita`).
import { esc } from '../esc.ts';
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
import { catalogoDeCurso } from '../perfis/cursos.mts';
import type { BlocoInspetor } from './inspetor-campos.mts';
import type { ContextoDosPretextuais } from './inspetor-pretextuais.mts';
import type { MapaDoPerfil } from './inspetor-mapas.mts';
import { linhaDePagina, selo, chaveTem, linhaProp, menuDeOrientacao } from './inspetor-mapa.mts';

/** O inspetor do TG/Tese ITA no formato "Mapa das páginas": propriedades + a lista das folhas na ordem de impressão. */
export function htmlMapaDasPaginasIta(b: BlocoInspetor, contexto: ContextoDosPretextuais): string {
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

export const mapaIta: MapaDoPerfil = {
  perfis: ['tg-ita', 'tese-ita'],
  ativo: true,
  html: htmlMapaDasPaginasIta,
};
