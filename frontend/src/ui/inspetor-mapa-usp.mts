// filepath: web/src/ui/inspetor-mapa-usp.mts
// Mapa das páginas da USP IFSC (bloco `pretextuais-usp-ifsc`; perfis `usp-ifsc` e `usp-ifsc-en`).
import { esc } from '../esc.ts';
import { analisarResumos } from '../analise/resumo.mts';
import {
  revisarSiglas, siglasARevisar, conflitosPendentes,
  type DadosSiglas, type DadosSimbolos,
} from '../analise/siglas-revisao.mts';
import { listaOpcionalAtiva, entradasListasIta } from '../perfis/pretextuais-ita.mts';
import { catalogosDoPerfil } from '../perfis/cursos.mts';
import { opcoesDoCatalogo } from './inspetor-catalogos.mts';
import type { BlocoInspetor } from './inspetor-campos.mts';
import type { ContextoDosPretextuais } from './inspetor-pretextuais.mts';
import type { MapaDoPerfil } from './inspetor-mapas.mts';
import { linhaDePagina, selo, linhaProp } from './inspetor-mapa.mts';

/** Rótulos dos catálogos no painel (o painel é sempre em português, mesmo no `usp-ifsc-en`). */
const ROTULO_DO_CATALOGO: Record<string, string> = {
  curso: 'Curso',
  programa: 'Programa',
  area: 'Área de concentração',
  opcao: 'Opção',
  unidade: 'Unidade',
};

const interruptor = (chave: string, ligado: boolean, rotulo: string): string => (
  `<label class="pm-sw"><input type="checkbox" data-key="${chave}"${ligado ? ' checked' : ''} aria-label="${esc(rotulo)}"><span></span></label>`
);

/** Menu de gênero da orientação: o nome sai como digitado na folha; o gênero escolhe "Orientador(a):". */
function menuDeGenero(b: BlocoInspetor, chave: 'orientadorGenero' | 'coorientadorGenero', nome: string): string {
  const fem = b.dados[chave] === 'feminino';
  return `<select id="${chave}" data-key="${chave}" aria-label="${nome}: gênero">`
    + `<option value="masculino"${fem ? '' : ' selected'}>${nome}</option>`
    + `<option value="feminino"${fem ? ' selected' : ''}>${nome}a</option>`
    + '</select>';
}

