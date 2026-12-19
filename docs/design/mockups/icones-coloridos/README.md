# Famílias de ícones autorais + cor por ícone

Mockup offline do ribbon do **meutemplate**, categoria **Layout** (5 grupos, 19 comandos), com duas frentes na mesma página:

1. **Famílias de ícones:** dois conjuntos originais desenhados em SVG — **Caderno** e **Esquadro** — para os 19 comandos.
2. **Cor por ícone:** seis esquemas de cor que pintam só o SVG de cada comando. O chrome do ribbon não muda.

O conjunto atual (Bootstrap Icons) continua disponível como **referência**: aparece no trilho `Antes` e como opção no seletor de família. Assim dá para comparar os 19 desenhos antigos com cada família autoral, sem perder a linha de base.

> Esta pasta é a continuação de `../icones-ribbon/` (5 direções de ribbon, preservada como histórico). Nada aqui é importado pelo editor e não houve alteração de produção nem commit.

## Abrir

Abra `index.html` diretamente no navegador (funciona via `file://`, sem build, sem CDN, sem rede). A apresentação foi verificada no Chromium 159.

## O que a página mostra

- **Prévia** — `Antes` (Bootstrap, monocromático) × `Depois` (família × esquema). Os grupos e comandos são clicáveis; toggles e rádios sincronizam os dois trilhos. As duas faixas rolam juntas.
- **Famílias** — cartões para `Atual (referência)`, `Caderno` e `Esquadro`, com amostra no esquema de cor vigente. O seletor de família fica no topo e sincroniza com os cartões.
- **Esquemas** — os seis esquemas de cor, aplicados à família selecionada.
- **Mapa** — os 19 comandos com token, hex e o ícone em 16, 20, 24 e 32 px.
- **Estados** — Botão inteiro nos cinco estados (normal, hover, ativo, foco, desabilitado) + os quatro tamanhos; o comando em prova é escolhido no seletor.
- **Tokens** — bloco `:root` do esquema selecionado, com botões de copiar e baixar .css.
- **Conferência** — contraste, saturação, cores únicas, ΔE, razões por comando e guardas de contenção.

## Famílias de ícones

| id | nome | tipo | grade e traço | ideia |
|---|---|---|---|---|
| `atual` | Atual (referência) | referência | 16×16, preenchido | Os desenhos Bootstrap do ribbon atual. Ficam no `Antes`. |
| `caderno` | **Caderno** | autoral | 20×20, traço 1,7 px, pontas/junções arredondadas | Mais orgânico, de banca de estudo. Assinatura: dobra de página. |
| `esquadro` | **Esquadro** | autoral | 20×20, traço 1,55 px, pontas quadradas, junções em meia-esquadria | Mais técnico, de projeto/diagrama. Assinatura: folhas com cantos cortados. |

As duas famílias têm 19 ícones, um por comando do recorte. A grade 20×20, o peso e as terminações são fixos dentro de cada família.

### Metáforas dos desenhos

| comando | Caderno | Esquadro |
|---|---|---|
| Template | folha com quadrícula de layout | folha chanfrada com módulos |
| Texto Literal | `Aa` desenhado, com linha de base | pé-de-mosca (¶) tipográfico |
| Código LaTeX ao lado | dois painéis, barra invertida e linhas de texto | dois painéis, `< >` e barra |
| Carregar Exemplo | folha com antena/parabólica de radar | folha com alvo de radar e varredura |
| Carregar Exemplo de atividades | folha com gota e onda | folha com gota e onda |
| Limpar texto | borracha inclinada + farelo | borracha angular + farelo |
| Autor-data | parênteses em torno de marcador | parênteses em torno de marcador |
| Numérico [1] | colchetes + numeral 1 | colchetes + numeral 1 |
| Versão do professor | óculos redondos | óculos quadrados |
| Versão do aluno | capelo de formatura | capelo em construção angular |
| Comparar versões | duas folhas deslocadas | duas folhas chanfradas deslocadas |
| Somente exercícios | folha com caixas de exercício e marcas | folha com caixas quadradas e marcas |
| Somente texto principal | folha com linhas de texto corridas | folha com linhas de texto corridas |
| Uma coluna · A4 | folha com uma coluna central | folha com uma coluna central |
| Duas colunas · A4 | folha com duas colunas | folha com duas colunas |
| Ocultar dicas | lâmpada com raios | lâmpada com raios |
| Ocultar resoluções | folha com marca de conferência | folha com marca de conferência |
| Ocultar orientações ao professor | balão de fala com linhas | balão de fala com linhas |
| Ocultar enunciados | folha com interrogação | folha com interrogação |

