# Plano — Monetização por conveniência de servidor

Objetivo: permitir que **qualquer aluno faça o TCC inteiro de graça** no editor
local, e cobrar apenas pelo que **não roda no navegador do aluno** — cálculo
pesado, relay de mídia, armazenamento externo, modelos grandes de IA e
compilação LaTeX em nuvem. A monetização é **uma taxa de conveniência sobre
operações que o servidor executa**, nunca um paywall de funcionalidade.

O editor local (`./web/abrir.sh`) **continua sendo a entrega principal** e
permanece 100% funcional sem rede, sem conta, sem cartão. O servidor
monetizado é um serviço opcional, hospedado, com rotas dedicadas.

---

## Princípios (não-negociáveis)

1. **TCC completo sem pagar nada.** Plotar 50 figuras, escrever 80 páginas,
   gerar o `.tex` final, baixar o `.zip` e imprimir pelo navegador — tudo
   grátis, offline, no notebook do aluno.
2. **Sem login.** Nenhuma tela de cadastro, e-mail, senha, verificação, CAPTCHA
   ou "criar conta para continuar". Identidade do pagante = **chave de licença**
   colada num campo da barra superior, gerada no checkout via Stripe/Pix e
   enviada por e-mail (e-mail é o do pagante, não vira conta do aluno).
3. **Caminho grátis nunca some.** Toda rota de servidor monetizado tem um
   análogo client-side já existente (Transformers.js, Plotly, `Ctrl+P`). O
   servidor é um **acelerador**, não uma porta trancada.
4. **Sem dark patterns.** Limites da cota grátis são explícitos no diálogo
   que antecede a ação cara, com "Fazer do meu jeito (cliente)" sempre
   visível como primeira opção.
5. **Privacidade por padrão.** Conteúdo do livro **não** é armazenado no
   servidor monetizado a menos que o aluno peça. O servidor monetizado
   recebe um trecho, devolve um resultado, descarta.

---

## Diagnóstico e Julgamento Crítico de Oportunidade Real (O que Converte vs. O que é Ilusão)

A premissa central permanece sagrada: **qualquer aluno faz o TCC inteiro de graça no editor local**. Contudo, uma análise fria do comportamento do estudante universitário brasileiro e da dinâmica de bancas revela que o plano original continha **miragens que não venderiam** e, ao mesmo tempo, **ignorava as maiores dores de mais de 80% dos universitários**.

### 1. A psicologia de compra do formando universitário
O estudante de graduação no Brasil tem orçamento restrito, usa ferramentas piratas ou gratuitas sempre que possível e tem aversão a assinaturas recorrentes com cartão de crédito.
No entanto, esse mesmo estudante **abre a carteira sem hesitar via Pix** em duas situações específicas:
1. **O pânico da rejeição formal (Reta Final):** O medo de ser reprovado pela banca por erros de ABNT, referências quebradas, plágio involuntário ou ter o PDF rejeitado pela biblioteca institucional no momento do depósito final.
2. **O desespero da véspera:** Quando faltam 72 horas para a entrega ou para a apresentação oral e ele precisa transformar 70 páginas de texto em slides profissionais, formatar tabelas impossíveis ou desenhar diagramas conceituais que não sabe fazer no Canva/Word.

### 2. Julgamento das "Miragens" do plano inicial (O que NÃO vende)
- ❌ **"Pacote de 50 traduções de resumo por R$ 9":** Miragem completa. O aluno só faz 1 Resumo e 1 Abstract em todo o curso. Se quiser traduzir 300 palavras, ele copia e cola no DeepL ou ChatGPT gratuito em 10 segundos. Ninguém compra "50 traduções com validade de 90 dias".
- ❌ **"Cobrar por minutos de voz WebRTC (TURN/SFU)":** Miragem de produto. Os alunos já utilizam Google Meet (da conta institucional), Discord, WhatsApp e Microsoft Teams gratuitamente. Cobrar por minuto de voz dentro de um editor cria fricção inútil e taxa de conversão zero. (O que tem valor não é a ligação, mas sim a **gravação com transcrição e ata estruturada da orientação**).
- ❌ **"Compilação LaTeX avulsa a R$ 0,95 por PDF de rascunho":** Modelo punitivo e contraproducente. Durante a escrita, o aluno compila dezenas de vezes para checar parágrafos. Cobrar por compilações intermediárias gera raiva e fuga. O visual no navegador e o `Ctrl+P` local já devem ser 100% gratuitos e ilimitados. O que é monetizável é o **Pacote de Submissão Definitivo com Certificação Pré-Banca e Ficha Catalográfica**.
- ❌ **Viés excessivo em Exatas/Computação pura:** O rascunho anterior focava desproporcionalmente em TikZ, MathLive e equações diferenciais. No Brasil, cursos de Direito, Administração, Enfermagem, Medicina, Psicologia, Pedagogia e Engenharias Clássicas somam a imensa maioria dos TCCs e possuem gargalos operacionais específicos nunca antes mapeados.

### 3. Onde mora a Oportunidade Real (Comodidades Irrecusáveis)
- 💎 **Auditoria Pré-Banca ABNT é COMODIDADE PADRÃO NATIVA (100% gratuita):** Por rodar em milissegundos diretamente no navegador sobre a árvore de blocos (`src/state.js` / `projeto.ndjson`), a verificação de conformidade (citações órfãs, referências não citadas, numeração contínua, elementos pré-textuais obrigatórios e fontes de figuras/tabelas) é entregue **de graça para todo aluno**. É o grande diferencial competitivo do editor que destrói Mettzer e Overleaf logo no primeiro uso.
- ✅ **Gerador de Ficha Catalográfica Oficial (AACR2 / Código Cutter):** Requisito obrigatório para depósito na biblioteca de qualquer universidade pública ou privada. Exige base relacional de autores da FGV/CBI e regras de catalogação da biblioteca.
- ✅ **Gerador de Slides da Defesa (Marp / Beamer / PPTX via IA):** Transforma os blocos do TCC (Problema, Objetivos, Metodologia, Resultados, Conclusão) em 15–20 slides limpos, formatados e prontos para a apresentação oral de 20 minutos.
- ✅ **Pacote de Submissão Homologado (PDF/A para Repositório Institucional):** Compilação TeX Live de alta resolução com metadados XMP, marcadores clicáveis e compressão de imagens sob medida para o limite de upload da biblioteca.
- ✅ **Verificação de Originalidade Externa & Detector de IA:** Varredura profunda contra acervos de teses (BDTD / SciELO / Oasisbr) para tranquilizar o aluno antes da banca.
- ✅ **Comodidades Especializadas de Servidor por Área:** Figuras biomédicas publicáveis (Bio-Vector), moléculas IUPAC (RDKit), parser de jurisprudência/legislação, transcrição de entrevistas de campo e downsampling de séries de engenharia.

---

## Mapeamento Multidisciplinar: Conveniências por Área Acadêmica

Cada área do conhecimento tem o seu "gargalo invisível" que consome dias de trabalho braçal do aluno. O editor local oferece suporte básico gratuito para tudo, e o servidor monetizado entra resolvendo o gargalo em segundos.

### 1. Ciências Biológicas, Farmácia e Saúde (Medicina, Enfermagem, Nutrição, Odonto, Fisio)
- **A dor:** O aluno precisa de esquemas de anatomia, vias metabólicas, mecanismos de ação celular, placas de cultura e desenhos microscópicos. Softwares dedicados como BioRender cobram US$ 35/mês (mais de R$ 190/mês em dólar).
- **A comodidade de servidor:**
  - **Catálogo de Ilustrações Biomédicas Vetoriais (Bio-Vector):** Biblioteca com centenas de elementos vetoriais (células, anticorpos, órgãos humanos, bactérias, seringas, modelos experimentais) licenciados para uso acadêmico, com legenda e fonte no padrão ABNT.
  - **Renderizador Químico/Farmacológico (SMILES/InChI → Vetor IUPAC):** O aluno digita ou cola a fórmula química e recebe a estrutura planar 2D ou 3D em SVG vetorial de alta definição para medicamentos e compostos.
  - **Módulo de Ensaios Laboratoriais & Significância Estatística:** Processamento de tabelas de ensaios (qPCR, ELISA, viabilidade celular) com cálculo de desvio padrão (SD/SEM) e anotação visual de significância (*, **, ***, ns) direto no gráfico.
  - **Estilo Vancouver & PubMed/MeSH:** Formatação automática de referências médicas pelo estilo Vancouver e busca direta por PMID/MeSH.
  - **Kit Comitê de Ética (CEP/CONEP/CEUA):** Geração assistida de modelos de Termo de Consentimento Livre e Esclarecido (TCLE) e Termo de Assentimento (TALE) exigidos pela Plataforma Brasil.

### 2. Engenharias e Ciências Exatas (Civil, Mecânica, Elétrica, Química, Produção, Física)
- **A dor:** Dados experimentais pesados demais para navegadores comuns, esquemáticos elétricos ilegíveis, diagramas de tubulação/processo e tabelas de materiais que ocupam várias páginas e quebram a diagramação.
- **A comodidade de servidor:**
  - **Downsampling & Filtragem de Dados Experimentais Gigantes:** O aluno sobe um CSV bruto de 50.000 a 500.000 pontos (vindos de osciloscópios, dinamômetros, sensores Arduino, ensaios de tração) e o servidor aplica LTTB (Largest Triangle Three Buckets) para devolver um dataset leve e perfeitamente fiel que renderiza liso no cliente.
  - **Vetorização Técnica de CAD (DXF/DWG/PDF → SVG Técnico):** Converte rascunhos ou plantas para SVG com linhas limpas, escala técnica e cotas ABNT.
  - **Esquemas Elétricos e PFD/P&ID:** Renderização de diagramas CircuiTikZ e fluxogramas de processos industriais em vetor sem necessidade de instalar compiladores pesados no computador.
  - **Tabelas Técnicas Multipáginas (ABNT Contínua):** Formatação automática de tabelas extensas com repetição de cabeçalho, notas de rodapé de tabela e menção "continua / conclusão" conforme a norma do IBGE/ABNT.
  - **Blocos de Código-Fonte Formatados:** Destaque de sintaxe com quebra de linha rigorosa dentro das margens da página (sem vazar para fora da folha A4).

### 3. Direito e Ciências Jurídicas (O maior mercado universitário do Brasil)
- **A dor:** Citar jurisprudência, acórdãos e legislação brasileira na ABNT NBR 6023 é um pesadelo burocrático (tribunal, relator, comarca, número de processo, turma, data de julgamento, publicação em diário oficial). Erros nessas citações são o alvo favorito de bancas de Direito.
- **A comodidade de servidor:**
  - **Parser Jurídico NBR 6023 (STF, STJ, TST, TJ, Leis e Decretos):** O aluno insere o link da decisão ou o número do processo (CNJ) e o servidor extrai metadados completos e gera tanto a citação no corpo do texto quanto a entrada correta nas Referências.
  - **Gestor Inteligente de Expressões Latinas:** Controle de citações subsequentes com aplicação precisa de *apud*, *idem*, *ibidem*, *op. cit.*, *passim* e *loc. cit.*, eliminando incoerências no texto.
  - **Assistente de Citações Longas:** Detecção e formatação automática de trechos com mais de 3 linhas: recuo estrito de 4 cm, fonte menor (tamanho 10) e entrelinha simples, com checagem de pontuação e aspas.

### 4. Ciências Humanas, Sociais e Educação (Pedagogia, História, Psicologia, Sociologia, Letras)
- **A dor:** Pesquisas de campo qualitativas envolvem dezenas de horas de áudio de entrevistas gravadas no celular, cuja transcrição manual leva dias ou semanas de sofrimento.
- **A comodidade de servidor:**
  - **Transcrição Diarizada de Entrevistas de Campo (Whisper + pyannote pt-BR):** Transcreve horas de áudios separando automaticamente as falas de "Pesquisador" e "Entrevistado", com marcação de tempo.
  - **Anonimização Ética Automática:** Filtro que identifica nomes próprios, locais sensíveis e instituições, substituindo-os por marcadores éticos configuráveis (ex: `[Entrevistado 01, 38 anos, professor]`), conforme exigências éticas de pesquisa humana.
  - **Formatador de Depoimentos e Fontes Primárias:** Inserção estruturada de falas de informantes e documentos históricos arquivísticos no corpo da tese.

