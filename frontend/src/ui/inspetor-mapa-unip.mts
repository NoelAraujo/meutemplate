// filepath: web/src/ui/inspetor-mapa-unip.mts
// Mapa das páginas da UNIP (bloco `pretextuais-unip`): propriedades + folhas na
// ordem real de `gerarPaginasPretextuaisUnip`. Preserva os atributos que o
// inspetor.ts usa (cascata cidade/curso, curso personalizado, grau, impressão).
import { esc } from '../esc.ts';
import { podeGerarAbstract } from '../perfis/traducao-resumo.mts';
import { analisarResumos } from '../analise/resumo.mts';
import {
  revisarSiglas, siglasARevisar, conflitosPendentes,
  type DadosSiglas, type DadosSimbolos,
} from '../analise/siglas-revisao.mts';
import { temCoorientadorAtivo } from '../perfis/pretextuais-ita.mts';
import type { BlocoInspetor } from './inspetor-campos.mts';
import { catalogoCursoUnip, catalogoCidadeUnip, itensDoCursoUnip, opcoesUnip } from './inspetor-catalogos.mts';
import type { ContextoDosPretextuais } from './inspetor-pretextuais.mts';
import type { MapaDoPerfil } from './inspetor-mapas.mts';
import { linhaDePagina, selo, linhaProp, menuDeOrientacao } from './inspetor-mapa.mts';

