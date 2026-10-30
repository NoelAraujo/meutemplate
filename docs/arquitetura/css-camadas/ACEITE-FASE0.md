# Conferência do baseline e da suíte — Fase 0

**Conferência:** 2026-10-29. Este aceite confirma evidências locais já produzidas e roda verificações estáticas/unitárias sem repetir build ou captura no browser. Não é um novo baseline visual, não altera o plano e não substitui os aceites visuais das fases seguintes.

## Capturas presentes e coerentes

Os diretórios locais `testes/css-camadas/fase0/` e `testes/css-camadas/fase0-repeticao/` estão presentes (ignorados pelo Git, conforme o repo). Cada um contém 15 subdiretórios de perfil, `manifesto.json` e 127 artefatos: 112 PNGs e 15 PDFs. Os dois manifestos registram a revisão completa `cebce296e237de3fdc47e14126d6c950ba0a034c`, Chrome `155.0.8059.84`, `arvore_suja: []` no momento da coleta e os mesmos 15 perfis do catálogo.

Verificações feitas nesta conferência:

- `python3 frontend/tests/css-camadas.browser.py comparar testes/css-camadas/fase0 testes/css-camadas/fase0-repeticao` → `112 imagens idênticas (cebce296 × cebce296)`.
- Verificação independente dos manifestos: os 112 PNGs de cada diretório existem e o SHA-256 de cada arquivo corresponde ao hash registrado; os 15 PDFs existem em cada rodada. Nenhum PNG ausente ou com hash divergente.
- A revisão atual (`git rev-parse HEAD`) é a mesma dos manifestos. CSS, `frontend/index.html` e fontes de runtime não têm diff em relação à revisão. A árvore agora tem uma exclusão staged de `frontend/src/ui/painel-tabs.test.mjs`, arquivo de teste órfão removido após a coleta das imagens, e o harness de captura está untracked. A exclusão do teste não altera a saída visual/runtime usada pelo baseline.

O comparador existente consulta primeiro os hashes do manifesto e só invoca ImageMagick `compare` se os hashes diferirem. Portanto, na igualdade ele não testa presença de arquivos por si só; a checagem independente acima cobre presença e SHA real de todos os PNGs. Os PDFs não têm hash no manifesto e não são comparados como arquivos. A prova visual de impressão é a igualdade de `impressao.png`, rasterizado da primeira página do PDF; ela não prova identidade binária dos PDFs nem páginas posteriores.

O script de captura existente tem SHA-256 `05eb788ef5dc36a78cbf7a87641500e72af6d95e7781838d8559e50bdda58aea`, mas está untracked e esse hash não foi gravado nos manifestos originais. O manifesto vincula os resultados à revisão do produto, não à versão exata do harness. Para auditoria reprodutível futura, rastrear o script ou registrar seu checksum nos metadados. Isso não invalida a igualdade de arquivos atualmente presentes.

## Checagens executadas nesta conferência

| Checagem | Comando | Resultado observado |
|---|---|---|
| TypeScript | `cd frontend && npm run typecheck` | Passou, sem erros |
| Fronteira open core | `node scripts/verificar-fronteira.mjs` | Passaram `fronteira`, `sem-cobranca`, `sem-segredo`, `sem-pii`, `sem-preco-doc` |
| Orçamento CSS | `node scripts/verificar-css.mjs` | Dentro do orçamento: 105 `!important` em 22 arquivos; 15 `:global(` em 1 arquivo |
| Testes Node | `cd frontend && node --test $(find src svelte/src \( -name '*.test.mjs' -o -name '*.test.mts' -o -name '*.test.ts' \))` | 1168/1168 passaram; 0 falhas, 0 ignorados |

A suíte Node foi executada após a exclusão staged do teste órfão `ui/painel-tabs.test.mjs`, coerente com a contagem final do relatório da suíte. O processo emitiu uma mensagem informativa de MathLive sobre APIs server-side, mas terminou com todos os testes aprovados.

## O que permanece apenas documentado nesta conferência

O relatório [SUITE-FASE0.md](SUITE-FASE0.md) registra build Vite isolado concluído e paridade browser aprovada (`103 IDs`, abas, edição, foco, scroll e navegação pré-textual). Não repeti esses dois passos: o build e o browser foram explicitamente coordenados por outra frente. Assim, seus resultados são evidência reportada no arquivo da suíte, não resultados reproduzidos por esta conferência.

O manifesto [BASELINE-CAPTURAS.md](BASELINE-CAPTURAS.md) descreve cobertura de desktop página única/dupla, folhas, mobile 390 px e imagem raster da impressão em 15 perfis. A coleta do browser não foi repetida. As capturas são adequadas como referência visual determinística para a Fase 1, com a ressalva de que o logo variável foi mascarado, conforme documentado no manifesto.

## Lacunas e efeito sobre o aceite

As lacunas do manifesto não impedem reconhecer estas pastas como baseline determinístico da **aparência coberta**: as duas rodadas estão presentes, seus 112 PNGs foram comparados e cada hash bate com seu manifesto. O conjunto ainda não representa o estado completo do editor: não cobre capas/pré-textuais, estados interativos, modo mobile de edição nem viewport 768 px.

Há um limite que bloqueia o aceite completo de alterações de impressão na Fase 4: o PDF rasterizado cobre apenas a primeira página. O próprio manifesto registra que regras para código longo podem cair na segunda página. Antes de aceitar a Fase 4, ampliar a fixture/exportação para comparar todas as páginas aplicáveis. Para as fases de `[hidden]` e componentes, executar as matrizes interativas/mobile indicadas nos respectivos planos; as capturas estáticas não são substitutas.

**Conclusão:** evidência local suficiente para usar `fase0` como referência determinística da matriz existente e seguir com a Fase 1 depois do aceite global previsto no plano. Build e paridade continuam apoiados no relatório de suíte, sem reprodução independente nesta conferência. O aceite de impressão completa continua pendente para a Fase 4.
