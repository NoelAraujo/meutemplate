# Schema compacto — experimento isolado

Mesma informação semântica, várias codificações para `projetos/meu-teste/projeto.json`
(2 399 bytes). Tudo gerado por `gerar.py` e validado por `verificar.py`. **Nada
disso mexe no schema oficial (`projeto.json` v3); é só um caderno de experiments.**

## Resultados

Base: `original.json`, 2 399 bytes. Redução positiva significa arquivo menor.
O roundtrip é comparado à estrutura semântica original; `f6` tem divergência
conhecida por design.

| método | arquivo | tamanho | redução | roundtrip |
|---|---|---:|---:|---|
| JSON minificado | `f1-min.json` | 1 396 B | 41,8% | OK |
| Chaves curtas | `f2-shortkeys.json` | 1 258 B | 47,6% | OK |
| NDJSON | `f3.ndjson` | 1 253 B | 47,8% | OK |
| CSV | `f4.csv` | 1 372 B | 42,8% | OK |
| MessagePack | `f5.msgpack` | 1 087 B | **54,7%** | OK |
| Templates + diffs | `f6-template.json` | 1 149 B | 52,1% | Diverge por design |
| TOON v1.0 | `f7.toon` | 1 551 B | 35,3% | OK |
| XML verbose | `f8a-xml-verbose.xml` | 1 964 B | 18,1% | OK com hint JSON |
| XML com atributos | `f8b-xml-attrs.xml` | 1 859 B | 22,5% | OK com hint JSON |

## Como rodar

```bash
cd testes/schema-compact
python3 gerar.py      # regenera f1..f6 a partir de original.json
python3 verificar.py  # confere roundtrip semântico
python3 xml2.py decode-verbose f8a-xml-verbose.xml original.json
python3 xml2.py decode-attrs f8b-xml-attrs.xml original.json
```

O JSON opcional no decode fornece os tipos originais dos escalares. XML não
distingue sozinho, por exemplo, a string `"40"` do número `40`; sem esse hint,
o decoder usa coerção automática e não consegue garantir roundtrip exato.

## Trade-offs de cada formato

### f1 · JSON minificado
- **+**: trivial, zero risco, qualquer parser serve.
- **−**: o ganho vem só de tirar indentação — não muda schema nem tooling.

### f2 · Chaves/tipos 1 letra
- **+**: parsing idêntico ao JSON; -38% puro.
- **−**: ilegível humano. Precisa de tabela de mapeamento (`v`, `l`, `n`, `b`,
  `i`, `T`, `d`, `C`). Se o schema crescer, o mapa vira dívida técnica.

### f3 · NDJSON (JSON Lines)
- **+**: cada bloco = 1 linha, dá pra `grep`/diff/stream. Cabeçalho curto.
- **−**: parsing diferente (`splitlines` + parse linha a linha). Sem `blocks:[…]`
  não dá pra `JSON.parse(texto)` direto. Header é implícito.

### f4 · CSV
- **+**: ubíquo; cabe em Excel/pandas/awk.
- **−**: hierarquia do `prancha.linhas[].codigo` virou string JSON embutida —
  CSV achatado perde estrutura. Ganhamos pouco (escape + aspas) e perdemos a
  navegação nativa. **Não recomendaria.**

### f5 · MessagePack
- **+**: o menor de todos (1 087 B, -54.7 %). Binário + streaming + tipagem.
  Parser já disponível em praticamente toda linguagem.
- **−**: **não é texto**. Não abre no olho, não dá pra `diff` textual, não
  commita limpo em PRs do GitHub sem flag. Mas para transporte/cola/cache é o
  melhor candidato.

### f6 · Templates + diffs
- **+**: bom quando blocos do mesmo tipo têm dados quase idênticos.
- **−**: no nosso caso o ganho é modesto e **perde dados sobrescritos**: blocos
  do mesmo tipo colapsam no template do primeiro. Não preserva `coluna` por
  bloco. Trade-off ruim a menos que o registry garanta defaults fortes.

## Recomendação para o projeto real

Se o objetivo for apenas reduzir I/O em disco/cache:

1. **Transporte**: `f5.msgpack` (muda o formato do `localStorage`/fetch, não o
   `projeto.json` em disco).
2. **Disco**: continuar com `projeto.json` indentado (legível, git-friendly).
3. **Se houver pressão por bytes em disco**: avaliar `f3.ndjson` como substituto
   — diff por bloco, fácil de patchar, sem perder a inspeção humana.

## Observação sobre o schema

O schema atual (`src/projeto.mjs`, v3) é verboso em 3 pontos previsíveis:

1. Chaves em camelCase longas (`imagemLargura`, `creditoPrograma`,
   `figuraLargura`, `mostrarTitulo`).
2. Booleanos como `"sim"/"nao"` (`numerada`) e `""` para ausência
   (`etiqueta`, `numero`, `titulo`, `imagem`).
3. Defaults sempre presentes (ex.: `prefixo: ""`, `credito: "Autoria Própria"`)
   mesmo quando iguais ao registry — o `validar()` exige explicitamente.

Atacar (3) é o que mais rende: muitos dos defaults hoje vão pra dentro do
`dados` no `projeto.json` mas o `validar()` no `projeto.mjs` (linha 121) já
faz a checagem de "faltantes" em cima dos defaults do registry. Se a
serialização (`serializar()`) omitisse campos cujo valor **iguala o default**,
o arquivo encolheria muito sem mudar o formato público — só o lado da
serialização muda, com `defaults` como fonte da verdade.
