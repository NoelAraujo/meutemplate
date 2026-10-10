# Logos das instituições

Arquivos usados em dois lugares:

- **Seletor de template** (`src/ui/templates-modal.mts`, via `identidade.logo` no
  catálogo de `src/perfis/documento.mts`): o cartão de cada instituição.
- **Capa do TG ITA** (`src/perfis/pretextuais-ita-folhas.mts`, classe
  `.marca-ita`): a folha leva a marca, como o modelo oficial do ITA.

São as marcas **oficiais** de cada instituição, obtidas na fonte indicada abaixo —
não são desenhos feitos aqui. O grupo **Editorial** (Artbook) não é instituição e
por isso não tem arquivo: usa um desenho de reserva declarado no catálogo.

| Arquivo | Instituição | Onde aparece | Origem e licença |
| --- | --- | --- | --- |
| `ita.svg` | Instituto Tecnológico de Aeronáutica | cartão do seletor | [Escudo de Instituto Tecnológico de Aeronáutica.svg](https://commons.wikimedia.org/wiki/File:Escudo_de_Instituto_Tecnol%C3%B3gico_de_Aeron%C3%A1utica.svg), Wikimedia Commons (heráldica da FAB), CC BY-SA 4.0 |
| `ita-marca.png` | Instituto Tecnológico de Aeronáutica | **capa do TG ITA** | arquivo do próprio repositório (`mockup-tcc/sections/ita-logo.png`, recuperado do histórico no commit `be0256c^`) |
| `unip.svg` | Universidade Paulista | cartão do seletor | `https://www.unip.br/assets/img/logo/logo-unip.svg` (marca da instituição) |
| `usp.svg` | Universidade de São Paulo | cartão do seletor | [Logo USP.svg](https://commons.wikimedia.org/wiki/File:Webysther_20160310_-_Logo_USP.svg), Wikimedia Commons — **domínio público**, crédito aos autores (José Carlos de Araújo, João Delbucio Filho e Geny Yoshico Uehara) e à [identidade visual da USP](http://www.scs.usp.br/identidadevisual/) |
| `unifesp.png` | Universidade Federal de São Paulo | cartão do seletor | [Logo Unifesp quadrado.png](https://commons.wikimedia.org/wiki/File:Logo_Unifesp_quadrado.png), Wikimedia Commons (crédito UNIFESP), CC BY-SA 4.0 |
| `fapesp.svg` | Fundação de Amparo à Pesquisa do Estado de São Paulo | cartão do seletor | [Logo fapesp em preto.svg](https://commons.wikimedia.org/wiki/File:Logo_fapesp_em_preto.svg), Wikimedia Commons (autor: FAPESP), CC BY-SA 4.0 — recolorido para o azul institucional `#014282`, o da marca em [bv.fapesp.br](https://bv.fapesp.br/pt/) |

## Política de marcas

**O produto reproduz o modelo que a instituição publica.** Se o modelo oficial
(o `.docx`/`.tex`/PDF de referência) traz a marca, a nossa versão também traz —
um modelo sem a marca não é o mesmo modelo. Foi por isso que a marca do ITA
voltou à capa do TG ITA: ela está no `4.Modelo_TG.pdf`, o modelo medido.

Consequência prática: a posição e o tamanho da marca na capa são os **medidos no
PDF oficial** (regra `.marca-ita` em `css/tg-ita.css`), não um ajuste estético.

Um commit anterior (`be0256c`, "Limpa o material de terceiros") tinha removido
essa marca, com o argumento de que a instituição não licencia a redistribuição. A
decisão de produto que vale hoje é a de cima, e fica registrada aqui para não ser
revertida por engano: **mudar isso é decisão de produto, não de código.**


## Ao trocar ou acrescentar um logo

- O arquivo é referenciado por caminho relativo à raiz do frontend, sempre dentro
  de `imagens/` — o catálogo valida o caminho (sem `..`, sem URL externa) e cai no
  desenho de reserva se ele não servir.
- Prefira **SVG** (nítido em qualquer zoom). O cartão desenha o logo dentro de uma
  moldura de altura fixa, com `object-fit: contain`, então proporções bem
  diferentes convivem — o do UNIP é horizontal, o do ITA é um escudo.
- Arquivos com fundo transparente aparecem melhor: a moldura já tem uma
  superfície própria, então o logo não carrega um retângulo branco junto.
- Atualize a tabela acima (origem e licença). Crédito de marca registrada é
  obrigação de quem publica, não do código.

## Contraste: o logo precisa ser legível

O cartão desenha todo logo sobre uma **placa branca**, nos dois temas. Isso é de
propósito: no tema escuro, uma superfície que acompanhasse o tema engolia os
logos de traço escuro — o escudo do ITA media **1,1:1** e o do UNIFESP **1,8:1**,
invisíveis. Na placa branca os mesmos logos ficam em **8,7:1** e **5,4:1**. A
WCAG pede **3:1** para elemento gráfico.

Quem tem cor própria que não se lê em placa branca declara a superfície no
catálogo (campo `identidade`):

| Campo | Quando usar |
| --- | --- |
| `fundo` | O logo exige outra superfície. O UNIP declara `#0B4C8C` (o azul institucional dele): o amarelo `#FFED00` oficial passa de 1,2:1 para **7,2:1**. |
| `logoCor` | A cor dominante do logo, quando ela é fixa no arquivo. É o que o teste mede contra o `fundo` (ou contra a placa branca). |

Deixe `logoCor: null` quando o logo tem cor própria variada dentro do arquivo (o
escudo do ITA é multicolor; o do UNIFESP tem a cor no PNG) — aí não há uma cor
única a conferir. Nesses casos, confira **a olho, nos dois temas**: o teste
automático só cobre logo de cor declarada.

O teste `todo logo colorido tem contraste suficiente na superfície do cartão`
(`src/ui/seletor-templates.test.mjs`) percorre o catálogo e falha se um logo
colorido não alcançar 3:1. Ao acrescentar um logo claro sem `fundo` — ou ao
remover o `fundo` do UNIP — ele avisa antes de a interface ficar ilegível.