### 5. Administração, Gestão, Economia e Negócios
- **A dor:** Coleta de dados via questionários (Google Forms, SurveyMonkey, escala Likert) que precisam ser transformados em gráficos e tabelas com porcentagens e médias, além de modelos visuais de gestão.
- **A comodidade de servidor:**
  - **Processador de Questionários e Escalas Likert:** Upload do CSV de respostas do Google Forms → compilação automática em tabelas de frequência percentual no formato de tabelas do IBGE/ABNT e gráficos de barras divergentes.
  - **Gerador de Modelos Visuais de Gestão:** Geração vetorial integrada de Matriz SWOT, Business Model Canvas (BMC), 5 Forças de Porter, Diagrama de Ishikawa (Causa e Efeito) e organogramas/fluxogramas BPMN limpos e profissionais.

---

## Filosofia: o que é "conveniência", o que é "essencial"

| Categoria | Essencial (grátis, cliente local) | Conveniência de Servidor (pago / acelerador) |
|---|---|---|
| **Edição e Escrita** | Completa (todos os blocos, ABNT, notas, sumário dinâmico) | — |
| **Gráficos e Plots** | Plotly 2D/3D no navegador para fórmulas matemáticas | Downsampling de 500k pontos de ensaio de engenharia; plots com testes de significância estatística |
| **Figuras Técnicas** | Upload de imagens locais PNG/JPG pelo aluno | Render TikZ/PGF vetorial; Catálogo de vetores biomédicos; esquemas elétricos; vetorização CAD/DXF |
| **Resumo e Abstract** | Tradução local via Transformers.js (Opus-MT offline) | Rota neural ultrarrápida (NLLB-200) com refinamento de vocabulário acadêmico |
| **Compilação e PDF** | `Ctrl+P` no navegador / geração de `.zip` com `.tex` | Compilação em sandbox com cache instantâneo; Pacote de Submissão homologado para repositório |
| **Auditoria Pré-Banca ABNT** | Auditoria Completa Nativa no navegador (varredura de citações órfãs, referências não citadas, numeração contínua, elementos pré-textuais e fontes de figuras/tabelas) | Verificação externa de originalidade / plágio (varredura na base BDTD/SciELO) e detecção de IA |
| **Citações e Fontes** | Inserção manual de BibTeX e referências | Parser de DOI/Crossref; Parser Jurídico (STF/STJ/Leis); Busca PubMed por PMID |
| **Ficha Catalográfica** | — (manual pelo aluno) | Geração automática oficial (AACR2 / Código Cutter / CDU/CDD) |
| **Apresentação Oral** | Montagem manual em software externo | Gerador automático de Slides da Defesa (15-20 slides a partir do texto) |
| **Pesquisa de Campo** | Digitação manual de falas | Transcrição de áudios de entrevistas (Whisper pt-BR com diarização de falantes) |
| **Dados de Pesquisa** | Tabelas básicas manuais | Processamento de respostas do Google Forms (Likert) em tabelas IBGE |
| **Salvar e Backup** | Disco local + `localStorage` + exportação `.ndjson` | Backup em nuvem com versionamento criptografado (passphrase local) |
| **Colaboração** | WebRTC P2P direto (até 4 pessoas na mesma rede ou NAT aberto) | TURN dedicado de alta disponibilidade; gravação com ata automática da orientação |

---

## Arquitetura de cobrança (sem login)

### Identidade do pagante

O aluno **não tem conta no editor**. A relação de cobrança usa três artefatos desacoplados:

| Artefato | Onde mora | Função |
|---|---|---|
| **Chave de licença** | `localStorage` do navegador do pagante (`artbook-licenca-v1`) | desbloqueia features pagas no cliente |
| **Identificador de cobrança** | servidor monetizado, associado à chave | saldo, contadores, recibo |
| **Comprovante de pagamento** | e-mail do pagante (link Stripe/Pix) | auditoria, suporte |

A chave é opaca (32 bytes aleatórios, base64url) e **não vincula o aluno à máquina**: colar a chave em outro navegador traz o saldo junto. Para impedir compartilhamento em massa abusivo, a chave aceita até 3 dispositivos simultâneos (computador de casa, notebook, máquina do laboratório) validados via fingerprint de hardware/navegador.

### Cota anônima (sem chave)

Para o aluno que não comprou nada, o servidor monetizado oferece um **patamar generoso anônimo**, identificado por IP + fingerprint (sem cookie wall, sem banner pedindo conta):

| Recurso | Limite anônimo por dia | Custo real medido |
|---|---|---|
| Consulta DOI / PubMed → BibTeX | 10 consultas/dia | Grátis (APIs abertas) |
| Render de figura técnica / TikZ | 2 figuras/dia | ~R$ 0,15 por figura |
| Compilação PDF em sandbox | 2 compilações/dia | ~R$ 0,20 por PDF |
| Tradução de Abstract | 1 resumo/dia | ~R$ 0,02 por chamada |
| Parser Jurídico NBR 6023 | 3 consultas/dia | ~R$ 0,01 por chamada |
| Processamento de Imagem (fundo) | 1 imagem/dia | ~R$ 0,05 por imagem |

Ao atingir o limite diário, o editor mostra: *"Cota diária gratuita utilizada. Você pode continuar offline do seu jeito ou usar uma comodidade via Pix por R$ 2,90 ou com o Kit Reta Final"*.

### Pacotes realistas e precificação orientada à jornada do estudante

Em vez de "pacotes abstratos de créditos", os produtos são organizados conforme os **momentos reais da vida acadêmica do aluno**:

| Produto | Preço | O que entrega | Momento de compra |
|---|---|---|---|
| **Micro-conveniências Pix** | R$ 2,90 a R$ 9,90 | Compra unitária instantânea sem fidelidade (Ex: 1 Ficha Catalográfica, 1h de Transcrição, 1 Conjunto de Figuras Técnicas, 1 Verificação de Originalidade) | Meio do trabalho / emergência pontual |
| ⚡ **Passe Mensal ("Preço de Cantina")** | **R$ 4,90/mês** *(Pix, sem fidelidade)* | 30 dias de comodidades de IA (Gerador de Slides, Orientador IA por capítulo, Abstract em inglês) com limite generoso de uso justo (10 slides e 30 pareceres/mês) | Aluno que quer copiloto no mês pagando menos que um salgado |
| 🏆 **Kit Reta Final & Aprovação da Banca** *(Carro-Chefe)* | **R$ 39,90** *(Pagamento único)* | - Gerador de Ficha Catalográfica Oficial (Cutter/AACR2)<br>- Gerador Automático de Slides da Defesa (15-20 slides prontos via IA)<br>- Pacote de Submissão Homologado (PDF/A de alta fidelidade para repositório)<br>- Verificação de Originalidade Externa & Detector de IA (varredura BDTD/SciELO)<br>- Resolução de metadados externos (DOI / PubMed / Processos Jurídicos) | Faltando 15 a 45 dias para a defesa (maior índice de conversão) |
| **Pacote TCC Sem Estresse (Semestral)** | **R$ 79,90** *(ou R$ 24,90 no plano leve)* | Tudo liberado por 6 meses: backup em nuvem, figuras ilimitadas, transcrição de até 10h de áudio, IA orientadora estruturada, slides e fichas ilimitadas | Início do semestre / qualificação |
| **Pacote Orientador / Laboratório** | **R$ 49,00/mês** *(ou R$ 199/semestre)* | Painel do orientador para até 8 alunos convidados, reuniões gravadas com atas geradas por IA, acompanhamento do progresso dos alunos em tempo real | Professor / coordenador com verba de pesquisa |

> [!NOTE]
> **Auditoria Pré-Banca e Formatação de Referências são 100% nativas, locais e gratuitas:**
> O editor já roda nativamente no navegador a **Auditoria Completa ABNT Pré-Banca** (cruzamento de citações, checagem de fontes de figuras/tabelas, sumário dinâmico, pré-textuais e laudo visual de conformidade) e a **Formatação ABNT NBR 6023/10520** (`\cite`, `\citeonline`, ordem alfabética e filtro de citadas), sem precisar de internet nem de servidor. O servidor monetizado **nunca cobra por isso** — ele é reservado estritamente para o que exige cálculo de servidor (Cutter, geração de slides por IA, transcrição pesada de áudios, compilação PDF/A em TeX Live e varredura em bancos externos de teses).

A compra é feita via Pix (com liberação imediata via QRCode) ou Cartão via Stripe Checkout. Zero login: apenas e-mail para receber a chave de segurança. Se o aluno perder a chave, um link mágico enviado ao e-mail restaura o acesso instantaneamente.

### Identidade da chave no editor

A barra superior já tem o chip `#status-colaboracao`. Acrescenta-se:

| Posição | Componente | Estado |
|---|---|---|
| Barra superior, à direita do `#status-colaboracao` | `<input id="licenca" placeholder="colar chave…">` + chip de status | sempre visível |
| Diálogo "?" no chip | saldo, plano ativo, link de compra Pix/cartão, botão "limpar chave" | on click |
| Aparência da chave | campo vazio = sem chave; ponto verde = plano ativo; ponto azul = créditos avulsos; ponto amarelo = expirando em 5 dias | sempre |

A chave fica **fora** do `projeto.ndjson` (mesma regra das outras memórias de bancada — não é dado do livro).
---

## Catálogo detalhado de features pagas

Cada item abaixo tem o mesmo bloco de informações: descrição, motivo pelo qual
**não dá** para fazer no cliente, custo de execução, rota HTTP, dependências
de servidor e preço sugerido.

### 1. Render de figura TikZ/PGF no servidor

**Por que não dá no cliente:** compilar LaTeX exige um `xelatex` rodando; não
existe build de TeX Live em WebAssembly pequena o suficiente para o aluno
baixar (~150MB compactado, +500MB expandido, e ainda assim lento).

**O que faz:** recebe o código TikZ via `POST /api/pago/tikz`, executa em
sandbox (`tectonic` ou `xelatex` com `--no-shell-escape`), devolve PNG 300dpi
**e** SVG vetorial. O PNG entra no pacote final igual aos PNGs Plotly; o SVG
vai para o `.tex` se o usuário marcar `\usepackage{svg}` (opcional).

**Rota:**
```
POST /api/pago/tikz
  body: { codigo: "...", dpi: 300, chave: "..." }
  resposta: { png: "<base64>", svg: "<texto>", ms: 2400 }
```

**Custo:** ~2–8s por figura, ~50MB RAM por worker, R$ 0,10–0,20 por figura
em VPS (Hetzner/OVH) com TeX Live pré-instalado.

**Fallback grátis:** o aluno cola o PNG exportado manualmente, ou instala TeX
Live local e roda `xelatex`. O inspetor de Figura mostra "TikZ" como tipo
**só se a chave permitir — do contrário, mostra o aviso "Render TikZ é pago;
instale `tectonic` ou exporte o PNG externamente"**.

**Preço:** R$ 0,50 por figura (50 por R$ 29).

### 2. Tradução automática servidor-side

**Por que não dá no cliente:** dá, e já dá — Transformers.js + Opus-MT
pt→en roda no navegador. Mas o modelo é ~300MB e demora ~15s por página na
primeira execução (depois do cache fica ~3s). Para quem quer traduzir o
resumo do TCC inteiro rapidamente, ou quer qualidade melhor (NLLB-200 1.3B em
vez de Opus-MT 250M), o servidor é a resposta.

**O que faz:** recebe o texto, roda NLLB-200 (ou MarianMT custom) numa GPU
modesta (A10/T4), devolve JSON `{ traducao, modelo_usado, ms }`.

**Rota:**
```
POST /api/pago/traduzir
  body: { texto: "...", origem: "pt", destino: "en", chave: "..." }
  resposta: { traducao: "...", modelo: "nllb-200-1.3B", ms: 450 }
```

**Custo:** ~R$ 0,02 por chamada em GPU spot, ~R$ 0,005 em CPU com Marian
distilled. O modelo maior (1.3B) custa mais; o pequeno (600M) é aceitável
como tier grátis anônimo.

**Fallback grátis:** o botão "Gerar Abstract a partir do Resumo" no inspetor
das páginas pré-textuais **continua** usando Transformers.js. O servidor é
oferecer em uma segunda linha: "Traduzir com servidor (mais rápido, melhor
qualidade) — 1 crédito".

**Preço:** R$ 0,18 por tradução (50 por R$ 9).

### 3. Compilação LaTeX em sandbox → PDF pronto

