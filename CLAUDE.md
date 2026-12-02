## Development

When starting the dev server, use background mode:

```
astro dev --background
```

Manage the background server with `astro dev stop`, `astro dev status`, and `astro dev logs`.

## Documentation

Full documentation: https://docs.astro.build

Consult these guides before working on related tasks:

- [Adding pages, dynamic routes, or middleware](https://docs.astro.build/en/guides/routing/)
- [Working with Astro components](https://docs.astro.build/en/basics/astro-components/)
- [Using React, Vue, Svelte, or other framework components](https://docs.astro.build/en/guides/framework-components/)
- [Adding or managing content](https://docs.astro.build/en/guides/content-collections/)
- [Adding styles or using Tailwind](https://docs.astro.build/en/guides/styling/)
- [Supporting multiple languages](https://docs.astro.build/en/guides/internationalization/)

## Testes (regra fixa, vale em toda sessão)

- Antes de qualquer commit, rodar `npm run build` e `npm test` completos (`npm test` roda os testes de unidade com Vitest e os de ponta a ponta com Playwright, em 1920 x 1080, 1366 x 768 e 390 x 844, temas claro e escuro).
- Nunca fazer push com teste falhando. Se algo quebrou, corrigir antes.
- Ao corrigir um bug, primeiro escrever um teste que reproduz o bug (e vê-lo falhar), depois corrigir.
- Só atualizar as capturas de referência (`npm run test:visual:atualizar`, pasta `tests/e2e/__capturas__`) quando a mudança visual for intencional, e dizer quais telas mudaram.
- Ao terminar, informar: quantos testes passaram e quais telas mudaram visualmente.

Onde fica cada coisa:

- `tests/unidade/`: caixa branca (Vitest). `*.node.test.ts` rodam no Node; os outros num Chromium de verdade (layout real para a paginação).
- `tests/e2e/`: caixa preta (Playwright), o site como a pessoa usa. `livro-inteiro.spec.ts` percorre o manual inteiro página por página; `visual.spec.ts` compara as capturas de referência; `acessibilidade.spec.ts` roda o axe.
- Relatório HTML do Playwright: `playwright-report/index.html`.
- Chromium já instalado na máquina: `PW_CHROMIUM=/caminho/do/chrome npm test`.

## Regras de trabalho neste projeto

1. Não decida nada sozinho. Se o pedido tiver mais de uma interpretação ou exigir uma escolha que não foi pedida (visual, comportamento, texto, estrutura), pare e pergunte antes de implementar.
2. Antes de alterar, registre como está: capturas de tela das telas afetadas, no computador (1920 x 1080 e 1366 x 768) e no celular (390 x 844), nos temas claro e escuro.
3. Depois de alterar, tire as mesmas capturas e compare com as de antes. Mostre a comparação lado a lado e diga o que mudou, incluindo qualquer mudança que não foi pedida.
4. Rode todos os testes (`npm run build` e `npm test`) antes de cada commit. Nunca faça push com teste falhando.
5. Ao corrigir um bug, primeiro escreva um teste que reproduz o bug, depois corrija.
6. Mexa só no que foi pedido. Se perceber outro problema, avise, mas não corrija sem autorização.
7. No final, informe: o que mudou, quantos testes passaram e onde estão as capturas de antes e depois.
