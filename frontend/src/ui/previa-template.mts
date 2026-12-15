import { blocks } from '../blocks/registry.ts';
import { tipoPretextualDoPerfil } from '../perfis/pretextual-do-perfil.mts';
import type { PerfilDocumento } from '../perfis/documento.mts';

const titulo = 'Áreas verdes e conforto térmico nas cidades';
const texto = 'A sombra das árvores modifica a temperatura das ruas. Para entender esse efeito, comparamos percursos arborizados e vias sem vegetação em três bairros.';
const metodo = 'Os sensores registraram a temperatura do ar a cada quinze minutos. As medições ocorreram nos mesmos horários, em dias de céu aberto.';

function capa(id: string) {
  const tipo = tipoPretextualDoPerfil(id);
  if (!tipo) return '';
  const dados = {
    titulo: id === 'usp-ifsc-en' ? 'Urban green spaces and thermal comfort' : titulo,
    autores: ['Ana Costa'], autor: 'Ana Costa', cidade: 'São Paulo', ano: '2026',
    orientador: 'Marcos Lima', pesquisador: 'Marcos Lima', candidato: 'Ana Costa',
    modalidade: 'Mestrado', instituicao: 'Universidade de São Paulo', resumo: texto,
  };
  const primeira = blocks[tipo]?.fatias?.({ id: 'exemplo', dados }, {
    documento: { estilo: { id }, blocks: [] }, numeros: new Map(),
  })[0] as { paginaEspecial?: { html: string; classes?: string; id: string } } | undefined;
  const pagina = primeira?.paginaEspecial;
  return pagina ? `<section class="papel papel-pretextual papel-pretextual-${pagina.id}" data-estilo-pagina="pretextual">
    <article class="pagina-pretextual ${pagina.classes || ''}">${pagina.html}</article></section>` : '';
}

function miolo(perfil: PerfilDocumento) {
  const en = perfil.id === 'usp-ifsc-en';
  const poster = perfil.familia === 'poster';
  const partes = en ? [
    ['Introduction', 'Tree shade changes street temperatures. We compared shaded routes and streets without vegetation in three neighbourhoods.'],
    ['Methods', 'Sensors recorded air temperature every fifteen minutes. Measurements were taken at the same time on clear days.'],
  ] : [['Introdução', texto], ['Métodos', metodo], ['Resultados', 'O contraste entre os percursos foi maior no início da tarde. Nas ruas arborizadas, a temperatura variou menos ao longo do dia.']];
  const colunas = poster ? 3 : perfil.composicao === 'duas-colunas' ? 2 : 1;
  const grade = perfil.id === 'artbook' ? 'minmax(0,7fr) minmax(0,3fr)' : `repeat(${colunas}, minmax(0,1fr))`;
  return `<section class="papel trecho">
    <header class="capitulo">${poster ? '' : '<span class="num">1</span>'}<span class="tit">${poster ? titulo : en ? 'Urban climate' : 'Clima urbano'}</span></header>
    <div class="amostra" style="grid-template-columns:${grade}">
      ${partes.map(([nome, par], i) => `<div class="fluxo"><div class="secao">${poster ? '' : `<span class="num">1.${i+1}</span>`}<span class="tit">${nome}</span></div><div class="par">${par}</div></div>`).join('')}
    </div></section>`;
}

export function gerarPrevia(perfil: PerfilDocumento, mostrarCapa: boolean) {
  const css = new Set(['css/artbook.css', ...perfil.css]);
  const poster = perfil.familia === 'poster';
  const conteudo = mostrarCapa ? capa(perfil.id) : '';
  return `<!doctype html><html lang="${perfil.id.endsWith('-en') ? 'en' : 'pt-BR'}"
    data-perfil-documento="${perfil.id}" data-composicao="${poster ? 'uma-coluna' : perfil.composicao}" data-familia-template="${perfil.familia}">
    <head><meta charset="utf-8">${[...css].map(url => `<link rel="stylesheet" href="${url}">`).join('')}
    <style>
      body { margin:0; background:transparent }
      .papel { margin:auto; box-shadow:none }
      .trecho { box-sizing:border-box; width:100%; height:auto; padding:clamp(18px,5vw,48px); overflow:visible }
      .amostra { display:grid; gap:1.3em; margin-top:1.6em }
      .amostra .fluxo { width:auto; height:auto; min-width:0; overflow-wrap:anywhere }
      .amostra .par { margin-top:.8em }
      .trecho .capitulo { width:auto; margin:0; overflow-wrap:anywhere }
      button, [hidden] { display:none }
      ${poster ? '.trecho { width:300%; padding:60px; zoom: 0.333333 } .trecho .capitulo { padding:40px }' : ''}
    </style></head><body inert>${conteudo || miolo(perfil)}</body></html>`;
}
