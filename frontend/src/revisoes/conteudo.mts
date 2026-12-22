/** Metadados de revisão são histórico/discussão, nunca conteúdo publicável. */
export function ehMetadadoRevisao(chave: string): boolean {
  return ['_revisao_', '_revisaoResposta_', '_revisaoAceita_', '_revisaoRecusada_', '_revisaoResolvida_', '_revisaoSelo', '_revisaoRodada_'].some(prefixo => chave.startsWith(prefixo));
}
export function textosSemRevisoes(dados: unknown): string[] {
  const textos: string[] = [];
  const visitar = (valor: unknown): void => {
    if (typeof valor === 'string') textos.push(valor);
    else if (Array.isArray(valor)) valor.forEach(visitar);
    else if (valor && typeof valor === 'object') {
      for (const [chave, filho] of Object.entries(valor)) if (!ehMetadadoRevisao(chave)) visitar(filho);
    }
  };
  visitar(dados);
  return textos;
}
