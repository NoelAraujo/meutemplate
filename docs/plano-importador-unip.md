# Importador LaTeX: modelo TCC UNIP

Contexto: o importador (`frontend/src/latex/`) só reconhece bem o modelo ITA
(`modelo-ita.mts`, chamado de `parser.mts` ~l.465). Uma monografia UNIP/abnTeX2
(`/home/noel/Documents/GITHUB-REPOS/meutemplate.com.br/Luana.zip`, `article` +
`abntex2cite`, capa/folha de rosto/ficha/aprovação/agradecimentos/epígrafe/resumo/listas
em `01-capa.tex` … `06-resumo.tex`) cai no caminho genérico: as páginas pré-textuais
viram parágrafos soltos em vez do bloco `pretextuais-unip`.

Baseline medido (importador atual sobre o ZIP): 306 blocos — 144 parágrafo, 13 capítulo,
12 código, 20 seção, 16 subseção, 11 figura, 2 tabela, 2 lista, 85 referência.
Script de referência: `analisarProjetoLatex` + `blocosDoProjeto` (veja `latex.test.mjs`).

## Tarefa A — pré-textuais UNIP
Criar `frontend/src/latex/modelo-unip.mts` (irmão de `modelo-ita.mts`, mesma interface
`ModeloReconhecido`/`LeituraDoModelo`) que reconhece o preâmbulo UNIP e preenche o bloco
`pretextuais-unip` (campos em `blocks/catalogo.mts`, gerador TeX em
`perfis/pretextuais-unip-tex.mts` — é o espelho: o que ele GERA, o parser deve LER de volta).
Ligar em `parser.mts` ao lado de `lerModeloIta`. Testes em `modelo-unip.test.mjs`
(use um trecho do ZIP como fixture sintética, SEM copiar o texto real da autora: invente nomes).

## Tarefa B — corpo e referências
Auditar o corpo da monografia convertido (capítulos/seções vindos de `\section` em `article`,
12 blocos de código, 11 figuras, tabelas, listas, citações `\cite`/`\citeonline`, 85
referências do `.bib`, notas de rodapé, siglas/listas): comparar com o `.tex` e corrigir
perdas ou degradações no importador (`texto.mts`, `blocos.mts`, `figuras.mts`, `tabelas.mts`,
`referencias.mts`...). Emitir `avisos` quando algo não for convertido. Round-trip: o
documento exportado de volta (`src/exportar.ts`) deve ser LaTeX válido.

## Regras (valem para as duas)
- Trabalhe só no seu worktree/branch; não faça push. Commits pequenos em português.
- Sem `!important` novo em CSS. Sem dependências novas.
- Checks, em `meutemplate/frontend`: `npx tsc --noEmit -p tsconfig.json`;
  `node --experimental-strip-types --no-warnings --test src/*.test.mjs src/*/*.test.mjs`
  (baseline 1520 pass / 0 fail); `npx eslint <arquivos>`.
- Não envie o conteúdo da monografia a serviços externos além do que a própria execução exige;
  extraia o ZIP só em um diretório temporário seu. Fixtures commitadas devem ser sintéticas.
- No fim, escreva um resumo do que mudou e do que ficou pendente.
