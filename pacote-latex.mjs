// filepath: web/pacote-latex.mjs
// ============================================================================
// PACOTE LATEX — gera ZIP compartilhável com .tex, .bib, imagens e fontes
//
// Responsabilidades:
// - Gerar capitulo.tex a partir dos blocos
// - Gerar referencias.bib a partir das referências
// - Empacotar artbook.cls, fontes e imagens em ZIP
// - Criar README.md com instruções de compilação
//
// Clean Code:
// - Funções pequenas e focadas
// - Separação clara de responsabilidades
// - Early returns para reduzir nesting
// - Tratamento de erros explícito
// ============================================================================

import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { blocks } from './blocks/registry.js';
import { bibtexDe, chavesCitadas } from './bibliografia.js';
import { COLUNA } from './constants.js';

// ---------------------------------------------------------------------------
// Configuração
// ---------------------------------------------------------------------------

const NOME_ARQUIVO_TEX = 'capitulo.tex';
const NOME_ARQUIVO_BIB = 'referencias.bib';
const NOME_README = 'README.md';
const DIRETORIO_FONTES = '../fonts';

// ---------------------------------------------------------------------------
// Utilitários
// ---------------------------------------------------------------------------

/**
 * Verifica se um caminho existe.
 */
function caminhoExiste(caminho) {
  try {
    return fs.existsSync(caminho);
  } catch (e) {
    return false;
  }
}

/**
 * Lê um arquivo se existir, retorna null se não.
 */
