// ============================================================================
// ESTILO VANCOUVER — a UNIFESP não usa autor-data.
//
// A *Normas para formatação de dissertações e teses* da Biblioteca do Campus São
// Paulo (6.ª ed., 2026) adota as recomendações do ICMJE / National Library of
// Medicine: a chamada no texto é NUMÉRICA e a lista de referências vem na ORDEM
// DE CITAÇÃO, numerada. O manual detalha os elementos em 5.1 e a ordem em 5.3.
//
// Isto NÃO é uma variação de CSS: muda o texto da citação e a ordem da lista.
// Por isso mora em módulo próprio, e o perfil decide qual estilo usar
// (`estiloDeCitacao`).
//
// Formato do autor (5.1.1.1): "Sobrenome IN" — sobrenome, iniciais do prenome
// sem ponto e sem espaço entre elas, autores separados por vírgula. Com mais de
// seis autores, os seis primeiros e "et al." (5.1.1.1.2, a regra que o próprio
// `.docx` da UNIFESP exemplifica). Partículas ("de", "do", "van") ficam
// minúsculas entre as iniciais: "Freitas M do C".
//
// Artigo (5.1.3.1 + 5.1.11.1.1), como o `.docx` imprime:
//   Faylona JM. Evolution of ventral hernia repair. Asian J Endosc Surg.
//   2017 Aug;10(3):252-8. doi: 10.1111/ases.12392.
// ============================================================================

import { analisarBibTeX, dadosDaEntradaBibTeX, nomesDoBibTeX } from './bibtex.mts';
import { autores } from './bibliografia.ts';
import type { Referencia } from './bibliografia.ts';

/** Quantos autores antes de "et al." — 5.1.1.1.2, o que o modelo usa. */
export const AUTORES_ANTES_DE_ET_AL = 6;

const PARTICULAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'y', 'van', 'von', 'del', 'della', 'der', 'la', 'le', 'den', 'ter']);

/**
 * "Maria do Carmo" -> "M do C"; "Michael E" -> "ME"; "Ivan S" -> "IS".
 *
 * A ÚLTIMA palavra do prenome nunca é partícula: ela é o nome que vira inicial.
 * Sem essa ressalva, um prenome de uma letra que coincide com uma partícula
 * ("E", de Edward) saía minúsculo — "Silva e" em vez de "Silva E".
 */
export function iniciaisDoPrenome(prenome: string): string {
  const palavras = String(prenome ?? '').split(/\s+/u).map((p) => p.trim()).filter(Boolean);
  const partes = palavras.map((palavra, i) => {
    const limpa = palavra.replace(/\./gu, '');
    const ultima = i === palavras.length - 1;
    if (!ultima && PARTICULAS.has(limpa.toLowerCase())) return limpa.toLowerCase();
    return limpa.charAt(0).toLocaleUpperCase('pt-BR');
  });
  // Iniciais seguidas COLAM ("M"+"E" -> "ME"); partícula ganha espaço dos dois
  // lados ("M"+"do"+"C" -> "M do C").
  return partes.reduce((saida, parte) => {
    if (!saida) return parte;
    const particula = /^[a-z]/u.test(parte);
    const anteriorParticula = /[a-z]$/u.test(saida);
    return saida + (particula || anteriorParticula ? ' ' : '') + parte;
  }, '');
}

/**
 * Um autor no formato Vancouver: "Sobrenome IN".
 *
 * O campo vem no formato documentado por `autores()` ("SOBRENOME, Nome"), então
 * a vírgula é o que separa sobrenome de prenome. Sem vírgula, o valor é
 * institucional (ou já está pronto) e sai como está.
 */
