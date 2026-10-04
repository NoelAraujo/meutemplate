# Paridade da interface Svelte com o editor original

A interface simplificada não reproduzia o frontend: além do CSS genérico, o
Inspetor tinha um subconjunto de campos, e o adaptador não montava todos os
handlers de matemática, tabelas, pranchas, mídia e formatação.

A montagem atual é híbrida. Svelte monta a aplicação e os controles de conta;
a interface do editor vem diretamente de `frontend/editor.html`, com os CSS
`artbook.css`, `ui.css`, `inspetor.css`, MathLive e os perfis acadêmicos.
O runtime original é inicializado uma vez. O adaptador simplificado e a folha
demonstrativa não são montados sobre esse documento.

A diferença intencional é de layout: o conteúdo inteiro do painel direito,
inclusive seu `#inspetor`, fica dentro da terceira aba do painel esquerdo.
Estrutura, Inserir e Inspetor preservam seus nós quando se troca de aba.
Não são copiados campos do registry nem reconstruídos formulários durante a
digitação. Os controles internos continuam usando classes e handlers originais.
Os assets vendorizados são servidos da fonte original via `frontend/public/vendor`.
Imagens e projetos passam pelo proxy para o mesmo backend da API.

## Verificação

`npm run build` passou. `python3 testes-paridade.py` passou tanto no Vite de
desenvolvimento (5200) quanto no preview do build (5217): todos os 101 IDs do
HTML original permanecem únicos; painel direito externo foi removido;
Inspetor está à esquerda; inserção de parágrafo, edição na folha, preservação
de foco, alternância de abas e navegação por teclado funcionaram sem pageerror.

Essa cobertura não certifica todos os fluxos. Tradução, colaboração/P2P,
upload, exportação, VoIP, pagamentos e todos os tipos de bloco ainda precisam
de cenários específicos contra o backend. Os testes anteriores escritos para
o DOM simplificado não demonstram paridade e precisam migrar seus seletores.
`window.__testeSvelte.docStore` é a store do protótipo, não o estado do editor
original montado; não deve ser usado para medir ou modificar esta montagem.
Não houve conversão completa do runtime para Svelte. Para migrar componentes,
é necessário manter este contrato de controles e testar o comportamento antes
de substituir o componente original.

## Correção de scroll na raiz Svelte

A raiz `body > #app` precisava transmitir a altura limitada do flex do body
até `main.app`. Sem isso, a bancada assumia a altura de todo o documento;
o body com overflow oculto cortava as páginas inferiores. A raiz agora é
flex em coluna, com `flex: 1 1 0` e `min-height: 0`. Na impressão volta a
`display: block`. A regressão insere pré-textuais TG ITA, verifica que a área
cabe na janela e tem conteúdo rolável, rola pela roda do mouse e usa o
navegador para alcançar a última folha.
