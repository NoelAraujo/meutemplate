/** Expansão de `\input`, `\include`, `\subfile` e `\import` locais, com a origem de cada trecho. */
import { ErroImportacaoLatex } from './zip.mts';
import { diretorioDe, juntarCaminho } from './caminhos.mts';
import { criarRastreadorLiteral, linhasDe, posicaoComentario, removerComentarios } from './leitura.mts';
import type { AvisoImportacaoLatex, FonteLinha } from './projeto.mts';

const MAX_TEXTO_EXPANDIDO = 5_000_000;
const MAX_PROFUNDIDADE_INCLUDES = 32;
const MAX_INCLUDES = 500;

const INCLUDE = new RegExp(
  String.raw`\\(?:(input|include|subfile)\s*\{([^{}]+)\}|(input)\s+([^\s{}\\%]+)`
  + String.raw`|((?:sub)?(?:import|includefrom|inputfrom))\*?\s*\{([^{}]*)\}\s*\{([^{}]+)\})`, 'gu');

interface Trecho { inicio: number; fim: number; arquivo: string; linha: number }
export interface TextoExpandido { texto: string; trechos: Trecho[]; includes: string[] }

interface PedidoDeInclude {
  nome: string;
  /** Pastas onde procurar, em ordem; `null` é um caminho que sai do ZIP. */
  pastas: Array<string | null>;
  /** `\subfile` e `\import` mudam a pasta de referência do que o arquivo incluir. */
  mudaPasta: boolean;
}

/** O `\input` é relativo ao documento principal; como alternativa, à pasta de quem inclui. */
function lerPedido(achado: RegExpMatchArray, pastaBase: string, arquivo: string): PedidoDeInclude {
  const [, comando, nome, , nomeSolto, importar, pastaImportada, nomeImportado] = achado;
  const locais = [pastaBase, diretorioDe(arquivo)];
  if (!importar) return { nome: (nome ?? nomeSolto).trim(), pastas: locais, mudaPasta: comando === 'subfile' };
  return {
    nome: nomeImportado.trim(), mudaPasta: true,
    pastas: (importar.startsWith('sub') ? locais.reverse() : locais).map((pasta) => juntarCaminho(pasta, pastaImportada)),
  };
}

function localizar(pedido: PedidoDeInclude, textos: ReadonlyMap<string, string>): string | null {
  const nomes = /\.tex$/iu.test(pedido.nome) ? [pedido.nome] : [`${pedido.nome}.tex`, pedido.nome];
  const caminhos = pedido.pastas.flatMap((pasta) => nomes.map((nome) => (pasta === null ? null : juntarCaminho(pasta, nome))));
  if (caminhos.every((caminho) => caminho === null)) {
    throw new ErroImportacaoLatex('Um include tenta ler um arquivo fora do ZIP.');
  }
  return caminhos.find((caminho): caminho is string => caminho !== null && textos.has(caminho)) ?? null;
}

/** Num arquivo incluído que é documento completo (`subfiles`), só o corpo interessa. */
function corpoDoDocumento(fonte: string): { texto: string; linhaInicial: number } {
  const ativo = removerComentarios(fonte);
  const abertura = /\\begin\s*\{document\}/u.exec(ativo);
  if (!abertura) return { texto: fonte, linhaInicial: 1 };
  const inicio = abertura.index + abertura[0].length;
  const fim = ativo.slice(inicio).search(/\\end\s*\{document\}/u);
  return {
    texto: fonte.slice(inicio, fim < 0 ? fonte.length : inicio + fim),
    linhaInicial: fonte.slice(0, inicio).split('\n').length,
  };
}

/** Texto em montagem, com o arquivo e a linha de cada pedaço. */
class Montagem {
  readonly partes: string[] = [];
  readonly trechos: Trecho[] = [];
  tamanho = 0;

  adicionar(texto: string, arquivo: string, linha: number): void {
    if (!texto) return;
    this.trechos.push({ inicio: this.tamanho, fim: this.tamanho + texto.length, arquivo, linha });
    this.partes.push(texto);
    this.tamanho += texto.length;
  }
}

/** Expande os includes locais, guardando de que arquivo e linha veio cada trecho. */
export function expandirIncludes(
  principal: string, textos: ReadonlyMap<string, string>, avisos: AvisoImportacaoLatex[],
): TextoExpandido {
  const includes: string[] = [];
  const montagem = new Montagem();

  const incluir = (caminho: string, pilha: readonly string[], pastaBase: string): void => {
    if (pilha.includes(caminho)) throw new ErroImportacaoLatex(`Ciclo de includes encontrado em ${caminho}.`);
    if (pilha.length >= MAX_PROFUNDIDADE_INCLUDES) {
      throw new ErroImportacaoLatex(`O projeto tem mais de ${MAX_PROFUNDIDADE_INCLUDES} níveis de includes.`);
    }
    const fonte = textos.get(caminho) ?? '';
    if (montagem.tamanho + fonte.length > MAX_TEXTO_EXPANDIDO) {
      throw new ErroImportacaoLatex('O texto expandido excede o limite de 5 MB.');
    }
    const { texto, linhaInicial } = pilha.length ? corpoDoDocumento(fonte) : { texto: fonte, linhaInicial: 1 };
    const ehLiteral = criarRastreadorLiteral();

    linhasDe(texto).forEach((linha, indice) => {
      const numero = linhaInicial + indice;
      if (ehLiteral(linha)) { montagem.adicionar(linha, caminho, numero); return; }
      const corte = posicaoComentario(linha);
      const ativa = corte < 0 ? linha : linha.slice(0, corte);
      let cursor = 0;
      for (const achado of ativa.matchAll(INCLUDE)) {
        montagem.adicionar(ativa.slice(cursor, achado.index), caminho, numero);
        cursor = achado.index + achado[0].length;
        const pedido = lerPedido(achado, pastaBase, caminho);
        const alvo = localizar(pedido, textos);
        if (alvo === null) {
          avisos.push({ codigo: 'include_ausente', mensagem: `Arquivo incluído não encontrado: ${pedido.nome}`, arquivo: caminho, linha: numero });
          continue;
        }
        includes.push(alvo);
        if (includes.length > MAX_INCLUDES) throw new ErroImportacaoLatex(`O projeto tem mais de ${MAX_INCLUDES} includes.`);
        incluir(alvo, [...pilha, caminho], pedido.mudaPasta ? diretorioDe(alvo) : pastaBase);
      }
      montagem.adicionar(linha.slice(cursor), caminho, numero);
    });
  };

  incluir(principal, [], diretorioDe(principal));
  return { texto: montagem.partes.join(''), trechos: montagem.trechos, includes };
}

/** Arquivo e linha de uma posição do texto expandido. */
export function fonteDaPosicao({ trechos }: TextoExpandido, posicao: number): FonteLinha | null {
  let baixo = 0;
  let alto = trechos.length - 1;
  while (baixo <= alto) {
    const meio = (baixo + alto) >> 1;
    const trecho = trechos[meio];
    if (posicao < trecho.inicio) alto = meio - 1;
    else if (posicao >= trecho.fim) baixo = meio + 1;
    else return { arquivo: trecho.arquivo, linha: trecho.linha };
  }
  return null;
}
