# Pacotes de ícones reais + cor por ícone

Mockup offline do ribbon do **meutemplate** (categoria **Layout**: 5 grupos, 19 comandos) comparando **pacotes de ícones reais**, baixados e salvos localmente, com os seis esquemas de cor que já existiam.

A página cruza **pacote/estilo × esquema de cor**. O trilho `Antes` continua sendo o conjunto atual do app (Bootstrap, monocromático); o `Depois` combina o pacote/estilo escolhido com o esquema de cor. O chrome do ribbon permanece o mesmo: fundo branco, botões neutros, tipografia e medidas atuais, seleção azul-clara e cor apenas no SVG.

> Rodada 04. As rodadas anteriores continuam em `../icones-coloridos/` (cor por ícone e tentativa de famílias autorais) e `../icones-ribbon/` (direções iniciais). Nada aqui é importado pelo editor; não houve alteração de produção nem commit.

## Abrir

Abra `index.html` no navegador. Funciona via `file://`, sem build, sem CDN e sem rede em runtime. Verificado no Chromium 159.

## Pacotes e estilos

| id | pacote / estilo | versão | licença | origem |
|---|---|---|---|---|
| `atual` | Atual (Bootstrap) — referência | 1.13.1 via @iconify-json/bi 1.2.7 | MIT | `frontend/src/ui/ribbon-icones.mts` |
| `fluent-regular` | Fluent UI System Icons · Regular | 1.1.348 | MIT | npm `@fluentui/svg-icons` |
| `fluent-filled` | Fluent UI System Icons · Filled | 1.1.348 | MIT | npm `@fluentui/svg-icons` |
| `material-rounded` | Material Symbols · Rounded | 0.51.0 | Apache-2.0 | npm `@material-symbols/svg-400` |
| `phosphor-regular` | Phosphor Icons · Regular | 2.1.1 | MIT | npm `@phosphor-icons/core` |
| `phosphor-duotone` | Phosphor Icons · Duotone | 2.1.1 | MIT | npm `@phosphor-icons/core` |
| `tabler-outline` | Tabler Icons · Outline | 3.60.0 | MIT | npm `@tabler/icons` |

São **4 pacotes, 6 estilos**, mais o Atual como referência. O padrão é `Fluent UI · Regular` com `Cores individuais`. A escolha de pacote, esquema e comando em prova fica em `localStorage`.

Cada estilo tem os 19 comandos mapeados. Os cartões de pacote mostram licença, versão, cobertura e uma amostra colorida; os cartões de esquema usam o pacote selecionado.

## Cobertura e substituições

Cobertura é 19/19 em todos os estilos. Quando o pacote não tem um equivalente completo do comando, o ícone mais próximo é marcado como **substituição** e ganha uma observação; os demais são **diretos**. Os nomes nativos dos ícones e as observações aparecem na seção **Cobertura** da página e em `manifest.json`.

Resumo das substituições declaradas:

- **Fluent UI Regular/Filled (4):** Template → `slide_layout`; Carregar Exemplo → `document_arrow_down`; Carregar Exemplo de atividades → `water`; Autor-data → `text_quote`.
- **Material Symbols Rounded (4):** Template → `dashboard_customize`; Carregar Exemplo → `radar`; Carregar Exemplo de atividades → `water_drop`; Autor-data → `format_quote`.
- **Phosphor Regular/Duotone (5):** Template → `layout`; Carregar Exemplo → `file-arrow-down`; Carregar Exemplo de atividades → `drop`; Autor-data → `quotes`; Uma coluna · A4 → `article`.
- **Tabler Icons Outline (4):** Carregar Exemplo → `radar-2`; Carregar Exemplo de atividades → `droplet`; Autor-data → `quote`; Versão do aluno → `school` (prédio escolar; o pacote não tem capelo).

Exemplos de mapeamentos diretos: `document_code` (Código LaTeX), `eraser` (Limpar), `lightbulb` (Dicas), `chalkboard-teacher`/presenter/co_present (Professor), `graduation-cap`/hat_graduation/school (Aluno), `git-diff`/item_compare/compare/git-compare (Comparar), `text_column_two`/columns-2 (Duas colunas), `document_question_mark`/quiz/help (Enunciados).

## SVGs, licenças e atribuições

Os 114 SVGs selecionados (19 × 6 estilos) estão em `icones/<estilo>/`, com os nomes originais dos pacotes. O bundle `pacotes-icones.js` embute o miolo desses SVGs para render offline; `manifest.json` lista estilo, comando, arquivo local, nome nativo, status, observação e SHA-256. O conjunto Atual continua em `icones.js`.

Os textos completos estão em `licencas/`; a atribuição consolidada em `NOTICE`; a análise em `LICENCIAS.md`:

- Fluent UI System Icons — MIT (Copyright 2020 Microsoft Corporation);
- Material Symbols — Apache-2.0;
- Phosphor Icons — MIT (Copyright 2023 Phosphor Icons);
- Tabler Icons — MIT (Copyright 2020-2026 Paweł Kuna);
- Bootstrap Icons — MIT (Copyright 2019-2024 The Bootstrap Authors), conjunto atual via @iconify-json/bi 1.2.7.

### Candidatos avaliados e não usados

