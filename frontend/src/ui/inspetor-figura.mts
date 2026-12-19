import { figuraDaAcao, htmlDoControle, opcoesPara, tipoEscolhido } from './figura-controles.mts';
import type { AcaoFigura, CargaFigura, OpcaoFigura } from './figura-controles.mts';
import type { BlocoInspetor } from './inspetor-campos.mts';

function tipoDaFigura(figura: unknown): unknown {
  if (typeof figura !== 'object' || figura === null || !('tipo' in figura)) return undefined;
  return figura.tipo;
}

export function criarControleFigura({
  elInspetor, estado, redesenhar, alvoDaFigura, consultar = opcoesPara,
}: {
  elInspetor: HTMLElement;
  estado: {
    blocoPorId(id: string): BlocoInspetor | null | undefined;
    checkpoint(): void;
    updateDados(id: string, campo: string, valor: unknown): void;
  };
  redesenhar(opcoes?: { inspetor?: boolean }): void;
  alvoDaFigura(): BlocoInspetor | null;
  consultar?: typeof opcoesPara;
}) {
  // O bloco Equação é o ÚNICO que oferece figura, e só ele: `$...$` no meio do
  // texto e `$$...$$` dentro de um parágrafo não ganham a opção.
  //
  // A lista de figuras vem do motor (6 MB, carregado na primeira vez), então o
  // desenho é em duas etapas: a caixa sai já com "procurando…" e, quando a
  // resposta chega, troca-se SÓ a caixa — nunca o inspetor inteiro, que pode
  // estar com o cursor num campo.
  const cargasDaFigura = new Map<string, CargaFigura & { latex: string }>();
  const buscandoFigura = new Set<string>();

  function caixaDaFigura(b: BlocoInspetor): string {
    return htmlDoControle({
      figura: b.dados.figura,
      latex: String(b.dados.latex ?? ''),
      carga: cargasDaFigura.get(b.id) || { estado: 'carregando' },
    });
  }

  function repintarCaixaDaFigura(): void {
    const caixa = elInspetor.querySelector('[data-figura-caixa]');
    const b = alvoDaFigura();
    if (!caixa || !b) return;
    caixa.outerHTML = caixaDaFigura(b);
  }

  /** Busca (uma vez por LaTeX) as figuras que a equação aceita. */
  function buscarFigurasDaEquacao(b: BlocoInspetor | null): void {
    if (!b) return;
    const latex = String(b.dados.latex ?? '').trim();
    const chave = `${b.id}\u0000${latex}`;
    if (buscandoFigura.has(chave)) return;
    buscandoFigura.add(chave);
    const anterior = cargasDaFigura.get(b.id);
    if (anterior?.latex !== latex) {
      cargasDaFigura.set(b.id, { estado: 'carregando', latex });
      repintarCaixaDaFigura();
    }
    consultar(latex).then((resultado) => {
      buscandoFigura.delete(chave);
      // A equação pode ter mudado (ou o bloco sumido) enquanto o motor carregava.
      const atual = estado.blocoPorId(b.id);
      if (!atual || String(atual.dados.latex ?? '').trim() !== latex) return;
      cargasDaFigura.set(b.id, resultado.erro
        ? { estado: 'erro', mensagem: resultado.erro, latex }
        : { estado: 'pronto', opcoes: resultado.opcoes, motivo: resultado.motivo, latex });
      repintarCaixaDaFigura();
    });
  }

  /** O candidato do tipo escolhido: é dele que sai o padrão do `enforce1to1` e
   *  o nome das variáveis dos campos de janela/domínio. */
  function candidatoDaFigura(b: BlocoInspetor, tipo: unknown): OpcaoFigura['candidate'] | null {
    const carga = cargasDaFigura.get(b.id);
    return carga?.estado === 'pronto'
      ? carga.opcoes?.find((opcao) => opcao.id === tipo)?.candidate ?? null
      : null;
  }

  /** Grava a figura decidida pela ação e redesenha a folha — e a caixa, quando
   *  a ação muda o que ela mostra (gerar, trocar de tipo, remover, altura). Uma
   *  CONFIGURAÇÃO não remonta a caixa: os controles já mostram o que o usuário
   *  acabou de mexer, e remontar tiraria o foco de quem alterna várias
   *  caixinhas seguidas. */
  function aplicarAcaoDeFigura(b: BlocoInspetor, acao: AcaoFigura): void {
    const decisao = figuraDaAcao({
      acao: acao.acao,
      altura: acao.altura,
      tipo: tipoEscolhido(elInspetor),
      figura: b.dados.figura,
      chave: acao.chave,
      valor: acao.valor,
      candidate: candidatoDaFigura(b, tipoDaFigura(b.dados.figura)),
    });
    if (!decisao.mudou) return;
    estado.checkpoint();
    estado.updateDados(b.id, 'figura', decisao.figura);
    redesenhar(decisao.repintar ? { inspetor: true } : undefined);
  }

  function aoAlterarEquacao(b: BlocoInspetor): void {
    repintarCaixaDaFigura();
    const latex = String(b.dados.latex ?? '').trim();
    if (cargasDaFigura.get(b.id)?.latex === latex) return;
    cargasDaFigura.delete(b.id);
    buscarFigurasDaEquacao(b);
  }

  return { caixaDaFigura, buscarFigurasDaEquacao, aplicarAcaoDeFigura, aoAlterarEquacao };
}
