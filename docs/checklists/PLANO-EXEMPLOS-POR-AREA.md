# Plano — Exemplos por área (Engenharia · Saúde · Humanas)

**Objetivo:** substituir o exemplo único (`exemploPalmeiras`) por um **catálogo de exemplos por área**, cada um cobrindo o mesmo molde de slots do TG ITA. Ordem de execução: infra → Engenharia (radar) → Saúde (SIR) → Humanas (oferta×demanda).

**Decisões já tomadas (2026-10-25)**
- Engenharia = **radar / arranjo de antenas** (gráfico polar é o momento “equação vira gráfico”).
- Saúde = **farmacocinética** \(C(t)=C_0e^{-kt}\) — EDO escalar / `explicit_2d`, cabe 100% no visual (**não** SIR: sistema 3×3 não entra no solucionador atual).
- Humanas = **oferta × demanda** (duas retas → cruzamento em `explicit_2d`).
- Molde de slots igual ao atual (2 figuras SVG, 2 tabelas, equações + gráfico, 7 códigos, citação, nota, glossário, apêndice, anexo, 2 referências).
- Dados **100% fictícios**; nenhuma figura de terceiros.
- Botão **Documento → Carregar Exemplo** abre **seletor por área**.
- Cursos nos pretextuais: **Engenharia Elétrica** · **Farmácia** · **Administração**.

**Arquivo de referência do molde atual:** `frontend/src/exemplo.ts` (`exemploPalmeiras`)

---

## Fase 0 — Decisões antes do código

- [x] **0.1** Nomes finais
      - Engenharia: *Análise do padrão de radiação de arranjo de antenas para radar de curto alcance* / "Radar"
      - Saúde: *Farmacocinética de um fármaco fictício: modelo de eliminação de primeira ordem* / "Farmacocinética"
      - Humanas: *Equilíbrio de mercado: análise de oferta e demanda de um produto fictício* / "Oferta × Demanda"
- [x] **0.2** Cursos: Engenharia Elétrica · Farmácia · Administração
- [x] **0.3** Botão carrega exemplo → **abre seletor de áreas**
- [x] **0.4** Exemplo de fábrica (primeiro da lista): **Engenharia/Radar**

---

## Fase 1 — Infraestrutura do catálogo

- [ ] **1.1** Criar pasta `frontend/src/exemplos/`
      - [ ] `engenharia-radar.ts`
      - [ ] `saude-sir.ts`
      - [ ] `humanas-oferta-demanda.ts`
      - [ ] `index.ts` (catálogo: `id`, `nome`, `area`, `rotuloMenu`, `carregar()`)
- [ ] **1.2** Tipo compartilhado `DocumentoExemplo` (hoje local em `exemplo.ts`)
      - [ ] Extrair para `exemplos/tipos.ts` (ou `exemplo.ts` re-exporta) sem quebrar imports
- [ ] **1.3** Helper de montagem (hoje duplicável: `bloco/par/sec/cap/codigo/figura/referencia`)
      - [ ] Extrair `exemplos/montar.ts` e usar nos três documentos
- [ ] **1.4** Renomear `exemploPalmeiras` → legado
      - [ ] Manter por enquanto como `exemplos/legado-palmeiras.ts` **ou** apagar (decidir em 0.3)
      - [ ] Atualizar `app/barra.ts`, testes e textos do menu
- [ ] **1.5** UI do seletor de exemplos
      - [ ] Modal simples (padrão do `templates-modal`) ou submenu com 3 itens
      - [ ] Confirmar substituição do documento atual (mesmo `confirm` de hoje)
      - [ ] Atualizar rótulo/status (`avisoRapido('exemplo …', 'ok', …)`)
- [ ] **1.6** Testes
      - [ ] Parametrizar `ia/pacote-exemplo.test.mjs` para **cada** exemplo do catálogo
      - [ ] Novo teste: catálogo tem 3 itens, cada um com título/área/carregar
      - [ ] `node scripts/verificar-fronteira.mjs` limpo
      - [ ] `npm run lint` / `npm run typecheck` limpos

---

## Fase 2 — Engenharia · Radar / arranjo de antenas

### 2.1 Conteúdo (slots)

- [ ] **2.1.1** Pretextuais: título, autores, curso, orientador, resumo/abstract, palavras-chave, siglas, símbolos
- [ ] **2.1.2** Cap. 1 — Introdução + objetivos (lista) + nota lateral “como usar”
- [ ] **2.1.3** Cap. 2 — Arranjo de antenas (figura esquemática + descrição)
- [ ] **2.1.4** Cap. 3 — Padrão de radiação (★ equação → gráfico **polar**)
- [ ] **2.1.5** Cap. 4 — Análise de resultados (2 tabelas + códigos)
- [ ] **2.1.6** Cap. 5 — Conclusões + 2 referências fictícias
- [ ] **2.1.7** Glossário (lóbulo, ganho, dB, feixe, RCS, λ) + apêndice (ficha de medição) + anexo

