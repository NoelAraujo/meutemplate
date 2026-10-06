// filepath: web/src/ui/figura-gerador.mts
// ============================================================================
// GERADOR DE FIGURAS — a lógica pura do painel que lista as capacidades da
// nuvem, monta o formulário de uma delas e transforma o formulário preenchido
// no corpo do POST.
//
// "Puro" é a regra da casa para `.mts`: sem DOM, sem `fetch`, sem listener e
// sem `localStorage`. É o que deixa o teste rodar no Node — a busca, o HTML, a
// leitura tipada e a decisão sobre a resposta são provados sem navegador. O
// wiring (buscar o catálogo, desenhar, salvar a imagem) fica do lado de fora.
//
// Duas decisões moram aqui de propósito:
//
//   1. O catálogo VEM DO BACKEND (`GET /api/cloud/v1/capacidades`): este módulo
//      conhece o FORMATO do item, não plano, preço nem limite — a conta e a
//      permissão são do lado privado, e quem pergunta capacidade é o wiring.
//   2. Quem decide o que fazer com a resposta é `classificarResposta`, pelo
//      `Content-Type` REAL e não pelo que o catálogo promete. O armazém de
//      imagens só aceita PNG/JPEG, mas várias capacidades devolvem SVG
//      vetorial (nítido no PDF): rasterizar é do wiring, e é esta função que
//      avisa que precisa.
// ============================================================================

import { esc } from '../esc.ts';
import { dobrarTexto } from './seletor-templates.mts';

// ---------------------------------------------------------------------------
// O catálogo
// ---------------------------------------------------------------------------

/** O prefixo same-origin que o backend aberto repassa ao plano de controle. */
export const PREFIXO_NUVEM = '/api/cloud/v1';

/**
 * Um campo do modelo de entrada, como o `catalogo()` do backend o descreve.
 *
 * Os campos são todos opcionais de propósito: o catálogo é remoto e uma versão
 * nova pode acrescentar chave sem quebrar o painel antigo. Quem lê trata a
 * ausência com o padrão de cada um.
 */
export interface CampoCapacidade {
  nome: string;
  tipo?: string;
  widget?: string;
  descricao?: string;
  padrao?: unknown;
  exemplo?: unknown;
  formato?: string;
  valores?: string[] | null;
  minimo?: number | null;
  maximo?: number | null;
  obrigatorio?: boolean;
  /** Subcampos das listas de objetos (ex.: `series`, `itens`). */
  subcampos?: Array<{ nome: string; tipo: string; rotulo?: string }>;
  /** Opções do checklist (ex.: os elementos da NBR 14724). */
  opcoes?: string[];
  /** Subcampos do dicionário guiado (citações), por tipo. */
  subcampos_por_tipo?: Record<string, Array<{ nome: string; tipo: string; rotulo?: string }>>;
}

/** Um item do catálogo: uma capacidade e o formulário dela. */
export interface ItemCapacidade {
  id: string;
  area?: string;
  titulo?: string;
  rota?: string;
  figura?: boolean;
  campos?: CampoCapacidade[];
}

/**
 * Filtra o catálogo pela busca, sem acento e sem caixa.
 *
 * Casa com `id`, `area` e `titulo` porque são as três coisas que o usuário vê
 * no cartão. Cada palavra digitada precisa aparecer em algum dos três — e não
 * a busca inteira como substring —, senão "serie temporal" não acharia nada.
 *
 * Reusa o `dobrarTexto` do seletor de templates: duas normalizações diferentes
 * no mesmo produto é como "Pos-Graduacao" passa a casar num lugar e não no
 * outro.
 */
export function filtrarCatalogo(
  itens: readonly ItemCapacidade[] | null | undefined,
  busca = '',
): ItemCapacidade[] {
  const lista = Array.isArray(itens) ? itens.slice() : [];
  const palavras = dobrarTexto(String(busca ?? '')).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (!palavras.length) return lista;
  return lista.filter((item) => {
    const alvo = [item?.id, item?.area, item?.titulo]
      .map((valor) => dobrarTexto(String(valor ?? '')))
      .join(' ');
    return palavras.every((palavra) => alvo.includes(palavra));
  });
}