**Por que não dá no cliente:** `xelatex` no cliente exige o mesmo TeX Live de
150MB do item 1. Compilação via Overleaf resolve, mas obriga o aluno a
exportar `.zip`, fazer upload, esperar 30s, baixar PDF, e refazer a cada
ajuste. Servidor dedicado resolve em ~3–6s.

**O que faz:** recebe o `.zip` gerado pelo botão local (ou só o `.tex` + o
`.bib`), descompacta em sandbox efêmero, roda `xelatex && bibtex && xelatex
&& xelatex` com `--no-shell-escape`, devolve o PDF.

**Rota:**
```
POST /api/pago/compilar
  body: { zip_base64: "...", chave: "..." }
  resposta: { pdf: "<base64>", log: "...", ms: 4800, paginas: 84 }
```

**Custo:** ~3–6s por compilação, ~200MB RAM por worker (TeX Live inteiro),
R$ 0,20–0,40 por PDF em VPS.

**Fallback grátis:** `Ctrl+P` no navegador, ou abrir o `.zip` no Overleaf
manualmente (o `.zip` já vem pronto, com `artbook.cls` e fontes).

**Preço:** R$ 0,95 por PDF (20 por R$ 19).

### 4. DOI / URL → BibTeX

**Por que não dá no cliente:** o cliente poderia bater em
`api.crossref.org` direto, mas (a) muitos alunos estão atrás de proxy
universitário que bloqueia, (b) alguns periódicos não estão no Crossref
(Latindex, SciELO, repositórios institucionais), (c) precisa de normalização
para ABNT que o servidor faz melhor (NBR 6023 nomes, "ADAPTADO DE" virou
literal).

**O que faz:** recebe DOI ou URL, consulta Crossref/DataCite/SciELO/Semantic
Scholar, devolve entrada BibTeX no formato que o `abntex2-alf.bst` aceita
(maiúsculas, campos `organization`/`school`/`journal`/`address` etc.).

**Rota:**
```
POST /api/pago/doi-bibtex
  body: { doi_ou_url: "10.1109/MC.2020.2978611", chave: "..." }
  resposta: { bibtex: "@article{...}", fonte: "crossref", ms: 320 }
```

**Custo:** grátis (Crossref é aberto), mas o cache evita bater de novo — o
servidor monetizado adiciona normalização ABNT que vale o pagamento.

**Fallback grátis:** colar a entrada BibTeX à mão (o fluxo atual), ou colar
o DOI e usar o `https://doi.org/{doi}` no navegador para achar a referência.

**Preço:** R$ 0,10 por consulta (cota anônia generosa de 10/dia).

### 5. Imagem → equação LaTeX (OCR)

**Por que não dá no cliente:** MathPix e PIX2TEXT rodam em GPU; modelo tem
~600MB. Viável em WebAssembly mas lento e com qualidade inferior (~85% vs
~98% do servidor).

**O que faz:** recebe PNG/JPG da equação, devolve LaTeX que cola direto no
bloco Equação.

**Rota:**
```
POST /api/pago/img-latex
  body: { imagem_base64: "...", chave: "..." }
  resposta: { latex: "73902x = 3", confianca: 0.97, ms: 1200 }
```

**Custo:** ~R$ 0,15 por imagem (modelo dedicado).

**Fallback grátis:** digitar a equação (MathLive + atalhos), ou exportar a
imagem e usar um serviço web (MathPix cobra direto do aluno).

**Preço:** R$ 0,80 por imagem (sugere pacote de 20 por R$ 12).

### 6. Sala de voz com TURN

**Por que não dá no cliente:** P2P funciona na rede local; para dois alunos
em universidades diferentes, ~15% não consegue conectar (NATs duplos,
firewalls) e precisa de relay TURN. TURN **cobra por banda**: ~R$ 0,40/GB na
Twilio, ou custo de servidor + armazenado num coturn self-hosted.

**O que faz:** mantém coturn self-hosted (grátis), com relay saindo por IP
fixo da infraestrutura monetizada. A bridge WebSocket de sinalização (que já
existe em `src/cola/`) roda no mesmo servidor, sem TURN.

**Rota:** não tem rota HTTP — é relay UDP na porta 3478. Identificação por
chave: o aluno cola a chave no diálogo da sala, e o servidor libera o relay.

**Custo:** ~50kbps × minutos × participantes. Medido no `testes/voz` a 5
participantes: ~600kbps por pessoa. Coturn self-hosted sai por ~R$ 0,005/min.

**Fallback grátis:** P2P funciona entre ~85% dos pares. Para os ~15%
restantes, a sala avisa "seus pares não estão conseguindo conectar; cole uma
chave para ativar relay TURN".

**Preço:** R$ 0,045/min (200 min por R$ 9).

### 7. Sala de voz com SFU (acima de 4 participantes)

**Por que não dá no cliente:** full-mesh WebRTC em 5 pessoas = 4 saídas por
pessoa, ~2Mbps de upload cada. Em 10 pessoas = 9 saídas, ~5Mbps (medido no
`testes/voz/README.md`: 587kbps agregado por pessoa). Servidor SFU (mediasoup
ou Janus) recebe N fluxos, distribui N para todos com bitrate menor.

**O que faz:** roda mediasoup em container, recebe fluxos via WebRTC,
mistura/downmix para cada participante. Suporta até 30 pessoas numa sala.

**Rota:** bridge WebSocket para mediasoup, sem HTTP adicional.

**Custo:** ~1 vCPU + 1GB RAM por sala ativa. ~R$ 0,03/min por sala.

**Preço:** incluído no "Pacote TCC" e "Pacote Orientador" (sala pequena de
orientação é o uso típico).

### 8. Gravação de sessão de voz com transcrição

**Por que não dá no cliente:** o servidor SFU já tem todos os fluxos; gravar
é trivial do lado dele, mas mixar 5 faixas com volumes diferentes exige
código que não cabe no cliente.

**O que faz:** ao encerrar a sala, o servidor mistura as faixas num MP3, roda
Whisper (ou faster-whisper) por cima, devolve MP3 + `.vtt` com
identificação de falante.

**Rota:**
```
GET /api/pago/sala/{sala_id}/gravacao?chave=...
  resposta: { mp3: "<base64>", vtt: "...", duracao_s: 1820, ms: 4500 }
```

**Custo:** ~R$ 0,30 por minuto gravado (Whisper + armazenado 24h).

**Preço:** incluso no "Pacote Orientador".

### 9. Backup automático na nuvem + versionamento

**Por que não dá no cliente:** disco local some com o notebook (roubo,
formatação, troca de máquina). A nuvem resolve.

**O que faz:** a cada autosave local, se houver chave, faz upload silencioso
para o servidor (criptografado com passphrase do aluno antes de sair). Cada
versão vira um commit num histórico; o aluno pode voltar atrás pela interface.

**Rota:**
```
POST /api/pago/projeto/{id}/backup
  body: { ndjson_criptografado, chave: "..." }
  resposta: { revisao: "rev-2026-10-03T10:44:32Z", bytes: 28411 }

GET /api/pago/projeto/{id}/historico?chave=...
  resposta: { revisoes: [{ ts, bytes, mensagem }] }
```

**Custo:** ~R$ 0,001 por MB/mês em S3 ou similar.

**Fallback grátis:** o autosave local + `projeto.ndjson` no disco continuam
sendo arquivo. Sincronização para nuvem é explicitamente opcional.

**Preço:** incluso no "Pacote TCC".

### 10. Remoção de fundo / vetorização de imagem

**Por que não dá no cliente:** RMBG-1.4 e Segment Anything exigem GPU;
modelos ~200MB. A versão leve existe em ONNX, mas com qualidade ruim.

**O que faz:** recebe PNG/JPG, devolve PNG transparente com fundo removido,
ou SVG vetorial (via potrace no servidor).

**Rota:**
```
POST /api/pago/imagem-processar
  body: { imagem, operacao: "remover-fundo"|"vetorizar", chave }
  resposta: { png_ou_svg_base64, ms }
```

**Preço:** R$ 0,40 por imagem (10 por R$ 3,90).

### 11. Resumo automático de capítulo (LLM)

**O que faz:** recebe o texto do capítulo, devolve resumo de 200–400 palavras
em pt-BR, e opcionalmente Abstract em inglês.

**Custo:** ~R$ 0,01 por capítulo (LLM API externa).

**Preço:** R$ 0,30 por capítulo; incluso no "Pacote TCC".

### 12. Compactação inteligente de imagens no pacote final

**O que faz:** quando o aluno gera o `.zip`, o servidor re-comprime todas as
PNGs com mozjpeg/pngquant e devolve o pacote menor (medido em
`testes/compactacao-figuras/`, redução típica de 60–80%).

**Rota:** extensão do `POST /api/exportar` atual, opt-in.

**Preço:** incluso em qualquer compra (custo marginal < R$ 0,01 por pacote).

### 13. Verificação de Originalidade Externa & Detector de IA (BDTD / SciELO / Web)

**Por que não dá no cliente:** Comparar a monografia de 80 páginas contra o acervo nacional de teses e dissertações da BDTD (IBICT com ~500 mil trabalhos) e artigos da SciELO exige índices vetoriais e base de dados relacional de dezenas de gigabytes, além de modelos neurais de análise estatística de perplexidade e burstiness para detecção de trechos gerados por IA (ChatGPT, Claude, Gemini). Isso é inviável de rodar localmente no navegador do aluno.

**O que faz:** Varre o texto do trabalho contra o snapshot indexado de teses brasileiras abertas e modelos de detecção, devolvendo um laudo de originalidade com mapa de calor dos parágrafos, alertando o aluno sobre trechos que coincidem com trabalhos existentes ou que soam excessivamente artificiais, dando a oportunidade de parafrasear e citar adequadamente antes da banca.

**Rota:**
```
POST /api/pago/originalidade-ia
  body: { ndjson: "...", checar_ia: true, chave: "..." }
  resposta: { score_similaridade: 3.8, score_ia: 8.5, alertas: [...], ms: 4200 }
```

**Custo:** ~R$ 0,25 por varredura (índice vetorial em VPS + modelo de detecção).

**Fallback grátis:** O aluno faz a revisão manual de suas fontes e paráfrases. A Auditoria Pré-Banca estrutural de citações e referências já é 100% nativa e gratuita no editor.

**Preço:** R$ 9,90 avulso no Pix ou incluso no "Kit Reta Final" e "Pacote TCC Sem Estresse".

### 14. Gerador de Ficha Catalográfica Oficial (AACR2 / Código Cutter)

**Por que não dá no cliente:** O cálculo exato do código alfanumérico de Cutter-Sanborn exige uma base relacional de sobrenomes de autores normalizada segundo as tabelas da FGV/CBI, além de cálculo automático da paginação preliminar (algarismos romanos) e textual (arábicos), classificação por área (CDU/CDD) e montagem da caixa retangular com recuos milimétricos estritos estipulados pelo Código de Catalogação Anglo-Americano (AACR2 / RDA).

**O que faz:** Lê os metadados do TCC (autor, orientador, título, número de páginas, palavras-chave e resumo), calcula o código Cutter oficial, enquadra na classe bibliográfica e devolve a caixa catalográfica formatada no padrão exigido pelas bibliotecas das universidades federais, estaduais e privadas brasileiras, pronta para ser embutida no verso da folha de rosto.

**Rota:**
```
POST /api/pago/ficha-catalografica
  body: { titulo: "...", autor: "...", orientador: "...", paginas: 78, chave: "..." }
  resposta: { cutter: "S586t", cdu: "004.4", bloco_svg: "...", tex_snippet: "...", ms: 420 }
```

**Custo:** ~R$ 0,02 por geração (consulta à base local Cutter em SQLite).

**Fallback grátis:** O aluno solicita a ficha diretamente no balcão da biblioteca de sua faculdade (prazo comum de 7 a 15 dias úteis) ou gera em sites de terceiros com diagramação manual.

**Preço:** R$ 4,90 avulso no Pix ou incluso no "Kit Reta Final".

### 15. Gerador Automático de Slides da Defesa (Marp / Beamer / PPTX)

**Por que não dá no cliente:** Transformar uma monografia densa de 80 páginas em uma apresentação oral de 15 a 20 slides coesos para 20 minutos de banca requer análise semântica estrutural (LLM com contexto longo) para sintetizar: Contextualização, Pergunta de Pesquisa, Objetivos, Revisão Teórica Sucinta, Metodologia/Materiais, Resultados Chave com Gráficos e Conclusões/Trabalhos Futuros.

