# Preparação do patch Fase 1 — camada de perfis

Patch isolado preparado em `/tmp/meutemplate-css-fase1-perfis.patch`. Ele envolve somente os 13 CSS autorizados em `@layer perfis { … }`; texto e ordem internos são preservados, com apenas linhas delimitadoras adicionadas. Nenhum CSS ativo foi alterado. Nenhum arquivo tinha `@charset`, portanto não foi necessário deslocar diretiva.

O patch foi gerado por `difflib.unified_diff` em memória, lendo bytes/UTF-8 e calculando SHA-256 da fonte antes de escrever o diff. O root deve comparar estes hashes com o estado do disco antes de aplicar; qualquer divergência invalida o patch preparado para aquele arquivo.

| Arquivo | SHA-256 original | Bytes |
|---|---|---:|
| `frontend/css/academico.css` | `c7d3fa662e9b31931d4935b87a9a7731d8a21fbd044aa7f76c01ada3c838ec9a` | 14099 |
| `frontend/css/fapesp.css` | `48e94706ad3cb8e524cc7d553e0e20abca15438e3d011c2b07db91fd8cc0ea00` | 3082 |
| `frontend/css/tg-ita.css` | `d3cc33d7315aa27096657093089ef37011801691b4b5251c6798036d0742f5bf` | 34296 |
| `frontend/css/tcc-unip.css` | `6f58a2d577c2af824c4c37451de8a72e9125c452ecf1d934fa06a1ede59d246f` | 22727 |
| `frontend/css/tese-ita.css` | `bff07d3a206daedc9bff036d13d90efda524d71c64d365ff29a0dc2289b5cd41` | 27941 |
| `frontend/css/tese-unifesp.css` | `3fe555efcbd96243c1b031bacd2822cb2e0ef5c37e7e8710b4669d29b98e513f` | 31550 |
| `frontend/css/usp-ifsc.css` | `2aa44bfa55c6de8e0dc5446a7a9bd6c7b32ee97968103614e463dbc6a35abddc` | 27954 |
| `frontend/css/pagina-limpa.css` | `6de53a819fc51a766a3a897da68107081ec8833ffd1f969966d47ed2ee1fa75a` | 3700 |
| `frontend/css/poster-base.css` | `02144f9a3a50670261f483e1bea0851b3b92873f6196aebd471388115ab7baa4` | 3848 |
| `frontend/css/poster-classico.css` | `c2ec4f70f2b4f813ea48c7902407da8fd7bbdd0237acff8a6cc9e5f45185841a` | 448 |
| `frontend/css/poster-modular.css` | `c2311ab0e12cd88e67b4082de4e2b715fab36ddb0c349e33cb18a5f0607a8830` | 725 |
| `frontend/css/poster-editorial.css` | `5b2f75a70de21e83ee09d541899403ffa656f23561cffa0fc2070b81c144d74e` | 901 |
| `frontend/css/poster-dados.css` | `e042c9c587e8bff4e1a55ed9489b183afe056cdb62e85a73e8d59ccd041e4e9c` | 633 |

## Cuidados ao aplicar e verificar

- A declaração global de ordem `@layer base, tema, componentes, bancada, perfis, utilidades;` precisa existir antes de qualquer stylesheet, conforme o plano. Sem ela, a primeira aparição dos nomes estabelece a ordem e pode inverter a intenção.
- O patch inclui `@page { size: A4; margin: 0; }` de `academico.css`, dentro de `perfis`. `artbook.css` e sua regra global 176×240 mm não estão no patch. `app.ts` cria/atualiza depois um `<style id="perfil-pagina-impressao">` global conforme o perfil ativo. Não inferir o resultado de `@page` a partir do wrapper: confirmar no navegador/PDF, especialmente Artbook ↔ Acadêmico e troca de perfil.
- Importante dentro de perfis terá prioridade menor que importante em `base`, mas maior que importantes em `utilidades`; essa inversão é relevante para os `!important` de fólio e impressão ainda presentes.
- O patch apenas prepara a camada; não afirma equivalência visual. O aceite das capturas e PDFs permanece pendente, assim como conflito computado em browser.

## Reprodução da preparação

O diff preparado tem 5.337 bytes e pode ser revisado sem aplicar. Foi usado um script Python que leu cada arquivo, montou em memória a versão com wrapper (mantendo `@charset` antes do wrapper se existisse), criou `unified_diff(..., fromfile='a/<caminho>', tofile='b/<caminho>')` e gravou o resultado no caminho temporário acima. Nenhum build, browser, captura ou commit foi executado.