- **Flaticon / Freepik:** licenças próprias restringem redistribuir, vender ou alugar arquivos editáveis; a página de suporte do Flaticon diz que os arquivos originais ou modificados (AI/PSD/EPS) não podem ser redistribuídos, e a de apps veda redistribuição das imagens. Um repositório AGPL com os SVGs embutidos não se encaixa com segurança. Nenhum arquivo Flaticon/Freepik foi baixado ou usado.
- **Font Awesome Free:** ícones CC BY 4.0 + fontes OFL + código MIT; é GPL-friendly e a FSF considera CC BY 4.0 compatível com GPLv3, com atribuição obrigatória. É viável, mas não entrou nesta primeira leva; os seis estilos já estavam cobertos.
- **Remix Icon:** o npm 4.9.1 ainda declara Apache-2.0, mas o `License` do pacote é a licença própria v1.0 (janeiro de 2026), com restrições de venda avulsa e biblioteca concorrente. Divergência de metadata + restrições → fora.
- **Hugeicons Free:** a licença vigente é MIT; compatível, não incluído nesta primeira leva.
- **Iconify:** agregador; cada conjunto mantém a própria licença. O app já usa `@iconify-json/bi` como origem do conjunto Bootstrap; nesta rodada os outros pacotes foram baixados direto do npm, sem API/CDN da Iconify.
- **Lucide, Iconoir, Heroicons:** licenças compatíveis (ISC/MIT), mas não entraram nesta primeira leva por tempo e sobreposição de estilo.

Fontes e datas: ver `LICENCIAS.md` e as URL dos pacotes no `NOTICE`. Isto é registro técnico, não parecer jurídico.

## Esquemas de cor

Os seis esquemas foram preservados:

- Cores individuais;
- Sóbrio acadêmico;
- Semântico por grupo;
- Viva, mas elegante;
- Duotone sutil;
- Alto contraste.

O estado ativo permanece com a pílula azul-clara e o rótulo azul do sistema; a cor do comando nunca pinta o fundo, o rótulo ou a borda. O `Duotone sutil` continua sendo um halo CSS de 13% atrás do glifo; agora convive com o estilo **Phosphor · Duotone**, que é um duotone real do pacote (segundo plano a 20%). A escolha de um não altera a do outro.

## Arquivos

- `index.html` — página.
- `estilos.css` — página + chrome fiel do ribbon; Hanken Grotesk embutida em base64.
- `dados.js` — comandos, grupos e esquemas de cor.
- `icones.js` — SVGs atuais (Bootstrap), para o Antes e a referência.
- `pacotes-icones.js` — SVGs dos pacotes + metadados, licenças e mapeamentos.
- `app.js` — interface, estados, mapa, cobertura, licenças, tokens e verificação.
- `icones/` — 114 SVGs originais selecionados por estilo.
- `licencas/` — textos completos das licenças.
- `manifest.json` — fonte, versão, arquivo e hash de cada ícone selecionado.
- `NOTICE` e `LICENCIAS.md` — atribuições e análise.
- `fontes/OFL-HankenGrotesk.txt` — licença da fonte.
- `capturas/` — capturas da página.

## Verificação

Em Chromium 159, via `file://`, em 1440 px e 390 px:

- console sem erros; sem requests externas em runtime;
- 7 opções de pacote/estilo (6 estilos + Atual), 19 comandos por estilo, 6 esquemas, 19 linhas no mapa e 19 linhas de cobertura;
- todos os 6 estilos renderizam com o `viewBox` e os atributos de tinta do pacote; `Fluent UI Regular/Filled`, `Material Symbols Rounded`, `Phosphor Regular/Duotone` e `Tabler Outline` trocam entre si pela página;
- troca de pacote atualiza prévia, cartões de esquema, mapa, cobertura, estados e tokens; troca de esquema atualiza prévia, cartões de pacote, tokens e conferência;
- cópia dos tokens e download .css testados; persistência de pacote/esquema/comando testada;
- sem overflow horizontal da página em 1440 px e 390 px.

## Capturas

- `capturas/01-topo.png`
- `capturas/02-previa-fluent-regular.png`
- `capturas/03-pacotes.png`
- `capturas/04-previa-phosphor-duotone.png`
- `capturas/05-mapa-fluent-regular.png`
- `capturas/06-mapa-phosphor-duotone.png`
- `capturas/07-estados-fluent-regular.png`
- `capturas/08-esquemas.png`
- `capturas/09-cobertura-fluent-regular.png`
- `capturas/10-licencas.png`
- `capturas/11-tokens.png`
- `capturas/12-verificacao.png`
- `capturas/13-mobile-previa.png`
- `capturas/14-mobile-pacotes.png`

## Limites desta primeira versão

- 4 pacotes/6 estilos (o pedido pedia 4–6); Atual fica como referência.
- Font Awesome Free é elegível com atribuição, mas não foi incluído.
- Flaticon/Freepik não foram usados por restrição de redistribuição de editáveis; Remix Icon ficou fora pela licença própria.
- A cobertura é 19/19 em todos os estilos, mas 4–5 comandos por estilo usam **substituições** declaradas (principalmente Template, Exemplo, Exemplo de atividades e Autor-data).
- Cores e estados continuam os do ribbon atual; a única mudança visual é desenho/cor do SVG. A pílula azul do ativo foi mantida de propósito.
- O recorte é a categoria Layout do ribbon.
