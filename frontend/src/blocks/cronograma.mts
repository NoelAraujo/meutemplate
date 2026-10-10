/** Grade de Gantt: atividades e períodos descontínuos, sem dependência do DOM. */
export interface AtividadeCronograma { nome: string; periodos: number[] }
export interface ModeloCronograma { quantidade: number; unidade: string; atividades: AtividadeCronograma[] }
export function modeloCronograma(dados: Record<string, unknown> = {}): ModeloCronograma {
  const valor = Number(dados.periodos);
  const quantidade = Number.isFinite(valor) ? Math.max(1, Math.min(36, Math.trunc(valor))) : 12;
  const unidade = ['Mês', 'Bimestre', 'Trimestre', 'Semestre', 'Ano'].includes(String(dados.unidade)) ? String(dados.unidade) : 'Trimestre';
  const atividades = String(dados.atividades ?? '').split(/\r?\n/).filter(l => l.trim()).map(linha => {
    const separador = linha.lastIndexOf('|');
    const nome = (separador < 0 ? linha : linha.slice(0, separador)).trim();
    const marcados = new Set<number>();
    for (const trecho of (separador < 0 ? '' : linha.slice(separador + 1)).split(',')) {
      const match = trecho.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);
      if (!match) continue;
      const inicio = Number(match[1]), fim = Number(match[2] ?? match[1]);
      for (let p = Math.max(1, inicio); p <= Math.min(quantidade, fim); p++) marcados.add(p);
    }
    return { nome, periodos: [...marcados].sort((a, b) => a - b) };
  });
  return { quantidade, unidade, atividades };
}
export function alternarPeriodo(dados: Record<string, unknown>, linha: number, periodo: number): string | null {
  const modelo = modeloCronograma(dados);
  if (!Number.isInteger(linha) || !Number.isInteger(periodo) || !modelo.atividades[linha] || periodo < 1 || periodo > modelo.quantidade) return null;
  const atividade = modelo.atividades[linha];
  atividade.periodos = atividade.periodos.includes(periodo) ? atividade.periodos.filter(p => p !== periodo) : [...atividade.periodos, periodo].sort((a, b) => a - b);
  return modelo.atividades.map(a => `${a.nome} | ${a.periodos.join(', ')}`).join('\n');
}

export function serializarAtividades(atividades: AtividadeCronograma[]): string {
  return atividades.map(a => `${a.nome} | ${a.periodos.join(', ')}`).join('\n');
}
export function renomearAtividade(dados: Record<string, unknown>, linha: number, nome: string): string | null {
  const modelo = modeloCronograma(dados);
  if (!Number.isInteger(linha) || !modelo.atividades[linha]) return null;
  modelo.atividades[linha].nome = nome.replace(/\s+/gu, ' ').trim();
  return serializarAtividades(modelo.atividades);
}
export function descricoesDoCronograma(dados: Record<string, unknown>): string[] {
  const origem = Array.isArray(dados.descricoes) ? dados.descricoes : [];
  return modeloCronograma(dados).atividades.map((_, i) => String(origem[i] ?? ''));
}
export function editarAtividades(dados: Record<string, unknown>, acao: string, linha = -1): { atividades: string; descricoes: string[]; foco: number } | null {
  const { atividades } = modeloCronograma(dados);
  const descricoes = descricoesDoCronograma(dados);
  if (acao === 'adicionar') {
    atividades.push({nome: 'Nova atividade', periodos: []});
    descricoes.push('');
    return { atividades: serializarAtividades(atividades), descricoes, foco: atividades.length - 1 };
  }
  if (!Number.isInteger(linha) || !atividades[linha]) return null;
  if (acao === 'remover') {
    if (atividades.length <= 1) return null;
    atividades.splice(linha, 1);
    descricoes.splice(linha, 1);
    return { atividades: serializarAtividades(atividades), descricoes, foco: Math.min(linha, atividades.length - 1) };
  }
  const destino = acao === 'subir' ? linha - 1 : acao === 'descer' ? linha + 1 : -1;
  if (destino < 0 || destino >= atividades.length) return null;
  [atividades[linha], atividades[destino]] = [atividades[destino], atividades[linha]];
  [descricoes[linha], descricoes[destino]] = [descricoes[destino], descricoes[linha]];
  return { atividades: serializarAtividades(atividades), descricoes, foco: destino };
}
