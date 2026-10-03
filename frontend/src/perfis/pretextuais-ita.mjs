import { normalizarFigura } from '../math/figuras.js';
import { htmlFolhasIniciaisIta } from './pretextuais-ita-folhas.mjs';
import { dividirListaIta } from './pretextuais-ita-listas.mjs';
import { tituloDaFiguraComposta } from './figura-composta-ita.mjs';
import { registrarDiagnostico } from '../diagnostico.mjs';

const texto = (valor) => String(valor ?? '').trim();
const esc = (valor) => String(valor ?? '').replace(/[&<>\"]/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]
));

function par(valor) { return esc(texto(valor)); }
const linhaUnica = (valor) => String(valor ?? '').replace(/\s+/gu, ' ').trim();
export function normalizarAutores(dados = {}) {
  const origem = Array.isArray(dados) ? dados : Array.isArray(dados.autores)
    ? dados.autores : [dados.autor, dados.autor2].filter((valor) => valor != null && String(valor).trim());
  const autores = origem.slice(0, 5).map(linhaUnica);
  return autores.length ? autores : [''];
}
export function adicionarAutor(autores) {
  const lista = normalizarAutores(autores);
  return lista.length >= 5 ? lista : [...lista, ''];
}
export function removerAutor(autores, indice) {
  const lista = normalizarAutores(autores);
  if (!Number.isInteger(indice) || indice < 0 || indice >= lista.length || lista.length <= 1) return lista;
  return lista.filter((_, i) => i !== indice);
}
function editavel(id, campo, valor, placeholder = '', { unica = false, tag = 'span', comodidade = '' } = {}) {
  const classe = unica ? ' pretextual-uma-linha' : '';
  const attrUnica = unica ? ' data-pretextual-uma-linha="true"' : '';
  const vazio = !String(valor ?? '').trim();
  const pendente = vazio ? ' data-pretextual-pendente="true"' : '';
  const textoSeguro = esc(valor).replace(/\r?\n/gu, '<br>');
  const attrDica = placeholder ? ` data-dica="${esc(placeholder)}" title="${esc(placeholder)}"` : '';
  const attrPlaceholder = (vazio && placeholder) ? ` data-placeholder="${esc(placeholder)}"` : '';
  const attrComodidade = comodidade ? ` data-comodidade="${esc(comodidade)}"` : '';
  return `<${tag} class="pretextual-editavel${classe}" data-id="${esc(id)}" data-campo="${esc(campo)}" data-pretextual-direct="true"${attrUnica}${pendente}${attrDica}${attrPlaceholder}${attrComodidade} contenteditable="true" spellcheck="false">${textoSeguro}</${tag}>`;
}
function autoresEditaveis(id, autores, { controles = false } = {}) {
  const html = autores.map((autor, indice) => `<div class="pretextual-linha-autor">${editavel(id, `autores.${indice}`, autor, 'Nome completo do(a) autor(a)', { unica: true })}${controles && autores.length > 1 ? `<button type="button" data-pretextual-act="remover-autor" data-id="${esc(id)}" data-autor-indice="${indice}" aria-label="Remover aluno ${indice + 1}">×</button>` : ''}</div>`).join('');
  return html + (controles ? `<button type="button" class="pretextual-adicionar-autor" data-pretextual-act="adicionar-autor" data-id="${esc(id)}"${autores.length >= 5 ? ' disabled' : ''}>Adicionar aluno (${autores.length}/5)</button>` : '');
}
function item(titulo, numero = '', referencia = '') {
  const ref = referencia ? ` data-ref-id="${esc(referencia)}"` : '';
  const alvo = referencia ? ` data-ref-page="${esc(referencia)}"` : '';
  return `<li${ref}><span>${esc(titulo)}</span><i aria-hidden="true"></i><b${alvo}>${esc(numero)}</b></li>`;
}
function itemSumario(bloco, numero, titulo) {
  const id = esc(bloco.id);
  const classe = bloco.tipo === 'secao' ? 'sumario-secao' : 'sumario-capitulo';
  const semNumero = numero ? '' : ' sumario-sem-numero';
  return `<li class="${classe}${semNumero}" data-ref-id="${id}">`
    + `<span class="sumario-numero">${esc(numero)}</span>`
    + `<span class="sumario-titulo">${esc(titulo)}</span>`
    + '<i aria-hidden="true"></i>'
    + `<b data-ref-page="${id}"></b></li>`;
}
function linhas(textoMultilinha) {
  return String(textoMultilinha ?? '').split(/\r?\n/u).map((linha) => linha.trim()).filter(Boolean);
}
function numeroSemTipo(valor, tipo, fallback) {
  return String(valor || fallback).replace(new RegExp(`^${tipo}\\s+`, 'u'), '');
}
function emPagina(id, conteudo, classes = '') {
  return {
    id, html: conteudo,
    paginaEspecial: { id, html: conteudo, classes, semFolio: ['capa', 'rosto', 'ficha'].includes(id) },
  };
}
function paginasDeLista(id, titulo, entradas, classes = 'lista') {
  return dividirListaIta({ entradas, titulo, classes }).map((grupo, i) => {
    const indice = i + 1;
    const continuacao = indice > 1 ? ' (continuação)' : '';
    const sumarioContinua = classes === 'sumario' && indice > 1;
    const cabecalho = sumarioContinua ? '' : `<h1>${esc(titulo + continuacao)}</h1>`;
    return emPagina(indice === 1 ? id : `${id}-${indice}`,
      `${cabecalho}<ul>${grupo.join('')}</ul>`,
      sumarioContinua ? `${classes} sumario-continuacao` : classes);
  });
}

