# Relatório da rodada final

Data: 3 de dezembro de 2026, madrugada (rodada feita sozinha, sem perguntas, pelas regras da mensagem).

Resumo: os cinco itens da lista ficaram **feitos** e publicados, item por item, cada um com o seu commit e o teste rápido aprovado antes do push. Nenhum item precisou ser desfeito e o plano B do celular (fade de 250 ms) não foi usado. Uma limitação importante: **o WebKit (motor do Safari) não pôde ser instalado neste ambiente** (a rede bloqueou o download), então o celular foi testado no Chromium simulando o iPhone 13. Vale abrir o site no iPhone antes de sábado (ver "O que conferir no iPhone", no fim).

Site publicado: https://ctamanda.github.io/descomplicando-ipv6/

## Itens da lista

| Item | Situação | Commit |
| --- | --- | --- |
| 1. Abertura no computador, tema escuro | feito | `454a373` |
| 2. Abertura e fechamento no celular | feito (sem plano B) | `5a77319` |
| 3. Fechar o manual no computador, igual ao protótipo | feito | `7cec55e` (e o ajuste do teste em `49fa138`) |
| 4. Aviso das Referências | já existia (publicado na rodada anterior, `9b797b7`); conferido, sem alteração | nenhum |
| 5. Acabamento do tema escuro no computador | feito | `e7f2e76` |
| Regras permanentes no CLAUDE.md | feito | `1b372f1` |

As medidas abaixo foram feitas quadro a quadro (requestAnimationFrame e `getBoundingClientRect`) com `scripts/gravar-animacoes.mjs`, em 1366 x 768 no computador e no iPhone 13 (390 x 844) no celular, temas claro e escuro.

### 1. Abertura no computador (tema escuro e tamanho)

O que mudou:

- As folhas, a página da direita e a espessura do livro usam a cor do papel do tema (`--pagina`). No tema claro as cores são exatamente as de antes.
- Em movimento, o livro tem o formato e o tamanho da capa (proporção de cerca de 0,71, até 58% da altura da tela) e fica inteiro dentro da tela em todos os quadros. `scale3d` em todo o caminho.
- No fim, de frente, as folhas lisas passam para a proporção da dupla e o livro cresce por igual até ela, enquanto o texto do leitor aparece; o último quadro coincide com o leitor (diferença entre quadros no fim: 0).
- Folhas mais leves: 5 folhas lisas além da capa (antes eram 7).

Medidas (antes, depois; o antes foi medido de novo no fim da noite com o medidor final, no código do começo da noite):

- clarão branco no tema escuro: até 69% dos pixels quase brancos num quadro, agora 0,5% (só o texto claro);
- livro fora da tela: 20 e 21 quadros (o livro chegava a 117 e 119% da altura da tela), agora 0;
- saltos acima de 8% entre quadros: nenhum a 60 quadros por segundo (os que o medidor acusou foram quadros perdidos pelo ambiente, de 30 a 50 ms).

Comparação (protótipo, antes, depois): `relatorio-rodada-final/item1-abertura-computador-claro.png` e `item1-abertura-computador-escuro.png`.

### 2. Abertura e fechamento no celular

O que mudou:

- A página do zoom tem exatamente o tamanho da tela de leitura: medida com `visualViewport` no toque e conferida no leitor de verdade (do cabeçalho até a barra inferior) assim que ele fica pronto. O zoom termina preenchendo a tela, com a barra inferior já no lugar (ela entra com fade nos últimos 200 ms do zoom).
- A página do zoom leva só a parte visível do leitor, na mesma posição de rolagem. Achei a causa do "tranco" e do "Conceito-chave cortado": os blocos que surgem com fade ao rolar (classe `surgir`) iam invisíveis para a cópia e apareciam de repente na troca. Agora eles já vão prontos, e a cada quadro a cópia acompanha a posição real do leitor; a troca no fim fica invisível, também no "Continuar de onde parei" (testado com a seção 1.1 rolada até o "Você sabia?").
- Folhas leves: no máximo 4 (a capa e 3 folhas lisas na cor do papel), sem sombras nem sombreados animados.
- A linha de progresso amarela e a barra não aparecem antes de a animação terminar; no fechar, somem com fade logo no começo (elas ficam por cima da cena).
- A capa vai do lugar dela até o centro de forma contínua e a miniatura aberta fica centralizada na tela de leitura (medido: livro inteiro dentro da tela e centralizado até o zoom).
- O fechamento faz o caminho inverso com os mesmos cuidados.