export function htmlMapaDasPaginasUnip(b: BlocoInspetor, contexto: ContextoDosPretextuais): string {
  const { blocos, destaques } = contexto;
  const destacado = destaques === 'todos';
  const d = b.dados;

  const cursoAtual = String(d.curso || '').trim();
  const cursoConhecido = itensDoCursoUnip.includes(cursoAtual);
  const cidadeAtual = String(d.cidade || '').trim();
  const outroSelecionado = !cursoConhecido && Boolean(cursoAtual);
  const grau = String(d.grauGraduacao || '');
  const opGrau = (v: string, r: string): string => `<option value="${v}"${grau === v ? ' selected' : ''}>${r}</option>`;
  const frenteVerso = d.frenteVerso !== false;
  const temCoorientador = temCoorientadorAtivo(d);
  const interruptor = (chave: string, ligado: boolean, rotulo: string): string => (
    `<label class="pm-sw"><input type="checkbox" data-key="${chave}"${ligado ? ' checked' : ''} aria-label="${esc(rotulo)}"><span></span></label>`
  );

  let html = '<div class="pm-mapa"><div class="pm-props">'
    + linhaProp('Cidade',
      '<select id="unip-cidade-select" data-key="cidade" data-unip-cidade-select aria-label="Cidade ou localidade">'
      + `${opcoesUnip(catalogoCidadeUnip, cidadeAtual)}</select>`)
    + linhaProp('Curso',
      '<select id="unip-curso-select" data-unip-curso-select aria-label="Curso de graduação">'
      + `${opcoesUnip(catalogoCursoUnip, cursoConhecido ? cursoAtual : '', cidadeAtual)}`
      + `<option value="__outro__"${outroSelecionado ? ' selected' : ''}>Outro curso…</option></select>`
      + `<div class="unip-curso-personalizado"${outroSelecionado ? '' : ' hidden'}>`
      + `<input id="unip-curso-personalizado" type="text" data-key="curso" value="${esc(outroSelecionado ? cursoAtual : '')}" placeholder="Nome do curso" aria-label="Nome do curso"></div>`)
    + linhaProp('Título',
      '<select id="unip-grau-select" data-unip-grau-select aria-label="Título de graduação">'
      + `<option value=""${!grau ? ' selected' : ''}>Conforme o modelo UNIP</option>`
      + opGrau('bacharelado', 'Bacharel') + opGrau('licenciatura', 'Licenciado')
      + opGrau('tecnologia', 'Tecnólogo') + opGrau('outro', 'Outro título…') + '</select>'
      + `<div class="unip-grau-personalizado"${grau === 'outro' ? '' : ' hidden'}>`
      + `<input id="unip-titulo-graduacao" type="text" data-key="tituloGraduacao" value="${esc(d.tituloGraduacao || '')}" placeholder="Ex.: Engenheiro" aria-label="Título"></div>`)
    + linhaProp('Orientação', menuDeOrientacao(d, 'orientador'))
    + linhaProp('Coorientação',
      (temCoorientador ? menuDeOrientacao(d, 'coorientador') : '<span class="pm-estado">Nenhuma</span>')
      + interruptor('temCoorientador', temCoorientador, 'Incluir coorientador(a)'))
    + linhaProp('Impressão',
      '<select id="unip-impressao-select" data-key="frenteVerso" data-booleano aria-label="Modelo de impressão">'
      + `<option value="sim"${frenteVerso ? ' selected' : ''}>Frente e verso (margens espelhadas)</option>`
      + `<option value="nao"${!frenteVerso ? ' selected' : ''}>Só frente (margens fixas)</option></select>`)
    + linhaProp('Área (ficha)',
      `<input id="unip-ficha-area" type="text" data-key="fichaAreaConcentracao" value="${esc(d.fichaAreaConcentracao || '')}" placeholder="Área de concentração" aria-label="Área de concentração">`)
    + linhaProp('Assuntos (ficha)',
      `<textarea id="unip-ficha-assuntos" data-key="fichaAssuntos" rows="2" placeholder="Um por linha; em branco usa as palavras-chave" aria-label="Assuntos da ficha">${esc(d.fichaAssuntos || '')}</textarea>`)
    + '</div>';

  // ---- Páginas, na ordem de gerarPaginasPretextuaisUnip ----
  const resumos = analisarResumos([b]);
  const seloResumo = (idioma: 'resumo' | 'abstract'): string => {
    const r = resumos.find((x) => x.idioma === idioma);
    if (!r) return '';
    return ` ${selo(r.status === 'dentro' ? 'ok' : 'aviso', r.status === 'vazio' ? 'vazio' : `${r.palavras} palavras`)}`;
  };
  const elegivel = podeGerarAbstract({ ...d });
  // Na mesma linha do selo de palavras; a explicação vai no title e o status só
  // ganha texto durante a tradução (o handler escreve nele).
  const ajudaTraducao = elegivel
    ? 'Traduz Resumo e Palavras-chave neste navegador; na primeira vez, o modelo será baixado.'
    : 'Preencha o Resumo ou as Palavras-chave para habilitar a tradução.';
  const traducao = '<span class="pm-traducao">'
    + `<button type="button" class="pm-link" data-gerar-abstract title="${esc(ajudaTraducao)}"${elegivel ? '' : ' disabled'}>Traduzir do resumo</button>`
    + '<span class="pm-traducao-status" data-traducao-status aria-live="polite"></span></span>';
  const nSiglas = siglasARevisar(revisarSiglas(blocos, d as DadosSiglas)).length;
  const nSimbolos = conflitosPendentes(blocos, d as DadosSimbolos).length;
  const seloAbrir = (qual: 'siglas' | 'simbolos', texto: string): string => (
    ` <button type="button" class="pm-selo pm-selo-aviso pm-selo-abrir" data-abrir-subtela="${qual}">${esc(texto)}</button>`
  );
  const opc = (id: string, nome: string, chave: string, extra = '', subtela?: string): string => linhaDePagina({
    id, nome, extra, chave, ligada: Boolean(d[chave]), subtela,
  });

  const paginas: string[] = [
    linhaDePagina({ id: 'capa', nome: 'Capa' }),
    linhaDePagina({ id: 'rosto', nome: 'Folha de rosto' }),
    linhaDePagina({ id: 'ficha', nome: 'Ficha catalográfica' }),
    // Errata logo após a folha de rosto/ficha (guia UNIP 3.2.1.3).
    opc('errata', 'Errata', 'temErrata'),
    linhaDePagina({ id: 'aprovacao', nome: 'Folha de aprovação' }),
    opc('dedicatoria', 'Dedicatória', 'temDedicatoria'),
    opc('agradecimentos', 'Agradecimentos', 'temAgradecimentos'),
    opc('epigrafe', 'Epígrafe', 'temEpigrafe'),
    linhaDePagina({ id: 'resumo', nome: 'Resumo', extra: seloResumo('resumo') }),
    linhaDePagina({ id: 'abstract', nome: 'Abstract', extra: seloResumo('abstract') + traducao }),
    opc('lista-de-ilustracoes', 'Lista de ilustrações', 'temListaFiguras'),
    opc('lista-de-tabelas', 'Lista de tabelas', 'temListaTabelas'),
    opc('lista-de-abreviaturas', 'Lista de abreviaturas', 'temAbreviaturas'),
    opc('lista-de-siglas', 'Lista de siglas', 'temSiglas',
      d.temSiglas && nSiglas > 0 ? seloAbrir('siglas', `${nSiglas} a revisar`) : '', 'siglas'),
    opc('lista-de-simbolos', 'Lista de símbolos', 'temSimbolos',
      d.temSimbolos && nSimbolos > 0 ? seloAbrir('simbolos', `${nSimbolos} a confirmar`) : '', 'simbolos'),
    linhaDePagina({ id: 'sumario', nome: 'Sumário' }),
  ];
  html += '<div class="pm-grupo">Páginas, na ordem em que saem</div>'
    + `<div class="pm-paginas">${paginas.join('')}</div>`;

  html += '<div class="pm-grupo">Depois do texto'
    + '<span class="pm-grupo-acoes"><button type="button" class="pm-link" data-adicionar-pos-textual="apendice">+ Apêndice</button>'
    + '<button type="button" class="pm-link" data-adicionar-pos-textual="anexo">+ Anexo</button></span></div>'
    + `<div class="pm-paginas">${opc('apendice', 'Apêndices', 'temApendice')}${opc('anexo', 'Anexos', 'temAnexo')}</div>`;

  html += '<div class="pm-rodape">'
    + `<button type="button" class="pm-link" data-pretextual-destacar aria-pressed="${destacado}">${destacado ? 'Ocultar realce adicional' : 'Realçar campos editáveis'}</button>`
    + '<button type="button" class="pm-link pm-perigo" data-pretextual-remover>Remover páginas pré-textuais</button>'
    + '</div></div>';
  return html;
}

export const mapaUnip: MapaDoPerfil = {
  perfis: ['tcc-unip'],
  ativo: true,
  html: htmlMapaDasPaginasUnip,
};
