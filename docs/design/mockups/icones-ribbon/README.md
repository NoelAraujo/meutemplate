# Ícones & ribbon — laboratório de direção visual

Mockup independente para escolher ícones, cores e estilo do ribbon do editor **meutemplate**. Não é código de produção: nenhum arquivo do editor importa ou carrega esta pasta.

## Como abrir

Abra [index.html](index.html) direto no navegador (duplo clique, `xdg-open`, ou arraste para a janela). Não precisa de build, servidor, instalação ou internet.

Se preferir servir localmente:

    python3.14 -m http.server 8899 --directory docs/design/mockups/icones-ribbon

e acesse `http://127.0.0.1:8899/`. Não use a porta 5273, que pode estar com o Vite do projeto.

Recomendado: Chromium/Chrome atual. A página usa HTML, CSS e JavaScript clássicos; sem CDN, sem fontes externas e sem nenhuma requisição de rede.

## O que experimentar

- **Direção visual**: cinco climas completos. A troca aplica a direção e a família de ícones sugerida; a dica abaixo do seletor de família lembra disso. Depois você pode escolher outra família e misturar.
- **Família de ícones**: Fio, Pincel, Bloco, Duotone e Prumo, todas desenhadas para os mesmos comandos.
- **Tema e faixa**: claro/escuro e grande/compacta. O tema vale para a prévia, a tabela de famílias e a prova de estados; as fichas de direção ficam sempre na versão clara.
- **Antes × depois**: o ribbon de hoje (reconstituído) fica acima do ribbon escolhido. Clique nos comandos dos dois lados para alternar toggles e rádios; as ações devolvem uma mensagem no rodapé do palco.
- **Favoritar combinação**: guarda direção + família + tema + faixa no `localStorage` (até 24). As chips restauram ou removem.
- **Copiar tokens CSS / Baixar .css**: exportam o retrato da combinação atual (tokens existentes do editor + tokens novos do ribbon, nos dois temas).
- **Experimentar** (nas fichas): aplica a direção com a família sugerida e volta ao palco.
- **Prova de tamanho e estado**: escolha qualquer um dos 19 comandos do recorte para ver 16/20/24/32 px em normal, hover, selecionado, desabilitado e foco de teclado.

## Direções visuais

| Direção | Clima | Família sugerida | Ativo sem depender só da cor |
| --- | --- | --- | --- |
| Editorial Clássico | papel quente, tinta vinho, serifa e versaletes | Fio | filete inferior + ✓ + peso |
| Prumo de Engenharia | mesa de desenho, malha, azul de projeto e micro-rótulos | Prumo | moldura + barra lateral + canto + peso |
| Papel & Tinta | risografia, carimbo, itálico de caderno e sombra fora de registro | Pincel | carimbo ✓ + contorno + sombra + peso |
| Cartaz Geométrico | grade suíça, massas chapadas e azul elétrico | Bloco | inversão em bloco + quadrado + peso |
| Estação Sinal | terminal noturno, fósforo verde e monoespaçada | Duotone | inversão em fósforo + LED + peso |

## Famílias de ícones

- **Fio** — linear fino, 1,35 px, cantos redondos.
- **Pincel** — traço grosso, 2,15 px, pontas redondas.
- **Bloco** — silhueta preenchida com recortes vazados (máscara SVG).
- **Duotone** — massa no tom de destaque + contorno na tinta do texto.
- **Prumo** — geométrico, 1,6 px, pontas cortadas e cantos em ângulo.

## Dados e recorte

- A página foi montada a partir de `frontend/src/ui/ribbon-editor.ts` (catálogo e grupos), `frontend/svelte/src/menus/menus-da-barra.ts` (itens, títulos e ícones atuais) e `frontend/src/ui/ribbon-icones.mts` (mapa de símbolos). Nenhum desses arquivos — nem qualquer outro arquivo de produção — foi alterado.
- O recorte do laboratório é a categoria **Layout** (5 grupos, 19 comandos), a do print de referência: Documento, Referências, Material, Folha de exercícios · Artbook e Na versão do aluno. O inventário no fim da página lista as oito categorias reais e suas condicionais.
- No ribbon atual, dois pares repetem o mesmo desenho: `Carregar Exemplo` e `Carregar Exemplo de atividades` usam `file-text`; `Comparar versões` e `Duas colunas · A4` usam `layout-split`. As 19 alternativas daqui são distintas.
- O bloco de tokens vem em duas camadas: `--editor-*` (paleta para o tema inteiro do editor) e `--ribbon-*` (só o ribbon). Se quiser experimentar apenas a barra, os `--ribbon-*` já bastam.
- O bloco “Antes” usa os desenhos do Bootstrap Icons 1.2.7 (MIT), os mesmos de `ribbon-icones.mts`; a atribuição já está no `NOTICE` da raiz. As famílias novas são SVG inline autorais deste laboratório.
- Como a página abre direto de `file://` e não baixa fontes, o laboratório usa pilhas de sistema. O “Antes” reproduz tokens, medidas e ícones, mas pode não usar a Hanken Grotesk empacotada no app em todas as máquinas.

## Arquivos

- `index.html` — esqueleto semântico e textos.
- `estilos.css` — laboratório, prévia e os cinco tratamentos de ribbon.
- `app.js` — estado, interações, contraste WCAG, favoritos, exportação e renderização das tabelas.
- `dados.js` — direções, paletas, famílias e inventário reais.
- `icones.js` — desenhos atuais (antes) e as cinco famílias novas.
- `capturas/` — PNGs de verificação em desktop e mobile (não são usados pela página).

Chaves de armazenamento local: `meutemplate-icones-ribbon-prefs-v1` e `meutemplate-icones-ribbon-favoritos-v1`. Limpar os dados do site devolve o laboratório ao estado inicial.

## Verificação

Rodada em Chromium 159 via `python3.14` + Playwright, abrindo por `file://`, com console sem erros nem requisições falhas. Testados: direção/família/tema/faixa, alternância de toggles e rádios nos dois ribbons, foco de teclado, favoritos e restauração, cópia, download, prova de comando e recarregamento com preferências. Contrastes calculados na página: todos os pares passam (texto ≥ 4,5:1; ícones/foco ≥ 3:1) nas cinco direções, nos dois temas. Telas verificadas: 1440×1000 e 390×844, sem overflow horizontal da página.

Capturas de referência:

- [01-palco-editorial-claro.png](capturas/01-palco-editorial-claro.png)
- [02-cinco-direcoes.png](capturas/02-cinco-direcoes.png)
- [03-bibliotecas-e-estados.png](capturas/03-bibliotecas-e-estados.png)
- [04-paletas-e-tokens.png](capturas/04-paletas-e-tokens.png)
- [05-sinal-escuro.png](capturas/05-sinal-escuro.png)
- [06-mobile-palco.png](capturas/06-mobile-palco.png)
- [07-faixas-5-direcoes.png](capturas/07-faixas-5-direcoes.png)