export function autorVancouver(bruto: string): string {
  const texto = String(bruto ?? '').trim();
  if (!texto) return '';
  const [sobrenome, ...resto] = texto.split(/\s*,\s*/u);
  const prenome = resto.join(' ').trim();
  if (!prenome) return sobrenome.trim();
  // O espaçamento entre as iniciais já sai pronto do `iniciaisDoPrenome`
  // ("M E" cola em "ME", "M do C" mantém os espaços). Não mexer aqui de novo:
  // uma segunda passada de "tirar espaço antes de maiúscula" desfaz o "M do C".
  return `${sobrenome.trim()} ${iniciaisDoPrenome(prenome)}`.trim();
}

/** A lista de autores no formato Vancouver, com "et al." quando passa de seis. */
export function autoresVancouver(campo: unknown): string {
  const lista = autores(campo).map((a) => a.bruto);
  if (!lista.length) return '';
  const mostrados = lista.slice(0, AUTORES_ANTES_DE_ET_AL).map(autorVancouver).filter(Boolean);
  const sufixo = lista.length > AUTORES_ANTES_DE_ET_AL ? ', et al.' : '.';
  return mostrados.join(', ') + sufixo;
}

/** "2017-08-01" -> "2017 Aug"; "2017" -> "2017". */
const MESES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function dataVancouver(valor: string): string {
  const iso = String(valor || '').match(/^(\d{4})-(\d{2})(?:-(\d{2}))?/u);
  if (!iso) return String(valor || '').trim();
  const mes = MESES[Number(iso[2]) - 1];
  return mes ? `${iso[1]} ${mes}` : iso[1];
}

/**
 * "90--98" -> "90-8"; "252-258" -> "252-8".
 *
 * O NLM abrevia a página final tirando os algarismos que ela tem em comum com a
 * inicial, contados da ESQUERDA ("1043-1061" vira "1043-61"), e sempre sobra ao
 * menos um algarismo. É o que o `.docx` da UNIFESP imprime: "252-8".
 */
function paginasVancouver(valor: string): string {
  const limpo = String(valor || '').replace(/--+/gu, '-').trim();
  const m = limpo.match(/^(\d+)-(\d+)$/u);
  if (!m) return limpo;
  const [, inicio, fim] = m;
  let comuns = 0;
  while (comuns < fim.length - 1 && inicio[comuns] === fim[comuns]) comuns += 1;
  return `${inicio}-${fim.slice(comuns)}`;
}

/**
 * A entrada da lista de referências no estilo Vancouver.
 *
 * Com BibTeX monta a forma NLM do tipo (artigo, livro, capítulo, tese). Sem
 * BibTeX — referência antiga ou digitada à mão — devolve os campos na ordem
 * Vancouver, sem inventar pontuação de tipo que não dá para saber.
 */
export function entradaVancouver(ref: Referencia): string {
  const entrada = analisarBibTeX(String(ref.bibtex ?? ''));
  if (entrada) return vancouverDeBibTeX(entrada.tipo, entrada.campos);
  const normalizado = dadosDaEntradaBibTeX(entrada);
  const autorTxt = autoresVancouver(normalizado?.autor || ref.autor);
  const titulo = String(normalizado?.titulo || ref.titulo || '').trim();
  const ano = String(ref.ano || normalizado?.ano || '').trim();
  const detalhes = String(ref.detalhes || '').trim();
  const partes = [autorTxt, titulo && `${titulo.replace(/[.\s]+$/u, '')}.`, detalhes && `${detalhes.replace(/[.\s]+$/u, '')}.`, !detalhes && ano && `${ano}.`]
    .filter(Boolean);
  return partes.join(' ') || '(referência vazia)';
}

const campo = (campos: Record<string, string>, ...nomes: string[]): string => {
  for (const nome of nomes) {
    const valor = campos[nome];
    if (valor != null && String(valor).trim()) return String(valor).replace(/\\([{}])/gu, '$1').trim();
  }
  return '';
};

