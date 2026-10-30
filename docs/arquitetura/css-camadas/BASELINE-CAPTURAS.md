# Capturas de referência — Fase 0

**Coleta:** 2026-10-29, revisão `cebce29`, sem mudança em `frontend/` (o
manifesto registra `arvore_suja: []`). Chrome 155.0.8059.84 headless.
Executada pelo item `css-capturas` do [plano](../PLANO-CAMADAS-CSS.md).

## Como reproduzir e comparar

```sh
# referência (já feita) e a rodada da fase seguinte
python3 frontend/tests/css-camadas.browser.py capturar --saida testes/css-camadas/fase0
python3 frontend/tests/css-camadas.browser.py capturar --saida testes/css-camadas/fase1
python3 frontend/tests/css-camadas.browser.py comparar testes/css-camadas/fase0 testes/css-camadas/fase1
```

O script sobe um Vite próprio numa porta livre (não disputa `frontend/dist`
nem a 5200), carrega o mesmo documento fixo em todos os perfis e grava
`manifesto.json` com o SHA-256 de cada PNG. `comparar` sai com 1 em qualquer
divergência e grava `diff-*.png` ao lado da imagem nova.

As imagens (17 MB) ficam em `testes/css-camadas/fase0/`, que é local
(`testes/` está no `.gitignore`).

## Aceite: o baseline é determinístico

Duas rodadas seguidas na mesma revisão: **112 de 112 imagens idênticas**
(`fase0` × `fase0-repeticao`). Sem isso, "capturas idênticas" não valeria
como aceite da Fase 1.

A primeira tentativa divergiu em 8 imagens de tela inteira, todas num
retângulo de 21 × 15 px: o SVG `.barra-marca-icone`, que recebe
`--grupo-fundo` de forma assíncrona e varia na suavização. Ele fica
**mascarado** (magenta) nas capturas de tela inteira (`INSTAVEIS` no script).
As capturas de folha e de impressão não o incluem.

## Cobertura

**15 perfis**, ou seja, o catálogo inteiro de `perfis/documento.mts`. A lista
original do plano tinha 7 e incluía `academico`, que **não é perfil**: é a
folha que USP, página limpa e pôsteres carregam por baixo da própria (e que o
shell pré-carrega até no Artbook). Ela entra na prova por esses perfis.

| Perfil | Imagens | Observação |
|---|---:|---|
| artbook | 8 | `duas-colunas` |
| pagina-limpa, pagina-duas-colunas | 8 cada | carregam `pagina-limpa.css` sob demanda |
| tg-ita, tese-ita, tcc-unip, tese-unifesp | 8 cada | |
| usp-ifsc, usp-ifsc-en | 8 cada | carregam `usp-ifsc.css` sob demanda |
| fapesp-regular, fapesp-bolsas | 8 cada | |
| poster-classico/-modular/-editorial/-dados | 6 cada | uma folha só |

Por perfil:

| Cenário | Arquivos |
|---|---|
| Desktop 1500 × 1100, uma página | `desktop-uma.png` + `desktop-uma-folha-N.png` |
| Desktop 1500 × 1100, duas páginas lado a lado | `desktop-duas.png` + `desktop-duas-folha-N.png` |
| Impressão: 1ª página do PDF (`prefer_css_page_size`), 96 dpi | `impressao.pdf` + `impressao.png` (só o PNG entra na comparação) |
| Mobile 390 × 844, toque, DPR 2 | `mobile.png` |

Nenhum erro de página em nenhum perfil.

## Lacunas conhecidas (o que este baseline NÃO prova)

- **Pré-textuais:** o documento fixo não tem capa, folha de rosto nem
  sumário, então `.marca-ita`, as fichas e o fólio romano não aparecem.
- **Estados interativos:** sem seleção, hover, foco, arrasto, modais,
  popover de aparência nem painel recolhido. A Fase 2 (`[hidden]`) e a
  Fase 5 precisam de conferência própria desses estados.
- **Mobile em modo edição:** só o modo `page` (o padrão).
- **768 px:** a Fase 5 pede; não está aqui.
- **Impressão:** só a 1ª página. As regras de `@media print` sobre código
  longo (`tese-ita`, `tese-unifesp`, `tcc-unip`, `artbook`) caem na 2ª folha
  na maioria dos perfis. Antes da Fase 4, estender para o PDF inteiro.

## Achado colateral (não é da migração)

No pôster, o bloco de código com `quebra: sim` sobrepõe a linha quebrada à
linha numerada seguinte (`poster-*/desktop-uma.png`, bloco "Soma"). Está no
baseline como está. Tratar fora deste plano.
