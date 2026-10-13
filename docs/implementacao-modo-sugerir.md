# Modo Sugerir do Foco — passagem de trabalho

Legenda: `[ ]` livre, `[~]` em andamento, `[X]` concluído. Atualize a marca assim que pegar ou terminar cada item.

## Objetivo

Copiar para o frontend atual o modo de revisão sugerida do mockup Foco: mudanças propostas sem alterar o texto-base até serem aceitas, comentários e respostas por trecho, decisões de aceitar/recusar e sincronização entre participantes. Integrar ao menu Revisão e à renderização atual do editor.

## Checklist

- [X] Criar modelo puro de adição, remoção, substituição, comentário, respostas, estados, âncoras e reancoragem segura. `frontend/src/revisoes/modelo.mts`, `modelo.test.mjs`.
- [X] Impedir que metadados de revisão apareçam como conteúdo, citação/bibliografia ou páginas/exportação do documento. Ver `frontend/src/revisoes/conteudo.mts`, `paginar/numeracao.ts`, `paginar/capitulos.ts`, `exportar.ts`, `ia/citacoes.mts`.
- [X] Criar serviço de persistência, votos, respostas, âncoras Yjs e aplicação compartilhada idempotente. `frontend/src/revisoes/servico.ts`, `servico.test.mjs`.
- [X] Criar UI do modo Editar/Sugerir, marcações, popovers, comentários, decisões, respostas e navegação entre revisões. `frontend/src/ui/modo-sugerir.ts`, `frontend/css/modo-sugerir.css`.
- [X] Ligar o serviço/UI ao ciclo de vida de `app.ts`, ao mapeamento de seleção do editor e aos comandos do menu Revisão. Serviço e UI são criados logo após `criarEditor(...)`; `renderizar()` chama `revisoes.sincronizar()` e emite `artbook:documento-renderizado`; o menu Revisão ganhou `modo-editar`, `modo-sugerir`, `comentar-trecho` e `proxima-revisao` (`menus-da-barra.ts`). A barra Editar/Sugerir fica à direita de `#mobile-editor-menus`. Falta validar no navegador.
- [X] Incluir `modo-sugerir.css` nos caminhos Svelte e HTML usados pela aplicação (`editorCompleto.ts` e `editor.html`). O CSS foi reescrito com as variáveis `--ui-*` (tema azul, claro/escuro); só as marcas na folha mantêm as cores semânticas.
- [ ] Fechar o problema de undo/redo quando dois participantes aceitam simultaneamente a mesma revisão; conferir também corrida entre aceitar e recusar.
- [ ] Verificar edição normal enquanto uma revisão está aberta e resolver conflitos sem alterar texto incorretamente.
- [ ] Confirmar composição IME: segurar redesenho durante composição, criar sugestão ao fim e salvar ao navegar/fechar.
- [ ] Confirmar persistência de sugestões e respostas após salvar/reabrir projeto e após reconectar sala colaborativa.
- [ ] Confirmar que sugestões pendentes nunca entram em citações, bibliografia, paginação ou exportação.
- [ ] Validar interface por teclado e em viewport móvel; corrigir foco, nomes acessíveis, popovers e seleção.
- [ ] Executar typecheck/build e testes relevantes do frontend; registrar resultados aqui.
- [ ] Ao concluir, atualizar este checklist, revisar `git diff` para preservar alterações paralelas já existentes e informar limitações conhecidas.

## Estado técnico conhecido

- `modelo.mts` agora inclui `atualizacaoAceite` e status derivado de votos independentes, com prioridade `aceita → resolvida → recusada`, para decisões concorrentes.
- `servico.ts` prepara a atualização Yjs da aceitação e guarda esse mesmo update na revisão; assim, duas aceitações concorrentes aplicam os mesmos structs em vez de duplicar texto. Um visitante pode decidir depois que o anfitrião preparar a atualização compartilhada (`podePrepararCompartilhadas`).
- O serviço guarda cada revisão/resposta/voto em campo próprio no bloco: `_revisao_<id>`, `_revisaoResposta_<id>`, `_revisaoAceita_<id>`, `_revisaoRecusada_<id>` e `_revisaoResolvida_<id>`.
- `frontend/src/revisoes/mapeamento.ts` converte seleção DOM para offsets do campo-fonte. Os nulos de `fonte` foram corrigidos; `npm run typecheck` passa sem erros.
- `frontend/src/editar.ts` já ignora previews de revisão ao serializar texto e expõe contexto/ranges/caret de fonte.
- `frontend/src/app/colaboracao.ts` expõe `docCompartilhado`; confirme o nome/semântica de `estado.salaColaborativa?.criar` antes de passar para `podePrepararCompartilhadas`.
- A UI emite `artbook:sugestao-composicao` no início/fim de IME. `app.ts` adia `renderizar()` enquanto `detail.ativo` for verdadeiro (devolve `true`, porque o desenho só foi adiado) e desenha uma vez no fim.
- O trabalho acontece numa árvore com outras mudanças locais não relacionadas (incluindo Foco Inserir, paleta e estilos). Não descarte nem reverta alterações que não pertencem a este recurso.

## Testes já reportados pelos agentes

- Modelo: 14 testes passaram, incluindo votos concorrentes e exclusão de metadados.
- Serviço: 8 testes passaram para aceitação duplicada de adição/substituição/remoção, corrida aceite/recusada, visitante, preparação e undo/redo isolados.
- Limitação ainda em investigação: o undo local de quem aceitou pode desfazer os structs partilhados mesmo se outro participante já aceitou a mesma sugestão. O status pode continuar aceito com o texto revertido. Reproduzir e corrigir antes de declarar concluído.

## Próximos passos recomendados

1. Inspecionar `frontend/src/app.ts`, `frontend/svelte/src/menus/menus-da-barra.ts` e o estado atual dos agentes antes de integrar; handlers/menus podem ter sido alterados desde esta passagem.
2. Corrigir os nulos no mapeamento e integrar serviço + UI após `criarEditor(...)`; adicionar comandos do menu Revisão e disparar sincronização após render real.
3. Ligar o bloqueio de render durante IME e as folhas de estilo nos dois pontos de entrada.
4. Resolver a semântica de desfazer compartilhado e adicionar cobertura para concorrência/undo.
5. Fazer uma revisão manual do diff e rodar os checks apropriados do projeto.
