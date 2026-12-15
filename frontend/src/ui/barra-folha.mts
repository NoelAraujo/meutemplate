// Parte pura da barra da folha: o que cada controle grava em `dados`.
import {
  DENSIDADES_FOLHA, FORMATOS_FOLHA, PAPEIS_FOLHA, ROTULO_FORMATO_FOLHA, VERSOES_FOLHA,
  densidadeDaFolha, formatoDaFolha, modeloDaFolha, papelDaFolha, versaoDaFolha,
} from '../blocks/folha-atividade.mts';

export const PAPEIS = [
  { id: PAPEIS_FOLHA.BRANCO, rotulo: 'Branco' },
  { id: PAPEIS_FOLHA.PAUTADO, rotulo: 'Pautado' },
  { id: PAPEIS_FOLHA.QUADRICULADO, rotulo: 'Quadriculado' },
  { id: PAPEIS_FOLHA.CALIGRAFIA, rotulo: 'Caligrafia' },
  { id: PAPEIS_FOLHA.MILIMETRADO, rotulo: 'Milimetrado' },
  { id: PAPEIS_FOLHA.PONTILHADO, rotulo: 'Pontilhado' },
] as const;

export const DENSIDADES = [
  { id: DENSIDADES_FOLHA.NORMAL, rotulo: 'Normal' },
  { id: DENSIDADES_FOLHA.COMPACTA, rotulo: 'Compacta' },
] as const;

export const FORMATOS = [
  { id: FORMATOS_FOLHA.PAGINA, rotulo: ROTULO_FORMATO_FOLHA.pagina },
  { id: FORMATOS_FOLHA.DUAS, rotulo: ROTULO_FORMATO_FOLHA.duas },
  { id: FORMATOS_FOLHA.A5, rotulo: ROTULO_FORMATO_FOLHA.a5 },
] as const;

export const VERSOES = VERSOES_FOLHA.map((id) => ({
  id, rotulo: id === '' ? 'Sem versão' : id === 'A' ? 'Versão A' : `Versão ${id} (embaralhada)`,
}));

/** Ações que não gravam um campo: o menu "Ações" da barra. */
export const ACOES = [
  { id: 'duplicar', rotulo: 'Duplicar folha' },
  { id: 'gabarito', rotulo: 'Gerar folha de gabarito' },
  { id: 'salvar-modelo', rotulo: 'Salvar como modelo…' },
  { id: 'inserir-modelo', rotulo: 'Inserir modelo salvo…' },
] as const;
export type AcaoDaFolha = (typeof ACOES)[number]['id'];

export type ControleDaFolha = 'modelo' | 'papel' | 'densidade' | 'formato' | 'versao';

/** O estado mostrado na barra, sempre normalizado (dado antigo ou estranho cai no padrão). */
export function estadoDaBarra(dados: Record<string, unknown> | undefined) {
  const d = dados ?? {};
  return {
    modelo: modeloDaFolha(d.modelo),
    papel: papelDaFolha(d.papel),
    densidade: densidadeDaFolha(d.densidade),
    formato: formatoDaFolha(d.formato),
    versao: versaoDaFolha(d.versao),
  };
}

/** O valor válido para gravar, ou null se não serve (nada é gravado). */
export function valorParaGravar(controle: ControleDaFolha, bruto: unknown): string | null {
  if (controle === 'modelo') return modeloDaFolha(bruto).id === bruto ? String(bruto) : null;
  const lista: ReadonlyArray<{ id: string }> = controle === 'papel' ? PAPEIS
    : controle === 'densidade' ? DENSIDADES : controle === 'formato' ? FORMATOS : VERSOES;
  return lista.some((p) => p.id === bruto) ? String(bruto) : null;
}
