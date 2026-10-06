// Busca, filtros e agrupamento do seletor de templates.
//
// Tudo aqui é função pura sobre o catálogo de perfis: o modal só desenha o
// resultado. Assim a regra de "o que aparece quando eu digito — tese" pode ser
// testada no Node, sem DOM e sem carregar CSS nenhum.

import type { CatalogoDePerfis, IdentidadeDeGrupo, PerfilDocumento } from '../perfis/documento.mts';

/** Um grupo do resultado: o rótulo e os templates que sobraram nele. */
export interface GrupoDeTemplates {
  grupo: string;
  templates: readonly PerfilDocumento[];
}

/** Um grupo com a identidade visual e a contagem, para o cartão de entrada. */
export interface InstituicaoDeTemplates {
  grupo: string;
  total: number;
  identidade: IdentidadeDeGrupo;
  /** O template em uso está neste grupo? Marca o cartão de entrada. */
  contemAtivo: boolean;
}

/** O que o usuário pediu no modal. `grupo: null` é "todos". */
export interface FiltroDeTemplates {
  busca?: string;
  grupo?: string | null;
}

/**
 * Dobra o texto para comparar sem acento e sem caixa.
 *
 * "Pós-Graduação" e "pos graduacao" precisam casar: quem digita a busca não
 * quer acertar o acento do catálogo. O `NFD` separa a letra do acento e o
 * intervalo `\u0300-\u036f` apaga as marcas que sobraram.
 */
export function dobrarTexto(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/** Os termos que a busca de UM template enxerga (nome, grupo, descrição, termos). */
export function agulhasDoTemplate(perfil: PerfilDocumento): string[] {
  return [perfil.nome, perfil.id, perfil.grupo, perfil.descricao, ...perfil.termos]
    .map(dobrarTexto)
    .filter(Boolean);
}

/**
 * A busca casa por pedaços: cada palavra digitada precisa aparecer em algum
 * termo. "tese ita" acha "Tese ITA"; "pos grad" acha a descrição com
 * "pós-graduação" (o hífen vira separador de palavras na comparação).
 */
export function combinaBusca(perfil: PerfilDocumento, busca: string): boolean {
  const palavras = dobrarTexto(busca).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (!palavras.length) return true;
  const alvo = agulhasDoTemplate(perfil).join(' ');
  return palavras.every((palavra) => alvo.includes(palavra));
}

/** Os grupos do catálogo, na ordem em que aparecem, sem repetição. */
export function gruposDoCatalogo(catalogo: CatalogoDePerfis): string[] {
  const vistos: string[] = [];
  for (const perfil of catalogo) {
    if (!vistos.includes(perfil.grupo)) vistos.push(perfil.grupo);
  }
  return vistos;
}

/**
 * Quantos templates cada grupo tem no catálogo inteiro.
 *
 * Serve para o filtro mostrar "ITA (2)" e para esconder um grupo que ficou
 * vazio — um botão de filtro que não acha nada é ruído.
 */
export function contagemPorGrupo(catalogo: CatalogoDePerfis): Array<{ grupo: string; total: number }> {
  return gruposDoCatalogo(catalogo).map((grupo) => ({
    grupo,
    total: catalogo.filter((perfil) => perfil.grupo === grupo).length,
  }));
}

/**
 * Filtra e agrupa o catálogo para o modal.
 *
 * Devolve `[]` (e não um grupo vazio) quando nada casa: o modal mostra o aviso
 * de "nenhum template", que é diferente de "este grupo está vazio".
 */
export function filtrarTemplates(catalogo: CatalogoDePerfis, filtro: FiltroDeTemplates = {}): GrupoDeTemplates[] {
  const busca = filtro.busca ?? '';
  const grupo = filtro.grupo ?? null;
  const escolhidos = catalogo.filter((perfil) =>
    (grupo == null || perfil.grupo === grupo) && combinaBusca(perfil, busca));
  const grupos: GrupoDeTemplates[] = [];
  for (const perfil of escolhidos) {
    const atual = grupos.find((item) => item.grupo === perfil.grupo);
    if (atual) (atual.templates as PerfilDocumento[]).push(perfil);
    else grupos.push({ grupo: perfil.grupo, templates: [perfil] });
  }
  return grupos;
}

/** Quantos templates o resultado traz, somando todos os grupos. */
export function totalDeTemplates(grupos: readonly GrupoDeTemplates[]): number {
  return grupos.reduce((soma, item) => soma + item.templates.length, 0);
}

/**
 * A placa em que o logo é desenhado quando o grupo não declara `fundo`.
 *
 * É CLARA nos dois temas de propósito (ver o comentário do `.template-icone` em
 * `css/ui.css`): no tema escuro, uma superfície que acompanha o tema engolia os
 * logos de traço escuro — o escudo do ITA media 1,1:1 e o do UNIFESP 1,8:1.
 */
export const PLACA_PADRAO_DO_LOGO = '#FFFFFF';

/**
 * Luminância relativa de uma cor `#rrggbb` (WCAG 2.x).
 */
function luminancia(hex: string): number {
  const canais = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * canais[0] + 0.7152 * canais[1] + 0.0722 * canais[2];
}

/** Razão de contraste WCAG entre duas cores `#rrggbb` (1:1 a 21:1). */
export function razaoDeContraste(a: string, b: string): number {
  const la = luminancia(a);
  const lb = luminancia(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/**
 * O contraste entre a cor dominante do logo e a superfície em que ele é
 * desenhado, ou `null` quando o grupo não declara a cor do logo (aí não há o
 * que conferir).
 *
 * Existe para o teste `o logo tem contraste suficiente na superfície` barrar
 * um logo claro num fundo claro — foi o que aconteceu com o amarelo do UNIP,
 * que sobre o papel tem 1,2:1, e é ilegível. O mínimo para elemento gráfico
 * pela WCAG é 3:1.
 */
export function contrasteDoLogo(identidade: IdentidadeDeGrupo): number | null {
  if (!identidade.logoCor) return null;
  return razaoDeContraste(identidade.logoCor, identidade.fundo ?? PLACA_PADRAO_DO_LOGO);
}

/**
 * Os grupos como cartões de entrada do modal: identidade visual, contagem e se
 * o template em uso está ali.
 *
 * A identidade sai do primeiro perfil de cada grupo (o catálogo a repete em
 * todos os perfis do mesmo grupo), e `contemAtivo` é o que deixa o cartão da
 * instituição já mostrar onde o documento está — sem isso, a primeira tela não
 * diz nada sobre o estado atual.
 */
export function instituicoesDoCatalogo(catalogo: CatalogoDePerfis, ativo = ''): InstituicaoDeTemplates[] {
  const instituicoes: InstituicaoDeTemplates[] = [];
  for (const perfil of catalogo) {
    const atual = instituicoes.find((item) => item.grupo === perfil.grupo);
    if (atual) {
      atual.total += 1;
      atual.contemAtivo ||= perfil.id === ativo;
    } else {
      instituicoes.push({
        grupo: perfil.grupo,
        total: 1,
        identidade: perfil.identidade,
        contemAtivo: perfil.id === ativo,
      });
    }
  }
  return instituicoes;
}
