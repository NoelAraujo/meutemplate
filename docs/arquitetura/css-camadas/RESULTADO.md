# Camadas CSS — resultado final

**Concluído localmente em 2026-10-30**, com coordenação Codex, execução por GPT
Luna e Claude Sonnet. A interface e os documentos conservaram as referências
visuais nos cenários medidos.

## Resultado

| Métrica própria | Antes | Depois |
|---|---:|---:|
| `!important` | 105 em 22 arquivos | **1 em `artbook.css`** |
| `!important` em componentes, perfis e impressão | dívida distribuída | **0** |
| `:global(` legado | 15 | **13**, na ponte de markup Svelte |

O único importante é estrutural: `[hidden]` vence regras autorais de layout,
com `until-found` excluído para conservar sua semântica. Camadas declaradas no
HTML: `base, tema, componentes, bancada, perfis, utilidades`. Impressão e
preferência de movimento reduzido usam utilidades; geometria mobile e colapso
ficam com o shell. Aparência e leque de pré-textuais usam variáveis consumidas
pelo shell/perfil. O menu de curso usa `hidden` em vez de display inline.

`npm run build` executa o verificador antes do Vite. O orçamento final só permite
1 importante estrutural e 13 globais legados; arquivos novos começam em zero.
O Dockerfile inclui verificador/orçamento no estágio de build. TypeScript,
já dependência do frontend, distingue comentários de URLs, strings, regexes e
templates; o verificador também trata comentários CSS/HTML.

## Verificações

| Verificação | Resultado |
|---|---|
| Capturas padrão, catálogo inteiro | **112/112 imagens idênticas** |
| Capturas suplementares | **297 PNGs + 13 casos `@page` iguais**, com sondas e PDFs completos comparados |
| Componentes claro/escuro | **12 estados computados iguais** |
| Revisão de citações | **32 sondas iguais**; tabela real e bloco usado para colisões de foco/arrasto |
| Movimento reduzido | animação/transição desativadas e scroll auto preservados |
| Hidden, abas e diálogo científico real | passou, inclusive `until-found`, abrir/fechar e foco |
| Menu real de curso e impressão | passou em tela, print, retorno à tela e Escape |
| Arrasto real e teclado | ordem mudou na árvore e no armazenamento; teclado mudou foco/aba |
| Testes Node frontend | **1168/1168** |
| Verificador | **8/8**, com 256 variantes geradas de comentários e casos negativos da CLI |
| Contrato de capacidades | **8/8** |
| Typecheck | passou |
| Paridade Svelte | **103 IDs**, abas, edição, foco, scroll e pré-textuais passaram |
| Bateria de navegador isolada | **8/8 cenários** |
| Build via npm | passou com o prebuild ativo |
| Estágio frontend do container | passou no Podman, imagem `localhost/meutemplate-css-camadas-front` |
| Build servido pelo backend real | seis perfis × quatro estados, targets computados iguais à referência, sem erros de página |
| Fronteira aberto/nuvem | cinco regras passaram |
| Diff de whitespace | limpo |

As capturas finais são `fase5` e `estados-fase5`: nenhuma alteração visual foi
feita depois dessas rodadas; os passos seguintes mudaram a trava de build e a
documentação. Todos os comparadores de PNG usam igualdade exata; nas sondas de
componentes o CSS de congelamento não é injetado, para testar transições reais.
A preparação removeu um teste órfão de `painel-tabs.mts`, módulo já excluído
antes desta migração; a justificativa e a contagem estão em `SUITE-FASE0.md`.

## Evidências e limites

[Referências visuais](REFERENCIAS-VISUAIS.md): nota Git anexada a `c92fcd5`, com
**409 PNGs, 35 PDFs e 2 manifestos**, índice de hashes e instruções de recuperação.
Os 446 arquivos foram recuperados e verificados contra os originais por outro
agente. A referência de notas precisa ser transportada explicitamente entre
clones; as imagens não foram acrescentadas ao frontend/container.

A captura mobile de Inserir do Artbook usa acionamento sintético identificado:
o toque real já era interceptado pelo botão de zoom no baseline. Isso não é
uma aprovação desse toque. Duas pequenas superfícies com ruído de antialias
(contador de páginas e badge de revisões) são mascaradas nas capturas
suplementares; texto, estilo e retângulo são comparados separadamente.
PDFs são comparados por rasterização de todas as páginas, quantidade, tamanho
e texto, sem exigir igualdade do binário com timestamps. Algumas sondas de
estilo usam fixtures ou estados visuais simulados, documentados nos scripts;
o teste de arrasto reordenou o documento por gesto real de mouse.

O detector visual estático apontou quatro recomendações já presentes na base
(fontes e bordas de acento); os quatro snippets foram confirmados em `cebce29`.
A tipografia institucional e a aparência existente foram preservadas.

**Gate de publicação:** aprovado após a confirmação do responsável em
2026-10-30. No encerramento da migração havia dois alertas preexistentes:
`referencia/artbook.cls` e `referencia/classes/ita/Cap0/ita_logo.jpg`.
A autoria da classe e a declaração de origem livre do logo na Wikipedia foram
registradas em `referencia/README.md` e `referencia/classes/ita/LEIA-ME.md`.
O gate deixou de classificar a classe própria como material de terceiros e
reconhece o hash exato do logo revisado. Os assets foram preservados.
Não houve publicação nem alteração de infraestrutura.

## Commits de implementação

- `c92fcd5`: Fase 1, infraestrutura e referências iniciais.
- `e926a0e`: Fase 2, hidden estrutural.
- `cad5335`, `ece5ed0`, `7103dc5`, `066fd72`, `1a4d208`: Fase 3, por perfil.
- `cb8be0a`: aceite e orçamento dos perfis.
- `9fbacfe`: Fase 4, impressão.
- `c3da199`: Fase 5, componentes.
- `1987626`: Fase 6, trava no build, testes e empacotamento.