Medidas no Chromium (iPhone 13 simulado): 60 quadros por segundo, nenhum salto (antes: 1 ou 2 por animação), nenhum quadro vazio, nada fora da tela antes do zoom, último quadro igual ao leitor (diferença de 0,4%, a linha de progresso entrando com fade).

Comparação (protótipo, antes, depois): `relatorio-rodada-final/item2-celular-abrir-claro.png`, `item2-celular-abrir-escuro.png`, `item2-celular-fechar-claro.png`, `item2-celular-fechar-escuro.png`.

Plano B: não foi necessário no Chromium. Como o Safari não pôde ser testado aqui, ele continua pronto para ser aplicado se o iPhone mostrar salto, tranco, espaço vazio ou travamento.

### 3. Fechar o manual no computador (igual ao protótipo)

O que mudou, num movimento só de cerca de 1,1 s, sem pausa:

1. (0 a 280 ms) abas, barra e o texto das páginas somem com fade enquanto a dupla diminui até um livro aberto pequeno, centralizado, com a proporção da capa (no máximo 58% da altura da tela). O texto some antes de a proporção mudar, então nada distorce.
2. (260 a 710 ms) a metade esquerda fecha por cima da direita, girando na lombada, com a capa por fora.
3. (a partir de 600 ms) sem parar, o livro fechado desliza e encolhe direto até o lugar exato da capa da página inicial (FLIP, só `transform`), sem passar pelo centro.
4. O texto da página inicial aparece com fade enquanto a capa chega; no último quadro a capa animada está sobre a capa real (diferença de no máximo 1,5 px, testada).

Por que antes havia a pausa de 0,5 s e o salto no fim: o livro esperava a página inicial carregar para saber onde estava a capa. Agora a página inicial guarda o lugar da capa (por tamanho de janela) e o leitor deixa a página inicial pré-carregada; o livro vai direto para lá e, se a medida real for diferente, o destino é corrigido no caminho.

Medidas (antes, depois): livro fora da tela em 8 e 9 quadros (chegava a 120% da altura da tela, grande e quase quadrado), agora 0; saltos a 60 quadros por segundo, 1 e 2, agora 0; nenhuma pausa no caminho até a capa (testado); fim sem salto (diferença entre quadros cai suavemente até 0).

Decisão registrada: em 1366 x 768 a capa da página inicial ocupa 76% da altura da tela. A regra "nunca maior que 60%" e a regra "o último quadro exatamente sobre a capa real" não cabem juntas nesse tamanho; ficou assim: o livro em movimento tem no máximo 58% da altura e só no pouso cresce até o tamanho da capa real.

Comparação (protótipo, antes, depois): `relatorio-rodada-final/item3-fechar-computador-claro.png` e `item3-fechar-computador-escuro.png`.

### 4. Aviso das Referências

Já existia (publicado na rodada anterior) e cumpre tudo: rótulo "NA PRÓXIMA PÁGINA" em maiúsculas espaçadas, título "Referências" em Fraunces, a linha "Os livros, artigos e RFCs usados para escrever este manual.", a seta deslizando e voltando (2 s por ciclo, parada com `prefers-reduced-motion`) e o fade ao chegar na página. Nada foi alterado. Ele só aparece quando o Download termina numa página da esquerda (em 1920 x 1080, por exemplo; em 1366 x 768 não há página em branco ali).

Capturas: `relatorio-rodada-final/item4-aviso-referencias-1920x1080-claro.png` e `-escuro.png`.

### 5. Acabamento do tema escuro no computador

Só cores, só no tema escuro e só no livro de duas páginas (64rem ou mais). Valores usados (os pedidos; contraste do texto conferido, mínimo de 5,25:1):

