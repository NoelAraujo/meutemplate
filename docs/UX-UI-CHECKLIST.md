# Checklist — Modernização de UX, UI e Mídia (Editor Web)

Objetivo: transformar o editor web do `artbook.cls` em uma bancada de trabalho
moderna, fluida e com excelente usabilidade para escrita e diagramação, com
gestão robusta de imagens por projeto, navegação ágil e interface limpa.

---

## 📊 Painel de Progresso

| Frente | Descrição | Status | Progresso |
|---|---|---|---|
| **Frente 1** | Gestão Avançada de Mídia & Imagens | ✅ Concluída | 4 / 4 |
| **Frente 2** | Barra Superior & Menus Dropdown | ✅ Concluída | 4 / 4 |
| **Frente 3** | Painel Esquerdo com Abas & Badges | ✅ Concluída | 3 / 3 |
| **Frente 4** | Inserter Inline na Folha (`+` entre blocos) | ✅ Concluída | 2 / 2 |
| **Frente 5** | Navegador Flutuante de Páginas | ✅ Concluída | 3 / 3 |
| **Frente 6** | Inspetor Inteligente & Estatísticas | ✅ Concluída | 3 / 3 |
| **Frente 7** | Verificação, Testes & TeX | ⏳ Pendente | 0 / 3 |

---

## 🖼️ Frente 1: Gestão Avançada de Mídia & Imagens

- [x] **1.1 Aviso visual de imagem ausente na folha (Figura e Prancha):**
  - [x] Envolver tags `<img>` em container com ouvinte de erro (`onerror`).
  - [x] Estilizar container `.imagem-ausente`: borda tracejada, aviso claro e caminho do arquivo.
  - [x] Garantir que na impressão (`@media print`) o alerta fique legível sem quebrar a geometria da página.
- [x] **1.2 Gerenciamento e limpeza de imagens órfãs:**
  - [x] Implementar rota `GET /api/imagens/orfas` em `servidor/serve.py` (audita imagens na espera `IMAGENS_SEM_PROJETO` e nas pastas de projetos).
  - [x] Implementar rota `POST /api/imagens/limpar-orfas` em `servidor/serve.py` com autenticação `X-Artbook-Upload: 1`.
  - [x] Adicionar botão e contador no modal de projetos (`src/ui/persistencia.mjs`): *"X imagens não utilizadas (Y MB) [Limpar]"*.
  - [x] Teste automatizado de auditoria e limpeza em `testes/check-projetos.py` ou `testes/check-upload.py`.
- [x] **1.3 Colar imagens diretamente da área de transferência (`Ctrl+V`):**
  - [x] Adicionar ouvinte global de `paste` na folha (`src/app.js` ou módulo dedicado `src/ui/midia.js`).
  - [x] Fazer upload automático da imagem para o projeto ativo (`POST /api/imagens`).
  - [x] Criar bloco `figura` logo abaixo da posição atual com a URL retornada.
  - [x] Exibir aviso rápido (`avisoRapido`): *"Imagem colada e salva no projeto"*.
- [x] **1.4 Arrastar e soltar arquivos (*Drag & Drop*):**
  - [x] Ouvintes de `dragover`, `dragleave` e `drop` na folha e sobre blocos `figura`.
  - [x] Destaque visual suave (overlay / drop zone `.dropzone-ativa`) durante o arrasto.
  - [x] Upload imediato e substituição ou inserção da imagem.

---

## 🧭 Frente 2: Barra Superior & Menus Dropdown

- [x] **2.1 Menu Dropdown «Exportar & Saídas»:**
  - [x] Agrupar em um único menu suspenso:
    - 📦 *Exportar Pacote LaTeX (.zip)*
    - 📄 *Baixar .tex*
    - 📚 *Baixar .bib*
    - 🖨️ *Imprimir / PDF*
  - [x] Separador de ações secundárias:
    - 🧪 *Carregar Aula Exemplo*
    - 🗑️ *Limpar Documento*
