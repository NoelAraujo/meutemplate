# Frontend Artbook

Este é o frontend principal. A aplicação Svelte fica em `svelte/src/`; o
`index.html` e `main.ts` montam essa aplicação. O código de edição e paginação
que ela incorpora fica em `src/`, com os estilos, fontes e dependências locais
nas pastas irmãs. O HTML anterior, usado como base do motor híbrido, está em
`editor.html`.

O snapshot do frontend Vanilla foi arquivado em `legado/`
(`frontend-vanilla-2026-10-03.tar.gz`, com o checksum ao lado) e **não é
carregado em execução**. O diretório `legado/` foi removido do repositório: se
você precisar do snapshot, ele está no histórico do git
(`git log --diff-filter=D -- legado/`).

Para iniciar API, sinalização e editor de uma vez:

```sh
./scripts/abrir.sh
```

O editor abre em `http://127.0.0.1:5200/`. Para iniciar só o frontend quando a
API já estiver rodando em `127.0.0.1:8765`:

```sh
cd frontend
npm install       # primeira vez em outra instalação
npm run dev
```

Rode `npm run lint` para encontrar importações de CSS servidas também por
`public/`. Esses arquivos precisam ser carregados como folha de estilo, em vez
de importados como módulos JavaScript.

O servidor de API precisa estar em `127.0.0.1:8765`. O servidor iniciado pelo
Vite disponibiliza também o convite HTTPS na rede local quando há um endereço
IPv4 privado.

Em uma sala de colaboração, “Entrar na chamada” pede acesso ao microfone. A
chamada envia áudio WebRTC ponto a ponto e usa o mesmo servidor de sinalização
da sala. A configuração de ICE atual não usa STUN/TURN; a chamada foi preparada
para pares que conseguem se alcançar diretamente na rede local. Redes externas
ou com isolamento entre dispositivos precisam de um servidor TURN.

### Imagens TikZ

No inspetor de uma figura (inclusive uma célula de prancha), clique em
**Criar / editar TikZ**, cole o código `\begin{tikzpicture}…\end{tikzpicture}`,
clique em **Compilar** e depois em **Inserir imagem**. Ctrl+Enter também compila.
O código original fica no campo `tikz` junto à figura para futuras edições;
mover a figura para uma prancha e de volta preserva esse código.

O motor e os exemplos foram adaptados de `testes/tikz.zip`. A compilação usa
[TikZJax](https://tikzjax.com/) no navegador e precisa de internet para carregar
seu motor WebAssembly e suas fontes. O resultado SVG é convertido em PNG com
fontes incorporadas e salvo pelo fluxo normal de imagens, para acompanhar o
projeto e suas exportações. Não precisa de instalação de LaTeX no servidor.

#### Acentos e cores

O TeX do TikZJax compila com a codificação OT1 do `cmr10`, que **não** tem
glifos compostos para vogais acentuadas minúsculas — `\'{a}` sai como um acento
solto depois da letra (`C´ırculo`). Por isso `preprocess.mts` converte agudo,
grave, circunflexo e tilde em macros de composição manual (`\aA{a}`, `\aT{a}`…),
que o motor respeita; a cedilha usa `\cC{c}`. Trema (`ü`, `ë`) não tem métrica
no `cmr10` e não é suportado. Também são trocados por ASCII os caracteres que o
motor não aceita em UTF-8: `ª`, `º`, aspas curvas, travessão e reticências.

Quem não escreve `fill=` na figura recebe o amarelo do tema (`--mustard`,
clareado para `#F8EBCF`) como preenchimento padrão; `fill=`, `draw=` e `text=`
explícitos continuam valendo. Nós de texto ficam sem preenchimento — para
colorir um nó, peça `fill=cpreench` (ou `fill=cpreench!60`, `!40`… para
variações).

Verificação: `node --test frontend/src/tikz/tikz.test.mjs frontend/src/blocks/prancha.test.mjs`.
