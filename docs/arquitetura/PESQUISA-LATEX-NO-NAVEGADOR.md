# Pesquisa — o que do mundo LaTeX roda no navegador

**Objetivo:** listar o que estudantes e pesquisadores usam no LaTeX e que hoje
faria falta no editor, e para cada item apontar um caminho que rode **no
navegador, sem servidor de compilação** — e **testar** se funciona.

> **Nota de método.** Levantamento por busca web e testes em 2026-10-12. Cada
> biblioteca foi baixada e renderizada no Chrome headless (Playwright), com
> captura de tela conferida. Os dois grupos de TikZJax foram interrompidos antes
> do relatório final; o que está marcado *(parcial)* vem dos logs e capturas que
> eles já tinham gravado. Tempos medidos em localhost (sem latência de rede).

---

## 0. O que já existe no projeto

| Peça | Onde | Observação |
|---|---|---|
| TikZ → SVG | `frontend/src/tikz/engine.ts` | TikZJax **original** (`tikzjax.com/v1`, kisonecat). Testado: só aceita `tikz-cd` e `amsmath` além do núcleo (ver §2). Acentos dependem do contorno de `preprocess.mts`. |
| Equações | `frontend/src/matematica.ts` + `vendor/mathlive/` | MathLive 0.110.0. **Testado:** `\ce`, `\pu`, `\braket`, `\cancel`, `\boxed` etc. já funcionam (ver §3). |
| Química no servidor | repo `enterprise` (RDKit em Python) | Capacidade de nuvem; o navegador pode cobrir a visualização sozinho (§4). |

---

## 1. Quadro geral

Prio: **A** = quase todo TCC de exatas/saúde; **B** = comum numa área; **C** = nicho.

| # | Necessidade (pacote LaTeX) | Caminho no navegador | Licença | Prio | Estado |
|---|---|---|---|---|---|
| 1 | `mhchem` (`\ce`, `\pu`) | **MathLive atual** (já embutido) | MIT | A | ✅ funciona |
| 2 | `chemfig` | Fork TikZJax (Obsidian ou rod2ik); **SmilesDrawer** para SMILES; RDKit.js sob demanda | GPL / MIT / Apache-2.0 | A | ✅ funciona |
| 3 | `siunitx` | 5 macros no MathLive (§3) | MIT | A | ⚠️ parcial (subconjunto) |
| 4 | `pgfplots` | Fork TikZJax (Obsidian ou rod2ik) — **não** no original | GPL | A | ✅ funciona (fork) |
| 5 | `circuitikz` | Fork TikZJax — **não** no original | GPL | A | ✅ funciona (fork) |
| 6 | `algorithm`/`algpseudocode` | **pseudocode.js** 2.4.1 + KaTeX | MIT | A | ✅ funciona; pt-BR por pós-processamento |
| 7 | Referências ABNT | **Citation.js** 0.9 + CSL ABNT | MIT / CPAL-AGPL / CC-BY-SA | A | ⚠️ parcial (nenhum CSL segue a NBR 6023:2018 inteira) |
| 8 | `physics` | MathLive cobre `\bra/\ket/\braket`; rod2ik declara `physics` no TikZ | MIT / GPL-3 | B | ✅ equações / ⚠️ TikZ não conferido |
| 9 | `tikz-cd` | Original, Obsidian e rod2ik | GPL | B | ✅ funciona |
| 10 | `yquant` (circuito quântico) | rod2ik | GPL-3 | B | ✅ funciona *(parcial)* |
| 11 | `tikz-feynhand` | rod2ik; jQuery.Feyn (parado, quebra no jQuery 4) | GPL-3 / MIT | C | ✅ rod2ik *(parcial)* |
| 12 | `tikz-3dplot` | Fork Obsidian e rod2ik | GPL | B | ✅ funciona (fork) |
| 13 | `tkz-tab` | rod2ik | GPL-3 | C | ✅ funciona *(parcial)* |
| 14 | `pgf-spectra`, `kinematikz` | rod2ik | GPL-3 | C | ⚠️ renderiza, não validado |
| 15 | Diagramas de tempo / lógica | **WaveDrom** 3.7 + **logidrom** 1.0 | MIT | C | ✅ funciona |
| 16 | Partitura | **abcjs** 6.7 (VexFlow 5 funciona, mas dá mais trabalho) | MIT | C | ✅ funciona |
| 17 | Geometria (`tkz-euclide`) | **JSXGraph** 1.14 (`dumpToDataURI` → SVG) | MIT/LGPL | C | ✅ funciona |
| 18 | **Qualquer pacote**, inclusive `abntex2` | **TeXlyre BusyTeX** 1.4 (TeX Live 2026) | AGPL-3.0+ | B | ⚠️ funciona **com servidor de pacotes** |
| 19 | `.tex` → HTML | LaTeX.js 0.12.6 | MIT | B | ❌ só texto básico |
| — | Fluxogramas (comparação) | Mermaid 12.1 com `htmlLabels:false` | MIT | — | ✅ funciona (5,4 MB) |