### 2.2 Slots técnicos obrigatórios

| # | Slot | Conteúdo-alvo | OK |
|---|---|---|---|
| 1 | Figura SVG | Arranjo de N elementos (espaçamento `d`) | [ ] |
| 2 | Figura SVG | Cenário / cobertura / obstáculo | [ ] |
| 3 | Tabela | Parâmetros (N, d, f, λ, G) | [ ] |
| 4 | Tabela | Largura de feixe × configuração | [ ] |
| 5 | Equação numerada | \(AF(\theta)=\sum e^{jknd\sin\theta}\) | [ ] |
| 6 | ★ Equação + figura | Mesma AF → `figura: { tipo: 'polar' }` **ou** bloco `EQUACAO` com `figura.polar` | [ ] |
| 7 | Equação auxiliar | Ganho / radar range equation (sem número) | [ ] |
| 8–13 | Código ×6 | Python, Julia, C, R, Matlab, shell (CSV) | [ ] |
| 14 | Código sem realce | Linha longa / rolagem horizontal | [ ] |
| 15 | Lista marcada | Objetivos | [ ] |
| 16 | Lista numerada | Procedimento de análise | [ ] |
| 17 | Citação | Trecho original fictício | [ ] |
| 18 | Nota de rodapé | Explicação breve | [ ] |
| 19 | Citações no texto | `\cite` + `\citeonline` | [ ] |
| 20 | Refs BibTeX | 2 entradas fictícias | [ ] |

### 2.3 Assets

- [ ] **2.3.1** `frontend/imagens/exemplo/radar-arranjo.svg`
- [ ] **2.3.2** `frontend/imagens/exemplo/radar-cenario.svg`
- [ ] **2.3.3** Testar zoom/contraste da figura no editor (SVG nítido)

### 2.4 Verificação

- [ ] Carregar no editor e passar pelos 20 slots
- [ ] Polar desenha e atualiza ao editar a equação
- [ ] Teste de ida e volta do pacote exemplo
- [ ] Exportar PDF/LaTeX sem erro

---

## Fase 3 — Saúde · Modelo SIR

### 3.1 Conteúdo (slots)

- [ ] **3.1.1** Pretextuais (curso: Saúde coletiva / Medicina / Enfermagem — decidir em 0.2)
- [ ] **3.1.2** Cap. 1 — Introdução (epidemia em comunidade fechada) + objetivos
- [ ] **3.1.3** Cap. 2 — Modelo SIR (hipóteses + figura de compartimentos)
- [ ] **3.1.4** Cap. 3 — Simulação (★ EDO → 3 curvas S, I, R)
- [ ] **3.1.5** Cap. 4 — Análise (tabelas de parâmetros β, γ, R₀ + códigos)
- [ ] **3.1.6** Cap. 5 — Conclusões + referências
- [ ] **3.1.7** Glossário (SIR, R₀, β, γ, incidência) + apêndice + anexo

### 3.2 Slots técnicos obrigatórios

| # | Slot | Conteúdo-alvo | OK |
|---|---|---|---|
| 1 | Figura SVG | Diagrama de compartimentos S→I→R | [ ] |
| 2 | Figura SVG | Cenário (comunidade / rede de contatos) | [ ] |
| 3 | Tabela | Parâmetros (N, β, γ, R₀, S0, I0) | [ ] |
| 4 | Tabela | Pico de infectados × cenário | [ ] |
| 5 | Equação numerada | Sistema SIR (ou R₀ = β/γ) | [ ] |
| 6 | ★ Equação + figura | `dS/dt = -βSI` … → `figura: { tipo: 'ode_1st' }` (sistema) **ou** 3× `explicit_2d` se o solucionador só aceitar EDO escalar | [ ] |
| 7 | Equação auxiliar | \(R_0=\beta/\gamma\) | [ ] |
| 8–14 | Código + listas + citação + nota + cites + refs | Idem molde | [ ] |

> ⚠️ **Ponto de risco:** o solucionador atual (`ode_1st`/`ode_2nd`) resolve **EDO escalar**. Sistema 3×3 pode exigir:
> (a) plotar só `I(t)` com EDO aproximada, (b) gerar as 3 curvas via `parametric_2d`/imagem, ou (c) **trocar para farmacocinética** \(C(t)=C_0e^{-kt}\) se o sistema for inviável no prazo.
- [ ] **3.0** Prototipar o gráfico SIR no editor **antes** de escrever o texto inteiro (go/no-go para SIR vs PK)