/** Os campos de um item, sempre como lista (o catálogo é remoto e pode vir torto). */
function camposDe(item: ItemCapacidade | null | undefined): CampoCapacidade[] {
  return Array.isArray(item?.campos) ? item.campos : [];
}

// ---------------------------------------------------------------------------
// O formulário
// ---------------------------------------------------------------------------

/**
 * Widgets que guardam ESTRUTURA (lista de listas, lista de objetos, dicionário).
 *
 * Eles vão para um `<textarea>` com JSON indentado — é o que o usuário
 * consegue ler e corrigir à mão. Nos widgets "planos" (uma lista de números, um
 * intervalo, uma rotação) o JSON compacto cabe numa linha e não precisa de
 * espaço.
 */
const ESTRUTURAIS = new Set(['pares', 'matriz', 'lista_objetos', 'dicionario', 'tabela']);

/** Widgets cujo valor é uma lista de textos (aceitam uma por linha). */
const TEXTUAIS = new Set(['lista_textos', 'lista_datas']);

/** O valor que o controle mostra: o que o usuário já mexeu, ou o padrão do catálogo. */
function valorInicial(campo: CampoCapacidade, valores: Record<string, unknown>): unknown {
  const dado = valores?.[campo.nome];
  // `undefined` é "não mexeu"; `null` é "limpou de propósito" — e o padrão não
  // pode voltar por cima de uma limpeza.
  return dado !== undefined ? dado : campo.padrao;
}

function textoDoValor(campo: CampoCapacidade, valor: unknown): string {
  if (valor === null || valor === undefined) return '';
  if (typeof valor === 'object') {
    try {
      return JSON.stringify(valor, null, ESTRUTURAIS.has(String(campo.widget)) ? 2 : 0) ?? '';
    } catch {
      // Valor circular vindo de um wiring teimoso: o campo fica vazio em vez de
      // derrubar a montagem do painel inteiro.
      return '';
    }
  }
  return String(valor);
}

/** A ajuda do campo: o `formato` que o backend calculou, a descrição e os subcampos. */
function ajudaDoCampo(campo: CampoCapacidade): string {
  const partes: string[] = [];
  if (campo.formato) partes.push(esc(campo.formato));
  if (campo.descricao) partes.push(esc(campo.descricao));
  // O JSON não denuncia as chaves de uma lista de objetos: sem esta linha o
  // usuário não sabe o que escrever dentro de cada item.
  if (Array.isArray(campo.subcampos) && campo.subcampos.length) {
    const nomes = campo.subcampos.map((sub) => `${sub.nome} (${sub.rotulo || sub.tipo})`);
    partes.push(esc(`cada item: ${nomes.join(', ')}`));
  }
  if (campo.subcampos_por_tipo && typeof campo.subcampos_por_tipo === 'object') {
    const chaves = [...new Set(Object.values(campo.subcampos_por_tipo)
      .flat()
      .map((sub) => sub?.nome)
      .filter((nome): nome is string => !!nome))];
    if (chaves.length) partes.push(esc(`chaves possíveis: ${chaves.join(', ')}`));
  }
  return partes.join('<br>');
}

