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
import { TIPO_BLOCO } from '../constants.ts';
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
// A conferência dos valores
// ---------------------------------------------------------------------------
//
// Os controles do formulário moram em `figura-gerador-campos.ts` (DOM), e o que
// eles devolvem chega aqui JÁ tipado. Este módulo não lê `<input>` nenhum: ele
// confere o valor contra o campo do catálogo e diz, em português, o que não
// serve. Era um `lerValores` que fazia as duas coisas — e ler `<select multiple>`
// por `querySelector` foi o que impediu, por muito tempo, a grade de pares e o
// dicionário de existirem.

/**
 * Widgets que guardam ESTRUTURA (lista de listas, lista de objetos, dicionário).
 *
 * Eles vêm da grade ou do formulário guiado, e o valor chega pronto — mas a
 * conferência ainda precisa saber que a forma é "lista de listas" e não "lista
 * de números soltos". O widget é a única pista disso no catálogo.
 */
const ESTRUTURAIS = new Set(['pares', 'matriz', 'lista_objetos', 'dicionario', 'tabela']);

/** Widgets cujo valor é uma lista de textos. */
const TEXTUAIS = new Set(['lista_textos', 'lista_datas']);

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

/**
 * Confere valores JÁ TIPADOS contra o modelo da capacidade.
 *
 * É o ÚNICO caminho de validação do painel: os widgets de
 * `figura-gerador-campos.ts` entregam o valor pronto (número, lista, objeto) e
 * o que sobra para conferir é a forma e a faixa. Recebe valores tipados de
 * propósito — é o que deixa a regra ser provada no Node, sem formulário.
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
 * garante que os obrigatórios estão preenchidos é o `validarValores`, antes.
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

/**
 * O campo `nuvem` de procedência, que acompanha o bloco em `dados`.
 *
 * Ele é a razão de o bloco continuar manipulável como qualquer outro: nada no
 * paginador ou no exportador lê este campo — ele existe para o painel poder
 * reabrir a capacidade com as mesmas entradas e gerar de novo.
 */
export function procedenciaNuvem(
  item: ItemCapacidade | null | undefined,
  entradas: Record<string, unknown>,
  agora: string,
): Record<string, unknown> {
  return {
    capacidade: String(item?.id ?? ''),
    titulo: String(item?.titulo ?? ''),
    entradas,
    geradoEm: agora,
  };
}

// ---------------------------------------------------------------------------
// A apresentação: do resultado do serviço ao BLOCO do documento
// ---------------------------------------------------------------------------

/**
 * O código de bloco que o plano de controle usa em `POST /apresentar`.
 *
 * É a mesma notação curta do NDJSON do projeto (`p`, `t`, `f`, `e`, `l`, `q`) —
 * ver `apresentacao.py` no repo privado. O painel NÃO decide o tipo por conta
 * própria quando o serviço sabe decidir: quem conhece a forma do resultado de
 * cada capacidade é quem o produziu.
 */
export type CodigoBloco = 'p' | 't' | 'f' | 'e' | 'l' | 'q';

/**
 * O código do serviço → o tipo do registry.
 *
 * Código desconhecido cai em `paragrafo`, e não em erro: uma capacidade nova
 * cujo apresentador devolva um código que este painel ainda não conhece deve
 * continuar inserindo ALGUMA coisa legível em vez de falhar. Perder o bloco
 * inteiro por causa de uma letra é pior do que perder a forma.
 */
export const TIPO_POR_CODIGO: Record<string, string> = {
  p: TIPO_BLOCO.PARAGRAFO,
  t: TIPO_BLOCO.TABELA,
  f: TIPO_BLOCO.FIGURA,
  e: TIPO_BLOCO.EQUACAO,
  l: TIPO_BLOCO.LISTA,
  q: TIPO_BLOCO.CITACAO,
};

/** A resposta de `POST /api/cloud/v1/apresentar`. */
export interface Apresentacao {
  /** O parágrafo corrido que o serviço escreveu sobre o resultado. */
  texto?: string;
  /** O bloco pronto, no formato do NDJSON do projeto. */
  bloco?: { T?: string; d?: Record<string, unknown> } | null;
  formato?: string;
  /** Ilustração de coleção aberta: o caminho sugerido no projeto. */
  imagem_sugerida?: string;
}

/** Um bloco pronto para o `insertBlockAt`, com o tipo já resolvido. */
export interface BlocoDaNuvem {
  tipo: string;
  dados: Record<string, unknown>;
}

/**
 * Converte a apresentação do serviço num bloco inserível.
 *
 * O `i` do bloco que o serviço manda é um placeholder (`bxxxxxxxx`): quem gera
 * id é o documento. Ele é descartado aqui para que dois recursos inseridos na
 * mesma sessão não nasçam com o mesmo id — o editor não reclamaria, e o
 * paginador passaria a numerar duas figuras como uma.
 *
 * O campo `nuvem` entra em `dados` junto com o resto: é ele que guarda a
 * capacidade e as entradas, e é o que permite reabrir o gerador depois. Nada no
 * paginador nem no exportador lê esse campo — a prova está em
 * `objeto-3d.test.mjs`.
 *
 * Devolve `null` quando não há bloco nenhum na resposta: aí não é "inserir um
 * bloco vazio", é falha do serviço, e quem chama mostra o aviso.
 */
export function blocoDaApresentacao(
  item: ItemCapacidade | null | undefined,
  apresentacao: Apresentacao | null | undefined,
  entradas: Record<string, unknown>,
  agora: string,
): BlocoDaNuvem | null {
  const bruto = apresentacao?.bloco;
  if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return null;
  const codigo = String(bruto.T ?? '').trim();
  const tipo = TIPO_POR_CODIGO[codigo] ?? TIPO_BLOCO.PARAGRAFO;
  const dados: Record<string, unknown> = { ...(bruto.d ?? {}) };

  // Parágrafo sem `texto` no bloco: o serviço escreve o texto ao lado, em
  // `apresentacao.texto`. Sem esta linha o bloco nasceria vazio.
  if (tipo === TIPO_BLOCO.PARAGRAFO && !String(dados.texto ?? '').trim()) {
    dados.texto = String(apresentacao?.texto ?? '');
  }

  dados.nuvem = procedenciaNuvem(item, entradas, agora);
  return { tipo, dados };
}

/**
 * O caminho de imagem que o bloco deve guardar, quando a capacidade devolveu
 * uma imagem de verdade (e não uma ilustração de coleção).
 *
 * Só o bloco `figura` tem `imagem`; nos outros o PNG não tem onde morar e é
 * descartado — melhor descartar do que inserir um campo que o renderizador
 * ignora.
 */
export function precisaDeImagem(tipo: string | null | undefined): boolean {
  return tipo === TIPO_BLOCO.FIGURA || tipo === TIPO_BLOCO.OBJETO_3D;
}
