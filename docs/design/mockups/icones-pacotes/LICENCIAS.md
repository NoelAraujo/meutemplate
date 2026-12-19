# Licenças e atribuições

Este mockup usa **SVGs reais de pacotes de ícones de código aberto**, baixados dos pacotes npm e gravados localmente em `icones/`. Os desenhos foram embutidos no JavaScript `pacotes-icones.js` para funcionar offline, sem CDN em runtime. Os textos completos das licenças estão em `licencas/`; o resumo de atribuição está em `NOTICE`; o inventário de pacotes, arquivos e hashes está em `manifest.json`.

> Isto é um registro técnico, não um parecer jurídico. A avaliação de compatibilidade foi feita para o uso pretendido: distribuição do repositório do projeto (AGPL-3.0-or-later) com os SVGs embutidos/redistribuídos como parte do app.

## Pacotes incluídos

| pacote | versão | licença | copyright / atribuição | texto local |
|---|---|---|---|---|
| Fluent UI System Icons | 1.1.348 | MIT | Copyright (c) 2020 Microsoft Corporation | [fluentui-MIT.txt](licencas/fluentui-MIT.txt) |
| Material Symbols | 0.51.0 | Apache-2.0 | Google / pacote @material-symbols/svg-400 | [material-symbols-Apache-2.0.txt](licencas/material-symbols-Apache-2.0.txt) |
| Phosphor Icons | 2.1.1 | MIT | Copyright (c) 2023 Phosphor Icons | [phosphor-MIT.txt](licencas/phosphor-MIT.txt) |
| Tabler Icons | 3.60.0 | MIT | Copyright (c) 2020-2026 Paweł Kuna | [tabler-MIT.txt](licencas/tabler-MIT.txt) |
| Bootstrap Icons (referência) | 1.13.1 via @iconify-json/bi 1.2.7 | MIT | Copyright (c) 2019-2024 The Bootstrap Authors | [bootstrap-icons-MIT.txt](licencas/bootstrap-icons-MIT.txt) |

Os pacotes foram obtidos do npm em 2026-12-19:

- `https://registry.npmjs.org/@fluentui/svg-icons/-/svg-icons-1.1.348.tgz`
- `https://registry.npmjs.org/@material-symbols/svg-400/-/svg-400-0.51.0.tgz`
- `https://registry.npmjs.org/@phosphor-icons/core/-/core-2.1.1.tgz`
- `https://registry.npmjs.org/@tabler/icons/-/icons-3.60.0.tgz`
- `https://registry.npmjs.org/@iconify-json/bi/-/bi-1.2.7.tgz` (para o conjunto atual do app)

### Obrigações práticas

- **MIT** (Fluent, Phosphor, Tabler, Bootstrap): manter o aviso de copyright e o texto da licença em cópias do código/SVGs. Os textos estão em `licencas/`.
- **Apache-2.0** (Material Symbols): manter a licença, incluir avisos de alterações se houver e manter eventuais NOTICE do upstream. O pacote `@material-symbols/svg-400` traz `LICENSE`; não há um NOTICE separado no pacote baixado.
- Os SVGs do mockup não foram recoloridos dentro dos arquivos: a cor vem de `currentColor` no runtime. Isso reduz, mas não elimina, a obrigação de registrar a procedência.
- O conjunto Bootstrap atual já está coberto pelo NOTICE da raiz do repositório; este folder traz uma cópia local do texto MIT.

## Compatibilidade com AGPL-3.0-or-later

- **MIT, Apache-2.0 e ISC** são licenças permissivas compatíveis com a redistribuição dentro de um projeto AGPL-3.0-or-later; a obra combinada continua sob AGPL e os avisos originais são preservados.
- **CC BY 4.0** (usada pelo Font Awesome Free para os ícones) é uma licença de atribuição; a FSF a considera compatível com GPLv3 (o que serve de base para AGPLv3), mas exige crédito. O Font Awesome também diz que o conjunto Free é "GPL friendly". Não usamos Font Awesome nesta primeira versão; se entrar, precisa de atribuição e de texto de licença.
- **Licenças próprias com restrição de redistribuição** (Flaticon/Freepik, Remix Icon v4.9.1) não foram adotadas, conforme abaixo.

## Candidatos avaliados e não incluídos

### Flaticon / Freepik