/** O controle de UM campo. Todo controle carrega `data-campo` — é o contrato da leitura. */
function controleHtml(campo: CampoCapacidade, valor: unknown): string {
  const nome = esc(campo.nome);
  const widget = String(campo.widget || '');
  const tipo = String(campo.tipo || 'texto');
  const base = `data-campo="${nome}" data-widget="${esc(widget || tipo)}"`;

  if (tipo === 'boolean' || widget === 'booleano') {
    return `<input type="checkbox" ${base}${valor === true ? ' checked' : ''}>`;
  }

  if (widget === 'selecao' || (Array.isArray(campo.valores) && campo.valores.length)) {
    const opcoes = (campo.valores ?? []).map((opcao) => {
      const escolhido = String(valor ?? '') === String(opcao) ? ' selected' : '';
      return `<option value="${esc(opcao)}"${escolhido}>${esc(opcao)}</option>`;
    }).join('');
    // Campo opcional ganha a opção vazia: sem ela o usuário não consegue
    // "não escolher nada" e o primeiro item vira resposta por acidente.
    const vazio = campo.obrigatorio ? '' : `<option value=""${valor == null ? ' selected' : ''}></option>`;
    return `<select ${base}>${vazio}${opcoes}</select>`;
  }

  if (widget === 'cor') {
    const cor = String(valor ?? '').trim();
    return `<input type="color" ${base} value="${esc(/^#[0-9a-f]{6}$/i.test(cor) ? cor : '#000000')}">`;
  }

  if (widget === 'checklist') {
    const escolhidos = new Set(Array.isArray(valor) ? valor.map(String) : []);
    const opcoes = (campo.opcoes ?? campo.valores ?? []).map((opcao) => {
      const marcado = escolhidos.has(String(opcao)) ? ' selected' : '';
      return `<option value="${esc(opcao)}"${marcado}>${esc(opcao)}</option>`;
    }).join('');
    // Um `<select multiple>` e não 22 caixinhas: é UM controle por campo, que é
    // o contrato que `lerValores` lê (`selectedOptions`).
    const altura = Math.max(3, Math.min(8, (campo.opcoes ?? campo.valores ?? []).length));
    return `<select multiple size="${altura}" ${base}>${opcoes}</select>`;
  }

  if (widget === 'numero' || tipo === 'number' || tipo === 'integer') {
    // `type="text"` com `inputmode` (e não `type="number"`): o brasileiro digita
    // "1,5" e o campo numérico nativo descarta a vírgula em silêncio.
    return `<input type="text" inputmode="decimal" ${base} value="${esc(textoDoValor(campo, valor))}">`;
  }

  if (tipo === 'array' || tipo === 'object' || ESTRUTURAIS.has(widget) || TEXTUAIS.has(widget)) {
    const linhas = ESTRUTURAIS.has(widget) ? 4 : 2;
    return `<textarea rows="${linhas}" spellcheck="false" ${base}>${esc(textoDoValor(campo, valor))}</textarea>`;
  }

  const texto = textoDoValor(campo, valor);
  // Texto longo (a redação que a capacidade analisa) não cabe num `<input>` de
  // uma linha: vira textarea. A decisão olha o exemplo do catálogo, e não o
  // valor atual, para o controle não mudar de forma a cada tecla.
  const referencia = textoDoValor(campo, campo.exemplo ?? campo.padrao);
  if (referencia.length > 80) {
    return `<textarea rows="3" ${base}>${esc(texto)}</textarea>`;
  }
  return `<input type="text" ${base} value="${esc(texto)}">`;
}

/**
 * O HTML do formulário de UMA capacidade.
 *
 * `valores` é o estado que o painel quer preservar (o último preenchimento, o
 * rascunho por capacidade); o que faltar cai no `padrao`/`exemplo` do catálogo,
 * que é o que ensina o formato ao usuário.
 *
 * Tudo que vem do catálogo passa pelo `esc`: o catálogo é remoto e um
 * `descricao` com `<` não pode virar marcação.
 */
export function htmlDoFormulario(
  item: ItemCapacidade | null | undefined,
  valores: Record<string, unknown> = {},
): string {
  const campos = camposDe(item);
  if (!campos.length) {
    return '<div class="ajuda">Esta capacidade não pede nenhum dado.</div>';
  }
  const linhas = campos.map((campo) => {
    const valor = valorInicial(campo, valores);
    const estrela = campo.obrigatorio
      ? ' <span class="obrigatorio" title="obrigatório">*</span>' : '';
    const ajuda = ajudaDoCampo(campo);
    return `<label class="campo-gerador" data-caixa="${esc(campo.nome)}">`
      + `<span class="campo-rotulo">${esc(campo.nome)}${estrela}</span>`
      + controleHtml(campo, valor)
      + '</label>'
      + (ajuda ? `<div class="ajuda" data-ajuda="${esc(campo.nome)}">${ajuda}</div>` : '');
  });
  return `<div class="gerador-campos" data-capacidade="${esc(item?.id ?? '')}"`
    + ` data-rota="${esc(urlDaCapacidade(item))}"`
    + `${item?.figura ? ' data-figura="true"' : ''}>`
    + linhas.join('')
    + '</div>';
}

// ---------------------------------------------------------------------------
// A leitura do formulário
// ---------------------------------------------------------------------------