export function temCoorientadorAtivo(dados = {}) {
  if (typeof dados.temCoorientador === 'boolean') return dados.temCoorientador;
  return Boolean(dados.coorientador && String(dados.coorientador).trim());
}

export function paginaOpcionalAtiva(dados = {}, chave) {
  const prop = `tem${chave[0].toUpperCase()}${chave.slice(1)}`;
  if (typeof dados[prop] === 'boolean') return dados[prop];
  return true;
}

export const LISTAS_OPCIONAIS_ITA = [
  { chave: 'listaFiguras', id: 'lista-figuras', titulo: 'Lista de Figuras', classes: 'lista' },
  { chave: 'listaTabelas', id: 'lista-tabelas', titulo: 'Lista de Tabelas', classes: 'lista' },
  { chave: 'listaSiglas', id: 'lista-siglas', titulo: 'Lista de Abreviaturas e Siglas', classes: 'lista siglas' },
  { chave: 'listaSimbolos', id: 'lista-simbolos', titulo: 'Lista de Símbolos', classes: 'lista siglas simbolos' },
];

export function listaOpcionalAtiva(dados, chave, entradas = []) {
  const prop = `tem${chave[0].toUpperCase()}${chave.slice(1)}`;
  return typeof dados[prop] === 'boolean' ? dados[prop] : entradas.length > 0;
}

export function entradasListasIta({ blocks = [], dados = {}, numeros = new Map() } = {}) {
  const figuras = [];
  const tabelas = [];
  for (const bloco of blocks) {
    if (bloco.tipo === 'figura') {
      const legenda = texto(bloco.dados?.legenda);
      const imagem = texto(bloco.dados?.imagem);
      const legendaDeExemplo = ['O que o desenho mostra.', 'O desenho à esquerda.'].includes(legenda);
      if (imagem || (legenda && !legendaDeExemplo)) figuras.push(item(`Figura ${numeroSemTipo(numeros.get(bloco.id), 'Figura', figuras.length + 1)} - ${legenda || 'sem legenda'}`, '', bloco.id));
    } else if (bloco.tipo === 'equacao' && normalizarFigura(bloco.dados?.figura)) {
      figuras.push(item(`Figura ${numeroSemTipo(numeros.get(bloco.id), 'Figura', figuras.length + 1)} - ${texto(bloco.dados?.legenda) || 'gráfico da equação'}`, '', bloco.id));
    } else if (bloco.tipo === 'tabela') {
      const legenda = texto(bloco.dados?.legenda);
      if (legenda) tabelas.push(item(`Tabela ${numeroSemTipo(numeros.get(bloco.id), 'Tabela', tabelas.length + 1)} - ${legenda}`, '', bloco.id));
    } else if (bloco.tipo === 'prancha') {
      if (numeros.has(bloco.id)) {
        figuras.push(item(`${numeros.get(bloco.id)} - ${tituloDaFiguraComposta(bloco.dados) || 'sem legenda'}`, '', bloco.id));
        continue;
      }
      for (const linha of bloco.dados?.linhas || []) {
        const legenda = texto(linha.figura?.legendaFigura);
        const imagem = texto(linha.figura?.imagem);
        if (linha.figura && (imagem || (legenda && !['O desenho à esquerda.', 'O que o desenho mostra.'].includes(legenda)))) {
          figuras.push(item(`Figura ${numeroSemTipo(numeros.get(`${bloco.id}:${linha.id}:figura`), 'Figura', figuras.length + 1)} - ${legenda || 'sem legenda'}`, '', bloco.id));
        }
      }
    }
  }
  const siglas = linhas(dados.siglas).map((linha) => {
    const [codigo, ...descricao] = linha.split(/[—–-]/u);
    return `<li><b>${esc(codigo.trim())}</b><span>${esc(descricao.join('—').trim())}</span></li>`;
  });
  const simbolos = linhas(dados.simbolos).map((linha) => {
    const [codigo, ...descricao] = linha.split(/[—–-]/u);
    return `<li><b>${esc(codigo.trim())}</b><span>${esc(descricao.join('—').trim())}</span></li>`;
  });

  return { listaFiguras: figuras, listaTabelas: tabelas, listaSiglas: siglas, listaSimbolos: simbolos };
}

