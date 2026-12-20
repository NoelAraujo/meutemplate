# Mapa entre o código LaTeX e a folha compilada

**Objetivo** — editar um trecho na folha altera só o lugar dele no `.tex`, e o contrário também. Dois trechos iguais continuam distintos. Sem evidência do lugar certo, nada é gravado.

| Etapa | Estado em 2026-12-19 |
|---|---|
| 1. Fórmulas | Integrada ao editor |
| 2. Números de figuras, tabelas, seções e referências | Desenho pronto (abaixo); nada no editor ainda |
| 3. Texto comum | Provada só no protótipo. O editor ainda localiza texto por busca e contexto |

## Como funciona

Antes de compilar, `marcas.js` varre os `.tex` e numera cada fórmula. Durante a leitura de cada linha, o motor recebe, só em memória, um caractere ativo da área privada do Unicode. Ele grava um atributo e não cria nó. Por ser um token, atravessa argumentos, macros e os arquivos `.toc` e `.lof`. Cada letra impressa chega à captura com o número da fórmula, e o worker o troca por `origem: {arquivo, de, ate}`: o interior da fórmula, em UTF-16. O arquivo do autor não muda.

Isso substituiu `{arquivo, linha, ordem}`. O SyncTeX informa a linha em que o argumento fecha: na `marginfigure` do Tufte, as fórmulas estão na linha 654 e ele informa 655.

| Arquivo | Papel |
|---|---|
| `frontend/public/busytex/marcas.js` | Acha as fórmulas e gera a tabela de marcas |
| `marcas.tex` e `marcar.lua`, na mesma pasta | Definem as marcas e as inserem na leitura |
| `capture.lua`, nessa pasta e em `backend/` | Emite `mark` por peça. As duas cópias são idênticas |
| `compilar.js` | Injeta o gancho, repete sem marcas se a compilação falhar e monta `origem` |
| `frontend/src/latex/formula-marcada.mts` | Lê, desloca, valida e atualiza fórmulas. Módulo puro |
| `frontend/src/ui/projeto-vivo.ts` | `formula()` e `gravarFormula()` |
| `frontend/src/matematica.ts` | `ligarFonte()`: o editor de equações abre o LaTeX do arquivo |

## Regras que não podem se perder

- A fórmula se edita pelo LaTeX original, nunca pelos glifos: eles não dizem se `cos` era `\cos`. Por isso ela não é digitável na folha.
- Toda escrita num arquivo do projeto desloca as origens (`acompanhar`), venha do código ou da folha.
- O lugar da fórmula no arquivo fica fora do HTML da folha: ele muda a cada tecla e faria redesenhar páginas iguais. O HTML leva só o `id` da marca.
- Os números das marcas precisam ser iguais em todas as passagens, porque vão para o `.toc`. Só mudam quando entra ou sai uma fórmula, o que já exige compilação completa.
- Alinhamentos (`align`, `gather`…) recebem a marca por fora, porque cada célula é um grupo do TeX. O número da equação fica sem marca.
- Arquivo novo em `frontend/public/busytex/` precisa de exceção no `.gitignore`. Sem ela, funciona local e dá 404 em produção.
- Se a compilação com marcas falhar, o worker repete sem elas e registra um `console.warn`. As fórmulas ficam sem origem até a próxima compilação.

## Medidas da etapa 1 (BusyTeX no navegador)

| Projeto | Páginas | Layout | Tempo sem → com |
|---|---|---|---|
| Tufte | 40 | 0 diferenças em 1.935 peças | 9,7 → 9,6 s |
| UCD | 77 | Mesma geometria; 3 páginas dividem a linha em peças de outro modo | 38,5 → 39,4 s |
| UNIP | 13 | 0 diferenças em 192 peças | 4,2 → 4,1 s |

Depois dessas medidas, a captura passou a tratar as células de uma matriz como uma equação só. Esse ajuste foi conferido num documento de casos-limite, e não de novo nos três projetos.

## Limites conhecidos

- Projeto compilado antes desta mudança precisa de um Recompilar.
- Sem origem: fórmulas em TikZ, em argumentos opcionais (`\item[$x$]`), em definições de macro e em colunas `>{$}c<{$}`.
- Fórmula com comentário, rótulo no meio ou outra fórmula dentro de `\text` só se edita no código.
- Depois de editar um `align`, os números das equações ficam deslocados na prévia até recompilar.
- Renomear ou mover um arquivo desfaz a ligação das fórmulas dele até recompilar.

## Próximas etapas