/**
 * O contrato mínimo que `lerValores` lê de um controle.
 *
 * Só o que a leitura usa: `value`, `checked`, `type` e `selectedOptions`. Um
 * `<form>` do navegador satisfaz este contrato, e um dublê de teste também — é
 * isso que mantém o módulo fora do DOM (nada de `instanceof HTMLInputElement`,
 * que nem existe no Node).
 */
export interface ControleDoFormulario {
  value?: string;
  checked?: boolean;
  type?: string;
  selectedOptions?: ArrayLike<{ value?: string }>;
}

/** A raiz do formulário: basta saber achar o controle de um campo. */
export interface FormularioLido {
  querySelector?(seletor: string): ControleDoFormulario | null;
}

/** O que a leitura devolve: os valores tipados e as mensagens do que faltou. */
export interface LeituraDeValores {
  valores: Record<string, unknown>;
  erros: string[];
}

/** O resultado da conferência de UM campo. */
interface ResultadoValor {
  valor?: unknown;
  erro?: string;
  vazio?: boolean;
}

/** `true` quando o valor não foi preenchido (o que dispara a cobrança do obrigatório). */
function vazio(valor: unknown): boolean {
  if (valor === undefined || valor === null) return true;
  if (typeof valor === 'string') return valor.trim() === '';
  if (Array.isArray(valor)) return valor.length === 0;
  if (typeof valor === 'object') return Object.keys(valor as object).length === 0;
  // `false` e `0` são respostas, não ausência.
  return false;
}

/** O sufixo de ajuda das mensagens: o `formato` do catálogo, entre parênteses. */
function dica(campo: CampoCapacidade): string {
  const formato = String(campo.formato || '').trim();
  return formato ? ` (${formato})` : '';
}

function obrigatorio(campo: CampoCapacidade): string {
  return `O campo "${campo.nome}" é obrigatório${dica(campo)}.`;
}

function naoPreenchido(campo: CampoCapacidade): ResultadoValor {
  return campo.obrigatorio ? { erro: obrigatorio(campo) } : { vazio: true };
}

/**
 * Número a partir do texto digitado, aceitando a vírgula decimal.
 *
 * "1,5" e "1.234,5" são o que se digita em português; `Number` cru devolveria
 * `NaN` e o campo pareceria só mal preenchido.
 */
function numeroDeTexto(texto: string): number {
  const semEspaco = String(texto).replace(/\s+/g, '');
  if (!semEspaco.includes(',')) return Number(semEspaco);
  return Number(semEspaco.replace(/\./g, '').replace(',', '.'));
}

function numeroDeQualquer(valor: unknown): number {
  return typeof valor === 'number' ? valor : numeroDeTexto(String(valor));
}

function faixaDe(campo: CampoCapacidade, numero: number): string | null {
  const minimo = typeof campo.minimo === 'number' ? campo.minimo : null;
  const maximo = typeof campo.maximo === 'number' ? campo.maximo : null;
  if (minimo !== null && numero < minimo) {
    return `O campo "${campo.nome}" precisa ser maior ou igual a ${minimo}.`;
  }
  if (maximo !== null && numero > maximo) {
    return `O campo "${campo.nome}" precisa ser menor ou igual a ${maximo}.`;
  }
  return null;
}

function tentarJSON(texto: string): { ok: boolean; valor?: unknown } {
  try {
    return { ok: true, valor: JSON.parse(texto) };
  } catch {
    return { ok: false };
  }
}

/** Lista a partir do que estava no controle: JSON quando começa com `[`, senão texto solto. */
function listaDoBruto(campo: CampoCapacidade, bruto: unknown): unknown[] | null {
  if (Array.isArray(bruto)) return bruto;
  const texto = String(bruto).trim();
  if (texto.startsWith('[')) {
    const json = tentarJSON(texto);
    return json.ok && Array.isArray(json.valor) ? json.valor as unknown[] : null;
  }
  const widget = String(campo.widget || '');
  // Estrutura (pares, matriz, objetos, tabela) não se escreve solta: ou é JSON,
  // ou não dá para adivinhar onde termina um item.
  if (ESTRUTURAIS.has(widget)) return null;
  if (TEXTUAIS.has(widget) || widget === 'checklist') {
    return texto.split(/[\n,;]+/u).map((parte) => parte.trim()).filter(Boolean);
  }
  // Lista de números sem JSON: "12, 15; 11" é o que se digita com pressa.
  return texto.split(/[\s,;]+/u).filter(Boolean).map(numeroDeTexto);
}

