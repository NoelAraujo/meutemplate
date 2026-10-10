# Edição de cronogramas na folha

Direção: editar um documento acadêmico, com a grade como superfície principal. A referência Tasteful UI (https://github.com/DonkeyKing01/tasteful-ui-skill) foi consultada como inspiração, sem instalação: contexto do produto antes de decoração; cada controle resolve uma tarefa próxima do conteúdo.

Nomes são editados no lugar, sem sintaxe de intervalos. A barra junto à grade escolhe unidade, acrescenta/remove períodos, alterna nomes/números e adiciona atividade. Ações junto à linha permitem ordenar e remover. Clique ou arrasto marca a execução, mantendo os relatórios descontínuos. Teclado usa Tab/Enter/Espaço. Uma nova atividade recebe foco com o nome selecionado.

Aparência: papel branco, grade cinza e texto acadêmico; ferramentas discretas seguem a tipografia do editor. Células de execução cinza, sem dourado de botão ativo. Nomes têm indicação de foco, controles têm rótulos acessíveis, ações por linha aparecem ao aproximar o cursor ou focar. Ferramentas são excluídas da impressão e do LaTeX. A barra mantém espaço reservado na medição para não sobrepor conteúdo.

Persistência: o formato existente de atividades/períodos continua compatível; edição passa pelo estado, histórico, observadores de colaboração e salvamento. Gesto de pintura salva uma vez ao soltar. Inspetor continua disponível para documentos anteriores, mas nenhuma tarefa básica depende dele.

Verificação local: após `npm run build` no frontend, executar `python3 testes/perfis/cronograma-inline.py` na raiz. Cobre edição na folha, duração digitada, ações por linha, pintura, desfazer/refazer do gesto, foco de teclado e impressão. Prévia gerada em `/tmp/cronograma-edicao-direta.png`.

Descrições: um campo de parágrafo independente por atividade na folha, com indicação de onde escrever. A barra alterna os detalhes e a ação ¶ junto a cada linha foca seu parágrafo. Texto detalhado é paginável e mantém os vínculos ao ordenar, remover e adicionar atividades.
