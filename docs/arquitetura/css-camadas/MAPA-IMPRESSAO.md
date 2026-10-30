# Mapa de impressão e destino da camada

**Coleta estática:** 2026-10-29; sem build, navegador, servidor ou PDF. Destino utilidades é a proposta Fase 4, não aceite.

## Métricas

A contagem encontra **30 regras @media print em 18 arquivos CSS e 2 blocos Svelte em EditorCompleto.svelte: 32 blocos ao todo**. Dentro delas há **33 declarações important**: 20 display:none, 8 de quebra/overflow de código (4 white-space + 4 overflow), e 5 restantes (outline 2; background, box-shadow e content 1 cada). Unidade é declaração, não linha ou número de seletores agrupados. “~13” não coincide com esses totais; o plano não define o que está sendo estimado. Há 2 regras @page estáticas e uma regra @page gerada/atualizada em runtime. CSS injetado por TS não tem bloco @media print nos pontos localizados. O comando abaixo reproduz os totais de blocos e important:


```sh
python3 - <<'PY'
from pathlib import Path
import re
arquivos = [(p, p.read_text(errors="replace")) for p in Path("frontend/css").rglob("*.css")]
for p in Path("frontend/svelte/src").rglob("*.svelte"):
    fonte = p.read_text(errors="replace")
    for estilo in re.findall(r"<style\b[^>]*>(.*?)</style\s*>", fonte, flags=re.S | re.I):
        arquivos.append((p, estilo))
blocos = important = css_blocos = svelte_blocos = 0
for caminho, texto in arquivos:
    texto = re.sub(r"/\*.*?\*/", " ", texto, flags=re.S)
    for m in re.finditer(r"@media\s+print\b", texto, flags=re.I):
        abre = texto.find("{", m.end())
        if abre < 0:
            continue
        profundidade, fim = 1, abre + 1
        while fim < len(texto) and profundidade:
            if texto[fim] == "{": profundidade += 1
            elif texto[fim] == "}": profundidade -= 1
            fim += 1
        corpo = texto[abre + 1:fim - 1]
        n = len(re.findall(r"!\s*important\b", corpo, flags=re.I))
        blocos += 1; important += n
        if caminho.suffix == ".svelte": svelte_blocos += 1
        else: css_blocos += 1
print(f"{css_blocos} blocos CSS + {svelte_blocos} blocos Svelte = {blocos}; {important} important")
PY
```

## Blocos @media print