**O que faz:** Analisa o `projeto.ndjson`, sintetiza o conteúdo respeitando a regra visual de não sobrecarregar slides e entrega um arquivo de apresentação pronto e formatado em proporção 16:9 em Marp (HTML/PDF), Beamer (LaTeX) ou PowerPoint (.pptx), incluindo as figuras e tabelas essenciais já posicionadas.

**Rota:**
```
POST /api/pago/gerar-slides
  body: { ndjson: "...", formato: "marp"|"pptx"|"beamer", chave: "..." }
  resposta: { arquivo_base64: "...", total_slides: 18, ms: 5200 }
```

**Custo:** ~R$ 0,40 por geração (LLM estruturado + conversor Pandoc/Marp).

**Fallback grátis:** O aluno cria manualmente seus slides copiando trechos do editor para PowerPoint, Google Slides ou Canva.

**Preço:** R$ 9,90 avulso no Pix ou incluso no "Kit Reta Final".

### 16. Catálogo de Ilustrações Biomédicas & Renderizador Molecular (Saúde & Biologia)

**Por que não dá no cliente:** A renderização química vetorial a partir de notação planar (SMILES/InChI) com quiralidade e anéis aromáticos limpos requer bibliotecas C++ de quimioinformática (RDKit) não adaptadas para navegador leve. Além disso, hospedar uma biblioteca com centenas de SVGs médicos de alta precisão (células eucarióticas, vias metabólicas, anticorpos, microscopia, anatomia) aumentaria o bundle do editor em centenas de megabytes.

**O que faz:**
1. Permite ao aluno de Biologia/Medicina/Farmácia buscar ilustrações científicas vetoriais CC0/CC-BY com legendas e escalas ABNT prontas.
2. Permite colar um SMILES (ex: `CC(=O)Oc1ccccc1C(=O)O` para Aspirina) e receber a fórmula estrutural 2D no padrão IUPAC ou visualização molecular 3D em SVG de altíssima definição.

**Rota:**
```
POST /api/pago/bio-quimica
  body: { tipo: "smiles"|"catalogo", query: "...", chave: "..." }
  resposta: { svg: "<svg...>", legenda_abnt: "...", ms: 600 }
```

**Custo:** ~R$ 0,05 por renderização (container Python com RDKit).

**Fallback grátis:** O aluno desenha esquemas em softwares externos ou insere imagens PNG locais que encontrou na internet (com risco de baixa resolução ou restrições de direitos autorais).

**Preço:** R$ 5,90 (pacote com 10 elementos/fórmulas) ou incluso nos pacotes completos.

### 17. Parser Jurídico NBR 6023 (Legislação, Jurisprudência, STF/STJ)

**Por que não dá no cliente:** Portais de tribunais (STF, STJ, TST, TJSP, TRFs) possuem estruturas de dados díspares, sem CORS e com frequentes travas antibot. Ademais, aplicar a norma NBR 6023 a peças jurídicas exige desmembrar jurisprudência em elementos padronizados: Órgão Jurisdicional, Órgão Julgador, Título da Ação, Número do Recurso/Processo, Relator, Data de Julgamento e Dados da Publicação em Diário Oficial.

**O que faz:** O aluno cola o número do processo (padrão CNJ) ou o link direto da consulta processual; o servidor extrai os metadados, formata a citação para o corpo do texto (ex: *"Segundo assentado pelo Supremo Tribunal Federal (BRASIL, 2023)..."*) e compõe a referência completa em conformidade com as exigências mais severas de bancas de Direito.

**Rota:**
```
POST /api/pago/jurisprudencia-abnt
  body: { link_ou_cnj: "...", tribunal: "stf", chave: "..." }
  resposta: { citacao_corpo: "...", referencia_abnt: "...", ms: 900 }
```

**Custo:** ~R$ 0,02 por consulta (com cache de decisões repetidas).

**Fallback grátis:** O aluno digita manualmente cada campo da decisão jurídica nos campos de referência.

**Preço:** R$ 4,90 (pacote de 30 consultas) ou incluso no "Kit Reta Final".

### 18. Transcrição Diarizada de Entrevistas de Pesquisa de Campo (Humanas & Sociais)

**Por que não dá no cliente:** A transcrição com diarização (identificação e separação de múltiplos interlocutores: quem falou, o quê e em qual segundo) utilizando modelos de ponta para português brasileiro (como faster-whisper large-v3 combinado com pyannote-audio) exige GPU dedicada com no mínimo 6GB de VRAM. Não há como executar isso no notebook comum do estudante via navegador.

**O que faz:** O aluno envia o arquivo de áudio de sua entrevista de campo ou grupo focal (gravado no celular em m4a, mp3 ou wav); o servidor processa a transcrição em português, rotula os interlocutores (`[Pesquisador]`, `[Entrevistado]`), calcula os timestamps e oferece a opção de **Anonimização Ética Automática** (substitui nomes próprios e bairros por pseudônimos ou códigos para cumprir termos do CEP/Comitê de Ética).

**Rota:**
```
POST /api/pago/transcricao-entrevista
  body: { audio_base64: "...", anonimizar: true, chave: "..." }
  resposta: { texto_diarizado: "...", vtt: "...", duracao_min: 52, ms: 14500 }
```

**Custo:** ~R$ 0,35 por hora de áudio em GPU spot.

**Fallback grátis:** O aluno ouve o áudio pausando no celular e digita as falas manualmente no teclado.

**Preço:** R$ 4,90 por hora de áudio transcrito (ou pacote de 5 horas por R$ 14,90).

### 19. Processamento de Questionários Likert & Pesquisas de Opinião (Gestão & Negócios)

**Por que não dá no cliente:** Alunos de Administração, Economia e Marketing frequentemente coletam dados em formulários (Google Forms, SurveyMonkey, Typeform) com escalas Likert (Discordo totalmente ... Concordo totalmente). Transformar a planilha bruta com 200 respostas em médias ponderadas, frequências percentuais relativas e tabelas no padrão oficial de apresentação tabular do IBGE com gráficos de barras divergentes consome dias de manipulação no Excel.

**O que faz:** O estudante faz upload do arquivo `.csv` ou `.xlsx` gerado pelo Google Forms; o servidor processa as colunas, calcula estatísticas descritivas (média, desvio, mediana, percentual de concordância) e gera automaticamente as tabelas formatadas nas regras do IBGE/ABNT e gráficos vetoriais prontos para inserção no capítulo de Resultados.

**Rota:**
```
POST /api/pago/processar-pesquisa
  body: { planilha_base64: "...", chave: "..." }
  resposta: { tabelas: [...], graficos_svg: [...], resumo_estatistico: "...", ms: 1800 }
```

**Custo:** ~R$ 0,05 por planilha processada.

**Fallback grátis:** O estudante calcula porcentagens e formata as tabelas manualmente linha por linha no editor.

**Preço:** R$ 4,90 avulso ou incluso no "Kit Reta Final" e "Pacote TCC Sem Estresse".

### 20. Downsampling de Dados Experimentais Gigantes para Engenharias (LTTB)

**Por que não dá no cliente:** Séries temporais de ensaios mecânicos, vibrações, túnel de vento ou osciloscópios geram arquivos com 100.000 a 1.000.000 de pontos. Tentar plotar essa massa bruta no navegador via JavaScript trava a aba, consome gigabytes de RAM e resulta em PDFs com centenas de megabytes que são rejeitados pelos repositórios universitários.

**O que faz:** Recebe o arquivo pesado (CSV/DAT), executa no servidor o algoritmo LTTB (*Largest Triangle Three Buckets*) otimizado em Rust/C, reduzindo a série temporal para 2.000 ou 3.000 pontos representativos que preservam com precisão matemática todos os picos, vales e transientes visuais, gerando um gráfico leve, ultra nítido e veloz no navegador e no PDF final.

**Rota:**
```
POST /api/pago/dados-engenharia
  body: { dados_csv: "...", max_pontos: 2500, chave: "..." }
  resposta: { dados_otimizados: [...], reducao_pct: 98.4, ms: 850 }
```

**Custo:** ~R$ 0,03 por arquivo.

**Fallback grátis:** O aluno programa um script próprio em Python/MATLAB para filtrar os pontos antes de trazer o arquivo para o editor.

**Preço:** R$ 3,90 avulso ou incluso no "Kit Reta Final" e "Pacote TCC Sem Estresse".

---

## O que **permanece grátis** (catálogo completo)

Tudo o que **roda no navegador** ou **roda no servidor local** permanece
acessível sem chave, sem rede, sem pagamento:

- **Auditor Pré-Banca ABNT Nativo (Grátis, Local e Instantâneo):** Varredura completa da árvore de blocos no navegador sem usar internet. Cruza todas as citações `\cite{...}` com as referências do BibTeX (aponta citações órfãs e obras não citadas no texto conforme a NBR 6023), checa se todas as figuras e tabelas têm título e indicação obrigatória de fonte (*Fonte: do autor* ou citação), valida se os elementos pré-textuais obrigatórios (Capa, Folha de Rosto, Resumo, Abstract, Sumário) estão presentes e alerta sobre inconsistências na hierarquia de seções.
- **Formatação de Referências ABNT Nativa:** Padrão autor-data (NBR 10520), desambiguação de anos (`2026a`, `2026b`), ordenação alfabética e filtro automático de obras citadas.
- Editor completo (todos os blocos)
- Salvamento local em `localStorage` + `projeto.ndjson` no disco
- MathLive (equações)
- Motor Plotly (figuras de equação: 2D, polar, superfície, contorno, EDO, integral, campo vetorial)
- Geração de `.tex` e `.bib`
- Geração de `.zip` com pacote LaTeX completo
- Impressão via `Ctrl+P` (PDF nativo do navegador)
- Tradução de resumo via Transformers.js (Opus-MT pt→en)
- Sala de colaboração WebRTC P2P (até 4 participantes sem TURN)
- Compartilhamento de figura via link (sem hospedagem, link é local do aluno)
- Marcação inline (`**negrito**`, `*itálico*`, `~nota~`, etc.)
- Exportação Markdown, BibTeX puro, JSON do projeto
- Verificação visual (zoom, página lado a lado, revista)
- Temas da bancada
- Toda a persistência local (autosave, undo/redo, memória de página, zoom)

O aluno **escreve o TCC inteiro, do começo ao fim, sem gastar nada** e **sem
precisar estar online**. O servidor monetizado entra como **acelerador**, nunca
como exigência.

---

## Modelo de implementação

### Componentes novos

| Componente | Responsabilidade | Stack |
|---|---|---|
| `servidor/pago/rotas.py` | rotas HTTP das features pagas | mesmo `SimpleHTTPRequestHandler` do `serve.py` |
| `servidor/pago/cota.py` | contadores anônimos por IP+fingerprint | Redis ou SQLite local |
| `servidor/pago/licenca.py` | validação de chave + saldo | SQLite (chave pública Stripe) |
| `servidor/pago/checkout.py` | cria sessão Stripe Checkout + webhook | FastAPI ou Flask à parte |
| `servidor/pago/workers/` | TeX Live, GPU para tradução/OCR | docker-compose com tectonic, Marian, faster-whisper |
| `servidor/pago/sfu/` | mediasoup para salas > 4 | mesmo container ou separado |
| `src/licenca.mjs` | estado da chave no cliente (módulo puro, testável) | ESM |
| `src/ui/licenca-barra.mjs` | chip da barra superior + diálogo | mesmo padrão do `persistencia.mjs` |
| `src/api/pago.mjs` | fetch das rotas `/api/pago/*` com fallback | mesmo padrão do `persistencia.mjs` |

### Fluxo de compra (sem login)

```
1. Aluno clica "Comprar créditos" no chip da barra
   → diálogo mostra pacotes, link para checkout Stripe
2. Stripe Checkout: nome + e-mail + pacote (sem criar conta)
3. Webhook do Stripe → servidor monetizado gera chave aleatória
4. E-mail do aluno: chave + JSON com {chave, pacote, validade}
5. Aluno cola a chave no chip da barra
6. `localStorage` salva em `artbook-licenca-v1`
7. Servidor valida chave + registra fingerprint do primeiro uso
8. Features pagas liberadas no cliente (cota, fallback visível)
```

### Fluxo de uso de feature

```
1. Usuário clica "Traduzir com servidor" (botão tem cliente + servidor)
2. Cliente: `POST /api/pago/traduzir { texto, chave }`
3. Servidor: valida chave → verifica saldo → executa → desconta
4. Resposta: { traducao, ms } ou { erro: "saldo_insuficiente" }
5. Cliente preenche Abstract (igual ao fluxo atual, mas servidor)
6. Fallback "Fazer no cliente" sempre visível no diálogo da ação
```

