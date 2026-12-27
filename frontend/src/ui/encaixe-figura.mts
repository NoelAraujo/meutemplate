// Parte pura do arrasto de fotos no Livro Editorial: onde a foto passa a estar
// na ordem do livro e que posição ela ganha. Não toca no DOM.
import { moverBloco, type BlocoMovivel } from './arrastar-blocos.mts';

/** Onde a foto foi solta. `antes`/`depois` dizem o lado do bloco alvo na leitura. */
export type Encaixe =
  | { tipo: 'texto' | 'fileira'; alvoId: string; lado: 'antes' | 'depois' }
  | { tipo: 'esquerda' | 'direita' | 'larga' | 'quadro' | 'lateral'; alvoId: string; lado?: 'antes' | 'depois' };

/** A posição escolhida na barra da foto, sem mudar o lugar dela na ordem. */
export type Posicao = 'texto' | 'esquerda' | 'direita' | 'larga' | 'quadro' | 'lateral';

const CAMPOS = ['posicaoEditorial', 'quadro', 'quadroPeso', 'figuraPosicao', 'galeria', 'galeriaAltura'] as const;

type Dados = Record<string, unknown>;

/** Os dados sem nenhuma marca de posição, mais o que a nova posição pede. */
function com(dados: Dados | undefined, novos: Dados): Dados {
  const limpos: Dados = { ...(dados ?? {}) };
  for (const campo of CAMPOS) delete limpos[campo];
  return { ...limpos, ...novos };
}

/** O quadro (faixa ou lateral) em que um bloco está, para quem cai junto dele. */
function quadroDe(b: BlocoMovivel | undefined): Dados | null {
  const d = (b?.dados ?? {}) as Dados;
  if (!d.posicaoEditorial) return null;
  return Object.fromEntries(['posicaoEditorial', 'quadro', 'quadroPeso']
    .filter((c) => d[c]).map((c) => [c, d[c]]));
}

function dadosDaPosicao(posicao: Posicao, id: string): Dados {
  if (posicao === 'esquerda' || posicao === 'direita' || posicao === 'larga') return { figuraPosicao: posicao };
  if (posicao === 'quadro') return { posicaoEditorial: 'faixa', quadro: `quadro-${id}` };
  if (posicao === 'lateral') return { posicaoEditorial: 'lateral', quadro: `quadro-${id}` };
  return {};
}

const trocar = <T extends BlocoMovivel>(blocos: readonly T[], id: string, dados: Dados): T[] =>
  blocos.map((b) => (b.id === id ? { ...b, dados } as T : b));

const iguais = (a: Dados, b: Dados): boolean => Object.keys({ ...a, ...b }).every((k) => a[k] === b[k]);

export function posicionarFigura<T extends BlocoMovivel>(blocos: readonly T[], id: string, posicao: Posicao): T[] | null {
  const figura = blocos.find((b) => b.id === id);
  if (!figura) return null;
  const dados = com(figura.dados as Dados, dadosDaPosicao(posicao, id));
  return iguais(dados, (figura.dados ?? {}) as Dados) ? null : trocar(blocos, id, dados);
}

export function encaixarFigura<T extends BlocoMovivel>(blocos: readonly T[], id: string, encaixe: Encaixe): T[] | null {
  const figura = blocos.find((b) => b.id === id);
  const alvo = blocos.find((b) => b.id === encaixe.alvoId);
  if (!figura || !alvo || figura === alvo) return null;
  const { tipo } = encaixe;
  // Contornar e abrir a página valem a partir do bloco alvo; o quadro fecha depois dele.
  const lado = encaixe.lado ?? (tipo === 'quadro' || tipo === 'lateral' ? 'depois' : 'antes');
  const movidos = moverBloco(blocos, id, { onde: lado, alvoId: alvo.id! }) ?? [...blocos];
  const atual = movidos.find((b) => b.id === id)!;
  const caixa = quadroDe(alvo);
  let novos: Dados;
  let saida: T[] = movidos;
  if (tipo === 'quadro' || tipo === 'lateral') {
    const posicao = tipo === 'quadro' ? 'faixa' : 'lateral';
    novos = caixa?.posicaoEditorial === posicao ? caixa : dadosDaPosicao(tipo, id);
  } else if (caixa && tipo !== 'larga') {
    // Solta dentro de um quadro: passa a fazer parte dele.
    novos = caixa;
  } else if (tipo === 'fileira') {
    const nome = String((alvo.dados as Dados)?.galeria || `fileira-${alvo.id}`);
    const altura = (alvo.dados as Dados)?.galeriaAltura;
    novos = { galeria: nome, ...(altura ? { galeriaAltura: altura } : {}) };
    saida = trocar(movidos, alvo.id!, com(alvo.dados as Dados, novos));
  } else {
    novos = dadosDaPosicao(tipo, id);
  }
  const dados = com(atual.dados as Dados, novos);
  const mesmaOrdem = movidos.every((b, i) => b.id === blocos[i].id);
  if (mesmaOrdem && saida === movidos && iguais(dados, (figura.dados ?? {}) as Dados)) return null;
  return trocar(saida, id, dados);
}
