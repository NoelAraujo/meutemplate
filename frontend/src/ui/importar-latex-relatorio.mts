/** Relatório da importação LaTeX na tela, montado só com `textContent`. */
import { relatorioEmTexto } from '../latex/relatorio.mts';
import type { ItemDoRelatorio, RelatorioImportacao } from '../latex/relatorio.mts';

const ITENS_NA_TELA = 100;

function elemento<K extends keyof HTMLElementTagNameMap>(tag: K, conteudo: string): HTMLElementTagNameMap[K] {
  return Object.assign(document.createElement(tag), { textContent: conteudo });
}

function secao(titulo: string, itens: readonly ItemDoRelatorio[]): HTMLElement[] {
  if (!itens.length) return [];
  const detalhes = document.createElement('details');
  const lista = document.createElement('ul');
  for (const { descricao, conteudo, origem } of itens.slice(0, ITENS_NA_TELA)) {
    const item = elemento('li', `${origem ? `${origem} — ` : ''}${descricao}`);
    if (conteudo) item.append(elemento('pre', conteudo));
    lista.append(item);
  }
  detalhes.append(elemento('summary', `${titulo} (${itens.length})`), lista);
  if (itens.length > ITENS_NA_TELA) {
    detalhes.append(elemento('p', `Mais ${itens.length - ITENS_NA_TELA} no relatório completo.`));
  }
  return [detalhes];
}

function baixar(texto: string, nome: string): void {
  const url = URL.createObjectURL(new Blob([texto], { type: 'text/plain;charset=utf-8' }));
  Object.assign(document.createElement('a'), { href: url, download: nome }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function elementoDoRelatorio(relatorio: RelatorioImportacao, arquivoPrincipal: string): HTMLElement {
  const raiz = document.createElement('section');
  raiz.className = 'latex-relatorio';
  const botao = Object.assign(elemento('button', 'Baixar relatório completo'), { type: 'button', className: 'botao' });
  botao.addEventListener('click', () => baixar(relatorioEmTexto(relatorio, arquivoPrincipal), 'relatorio-importacao-latex.txt'));
  raiz.append(
    ...secao('Avisos', relatorio.avisos),
    ...secao('Preservado como LaTeX', relatorio.preservados),
    ...secao('Não importado', relatorio.ignorados),
    botao,
  );
  return raiz;
}
