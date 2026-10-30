# Baseline de estados e impressão — Fase 0 (suplementar)

**Status: baseline suplementar completo; aceite de repetibilidade pendente.**
Duas rodadas completas de 15 perfis foram capturadas e comparadas. O comparador
encontrou cinco diferenças de antialias localizadas em bordas arredondadas; a
repetição pós-máscara ainda precisa ser capturada e passar sem divergência.
Isto não fecha a Fase 0 nos estados.

Complementa [BASELINE-CAPTURAS.md](BASELINE-CAPTURAS.md) (112 imagens, 15
perfis), que continua valendo para o que cobre. Nenhum CSS ou código de app foi
alterado. O harness `frontend/tests/css-estados.browser.py` importa os helpers
de `css-camadas.browser.py` por `importlib` sem editá-lo; a revisão atual limita
as máscaras ao ícone de marca herdado e aos dois contadores descritos abaixo.

## O que foi executado de fato

| Execução | Resultado |
|---|---|
| Rodadas antigas e smoke | Depuração de seletores, smoke de 2 perfis e capturas interrompidas foram descartados. A pasta `estados-fase0/` antiga não é fonte de baseline. |
| Captura completa `estados-fase0-luna` | ✅ 15 perfis, 297 PNGs, 13 resultados `@page`; sem erro de página ou lacuna. |
| Repetição `estados-fase0-luna-repeticao` | ✅ Mesma revisão, Chrome e cobertura: 15 perfis, 297 PNGs, 13 resultados `@page`; hashes dos PNGs presentes conferem com os manifestos. |
| Comparação dessas rodadas | ⚠️ 5 de 310 itens divergem em pequenas áreas de borda (detalhe abaixo); demais imagens, sondas, PDFs e provas `@page` coincidem. |

As duas rodadas completas são a evidência atual. Elas ainda não constituem
baseline determinístico aceito devido às cinco diferenças listadas abaixo. Os
artefatos do caminho legado `testes/css-camadas/estados-fase0/` continuam
descartados.

## Ruído localizado e máscara com sonda estrita

Na comparação sem estas máscaras, as cinco diferenças ficaram restritas às
bordas arredondadas, sem mudança de layout:

- `pagina-limpa`, `poster-classico`, `poster-dados` e `poster-modular`:
  8–12 pixels na borda de `.nav-paginas-num`;
- `tese-ita`: 4 pixels na borda de `.count-badge`.

A correção do harness mascara apenas estes seletores, além do mascaramento já
existente de `.barra-marca-icone`: `.nav-paginas-num` e `.count-badge`. A máscara
é aplicada ao PNG da tela; **não há tolerância global de pixels**. O manifesto
lista cada seletor mascarado e seu motivo. A sonda compara estritamente, por
estado, o texto, retângulo arredondado (x/y/largura/altura e lados) e estilos
computados de display, visibility, cor, fundo, borda, raio, fonte e tamanho de:

- `.nav-paginas` (pai do contador);
- `.nav-paginas-num`;
- `.count-badge`.

Assim, a borda pode variar na rasterização, mas mudança de conteúdo, geometria,
display, visibilidade ou estilo calculado continua reprovando a comparação. O
aceite só ocorre depois de duas novas rodadas, com seletores/motivos de máscara
iguais no manifesto, cujas PNGs, sondas, PDFs rasterizados e medidas `@page`
coincidam integralmente.

## Cobertura do script (o que ele captura quando rodar inteiro)

Por perfil (15, o catálogo de `perfis/documento.mts`), documento fixo da Fase 0:

| Grupo | Estados (PNG + sonda de `[hidden]`) |
|---|---|
| Tablet 768 × 1024 (faixa 681–850 px dos `@media`) | `tablet-768`, `-folha-1`, `-recolhido`, `-reaberto`, `-aparencia` |
| Mobile 390 × 844, toque, DPR 2 | `mobile-page`, `mobile-edit`, `mobile-insert` (ver bloqueio) |
| Desktop 1500 × 1100 | `desk-painel-aberto-estrutura`, `desk-aba-{inserir,inspetor,aparencia,estrutura}`, `desk-painel-recolhido`, `-reaberto`, `desk-inspetor-com-bloco` |
| Pré-textuais (8 perfis que têm bloco próprio) | `pretextual-desk` + até 3 folhas **visíveis** |
| PDF **inteiro**, rasterizado por página (96 dpi) | `pdf-completo-pNNN.png` em `artbook`, `tese-ita`, `tese-unifesp`, `tcc-unip`; `pdf-pretextual-pNNN.png` nos três que têm pré-textual |
| `@page` dentro de `@layer` | 13 casos, medidos no PDF do Chromium com PyMuPDF |