function vancouverDeBibTeX(tipo: string, campos: Record<string, string>): string {
  const autoresTxt = autoresVancouver(campo(campos, 'author') || nomesDoBibTeX(campo(campos, 'editor')).join('; '));
  const titulo = campo(campos, 'title').replace(/[.\s]+$/u, '');
  const ano = dataVancouver(campo(campos, 'year') || campo(campos, 'date'));
  const doi = campo(campos, 'doi');
  const local = campo(campos, 'address', 'location');
  const editora = campo(campos, 'publisher', 'institution');
  const imprenta = [local, editora].filter(Boolean).join(': ');
  const partes: string[] = [];
  if (autoresTxt) partes.push(autoresTxt);
  if (titulo) partes.push(`${titulo}.`);

  if (tipo === 'article') {
    // Periódico. Ano;Volume(Número):Páginas.
    const periodico = campo(campos, 'journal', 'journaltitle').replace(/[.\s]+$/u, '');
    const volume = campo(campos, 'volume');
    const numero = campo(campos, 'number');
    const paginas = paginasVancouver(campo(campos, 'pages'));
    const volumeNumero = [volume, numero && `(${numero})`].filter(Boolean).join('');
    const imprentaArtigo = [ano, volumeNumero].filter(Boolean).join(';') + (paginas ? `:${paginas}` : '');
    if (periodico) partes.push(`${periodico}.`);
    if (imprentaArtigo) partes.push(`${imprentaArtigo}.`);
  } else if (['mastersthesis', 'phdthesis', 'monography'].includes(tipo)) {
    const descricao = campo(campos, 'type')
      || ({ mastersthesis: 'dissertação', phdthesis: 'tese', monography: 'trabalho de conclusão de curso' } as Record<string, string>)[tipo];
    // Título. [tipo]. Local: Instituição; Ano.
    const escola = campo(campos, 'school');
    partes.push(`[${descricao}].`);
    partes.push([[local, escola].filter(Boolean).join(': '), ano].filter(Boolean).join('; ') + '.');
  } else {
    // Livro, capítulo, anais: Local: Editora; Ano.
    const edicao = campo(campos, 'edition');
    if (edicao) partes.push(`${/^\d+$/u.test(edicao) ? `${edicao} ed.` : edicao}.`);
    if (tipo === 'incollection' || tipo === 'inbook' || tipo === 'inproceedings') {
      const livro = campo(campos, 'booktitle').replace(/[.\s]+$/u, '');
      if (livro) partes.push(`In: ${livro}.`);
    }
    if (imprenta || ano) partes.push([imprenta, ano].filter(Boolean).join('; ') + '.');
  }
  if (doi) partes.push(`doi: ${doi}.`);
  return partes.join(' ').replace(/\s+/gu, ' ').trim();
}

/**
 * A chamada numérica no texto.
 *
 * ICMJE: uma obra por número; várias separadas por vírgula; três ou mais
 * CONSECUTIVAS viram intervalo com hífen — `(1)`, `(1,4)`, `(1-3)`, `(1-3,7)`.
 * Com `colchetes` (o numérico dos templates autorais) sai `[1]`, `[1,4]`, `[1-3]`.
 */
export function textoDaCitacaoNumerica(chaves: string[], numeros: ReadonlyMap<string, number>, colchetes = false): string {
  const [abre, fecha] = colchetes ? ['[', ']'] : ['(', ')'];
  const valores = chaves
    .map((chave) => numeros.get(String(chave || '').trim()))
    .filter((n): n is number => typeof n === 'number' && n > 0);
  if (!valores.length) return `${abre}?${fecha}`;
  const ordenados = [...new Set(valores)].sort((a, b) => a - b);
  const partes: string[] = [];
  let inicio = ordenados[0];
  let anterior = ordenados[0];
  const fechar = (): void => { partes.push(inicio === anterior ? `${inicio}` : `${inicio}-${anterior}`); };
  for (const n of ordenados.slice(1)) {
    if (n === anterior + 1) { anterior = n; continue; }
    fechar();
    inicio = n;
    anterior = n;
  }
  fechar();
  return `${abre}${partes.join(',')}${fecha}`;
}