1. Bordas das folhas: linhas `#1f3d66` e `#17345a`, mais escuras na borda de fora (degradê preto a 30%), contorno `#0d2442`, sem branco.
2. Fundo `#0b1f3a`, página `#132c4f`, sombra do livro `0 24px 48px rgba(0,0,0,.45)`.
3. Dobra do meio: sombra em degradê de `rgba(0,0,0,.35)` até transparente, 40 px para cada lado, com o vinco no centro.
4. Texto do corpo `#dfe7f1` (11,2:1); títulos continuam brancos.
5. Abas: partes `#17365f` com número `#9cc3ee`; apêndices `#3a3216` com letra `#F2B705`; Sumário `#163d2c` com ícone `#7fdca8`; aba atual com a cor cheia (partes `#2f6db3` com texto branco, apêndices `#F2B705` com texto `#123C6B`, Sumário `#2FB36A` com ícone escuro).
6. Caixas: borda colorida mantida; fundos "Atenção" `rgba(242,183,5,.10)`, "Você sabia?" `rgba(255,255,255,.04)`, "Vamos praticar" e "Conceito-chave" `rgba(47,179,106,.10)`, "Exemplo" `rgba(93,127,168,.12)`.
7. Barra inferior, setas, "Ver gabarito", glossário, exercícios e quiz: conferidos no escuro; não há branco puro chapado neles (o branco que sobra é o dos títulos, permitido), então não foi preciso mudar nada além das cores acima.

Achado: as regras escuras antigas das bordas das folhas e da sombra do livro nunca funcionavam (o seletor era `:root .js`, mas a classe `js` fica no próprio `<html>`), por isso as listras saíam brancas. As novas usam `:root.js`.

O que não mudou (conferido pixel a pixel): o tema claro inteiro e o celular, nos dois temas. Efeito colateral pequeno: o CSS do livro faz parte do mesmo pacote de estilos da página inicial, então o fundo da página inicial no escuro do computador passou de `#0b2140` para `#0b1f3a` (diferença de no máximo 8 níveis de cor, imperceptível).

Capturas de referência dos testes atualizadas (mudança intencional): todas as telas do teste visual no tema escuro em 1920 x 1080 e 1366 x 768.

Comparação claro e escuro lado a lado, dupla 149 e 150 (em 1920 x 1080): `relatorio-rodada-final/item5-dupla-149-150-claro-x-escuro-1920x1080.png` (e `-1366x768.png`, onde a mesma seção cai nas páginas 233 e 234). Escuro antes e depois: `item5-dupla-149-150-escuro-antes-x-depois-*.png`, `item5-detalhe-claro-escuroantes-escurodepois.png` e uma folha para cada tela (Conceito-chave, Você sabia?, Sumário, Glossário, Exercícios, Quiz).

## Teste completo

Feito uma vez, no fim da noite, no estado final do site.

**Testes automáticos** (`npm run build` e `npm test`: Vitest e Playwright em 1920 x 1080, 1366 x 768 e 390 x 844, claro e escuro):

- local: 52 testes de unidade passaram; de ponta a ponta, 739 passaram, 191 foram pulados (não valem naquele tamanho de tela) e 4 falharam. As 4 falhas eram o teste novo do formato do fechar no computador, que ficava instável com a máquina carregada (a troca de página segura quadros e atrasa o começo da animação). Isso já tinha feito a publicação dos itens 1, 2 e 5 ser pulada no GitHub. O teste foi corrigido (commit `3bd0039`: tempo da própria animação, pose lida da animação) e passou 100 vezes em 100 com 4 processos ao mesmo tempo;
- GitHub, no último commit do site e do relatório (`0933926`): 743 testes de ponta a ponta passaram, nenhum instável, e o deploy do GitHub Pages terminou sem erro. As publicações de cada item: item 3 publicado em `7cec55e`; itens 1, 2 e 5 publicados juntos em `e7f2e76` (a execução do item 2 tinha parado no teste instável do fechar, já corrigido; nada pior ficou publicado nesse meio tempo, o site seguiu na versão anterior).

**Fluidez com a CPU 4x mais lenta** (Chromium sem placa de vídeo, sem gravar vídeo; `scripts/gravar-animacoes.mjs lento`):

| Animação | Claro | Escuro | Tarefas acima de 50 ms |
| --- | --- | --- | --- |
| Abrir no computador | 42 q/s | 36 q/s | 211 ms; 53 e 219 ms |
| Fechar no computador | 44 q/s | 41 q/s | de 62 a 137 ms |
| Abrir no celular | 56 q/s | 59 q/s | 58 e 66 ms; nenhuma |
| Abrir no celular ("Continuar") | 59 q/s | 59 q/s | 56 ms; 67 ms |
| Fechar no celular | 58 q/s | 58 q/s | 65 ms; nenhuma |