Alguns comandos usam a mesma metáfora nas duas famílias com construção diferente; outros variam de metáfora para deixar as direções mais distintas. Todos os SVGs estão em `icones-autorais.js`; não há biblioteca externa nova.

## Esquemas de cor

O esquema é independente da família: as duas dimensões se cruzam no `Depois`. O padrão é `individuais`, mas a escolha fica salva no `localStorage` junto com a família e o comando em prova.

| id | nome | contraste mín. no branco | contraste mín. na seleção | saturação média (HSL) |
|---|---|---|---|---|
| `individuais` | Cores individuais | 4,57:1 | 3,33:1 | 48,7% |
| `sobrio` | Sóbrio acadêmico | 4,90:1 | 3,56:1 | 32,4% |
| `semantico` | Semântico por grupo | 4,59:1 | 3,34:1 | 41,3% |
| `viva` | Viva, mas elegante | 4,59:1 | 3,34:1 | 59,1% |
| `duotone` | Duotone sutil | 4,55:1 | 3,31:1 | 41,6% |
| `contraste` | Alto contraste | 7,03:1 | 5,11:1 | 52,3% |

- Alvo de ícone: 3:1. Os esquemas normais ficam acima de 4,5:1 no repouso; o Alto contraste fica acima de 7:1.
- Nenhuma cor é neon. Nomes, ícones e estados continuam sendo os mesmos nas duas famílias; a cor é redundante.
- O estado ativo mantém a **pílula azul-clara e o rótulo azul do sistema**. A cor do comando nunca pinta o fundo, o rótulo ou a borda. O ícone mantém a cor do esquema em repouso, hover, foco e ativo; só o desabilitado o neutraliza.
- O **Duotone sutil** acrescenta um halo gerado por CSS (`::before`, 13% de `currentColor`), atrás do glifo. O traço é o mesmo; o botão não recebe preenchimento.

## Tokens

Os nomes dos tokens são os comandos do recorte. Os alvos abaixo existem em `frontend/src/ui/ribbon-icones.mts` (`POR_ALVO`).

| comando | token | alvo no app |
|---|---|---|
| Template | `--ribbon-icone-template` | `#abrir-templates` |
| Texto Literal | `--ribbon-icone-texto-literal` | `#literal` |
| Código LaTeX ao lado | `--ribbon-icone-codigo-latex` | `#modo-latex` |
| Carregar Exemplo | `--ribbon-icone-exemplo` | `#exemplo` |
| Carregar Exemplo de atividades | `--ribbon-icone-exemplo-atividades` | `#exemplo-atividades` |
| Limpar texto | `--ribbon-icone-limpar` | `#limpar` |
| Autor-data (SOBRENOME, 2020) | `--ribbon-icone-autor-data` | `#citacao-autor-data` |
| Numérico [1] | `--ribbon-icone-numerico` | `#citacao-numerico` |
| Versão do professor | `--ribbon-icone-professor` | `#material-professor` |
| Versão do aluno | `--ribbon-icone-aluno` | `#material-aluno` |
| Comparar versões | `--ribbon-icone-comparar` | `#comparar-versoes` |
| Somente exercícios | `--ribbon-icone-exercicios` | `#material-somente-exercicios` |
| Somente texto principal | `--ribbon-icone-texto-principal` | `#material-somente-texto-principal` |
| Uma coluna · A4 | `--ribbon-icone-uma-coluna` | `#material-layout-uma-coluna` |
| Duas colunas · A4 | `--ribbon-icone-duas-colunas` | `#material-layout-duas-colunas` |
| Ocultar dicas | `--ribbon-icone-dicas` | `#material-aluno-dica` |
| Ocultar resoluções | `--ribbon-icone-resolucoes` | `#material-aluno-resolucao` |
| Ocultar orientações ao professor | `--ribbon-icone-orientacoes` | `#material-aluno-orientacao` |
| Ocultar enunciados | `--ribbon-icone-enunciados` | `#material-aluno-enunciado` |

