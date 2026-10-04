# Experimento de conversão para TypeScript

Foi copiado `frontend/src/ui/persistencia.mjs` (998 linhas) para `src/ui/persistencia.js` e convertido com `ts-migrate@0.1.35`. Os arquivos `.d.ts` e `.d.mts` em `src/` são declarações mínimas para isolar as dependências do módulo; não foram copiadas nem convertidas.

## Verificação

O arquivo convertido é `src/ui/persistencia.ts` (1.103 linhas). O compilador TypeScript 4.9.5 terminou com código 0 usando `strict: true` e `noEmit: true`.

A compilação passa, mas a conversão automática não produziu tipagem pronta para produção: adicionou 51 ocorrências de `any` e 89 diretivas `@ts-expect-error` para silenciar incompatibilidades (uma diretiva que ficou sem uso foi removida). Portanto, o resultado serve como ponto de partida e ainda exige revisão e tipagem manual. O módulo original ficou intacto.

## Repetir a conversão

Na raiz do repositório:

```sh
npm exec --yes --package=ts-migrate@0.1.35 --package=typescript@4.9.5 -- ts-migrate init teste/conversao-typescript
npm exec --yes --package=ts-migrate@0.1.35 --package=typescript@4.9.5 -- ts-migrate rename teste/conversao-typescript --sources='src/ui/persistencia.js'
npm exec --yes --package=ts-migrate@0.1.35 --package=typescript@4.9.5 -- ts-migrate migrate teste/conversao-typescript --sources='src/ui/persistencia.ts'
npm exec --yes --package=typescript@4.9.5 -- tsc --noEmit -p teste/conversao-typescript/tsconfig.json
```

O `ts-migrate` original sem versão fixada não iniciou com o TypeScript global 5.9.3 deste ambiente; por isso o primeiro experimento usa a versão 4.9.5, compatível com aquela versão da ferramenta.

## Alternativas testadas

As duas ferramentas abaixo receberam uma cópia limpa do mesmo módulo de 998 linhas.

| Ferramenta | Resultado no experimento |
| --- | --- |
| `@obiemunoz/ts-migrate@0.20.3` | Compatível com TypeScript 5.9.3; `tsc` passou em modo estrito. Gerou 64 `any` e 84 comentários `@ts-expect-error` (90 diagnósticos suprimidos). |
| `js-to-ts-converter@0.18.2` | Renomeou e fez as transformações previstas, mas `tsc` falhou com 240 diagnósticos em modo estrito e 28 com `strict: false`. Gerou só 2 ocorrências de `any`, porém não corrigiu incompatibilidades de DOM, parâmetros e argumentos opcionais. |

O fork moderno compilou com TypeScript 5.9.3 e produziu um relatório de dívida de tipos, sendo a opção mais prática testada para automatizar uma primeira passagem. Ainda deixa bastante trabalho de tipagem. O `js-to-ts-converter` é antigo e, neste módulo, não deixou o resultado compilável nem mesmo ao desligar `strict`.

Comandos do teste adicional, executados na raiz do repositório:

```sh
npm exec --yes --package=@obiemunoz/ts-migrate@0.20.3 --package=typescript@5.9.3 -- ts-migrate init teste/conversao-typescript/fork
npm exec --yes --package=@obiemunoz/ts-migrate@0.20.3 --package=typescript@5.9.3 -- ts-migrate rename teste/conversao-typescript/fork --sources='src/ui/persistencia.js'
npm exec --yes --package=@obiemunoz/ts-migrate@0.20.3 --package=typescript@5.9.3 -- ts-migrate migrate teste/conversao-typescript/fork --sources='src/ui/persistencia.ts'
npm exec --yes --package=typescript@5.9.3 -- tsc --noEmit -p teste/conversao-typescript/fork/tsconfig.json
npm exec --yes --package=js-to-ts-converter@0.18.2 -- js-to-ts-converter teste/conversao-typescript/js-to-ts-converter/src
```