Em todas: nenhum quadro fora da tela, nenhum quadro vazio, nenhum erro no console. Saltos a 60 quadros por segundo: nenhum no celular; no computador, 1 ou 2 por animação, só em quadros perdidos pela CPU lenta. Meta não atingida no computador (média de 50 q/s e nenhuma tarefa acima de 50 ms): ver "Problemas encontrados fora da lista".

**WebKit (Safari)**: não foi possível instalar neste ambiente (rede bloqueada); o celular foi testado no Chromium simulando o iPhone 13.

**Lighthouse no modo celular** (relatórios em `capturas/rodada-final/lighthouse/`):

| Página | Desempenho | Acessibilidade | Boas práticas | FCP | LCP | TBT | CLS | Peso total |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Página inicial | 99 | 100 | 100 | 1,5 s | 1,8 s | 20 ms | 0,001 | 142 KiB |
| Leitor (seção 2.2) | 98 | 100 | 100 | 1,7 s | 2,1 s | 0 ms | 0 | 166 KiB |

Tamanho: HTML da página inicial 45 KB (7 KB comprimido), HTML de uma seção do leitor 57 KB (11 KB comprimido); todo o JavaScript e CSS do site somam 214 KB sem compressão.

## Problemas encontrados fora da lista (não corrigidos)

1. **Fluidez no computador com a CPU 4x mais lenta.** Abertura e fechamento ficam em 36 a 44 quadros por segundo (meta: 50) e há tarefas longas de 53 a 219 ms durante a troca de página (montagem do leitor ou da página inicial). No celular simulado a média fica em 56 a 59 quadros por segundo, mas também há tarefas de 56 a 67 ms. Sem a CPU lenta, o computador fica em cerca de 52 a 56 quadros por segundo. Este ambiente não tem placa de vídeo (desenho por software), então os números de um computador comum devem ser melhores, mas as tarefas longas são reais: o caminho para melhorar seria repartir a montagem do leitor em pedaços menores durante a animação. Detalhes: `capturas/rodada-final/completo-cpu4x/medidas.json`.
2. **WebKit (Safari) não testado.** O download do WebKit foi bloqueado pela rede do ambiente (hosts `cdn.playwright.dev` e `playwright.download.prss.microsoft.com`). Para testar no Safari nas próximas sessões, esses hosts precisam ser liberados nas configurações do ambiente (Network access, Allowed domains).
3. **Tablet no tema escuro (768 a 1023 px).** O acabamento novo vale só no computador, como pedido; no tablet o escuro continua como antes (abas em mostarda escuro, página próxima da cor do fundo). As bordas das folhas ali não ficam brancas. Captura: `relatorio-rodada-final/tablet-900x700-escuro.png`.

## O que conferir no iPhone (Safari)

1. Abrir pela capa: a capa vai ao centro sem salto, a miniatura aberta fica no meio, o zoom termina enchendo a tela com a barra inferior no lugar.
2. Ler uma seção até o meio (por exemplo a 1.1, até o "Você sabia?"), voltar à página inicial pela logo e abrir de novo: a página aparece no mesmo ponto, sem tranco no fim.
3. Fechar pela logo: o livro volta para a capa sem salto.
4. Se algo falhar, o plano B (fade simples de 250 ms entre a página inicial e o manual, só no celular) é uma troca pequena e pode ser feita na próxima sessão.

## Onde estão as gravações e capturas

Versionadas, ao lado deste relatório (folhas de comparação, para usar como evidência): `relatorio-rodada-final/`.

Completas, na pasta local `capturas/rodada-final/` (fora do build e fora do Git, só neste ambiente):

- `antes/`: as animações como estavam no começo da noite (vídeos `.webm`, quadros a 24 por segundo e `medidas.json`);
- `item1-t2/`, `item2-t2/`, `item2-continuar/`, `item3-final/`: as animações depois de cada item;
- `completo-cpu4x/`: medidas do teste completo com a CPU 4x mais lenta;
- `tema-antes/` e `tema-depois/`: capturas do item 5 (1920 x 1080, 1366 x 768 e celular, claro e escuro);
- `comparacao/`: todas as folhas lado a lado;
- `lighthouse/`: relatórios do Lighthouse (HTML e JSON);
- `fora-da-lista/`: capturas dos problemas fora da lista.

Ferramentas novas no repositório: `scripts/teste-rapido.mjs` (teste rápido), `scripts/gravar-animacoes.mjs` (grava e mede as animações; `lento` para a CPU 4x mais lenta), `scripts/capturas-tema.mjs` (claro e escuro lado a lado).