| Fonte | Escopo / propriedades | important | Destino e riscos |
|---|---|---:|---|
| [ui.css:252](../../../frontend/css/ui.css:252) | Oculta editor-etiqueta (display). | 1 | utilidades; verificar estado de etiqueta. |
| [ui.css:1636–1663](../../../frontend/css/ui.css:1636) | Reset global: body display/overflow/fundo; oculta chrome, erro/folha vazia, medidor, painel matemático, formatação, trilho, ações de tabela/prancha, modais/abas; restaura display e dimensões de app/area/lupa/paginas; limpa fundo, sombra, outline e placeholder de prancha. | 11 | utilidades. display/overflow normais da area competem com shell bancada; camada posterior vence normais anteriores. |
| [ui.css:2263–2265](../../../frontend/css/ui.css:2263) | Oculta menu de comodidades. | 1 | utilidades; verificar menu residual. |
| [ui.css:2369](../../../frontend/css/ui.css:2369) | Oculta limite FAPESP. | 1 | utilidades, escopo de perfil. |
| [ui.css:2379–2381](../../../frontend/css/ui.css:2379) | Remove outline/sombra/fundo do bloco arrastado. | 1 | **Conflito direto:** [ui.css:2373–2378](../../../frontend/css/ui.css:2373) define outline important no mesmo seletor. Se estado ficar em componentes e reset em utilidades, o important anterior vence; arrasto pode manter o contorno no PDF. Manter ambas na mesma camada e ordem ou rever camadas; validar. |
| [artbook.css:565–567](../../../frontend/css/artbook.css:565) | codigo pre: white-space pre-wrap, overflow visible. | 2 | utilidades junto às regras de perfis; ver seção Código. |
| [artbook.css:820–822](../../../frontend/css/artbook.css:820) | Remove pseudo-crédito vazio (content). | 0 | utilidades; validar placeholder. |
| [artbook.css:1084–1087](../../../frontend/css/artbook.css:1084) | Papel: margem zero, sem sombra, break-after/page-break-after; último sem quebra. | 0 | utilidades; comparar dimensão e regras especiais do perfil. |
| [academico.css:290–293](../../../frontend/css/academico.css:290) | Papel acadêmico: margem/sombra e quebras. | 0 | utilidades, seletor de perfil preservado; concorre com papel Artbook em estados distintos. |
| [aparencia-editor.css:58](../../../frontend/css/aparencia-editor.css:58) | Oculta painel de aparência. | 1 | utilidades; menor prioridade entre importantes. Checar display important concorrente no estado aberto. |
| [bancada.css:38](../../../frontend/css/bancada.css:38) | Oculta controles fechar/dock; raio de papel zero. | 1 | utilidades; important perde para important de camada anterior. |
| [cronograma.css:14](../../../frontend/css/cronograma.css:14) | Cursor dos botões default. | 0 | utilidades. |
| [cronograma.css:49–53](../../../frontend/css/cronograma.css:49) | Oculta ferramentas/ações e limpa fundo/sombra/foco/placeholder. | 1 | utilidades; hover/focus continua ativo; important anterior venceria. |
| [cronograma.css:60–62](../../../frontend/css/cronograma.css:60) | Em hover/focus remove outline/sombra e limpa fundo. | 0 | utilidades; preservar ordem relativa dos blocos do cronograma. |
| [cronograma.css:67–70](../../../frontend/css/cronograma.css:67) | Remove pseudo-placeholder e esconde detalhe vazio. | 0 | utilidades. |
| [cuda.css:15](../../../frontend/css/cuda.css:15) | SVG: print-color-adjust exact e prefixo WebKit. | 0 | utilidades; validar fundos/cores. |
| [cuda.css:39](../../../frontend/css/cuda.css:39) | Oculta editor CUDA. | 1 | utilidades; auditar display important concorrente. |
| [fapesp.css:42–44](../../../frontend/css/fapesp.css:42) | Remove pseudo-placeholder de campo vazio. | 0 | utilidades, seletor de perfil. |
| [foco-ambiente.css:108](../../../frontend/css/foco-ambiente.css:108) | Oculta ações de foco na barra. | 0 | utilidades. |
| [foco-inserir.css:103–105](../../../frontend/css/foco-inserir.css:103) | Oculta painel e flyout inserir. | 1 | utilidades; bloco está fora do wrapper screen do arquivo. |
| [inspetor.css:119](../../../frontend/css/inspetor.css:119) | Oculta stats, barra de sintaxe e imagem do inspetor. | 1 | utilidades; conferir CSS Svelte. |
| [linha-tempo.css:233–239](../../../frontend/css/linha-tempo.css:233) | Oculta painel; adapta cores, stroke/fill de SVG. | 1 | utilidades; validar contraste e legenda. |
| [mobile-editor.css:212–215](../../../frontend/css/mobile-editor.css:212) | Oculta navegação, scrim, botões e cartões mobile. | 1 | utilidades; regras móveis fora de screen continuam aplicáveis. |
| [ribbon-editor.css:27](../../../frontend/css/ribbon-editor.css:27) | Oculta ribbon. | 1 | utilidades; conferir estado da ribbon. |
| [tcc-unip.css:214–221](../../../frontend/css/tcc-unip.css:214) | Remove crédito vazio; quebra código, overflow-wrap anywhere. | 2 | utilidades; ver Código. |
| [tcc-unip.css:548–561](../../../frontend/css/tcc-unip.css:548) | Oculta ações pré-textuais; papel A4 com dimensão, margem/sombra e quebras. O mesmo display none do botão aparece duplicado (549–550). | 0 | utilidades; preservar ordem entre blocos. Duplicação pode ser limpeza separada. |
| [tese-ita.css:594–611](../../../frontend/css/tese-ita.css:594) | Oculta ações/placeholder; quebra código; folha A4 e regras de margem/sombra/quebra. | 2 | utilidades; validar PDF e páginas especiais. |
| [tese-unifesp.css:645–663](../../../frontend/css/tese-unifesp.css:645) | Oculta ações/placeholders; quebra código; folha A4 e regras de margem/sombra/quebra. | 2 | utilidades; validar PDF e crédito vazio. |
| [tg-ita.css:25–27](../../../frontend/css/tg-ita.css:25) | Remove placeholder de figura vazia. | 0 | utilidades com escopo do perfil. |
| [tg-ita.css:404–411](../../../frontend/css/tg-ita.css:404) | Oculta ações, remove placeholder, limpa cor/fundo/sombra/decoração de destaques pendentes. | 0 | utilidades; verificar conteúdo e destaque. |
| [EditorCompleto.svelte:62–64](../../../frontend/svelte/src/componentes/EditorCompleto.svelte:62) | global body > #app: display block. | 0 | utilidades após prova compilador; a [PROVA-SVELTE-LAYER.md](PROVA-SVELTE-LAYER.md) já confirmou que @layer preserva escopo e :global. O aceite de CSS efetivamente carregado/print continua pendente; alvo é raiz, não .app. |
| [EditorCompleto.svelte:80](../../../frontend/svelte/src/componentes/EditorCompleto.svelte:80) | global .trilho-foco: display none. | 1 | utilidades ou camada Svelte provada pela [PROVA-SVELTE-LAYER.md](PROVA-SVELTE-LAYER.md). Important sem camada perde para important em camada; important em componentes/bancada vence utilidades. ui oculta .trilho; só coincide se nó tiver ambas as classes. |

Contagens por bloco somam 33 important declarations; lista com vários seletores conta como uma declaração.

## Código e perfil