/** Confere a forma da lista conforme o widget, e devolve a lista tipada. */
function conferirLista(campo: CampoCapacidade, lista: unknown[]): ResultadoValor {
  const widget = String(campo.widget || '');
  if (!lista.length) return naoPreenchido(campo);

  if (widget === 'checklist' || TEXTUAIS.has(widget)) return { valor: lista.map(String) };

  if (widget === 'lista_objetos') {
    const ok = lista.every((linha) => !!linha && typeof linha === 'object' && !Array.isArray(linha));
    return ok ? { valor: lista } : { erro: `O campo "${campo.nome}" precisa ser uma lista de objetos JSON${dica(campo)}.` };
  }

  if (widget === 'pares') {
    const ok = lista.every((par) => Array.isArray(par) && par.length === 2
      && par.every((n) => Number.isFinite(numeroDeQualquer(n))));
    return ok
      ? { valor: lista.map((par) => (par as unknown[]).map(numeroDeQualquer)) }
      : { erro: `O campo "${campo.nome}" precisa ser uma lista de pares [x, y]${dica(campo)}.` };
  }

  if (widget === 'matriz') {
    const ok = lista.every((linha) => Array.isArray(linha) && linha.length > 0
      && linha.every((n) => Number.isFinite(numeroDeQualquer(n))));
    return ok
      ? { valor: lista.map((linha) => (linha as unknown[]).map(numeroDeQualquer)) }
      : { erro: `O campo "${campo.nome}" precisa ser uma matriz de números${dica(campo)}.` };
  }

  if (widget === 'tabela') {
    const ok = lista.every((linha) => Array.isArray(linha));
    return ok
      ? { valor: lista.map((linha) => (linha as unknown[]).map(String)) }
      : { erro: `O campo "${campo.nome}" precisa ser uma tabela (lista de linhas)${dica(campo)}.` };
  }

  const numeros = lista.map(numeroDeQualquer);
  if (!numeros.every((n) => Number.isFinite(n))) {
    return { erro: `O campo "${campo.nome}" precisa ser uma lista de números${dica(campo)}.` };
  }
  if (widget === 'intervalo' && numeros.length !== 2) {
    return { erro: `O campo "${campo.nome}" precisa de dois números (mínimo e máximo)${dica(campo)}.` };
  }
  return { valor: numeros };
}

/**
 * Confere e tipa UM valor contra o campo do catálogo.
 *
 * Aceita tanto o texto cru do controle quanto um valor já tipado (o wiring pode
 * ter um seletor de cor, uma grade própria). A conta é a mesma: o que não serve
 * vira mensagem humana, nunca exceção.
 */
