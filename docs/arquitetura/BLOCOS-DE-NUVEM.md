# Blocos de nuvem — como um recurso de servidor vira bloco

Decidido em 2026-10-06, e **implementado** no mesmo dia. O modal "Biblioteca
científica" (botão "Recursos científicos" na barra; "Inserir recurso científico"
na paleta) insere quatro destinos, não um.

## A regra

**Recurso de nuvem não inventa tipo de bloco.** O resultado vira um bloco que já
existe, mais um campo `nuvem` de procedência em `dados`:

```json
{ "T": "t",
  "d": { "legenda": "…", "credito": "…", "tabela": { "linhas": [["Medida","Valor"]] },
         "nuvem": { "capacidade": "dados.estatistica",
                    "titulo": "Estatística descritiva",
                    "entradas": { "valores": [12, 15, 11] },
                    "geradoEm": "2026-10-06T22:52:10.926Z" } } }
```

Por quê: cada tipo do registry tem de implementar `fatias()` (o paginador corta)
e `toTeX()` (o export). Tipo novo ali significa ensinar os dois — e são
exatamente os caminhos que já quebraram em silêncio (ver `AGENTS.md`). Reusando
os tipos, "manipular como qualquer outro bloco" é **literal**: mover, apagar,
numerar, paginar e exportar já funcionam, porque *é* um bloco comum.

O campo `nuvem` é inerte: nada no paginador nem no exportador o lê. Ele existe
para o painel poder reabrir a capacidade com as mesmas entradas e gerar de novo.

## Quem decide o tipo NÃO é mais o painel

A primeira versão disto adivinhava o bloco no cliente (`destinoDoResultado`):
prefixo `3d.` para cena, chaves `linhas`/`itens` para tabela, o resto parágrafo.
**Isso foi removido.** Quem monta o bloco é o plano de controle:

```
POST /api/cloud/v1/apresentar  { capacidade, resultado, corpo, formato }
  → { apresentacao: { texto, bloco: { T, d }, formato } }
```

O `T` é a mesma notação curta do NDJSON do projeto (`p` parágrafo, `t` tabela,
`f` figura, `e` equação, `l` lista, `q` citação) e o `d` já vem no formato de
`dados` do editor. O painel só traduz a letra para o tipo do registry
(`TIPO_POR_CODIGO`, em `figura-gerador.mts`) e põe o `nuvem` em cima.

Duas fontes de verdade para "que bloco é este" divergem, e a que erra é sempre a
que não produziu o resultado. Quem conhece a forma do resultado de cada uma das
121 capacidades é o `apresentacao.py` do repo privado — ele é que decide.

## O mapa, na prática

| Resultado da capacidade | O que o painel faz |
|---|---|
| `image/png`, `image/jpeg` | salva o blob em `imagens/<sha>.png` e insere `figura` |
| `image/svg+xml` | **rasteriza no `<canvas>`** (o `/api/imagens` recusa SVG com 415) e insere `figura` |
| `application/json` | manda o `resultado` para `/apresentar` e insere o bloco que voltar |
| capacidade `3d.*` | pega a geometria em `/3d/geometria`, desenha e insere **`objeto-3d`** |
| `figura` prometida sem imagem | insere **`tabela`** com os dados — ver abaixo |

### Figura prometida sem imagem

`bio.estrutura_pdb` é o caso real: o `/apresentar` devolve um bloco `f` com
`imagem: imagens/pdb-1CRN.png`, mas a capacidade só devolve os METADADOS da
estrutura (título, método, resolução, nº de átomos) — o PNG nunca existiu, e o
mockup o desenhava com o 3Dmol buscando a estrutura no RCSB por CDN.

O editor não carrega CDN, e o `files.rcsb.org` não manda
`Access-Control-Allow-Origin` (conferido: a resposta traz `vary: Origin` e
nenhum `ACAO`), então o navegador não pode buscar a estrutura sozinho. Em vez de
inserir uma figura apontando para um arquivo que ninguém gerou — o PDF sairia com
um quadro vazio —, o painel insere **os dados como tabela**. A regra é geral, não
um `if` para essa capacidade: *figura prometida sem imagem vira tabela*.

## `objeto-3d`: o único tipo novo

