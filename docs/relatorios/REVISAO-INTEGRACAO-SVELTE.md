# Revisão de apoio à integração Svelte

Data: 03/10/2026. Revisão por leitura do estado de trabalho atual; não representa aprovação da Etapa E. Os arquivos de implementação estão sendo alterados por outro agente.

## Escopo e roteiro encontrado

- `testes/reconstrucao-svelte/CHECKPOINTS.md`: E = persistência/exportação, F = colaboração/VoIP, G = contratos de conta/checkout e decisão de migração.
- `docs/relatorios/RELATORIO-TESTES-RECONSTRUCAO-SVELTE.md`, seção 8: critérios de aceite dessas etapas.
- O usuário considera VoIP e pagamento opcionais nesta rodada. O roteiro existente ainda não explicita esse recorte. Colaboração de documento e áudio devem ter status separado.

## Pontos para o agente da Etapa E

1. **Evitar sobrescrever o documento real pela projeção da UI.** `EditorFolhaReal.svelte` chama `motor.inicializar(blocos)` dentro de `$effect`; o adaptador usa `state.carregarDocumento`, que limpa histórico, seleção e redefine opções ausentes. O teste necessário é editar na folha, alterar pelo inspetor/inserir um bloco, e conferir preservação do texto, metadados, perfil e undo/redo. A store deve encaminhar comandos ao documento real e receber uma projeção dele.
2. **Garantir descarte ao desmontar.** O componente retorna a limpeza dentro de `onMount(async ...)`; essa função retorna uma Promise, e não a função síncrona de limpeza esperada pelo Svelte. Montar/ocultar/reabrir repetidamente precisa preservar um único listener de teclado e uma única assinatura de mudanças.
3. **Restringir limpeza dos projetos de teste.** `testes-backend-real.py` declara prefixo `e2e-svelte`, mas a limpeza remove qualquer projeto cujo ID comece com `e2e-`, inclusive antes de iniciar seu próprio backend. Guardar os IDs criados nesta execução e excluir apenas esses IDs. Não executar a versão atual contra uma pasta compartilhada de projetos.
4. **Validar conteúdo das exportações.** S8 verifica apenas tamanho e MIME. Incluir referência BibTeX e imagem conhecida no corpus; conferir o TEX, a entrada BIB e os membros/conteúdo do ZIP. Figuras de equação precisam seguir a preparação de PNG usada pelo editor atual, ou ter sua limitação explicitamente registrada.
5. **Testar o fluxo da UI e a recuperação de erros.** Os testes novos chamam serviços via `window.__testeSvelte`. Isso valida contratos, mas não demonstra que os botões/modais estão ligados corretamente. Incluir criação, abertura, salvamento e download por gestos da UI, além de erro de rede e conflito sem perda do documento.

## Apoio independente sugerido

Criar uma suíte separada de regressão da ponte Svelte/Vanilla, sem disputar os arquivos da Etapa E:

- Digitação real com teclado, foco e caret após repaginação.
- Edição na folha seguida de edição no inspetor e inserção/reordenação.
- Undo/redo de ações combinadas, comparando documento e projeção da UI.
- Montagem/desmontagem repetida, sem duplicação de handlers.
- Preservação de perfil TG ITA, metadados e texto literal.
- Erros de página reprovando o teste, além de serem registrados.

VoIP real e pagamentos permanecem fora deste apoio até a definição da divisão de trabalho. Os serviços atuais de áudio/conta/pagamento do protótipo são simulados; alteração de rótulos não valida integração.
