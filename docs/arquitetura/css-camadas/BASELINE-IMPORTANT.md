# Baseline de `!important` — Fase 0

**Coleta:** 2026-10-29, árvore de trabalho presente neste repositório. Este documento não altera CSS.

## Resultado

Foram encontradas **102 declarações `!important` próprias**, em **20 arquivos fonte**: 97 em 19 arquivos CSS de `frontend/css/` e 5 no bloco `<style>` de `frontend/svelte/src/componentes/EditorCompleto.svelte`. A tabela histórica em `PLANO-CAMADAS-CSS.md` declara 87 em 30 arquivos, mas não corresponde ao estado medido nesta coleta.

| Arquivo | Ocorrências | Finalidade predominante |
|---|---:|---|
| `frontend/css/ui.css` | 37 | Impressão (ocultar chrome e limpar folha), tipografia/espaçamento de modais e IA, estados de painel/arrasto |
| `frontend/css/mobile-editor.css` | 11 | Layout e estados responsivos; ocultação de controles/painéis |
| `frontend/css/aparencia-editor.css` | 6 | Estado `[hidden]`, impressão e aparência do popover de tema |
| `frontend/css/tcc-unip.css` | 6 | Impressão (código) e espaçamento de ficha pré-textual |
| `frontend/css/bancada.css` | 7 | Sobreposição de aparência, popover e controles da bancada |
| `frontend/css/tese-ita.css` | 4 | Fólio (2) e impressão de código (2) |
| `frontend/css/tese-unifesp.css` | 4 | Fólio (2) e impressão de código (2) |
| `frontend/svelte/src/componentes/EditorCompleto.svelte` | 5 | Estado/visibilidade dos painéis e trilho; uma regra de impressão |
| `frontend/css/academico.css` | 2 | Fólio: numeração simples contra a variante revista |
| `frontend/css/abertura-paginas.css` | 2 | Fólio: variante revista em páginas pares da bancada |
| `frontend/css/artbook.css` | 2 | Impressão: quebra/overflow de código |
| `frontend/css/foco-inserir.css` | 2 | Estado/visibilidade do menu de inserção |
| `frontend/css/modo-sugerir.css` | 4 | Estado `[hidden]` e redução de animação/transição |
| `frontend/css/fontes-inline.css` | 3 | Estados de visibilidade de controles de formatação |
| `frontend/css/cronograma.css` | 1 | Impressão: ferramentas do cronograma |
| `frontend/css/cuda.css` | 1 | Impressão: ocultar editor CUDA |
| `frontend/css/inspetor.css` | 1 | Impressão: ocultar elementos auxiliares do inspetor |
| `frontend/css/linha-tempo.css` | 1 | Impressão: ocultar painel de edição |
| `frontend/css/ribbon-editor.css` | 2 | Estado `[hidden]` e impressão |
| `frontend/css/tg-ita.css` | 1 | Impressão: remover borda de tabela de siglas |
| **Total próprio** | **102** | |

As classificações são por finalidade observável no seletor, propriedade e bloco `@media`; não afirmam que a importância é necessária. Em `ui.css`, por exemplo, parte substancial está em regras `@media print`; as demais incluem estados de painel e abas, foco/arrasto, e ajustes de espaçamento/cores de conteúdo modal e IA.

## Metodologia reproduzível

Da raiz do repositório, executar o trecho abaixo. Ele remove comentários CSS antes de contar tokens `!important`, percorre fontes `.css` sob `frontend/css/`, CSS adicional e blocos `<style>` dos componentes Svelte sob `frontend/svelte/src/`, e não inclui vendor, `dist` nem `node_modules`:

```sh
python3 - <<'PY'
from pathlib import Path
import re
arquivos = [*Path('frontend/css').rglob('*.css'),
            *Path('frontend/svelte/src').rglob('*.css'),
            *Path('frontend/svelte/src').rglob('*.svelte')]
total = 0
for caminho in sorted(arquivos):
    texto = re.sub(r'/\*.*?\*/', ' ', caminho.read_text(errors='replace'), flags=re.S)
    # Em Svelte, considerar somente conteúdo de blocos de estilo.
    if caminho.suffix == '.svelte':
        texto = '\n'.join(re.findall(r'<style\b[^>]*>(.*?)</style\s*>', texto, flags=re.S|re.I))
    n = len(re.findall(r'!\s*important\b', texto, flags=re.I))
    if n:
        print(f'{n:2} {caminho}')
        total += n
print('TOTAL', total)
PY
```

A expressão conta declarações, inclusive várias na mesma regra, e ignora ocorrências em comentários `/* ... */`. O escopo é o CSS próprio fonte identificado nos diretórios acima; estilos inline escritos dinamicamente no JavaScript, atributos `style`, estilos injetados por bibliotecas em runtime e CSS fora desses diretórios não entram nesta métrica. O bloco Svelte é contado como fonte, não como CSS compilado. A regra da contagem não tenta inferir se a declaração está ativa num perfil/viewport específico.

## Separação de vendor e artefatos gerados

- **Vendor:** `frontend/vendor/mathlive/mathlive-static.css` contém **3** ocorrências. Excluído do total próprio; não editar como parte desta fase.
- **Gerado:** `frontend/dist/` contém **100** tokens em 8 CSS emitidos (inclui os 3 do MathLive copiado). Excluído por ser saída de build e possivelmente não corresponder exatamente à fonte/árvore de trabalho.
- **Dependências:** arquivos CSS em `frontend/node_modules/` encontrados pela mesma busca tinham **0** ocorrências.

## Diferença para a tabela histórica

A tabela do plano registra 87 ocorrências/30 arquivos. Recontada aqui, a distribuição nos arquivos CSS próprios do plano soma **97**, e a fonte Svelte acrescenta **5**, chegando a 102. Entre diferenças visíveis por arquivo: `ui.css` é 37 (histórico 35), `mobile-editor.css` 11 (10), `bancada.css` 7 (4), `aparencia-editor.css` 6 (4); `abertura-paginas.css` 2, `artbook.css` 2 e `modo-sugerir.css` 4 também diferem dos valores apresentados. A tabela histórica soma 86 quando somadas as quantidades explicitamente listadas, embora declare 87; ela também menciona 30 arquivos sem listar individualmente todos eles. Não foi possível atribuir com segurança as diferenças a mudanças específicas sem fixar a revisão usada na coleta anterior. Esta coleta é um retrato da árvore de 2026-10-29, que pode incluir alterações concorrentes; reverificar antes de estabelecer orçamento ou iniciar migração.