/** O inspetor da USP IFSC no formato "Mapa das páginas": propriedades + folhas na ordem de impressão. */
export function htmlMapaDasPaginasUsp(b: BlocoInspetor, contexto: ContextoDosPretextuais): string {
  const { blocos, numeros, destaques, perfilDocumento } = contexto;
  const destacado = destaques === 'todos';
  const ingles = perfilDocumento === 'usp-ifsc-en';
  const temCoorientador = b.dados.temCoorientador === true;

  // Catálogos do perfil (área, opção, unidade…): MESMOS atributos do seletor genérico.
  let propriedades = '';
  for (const { campo, catalogo } of catalogosDoPerfil(perfilDocumento)) {
    const atual = String(b.dados?.[campo] ?? '').trim();
    const filtro = catalogo.filtro ? b.dados?.[catalogo.filtro.campo] : '';
    const rotulo = ROTULO_DO_CATALOGO[campo] ?? campo;
    propriedades += linhaProp(rotulo,
      `<select id="catalogo-${esc(campo)}" data-key="${esc(campo)}" data-catalogo-campo="${esc(campo)}" aria-label="${esc(rotulo)}" title="${esc(catalogo.titulo)}">`
      + `${opcoesDoCatalogo(catalogo, atual, filtro)}</select>`);
  }
  propriedades += linhaProp('Orientação', menuDeGenero(b, 'orientadorGenero', 'Orientador'))
    + linhaProp('Coorientação',
      (temCoorientador ? menuDeGenero(b, 'coorientadorGenero', 'Coorientador') : '<span class="pm-estado">Nenhuma</span>')
      + interruptor('temCoorientador', temCoorientador, 'Incluir coorientador(a)'))
    + linhaProp('Impressão',
      `<span class="pm-estado" title="Cada elemento pré-textual e cada seção primária passa a começar no anverso, com a folha em branco que faltar.">Frente e verso</span>${interruptor('frenteVerso', b.dados.frenteVerso !== false, 'Frente e verso (anverso)')}`);

  // ---- Páginas, na ordem de `gerarPaginasPretextuaisUspIfsc` ----
  // As siglas desta USP moram em `abreviaturas` (o `siglas` é o nome do ITA).
  const dadosDasListas = { ...b.dados, siglas: b.dados.abreviaturas ?? b.dados.siglas };
  const listas = entradasListasIta({ blocks: blocos, dados: dadosDasListas, numeros: numeros() });
  const resumos = analisarResumos([b]);
  const seloResumo = (idioma: 'resumo' | 'abstract'): string => {
    const r = resumos.find((x) => x.idioma === idioma);
    if (!r) return '';
    return ` ${selo(r.status === 'dentro' ? 'ok' : 'aviso', r.status === 'vazio' ? 'vazio' : `${r.palavras} palavras`)}`;
  };
  const nSiglas = siglasARevisar(revisarSiglas(blocos, dadosDasListas as DadosSiglas)).length;
  const nSimbolos = conflitosPendentes(blocos, b.dados as DadosSimbolos).length;
  const seloAbrir = (qual: 'siglas' | 'simbolos', texto: string): string => (
    ` <button type="button" class="pm-selo pm-selo-aviso pm-selo-abrir" data-abrir-subtela="${qual}">${esc(texto)}</button>`
  );
  const opcional = (id: string, nome: string, chave: string): string => linhaDePagina({
    id, nome, chave, ligada: b.dados[chave] === true,
  });
  const lista = (id: string, nome: string, chave: string, entradas: string[], subtela?: 'siglas' | 'simbolos'): string => {
    const ligada = listaOpcionalAtiva(b.dados, chave.slice(3, 4).toLowerCase() + chave.slice(4), entradas);
    const pendentes = subtela === 'siglas' ? nSiglas : subtela === 'simbolos' ? nSimbolos : 0;
    const extra = subtela && ligada && pendentes > 0
      ? seloAbrir(subtela, `${pendentes} ${subtela === 'siglas' ? 'a revisar' : 'a confirmar'}`) : '';
    return linhaDePagina({ id, nome, extra, chave, ligada, subtela });
  };
  const resumo = linhaDePagina({ id: 'resumo', nome: 'Resumo', extra: seloResumo('resumo') });
  const abstract = linhaDePagina({ id: 'abstract', nome: 'Abstract', extra: seloResumo('abstract') });

  const paginas: string[] = [
    linhaDePagina({ id: 'capa', nome: 'Capa' }),
    linhaDePagina({ id: 'rosto', nome: 'Folha de rosto' }),
    linhaDePagina({ id: 'ficha', nome: 'Ficha catalográfica' }),
    opcional('errata', 'Errata', 'temErrata'),
    linhaDePagina({ id: 'aprovacao', nome: 'Folha de aprovação' }),
    opcional('dedicatoria', 'Dedicatória', 'temDedicatoria'),
    opcional('agradecimentos', 'Agradecimentos', 'temAgradecimentos'),
    opcional('epigrafe', 'Epígrafe', 'temEpigrafe'),
    // No perfil em inglês o abstract precede o resumo (o pacote USPSC manda).
    ...(ingles ? [abstract, resumo] : [resumo, abstract]),
    lista('lista-figuras', 'Lista de figuras', 'temListaFiguras', listas.listaFiguras),
    lista('lista-tabelas', 'Lista de tabelas', 'temListaTabelas', listas.listaTabelas),
    lista('lista-siglas', 'Lista de abreviaturas e siglas', 'temAbreviaturas', listas.listaSiglas, 'siglas'),
    lista('lista-simbolos', 'Lista de símbolos', 'temSimbolos', listas.listaSimbolos, 'simbolos'),
    linhaDePagina({ id: 'sumario', nome: 'Sumário' }),
  ];

  let html = `<div class="pm-mapa"><div class="pm-props">${propriedades}</div>`
    + '<div class="pm-grupo">Páginas, na ordem em que saem</div>'
    + `<div class="pm-paginas">${paginas.join('')}</div>`;

  // ---- Depois do texto ----
  html += '<div class="pm-grupo">Depois do texto'
    + '<span class="pm-grupo-acoes"><button type="button" class="pm-link" data-adicionar-pos-textual="apendice">+ Apêndice</button>'
    + '<button type="button" class="pm-link" data-adicionar-pos-textual="anexo">+ Anexo</button></span></div>'
    + `<div class="pm-paginas">${[
      opcional('apendice', 'Apêndices', 'temApendice'),
      opcional('anexo', 'Anexos', 'temAnexo'),
    ].join('')}</div>`;

  // ---- Rodapé discreto ----
  html += '<div class="pm-rodape">'
    + `<button type="button" class="pm-link" data-pretextual-destacar aria-pressed="${destacado}">${destacado ? 'Ocultar realce adicional' : 'Realçar campos editáveis'}</button>`
    + '<button type="button" class="pm-link pm-perigo" data-pretextual-remover>Remover páginas pré-textuais</button>'
    + '</div></div>';
  return html;
}

export const mapaUsp: MapaDoPerfil = {
  perfis: ['usp-ifsc', 'usp-ifsc-en'],
  ativo: true,
  html: htmlMapaDasPaginasUsp,
};
