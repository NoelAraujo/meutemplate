# Preparação da camada `componentes` — Fase 1

Patch preparado em memória para aplicação coordenada depois do aceite do baseline. **Nenhum CSS/Svelte ativo foi alterado**; não rodei build, browser, servidor nem commit. O arquivo de patch está em `/tmp/meutemplate-css-fase1-componentes.patch` (não versionado), SHA-256 `6373f3dee82ea0ed96022168ae860e25535165193b1d9629ae0ac0bb89094e720`.

O patch tem 13 arquivos, 29 linhas adicionadas e nenhuma removida. Envolve em `@layer componentes` os nove CSS pedidos e `svelte/src/estilos/modal.css`. Nos três componentes Svelte, envolve somente o conteúdo existente de `<style>`; não toca markup, script, nomes de classe nem regras internas. Todos os três têm exatamente um `<style>`; nenhum foi omitido. `@charset` e `@import` não aparecem nos 10 arquivos CSS alvo. O gerador preserva um `@charset` inicial fora da camada se ele existir numa reaplicação sobre uma versão diferente do arquivo. Não houve normalização/reformatação do corpo.

O patch foi validado com `git apply --stat` e `git apply --check`; o Git reportou 13 arquivos/29 inserções e aceitou o patch sem aplicá-lo. Uma conferência posterior de `git status` mostrou nenhum arquivo ativo novo ou alterado nos diretórios CSS/Svelte alvo.

## SHA-256 dos arquivos antes do patch

| Arquivo | SHA-256 original |
|---|---|
| `frontend/css/ui.css` | `c488c970d1de352ddd898643f4485c8c992a6df4d73c44b5402232fcd904c48d` |
| `frontend/css/inspetor.css` | `19abbb8a5e741b35b3727469ced13d61e10cd18ffc051a703e6f7e045fa499ca` |
| `frontend/css/foco-ambiente.css` | `01fe4600977b1209b8de3f481054c5751c626446a56bbfd1f529787a9a31625a` |
| `frontend/css/foco-controles.css` | `9317022552513bea4a82503523ed67f4868c23284964ccb7e41f4d5fc03eca75` |
| `frontend/css/foco-inserir.css` | `2beecf9dcfaf23cf8e78cfdbfe7aed9a51cce6843c2090cc14f9f168fc4f304e` |
| `frontend/css/modo-sugerir.css` | `6434aba4e7a36c3b4dce9c56e79d3ea270c9cb950598509ba71475fb24f7fea4` |
| `frontend/css/ribbon-editor.css` | `99e1cfaacee581878e7a823a800c2a09a66e0dad25369260b3227c662b6e1f3b` |
| `frontend/css/aparencia-editor.css` | `c35ce8cbcb8b54c94dd37f963023319d57921779f12bf94d7bafd9b0a6560a0e` |
| `frontend/css/mobile-editor.css` | `e10b0cfea4ec520cea23775f89f33d2e918a7da20db6eee45539a0e4c4b508ec` |
| `frontend/svelte/src/estilos/modal.css` | `b903cd1477813497c803d4ac90e948b306f739b0418042bcb8da5ab8ef88b53c` |
| `frontend/svelte/src/componentes/EditorCompleto.svelte` | `6596105d1637d546886840616d1791edf4b4941c65b18534e9ce8fe0194bbf44` |
| `frontend/svelte/src/componentes/ModalProjetos.svelte` | `c167821fc9a68c16022bb7f529e3a8b8287f76f4f313aa91d41468c3b9177b54` |
| `frontend/svelte/src/componentes/ChamadaVoz.svelte` | `52852bdaff23018b698d9a48968ab132a26c5937abe20592459574a4370a48c9` |

## Correção mínima necessária antes do aceite visual

O risco já identificado em [REVISAO-INTEGRACAO-SONNET.md](REVISAO-INTEGRACAO-SONNET.md) é concreto nos arquivos deliberadamente fora deste patch:

- `mobile-editor.css` tem, dentro de `@media screen and (max-width: 680px)`, `.nav-paginas { display: none !important; }` — com o patch essa regra passa a importante em `componentes`.
- `bancada.css` tem `:root[data-bancada="sim"] .nav-paginas { display: inline-flex !important; }` em `@media screen`, camada posterior `bancada`.
- A precedência entre camadas importantes se inverte: a regra importante de `componentes` vence antes de especificidade e esconderia o navegador de páginas da bancada em mobile. No estado atual, a regra de bancada mais específica o mantém visível.

Correção mínima proposta para a integração — **não incluída no patch puro**: retirar `!important` da declaração mobile `.nav-paginas` em `mobile-editor.css`. A regra normal de mobile continuará escondendo o navegador no modo antigo, enquanto o `display:inline-flex !important` da bancada continuará vencendo no modo `data-bancada="sim"`, como ocorre hoje. Depois, confirmar o estado computado a 390 px e nas larguras próximas ao breakpoint. Alternativa equivalente, mas mais estrutural, é realocar/condicionar a regra mobile ao shell da bancada; isso envolve `bancada.css`, que permanece sob um único responsável.

O patch não resolve nem mascara esse conflito: foi mantido puro para o coordenador aplicar a correção mínima junto à integração após o baseline, sem alterar `bancada.css` ou `abertura-paginas.css` nesta preparação. O aceite final ainda exige comparar as capturas/PDF e validar estilo computado em dev e build.