function conferirValor(campo: CampoCapacidade, bruto: unknown): ResultadoValor {
  const tipo = String(campo.tipo || 'texto');
  const widget = String(campo.widget || '');

  if (tipo === 'boolean' || widget === 'booleano') {
    if (bruto === undefined || bruto === null) return naoPreenchido(campo);
    if (typeof bruto === 'boolean') return { valor: bruto };
    return { valor: String(bruto).trim() === 'true' };
  }

  if (tipo === 'number' || tipo === 'integer') {
    if (vazio(bruto)) return naoPreenchido(campo);
    const numero = numeroDeQualquer(bruto);
    if (!Number.isFinite(numero)) {
      return { erro: `O campo "${campo.nome}" precisa ser um número${dica(campo)}.` };
    }
    if (tipo === 'integer' && !Number.isInteger(numero)) {
      return { erro: `O campo "${campo.nome}" precisa ser um número inteiro${dica(campo)}.` };
    }
    const faixa = faixaDe(campo, numero);
    return faixa ? { erro: faixa } : { valor: numero };
  }

  if (tipo === 'array') {
    if (vazio(bruto)) return naoPreenchido(campo);
    const lista = listaDoBruto(campo, bruto);
    if (!lista) return { erro: `O campo "${campo.nome}" precisa ser uma lista JSON${dica(campo)}.` };
    return conferirLista(campo, lista);
  }

  if (tipo === 'object') {
    if (vazio(bruto)) return naoPreenchido(campo);
    let objeto: unknown = bruto;
    if (typeof bruto === 'string') {
      const json = tentarJSON(bruto);
      objeto = json.ok ? json.valor : null;
    }
    if (!objeto || typeof objeto !== 'object' || Array.isArray(objeto)) {
      return { erro: `O campo "${campo.nome}" precisa ser um objeto JSON${dica(campo)}.` };
    }
    return { valor: objeto };
  }

  // Texto (e os enums que o backend descreve por `valores`).
  if (vazio(bruto)) return naoPreenchido(campo);
  const texto = String(bruto).trim();
  const opcoes = Array.isArray(campo.valores) ? campo.valores.map(String) : [];
  if (opcoes.length && !opcoes.includes(texto)) {
    return { erro: `O campo "${campo.nome}" aceita: ${opcoes.join(', ')}.` };
  }
  if (widget === 'cor' && !/^#[0-9a-f]{6}$/i.test(texto)) {
    return { erro: `O campo "${campo.nome}" precisa ser uma cor no formato #rrggbb.` };
  }
  return { valor: texto };
}

/** O que o controle entrega cru: `undefined` quando ele nem existe no formulário. */
function lerBruto(campo: CampoCapacidade, controle: ControleDoFormulario | null): unknown {
  if (!controle) return undefined;
  const widget = String(campo.widget || '');
  if (String(campo.tipo) === 'boolean' || widget === 'booleano') return !!controle.checked;
  if (widget === 'checklist') {
    const marcados = controle.selectedOptions;
    if (marcados && typeof marcados.length === 'number') {
      const lista: string[] = [];
      for (let indice = 0; indice < marcados.length; indice += 1) {
        const valor = marcados[indice]?.value;
        if (valor) lista.push(String(valor));
      }
      return lista;
    }
    return String(controle.value ?? '');
  }
  return String(controle.value ?? '');
}

/**
 * Lê o formulário e devolve os valores tipados por `tipo` (número, lista de
 * números, booleano, enum) mais a lista de mensagens do que faltou ou não serve.
 *
 * Devolve mensagens em vez de lançar: quem chama é um painel que precisa
 * DESENHAR o aviso ao lado do campo — "não deu" é uma resposta legítima, e uma
 * exceção aqui derrubaria o painel inteiro por causa de um campo vazio.
 */
export function lerValores(
  form: FormularioLido | null | undefined,
  item: ItemCapacidade | null | undefined,
): LeituraDeValores {
  const valores: Record<string, unknown> = {};
  const erros: string[] = [];
  for (const campo of camposDe(item)) {
    // O nome do campo vem do schema Pydantic (identificador simples), então
    // interpolar no seletor é seguro; o `esc` fica para o HTML.
    const controle = form?.querySelector?.(`[data-campo="${campo.nome}"]`) ?? null;
    const conferido = conferirValor(campo, lerBruto(campo, controle));
    if (conferido.erro) erros.push(conferido.erro);
    else if (!conferido.vazio) valores[campo.nome] = conferido.valor;
  }
  return { valores, erros };
}

/**
 * Confere valores JÁ TIPADOS contra o modelo da capacidade.
 *
 * Existe separado do `lerValores` para o wiring que monta controles próprios
 * (grade, chips, autocomplete) e só quer a conferência — e para o teste provar
 * a regra sem depender de um formulário.
 */
export function validarValores(
  item: ItemCapacidade | null | undefined,
  valores: Record<string, unknown> = {},
): string[] {
  const erros: string[] = [];
  for (const campo of camposDe(item)) {
    const conferido = conferirValor(campo, valores?.[campo.nome]);
    if (conferido.erro) erros.push(conferido.erro);
  }
  return erros;
}

// ---------------------------------------------------------------------------
// O pedido
// ---------------------------------------------------------------------------

