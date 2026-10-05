import { tiposDoPerfil } from '../blocks/catalogo.mts';
import { parsear } from '../projeto.mts';
import type { PastaLocal } from '../ui/armazem.mts';
import { gerarSchema } from './schema.mts';
import { montarInstrucoes, VERSAO_INSTRUCOES } from './instrucoes.mts';

export const VERSAO_ARQUIVOS_INSTRUCOES = Number(VERSAO_INSTRUCOES.match(/v(\d+)$/u)?.[1] ?? 1);
const MARCADOR = `gerado pelo editor Artbook: instrucoes v${VERSAO_ARQUIVOS_INSTRUCOES}`;

export interface ResultadoInstrucoesPasta {
  criados: string[];
  atualizados: string[];
  preservados: string[];
  erros: Array<{ arquivo: string; mensagem: string }>;
}

function conteudoDosArquivos(textoProjeto: string): Record<string, string> {
  const lido = parsear(textoProjeto);
  const perfil = lido.ok ? String(lido.projeto.estilo?.id || 'artbook') : 'artbook';
  const tipos = tiposDoPerfil(perfil);
  const referencias = lido.ok
    ? (lido.projeto.blocks ?? []).filter((bloco) => bloco.tipo === 'referencia')
      .map((bloco) => String(bloco.dados?.chave || '')).filter(Boolean)
    : [];
  const listaTipos = tipos.map((tipo) => {
    const campos = tipo.campos.map(({ chave }) => chave).join(', ');
    return `- ${tipo.tipo}${tipo.chaveCurta ? ` (chave ${tipo.chaveCurta})` : ''}: ${tipo.descricao}; campos: ${campos}.`;
  }).join('\n');
  const refs = referencias.length ? referencias.join(', ') : '(nenhuma referência cadastrada)';
  const agents = `<!-- ${MARCADOR} -->
# Instruções para agentes de edição do Artbook

${montarInstrucoes()}

PERFIL DO PROJETO
O perfil ativo é \`${perfil}\`. Preserve os metadados do projeto e use apenas os tipos listados para esse perfil.

TIPOS E CAMPOS DISPONÍVEIS
${listaTipos}

REFERÊNCIAS JÁ CADASTRADAS
${refs}

EDIÇÃO NA PASTA
O arquivo principal é \`projeto.ndjson\`; cada linha é um objeto JSON. Depois de alterar o arquivo, recarregue o editor para conferir o resultado. Não apague \`projeto.ndjson.backup\`: ele guarda a versão anterior ao último salvamento.
`;
  const claude = `<!-- ${MARCADOR} -->\n@AGENTS.md`;
  return {
    'AGENTS.md': agents,
    'CLAUDE.md': claude,
    'artbook.schema.json': JSON.stringify(gerarSchema(), null, 2) + '\n',
  };
}

function marcadorVersao(arquivo: string, texto: string): number | null {
  let conteudo = texto;
  if (arquivo === 'artbook.schema.json') {
    try { conteudo = String((JSON.parse(texto) as { $comment?: unknown }).$comment ?? ''); }
    catch { return null; }
  }
  const versao = conteudo.match(/gerado pelo editor Artbook: instrucoes v(\d+)/u)?.[1];
  return versao ? Number(versao) : null;
}

function nomeDoErro(erro: unknown): string {
  return String((erro as { name?: unknown } | null)?.name ?? '');
}

/** Atualiza instruções antigas sem tocar arquivos personalizados pelo aluno. */
export async function sincronizarInstrucoesPasta(
  pasta: PastaLocal,
  textoProjeto: string,
): Promise<ResultadoInstrucoesPasta> {
  const resultado: ResultadoInstrucoesPasta = { criados: [], atualizados: [], preservados: [], erros: [] };
  const arquivos = conteudoDosArquivos(textoProjeto);
  for (const [nome, conteudo] of Object.entries(arquivos)) {
    let atual: string | null = null;
    try {
      const handle = await pasta.getFileHandle(nome);
      atual = await (await handle.getFile()).text();
    } catch (erro) {
      if (nomeDoErro(erro) !== 'NotFoundError') {
        resultado.erros.push({ arquivo: nome, mensagem: String((erro as Error)?.message ?? erro) });
        continue;
      }
    }
    const versaoAtual = atual === null ? null : marcadorVersao(nome, atual);
    if (atual !== null && (versaoAtual === null || versaoAtual >= VERSAO_ARQUIVOS_INSTRUCOES)) {
      resultado.preservados.push(nome);
      continue;
    }
    try {
      const saida = await (await pasta.getFileHandle(nome, { create: true })).createWritable();
      await saida.write(conteudo);
      await saida.close();
      (atual === null ? resultado.criados : resultado.atualizados).push(nome);
    } catch (erro) {
      resultado.erros.push({ arquivo: nome, mensagem: String((erro as Error)?.message ?? erro) });
    }
  }
  return resultado;
}

/** Gera arquivos para cada subpasta de projeto já existente na pasta escolhida. */
export async function prepararInstrucoesProjetos(raiz: PastaLocal): Promise<void> {
  for await (const entrada of raiz.values()) {
    if (entrada.kind !== 'directory' || entrada.name.startsWith('.')) continue;
    try {
      const arquivo = await entrada.getFileHandle('projeto.ndjson');
      await sincronizarInstrucoesPasta(entrada, await (await arquivo.getFile()).text());
    } catch { /* uma pasta sem projeto ou sem permissão não bloqueia a escolha */ }
  }
}