### Rotas HTTP (esboço)

```
GET  /api/pago/licenca            → saldo, validade, plano ativo
POST /api/pago/checkout           → cria sessão Pix (QRCode) ou Stripe, devolve URL
POST /api/pago/webhook            → confirma pagamento, gera e envia chave
POST /api/pago/originalidade-ia   → varredura BDTD/SciELO + detecção de IA
POST /api/pago/ficha-catalografica→ cálculo Cutter/CDU → caixa catalográfica
POST /api/pago/gerar-slides       → sintetiza TCC em slides (Marp/PPTX/Beamer)
POST /api/pago/jurisprudencia-abnt→ extrai dados de tribunal → citação + ref NBR 6023
POST /api/pago/bio-quimica        → catálogo biomédico e render SMILES IUPAC
POST /api/pago/transcricao-entrevista → Whisper+pyannote pt-BR diarizado + anonimização
POST /api/pago/processar-pesquisa → planilha Forms/Likert → tabelas IBGE/gráficos
POST /api/pago/dados-engenharia   → downsampling LTTB de massas de dados brutas
POST /api/pago/compilar           → compilação em sandbox de PDF final homologado
POST /api/pago/doi-bibtex         → resolve DOI/PubMed/Crossref → BibTeX ABNT
POST /api/pago/img-latex          → OCR de equação matemática → LaTeX
POST /api/pago/imagem-processar   → remover-fundo, vetorizar SVG
POST /api/pago/traduzir           → tradução neural NLLB-200 para Abstract
POST /api/pago/projeto/backup     → upload criptografado com chave do aluno
GET  /api/pago/projeto/historico  → lista revisões do projeto
POST /api/pago/voz/turn           → libera relay TURN para sala quando P2P falha
POST /api/pago/voz/gravar         → inicia gravação de orientação
GET  /api/pago/voz/gravacao       → baixa MP3 + VTT + ata de orientação
```

Todas as rotas aceitam `chave` no body ou header `Authorization: Bearer <chave>`.

### Segurança e privacidade

| Item | Política |
|---|---|
| Conteúdo do livro | nunca persistido no servidor (exceto backup opt-in do aluno, criptografado com passphrase local) |
| Chave de licença | guardada com hash SHA-256 no servidor; chave em claro só no e-mail do pagante e no `localStorage` do aluno |
| IP do aluno | guardado em log por 7 dias para cota-contraté; depois apagado |
| Fingerprint | hash SHA-256 de Canvas+UA+timezone; guardado como `device_fp` (limite flexível de 3 dispositivos) |
| Áudios de pesquisa | processados em memória efêmera e deletados imediatamente após a geração do texto transcrito |
| Logs | rotação diária, sem conteúdo textual, só metadados operacionais (rota, ms, status) |
| SSL | obrigatório (certbot / Caddy com TLS 1.3) |
| Pagamentos | processados via gateway externo (Stripe / Pix Asaas/MercadoPago); dados bancários nunca tocam nosso servidor |

---

## Métricas e limites operacionais

### Custos estimados (cenário 100 transações de alunos ativos/mês)

| Item | Uso mensal estimado | Custo unitário | Custo mensal |
|---|---|---|---|
| Varredura Originalidade & IA | 80 execuções | R$ 0,25 | R$ 20,00 |
| Fichas Catalográficas | 60 gerações | R$ 0,02 | R$ 1,20 |
| Slides de Defesa gerados | 40 gerações | R$ 0,40 | R$ 16,00 |
| Transcrições de Entrevista | 30 horas | R$ 0,35/h | R$ 10,50 |
| Consultas DOI / Jurídicas / Bio | 400 consultas | R$ 0,02 | R$ 8,00 |
| Compilação PDF sandbox homologado | 150 PDFs | R$ 0,20 | R$ 30,00 |
| Downsampling engenharia / Likert | 50 processamentos | R$ 0,04 | R$ 2,00 |
| Backup nuvem (10GB) | 100 alunos × 100MB | R$ 0,001/MB/mês | R$ 10,00 |
| Servidor base (Hetzner CPX21) | 3 vCPU + 4GB RAM | Dedicado Hetzner | R$ 80,00 |
| GPU spot para IA/Transcrição | ~20 horas sob demanda | RunPod / Vultr Spot | R$ 60,00 |
| Taxas de Gateway (Pix + Cartão) | 100 transações mistas | ~2,5% ponderado | R$ 85,00 |
| **Total Custo Operacional** | | | **~R$ 322,70/mês** |

### Receita estimada (mesma base de 100 compras/mês):
- 45 alunos no 🏆 **Kit Reta Final & Aprovação da Banca** (R$ 39,90): R$ 1.795,50
- 15 alunos no **Pacote TCC Sem Estresse - Semestral** (R$ 79,90): R$ 1.198,50
- 35 compras de **Micro-conveniências Pix avulsas** (ticket médio R$ 5,50): R$ 192,50
- 6 orientadores / labs no **Pacote Orientador** (R$ 49,00/mês): R$ 294,00
- **Total Receita Bruta:** **R$ 3.480,50/mês**

**Margem bruta real:** **~90,7%** (Lucro operacional de R$ 3.157,80 sobre R$ 3.480,50 de receita).

### Cota anônima calibrada

A cota grátis anônima permite que o aluno teste o poder do servidor antes de comprar qualquer coisa:

| Recurso | Cota grátis/dia | Custo da cota para o servidor |
|---|---|---|
| Auditoria Pré-Banca ABNT | **Ilimitada (100% nativa local)** | R$ 0,00 (roda no navegador) |
| Consulta DOI / PubMed → BibTeX | 10 consultas | R$ 0,00 (APIs abertas) |
| Parser Jurídico NBR 6023 | 3 consultas | R$ 0,03 |
| Prévia de Originalidade / IA | 1 parágrafo por dia | R$ 0,03 |
| Render de figura técnica / TikZ / Bio | 2 figuras | R$ 0,20 |
| Compilação PDF homologado em sandbox | 2 PDFs | R$ 0,40 |
| Tradução rápida de Abstract | 1 resumo | R$ 0,02 |
| Downsampling de engenharia / Likert | 1 arquivo de teste | R$ 0,03 |
| TURN áudio P2P fallback | 15 min | R$ 0,05 |

Custo máximo de um usuário não-pagante frequente: ~R$ 0,78/dia — perfeitamente sustentável como custo de aquisição (CAC orgânico).

---

## Roadmap de implementação

### Fase 0 — Base de cobrança (1–2 semanas)

- [ ] Módulo `servidor/pago/licenca.py` com SQLite de chaves
- [ ] Módulo `servidor/pago/cota.py` com Redis/SQLite de contadores
- [ ] Rota `POST /api/pago/checkout` (Stripe Checkout, modo pagamento único)
- [ ] Rota `POST /api/pago/webhook` (gera chave, envia e-mail)
- [ ] Rota `GET /api/pago/licenca` (devolve saldo)
- [ ] Módulo `src/licenca.mjs` puro (estado da chave)
- [ ] Módulo `src/ui/licenca-barra.mjs` (chip + diálogo)
- [ ] Módulo `src/api/pago.mjs` (fetch wrapper)
- [ ] `localStorage` em `artbook-licenca-v1`
- [ ] Diálogo de "colar chave" sem fricção

### Fase 1 — Quick wins (2–3 semanas cada)

- [ ] **DOI → BibTeX** (mais simples, Crossref é grátis, alto valor percebido)
- [ ] **Tradução servidor** (substituir Transformers.js 1.3B por chamada API)
- [ ] **Compilação PDF em sandbox** (aproveitar `tectonic` em container)

### Fase 2 — Render pesado (3–4 semanas)

- [ ] **Render TikZ** (sandbox TeX Live, tectonic)
- [ ] **OCR imagem → LaTeX** (PIX2API ou MathPix)
- [ ] **Vetorização de bitmap** (potrace)

### Fase 3 — Mídia (4–8 semanas)

- [ ] **TURN self-hosted** (coturn no mesmo servidor)
- [ ] **SFU para salas > 4** (mediasoup)
- [ ] **Gravação de sala** com transcrição

### Fase 4 — Nuvem e IA (4–6 semanas)

- [ ] **Backup automático criptografado**
- [ ] **Versionamento com diff visual**
- [ ] **Resumo automático (LLM)**

### Fase 5 — Operação

- [ ] Painel de admin (métricas, saldo, suporte a chave perdida)
- [ ] Sistema de suporte por chat (e-mail → resposta em 24h)
- [ ] Política de reembolso (7 dias para pacotes não usados)
- [ ] Terms of Service e Privacy Policy claros

---

## Riscos e mitigações

| Risco | Mitigação |
|---|---|
| Aluno não percebe o valor, nunca compra | chip da barra mostra "R$ 0,30 por chamada — sem fidelidade" sempre que vai usar a rota paga; primeiro uso sempre grátis (1 crédito de boas-vindas) |
| Aluno cola a chave em máquina da biblioteca e perde acesso | fingerprint do primeiro uso avisa ao colar em nova máquina; reset via suporte com confirmação por e-mail |
| Servidor monetizado cai e aluno perde trabalho | fallback client-side em **toda** rota paga; cliente avisa "servidor indisponível, fazendo no cliente" |
| Custo de GPU estoura orçamento | cota anônima agressiva + reserva 20% do orçamento para GPU spot; throttling por chave |
| Stripe muda API | camada de abstração `servidor/pago/checkout.py`; trocar provedor (Pix manual, Mercado Pago) é trocar um arquivo |
| Concorrência abre feature parecida grátis | diferenciação: a versão grátis é boa; a paga é **conveniente** (velocidade, qualidade, batch), não **exclusiva** |
| Professor obriga aluno a comprar | nenhum feature de TCC é pago; só conveniência; orientador pode comprar "Pacote Orientador" e presentear alunos convidados (link de convite) |
| Cobrança de imposto errado (ICMS, ISS) | emissão de nota via Stripe Tax ou parceiro (eNotas, FocusNFe) |

---

## Decisões abertas (a resolver antes da Fase 0)

1. **Hospedagem.** Hetzner (Alemanha, bom custo), OVH (França), ou AWS
   (custo maior, GPU fácil)? Sugestão: Hetzner + spot GPU na Vultr quando
   precisar.
2. **Domínio.** Usar `artbook.dev` ou subdomínio do projeto principal?
3. **Forma jurídica.** MEI para começar (limite R$ 81 mil/ano), ou abrir
   SLU/Simples com contador desde o início se a tração vier rápido.
4. **Preço em moeda.** Real fixo, ou dolar cofre? Para o público-alvo (ITA,
   Unicamp, USP, UFRJ), real fixo é mais palatável; dolar reduz risco
   cambial.
5. **Marca do servidor monetizado.** Mesmo nome do editor ("Artbook Pro") ou
   nome distinto ("Nuwell Pro", "Render.art")?
6. **Política de chave compartilhada.** Aceitar até 3 dispositivos por chave
   (aluno + desktop + notebook) ou 1 apenas?
7. **Cupons para universidades.** Parceiria com ITA/UFRJ/etc para licenciar
   "Pacote TCC" grátis em laboratórios — não é desconto, é parceria.
8. **Open-core ou fechado.** O servidor monetizado é open-source (como o
   editor)? Sim — a vantagem competitiva é a operação, não o código.

---

## Arquivos relevantes da arquitetura atual

### Já implementado (a monetização **preserva**)

- `servidor/serve.py` — Servidor HTTP local anti-cache; base das rotas
  `/api/pago/*`.
- `servidor/projeto_ndjson.py` — Codec do formato `projeto.ndjson`.
- `src/ui/persistencia.mjs` — Padrão de fetch com fallback que o
  `src/api/pago.mjs` deve seguir.
- `src/cola/` — Bridge WebSocket de sinalização; base para `/api/pago/voz/*`.
- `src/math/figuras.js` — Render Plotly que coexiste com render TikZ pago.
- `src/blocks/registry/` — Onde adiciona o tipo "Figura TikZ" se um dia for
  bloco de primeira classe.
- `testes/check.sh` — Onde adiciona testes de cota, licença e webhook.

### A criar (a monetização **acrescenta**)

