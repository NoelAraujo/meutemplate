# Aceite da Fase 1 — camadas sem mudança visual

Coordenador Codex, execução paralela por GPT Luna e revisão/preparação por Claude
Sonnet. Validado em 2026-10-30. Nenhum deploy.

## Implementação

Ordem inline no `frontend/index.html`: base, tema, componentes, bancada, perfis,
utilidades. Invólucros em 29 CSS de `frontend/css/`, `modal.css` e três estilos
Svelte. Conteúdo interno preservado, com três correções de conflito medidas:

1. Navegação mobile: remover o importante do hide genérico em `mobile-editor.css`
   permite à bancada manter o navegador visível, como na referência.
2. Sombra: `foco-ambiente.css` define `--editor-sombra-paginas`, consumida pela
   bancada com o fallback anterior. A camada do shell não impõe outra sombra.
3. Leque: `ui.css` define `--papel-overflow:visible` no estado empilhado, consumido
   pela base acadêmica. O perfil não corta o leque nem muda o scroll horizontal.

A primeira tentativa foi rejeitada (91/112 imagens e 175/310 itens divergentes).
Comparação completa de estilos no build identificou sombra em 176 elementos do
fixture Artbook e sombra/overflow em 340 elementos com pré-textuais de tese ITA.
Após corrigir os conflitos, não restou diferença nas propriedades computadas
preexistentes desses casos (novos tokens são deliberados).

## Evidências

- `fase0` × `fase1-corrigida`: **112 imagens idênticas**, 15 perfis, sem erros.
- `estados-fase0-estavel-a` × `estados-fase1-corrigida`: **310 itens iguais**,
  incluindo 297 PNGs, sondas e PDFs completos rasterizados por página.
- Build em `/tmp/meutemplate-css-build-fase1-corrigida`: passou.
- Typecheck: passou. Testes Node: **1168/1168**. Fronteira: cinco regras passaram.
- Paridade: **103 IDs**, abas/edição/foco/scroll/navegação pré-textual passaram.
- `verificar-css.mjs`: **104 importantes**, 15 `:global`, dentro do orçamento.
- Sonda de produção pelo backend isolado: seis perfis × quatro estados sem
  alteração dos targets computados em relação à Fase 0; a comparação abrangente
  adicional após as correções usou Artbook e pré-textuais de tese ITA.

Artefatos locais em `testes/css-camadas/` (pasta ignorada, conforme convenção do
repo); os manifestos guardam hashes. As capturas deste aceite ainda não foram
publicadas nem anexadas a um serviço externo.

## Limites preservados

O toque de Inserir no mobile Artbook é bloqueado pelo zoom já no baseline;
seu estado é capturado sinteticamente e identificado, sem declarar o toque
bem-sucedido. Pequenas superfícies de antialias mascaradas são protegidas por
sondas de texto/estilo/geometria. Vendor, CSS injetado em TS e `@page` runtime
permanecem exceções explícitas sem camada; não foram reescritos nesta fase.
