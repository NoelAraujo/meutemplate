# Revisão da integração — Claude Sonnet

Revisão somente leitura executada via Claude Code (`--model sonnet`), coordenada
e revisada pelo Codex em 2026-10-29. Não constitui aceite de integração.

## Resultado e próximos passos

A Fase 1 aguarda o fechamento da Fase 0: faltam medições da cascata computada e
baseline suplementar dos estados interativos, tablet/mobile edição e PDF
completo. Codex distribuiu essas execuções entre GPT Luna e Sonnet.

## Achados concretos

- `frontend/css/bancada.css:22` aplica `display:inline-flex!important` a
  `.nav-paginas` com seletor de bancada; `mobile-editor.css:186` aplica
  `display:none!important` no mobile. Na cascata atual, a especificidade maior
  da bancada favorece a exibição. Com `componentes` antes de `bancada`, o
  importante de componentes ganha e pode ocultar o navegador. Confirmar no
  computado e preservar o comportamento de referência durante a migração.
- Importantes de impressão de `.codigo pre` em `base` passam a vencer os de
  `perfis`, ainda que os valores repetidos observados coincidam. Extrair depois
  somente a regra base para `utilidades` inverte novamente esse par: o perfil
  importante vence a utilidade importante.
- `@page` estático e runtime precisa de prova em navegador antes de envolver
  os arquivos. O baseline suplementar recebeu essa prova como tarefa.
- A prova Svelte confirma transformação do compilador, mas integração Vite,
  ordem das folhas e estilos computados precisam de validação própria.
- Fontes sem camada (vendor, runtime, componentes ainda não migrados) exigem
  exceções explícitas. O mapa não equivale a aceite da sua precedência real.

## Divisão sugerida após o aceite da Fase 0

O coordenador controla a declaração da ordem, carregamento e integração.
Executores podem dividir arquivos entre base/tema, componentes, shell/Svelte e
perfis, sem compartilhar arquivos. Nenhuma alteração deve ocorrer durante a
coleta de referência. Aceite sobre o resultado integrado, em desenvolvimento e
build, com comparação visual e verificações de comportamento.

Correções mínimas de conflitos podem ser necessárias na Fase 1, como o plano
prevê: não confundir a meta de preservar o resultado com garantia de que apenas
adicionar invólucros preservará a cascata.

## Limites

O Sonnet leu uma árvore em mudança. Sua observação inicial de que
`MAPA-IMPRESSAO.md` não existia ficou desatualizada durante a execução; o arquivo
foi entregue pelo Luna e revisado pelo coordenador. Contagens e estados finais
devem seguir as evidências de execução mais recentes.