/**
 * A URL do POST de uma capacidade.
 *
 * Idempotente de propósito: o `catalogo()` do backend JÁ devolve a rota com o
 * prefixo (`/api/cloud/v1/dados/estatistica`), enquanto uma rota crua
 * (`/dados/estatistica`) chega assim de um cliente antigo. Prefixar sem
 * conferir mandaria o POST para `/api/cloud/v1/api/cloud/v1/...` e o serviço
 * responderia 404 — por isso a checagem, e não a concatenação cega.
 *
 * Devolve string vazia quando o item não traz rota: é o sinal de "não chame
 * nada" (um `fetch('')` bateria na própria página).
 */
export function urlDaCapacidade(item: ItemCapacidade | null | undefined): string {
  const rota = String(item?.rota ?? '').trim();
  if (!rota) return '';
  if (rota.startsWith(PREFIXO_NUVEM)) return rota;
  return `${PREFIXO_NUVEM}/${rota.replace(/^\/+/, '')}`;
}

/** `true` quando o valor preenchido deve ir no corpo do pedido. */
function entraNoCorpo(valor: unknown): boolean {
  if (valor === undefined || valor === null) return false;
  if (typeof valor === 'string') return valor.trim() !== '';
  if (Array.isArray(valor)) return valor.length > 0;
  if (typeof valor === 'object') return Object.keys(valor as object).length > 0;
  return true;
}

/**
 * O corpo JSON de `POST /api/cloud/v1<rota>`.
 *
 * Só os campos que o catálogo declara entram (o que o painel guardou a mais não
 * vaza para o serviço) e o vazio fica de fora: o Pydantic aplica o padrão do
 * modelo em vez de recusar um `""` que não casa com o `pattern` do campo. Quem
 * garante que os obrigatórios estão preenchidos é o `lerValores`, antes daqui.
 */
export function corpoDaRequisicao(
  item: ItemCapacidade | null | undefined,
  valores: Record<string, unknown> = {},
): Record<string, unknown> {
  const corpo: Record<string, unknown> = {};
  for (const campo of camposDe(item)) {
    const valor = valores?.[campo.nome];
    if (entraNoCorpo(valor)) corpo[campo.nome] = valor;
  }
  return corpo;
}

// ---------------------------------------------------------------------------
// A resposta
// ---------------------------------------------------------------------------

/** O que o painel deve fazer com o corpo que voltou. */
export type ClassificacaoResposta = 'imagem-svg' | 'imagem-png' | 'json' | 'erro';

/**
 * Decide o que fazer com a resposta a partir do item e do `Content-Type` real.
 *
 * O `Content-Type` MANDA, e o `item.figura` desempata:
 *
 *   `image/svg+xml`      → `'imagem-svg'`. O armazém de imagens do editor só
 *                          aceita PNG/JPEG, então o wiring precisa rasterizar
 *                          antes de salvar — é esta classificação que evita o
 *                          SVG chegar no documento como arquivo inválido.
 *   `image/*` (raster)   → `'imagem-png'`. PNG é o caso normal; JPEG e WebP
 *                          caem no mesmo balde porque o tratamento é o mesmo.
 *   `application/json`   → `'json'` quando o catálogo diz que NÃO é figura (a
 *                          resposta é o resultado do cálculo) e `'erro'` quando
 *                          ele diz que é: a capacidade prometeu imagem e
 *                          devolveu um corpo de erro.
 *   sem `Content-Type`   → `'erro'`: não há como decidir, e adivinhar por
 *                          `item.figura` transformaria um 502 do proxy em
 *                          imagem quebrada.
 *
 * Uma capacidade que o catálogo não marca como figura mas devolve imagem (as
 * ilustrações de biologia, por exemplo) continua vindo como `'imagem-*'`: o
 * tipo real é quem sabe, e quem chama pode consultar `item.figura` se precisar
 * decidir a inserção.
 *
 * O erro de HTTP (4xx/5xx) é conferido ANTES, por `resposta.ok`: um corpo de
 * erro também chega como `application/json`.
 */