Uma cena tridimensional não tem análogo na paleta. E traz um problema que nenhum
outro bloco traz: **LaTeX não tem WebGL**. Por isso o bloco guarda duas coisas:

- `imagem` — o retrato (PNG) da cena, que é o que vai para o PDF;
- `cena` — a geometria, que permite reabrir e continuar editando.

O PDF recebe a imagem; quem edita tem o 3D vivo. `fatias` e `toTeX` **delegam
para `figura`** (`frontend/src/blocks/registry/blocos/objeto-3d.ts`): no papel um
objeto 3D *é* uma figura — mesma moldura, mesma legenda, mesmos espaços medidos.
Reimplementar significaria corrigir o vão da legenda em dois lugares.

`cena` e `nuvem` são campos **opcionais** e por isso não entram em `defaults` —
um `objeto-3d` **não se cria à mão**: o tipo declara `naPaleta: false` e só nasce
do modal, que traz os dois campos junto.

### O 3D é desenhado à mão, sem Three.js

`figura-gerador-cena.mts` projeta a cena (girar, normalizar, perspectiva, ordem
de pintura) e `figura-gerador-cena.ts` pinta num `<canvas>` 2D. Não há dependência
nova, nada de CDN, e o **mesmo código** desenha a prévia viva e exporta o retrato
por `canvas.toBlob()` — que é o que evita o `preserveDrawingBuffer` e o limite de
contextos WebGL do mockup.

A cena que o serviço manda é simples (`pontos`, `esferas`, `arestas`, com cor e
raio) — bolinhas e palitos, não malha. O fundo do palco é **escuro** de
propósito: as cores vêm escolhidas para ele (o hidrogênio é `rgb(240,240,240)` e
o esqueleto humano é `rgb(226,232,240)`); num fundo branco os dois somem, e o
retrato no PDF sairia pela metade.

## Onde mora cada pedaço

| Arquivo | Papel |
|---|---|
| `ui/figura-gerador.mts` | puro: filtrar catálogo, conferir valores, corpo do pedido, ler resposta, `apresentar` → bloco |
| `ui/figura-gerador-campos.mts` | puro: texto digitado/colado → número, lista, matriz, objeto (a regra da vírgula) |
| `ui/figura-gerador-campos.ts` | DOM: a grade, os chips, a rotação, o intervalo, a cor, o checklist, o dicionário |
| `ui/figura-gerador-cena.mts` | puro: projeção 3D |
| `ui/figura-gerador-cena.ts` | DOM: `<canvas>`, arrasto e retrato |
| `ui/figura-gerador-painel.ts` | o modal de duas etapas, a prévia viva e a inserção |

Provas: `figura-gerador.test.mjs`, `figura-gerador-campos.test.mjs` e
`figura-gerador-cena.test.mjs` no Node. O fluxo do modal no navegador de
verdade (insere tabela, objeto 3D e figura, salva e confere o NDJSON) era
coberto por um teste local, `testes/nuvem/modal-recursos.py`, que **não está
neste checkout** (a pasta `testes/` é local, fora do versionamento); não há
E2E versionado equivalente.

## Como o editor fala com o plano de controle, em local

O backend aberto só repassa `/api/cloud/v1/*` quando está em modo nuvem; sem
isso ele responde **403** e o modal diz "indisponível nesta instalação
(self-host)". Para desenvolver:

```bash
# plano de controle (repo privado)
cd enterprise/control && python3 -m uvicorn app.main:app --port 8081

# editor aberto, apontando para ele (o Vite faz proxy de /api para 8765)
cd meutemplate && MEUTEMPLATE_MODE=cloud \
    MEUTEMPLATE_ENTERPRISE_URL=http://127.0.0.1:8081 \
    python3 backend/serve.py 8765
```

Conferir de fora: `curl -s http://127.0.0.1:5200/api/config` tem de mostrar
`"mode": "cloud"`.

## ⚠️ Dependência que continua pendente

O **T1** da `FILA-DE-TRABALHO.md` — o serviço web **não tem Volume**, e `/data` é
efêmero. O retrato 3D vai para `imagens/<sha>.png` **dentro do projeto**, mas o
projeto inteiro mora em `/data`: sem Volume, ele some no próximo deploy, e o
documento fica com `<img>` quebrado.
