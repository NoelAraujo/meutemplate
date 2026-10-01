// filepath: web/server-persistencia.mjs
// ============================================================================
// SERVIDOR DE PERSISTÊNCIA — rotas para salvar/abrir projetos no disco
//
// Responsabilidades:
// - Criar, ler, atualizar projetos em disco
// - Salvamento atômico (arquivo temporário + substituição)
// - Validação de caminhos (restrição à pasta autorizada)
// - Upload e gestão de imagens
//
// Clean Code:
// - Funções pequenas e focadas
// - Early returns para reduzir nesting
// - Tratamento de erros explícito
// - Sem efeitos colaterais ocultos
// ============================================================================

import fs from 'fs';
import path from 'path';
import { crypto } from 'crypto';
import { serializar, parsear, validar, migrar, abrir, VERSAO_ATUAL } from './projeto.mjs';
import { COLUNA } from './constants.js';

// ---------------------------------------------------------------------------
// Configuração
// ---------------------------------------------------------------------------

const DIRETORIO_PROJETOS = './projetos';
const DIRETORIO_IMAGENS = './imagens';
const ARQUIVO_PROJETO = 'projeto.json';
const ARQUIVO_BACKUP = 'projeto.json.backup';
const DELAY_AUTO_SALVAR = 3000; // ms

// ---------------------------------------------------------------------------
// Utilitários
// ---------------------------------------------------------------------------

/**
 * Gera um hash do conteúdo para detecção de conflitos.
 */
function hashConteudo(conteudo) {
  return crypto.createHash('sha256').update(conteudo).digest('hex');
}

/**
 * Verifica se um caminho está dentro do diretório base (security).
 */
function caminhoSeguro(caminho, baseDir) {
  const resolvido = path.resolve(baseDir, caminho);
  return resolvido.startsWith(path.resolve(baseDir));
}

/**
 * Cria diretórios se não existirem.
 */
function garantirDiretorio(diretorio) {
  if (!fs.existsSync(diretorio)) {
    fs.mkdirSync(diretorio, { recursive: true });
  }
}

/**
 * Lê o hash atual do arquivo (para detecção de conflitos).
 */