export function classificarResposta(
  item: ItemCapacidade | null | undefined,
  contentType: string | null | undefined,
): ClassificacaoResposta {
  const tipo = String(contentType ?? '').split(';')[0].trim().toLowerCase();
  if (!tipo) return 'erro';
  if (tipo === 'image/svg+xml' || tipo.startsWith('image/svg')) return 'imagem-svg';
  if (tipo.startsWith('image/')) return 'imagem-png';
  if (tipo === 'application/json' || tipo.endsWith('+json')) {
    return item?.figura ? 'erro' : 'json';
  }
  return 'erro';
}

/** As mensagens dos status que o painel precisa explicar sem culpar o usuário. */
const MENSAGENS: Record<number, string> = {
  401: 'A sessão expirou. Entre de novo para usar as capacidades da nuvem.',
  403: 'Sem permissão para usar esta capacidade.',
  404: 'Esta capacidade não existe no serviço de nuvem.',
  413: 'O pedido é grande demais para o serviço.',
  415: 'O serviço não aceitou o formato enviado.',
  422: 'Os dados enviados não foram aceitos.',
  500: 'O serviço falhou ao gerar a resposta. Tente de novo em instantes.',
  502: 'Não foi possível contactar o serviço de contas.',
};

/** O detalhe do corpo do erro, já em texto: `{"detail"}`, `{"erro"}` ou texto puro. */
function detalheDoCorpo(corpo: unknown): string {
  if (corpo === undefined || corpo === null) return '';

  let dado: unknown = corpo;
  if (typeof dado === 'string') {
    const texto = dado.trim();
    if (!texto) return '';
    // Quem leu com `resposta.text()` entrega o JSON de erro como string.
    if (texto.startsWith('{') || texto.startsWith('[')) {
      const json = tentarJSON(texto);
      if (json.ok) dado = json.valor;
      else return resumir(texto);
    } else {
      // Página de erro do proxy: o HTML inteiro não ajuda ninguém.
      return texto.startsWith('<') ? 'O serviço devolveu uma página de erro.' : resumir(texto);
    }
  }

  if (Array.isArray(dado)) {
    // FastAPI: {"detail": [{"loc": ["body", "valores"], "msg": "..."}]}
    const partes = dado.map((item) => {
      if (item && typeof item === 'object') {
        const registro = item as Record<string, unknown>;
        const mensagem = resumir(String(registro.msg ?? registro.erro ?? registro.mensagem ?? ''));
        const loc = Array.isArray(registro.loc)
          ? registro.loc.filter((parte) => parte !== 'body').join('.') : '';
        return loc ? `${loc}: ${mensagem}` : mensagem;
      }
      return resumir(String(item));
    }).filter(Boolean);
    return partes.join('; ');
  }

  if (typeof dado === 'object') {
    const registro = dado as Record<string, unknown>;
    const mensagem = registro.erro ?? registro.detail ?? registro.error
      ?? registro.mensagem ?? registro.msg;
    if (typeof mensagem === 'string' && mensagem.trim()) return resumir(mensagem);
    if (Array.isArray(mensagem)) return detalheDoCorpo(mensagem);
    try {
      return resumir(JSON.stringify(dado));
    } catch {
      return '';
    }
  }

  return resumir(String(dado));
}

/** Texto de erro não pode virar um romance no painel. */
function resumir(texto: string): string {
  const limpo = String(texto ?? '').trim();
  return limpo.length > 200 ? `${limpo.slice(0, 200)}…` : limpo;
}

/**
 * A mensagem humana de um status de falha.
 *
 * O corpo do backend tem duas formas — `{"detail": ...}` (FastAPI, inclusive a
 * lista de validação) e `{"erro": ...}` (o proxy do repo aberto) — e as duas
 * entram como detalhe depois da frase do status: o usuário precisa saber o que
 * fazer, e quem depura precisa do que o serviço disse.
 */
export function mensagemDeErro(status: number | string, corpo?: unknown): string {
  const numero = Number(status);
  const base = MENSAGENS[numero]
    // Status fora da lista (proxy, CDN) ainda diz QUAL foi: sem o número, quem
    // depura fica sem a única pista que o navegador deu.
    ?? (Number.isFinite(numero) && numero > 0
      ? `O serviço respondeu ${numero}.`
      : 'O serviço não conseguiu atender ao pedido.');
  const detalhe = detalheDoCorpo(corpo);
  return detalhe ? `${base} ${detalhe}` : base;
}