- `servidor/pago/rotas.py` — Todas as rotas HTTP monetizadas.
- `servidor/pago/cota.py` — Contadores anônimos por fingerprint.
- `servidor/pago/licenca.py` — Validação de chave e saldo.
- `servidor/pago/checkout.py` — Integração Stripe (ou Pix manual).
- `servidor/pago/workers/` — Containers TeX Live, GPU para tradução/OCR.
- `servidor/pago/sfu/` — mediasoup para salas grandes.
- `servidor/pago/testar.py` — Testes das rotas pagas (mock Stripe).
- `src/licenca.mjs` — Estado da chave no cliente.
- `src/licenca.test.mjs` — Testes do estado.
- `src/ui/licenca-barra.mjs` — Chip da barra + diálogo.
- `src/ui/licenca-barra.test.mjs` — Testes da UI.
- `src/api/pago.mjs` — Fetch wrapper das rotas pagas.
- `src/api/pago.test.mjs` — Testes do wrapper.
- `docs/STRIPE-INTEGRACAO.md` — Detalhes da integração Stripe.
- `docs/PRIVACY-POLICY.md` — Política de privacidade pública.

---

> **Nota de abertura:** O servidor local (`./web/abrir.sh`) **continua sendo
> a entrega principal e 100% gratuita** — abre em 1s, roda offline, salva
> em disco local, gera `.tex` final. O servidor monetizado é **uma camada
> opcional por cima**, hospedada, com identidade de cobrança separada do
> projeto. O aluno que não quiser nada disso escreve o trabalho inteiro,
> imprimindo pelo navegador e compilando o `.tex` no Overleaf manualmente —
> como faz hoje.

---

## Apêndice A — Pesquisa de mercado (out/2026)

Dez subagentes de pesquisa consultaram páginas de preço oficiais e fontes
secundárias em paralelo (out/2026, USD ≈ R$ 5,50). Foram identificados
**48 ideias concretas** com cifras de custo e preço sugerido nosso. Este
apêndice resume o que sobreviveu ao filtro "margem saudável + dor real do
aluno brasileiro + diferencial defensável".

### A.1 Resumo executivo da pesquisa

| Ângulo | Concorrente direto | Diferencial nosso | Margem estimada |
|---|---|---|---|
| IA/LLM acadêmico | Grammarly R$165/mês, ChatGPT Plus R$110/mês | Contexto do TCC em tempo real (RAG sobre `projeto.ndjson`) | ~90% |
| Figuras científicas | BioRender US$35/mês, Mind the Graph US$23/mês | Banco CC0/CC-BY em pt-BR + composição ABNT | ~92% |
| Plágio/originalidade | Turnitin US$125/doc, Plagius Pro R$95/ano | BDTD+SciELO parcial a R$9,90/TCC | ~98% |
| Citação/referência | Paperpile, Zotero US$20/ano | Normalização ABNT NBR-6023 + fusão multi-base aberta | ~93% |
| OCR matemático | Mathpix US$0,002/img, Wolfram R$228/ano | Pix2Text self-hosted + LaTeX-OCR WASM grátis | ~84% |
| Tradução acadêmica | DeepL Pro, Editage R$0,45-0,85/palavra humana | Pacote híbrido IA rápida + repasse humano opcional | ~70% |
| Transcrição | Otter, Rev US$0,30/min | Whisper+pyannote pt-BR com diarização a R$0,03/min | ~84% |
| LaTeX cloud | Overleaf R$45-150/mês | Compilação incremental com cache 200ms + templates BR | ~93% |
| Backup/sync | Google Drive, Dropbox R$20-60/mês | Zero-knowledge real + link público read-only | ~90% |
| Validação ABNT | Mettzer R$19-39/mês, FastFormat | Auditoria Pré-Banca nativa 100% grátis no cliente (diferencial matador) | Grátis nativo |

### A.2 Top 12 ideias por impacto e margem

Filtradas por **custo baixo + dor real do aluno + diferencial BR**:

| # | Ideia | Ângulo | Preço sugerido (R$) | Custo nosso (R$/uso) | Margem |
|---|---|---|---|---|---|
| 1 | **Auditoria Pré-Banca ABNT Nativa** (NBR 14724+6023+10520) | ABNT | **Grátis (Nativo)** | **R$ 0,00 (cliente)** | — (Fidelização/CAC) |
| 2 | **Ficha Catalográfica Oficial** (AACR2 / Código Cutter) | Biblioteca | 4,90 | 0,02 | 99% |
| 3 | **Orientador IA** (feedback estruturado por capítulo, contexto longo) | LLM | 4,90 | 0,40 | 92% |
| 4 | **Detector de IA no TCC** (ChatGPT/Gemini/Claude) | Plágio | 9,90 (TCC) | 0,10 | 99% |
| 5 | **Resolver DOI/URL → BibTeX ABNT** (Crossref+SciELO+OpenAlex) | Citação | 0,30 | 0,02 | 93% |
| 6 | **Catálogo Ilustra TCC** (biblioteca 800-1500 ícones SVG CC0/BR) | Figuras | 1,20 | 0,10 | 92% |
| 7 | **OCR manuscrito escaneado** (foto de caderno → LaTeX) | OCR | 1,20 | 0,04 | 97% |
| 8 | **Transcrição de orientação** (Whisper+pyannote diarização) | Transcrição | 1,90/h | 0,30/h | 84% |
| 9 | **Sugerir revisores** (OpenAlex grafo de coautoria+cocitação) | Citação | 1,90 | 0,05 | 97% |
| 10 | **Detector BDTD/SciELO** (checagem contra ~500k teses BR) | Plágio | 9,90 (TCC) | 0,15 | 98% |
| 11 | **Templates prontos USP/ITA/UFRJ/UFMG** (`.cls`+capa validados) | LaTeX | 1,90 | 0,15 | 92% |
| 12 | **Link público read-only assinado** (orientador ler sem login) | Backup | 3,00/mês | 0,01 | 99% |

### A.3 Concorrentes validados e lições de preço

**Subagente de figuras científicas (out/2026):**
- BioRender Acadêmico US$35/mês (free sem direito de publicação); Lab US$99/mês; Indústria US$95/mês.
- Mind the Graph Researcher ~US$23/mês anual (com bundle Paperpal Prime).
- GraphPad Prism acadêmico ~US$250/ano student, US$800 perpetual.
- Servier Medical Art, BioIcons, SciDraw: grátis (CC-BY/CC0) — cobrem ~70% das figuras biomédicas.

**Subagente de OCR matemático:**
- Mathpix API: US$0,002/imagem (text), US$0,005/página PDF. Custo nosso com markup 1×: R$0,012/img.
- Wolfram Alpha Pro: R$228/ano (R$19/mês) ou R$372/ano (R$31/mês) — repasse integral.
- Pix2Text (MIT, 3.3k stars, breezedeus): self-hosted em container com 4GB VRAM, ~R$0,001/img.
- LaTeX-OCR/pix2tex (MIT, 16.6k stars, lukas-blecher): WASM no cliente, qualidade aceitável para impresso.

**Subagente de plágio:**
- Plagius Pro12 US$15,90/12 meses (~R$95); Basic US$6,90/30d; Pro24 US$22,90/24mo.
- iThenticate US$125 (25k palavras) ou US$300 (75k palavras).
- Quetext US$14,99/mês (100k palavras).
- CopySpider: grátis + Apoiador Apoia.se.
- BDTD (Oasisbr/IBICT) e SciELO: abertas (~5GB snapshot mensal).

**Subagente de LaTeX cloud:**
- Overleaf Standard R$45/mês (10 colaboradores, history, track-changes).
- Overleaf Premium R$150/mês (+ AI, mais compile time, git sync).
- Papeeria Delta R$25/mês (auto-compile, priority queue).
- CoCalc R$35/mês + uso de CPU.
- GitHub Actions + TebX Live: grátis (2.000 min/mês free).
- Self-hosted `tectonic` (Docker): R$0,20/PDF em Hetzner CPX21.

**Subagente de tradução:**
- DeepL Pro API: €4,99-29,75/mês + €2,20/1M code-points (~R$0,026/1k chars).
- Google Cloud Translation v3: US$20/1M chars (~R$0,12/1k chars).
- Editage Tradução Acadêmica: R$0,45-0,85/palavra humana.
- Enago/Ulatus Nível 5 científica: R$0,40-0,65/palavra humana.

**Subagente de transcrição:**
- Deepgram Nova-3: US$0,26/h (~R$1,43/h).
- OpenAI gpt-4o-transcribe: US$0,36/h (~R$1,98/h).
- AWS Transcribe pt-BR: US$0,024/min (~R$7,90/h, cobra por canal).
- faster-whisper large-v3 self-hosted: R$0,30/h CPU ou R$0,08/h GPU spot.

**Subagente de citação:**
- Zotero Storage US$20-120/ano (2GB-6GB).
- Paperpile anual com −50% acadêmico; sem API pública.
- Litmaps US$10/mês acadêmico; ResearchRabbit US$10/mês RR+.
- Sciwheel Premium US$6,99/mês (com API pública).
- Crossref, OpenAlex, DataCite, PubMed E-utilities: 100% abertas.

**Subagente de backup/sync:**
- Google One 200GB R$20/mês; Dropbox Plus 2TB R$60/mês; OneDrive 1TB R$50/mês.
- Proton Drive 200GB R$15/mês (E2EE); Sync.com 2TB R$15/mês (zero-knowledge); Tresorit 200GB R$62/mês (E2EE).
- Obsidian Sync Plus US$8/mês 10GB (E2EE).

**Subagente de validação ABNT:**
- Mettzer Acadêmico R$19-39/mês (CNPJ Florianópolis-SC 20.874.116/0001-67).
- FastFormat freemium + assinatura (Recife-PE, 8000+ modelos).
- Plagius Pro12 US$15,90/ano.
- `abntex2` CTAN LPPL 1.3 v1.9.7 (grátis, base ABNT NBR 14724+6023).

### A.4 Conflitos e oportunidades únicas

| Conflito (mercado atual) | Oportunidade nossa |
|---|---|
| Overleaf não fala ABNT | nossa validação NBR + auditoria pré-entrega nativa gratuita |
| Mettzer cobra R$19-39/mês por validação de regras | entregamos a Auditoria ABNT 100% grátis no navegador, destruindo o paywall deles |
| Mathpix pago por imagem (US$0,002) | tier grátis LaTeX-OCR + tier premium Mathpix |
| Rev/Otter não suportam bem pt-BR | Whisper+pyannote pt-BR nativo com diarização |
| Turnitin proibitivo (R$625/doc) | BDTD/SciELO público a R$9,90/TCC |
| Overleaf compila lento (15-30s) | tectonic com cache 200ms |
| Editage tradução R$0,45-0,85/palavra humana | DeepL API R$0,15/1k chars automatizada |
| Paperpile/Litmaps sem API pública | OpenAlex self-hosted, mesma qualidade |
| Dropbox/Google sem E2EE | criptografia zero-knowledge + passphrase local |

### A.5 Estrutura de Pacotes Validada: Reta Final vs. TCC Sem Estresse

A pesquisa de mercado e o diagnóstico comportamental confirmam que o modelo de faturamento deve apoiar-se em **duas âncoras principais**:

#### 1. 🏆 O Carro-Chefe de Conversão: "Kit Reta Final & Aprovação da Banca" (R$ 39,90 / 30 dias)
Focado no aluno nos últimos 30 a 45 dias antes da defesa. O momento de estresse máximo:

| Benefício incluso no Kit Reta Final | Valor avulso | Incluso |
|---|---|---|
| Gerador de Ficha Catalográfica Oficial (AACR2 / Código Cutter) | R$ 4,90 | Sim |
| Gerador Automático de Slides da Defesa (Marp / PPTX / Beamer) | R$ 9,90 | Sim |
| Compilações de PDF final homologado em sandbox | R$ 6,00 (10×) | Sim |
| Verificação de Originalidade Externa & Detector de IA (BDTD/SciELO) | R$ 9,90 | Sim |
| Parser Jurídico NBR 6023 / Resolução de Metadados (DOI/PubMed) | R$ 4,90 | Sim (30 consultas) |
| Exportação do Pacote de Submissão Homologado (PDF/A + Bookmarks) | R$ 4,90 | Sim |
| **Valor percebido total** | **~R$ 40,50** | **R$ 39,90 via Pix** |

*(Nota: A Auditoria Pré-Banca ABNT estrutural é comodidade padrão, 100% nativa e gratuita para todos os alunos no navegador).*