O documento dos PDFs tem um 2º bloco de código sem quebra e com linha de 110
colunas (o fixo original só cobria `quebra: sim`).

Recolher/reabrir o painel usa `.fechar-painel-bancada button` e `#tab-estrutura`
(`#recolher-painel-esq` existe mas fica oculto na bancada). Clicar na aba já
ativa também recolhe — por isso a ordem das abas no script começa pelas outras.

## Achados confirmados nas rodadas completas

- **Sonda de `[hidden]`:** 84–87 elementos com o atributo por estado e **0** com
  `display` computado diferente de `none`. A sonda mede o `display` do **próprio
  elemento** (`ocultos_display_proprio_nao_none`); **não** é visibilidade
  efetiva (ancestral oculto, `visibility`, opacidade não entram).
- **"+" de inserir (`#mobile-editor-insert`) só existe no `artbook`**
  (`mobile-editor.mts:atualizarBreakpoint`). Nos outros perfis o estado é
  registrado como `nao_aplicavel`, não como falha.
- **Bloqueio real no Artbook mobile:** o toque no "+" é interceptado por
  `button#zoom-menos.nav-paginas-btn` (bbox `[322, 717, 46, 46]`, ponto
  `[345, 740]`). O script faz toque real com limite de 1 s; ao bloquear, grava
  bbox/`elementFromPoint` e usa clique **sintético**, e o estado sai com o nome
  **`mobile-insert-sintetico`** (flag `modo: sintetico` em `toques`). **Isso não
  prova que um dedo alcança o botão** — é um possível bug de layout fora desta
  migração, registrado, não corrigido.
- **Pré-textual:** `tese-ita` gerou 6 `.papel-pretextual` (9 folhas no total) e
  só as folhas 1, 7 e 8 estão visíveis (os pré-textuais são empilhados); por
  isso o script fotografa só folhas visíveis. Os pré-textuais usam dados
  fictícios mínimos; o app completa o resto com os defaults. Nada aqui valida o
  conteúdo contra o modelo oficial.
- **PDF completo:** os quatro perfis com código têm 2 páginas no PDF principal;
  `tese-ita` 9, `tcc-unip` 10 e `tese-unifesp` 12 páginas com pré-textual.
  Os PDFs foram rasterizados página a página; `PDFs binários não são
  comparados`. Perfil com `< 2` páginas vira lacuna registrada.
- **`@page` × `@layer` no Chromium:** as duas rodadas completas produziram os
  mesmos 13 resultados, usando Chrome 155:

| Caso | Tamanho do PDF |
|---|---|
| sem camada (controle) / só em camada | 99,8 × 149,9 mm (= 100 × 150, arredondamento em pt) |
| duas sem camada, a última vence | 120 × 170 |
| camada e depois sem camada | 120 × 170 |
| **sem camada e depois camada** | **120 × 170 (a regra em camada, que vem depois, venceu)** |
| duas camadas, ordem declarada | a última camada vence (120 × 170); invertendo `@layer b,a` vence `a` (100 × 150) |
| dentro de `@media print` em camada | 100 × 150 (aplicada) |
| `@page :first` em camada | 120 × 170 |
| runtime sem camada sobre camada (como `app.ts:fixarTamanhoDoPerfil`) | 176 × 240 ✅ |
| runtime sem camada, **e depois** camada inserida | **209,9 × 297 — a camada que chegou depois venceu** |

  Leitura observada nessas rodadas: `@page` em camada **é
  aplicada**, e a ordem entre camadas é respeitada, mas contra regra **sem
  camada** o Chromium parece decidir por **ordem no documento**, não por "sem
  camada vence". Hoje isso é seguro para o app (o `<style>` do runtime fica no
  fim do `<head>`), mas **quebra se um CSS de perfil carregado depois
  (`link[data-perfil-css]`) trouxer `@page` dentro de `@layer`**. Se a Fase 4
  mover `@page` para camada, provar a ordem de inserção do runtime antes.

## Correções do harness já aplicadas

- Toque real com `timeout=1000`; bloqueio registrado (bbox + `elementFromPoint`);
  captura sintética com **nome e flag explícitos**, sem alegar que o toque passou.
- Manifesto gravado a cada perfil e no `finally`; falha por perfil vira
  `falhas` e o processo sai com código 1 no fim; `--mesclar` acrescenta perfis a
  um manifesto existente (para rodar em blocos sem sobrescrever).