[artbook.css:536–543](../../../frontend/css/artbook.css:536) declara white-space pre para .codigo pre na tela. O bloco print de Artbook muda para pre-wrap/visible com important. UNIP, tese ITA e UNIFESP repetem os dois valores no print e acrescentam overflow-wrap:anywhere. Há dois cenários distintos: na Fase 1, com Artbook em base e regras de perfil em perfis, o important de base vence o important de perfil pela inversão das camadas; na extração parcial da Fase 4, se o bloco base for movido a utilidades e o perfil ficar em perfis, o important de perfil vence o de utilidades, que tem menor prioridade. Se ambos forem movidos a utilidades, ficam na mesma camada; seletor de perfil mais específico e folha adicionada depois podem manter o desempate atual, desde que a ordem seja preservada. Os valores duplicados coincidem, mas overflow-wrap é exclusivo de perfil. Validar linhas longas nos PDFs.

## Regras @page

| Fonte | Regra / momento | Destino e risco |
|---|---|---|
| [artbook.css:1083](../../../frontend/css/artbook.css:1083) | Estática: papel 176×240mm, margem zero; fora de media print. | Contexto de página; não classificar automaticamente como seletor de utilidade. |
| [academico.css:289](../../../frontend/css/academico.css:289) | Estática: A4, margem zero; fora de media print. Perfil acadêmico é pré-carregado inclusive no Artbook, conforme [app.ts:98–101](../../../frontend/src/app.ts:98). | Conflito global com dimensão Artbook; @page não se condiciona por seletor HTML. |
| [app.ts:91–108](../../../frontend/src/app.ts:91) | Runtime: fixarTamanhoDoPerfil lê --papel-w/--papel-h, cria/atualiza style#perfil-pagina-impressao e é chamado nas linhas 119 e 146. Insere style no fim de head. | Corrige o conflito A4 × Artbook. Não retirar sem provar troca de perfil/PDF. Confirmar suporte/ordem caso regras @page entrem em @layer. |

## Impressão afetada por regras fora de media print

- [artbook.css:1072–1078](../../../frontend/css/artbook.css:1072): print-color-adjust exact e prefixo WebKit em papel e descendentes; comentário avisa que a opção de fundo do diálogo ainda controla a saída.
- [cronograma.css:10,20](../../../frontend/css/cronograma.css:10): cor cinza de estado ativo + print-color-adjust, também visível na tela.
- [cuda.css:2](../../../frontend/css/cuda.css:2): break-inside/page-break-inside avoid, além de margem/largura/cor.
- [poster-base.css:116–117,142](../../../frontend/css/poster-base.css:116): regras break-after/break-inside fora de media print.
- Demais regras de papel/perfil (dimensão, tipografia, cor, layout) definem geometria medida em tela e saída impressa.

## Inversão e riscos da extração

Ordem proposta: base, tema, componentes, bancada, perfis, utilidades. Para normais, utilidades tem maior prioridade; para important, tem menor. Portanto:
1. Reset de arrasto em utilidades perde para important de estado em componentes.
2. display:none!important em utilidades vence display normal, mas perde para display important em qualquer camada anterior. Auditar por elemento/propriedade.
3. Normais de print em utilidades vencem regras normais de camadas anteriores antes da especificidade; podem mudar margem, dimensões, fundo, content, outline e quebras.
4. Pôr blocos em camada comum altera desempate por ordem; preservar ordem de imports/links e dependências base → perfil, em especial papel e código.
5. @page e style dinâmico não são seletores; não mover automaticamente com @media print.

## Aceites pendentes
- PDFs de referência depois das Fases 1–3, para todos os perfis ativos.
- Tamanho físico (Artbook 176×240, perfis A4), margem, quebra pré-textual e ausência de página em branco.
- Cascata important após extração, foco/hover de cronograma e bloco arrastado ao imprimir.
- Ocultação de barra/painel/trilho/ribbon/inspetor/inserção/aparência/mobile/diálogos e campos hidden.
- CSS Svelte compilado, escopo/camada e comportamento @page após migração.
- Conteúdo vazio, destaques pré-textuais, cores/gráficos em PDF.

Mapa preparatório; não é aceite runtime/visual. Integrar limpeza só depois dos aceites prévios do plano.

## Integração da Fase 4 — 2026-10-30

Patch preparado por Claude Sonnet e integrado pelo coordenador: 32 blocos
originais de impressão extraídos para `utilidades`, sem mover `@page`; 31
importantes removidos. Duas exceções temporárias: reset do arrasto continua
na camada de componentes para vencer o destaque ainda importante; impressão do
menu de comodidades mantém importante para vencer o display inline autoral.
Esses produtores serão normalizados na Fase 5.

Aceite: 112 PNGs padrão e 310 itens suplementares idênticos às referências,
com PDFs completos e pré-textuais do conjunto de código. Build passou.
`css-comodidades.browser.py` também passou: menu real de curso TG ITA abre em
screen, some em print apesar do inline, reaparece em screen e fecha por Escape;
realce de arrasto do bloco real some em print. Sem erros de página.
O total global passou de 82 para 51 importantes.