function lerHashDoArquivo(caminhoArquivo) {
  try {
    const conteudo = fs.readFileSync(caminhoArquivo, 'utf8');
    return hashConteudo(conteudo);
  } catch (e) {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Operações de projeto
// ---------------------------------------------------------------------------

/**
 * Salva um projeto de forma atômica.
 * @param {string} idProjeto - ID do projeto (nome da pasta)
 * @param {object} doc - Documento do estado (doc.blocks, doc.literal, doc.nocite)
 * @param {object} registry - Registry de blocos para validação
 * @returns {{ok: boolean, erro?: string, hash?: string}}
 */
export function salvarProjeto(idProjeto, doc, registry) {
  if (!idProjeto || typeof idProjeto !== 'string') {
    return { ok: false, erro: 'ID do projeto inválido' };
  }

  const dirProjeto = path.join(DIRETORIO_PROJETOS, idProjeto);

  if (!caminhoSeguro(idProjeto, DIRETORIO_PROJETOS)) {
    return { ok: false, erro: 'Caminho do projeto sai do diretório autorizado' };
  }

  try {
    garantirDiretorio(dirProjeto);

    const projeto = serializar(doc);
    const json = JSON.stringify(projeto, null, 2);
    const hash = hashConteudo(json);

    // Salvar backup antes de substituir
    const caminhoProjeto = path.join(dirProjeto, ARQUIVO_PROJETO);
    const caminhoBackup = path.join(dirProjeto, ARQUIVO_BACKUP);

    if (fs.existsSync(caminhoProjeto)) {
      fs.copyFileSync(caminhoProjeto, caminhoBackup);
    }

    // Salvamento atômico: escrever em temp e renomear
    const caminhoTemp = path.join(dirProjeto, `${ARQUIVO_PROJETO}.tmp`);
    fs.writeFileSync(caminhoTemp, json, 'utf8');
    fs.renameSync(caminhoTemp, caminhoProjeto);

    return { ok: true, hash };
  } catch (e) {
    return { ok: false, erro: `Erro ao salvar: ${e.message}` };
  }
}

/**
 * Abre um projeto do disco.
 * @param {string} idProjeto - ID do projeto
 * @param {object} registry - Registry de blocos
 * @returns {{ok: boolean, doc?: object, erros?: string[], migracoes?: string[]}}
 */
export function abrirProjeto(idProjeto, registry) {
  if (!idProjeto || typeof idProjeto !== 'string') {
    return { ok: false, erros: ['ID do projeto inválido'] };
  }

  const dirProjeto = path.join(DIRETORIO_PROJETOS, idProjeto);
  const caminhoProjeto = path.join(dirProjeto, ARQUIVO_PROJETO);

  if (!caminhoSeguro(idProjeto, DIRETORIO_PROJETOS)) {
    return { ok: false, erros: ['Caminho do projeto sai do diretório autorizado'] };
  }

  if (!fs.existsSync(caminhoProjeto)) {
    return { ok: false, erros: ['Projeto não encontrado'] };
  }

  try {
    const texto = fs.readFileSync(caminhoProjeto, 'utf8');
    const resultado = abrir(texto, registry);

    if (!resultado.ok) {
      return { ok: false, erros: resultado.erros };
    }

    return {
      ok: true,
      doc: resultado.doc,
      migracoes: resultado.migracoes,
    };
  } catch (e) {
    return { ok: false, erros: [`Erro ao ler arquivo: ${e.message}`] };
  }
}

/**
 * Lista todos os projetos disponíveis.
 * @returns {{ok: boolean, projetos?: Array<{id: string, nome: string, modificado: number}>}}
 */
export function listarProjetos() {
  try {
    garantirDiretorio(DIRETORIO_PROJETOS);

    const entradas = fs.readdirSync(DIRETORIO_PROJETOS, { withFileTypes: true });
    const projetos = [];

    for (const entrada of entradas) {
      if (!entrada.isDirectory()) continue;

      const caminhoProjeto = path.join(DIREITORIO_PROJETOS, entrada.name, ARQUIVO_PROJETO);
      if (!fs.existsSync(caminhoProjeto)) continue;

      try {
        const stats = fs.statSync(caminhoProjeto);
        const projeto = JSON.parse(fs.readFileSync(caminhoProjeto, 'utf8'));
        projetos.push({
          id: entrada.name,
          nome: entrada.name,
          modificado: stats.mtimeMs,
          versao: projeto.versao || 1,
        });
      } catch (e) {
        // Ignora projetos corrompidos na listagem
        continue;
      }
    }

    return { ok: true, projetos };
  } catch (e) {
    return { ok: false, erro: `Erro ao listar projetos: ${e.message}` };
  }
}

/**
 * Cria um novo projeto com ID único.
 * @param {string} nome - Nome sugerido para o projeto
 * @returns {{ok: boolean, id?: string, erro?: string}}
 */
export function criarProjeto(nome) {
  if (!nome || typeof nome !== 'string') {
    return { ok: false, erro: 'Nome do projeto inválido' };
  }

  // Sanitizar nome: apenas alfanuméricos, hífens e underscores
  const idSugerido = nome
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .substring(0, 50);

  if (!idSugerido) {
    return { ok: false, erro: 'Nome do projeto resultou em ID vazio' };
  }

  let id = idSugerido;
  let contador = 1;

  // Encontrar ID único
  while (fs.existsSync(path.join(DIRETORIO_PROJETOS, id))) {
    id = `${idSugerido}_${contador}`;
    contador += 1;
  }

  try {
    const dirProjeto = path.join(DIRETORIO_PROJETOS, id);
    fs.mkdirSync(dirProjeto, { recursive: true });

    // Criar projeto vazio
    const projetoVazio = {
      versao: VERSAO_ATUAL,
      literal: false,
      nocite: false,
      blocks: [],
    };

    const caminhoProjeto = path.join(dirProjeto, ARQUIVO_PROJETO);
    fs.writeFileSync(caminhoProjeto, JSON.stringify(projetoVazio, null, 2), 'utf8');

    return { ok: true, id };
  } catch (e) {
    return { ok: false, erro: `Erro ao criar projeto: ${e.message}` };
  }
}

/**
 * Deleta um projeto (com confirmação implícita do chamador).
 * @param {string} idProjeto - ID do projeto
 * @returns {{ok: boolean, erro?: string}}
 */
export function deletarProjeto(idProjeto) {
  if (!idProjeto || typeof idProjeto !== 'string') {
    return { ok: false, erro: 'ID do projeto inválido' };
  }

  const dirProjeto = path.join(DIRETORIO_PROJETOS, idProjeto);

  if (!caminhoSeguro(idProjeto, DIRETORIO_PROJETOS)) {
    return { ok: false, erro: 'Caminho do projeto sai do diretório autorizado' };
  }

  if (!fs.existsSync(dirProjeto)) {
    return { ok: false, erro: 'Projeto não encontrado' };
  }

  try {
    fs.rmSync(dirProjeto, { recursive: true, force: true });
    return { ok: true };
  } catch (e) {
    return { ok: false, erro: `Erro ao deletar projeto: ${e.message}` };
  }
}

// ---------------------------------------------------------------------------
// Operações de imagem
// ---------------------------------------------------------------------------

/**
 * Salva uma imagem de um projeto.
 * @param {string} idProjeto - ID do projeto
 * @param {string} nomeArquivo - Nome do arquivo
 * @param {Buffer} buffer - Conteúdo da imagem
 * @returns {{ok: boolean, caminhoRelativo?: string, erro?: string}}
 */
export function salvarImagem(idProjeto, nomeArquivo, buffer) {
  if (!idProjeto || !nomeArquivo || !buffer) {
    return { ok: false, erro: 'Parâmetros inválidos' };
  }

  const dirProjeto = path.join(DIRETORIO_PROJETOS, idProjeto);
  const dirImagens = path.join(dirProjeto, DIRETORIO_IMAGENS);

  if (!caminhoSeguro(idProjeto, DIRETORIO_PROJETOS)) {
    return { ok: false, erro: 'Caminho do projeto sai do diretório autorizado' };
  }

  // Sanitizar nome do arquivo
  const nomeSanitizado = nomeArquivo
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .substring(0, 100);

  try {
    garantirDiretorio(dirImagens);

    const caminhoImagem = path.join(dirImagens, nomeSanitizado);
    fs.writeFileSync(caminhoImagem, buffer);

    // Retornar caminho relativo ao projeto
    const caminhoRelativo = path.join(DIRETORIO_IMAGENS, nomeSanitizado);
    return { ok: true, caminhoRelativo };
  } catch (e) {
    return { ok: false, erro: `Erro ao salvar imagem: ${e.message}` };
  }
}

/**
 * Lista imagens de um projeto.
 * @param {string} idProjeto - ID do projeto
 * @returns {{ok: boolean, imagens?: Array<{nome: string, caminho: string, tamanho: number}>}}
 */
export function listarImagens(idProjeto) {
  if (!idProjeto) {
    return { ok: false, erro: 'ID do projeto inválido' };
  }

  const dirImagens = path.join(DIRETORIO_PROJETOS, idProjeto, DIRETORIO_IMAGENS);

  if (!fs.existsSync(dirImagens)) {
    return { ok: true, imagens: [] };
  }

  try {
    const arquivos = fs.readdirSync(dirImagens);
    const imagens = [];

    for (const arquivo of arquivos) {
      const caminho = path.join(dirImagens, arquivo);
      const stats = fs.statSync(caminho);

      if (stats.isFile()) {
        imagens.push({
          nome: arquivo,
          caminho: path.join(DIRETORIO_IMAGENS, arquivo),
          tamanho: stats.size,
        });
      }
    }

    return { ok: true, imagens };
  } catch (e) {
    return { ok: false, erro: `Erro ao listar imagens: ${e.message}` };
  }
}

/**
 * Deleta uma imagem de um projeto.
 * @param {string} idProjeto - ID do projeto
 * @param {string} caminhoRelativo - Caminho relativo da imagem
 * @returns {{ok: boolean, erro?: string}}
 */
export function deletarImagem(idProjeto, caminhoRelativo) {
  if (!idProjeto || !caminhoRelativo) {
    return { ok: false, erro: 'Parâmetros inválidos' };
  }

  const dirProjeto = path.join(DIRETORIO_PROJETOS, idProjeto);
  const caminhoImagem = path.join(dirProjeto, caminhoRelativo);

  if (!caminhoSeguro(caminhoRelativo, dirProjeto)) {
    return { ok: false, erro: 'Caminho da imagem sai do diretório do projeto' };
  }

  if (!fs.existsSync(caminhoImagem)) {
    return { ok: false, erro: 'Imagem não encontrada' };
  }

  try {
    fs.unlinkSync(caminhoImagem);
    return { ok: true };
  } catch (e) {
    return { ok: false, erro: `Erro ao deletar imagem: ${e.message}` };
  }
}

// ---------------------------------------------------------------------------
// Exportações para uso no servidor
// ---------------------------------------------------------------------------

export const CONFIG = {
  DIRETORIO_PROJETOS,
  DIRETORIO_IMAGENS,
  ARQUIVO_PROJETO,
  ARQUIVO_BACKUP,
  DELAY_AUTO_SALVAR,
};