---

## 2. TikZJax — o motor atual × forks

| Caso | A: original (o nosso) | B: drgrice1/Obsidian | C: @rod2ik/tikzjax 1.6 |
|---|---|---|---|
| Núcleo TikZ | ✅ ~1,2 s / 0,13 s | ✅ ~0,8 s / 0,09 s | ✅ |
| `chemfig` | ❌ | ✅ | ✅ |
| `pgfplots` | ❌ `axis undefined` | ✅ | ✅ (com `data-tex-packages`) |
| `circuitikz` | ❌ `circuitikz undefined` | ✅ | ✅ |
| `tikz-cd` | ✅ | ✅ | ✅ |
| `tikz-3dplot` | ❌ | ✅ | ✅ |
| `amsmath` (`aligned`) | ✅ | ✅ (exige `\usepackage{amsmath}`) | não testado |
| Biblioteca `decorations` | ❌ erro de `pgfkeys` | ✅ | — |
| Acentos UTF-8 crus (`Início`, `não`) | ❌ `Invalid UTF-8` (por isso existe o `preprocess.mts`) | não conferido | ✅ nativo (conferido na captura) |
| `physics`, `yquant`, `tikz-feynhand`, `tkz-tab`, `pgf-spectra`, `kinematikz` | — | — | ✅ renderizam |
| Download | ~10 MB | ~11,5 MB | — |

Observações:
- Erro no original **trava ~20 s** até o timeout (o TeX fica esperando
  `<return>`), em vez de falhar na hora.
- No B, o sinal de menos do eixo do `pgfplots` sai como `¡` no `textContent`
  do SVG (mapeamento de fonte), mas **visualmente está correto**.
- No rod2ik, `chemfig` com reação falhou na tentativa registrada; `pgfplots`
  só funciona declarando o pacote.

**Recomendação:** trocar o motor por um fork. O **rod2ik** é o mais completo
(pacotes por diagrama, Web Workers, cache IndexedDB, modo escuro, acentos
nativos — talvez aposente o `preprocess.mts`); o **B** é a troca mais
conservadora. Antes, rodar os exemplos de `src/tikz/examples.mts` no fork
escolhido para garantir que nada que funciona hoje quebra.

---

## 3. MathLive (o que já temos)

Testado no estático (`convertLatexToMarkup`) e no `<math-field>` (round-trip de `.value`):

- **mhchem** 6/6: `\ce{2H2 + O2 -> 2H2O}`, `\ce{CO2 + H2O <=> H2CO3}`,
  `\ce{SO4^2-}`, `\ce{^{227}_{90}Th+}`, `\ce{A ->[\Delta] B}`, `\pu{123 kJ mol-1}`.
- **Física** 10/10: `\braket`, `\bra`, `\ket`, `\cancel`, `\boxed`, `\overset`, `\vec`, `\hat`, `\nabla\times`.
- **TCC** 9/9: `\operatorname{sen}`, `\text{ã é ç}`, `pmatrix`, `cases`, `aligned`, `\mathbb`, `\mathcal`, `\xrightarrow`, `\underbrace`.
- **siunitx** não existe; supre-se com macros (KaTeX não acrescenta nada):

```js
const MACROS_SIUNITX = {
  SI:   { def: '\\text{#1}\\,\\mathrm{#2}', args: 2 },
  qty:  { def: '\\text{#1}\\,\\mathrm{#2}', args: 2 },
  si:   { def: '\\mathrm{#1}', args: 1 },
  unit: { def: '\\mathrm{#1}', args: 1 },
  num:  { def: '\\text{#1}', args: 1 },
};
// estático: convertLatexToMarkup(tex, { macros: MACROS_SIUNITX })
// field: mf.macros = { ...mf.macros, ...MACROS_SIUNITX }  (depois de montado)
```