- Licença própria com atribuição, limites de uso e **restrição de redistribuição dos arquivos editáveis**. A documentação de suporte do Flaticon afirma que os arquivos originais ou modificados (AI/PSD/EPS) não podem ser redistribuídos, vendidos ou alugados, inclusive por usuários Premium; a documentação de apps diz que o app não pode implicar redistribuição das imagens. ([Apps e jogos — suporte Flaticon](https://support.flaticon.com/s/article/Apps-and-games-FI?language=es), [Personal use — suporte Flaticon](https://support.flaticon.com/articles/es/Knowledge/Personal-use-FI))
- Como o mockup redistribuiria SVGs editáveis dentro do repositório AGPL e do pacote do app, a atribuição não resolve a restrição. **Não foram baixados nem usados arquivos Flaticon/Freepik.**

### Remix Icon

- O metadata npm de `remixicon@4.9.1` ainda declara `Apache-2.0`, mas o arquivo `License` do pacote é a **Remix Icon License v1.0 (janeiro de 2026)**, com restrições a venda avulsa, biblioteca concorrente e uso como marca. ([License no repositório](https://raw.githubusercontent.com/Remix-Design/RemixIcon/master/License))
- Por causa da divergência metadata × licença e das restrições, **Remix Icon não foi incluído**.

### Font Awesome Free

- Licença oficial: ícones em **CC BY 4.0**, fontes em SIL OFL 1.1, código em MIT; atribuição é obrigatória (os arquivos normalmente trazem comentários de atribuição). ([Font Awesome Free License](https://fontawesome.com/license/free))
- É compatível com projetos GPL/AGPL com atribuição e registros; a FSF considera CC BY 4.0 compatível com GPLv3. ([FSF: CC BY 4.0 e CC BY-SA 4.0 na lista de licenças livres](https://www.fsf.org/blogs/licensing/cc-by-4-0-and-cc-by-sa-4-0-added-to-our-list-of-free-licenses))
- **Não incluído nesta primeira leva**: os seis estilos já estavam preenchidos por MIT/Apache-2.0; Font Awesome pode ser acrescentado com os devidos avisos.

### Hugeicons Free

- A página de licenciamento do Hugeicons diz que os ícones gratuitos estão sob **MIT**. ([License Agreement — Hugeicons](https://hugeicons.com/license-agreement))
- Compatível; **não incluído nesta primeira leva**.

### Iconify

- A Iconify é um **agregador**: cada conjunto tem a licença do seu autor; não existe uma licença única do agregador. ([icon-sets](https://icon-sets.iconify.design/))
- O conjunto atual do app usa `@iconify-json/bi`, que por sua vez deriva de Bootstrap Icons; a licença MIT do Bootstrap está registrada acima.
- Para esta rodada, os pacotes foram baixados diretamente do npm, e não via API/CDN da Iconify.

### Lucide, Iconoir, Heroicons

- Licenças compatíveis: Lucide é ISC; Iconoir é MIT (`license` no npm 7.12.2); Heroicons é MIT. **Não entraram nesta primeira leva** por tempo e sobreposição de estilo com Tabler/Phosphor/Fluent. Podem ser acrescentados depois.

### Outras observações

- O Font Awesome Free e o Hugeicons usam ícones que podem ter marcas registradas de terceiros (logos, marcas); a licença do conjunto não concede direitos de marca. O mesmo cuidado vale para ícones de marca em qualquer conjunto.
- O projeto está sob AGPL-3.0-or-later. A distribuição dos SVGs selecionados deve acompanhar `NOTICE`, `licencas/` e este arquivo.

## Mapeamento e cobertura

Os 19 comandos do recorte são mapeados para cada estilo. Quando um pacote não tem um equivalente completo, o mapeamento usa uma aproximação e isso é declarado na página (seção Cobertura) e no `manifest.json` (campo `status`/`nota`). Resumo:

| estilo | pacote | cobertura | substituições declaradas |
|---|---|---|---|
| Fluent UI · Regular | Fluent UI System Icons | 19/19 | 4 |
| Fluent UI · Filled | Fluent UI System Icons | 19/19 | 4 |
| Material Symbols · Rounded | Material Symbols | 19/19 | 4 |
| Phosphor · Regular | Phosphor Icons | 19/19 | 5 |
| Phosphor · Duotone | Phosphor Icons | 19/19 | 5 |
| Tabler Icons · Outline | Tabler Icons | 19/19 | 4 |
| Atual (Bootstrap) | Bootstrap Icons | 19/19 | referência |

Fontes das versões locais e hashes por arquivo: `manifest.json`.