- [x] **2.2 Menu Dropdown «Exibição / Ajustes»:**
  - [x] Agrupar em menu popover:
    - 🌙 *Tema:* Editorial Claro / Bancada Escura
    - 📖 *Modo Revista:* Espelhar colunas nas páginas pares
    - 🔤 *Texto Literal:* Preservar quebras exatas vs. parágrafos LaTeX
- [x] **2.3 Barra Principal Enxuta e Prioritária:**
  - [x] Deixar visíveis na barra somente:
    - Identidade: `artbook · editor`
    - Chip do Projeto (nome + status de salvamento + revisão)
    - Botão primário **Salvar** (`Ctrl+S`)
    - Botão dropdown **Exportar**
    - Botão dropdown **Exibição**
    - Controles de zoom compactados (`−`, `%`, `+`, dropdown **Encaixe** com
      *largura* e *página inteira*)
- [x] **2.4 Acessibilidade e Teclado:**
  - [x] Fechar menus com tecla `Esc` ou clique fora.
  - [x] Foco e navegação com setas do teclado.

---

## 📑 Frente 3: Painel Esquerdo Dinâmico (Estrutura vs. Inserir)

- [x] **3.1 Sistema de Abas no Topo do Painel:**
  - [x] Aba `[ ≡ Estrutura ]`: lista de blocos reordenável com 100% da altura do painel.
  - [x] Aba `[ + Inserir ]`: catálogo de blocos agrupados por categoria (*Estrutura, Texto, Código/Matemática, Mídia*).
- [x] **3.2 Badges de Página nos Blocos:**
  - [x] Associar cada bloco à folha (página 1, página 2, ...) em que ele foi paginado pelo `src/paginar.js`.
  - [x] Mostrar badge sutil na linha do bloco (ex.: `pág. 1`, `pág. 3`).
  - [x] Clicar no bloco na lista rola a folha suavemente até o elemento centralizado.
- [x] **3.3 Gaveta de Referências ABNT:**
  - [x] Integrar seção de referências como seção dobrável na aba Estrutura.

---

## ➕ Frente 4: Inserter Inline na Folha (`+` entre Blocos)

- [x] **4.1 Linha de Inserção Sensível ao Cursor (*Hover Guide*):**
  - [x] Ao passar o mouse entre dois blocos na folha de papel, desenhar linha discreta com botão redondo `+` centralizado.
- [x] **4.2 Popover de Escolha Rápida:**
  - [x] Clicar no `+` abre um pequeno menu flutuante com os blocos mais comuns (Parágrafo, Seção, Código, Equação, Figura, Nota lateral).
  - [x] Inserir o novo bloco exatamente naquele índice do documento.
  - [x] Colocar o foco de digitação imediatamente no novo bloco.

---

## 📄 Frente 5: Navegador Flutuante de Páginas

- [x] **5.1 Widget Flutuante no Canto Inferior:**
  - [x] Exibir etiqueta discreta: `Página X de Y`.
  - [x] Botões rápidos para avançar/retroceder: `▲ Anterior` / `▼ Próxima`.
  - [x] Atualização automática durante a rolagem com `IntersectionObserver`.
- [x] **5.2 Salto Direto de Página:**
  - [x] Clicar no número da página permite digitar ou escolher diretamente a folha para onde rolar.
- [x] **5.3 Memória da Página (F5):**
  - [x] Gravar a folha visível E o ponto dentro dela (px de layout) em `artbook-leitura-v1`, a cada troca de página e depois da rolagem.
  - [x] No boot, voltar para lá (a cada desenho, até o leitor mexer), com o documento que encolheu caindo na última folha.
  - [x] Lembrar também o ZOOM (`artbook-zoom-v1`), para a folha voltar no mesmo tamanho — sem isso o retorno à posição caía noutra parte da página.
  - [x] Prova de ponta a ponta em `retrato-app.py --conferir-leitura` (salta para a 3 e recarrega).

---

## 🔍 Frente 6: Inspetor Inteligente & Estatísticas

- [x] **6.1 Estatísticas de Leitura para Texto (Parágrafos e Citações):**
  - [x] Contagem de palavras e caracteres do texto selecionado, atualizada durante a edição.
  - [x] Estimativa de tempo de leitura.