*Percepção do aluno:* Segurança absoluta e economia de pelo menos 20 horas de trabalho manual por menos de R$ 40 pagos de uma vez só via Pix.

#### 2. O Pacote Semestral: "TCC Sem Estresse" (R$ 79,90 / 6 meses)
Para alunos que iniciam o trabalho ou estão no meio do semestre:

| Benefício incluso no Pacote Semestral | Valor avulso | Incluso |
|---|---|---|
| Ficha Catalográfica oficial + Slides da Defesa ilimitados | R$ 14,80 | Sim |
| Verificação de Originalidade e Detector de IA contínuos | R$ 19,80 | Sim |
| Backup em nuvem com versionamento criptografado (6 meses) | R$ 18,00 | Sim |
| Transcrição diarizada de entrevistas (até 5 horas de áudio) | R$ 24,50 | Sim |
| Catálogo de Ilustrações Técnicas / Biomédicas / SMILES | R$ 24,00 | Sim |
| Downsampling de dados pesados de engenharia / Likert | R$ 15,60 | Sim |
| Orientador IA estruturado por capítulo | R$ 14,70 | Sim |
| **Valor percebido total** | **~R$ 131,40** | **R$ 79,90 via Pix/Cartão** |

**Percepção do aluno:** Mais de 45% de desconto agregado para ter um copiloto completo durante todo o TCC.
**Margem da operação:** ~88% a 92% sobre os custos de infraestrutura e workers.

### A.6 Roadmap recalibrado pela pesquisa

**Fase 1 — Quick wins (4–6 semanas):** três itens de altíssimo valor,
custo marginal próximo de zero, não exigem GPU:
1. Resolver DOI/URL → BibTeX ABNT (R$ 0,30) — Crossref é grátis, ABNT agrega
2. Compilação LaTeX com cache (R$ 0,45) — `tectonic` em Docker, 3-6s warm
3. Templates USP/ITA/UFRJ/UFMG (R$ 1,90) — só curadoria + `.cls` validados

**Fase 2 — Maior impacto (6–10 semanas):** três itens que exigem GPU/LLM,
mas entregam o pacote "TCC Completo" competitivo:
4. Orientador IA por capítulo (R$ 4,90) — Llama 70B self-hosted ou Sonnet API
5. Detector de IA no TCC (R$ 9,90) — modelo dedicado
6. Ficha Catalográfica Oficial Cutter (R$ 4,90) — base FGV/CBI e diagramação AACR2 em container

**Fase 3 — Mídia e voz (8–12 semanas):** já previstos no PLANO-MONETIZACAO.md
original (TURN, SFU, gravação).

**Fase 4 — Nuvem e IA avançada (10–14 semanas):**
backup criptografado, OCR manuscrito, transcrição Whisper+pyannote.

### A.7 Riscos descobertos pela pesquisa

- **Páginas de preço bloqueadas por Cloudflare** em ChatGPT, Claude, Overleaf,
  Dropbox, Microsoft. Preços confirmados via JSON-LD estruturado ou fontes
  secundárias — pode haver diferença entre preço público e institucional.
- **iThenticate R$625/doc** é proibitivo para aluno individual. Nossa oferta
  BDTD/SciELO parcial a R$9,90 é a **única opção real** no Brasil.
- **Scopus/WoS/IEEE Xplore exigem chave institucional (R$1k-10k/ano)** —
  repasse direto ao aluno não escala; melhor ficar em Crossref/OpenAlex
  e oferecer Scopus como upsell pontual só para universidades parceiras.
- **Plagius BR (CNPJ Porto Alegre, 16 anos)** é o player desktop; oferta web
  nossa se posiciona como conveniência integrada ao editor.
- **AWS Transcribe cobra por canal** — reunião com 5 gravações = 5× preço/h.
  Implementar normalização para mono único no upload.
- **GitHub Actions + TeX Live é referência de preço zero** para compilação
  LaTeX. Qualquer feature paga precisa justificar velocidade mensurável,
  normalização ou templates BR.
- **Pix2Text/LaTeX-OCR quebram dependência de Mathpix** para o tier
  intermediário, mas Mathpix continua imbatível em manuscrito pt-BR premium.
- **APIs abertas (Crossref, OpenAlex, PubMed, SciELO)** cobrem 90% do que
  serviços pagos de citação fazem — nosso valor agregado é normalização
  ABNT NBR-6023 + fusão multi-base. Margem bruta ~95%.
- **Whisper open-source (MIT) zera custo de licença** em transcrição —
  `faster-whisper` em CPU sai R$0,30/h. Margem 84% cobrando R$1,90/h.

### A.8 Ações imediatas sugeridas

1. **Validar 3 preços externos** antes do go-live (Mettzer, FastFormat,
   Plagius Pro12) lendo páginas de preço direto — pesquisa não conseguiu
   ler todas por JS-rendered.
2. **Provar `tectonic` em Docker** com cache de pacotes Dataverse (Fase 1
   item 2). Hetzner CPX21 (R$80/mês) aguenta ~10 alunos simultâneos.
3. **Testar `faster-whisper` large-v3 em CPU** com 1h de áudio pt-BR
   acadêmico — confirmar throughput antes de comprometer a 60 min.

---

## Apêndice B — Estudo de Viabilidade: Modelo de IA Próprio (RTX 4090 Homelab / Fine-Tuning) vs. APIs Comerciais

Este apêndice documenta a análise técnica, financeira e de infraestrutura sobre a hipótese de **adquirir uma GPU topo de linha (NVIDIA GeForce RTX 4090 de 24GB VRAM)**, realizar **fine-tuning** de um modelo aberto (Llama 3.1 8B ou Qwen 2.5 7B/14B) e hospedar a inferência em casa (homelab) conectada ao backend via túnel seguro (Cloudflare Tunnels / WireGuard), comparando com o consumo sob demanda de APIs comerciais por token (Gemini 1.5 Flash, Claude Haiku, GPT-4o-mini).

---

### B.1 Estimativa de Custos Financeiros (CapEx e OpEx)

#### 1. Investimento Inicial em Hardware (CapEx — Pagamento Único)
Manter uma máquina rodando inferência de IA 24 horas por dia com estabilidade comercial exige componentes de alta qualidade:

| Componente | Especificação Mínima Recomendada | Custo Estimado (Brasil, 2026) |
|---|---|---|
| **GPU** | NVIDIA GeForce RTX 4090 (24GB GDDR6X) | R$ 13.500 – R$ 15.500 |
| **Fonte de Alimentação** | 1000W a 1200W (Certificação 80 Plus Gold ou Platinum) | R$ 1.200 – R$ 1.800 |
| **Placa-mãe + CPU** | Ryzen 7 7700X / Core i7 + Placa-mãe PCIe 4.0/5.0 x16 robusta | R$ 3.000 – R$ 4.000 |
| **Memória RAM** | 64GB DDR5 (necessário para offload e pré-processamento de datasets) | R$ 1.200 – R$ 1.600 |
| **Armazenamento** | 2TB SSD NVMe Gen4 (leitura 7.000 MB/s para carregamento rápido dos pesos) | R$ 800 – R$ 1.100 |
| **Gabinete & Refrigeração** | Gabinete mesh amplo + Water Cooler 360mm (dissipação de ~450W contínuos) | R$ 1.000 – R$ 1.500 |
| **Nobreak Senoidal Online** | Mínimo 1500VA a 2000VA (proteção contra picos, quedas e corrupção de pesos) | R$ 1.800 – R$ 2.500 |
| **Total Investimento Inicial (CapEx)** | | **~R$ 22.500 a R$ 27.000** |

#### 2. Custo Operacional Mensal (OpEx — Contínuo)
Mesmo eliminando a fatura de nuvem, a operação física em residência gera despesas mensais diretas:

* **Energia Elétrica (TDP em carga contínua):**
  * A RTX 4090 tem TDP de 450W; o sistema completo puxa de 550W a 600W sob processamento e ~80W em repouso (*idle*).
  * Em um cenário moderado de uso contínuo (~300W médios diários):
    $$\text{Consumo} = 0,30\text{ kW} \times 24\text{h} \times 30\text{ dias} \approx 216\text{ kWh/mês}$$
  * Aplicando a tarifa média de energia elétrica residencial no Brasil com tributos e bandeiras tarifárias (~R$ 0,95 a R$ 1,15/kWh):
    $$\text{Custo de Energia} \approx \mathbf{R\$\ 205\text{ a }R\$\ 250\text{ por mês}}$$
* **Conexão e Túnel de Rede:**
  * O uso de ngrok comercial custa cerca de US$ 10 a US$ 20/mês. Alternativa superior de custo zero é o **Cloudflare Tunnels** (gratuito) ou uma VPS intermediária na Hetzner (R$ 30/mês) roteando tráfego via **WireGuard/Tailscale**.
  * Custo de túnel e DNS: **R$ 0 a R$ 40/mês**.
* **Total Custo Mensal Fixado (OpEx):** **~R$ 240 a R$ 300 / mês**.

---

### B.2 Capacidade de Atendimento e Throughput (Quantos alunos atende?)

Para operação em produção, utiliza-se um motor de inferência moderno com *PagedAttention* (como **vLLM** ou **SGLang**):

#### 1. Alocação de Memória VRAM (24GB)
* **Modelo Base com Fine-Tuning:** Llama 3.1 8B Instruct ou Qwen 2.5 7B.
* **Tamanho com quantização 4-bit (AWQ / GPTQ):** Os pesos ocupam **apenas ~5.5 GB de VRAM**.
* **Espaço livre para KV Cache (Contexto):** Sobram **~18.5 GB de VRAM** dedicados exclusivamente à memória de contexto dos alunos.

#### 2. O Desafio do Contexto Longo (TCC Completo)
* Uma monografia de 70 páginas contém cerca de **35.000 tokens**.
* Alocar o cache de atenção para 35.000 tokens de entrada consome cerca de **3.5 GB a 4.0 GB de VRAM por requisição concorrente**.
* **Capacidade de Concorrência Simultânea (no mesmo segundo):**
  * A RTX 4090 consegue processar simultaneamente **4 a 5 requisições de TCCs completos no mesmo instante**.
  * Quando um 6º aluno envia uma solicitação no mesmo segundo, o vLLM a gerencia em uma fila de espera ordenada em milissegundos sem causar estouro de memória (*Out-of-Memory / OOM*).

#### 3. Latência e Velocidade por Tarefa (Ex: Gerar 20 Slides de Defesa)
* **Tempo de Leitura (Prefill de 35.000 tokens):** A 4090 processa ~3.500 tokens/s $\rightarrow$ **~10 segundos** para digerir a monografia inteira.
* **Tempo de Escrita (Geração de 2.000 tokens em Marp/PPTX):** A 4090 gera a ~70 tokens/s $\rightarrow$ **~28 segundos**.
* **Tempo Total de Espera por Aluno:** **~38 a 45 segundos**.

#### 4. Volume Mensal de Alunos Suportado
* **Capacidade teórica máxima contínua:** 1 geração a cada 40 segundos = **90 TCCs completos por hora** (> 2.000 TCCs por dia).
* **Em uso real universitário (com picos das 14h às 23h):**
  * Como cada aluno gera slides ou pareceres de capítulo 2 a 3 vezes no ciclo final, essa máquina suporta com ampla margem:
    $$\mathbf{1.000\text{ a }3.000\text{ alunos ativos pagantes no mês}}$$

---

### B.3 Comparativo Econômico: RTX 4090 Homelab vs. APIs Comerciais

Tomando como base um volume saudável de **1.000 alunos ativos no mês** gerando cerca de 3.000 tarefas de síntese de contexto longo:

| Dimensão | Opção A: APIs Comerciais (Gemini Flash / Claude Haiku) | Opção B: Homelab RTX 4090 (24GB) |
|---|---|---|
| **Investimento Inicial (Hardware)** | **R$ 0,00** | R$ 24.500,00 |
| **Custo de Energia Elétrica / Mês** | **R$ 0,00** | ~R$ 240,00 |
| **Custo de Tokens / Mês** | ~R$ 60,00 (3.000 chamadas × R$ 0,02) | R$ 0,00 |
| **Custo Total no 1º Ano** | **~R$ 720,00** | **~R$ 27.380,00** |
| **Custo Total no 2º Ano** | **~R$ 720,00** | **~R$ 2.880,00** (apenas eletricidade) |
| **Tempo de Setup** | 1 hora (gerar API Key) | 2 a 3 semanas (montagem, CUDA, vLLM, fine-tuning) |
| **Manutenção e Risco** | Zero (SLA 99.9% de Big Tech) | Queda de internet de casa, calor, poeira, driver |

