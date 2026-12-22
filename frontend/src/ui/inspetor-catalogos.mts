// filepath: web/src/ui/inspetor-catalogos.mts
// Catálogos oficiais no inspetor (curso, programa, área, opção, unidade, cidade):
// as <option> com a cascata aplicada e o formulário genérico. HTML puro, sem
// depender do registro de mapas — por isso os mapas por perfil importam daqui.
import { esc } from '../esc.ts';
import { catalogoDeCurso, itensVisiveis } from '../perfis/cursos.mts';
import type { CatalogoDeCursos } from '../perfis/cursos.mts';
import type { BlocoInspetor } from './inspetor-campos.mts';

/**
 * Os cursos de graduação da UNIP, da FONTE ÚNICA dos catálogos
 * (`perfis/cursos.mts`). O inspetor da UNIP tem um seletor próprio, mais rico
 * (com o campo de curso personalizado); ele lê a lista daqui para não haver
 * duas cópias — as demais telas usam o seletor genérico de `htmlDosCatalogos`.
 */
export const itensDoCursoUnip: readonly string[] = catalogoDeCurso('tcc-unip', 'curso')?.itens ?? [];
export const catalogoCursoUnip = catalogoDeCurso('tcc-unip', 'curso');
export const catalogoCidadeUnip = catalogoDeCurso('tcc-unip', 'cidade');

export function opcoesUnip(catalogo: CatalogoDeCursos | null, atual: string, filtro = ''): string {
  if (!catalogo) return '';
  const chave = (texto: string): string => texto.normalize('NFD')
    .replace(/[\u0300-\u036f]/gu, '').trim().replace(/\s+/gu, ' ').toLocaleLowerCase('pt-BR');
  const visiveis = itensVisiveis(catalogo, filtro);
  const foraDaLista = Boolean(atual) && !visiveis.some((item) => chave(item) === chave(atual));
  const preservada = foraDaLista
    ? `<option value="${esc(atual)}" selected>${catalogo.itens.includes(atual) ? esc(atual) : `Personalizado: ${esc(atual)}`}</option>`
    : '';
  const opcoes = visiveis.map((item) => `<option value="${esc(item)}"${chave(item) === chave(atual) ? ' selected' : ''}>${esc(item)}</option>`).join('');
  return `<option value=""${atual ? '' : ' selected'}>— Selecione —</option>${preservada}${opcoes}`;
}

/** Rótulo do campo, para o formulário do catálogo. */
const ROTULO_DO_CATALOGO: Record<string, string> = {
  curso: 'Curso',
  programa: 'Programa de pós-graduação',
  area: 'Área de concentração',
  opcao: 'Opção',
  unidade: 'Unidade / campus',
};

/**
 * O formulário de um campo que tem CATÁLOGO OFICIAL (curso, programa, área,
 * opção, unidade). O `<select>` leva `data-key`, então quem grava é o mesmo
 * caminho de todo campo do inspetor — não há handler novo.
 *
 * A PROCEDÊNCIA do catálogo (unidade, cidade, fonte e data da conferência) NÃO
 * é mostrada: ela é registro nosso, mora em `perfis/cursos.mts` e em
 * `docs/arquitetura/CURSOS-E-PROGRAMAS.md`. O autor do trabalho quer escolher o
 * curso, não ler a nossa nota de manutenção.
 */
/**
 * As `<option>` de um catálogo — com a cascata aplicada e o valor atual
 * preservado.
 *
 * Exportada porque é usada em DOIS momentos: ao montar o formulário e ao
 * ATUALIZAR as opções na hora em que o campo que filtra muda (ver
 * `atualizarCascata`). Duas montagens diferentes divergiriam.
 */
export function opcoesDoCatalogo(catalogo: CatalogoDeCursos, atual: string, valorDoFiltro: unknown): string {
  const visiveis = itensVisiveis(catalogo, valorDoFiltro);
  const conhecido = catalogo.itens.includes(atual);
  // O valor que já está no bloco NUNCA some do formulário: se o filtro o esconde
  // (é de outra cidade), ele entra como a primeira opção.
  const foraDoFiltro = Boolean(atual) && !visiveis.includes(atual);
  const personalizado = foraDoFiltro
    ? `<option value="${esc(atual)}" selected>${conhecido ? esc(atual) : `Personalizado: ${esc(atual)}`}</option>`
    : '';
  const opcoes = visiveis
    .map((item) => `<option value="${esc(item)}"${item === atual ? ' selected' : ''}>${esc(item)}</option>`)
    .join('');
  return `<option value=""${atual ? '' : ' selected'}>— Selecione —</option>${personalizado}${opcoes}`;
}

export function htmlDoCatalogoDeCursos({ bloco, campo, catalogo, aberto }: {
  bloco: BlocoInspetor;
  campo: string;
  catalogo: CatalogoDeCursos;
  aberto: boolean;
}): string {
  const atual = String(bloco.dados?.[campo] ?? '').trim();
  const rotulo = ROTULO_DO_CATALOGO[campo] ?? campo;
  // CASCATA: se o catálogo depende de outro campo (na UNIFESP, a cidade), só os
  // itens daquele valor aparecem. Escolher São José dos Campos tira da lista os
  // programas da Escola Paulista de Medicina.
  const filtro = catalogo.filtro ? bloco.dados?.[catalogo.filtro.campo] : '';
  return `<details class="grupo-campos" data-grupo="catalogo-${esc(campo)}"${aberto ? ' open' : ''}>`
    + `<summary>${esc(catalogo.titulo)}</summary>`
    + '<div class="grupo-corpo">'
    + `<div class="campo"><label for="catalogo-${esc(campo)}">${esc(rotulo)}</label>`
    + `<select id="catalogo-${esc(campo)}" class="campo" data-key="${esc(campo)}" data-catalogo-campo="${esc(campo)}">`
    + opcoesDoCatalogo(catalogo, atual, filtro)
    + '</select></div>'
    + '</div></details>';
}