### 3.3 Assets

- [ ] `frontend/imagens/exemplo/sir-compartimentos.svg`
- [ ] `frontend/imagens/exemplo/sir-cenario.svg`

### 3.4 Verificação

- [ ] Gráfico das curvas desenha (ou fallback PK documentado)
- [ ] Slots 1–20 preenchidos
- [ ] Testes e exportação

---

## Fase 4 — Humanas · Oferta × demanda

### 4.1 Conteúdo (slots)

- [ ] **4.1.1** Pretextuais (curso: Administração / Economia — decidir em 0.2)
- [ ] **4.1.2** Cap. 1 — Introdução + objetivos
- [ ] **4.1.3** Cap. 2 — Modelo de oferta e demanda (figura de mercado)
- [ ] **4.1.4** Cap. 3 — Equilíbrio (★ \(Q_d=a-bP\), \(Q_s=c+dP\) → cruzamento)
- [ ] **4.1.5** Cap. 4 — Análise (tabelas de elasticidade/preços + códigos)
- [ ] **4.1.6** Cap. 5 — Conclusões + referências
- [ ] **4.1.7** Glossário (oferta, demanda, elasticidade, equilíbrio) + apêndice + anexo

### 4.2 Slots técnicos obrigatórios

| # | Slot | Conteúdo-alvo | OK |
|---|---|---|---|
| 1 | Figura SVG | Mercado / curvas esquemáticas (ou só o gráfico já basta) | [ ] |
| 2 | Figura SVG | Cenário (prateleira / feira / loja fictícia) | [ ] |
| 3 | Tabela | Parâmetros a, b, c, d | [ ] |
| 4 | Tabela | Preço × quantidade ofertada/demandada | [ ] |
| 5 | Equação numerada | \(Q_d = a - bP\) | [ ] |
| 6 | ★ Equação + figura | \(Q_s = c + dP\) → `explicit_2d` (ou duas curvas + ponto de equilíbrio) | [ ] |
| 7 | Equação auxiliar | Condição de equilíbrio \(Q_d=Q_s\) | [ ] |
| 8–14 | Código + listas + citação + nota + cites + refs | Idem molde | [ ] |

### 4.3 Assets

- [ ] `frontend/imagens/exemplo/mercado-cenario.svg`
- [ ] (Opcional) `frontend/imagens/exemplo/mercado-esquema.svg`

### 4.4 Verificação

- [ ] Cruzamento das curvas desenha
- [ ] Slots 1–20
- [ ] Testes e exportação

---

## Fase 5 — Marketing / vídeo (depois do produto)

- [ ] **5.1** Atualizar `docs/marketing/KIT-CONTEUDO.md` para os 3 temas
- [ ] **5.2** Re-gravar demo 30s usando o exemplo **de engenharia real** (sem patch de texto por cima)
- [ ] **5.3** Recortes: Reel polar (engenharia) · Reel SIR (saúde) · Reel oferta×demanda (humanas)
- [ ] **5.4** Atualizar `PLANO-DIVULGACAO.md` (páginas por área / SEO por curso)

---

## Checklist final de qualidade (todos os exemplos)

- [ ] Mesmo número de blocos “de vitrine” (figuras, tabelas, equações, códigos, listas)
- [ ] **Nenhum `$$` em `par()` / `lista()` / `nota()` / título** — só `$…$` em linha; display via bloco `equacao()` (ver AGENTS.md e `proibirDisplayNoTexto`)
- [ ] Dados fictícios declarados no resumo e na conclusão
- [ ] Nenhuma imagem/marca de terceiros
- [ ] `\ref` / `\eqref` / `\cite` resolvem
- [ ] Sumário, lista de figuras e de tabelas preenchidos
- [ ] `npm run lint` · `npm run typecheck` · `verificar-fronteira` · testes do pacote exemplo
- [ ] PDF de cada exemplo gerado e conferido
- [ ] Menu/seletor com textos em pt-BR e estado vazio correto

---

## Ordem sugerida de execução

```
Fase 0 (decisões)
   ↓
Fase 1 (infra do catálogo)     ← travar antes de escrever texto
   ↓
Fase 2 (Engenharia/radar)      ← serve de exemplo de referência
   ↓
Fase 3 (Saúde/SIR)             ← go/no-go do gráfico no 3.0
   ↓
Fase 4 (Humanas/oferta-demanda)
   ↓
Fase 5 (marketing/vídeo)
```

## Fora de escopo (agora)

- Exemplos de outros templates (TCC UNIP, Tese UNIFESP, Artbook)
- Exemplos em inglês
- Exemplos gerados por IA
- Importar `.docx`/`.tex` de exemplo