- [x] **6.2 Guia Visual de Sintaxe Inline:**
  - [x] Botões de ação rápida para inserir marcações no cursor (`**negrito**`, `*itálico*`, `==termo==`, `~nota~`, `$equação$`, `\cite{chave}`).
- [x] **6.3 Cartão de Imagem no Bloco Figura:**
  - [x] Exibir thumbnail da imagem no inspetor, dimensões em pixels (LxA) e peso em KB.
  - [x] Botão "Trocar imagem" e link "Ver original".

---

## 🧪 Frente 7: Verificação, Testes & Compilação TeX

- [ ] **7.1 Teste de Compilação TeX Real do ZIP Exportado:**
  - [ ] Script automatizado em `testes/` que gera o ZIP de exportação, descompacta em `/tmp` e roda `xelatex capitulo.tex`.
  - [ ] Validar que o retorno seja código 0 e que o `.pdf` seja gerado com sucesso.
- [ ] **7.2 Integração na Suite `testes/check.sh`:**
  - [ ] Adicionar checagem das novas rotas de imagens órfãs e limpeza.
- [ ] **7.3 Regressão Visual e Semântica:**
  - [ ] Garantir que o `testes/check.sh` e todas as asserções de geometria passem 100%.

---

## 📝 Histórico de Atualizações

- **2026-10-02:** A folha acompanha o arrasto — e a vista junto, os dois relatados pelo autor depois de arrastar uma figura que estava na prancha para outra página. (1) **A VISTA não ia atrás do bloco.** A prévia já desenhava o documento que a árvore representa a cada passo do gesto (commit anterior), mas só isso: quem arrastava continuava olhando a página de ORIGEM, e só via a figura no destino depois de soltar. O plano do arrasto passou a dizer qual bloco está na mão (`seguir`, de `idSeguido`: a linha que ficou no fluxo é o primeiro bloco que ela virou; a que entrou numa prancha é a prancha que a recebeu) e o `garantirNaVista` do `app.js` traz a **página** dele para a área quando ela está fora de vista — página inteira quando ela cabe na área (a unidade que o autor perde de vista), o bloco centrado quando não cabe (zoom alto). Seguir o bloco pelo centro a cada passo seria pior: ele anda junto com o ponteiro e a folha viveria escorregando; a chamada é idempotente com o desenho parado. (2) **A piscada puxava a vista de volta na soltura.** Clicar numa célula da lista acende o "olhe aqui" por 1,9 s; `pintarPiscada` roda a cada desenho e, se o alvo não está à vista, rola até ele — então o arrasto começado logo depois de um clique tinha a vista arrancada do destino **na soltura** (a piscada vencia, porque a soltura é desenho completo e não tem `seguir`). Agora um arrasto apaga a piscada: quem está com a linha na mão é o autor. Provas: `retrato-app.py --conferir-arvore` ganhou um medidor (`visivel`) usado com o botão ainda pressionado nos DOIS sentidos — a figura que sai da prancha tem de estar 100% à vista na página em que vai cair, e a prancha que recebe a célula tem de voltar para a vista — mais a soltura, que não pode tirar o bloco de vista; e o cenário do "para dentro" ganhou um parágrafo no fluxo de propósito, porque sem ele a página 2 deixava de existir e o navegador GRAMPEAVA a rolagem (o teste passava à toa: conferido — a primeira versão passou verde com o conserto desligado). As três asserções reprovam por mutação (`if (false && alvo) garantirNaVista(alvo)` e `if (false && previa) piscada = null`), e o `check.sh` e o `--conferir-leitura` seguem verdes.