function lerArquivoSeExiste(caminho) {
  if (!caminhoExiste(caminho)) return null;
  try {
    return fs.readFileSync(caminho, 'utf8');
  } catch (e) {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Geração de LaTeX
// ---------------------------------------------------------------------------

/**
 * Gera o arquivo .tex principal a partir dos blocos.
 * @param {Array} blocos - Lista de blocos do documento
 * @param {object} ctx - Contexto com números, citações e rótulos
 * @returns {string} Conteúdo do .tex
 */
export function gerarLatex(blocos, ctx) {
  const linhas = [];

  // Cabeçalho do documento
  linhas.push('\\documentclass{artbook}');
  linhas.push('');
  linhas.push('% Configurações do documento');
  linhas.push('\\usepackage[utf8]{inputenc}');
  linhas.push('\\usepackage[T1]{fontenc}');
  linhas.push('');
  linhas.push('% Metadados');
  linhas.push('\\title{Documento}');
  linhas.push('\\author{Autor}');
  linhas.push('\\date{\\today}');
  linhas.push('');
  linhas.push('\\begin{document}');
  linhas.push('');

  // Processar cada bloco
  let capitulo = { nota: [], texto: [] };
  const fecharCapitulo = () => {
    if (capitulo.texto.length || capitulo.nota.length) {
      linhas.push(...capitulo.texto);
      linhas.push(...capitulo.nota);
      capitulo = { nota: [], texto: [] };
    }
  };

  for (const b of blocos) {
    const def = blocks[b.tipo];
    if (!def) continue;

    // Capítulo abre página
    if (b.tipo === 'capitulo') {
      fecharCapitulo();
      linhas.push(def.toTeX(b, ctx));
      continue;
    }

    // Distribuir por coluna
    const col = b.coluna || def.colunaPadrao;
    const tex = def.toTeX(b, ctx);
    if (tex) {
      (col === COLUNA.NOTA ? capitulo.nota : capitulo.texto).push(tex, '');
    }
  }

  fecharCapitulo();

  // Página de referências
  const refs = blocos.filter((b) => b.tipo === 'referencia');
  if (refs.length > 0) {
    linhas.push('');
    linhas.push('\\clearpage');
    linhas.push('\\section*{Referências}');
    linhas.push('');
    for (const r of refs) {
      linhas.push(blocks.referencia.toTeX(r, ctx));
    }
  }

  linhas.push('');
  linhas.push('\\end{document}');

  return linhas.join('\n');
}

/**
 * Gera o arquivo .bib a partir das referências.
 * @param {Array} blocos - Lista de blocos do documento
 * @param {boolean} nocite - Se deve listar todas as referências
 * @returns {string} Conteúdo do .bib
 */
export function gerarBib(blocos, nocite) {
  const refs = blocos.filter((b) => b.tipo === 'referencia');

  if (nocite) {
    // Listar todas
    return refs.map((r) => bibtexDe(r.dados)).join('\n\n');
  }

  // Listar só as citadas
  const citadas = chavesCitadas(blocos);
  return refs
    .filter((r) => citadas.includes(r.dados.chave))
    .map((r) => bibtexDe(r.dados))
    .join('\n\n');
}

/**
 * Gera o README.md com instruções de compilação.
 * @returns {string} Conteúdo do README
 */
export function gerarReadme() {
  return `# Pacote LaTeX do Artbook Editor

Este pacote contém todos os arquivos necessários para compilar o documento
no LaTeX usando o artbook.cls.

## Como compilar

### Requisitos
- TeX Live ou MiKTeX instalado
- Motor recomendado: XeLaTeX ou LuaLaTeX (para usar as fontes TeX Gyre Heros)

### Comandos

\`\`\`bash
# Compilar com XeLaTeX (recomendado)
xelatex capitulo.tex
bibtex capitulo
xelatex capitulo.tex
xelatex capitulo.tex

# Ou com LuaLaTeX
lualatex capitulo.tex
bibtex capitulo
lualatex capitulo.tex
lualatex capitulo.tex
\`\`\`

### Observações importantes

1. **Paginação**: A paginação do PDF pode diferir ligeiramente da prévia no
   navegador devido a diferenças entre o motor do TeX e o renderizador HTML.
   As diferenças são documentadas no README do editor.

2. **Fontes**: As fontes TeX Gyre Heros estão incluídas na pasta \`fonts/\`.
   Se usar pdfLaTeX, as fontes do sistema serão usadas em vez das fontes
   incluídas.

3. **Imagens**: As imagens estão em caminhos relativos e devem estar na
   estrutura esperada pelo documento.

4. **Referências**: O arquivo \`referencias.bib\` contém apenas as referências
   citadas no documento (a menos que \`nocite\` esteja ativo).

## Estrutura do pacote

- \`capitulo.tex\` - Documento principal
- \`referencias.bib\` - Bibliografia
- \`artbook.cls\` - Classe do documento
- \`fonts/\` - Fontes TeX Gyre Heros
- \`imagens/\` - Imagens usadas no documento

---
Gerado pelo Artbook Editor
`;
}

// ---------------------------------------------------------------------------
// Empacotamento ZIP
// ---------------------------------------------------------------------------

/**
 * Coleta todas as imagens referenciadas nos blocos.
 * @param {Array} blocos - Lista de blocos
 * @param {string} dirProjeto - Diretório do projeto
 * @returns {Array<{caminhoOrigem: string, caminhoNoZip: string}>}
 */
function coletarImagens(blocos, dirProjeto) {
  const imagens = new Map();

  for (const b of blocos) {
    if (b.tipo === 'figura' && b.dados?.imagem) {
      const caminho = path.join(dirProjeto, b.dados.imagem);
      if (caminhoExiste(caminho)) {
        imagens.set(b.dados.imagem, caminho);
      }
    }

    if (b.tipo === 'prancha' && Array.isArray(b.dados?.linhas)) {
      for (const linha of b.dados.linhas) {
        if (linha.figura?.imagem) {
          const caminho = path.join(dirProjeto, linha.figura.imagem);
          if (caminhoExiste(caminho)) {
            imagens.set(linha.figura.imagem, caminho);
          }
        }
      }
    }
  }

  return Array.from(imagens.entries()).map(([caminhoRel, caminhoOrig]) => ({
    caminhoOrigem,
    caminhoNoZip: path.join('imagens', caminhoRel),
  }));
}

/**
 * Coleta as fontes necessárias.
 * @param {string} dirBase - Diretório base do projeto
 * @returns {Array<{caminhoOrigem: string, caminhoNoZip: string}>}
 */
function coletarFontes(dirBase) {
  const dirFontes = path.resolve(dirBase, DIRETORIO_FONTES);
  const fontes = [];

  if (!caminhoExiste(dirFontes)) {
    return fontes;
  }

  try {
    const arquivos = fs.readdirSync(dirFontes);

    for (const arquivo of arquivos) {
      if (arquivo.endsWith('.otf') || arquivo.endsWith('.ttf')) {
        const caminhoOrigem = path.join(dirFontes, arquivo);
        fontes.push({
          caminhoOrigem,
          caminhoNoZip: path.join('fonts', arquivo),
        });
      }
    }
  } catch (e) {
    // Ignora erros ao ler fontes
  }

  return fontes;
}

/**
 * Cria o pacote ZIP completo.
 * @param {string} idProjeto - ID do projeto
 * @param {string} dirProjetos - Diretório onde os projetos estão salvos
 * @param {object} doc - Documento do estado
 * @param {object} ctx - Contexto com números, citações e rótulos
 * @param {string} caminhoSaida - Caminho onde salvar o ZIP
 * @returns {{ok: boolean, caminho?: string, erro?: string}}
 */
export async function criarPacoteZip(idProjeto, dirProjetos, doc, ctx, caminhoSaida) {
  if (!idProjeto || !dirProjetos || !doc || !ctx) {
    return { ok: false, erro: 'Parâmetros inválidos' };
  }

  const dirProjeto = path.join(dirProjetos, idProjeto);

  if (!caminhoExiste(dirProjeto)) {
    return { ok: false, erro: 'Projeto não encontrado' };
  }

  try {
    // Por enquanto, apenas cria diretório com arquivos (ZIP simplificado)
    // Em produção, usar archiver ou similar
    const dirSaida = caminhoSaida.replace(/\.zip$/, '');
    
    if (fs.existsSync(dirSaida)) {
      fs.rmSync(dirSaida, { recursive: true, force: true });
    }
    
    fs.mkdirSync(dirSaida, { recursive: true });

    // Gerar conteúdo dos arquivos
    const conteudoTex = gerarLatex(doc.blocks, ctx);
    const conteudoBib = gerarBib(doc.blocks, doc.nocite);
    const conteudoReadme = gerarReadme();

    // Escrever arquivos gerados
    fs.writeFileSync(path.join(dirSaida, NOME_ARQUIVO_TEX), conteudoTex, 'utf8');
    fs.writeFileSync(path.join(dirSaida, NOME_ARQUIVO_BIB), conteudoBib, 'utf8');
    fs.writeFileSync(path.join(dirSaida, NOME_README), conteudoReadme, 'utf8');

    // Copiar artbook.cls se existir
    const caminhoArtbook = path.resolve(dirProjetos, '../artbook.cls');
    if (caminhoExiste(caminhoArtbook)) {
      fs.copyFileSync(caminhoArtbook, path.join(dirSaida, 'artbook.cls'));
    }

    // Copiar imagens
    const imagens = coletarImagens(doc.blocks, dirProjeto);
    const dirImagensZip = path.join(dirSaida, 'imagens');
    if (imagens.length > 0) {
      fs.mkdirSync(dirImagensZip, { recursive: true });
      for (const img of imagens) {
        const dirDestino = path.dirname(path.join(dirSaida, img.caminhoNoZip));
        if (!fs.existsSync(dirDestino)) {
          fs.mkdirSync(dirDestino, { recursive: true });
        }
        fs.copyFileSync(img.caminhoOrigem, path.join(dirSaida, img.caminhoNoZip));
      }
    }

    // Copiar fontes
    const fontes = coletarFontes(dirProjetos);
    const dirFontesZip = path.join(dirSaida, 'fonts');
    if (fontes.length > 0) {
      fs.mkdirSync(dirFontesZip, { recursive: true });
      for (const fonte of fontes) {
        fs.copyFileSync(fonte.caminhoOrigem, path.join(dirSaida, fonte.caminhoNoZip));
      }
    }

    return { ok: true, caminho: dirSaida };
  } catch (e) {
    return { ok: false, erro: `Erro ao criar pacote: ${e.message}` };
  }
}

// ---------------------------------------------------------------------------
// Exportações
// ---------------------------------------------------------------------------

export const CONFIG = {
  NOME_ARQUIVO_TEX,
  NOME_ARQUIVO_BIB,
  NOME_README,
  DIRETORIO_FONTES,
};