**2. Números gerados.** O número não está no `.tex`, mas o LaTeX grava nos auxiliares qual é o de cada legenda e título. O desenho abaixo veio da leitura do código e **ainda não foi testado**. Ele substitui a ideia do protótipo, de marcar o comando inteiro: aquela marca vaza para o número da página.

1. *Marcar só o texto.* Em `marcas.js`, a marca entra no argumento de `\caption`, `\captionof`, `\part`, `\chapter` e `\section` até `\subsubsection`, no primeiro caractere depois dos espaços, e fecha antes da chave. O argumento opcional curto leva a mesma marca, salvo se estiver vazio ou tiver `=`. `\ref`, `\eqref`, `\autoref` e `\cref` são marcados por fora. O fim dessas marcas não pode ter `\ignorespaces`.
2. *Ler o número oficial.* Nos `.aux`, `\@writefile{lof}{\contentsline {figure}{\numberline {1.2}…` traz o número e, logo depois, a marca do título. `\newlabel` traz o número de cada rótulo. Os `.aux` existem mesmo sem sumário.
3. *Achar o número impresso.* É a peça com esse número antes do título, na mesma linha ou logo acima (“Capítulo 1”). Isso cobre a legenda, o sumário, as listas e o cabeçalho.
4. *Renumerar antes de recompilar.* Um módulo puro varre os `.tex` na ordem dos `\input` e simula a contagem: por capítulo ou corrida, arábica, romana ou letra, com `\appendix`. A regra só vale se reproduzir todos os números da última compilação. Se não reproduzir, o número fica como está até recompilar.
5. *Escrever na folha.* Com a mesma quantidade de algarismos, trocar também o `original` da peça, para o parágrafo não voltar a correr. O número não é digitável.

Cuidados: `capture.lua` (nas duas cópias) não pode dar número de fórmula às marcas novas; numa `longtable`, nada pode vir antes de `\caption`; arquivo renomeado congela a numeração até recompilar. A figura nova só aparece na folha ao recompilar, mas as outras já mudam de número. Falta decidir se a legenda de uma figura apagada some da folha na hora. Números de equação ficam de fora desta etapa.

Primeiro passo: marcar títulos e referências e repetir a comparação de layout nos três projetos, antes de mexer no editor.

**3. Texto comum.** Uma marca por palavra. Cuidados já descobertos:

- A marca vai depois da primeira letra. Antes dela, o `microtype` deixa de recuar T, W e A após `\item`.
- Argumentos de comandos desconhecidos não recebem marca (`\cmidrule(l)`, medidas, rótulos). Comandos de texto entram por lista.
- Renumerar a cada palavra nova invalidaria os auxiliares e acabaria com a recompilação incremental. Isso ainda não tem solução.
- Continuam sem origem: índice, bibliografia, `\LaTeX`, código literal e macros fora da lista.

O protótipo das duas está em `prototipo-marcas-latex/`. O `busy.py` foi escrito para o worker anterior à etapa 1: para rodar, parta de `marcas.js`.

## Aceitação

- [x] Duas fórmulas idênticas na mesma frase: gravar pela folha muda só a escolhida.
- [x] `marginfigure` com legenda de várias linhas: gravar pela folha, digitar no código, desfazer e recompilar. A lista de figuras acompanha.
- [x] Texto inserido antes da fórmula desloca o lugar dela.
- [x] Equação em `align`: editar e gravar.
- [x] `\part{A Primeira Parte}`: apagar e redigitar o título preserva “Parte I”.
- [x] Macro que repete o argumento: as duas cópias apontam para a mesma fórmula (conferido na captura).
- [ ] Projeto antigo de verdade: abrir, recompilar, salvar e recarregar.
- [ ] Editar pela folha uma fórmula de arquivo incluído, em subpasta e incluído duas vezes.
- [ ] CRLF no navegador. O cálculo das posições tem teste puro.
- [ ] Chegada de uma compilação atrasada depois de nova edição.
- [ ] Aba Páginas: conferir no olho as miniaturas do Tufte e do artigo.
- [ ] `captura-argumentos.browser.py`: a última execução não imprimiu resultado dentro de 100 s.

```sh
node --test frontend/src/latex/formula-marcada.test.mjs frontend/src/latex/marcas.test.mjs
(cd frontend && npm run typecheck)
MEUTEMPLATE_TEST_URL=http://127.0.0.1:5200 python3.14 frontend/tests/origem-formula.browser.py
```

O Playwright desta máquina está instalado no `python3.14`; o `python3` do sistema já é o 3.15.