Armadilhas: no MathLive a chave da macro é **sem** `\` (com `\SI` é ignorada em
silêncio); a opção `macros` no construtor do `<math-field>` é ignorada; `\text{#1}`
evita o espaço depois da vírgula decimal. Não cobre: `.`→`,`, agrupamento de
milhar, `\metre\per\second`.

---

## 4. Química em JS

| Lib | Estado | Tamanho | Notas |
|---|---|---|---|
| **SmilesDrawer** 2.4.1 | ✅ | 59 KB gz | Estereoquímica correta, reações `A>>B`, tema claro/escuro. SVG sem `xmlns` (usar `XMLSerializer`); texto em fonte do sistema. |
| **RDKit.js** 3.18 (RDKit 2026.09) | ✅ | wasm 7,4 MB (2,4 MB gz) | Melhor SVG para impressão (autônomo, átomos em path), molfile, InChI. Reação sem coordenadas sai sobreposta. |
| Kekule.js 1.0.4 | ⚠️ | 570 KB gz + Indigo 5,5 MB | Não lê SMILES sozinho, perde estereoquímica, canvas (sem SVG). Evitar. |
| Ketcher 3.18 | não executado | ~16 MB JS + 9 MB wasm | Exige React; só se quisermos editor de desenho completo. |

**Recomendação:** SmilesDrawer para visualização; RDKit.js sob demanda para saída de impressão.

---

## 5. Pseudocódigo e referências

- **pseudocode.js 2.4.1** ✅ (~25 KB + KaTeX ~380 KB). Sem i18n: traduzir
  trocando o texto de `span.ps-keyword` depois do `renderElement` (testado:
  se/então/senão se/fim se/para/até/faça/enquanto/repita/retorne/procedimento…)
  ou fork de ~15 linhas com `options.keywords`. `captionCount` é global — passar
  a cada render.
- **Citation.js + CSL ABNT** ⚠️ (~170 KB gz, ~50 ms). Divergências do estilo base
  frente à NBR 6023:2018 / 10520:2023: subtítulo em negrito, sem DOI, sem cidade
  do periódico, ponto final faltando em "Acesso em", dissertação com "—",
  citação em caixa baixa `(Silva, 2020)` em vez de `(SILVA, 2020)`. Mais próximos:
  **`-ufrgs`** e **IBICT** (único que imprime DOI); `-ufmg-face-full` acerta a
  caixa alta da citação. **Precisaremos de um CSL próprio** derivado de `-ufrgs`/IBICT.

---

## 6. Compilador completo (fallback)

**BusyTeX 1.4** compilou o documento de teste (babel, `siunitx`, `chemfig`,
`pgfplots`) e um `abntex2` com capa e capítulo — PDFs conferidos.

- `abntex2` e `brazilian.ldf` **não estão em nenhum bundle**: vêm do servidor de
  pacotes (`https://texlive2026.texlyre.org`, público, sem SLA). Sem ele, falha.
- Bundle `basic` 128 MB (+ wasm 32,5 MB); 1ª compilação 6–22 s, seguintes < 1 s.
- Auto-hospedar o servidor exige a árvore `texmf-dist` do TeX Live 2026 (~7 GB).

**Recomendação:** recurso opt-in ("compilar com LaTeX completo"), com servidor de
pacotes próprio — candidato natural a capacidade de nuvem (`cloud.compilar`).
LaTeX.js não serve (falha em `tabular`, `equation`, TikZ, `\usepackage`).

---

## 7. Próximos passos sugeridos

1. Ligar as macros `siunitx` no MathLive (`matematica.ts`) — custo baixo.
2. Testar os exemplos atuais no fork rod2ik/Obsidian e trocar o motor TikZ.
3. Bloco "Molécula (SMILES)" com SmilesDrawer.
4. Bloco "Algoritmo" com pseudocode.js traduzido.
5. CSL ABNT próprio + Citation.js.
6. BusyTeX como capacidade opt-in.

---

## Fontes

- TikZJax Obsidian: https://github.com/artisticat1/obsidian-tikzjax
- @rod2ik/tikzjax: https://cdn.jsdelivr.net/npm/@rod2ik/tikzjax@1.6.0/README.md
- TeXlyre BusyTeX: https://github.com/TeXlyre/texlyre-busytex
- KaTeX mhchem: https://cdn.jsdelivr.net/npm/katex@0.18.1/contrib/mhchem/README.md
- SmilesDrawer: https://cdn.jsdelivr.net/npm/smiles-drawer@2.3.0/docs/index.html
- RDKit.js: https://www.npmjs.com/package/@rdkit/rdkit
- Kekule.js: https://www.npmjs.com/package/kekule
- pseudocode.js: https://www.npmjs.com/package/pseudocode
- Citation.js: https://github.com/citation-js/citation-js/
- CSL ABNT: https://www.zotero.org/styles/associacao-brasileira-de-normas-tecnicas
- siunitx/KaTeX: https://github.com/KaTeX/KaTeX/issues/817
- LaTeX.js: https://latex.js.org/
- WaveDrom: https://wavedrom.com · abcjs: https://www.abcjs.net · JSXGraph: https://jsxgraph.org