/** Gera em cada composição as folhas iniciais usando os dados atuais do trabalho. */
export function gerarPaginasPretextuaisIta({ id = '', blocks = [], dados = {}, numeros = new Map(), temReferencias = false } = {}) {
  const autores = normalizarAutores(dados);
  const ed = (campo, valor, placeholder, opcoes) => editavel(id, campo, valor, placeholder, opcoes);
  const temCoorientador = temCoorientadorAtivo(dados);
  const iniciais = htmlFolhasIniciaisIta({
    id, autores, dados, ed,
    autoresHTML: autoresEditaveis(id, autores),
    autoresCapaHTML: autoresEditaveis(id, autores, { controles: true }),
    temCoorientador,
  });

  const temDedicatoria = paginaOpcionalAtiva(dados, 'dedicatoria');
  const temAgradecimentos = paginaOpcionalAtiva(dados, 'agradecimentos');
  const temEpigrafe = paginaOpcionalAtiva(dados, 'epigrafe');

  const btnOcultar = (act, rotulo) => (
    `<button type="button" class="pretextual-ocultar-pagina" data-pretextual-act="${esc(act)}" data-id="${esc(id)}" aria-label="Ocultar ${rotulo}">Ocultar página</button>`
  );

  const paginas = [
    emPagina('capa', iniciais.capa, `capa autores-${autores.length}`),
    emPagina('rosto', iniciais.rosto, `rosto autores-${autores.length}`),
    emPagina('ficha', iniciais.ficha, `ficha autores-${autores.length}`),
    emPagina('aprovacao', iniciais.aprovacao, 'aprovacao'),
  ];

  if (temDedicatoria) {
    paginas.push(emPagina('dedicatoria',
      `${btnOcultar('desativar-dedicatoria', 'dedicatória')}<p>${ed('dedicatoria', dados.dedicatoria || '', 'Dedicatória — opcional', { tag: 'span' })}</p>`,
      'dedicatoria'));
  }
  if (temAgradecimentos) {
    paginas.push(emPagina('agradecimentos',
      `${btnOcultar('desativar-agradecimentos', 'agradecimentos')}<h1>Agradecimentos</h1><p>${ed('agradecimentos', dados.agradecimentos || '', 'Agradecimentos — escreva aqui o texto.')}</p>`,
      'agradecimentos'));
  }
  if (temEpigrafe) {
    paginas.push(emPagina('epigrafe',
      `${btnOcultar('desativar-epigrafe', 'epígrafe')}<blockquote>${ed('epigrafe', dados.epigrafe || '', 'Epígrafe — opcional')}<cite>${ed('autorEpigrafe', dados.autorEpigrafe || '', 'Autor da citação', { unica: true })}</cite></blockquote>`,
      'epigrafe'));
  }

  registrarDiagnostico('pretextual', 'contagem-folhas', {
    qtdAntesResumo: paginas.length,
    temDedicatoria,
    temAgradecimentos,
    temEpigrafe,
  });

  paginas.push(
    emPagina('resumo', `<h1>Resumo</h1><p>${ed('resumo', dados.resumo || '', 'Escreva aqui o resumo do trabalho.')}</p><p><b>Palavras-chave:</b> ${ed('palavrasChave', dados.palavrasChave || '', 'palavra-chave 1. palavra-chave 2.')}</p>`, 'resumo'),
    emPagina('abstract', `<h1>Abstract</h1><p>${ed('abstract', dados.abstract || '', 'Write the abstract here.')}</p><p><b>Keywords:</b> ${ed('keywords', dados.keywords || '', 'keyword 1. keyword 2.')}</p>`, 'abstract'),
  );

  const listas = entradasListasIta({ blocks, dados, numeros });
  for (const lista of LISTAS_OPCIONAIS_ITA) {
    const entradas = listas[lista.chave];
    if (!listaOpcionalAtiva(dados, lista.chave, entradas)) continue;
    if (lista.chave === 'listaSiglas' || lista.chave === 'listaSimbolos') {
      const campo = lista.chave === 'listaSiglas' ? 'siglas' : 'simbolos';
      const conteudo = ed(campo, dados[campo] || '', 'Uma entrada por linha: SIGLA — descrição.');
      paginas.push(emPagina(lista.id, `<h1>${esc(lista.titulo)}</h1><div class=\"conteudo-lista-editavel\">${conteudo}</div>`, `${lista.classes} conteudo-lista-editavel`));
    } else if (entradas.length) {
      paginas.push(...paginasDeLista(lista.id, lista.titulo, entradas, lista.classes));
    } else {
      paginas.push(emPagina(lista.id, `<h1>${esc(lista.titulo)}</h1>`, lista.classes));
    }
  }

  const sumario = blocks.filter((bloco) => ['capitulo', 'secao'].includes(bloco.tipo));
  const entradasSumario = sumario.map((bloco) => {
    const nome = texto(bloco.dados?.titulo) || 'Sem título';
    const numero = numeros.get(bloco.id) || '';
    return itemSumario(bloco, numero, nome);
  });
  if (temReferencias) entradasSumario.push(itemSumario({ id: '__referencias', tipo: 'referencia' }, '', 'Referências'));
  const entradas = entradasSumario.length ? entradasSumario
    : ['<li class="sumario-vazio"><span>O sumário será preenchido conforme você adicionar capítulos e seções.</span></li>'];
  paginas.push(...paginasDeLista('sumario', 'Sumário', entradas, 'sumario'));
  registrarDiagnostico('pretextual', 'paginas-geradas', {
    total: paginas.length,
    ids: paginas.map((p) => p.id),
  });
  return paginas;
}

