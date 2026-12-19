import { diretorioDe, extensaoDe, juntarCaminho } from './caminhos.mts';
import { removerComentarios } from './leitura.mts';

/** Segue dependências locais na ordem do preâmbulo, sem executar comandos do pacote. */
export function pacotesLocais(principal: string, documento: string, arquivos: ReadonlyMap<string, string>): Map<string, string> {
  const raiz = diretorioDe(principal);
  const lidos = new Set<string>();
  const estilos = new Map<string, string>();
  const importar = /\\(documentclass|LoadClass(?:WithOptions)?|usepackage|RequirePackage(?:WithOptions)?|input)\s*(?:\[[^\]]*\]\s*)?\{([^{}]+)\}/gu;

  function visitar(origem: string, texto: string, nivel: number): void {
    if (nivel > 32) return;
    for (const [, comando, lista] of texto.matchAll(importar)) {
      const classe = comando === 'documentclass' || comando.startsWith('LoadClass');
      for (const item of lista.split(',')) {
        let nome = item.trim();
        if (!nome || nome.includes('\\')) continue;
        if (!extensaoDe(nome)) nome += classe ? '.cls' : '.sty';
        const caminho = [juntarCaminho(raiz, nome), juntarCaminho(diretorioDe(origem), nome)]
          .find((valor): valor is string => !!valor && arquivos.has(valor));
        if (!caminho || lidos.has(caminho)) continue;
        lidos.add(caminho);
        const conteudo = removerComentarios(arquivos.get(caminho)!).split(/\\endinput\b/u, 1)[0];
        visitar(caminho, conteudo, nivel + 1);
        estilos.set(caminho, conteudo);
      }
    }
  }
  visitar(principal, documento.split(/\\begin\s*\{document\}/u, 1)[0], 0);
  return estilos;
}
