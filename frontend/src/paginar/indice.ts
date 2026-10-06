// Preenche as PÁGINAS de cada cabeçalho do índice.
//
// O índice nasce antes da numeração (como o sumário) e as páginas de cada termo
// só existem depois de `numerarFolios` — esta etapa roda no fim do `paginar()`,
// quando toda folha já tem o seu número. O que ela faz:
//
//   1. monta o TEXTO de cada folha (o do índice fica de fora, senão o cabeçalho
//      acharia a si mesmo);
//   2. procura cada alvo nesse texto (`paginasPorAlvos`) — o subcabeçalho exige
//      o pai E ele mesmo na mesma folha;
//   3. escreve o resultado no gancho `[data-indice-termo]` da entrada, com as
//      faixas de páginas consecutivas da NBR 6034 §6.12 a);
//   4. marca as folhas de CONTINUAÇÃO do índice (§6.8: repetir o cabeçalho e
//      dizer "continuação") — só aqui se sabe onde a folha cortou a lista.
//
// A fatia do índice é um objeto com `html` simples (não um getter), então o
// texto pode ser reescrito aqui — é o que permite o gancho existir antes.
import { TIPO_BLOCO } from '../constants.ts';
import {
  entradasDoIndice, paginasDoIndice, paginasPorAlvos, textoDeHTML,
} from '../blocks/indice.mts';

/** O texto de uma folha, para a busca dos termos. */
function textoDaFolha(pagina: any): string {
  if (pagina.paginaEspecial) return textoDeHTML(pagina.paginaEspecial.html);
  const partes = [pagina.capitulo || ''];
  for (const coluna of [pagina.nota, pagina.texto]) {
    for (const item of coluna?.itens || []) partes.push(item.f?.html || '');
  }
  if (pagina.prancha?.html) partes.push(pagina.prancha.html);
  return textoDeHTML(partes.join(' '));
}

/**
 * A folha carrega um pedaço DESTE bloco?
 *
 * Não dá para usar o `capituloId`: o paginador só o marca na folha de ABERTURA
 * do capítulo — as folhas de continuação saem sem ele, e o índice de várias
 * folhas ficaria com uma só. O `<ul>` do índice leva `data-id` em toda fatia, e
 * é isso que identifica as folhas dele.
 */
function folhaDoBloco(pagina: any, id: string): boolean {
  const agulha = `data-id="${id}"`;
  for (const coluna of [pagina.nota, pagina.texto]) {
    for (const item of coluna?.itens || []) {
      if (String(item.f?.html ?? '').includes(agulha)) return true;
    }
  }
  return false;
}

export function preencherIndice(paginas: any[], doc: any): void {
  const bloco = (doc?.blocks || []).find((b: any) => b.tipo === TIPO_BLOCO.INDICE);
  if (!bloco) return;
  // O pai entra como termo de busca, mas não é alvo: quem leva páginas é o
  // cabeçalho e o subcabeçalho, cada um com o seu gancho.
  const entradas = entradasDoIndice(bloco.dados?.termos).filter((entrada) => !entrada.remissiva);
  if (!entradas.length) return;

  const mapa = paginasPorAlvos(paginas.map((pagina) => ({
    // O número que sai impresso é o do fólio (a UNIP imprime um número próprio,
    // sem contar todas as folhas).
    numero: pagina.numeroImpresso ?? pagina.numero,
    texto: textoDaFolha(pagina),
    // As folhas do próprio índice ficam de fora: senão o cabeçalho acharia a si
    // mesmo (a lista de termos está impressa nelas).
    indice: folhaDoBloco(pagina, bloco.id),
  })), entradas);

  // O gancho do subcabeçalho é qualificado pelo pai (`cupim>combate`) e o `>`
  // sai do HTML como `&gt;` — sem desescapar, o mapa não acharia a entrada e o
  // subcabeçalho sairia sempre sem página.
  const desescapar = (valor: string): string => valor
    .replace(/&lt;/gu, '<').replace(/&gt;/gu, '>')
    .replace(/&quot;/gu, '"').replace(/&#39;/gu, "'")
    .replace(/&amp;/gu, '&');
  const gancho = /<b class="indice-paginas" data-indice-termo="([^"]*)"><\/b>/gu;
  let folhasDoIndice = 0;
  for (const pagina of paginas) {
    for (const coluna of [pagina.nota, pagina.texto]) {
      for (const item of coluna?.itens || []) {
        const html = item.f?.html;
        if (typeof html !== 'string' || !html.includes('data-indice-termo')) continue;
        item.f.html = html.replace(gancho,
          (_tudo, chave) => `<b class="indice-paginas">${paginasDoIndice(mapa.get(desescapar(chave)) ?? []).join(', ')}</b>`);
      }
    }
  }

  // NBR 6034 §6.8: a folha que CONTINUA o índice repete o cabeçalho e diz
  // "continuação". A primeira folha do índice não leva marca nenhuma — o título
  // dela é o cabeçalho do próprio elemento.
  const titulo = String(bloco.dados?.titulo ?? '').trim() || 'Índice';
  for (const pagina of paginas) {
    if (!folhaDoBloco(pagina, bloco.id)) continue;
    folhasDoIndice += 1;
    if (folhasDoIndice === 1) continue;
    const marca = `<p class="indice-continuacao">${titulo} (continuação)</p>`;
    for (const coluna of [pagina.texto, pagina.nota]) {
      const item = coluna?.itens?.[0];
      if (item?.f && typeof item.f.html === 'string') { item.f.html = marca + item.f.html; break; }
    }
  }
}