- **2026-10-02:** Dois consertos no caminho da figura da equação, os dois relatados pelo autor depois de usar. (1) **O zoom não ia para o PNG.** A captura sempre foi do quadro vivo e o `toImage` sempre respeitou o zoom (conferido: o PNG muda), mas a ASSINATURA que decide se regenera não olhava para o estado da vista — então, depois de dar zoom, a exportação seguinte via "mesma assinatura" e reaproveitava o PNG antigo. Agora a assinatura inclui o estado da vista (range dos eixos, câmera do 3D, séries escondidas na legenda), com 5 algarismos significativos para o autoscale não disparar regeração à toa: dar zoom e exportar gera outro PNG, com o zoom, e exportar sem mexer em nada continua não regenerando. (2) **`amsmath` Error: Erroneous nesting of equation structures.** Equação escrita como ambiente de várias linhas (`\begin{align*}…\end{align*}`) era embrulhada em `\[ … \]`/`equation` (no bloco) ou em `$…$` (na legenda da figura e no `\sideequation`) — e aninhar um ambiente de EXIBIÇÃO noutro modo matemático é o que o amsmath recusa ("\begin{align*} allowed only in paragraph mode" no caso da legenda). Agora o tex passa por dois ajudantes: como BLOCO, o ambiente sai como está (ele já é display; se o autor numerou, o `*` sai e a etiqueta entra depois do `\begin`); onde precisa entrar em modo matemático, ele vira o **irmão interno** (`aligned`/`gathered`/`alignedat`), que é a saída que o próprio amsmath sugere. Matriz e `cases` não são tocados. Provas: `exportar.test.mjs` (o caso `align*` nos três caminhos: bloco, legenda e `\sideequation`, mais a matriz intacta), `check-latex.py` com os dois casos no corpus (conferido por mutação: sem a conversão, o `xelatex` reprova com o erro exato do autor) e `check-figura.py --conferir-png` com uma fase de ZOOM de verdade (arrasto do mouse na folha): exige que o caminho do PNG mude, que o PNG seja outro e que a segunda exportação sem mexer nada continue idêntica — conferido por mutação: sem o estado na assinatura, ele reprova com "o .tex continuou apontando o MESMO PNG".
- **2026-10-02:** A figura da equação vai para o `.tex` como imagem. O gráfico do Plotly vivia só na folha: o `.tex` saía com a **equação**, e o PDF não batia com a tela (na folha o bloco era "Figura N", no PDF "Equação M" — a assimetria estava documentada no README, com a nota de que exportar a figura como PNG a faria sumir). Agora, ao exportar (os botões `.tex` e `.zip`, que ficaram **assíncronos**), cada bloco Equação com figura vira um **PNG de 300 dpi** — `src/ui/figura-export.mjs`, com o adaptador do motor ganhando `pngDoQuadro` (um `Plotly.toImage` no tamanho do quadro, `escala = 300/96`; o `motor.mjs` foi regerado por `construir.sh`) — e sobe para `imagens/` pelo mesmo `POST /api/imagens` das imagens escolhidas à mão, então o pacote o leva junto (a rota do zip já coleta o que o `\includegraphics` nomeia, e a auditoria de órfãs já varria qualquer `imagens/...` do JSON). O `toTeX` do bloco passou a sair como `sidefigure` + `\includegraphics[width=\linewidth]` + a equação em `$\displaystyle …$` na legenda + `\refstepcounter{figure}`/`\label{}` — a mesma convenção da folha, e assim a numeração do PDF bate com a tela (com figura, `numerada` deixa de valer, como já era na folha). A captura é do **quadro vivo**, e o quadro só é reusado se for o do último desenho (equação, tipo e altura conferidos contra os `data-plot-*`), senão a figura é redesenhada no mesmo tamanho. A assinatura do bloco fica gravada com o caminho do PNG, então exportar de novo sem mexer no gráfico não regenera nada. Sem PNG (motor fora do ar, equação que deixou de ser plotável), o bloco volta a sair como equação, com aviso na tela. Provas: `exportar.test.mjs`, `check-latex.py` (o corpus passou a ter a equação com e sem PNG) e `check-figura.py --conferir-png`.
- **2026-10-02:** Auditoria do `artbook.cls` × o que o editor exporta, com a prova virando rotina. As duas cópias da classe (raiz e `web/referencia/`) conferem byte a byte (sha256 `d52a51c7…`), e **toda macro, ambiente e opção que o exportador emite existe na classe** — a prova é o `xelatex` aceitar, sem nenhum erro, um documento com todos os tipos de bloco e todos os modelos de prancha. Achado e corrigido no caminho: a DOBRA emitia `\prancha` com o vão final padrão (`\pranchalinhasep`, 18pt) mesmo tendo UMA linha e nenhuma depois — com uma imagem que ocupa a mancha inteira isso estourava a altura disponível (medido no `.tex`: 570,8pt de conteúdo num quadro de 557,7pt, aviso da própria classe). As duas páginas passaram a sair com `entrelinhas=0mm`, e o PDF foi medido pixel a pixel: cada página mostra a sua metade em **136,0 × 195,8 mm** (a mancha), só uma cor por página, zero avisos. Na mesma auditoria: a prancha **sangrada** cobre o papel em **175,9 × 240,2 mm** a partir de (0,0), sem `Overfull`; as medidas do CSS batem com as da classe (mancha 136×196mm, colunas 0,7/0,3 com `\gridsep` de 5% → 90,44mm/38,76mm, `\baselineskip` 12,24pt, `\footnotesize` 8pt, `\captionlegendindent` 0,5cm, prancha de 12 colunas com vão de 4mm e 18pt entre linhas). Um comentário velho da classe (que dizia "aqui fica 8,8pt" para o `\footnotesize`, que é 8pt) foi corrigido nas duas cópias. Provas novas: `testes/check-latex.py` (gera o corpus com `testes/gerar-auditoria.mjs`, compila com `xelatex`+`bibtex` e reprova erro, `Overfull \vbox`, citação não resolvida ou prancha mais alta que a coluna) — roda dentro do `check.sh` e pula com aviso sem `xelatex`; conferido por mutação: sem o `entrelinhas=0mm` da dobra ele reprova com `573,98pt`. `exportar.test.mjs` passou a prender as opções das duas páginas da dobra.
- **2026-10-02:** O realce de UMA coisa só na prancha. Escolher uma célula acendia a **prancha inteira** (o autor via "destaque amarelo em todos os objetos"): o `data-id` se repete de propósito na folha — o editor, cada linha e cada célula o carregam, porque é ele que diz a qual bloco pertencem — e tanto a piscada (`pintarPiscada`/`destacarNaFolha`) quanto o realce de seleção (`marcarSelecao`) marcavam TODOS os `[data-id][data-nome]` do bloco. Agora há um `alvosDoBloco(id)` no `app.js`: o alvo é o elemento **mais externo** (um por bloco) e, quando o autor escolheu uma célula, é ELA que acende no lugar da página. Medido com uma prancha de três células: antes 7 elementos acesos (editor + 3 linhas + 3 células), depois **1** — a célula clicada, ou a página quando o bloco é que está selecionado. De quebra, clicar na linha do BLOCO (e não numa célula) passou a devolver o painel da prancha inteira: a célula escolhida antes continuava mandando no inspetor (`listas.js` chama `selecionarCelula(id, null, null)`, o mesmo caminho com `linha` nula). Provas: `retrato-app.py --conferir-prancha` passou a exigir exatamente UM elemento aceso (`prancha-celula` na escolha da célula, `prancha-editor` na do bloco).
- **2026-10-02:** A figura cortada no pé da página e o tamanho do desenho. O paginador mede cada bloco num `#medidor` **antes de a imagem carregar**, e um `<img>` sem dimensões não tem altura: a Figura media **46px** e desenhava **613px** — o paginador achava que tudo caberia e a última figura da página saía CORTADA (o defeito da captura). A defesa tem três partes: (1) `guardarImagem` mede o arquivo com `createImageBitmap` e memoriza `imagemLargura`/`imagemAltura`; (2) a folha escreve os dois como atributos do `<img>`, e o navegador reserva a proporção antes de carregar; (3) documento antigo (ou imagem vinda por colar/soltar) **aprende quando carrega** — `observarImagens` grava as dimensões no bloco, esquece o cache do medidor e repagina uma vez (o `src` é a chave: o servidor nomeia a imagem pelo conteúdo, e o mesmo arquivo vale para todo bloco). Campo novo **Largura do desenho (% da coluna)** no bloco Figura (`50`, `0.5`, `50%`; vazio = o arquivo limitado à coluna) — é um TETO (`max-width`), então nunca estica uma imagem pequena; na folha diminui e no `.tex` sai `\includegraphics[width=0.5\linewidth]{...}`, mantendo a saída antiga quando o campo está vazio. A mesma largura, na célula de figura da prancha, passou a valer no `.tex` dos MOCKUPS (grade/colunas/faixas), que saíam sempre com `\linewidth`. E os avisos da paginação, que iam só para o console, aparecem agora na tela (`avisoRapido`, deduplicado): `bloco "Figura" é mais alto que a coluna (1552px > 741px): diminua a imagem (campo "Largura do desenho") ou divida-a` — era por isso que o autor só descobria o estouro vendo a figura cortada. Provas: `exportar.test.mjs` (largura do bloco e da célula no `.tex`, padrão intacto), `prancha.test.mjs` (largura e dimensões viajam no arrasto linha↔bloco), `check-figura.py --conferir-folha` (medida do paginador = altura desenhada em todas as páginas e nada passando do fim da coluna — conferido por mutação: sem os atributos e sem o aprendizado, o teste reprova com `mediu 46px ... desenha 329px`).
- **2026-10-02:** A faixa vazia em cima das figuras de equação. O motor vendorizado traz do nuwell as margens padrão do Plotly — **100px no topo para o título** do overlay ("Click to enter Plot title") e 80px embaixo para a legenda —, e no editor o título é a própria equação, que sai como legenda da figura: nenhum tipo desenha título (medido: o grupo `.g-gtitle` existe, mas sem texto) e a faixa ficava VAZIA. Numa figura de 70mm (265px) o desenho só começava a 100px do topo — a ODE de 1ª ordem ocupava 89px dos 265 (34%), com um vão branco grande entre ela e o parágrafo anterior, que foi o que o autor viu na folha. A correção é no adaptador do motor (`vendor/nuwell-plot/adaptador/entrada.mjs`, o único arquivo escrito à mão dali): `devolverRodapeSemLegenda` virou `devolverMargensVazias` e devolve as DUAS faixas ao desenho quando não há o que as ocupe — 12px no topo (a folga do rótulo do tick mais alto) e 4px embaixo (o `automargin` do rodapé, que já existia). A pergunta é feita ao DESENHO (`.legend` existe? o `.g-gtitle` tem texto?), como no rodapé. O `motor.mjs` foi **regerado** por `construir.sh` — antes disso conferi que a regeneração é byte a byte igual à commitada (sha256 `c315909e…`), então o artefato é reprodutível. O quadro NÃO muda de altura: a paginação continua igual. Medições: ODE 1ª ordem 89→164px de desenho, integral indefinida 147→164, explícita 165→173, campo vetorial 172→230. Provas: `testes/motor.html` passou a medir a geometria (topo, base, área, rótulo mais alto, legenda) e `check-figura.py --conferir-motor` reprova desenho que comece a mais de 24px do topo, que ocupe menos de 55% do quadro ou que corte rótulo/legenda; de quebra, a espera do `--conferir-opcoes` passou a exigir o desenho NOVO (antes ela se contentava com "não tem legenda", que já é verdade enquanto o satélite redesenha, e a medida saía vazia).
- **2026-10-02:** As células da prancha na barra lateral, com arrasto nos dois sentidos: cada prancha mostra as linhas dela numa **sublista indentada** (`ui/listas.js`) — número do PDF, começo da legenda e os botões **↑ ↓ ↗ ✕**, com o clique abrindo o painel daquela célula (o mesmo estado do clique na folha). A sublista é o destino do arrasto: uma Figura/Programa do fluxo entra como célula na posição em que foi solta (o bloco sai do fluxo), uma célula sai e vira bloco (`blocosDaLinha`: a linha "figura e código" vira DOIS blocos, sem perder nada), uma célula passa de uma prancha para outra, e a ordem dentro da prancha muda arrastando — só figura e programa entram (o `put` do Sortable recusa o resto). Quem lê o resultado é o `aplicarArvore`, que traduz o DOM num punhado de mudanças de estado com UM checkpoint (o arrasto inteiro é um passo do `Ctrl+Z`); as linhas são lidas de uma **fotografia do documento** tirada antes de tudo, senão a célula que muda de prancha A para B se perdia quando a sublista de A fosse reescrita — defeito que só o teste no navegador pegou. Quando a prancha passa a ter mais figuras do que o modelo desenha, ela sobe **um degrau** da escada `única → duas → destaque-2 → grade-2x2 → grade-3x2 → grade-3x3 → faixas` (`modeloParaFiguras`); o modelo escolhido nunca é trocado por outro que já sirva e os modelos sem teto (Livre, Mosaico, Coluna dupla, Faixas) nunca mudam — o Mosaico e a Coluna dupla perderam a capacidade declarada (empilham quantas figuras vierem; o aviso de "desenha N" era mentira neles). Testes: `prancha.test.mjs` (escada, ida e volta linha↔bloco) e `retrato-app.py --conferir-arvore` (arrasto de verdade com o mouse, para dentro/para fora/entre pranchas, ↑↓↗, `Ctrl+Z` e a recusa do parágrafo).
- **2026-10-02:** Prancha sangrada e vão entre as figuras. **Sangrar na página inteira** (campo novo) faz o conteúdo ocupar o papel todo, por baixo das margens da mancha, e a página sai sem fólio: é a opção `sangrar` do `artbook.cls` (nova, padrão desligado — o livro continua idêntico, 33 páginas conferidas), que passa largura/altura para as do papel e ancora o conteúdo no canto superior esquerdo com saltos negativos. Achar o offset de 1,7mm exigiu medir o PDF: era o `\parskip` (5pt) antes do primeiro parágrafo, e o `Overfull \hbox` de 40mm era o `\hsize` da mancha herdado pela `minipage` — os dois resolvidos dentro da caixa sangrada. **Vão entre as figuras** (campo em mm) troca de uma vez o `vao`/`entrelinhas` do `.cls` e o `gap` da folha: vazio = padrão do livro (4mm/18pt), `0` = colado, e o **mosaico em faixas** (modelo novo: uma figura por linha, na largura inteira, sem teto de figuras) nasce com 2mm. Valor ilegível cai no padrão em vez de quebrar o `.tex`. Testes: `exportar.test.mjs` (faixas, sangria, opções do vão e queda para o padrão) e `retrato-app.py --conferir-modelos`.
- **2026-10-02:** Recorte automático nas pranchas: o campo **Recortar para preencher a célula** faz cada figura preencher a sua célula (mesmo tamanho para todas), cortando o excesso no centro — `object-fit: cover` na folha e a macro `\pranchacobrir` (com o `\clipbox` do `trimclip`, que só entra no preâmbulo quando alguém pede recorte) no `.tex`. Vale nos modelos de grade e de colunas; o campo só aparece onde faz sentido. No LaTeX as faixas ganham altura fixa — a mancha menos o título, dividida pelas linhas, com `\lineskip=0pt` e `\parskip` neutralizados: sem isso o TeX somava 1pt por linha empilhada e a prancha estourava a página (medido no PDF, com `\typeout` na classe). As colunas com recorte passaram a usar as células da própria classe com um `\vbox to` da altura da mancha, em vez de `minipage`. Conferido compilando com xelatex: zero erros e zero avisos de altura, e as células 100% preenchidas na grade 3×3, no mosaico e no modelo com título. Testes: `exportar.test.mjs` (preâmbulo condicional, faixas, colunas e título) e `retrato-app.py --conferir-modelos` (sem recorte as alturas divergem; com recorte a imagem preenche a célula e as células ficam iguais).
- **2026-10-02:** `Delete` (ou `Backspace`) com uma imagem selecionada limpa a imagem: o bloco `Figura` perde o arquivo e continua no lugar, e a célula de figura da prancha (em qualquer modelo, inclusive a dobra) perde só a imagem dela. O atalho não rouba a tecla de quem está digitando — com o foco num input, textarea ou campo da folha, `Delete` continua sendo do campo. `Ctrl+Z` traz a imagem de volta. Testes em `retrato-app.py --conferir-prancha` (célula da prancha e bloco Figura, com o restauro e o caso do cursor num campo).
- **2026-10-02:** Modelos da prancha (a "página mockup"): o campo **Modelo da página** troca o modelo livre por dez mockups de figura — figura única, duas colunas, destaque+2, grades 2×2/3×2/2×3/3×3, mosaico, coluna dupla e a **figura na dobra** (uma imagem partida entre as duas páginas do par). Os modelos vivem em `src/blocks/prancha.mjs` (tabela pura, testada no Node: cada linha fecha as 12 colunas e a capacidade é o número de slots); a folha desenha a grade de 12 colunas do `.cls` (`artbook.css`) e o `.tex` sai em `pranchalinha`/`pranchacelula{n}` (`registry.js`), com `minipage` para as colunas independentes. A dobra vira DUAS páginas (duas fatias no `paginar.js`, que também passou a não criar página vazia entre pranchas seguidas) e o recorte no PDF é `graphicx` (`trim`+`clip`) medido pela largura natural da imagem — compilado com xelatex e conferido pixel a pixel (metade esquerda/vermelha na ímpar, direita/azul na par). Nos mockups a legenda não é desenhada; etiqueta, crédito e as figuras que sobram continuam guardados, com aviso no inspetor. Testes: `prancha.test.mjs`, `exportar.test.mjs`, `paginar.documento.test.mjs` e `retrato-app.py --conferir-modelos`.
- **2026-10-02:** Inspetor da prancha por célula: clicar numa figura ou num código dentro da prancha faz o painel direito mostrar os campos **daquela célula** (`def.camposCelula` no registry, caminho `linhas.<id>.<tipo>.<campo>` que o `state.updateDados` já aceitava) — linguagem, etiqueta, largura, imagem e créditos —, com realce tracejado na célula e o botão **← Opções da prancha** para voltar. A etiqueta da figura de prancha virou rótulo do documento (`paginar.js`) e sai como `\label{}` no `.tex` depois do `\refstepcounter{figure}` (`registry.js`), então o `\ref{}` do texto resolve. `normalizarPrancha` completa o campo `etiqueta` em documentos salvos. Testes: `paginar.documento.test.mjs` (rótulo da figura da prancha), `exportar.test.mjs` (`\refstepcounter{figure}\label{...}`) e `retrato-app.py --conferir-prancha` (clique na célula, caminho de ida e volta, volta para a prancha e F5).
- **2026-10-01:** Frente 6 concluída: estatísticas atualizadas na edição de parágrafos e citações, atalhos de marcação no cursor e cartão de figura com dimensões, tamanho e ações. A notação dos atalhos segue o parser existente (`==termo==` e `~nota~`).
- **2026-10-01:** Frente 3 concluída: novo módulo `src/ui/painel-tabs.mjs` que reorganiza o painel esquerdo em abas **Estrutura / Inserir**, adiciona badge `pág. N` em cada bloco da lista (mapeamento `id → pagina` lido de `window.__artbook.paginas`), com clique que centraliza a folha na área via `rolarFolhaPara` (mesma fórmula de retângulos do `rolarAteBloco`), e envelopa `#painel-referencias` em um `<details>` ("Referências ABNT") dentro da aba Estrutura. Estilos em `css/ui.css` (some no `@media print` junto com `.nav-paginas`). Testes puros em `src/ui/painel-tabs.test.mjs` (`idParaPaginas`, `rotuloBadge`, `rolarFolhaPara` — 7/7). Import lazy do registry para não quebrar o Node. Plugado em `index.html` sem tocar `src/app.js` (satélite).
- **2026-10-01:** Frente 5 concluída: novo módulo `src/ui/navegador-paginas.mjs` (canto inferior direito, `▲ pág. X de Y ▼` com salto direto via input numérico), alimentado por `MutationObserver` em `#paginas` e `IntersectionObserver` com folga `-20%/-55%`. Estilos em `css/ui.css` (some no `@media print`). Testes puros em `src/ui/navegador-paginas.test.mjs` (`alvoScrollPara`, `clampIndice`, `lerIndiceSalto`). Plugado em `index.html` sem tocar `src/app.js` (satélite, igual à paleta/inspetor).
- **2026-10-01:** Criação do checklist mestre de UX, UI e Mídia após reorganização dos arquivos em subpastas (`src/`, `css/`, `servidor/`, `testes/`, `docs/`).