- Sonda renomeada para `ocultos_display_proprio_nao_none` (com comentário).
- As capturas mascaram somente `base.INSTAVEIS` mais `.nav-paginas-num` e
  `.count-badge`; o manifesto registra cada seletor com o motivo. Para os dois
  elementos com ruído, a sonda guarda texto, retângulo completo arredondado e
  display, visibility, cor, fundo, borda, raio, fonte e tamanho. O pai
  `.nav-paginas` também é sondado. Como o comparador já compara as sondas por
  igualdade estrutural, mudanças de geometria ou estilo continuam falhando.
- Máscara nova baseada no diff observado: `.nav-paginas-num` (8–12 pixels de
  antialias na borda) e `.count-badge` (4 pixels na borda). Não há tolerância
  global; qualquer pixel divergente fora das áreas enumeradas reprova.
- `comparar`: exige o **mesmo conjunto** de perfis e de estados; confere que os
  dois PNGs **existem** e **recalcula o SHA** dos dois (não confia no
  manifesto); checa o código de retorno do ImageMagick (`compare` devolve 2 em
  erro); falha se qualquer rodada registrou `falhas` ou erro de página.
- Lacunas esperadas (`lacunas`, `nao_aplicavel`, toque sintético) são **listadas
  separadamente** das falhas, e precisam coincidir entre rodadas.
- Mensagem final fala em PNGs idênticos, sondas, contagem de páginas, medidas e
  texto dos PDFs e tamanhos de `@page`; **PDFs binários não são comparados** (a
  prova é a rasterização por página).

O comparador foi executado sobre as duas capturas completas. Ele achou as cinco
diferenças de antialias e confirmou igualdade dos demais itens; não foi
executado ainda após a nova máscara. O modo `--mesclar` continua sem verificação.

## Como executar (centralizado, um processo por vez)

```sh
# outputs novos e distintos; não reutilizar a pasta parcial legada
python3 frontend/tests/css-estados.browser.py capturar --saida testes/css-camadas/estados-fase0-mascaras-a
python3 frontend/tests/css-estados.browser.py capturar --saida testes/css-camadas/estados-fase0-mascaras-b
python3 frontend/tests/css-estados.browser.py comparar testes/css-camadas/estados-fase0-mascaras-a testes/css-camadas/estados-fase0-mascaras-b
```

O smoke levou ~36 s para 2 perfis; a estimativa para 15 é de 5–8 min por
rodada (não medida). Se passar de 10 min num único comando, rode em blocos com
`--perfis a,b,c` e `--mesclar`, e `--so page` para a prova de `@page`.
Depois da Fase 1, repita `capturar` para `estados-fase1` e use `comparar`
contra `estados-fase0`.

## Limites que continuam abertos

- **Sem baseline aceito** até as duas novas rodadas pós-máscara coincidirem em
  todos os PNGs e sondas.
- Só 768 px de largura no tablet; não há 900/1000/1100 px (outros `@media`).
- Sem hover, foco por teclado, arrasto, modais, modo revista nem seleção de
  texto (só o clique no parágrafo para abrir o inspetor).
- A sonda de `[hidden]` não mede visibilidade efetiva.
- Pré-textuais com dados fictícios mínimos; `pdf-pretextual` só em `tese-ita`,
  `tese-unifesp` e `tcc-unip` (o `artbook` não tem pré-textual).
- Os PDFs dos perfis sem código (pôsteres, FAPESP, USP, página limpa, TG ITA)
  não entram no PDF completo, por escopo.
- `@page`: resultados de uma rodada só e em Chrome 155 (o do baseline anterior);
  não há prova em outro navegador.

## Aceite final pelo coordenador

Após estabilização do harness, duas coletas completas separadas foram executadas
pelos agentes GPT Luna: `estados-fase0-estavel-a` e `estados-fase0-estavel-b`.
Ambas: 297 PNGs, 15 perfis, zero falhas de execução/erros de página. O coordenador
executou o comparador em 2026-10-29: **310 itens iguais**, com SHA real dos PNGs,
sondas, contagem/medidas/texto e rasterizações dos PDFs e 13 casos `@page`.
O baseline suplementar está aceito nesses cenários; a limitação de toque real no
Inserir do Artbook permanece registrada. O estado anterior deste documento
registra o histórico das tentativas, não invalida este aceite posterior.

```sh
python3 frontend/tests/css-estados.browser.py comparar testes/css-camadas/estados-fase0-estavel-a testes/css-camadas/estados-fase0-estavel-b
```