> **Conclusão Matemática de Ponto de Equilíbrio (Break-Even):**
> Apenas a **conta de luz mensal** da RTX 4090 em casa (~R$ 240/mês) é **4 vezes superior à despesa inteira de tokens da API comercial** (~R$ 60/mês) para 1.000 alunos. O ponto de equilíbrio puramente financeiro só ocorreria a partir de **50.000 TCCs completos analisados por mês**.

---

### B.4 Vantagens Estratégicas Não-Financeiras da 4090

Apesar da desvantagem no custo direto para volumes baixos/médios, ter hardware próprio oferece diferenciais competitivos reais:

1. **Privacidade e Soberania Total dos Dados:**
   * Garantia contratual de que o trabalho de conclusão de curso nunca sairá da infraestrutura do software.
   * Argumento de vendas imbatível para alunos e laboratórios que produzem **patentes industriais, pesquisas médicas com dados sigilosos ou projetos de engenharia militar/aeroespacial** (ITA, IME, Embraer).
2. **Fine-Tuning de Hiper-Especialização:**
   * Treinar o modelo com pares de treinamento de alta qualidade (TCCs brasileiros nota 10 + slides padrão Marp impecáveis) elimina alucinações e garante formatação perfeita na primeira tentativa.
3. **Independência de Políticas de Big Techs:**
   * Proteção contra bloqueios de conta, aumentos unilaterais de tarifas ou novas restrições de moderação de conteúdo acadêmico.
4. **Valor Residual do Ativo:**
   * A RTX 4090 mantém elevado valor de revenda no mercado secundário ou pode ser reaproveitada para outros produtos e pesquisas.

---

### B.5 Diretriz Estratégica do Projeto

* **Fase 1 (Validação & Go-to-Market):** Utilizar APIs comerciais por token (Gemini 1.5 Flash / Claude 3.5 Haiku). O custo de R$ 0,02 por TCC garante margem bruta de 99,8% com risco e investimento inicial zero.
* **Fase 2 (Diferenciação Premium / Homelab):** Se o hardware for adquirido pelo desenvolvedor, integrá-lo via vLLM + Cloudflare Tunnels como um **tier especializado opcional** ("Modo Privacidade Máxima / Pesquisa Sigilosa"), posicionando a infraestrutura proprietária como diferencial de alta segurança.

---

### B.6 O "Cenário de Ouro": Treino Gratuito na Universidade + Inferência Serverless LoRA

Se o desenvolvedor possui acesso a clusters de GPUs na instituição de ensino (ex: A100/H100 acadêmicas via SLURM):

#### 1. A Divisão de Papéis (Pesquisa vs. Produção Comercial)
* **No Cluster da Universidade (Treino / Batch — Custo R$ 0,00):**
  * Clusters universitários são ideais para rodar rotinas de fine-tuning pesadas (LoRA / QLoRA) e geração de datasets sintéticos.
  * Não servem para inferência web ao vivo porque possuem filas de agendamento (SLURM), não oferecem IPs públicos estáticos, sofrem preempção e violam as políticas de uso comercial de recursos públicos.
  * O produto gerado no cluster universitário é apenas um **adaptador LoRA leve (um arquivo de 50MB a 250MB)**.

#### 2. Onde Servir o Adaptador em Produção Comercial?
Em vez de alugar uma GPU no Vast.ai 24/7 (~R$ 1.300/mês) ou pagar luz em casa (~R$ 240/mês), a melhor arquitetura de engenharia de software é o **Serverless Multi-LoRA (Fireworks.ai, Together.ai, OpenPipe ou RunPod Serverless)**:

* **Como Funciona:**
  1. O desenvolvedor sobe o arquivo LoRA treinado na universidade para a plataforma.
  2. O provedor mantém o modelo base (Llama 3.1 8B ou Qwen 2.5) aquecido na VRAM compartilhada e acopla o seu adaptador dinamicamente na hora da requisição (usando algoritmos S-LoRA ou Punica).
  3. **Cobrança:** Estritamente **por token consumido**, sem pagar nada por máquinas ligadas no vazio.
* **Custos Reais Deste Modelo:**
  * Custo fixo mensal: **R$ 0,00**.
  * Custo de treino: **R$ 0,00** (feito no cluster acadêmico).
  * Custo por TCC completo analisado: **~US$ 0,006 (cerca de R$ 0,03)**.
  * Fatura para 1.000 alunos no mês: **~R$ 90,00**.
  * Uptime e SLA: **99.9% em datacenter Tier 4**.

Esta combinação entrega o melhor dos dois mundos: **inteligência hiper-especializada própria (com seu fine-tuning)** e **custo zero de servidor ocioso**, eliminando qualquer necessidade de gerenciar máquinas caseiras ou pagar instâncias no Vast.ai.

---

## Apêndice C — Estudo de Viabilidade Econômica: Modelo a R$ 4,90/mês com DeepSeek Flash

Este apêndice documenta a viabilidade financeira e a modelagem de *unit economics* para a oferta de um **Passe Mensal de R$ 4,90** (ou R$ 5,00) utilizando a API do **DeepSeek Flash / V3** para análise e geração sobre TCCs de até 100 páginas.

---

### C.1 A Tese de Produto: O Preço Psicológico de Cantina

O valor de **R$ 4,90 por mês** (pago via Pix sem assinatura recorrente obrigatória) ataca diretamente a principal barreira de adoção do universitário brasileiro:
1. **Fricção Financeira Zero:** R$ 4,90 é menos que um café ou salgado na cantina da faculdade. Qualquer estudante tem esse saldo no banco digital (Nubank, Inter, PicPay).
2. **Destruição Competitiva:** O mercado cobra entre R$ 19,00 e R$ 45,00/mês (Mettzer, FastFormat, Overleaf). Oferecer a plataforma completa com comodidades de IA por R$ 4,90 elimina a concorrência por preço.
3. **Alto Volume Orgânico:** Alunos indicam para colegas de turma sem medo de estarem recomendando algo caro ou com fidelidade abusiva.

---

### C.2 Dimensionamento de Tokens: O TCC de 100 Páginas

Em conformidade com a norma ABNT NBR 14724 (margens 3/3/2/2 cm, corpo 12, entrelinha 1.5):
* Uma página com texto corrido denso comporta entre **350 e 450 palavras**.
* Um TCC de 100 páginas divide-se tipicamente em:
  * ~10 páginas pré-textuais (capa, folha de rosto, dedicatória, resumos, sumário, listas).
  * ~25 páginas com tabelas, figuras, gráficos, pranchas e equações.
  * ~65 páginas de texto discursivo contínuo.
* **Volume médio de palavras:** **~38.000 a 42.000 palavras** em português.
* **Tokens no Tokenizer DeepSeek (BPE 128k):** A proporção em português acadêmico é de **~1,35 a 1,4 tokens por palavra**.
* **Contexto Completo da Monografia de 100 páginas:** **~55.000 a 60.000 tokens**.

---

### C.3 Matriz de Custos por Cenário de Uso com DeepSeek Flash

Tabela oficial de preços da API DeepSeek (referência out/2026):
* **Entrada (Cache Miss):** US$ 0,14 por 1M tokens (~R$ 0,78 / 1M)
* **Entrada (Cache Hit - Prompt Caching):** US$ 0,014 por 1M tokens (~R$ 0,08 / 1M — **90% de desconto**)
* **Saída (Tokens gerados):** US$ 0,28 por 1M tokens (~R$ 1,57 / 1M)

#### Custo unitário por tipo de comodidade no editor:

| Cenário de Uso no Editor | Tokens Entrada | Tokens Saída | Custo em Dólar (USD) | Custo em Reais (BRL) |
|---|---|---|---|---|
| **1. Gerador de Slides da Defesa (20 slides Marp)**<br>*Lê o TCC inteiro de 100p e sintetiza a apresentação.* | 57.000 | 2.500 | US$ 0,0086 | **R$ 0,049** *(menos de 5 centavos)* |
| **2. Parecer de Orientador IA por Capítulo**<br>*Analisa um capítulo denso de 15p apontando coerência e falhas.* | 11.000 | 1.500 | US$ 0,0019 | **R$ 0,011** *(cerca de 1 centavo)* |
| **3. Auditoria de Coerência Global ("Fio Condutor")**<br>*Cruza Objetivos da Introdução com Resultados e Conclusão.* | 25.000 | 2.000 | US$ 0,0040 | **R$ 0,022** *(dois centavos)* |
| **4. Abstract em Inglês Acadêmico (Nível Artigo)**<br>*Lê Resumo e Introdução e traduz com vocabulário técnico.* | 4.500 | 450 | US$ 0,0007 | **R$ 0,004** *(menos de meio centavo)* |
| **5. Análise Temática de Entrevistas (Pesquisa)**<br>*Lê 3 entrevistas de campo e categoriza eixos temáticos.* | 27.000 | 2.500 | US$ 0,0045 | **R$ 0,025** *(dois centavos e meio)* |

---

### C.4 Unit Economics por Aluno Ativo (Margem Líquida Real)

Considerando o comportamento de um aluno **intensivo** no mês da entrega do trabalho:
* **Geração de Slides:** 2 execuções completas (R$ 0,10)
* **Pareceres de Capítulos:** 5 pareceres ao longo do mês (R$ 0,055)
* **Ajustes e Abstract:** 3 chamadas (R$ 0,03)
* **Total em IA por aluno/mês:** **~R$ 0,18 a R$ 0,22**

#### Estrutura de Custos Diretos Rateados (Mensal por Aluno):
1. **Tokens de IA (DeepSeek Flash):** R$ 0,20
2. **Servidor Base (Hetzner CPX21 - 500 alunos ativos):** R$ 0,16
3. **Backup Criptografado (100MB em S3/R2):** R$ 0,01
4. **Taxa de Gateway Pix (Mercado Pago a 0,99%):** R$ 0,05
5. **Custo Total Direto por Aluno:** **~R$ 0,42 a R$ 0,55 / mês**

#### Demonstração de Resultado:
$$\text{Receita Bruta (Pix): } \mathbf{R\$\ 4,90}$$
$$\text{Custo Direto Total: } \mathbf{-R\$\ 0,55}$$
$$\text{LUCRO LÍQUIDO: } \mathbf{R\$\ 4,35\text{ por aluno (Margem Líquida de 88,7\%)}}$$

---

### C.5 Diretrizes de Blindagem Operacional

Para garantir que o plano de R$ 4,90 preserve margem superior a 85%:

1. **Gateway com Tarifa Percentual:**
   * Evitar gateways com taxa fixa em reais (ex: taxa fixa de R$ 0,99 comeria 20% do faturamento).
   * Utilizar **Mercado Pago**, **Asaas** ou **EFI (Gerencianet)** com taxa percentual negociada em Pix (0,99% = R$ 0,05 por venda).
2. **Política de Uso Justo (Fair Use Policy):**
   * Limite de segurança de **10 gerações de slides completas** e **30 pareceres de IA por mês**.
   * Mesmo se o aluno esgotar 100% da cota mensal, seu custo em tokens para o sistema é de no máximo R$ 0,60, mantendo a operação lucrativa.
3. **Oferta Dual (Mensal vs. Semestral):**
   * **Passe Mensal:** R$ 4,90 / 30 dias (Pix sem renovação automática para evitar chargeback).
   * **Passe Semestral TCC Completo:** R$ 24,90 por 6 meses (garante receita antecipada de R$ 25 com custo de entrega de ~R$ 2,50).

---

### C.6 Telemetria e Validação Local via DeepSeek Harness

O ambiente local do desenvolvedor em `/home/nuwell/Documents/tests/deepseek` já possui o **DeepSeek Harness (`dsh`)** integrado e validado.
Para auditar o consumo real de tokens de qualquer prompt ou arquivo de teste diretamente no terminal:

```bash
# Execução one-shot headless via CLI
/home/nuwell/Documents/tests/deepseek/iniciar-dsh.sh -f "Analise a estrutura deste TCC: [conteúdo]"

# Leitura da telemetria de tokens reais gravados na sessão zstd
zstdcat $(ls -td ~/.dsh/sessions/*/* | head -n 1) | grep -o '{"inputTokens":[^}]*}'
```

Isso permite calibrar com precisão cirúrgica o número de tokens e o tempo de resposta antes de disponibilizar novos recursos de IA no editor.