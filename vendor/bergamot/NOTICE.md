# Bergamot Translator

Arquivos originais de `@browsermt/bergamot-translator@0.4.9`, publicados pelo projeto https://github.com/browsermt/bergamot-translator. Código e motor WASM distribuídos sob Mozilla Public License 2.0; consulte LICENSE. O conteúdo dos arquivos do motor não foi modificado.

O registro local contém somente o modelo português→inglês do registro público https://bergamot.s3.amazonaws.com/models/index.json, obtido em 3 de outubro de 2026. As URLs e hashes SHA-256 do modelo ficam fixados em registry.json. Os pesos são baixados somente quando a pessoa solicita uma tradução e a biblioteca verifica seus hashes. O adaptador da aplicação mantém os pesos no Cache Storage quando o navegador permite.

Integração: src/perfis/traducao-bergamot.mjs. Testes unitários: src/perfis/traducao-bergamot.test.mjs. Os textos traduzidos não são enviados ao servidor que distribui os pesos.