Cada token pinta apenas o SVG. O esquema é instalado localmente por um `<style>` gerado a partir de `dados.js`; o bloco copiado é um `:root` pronto para levar o esquema escolhido para o app.

## Arquivos

- `index.html` — estrutura e conteúdo textual.
- `estilos.css` — página, chrome fiel do ribbon, cartões, tabelas e responsivo. A fonte Hanken Grotesk (OFL) está embutida em base64.
- `dados.js` — comandos, grupos e os seis esquemas de cor.
- `icones.js` — os SVGs atuais (Bootstrap) usados no `Antes` e na referência.
- `icones-autorais.js` — as famílias `Caderno` e `Esquadro` (19 ícones cada).
- `app.js` — seletores, prévia, mapa, estados, tokens, conferência e persistência.
- `fontes/OFL-HankenGrotesk.txt` — licença da fonte.
- `LICENCIAS.md` — atribuições de terceiros.
- `capturas/` — capturas da página.

## Verificação

Em Chromium 159, via `file://`, em 1440 px e 390 px:

- sem erros de console; cinco requisições locais (HTML, CSS e três JS), nenhuma externa;
- 19 comandos × 2 trilhos, 5 grupos, 6 esquemas, 3 famílias, 19 linhas de mapa e 5 amostras de estado;
- troca de família atualiza a prévia, os cartões de esquema, o mapa, os estados e as amostras de tamanho; a família `Atual` volta aos SVG Bootstrap e o `Antes` permanece sempre em Bootstrap;
- troca de esquema atualiza prévia, cartões de família, tokens, números de contraste e o contraste das células; os cartões de esquema continuam fixos no próprio esquema;
- rolagem horizontal sincronizada entre `Antes` e `Depois`; 19 tamanhos de 16 a 32 px; estado ativo preserva a pílula azul do sistema;
- cópia de tokens (com fallback) e download .css testados; preferências salvas em `localStorage`; sem overflow horizontal da página em 1440 px e 390 px.

## Capturas

- `capturas/01-topo.png`
- `capturas/02-previa-caderno.png`
- `capturas/03-familias.png`
- `capturas/04-previa-esquadro.png`
- `capturas/05-mapa-caderno.png`
- `capturas/06-mapa-esquadro.png`
- `capturas/07-esquemas-caderno.png`
- `capturas/08-estados-caderno.png`
- `capturas/09-tokens.png`
- `capturas/10-verificacao.png`
- `capturas/11-mobile-previa.png`
- `capturas/12-mobile-familias.png`

## Limites desta primeira versão

- São duas famílias autorais (o pedido aceitava 2–3), mais a referência atual.
- O conjunto `Atual` é de terceiros (Bootstrap Icons, MIT); as duas famílias novas são originais.
- O recorte é a categoria Layout do ribbon; as outras categorias não foram redesenhadas.
- A pílula azul do ativo foi preservada de propósito: se o objetivo for removê-la também, é uma decisão de chrome separada, fora desta rodada.
- Não houve pesquisa externa de desenho; as famílias foram construídas a partir do sistema do produto e de princípios de iconografia (grade, peso, terminação e metáfora), sem copiar conjuntos existentes.
- Não foram criados os SVGs em arquivo separado por comando; o mockup desenha inline a partir de `icones-autorais.js`. Para produção, os desenhos escolhidos podem ser extraídos para os targets correspondentes.

Sem produção alterada e sem commit.