export function atualizarPaginasReferenciadas(paginas) {
  const porBloco = new Map();
  for (const pagina of paginas) {
    if (pagina.capituloId && !porBloco.has(pagina.capituloId)) {
      porBloco.set(pagina.capituloId, pagina.numero);
    }
    for (const coluna of [pagina.nota, pagina.texto]) {
      for (const { f } of coluna?.itens || []) if (!porBloco.has(f.id)) porBloco.set(f.id, pagina.numero);
    }
    if (pagina.prancha?.origemId) porBloco.set(pagina.prancha.origemId, pagina.numero);
  }
  const totalFolhas = paginas.length;
  for (const pagina of paginas) {
    if (!pagina.paginaEspecial) continue;
    pagina.paginaEspecial.html = pagina.paginaEspecial.html.replace(
      /<b data-ref-page="([^"]+)"><\/b>/gu,
      (_marcacao, id) => `<b data-ref-page="${id}">${esc(porBloco.get(id) || '')}</b>`,
    );
    if (totalFolhas > 0) {
      pagina.paginaEspecial.html = pagina.paginaEspecial.html.replace(
        /(data-campo="folhas"[^>]*)>(\s*<\/span>)/gu,
        (_match, p1, p2) => `${p1.replace(/\s+data-pretextual-pendente="true"/gu, '')}>${totalFolhas}${p2}`,
      );
    }
  }
  return porBloco;
}

export const defaultsPretextuaisIta = {
  autores: [''], titulo: '', curso: '', ano: String(new Date().getFullYear()), orientador: '', coorientador: '',
  orientadorGenero: 'masculino', orientadorTitulacao: '',
  coorientadorGenero: 'masculino', coorientadorTitulacao: '',
  temCoorientador: false,
  temDedicatoria: true,
  temAgradecimentos: true,
  temEpigrafe: true,
  dataAprovacao: '',
  dedicatoria: '', agradecimentos: '', epigrafe: '', autorEpigrafe: '', resumo: '',
  palavrasChave: '', abstract: '', keywords: '', siglas: '', simbolos: '',
};

export const CURSOS_ITA = Object.freeze([
  'Curso de Engenharia Aeronáutica',
  'Curso de Engenharia Aeroespacial',
  'Curso de Engenharia Eletrônica',
  'Curso de Engenharia Mecânica-Aeronáutica',
  'Curso de Engenharia Civil-Aeronáutica',
  'Curso de Engenharia de Computação',
]);
