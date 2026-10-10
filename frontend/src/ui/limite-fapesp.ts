import type { LimiteFapesp } from '../perfis/limite-fapesp.mts';

/** Indicador persistente fora das folhas e da impressão. */
export function criarIndicadorLimiteFapesp(): (limite: LimiteFapesp | null) => void {
  let indicador: HTMLElement | null = null;
  let anterior = '';
  return (limite) => {
    if (!limite) { if (indicador) indicador.hidden = true; anterior = ''; return; }
    if (!indicador) {
      const lista = document.getElementById('lista-blocos');
      const painel = document.getElementById('aba-estrutura') ?? lista?.parentElement;
      if (!painel) throw new Error('Painel de estrutura ausente para o indicador FAPESP');
      indicador = document.createElement('div');
      indicador.id = 'fapesp-limite-paginas';
      indicador.className = 'fapesp-limite-paginas';
      indicador.setAttribute('role', 'status');
      indicador.setAttribute('aria-live', 'polite');
      painel.prepend(indicador);
    }
    indicador.hidden = false;
    indicador.dataset.excedido = String(limite.excedido);
    const texto = JSON.stringify(limite);
    if (texto === anterior) return;
    anterior = texto;
    indicador.innerHTML = `<strong>Conteúdo: ${limite.conteudo} de ${limite.limite} páginas</strong>`
      + (limite.excedido ? `<p>Limite excedido em ${limite.excesso} ${limite.excesso === 1 ? 'página' : 'páginas'}. Reduza o conteúdo antes da submissão.</p>` : '')
      + `<small>Fora da contagem: ${limite.folhasDeRosto} folhas de rosto e ${limite.bibliografia} páginas de bibliografia. Orçamento separado no SAGe.</small>`
      + '<a href="https://fapesp.br/10408/roteiro-para-formatacao-do-projeto-de-pesquisa-auxilio-a-pesquisa-regular" target="_blank" rel="noopener noreferrer">Regra do Auxílio Regular ↗</a>';
  };
}
