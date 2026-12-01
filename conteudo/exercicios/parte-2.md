# Exercícios · Parte 2 · Conhecendo o IPv6

## 2.1 O que é IPv6?

### Exercício 1

O endereço IPv6 tem 128 bits, quatro vezes os 32 bits do IPv4. Isso quer dizer que o IPv6 tem quatro vezes mais endereços? Explique.

**Resolução.** Não. Cada bit a mais dobra a quantidade de endereços. O IPv6 tem 2^128 endereços e o IPv4 tem 2^32; a diferença é de 2^96 vezes (2^128 dividido por 2^32), um número astronomicamente maior que quatro.

### Exercício 2

Qual é o trabalho que o IPv6 faz em uma rede? Ele é o mesmo trabalho do IPv4?

**Resolução.** É o mesmo trabalho: colocar em cada pacote um endereço de origem e um de destino e permitir que os roteadores encaminhem o pacote até o destino. O que muda é o tamanho do endereço e a forma como o protocolo foi desenhado.

### Exercício 3

Em um endereço IPv6, como os 128 bits costumam ser divididos? O que cada parte permite?

**Resolução.** Em duas metades de 64 bits. A primeira identifica a rede e permite organizar a Internet inteira de forma hierárquica, com folga. A segunda identifica o dispositivo dentro da rede e é grande o suficiente para ele gerar o próprio endereço sem consultar ninguém, base da autoconfiguração.

## 2.2 Por que o IPv6 surgiu?

### Exercício 1

O que é a IETF? Cite um documento publicado por ela que aparece na linha do tempo da seção e diga do que ele trata.

**Resolução.** A IETF é a organização que define os padrões técnicos da Internet. Seus documentos são as RFCs. Exemplos: a RFC 791 (definição do IPv4, 1981), a RFC 1883 (primeira especificação do IPv6, 1995), a RFC 2460 (revisão de 1998) e a RFC 8200 (especificação atual do IPv6, 2017).

### Exercício 2

Um provedor regional pergunta: "Se eu desligar o IPv4 amanhã e deixar só o IPv6, meus clientes vão continuar acessando todos os sites?" O que você responderia?

**Resolução.** Não. Os dois protocolos não conversam diretamente: um cliente só com IPv6 não alcança um servidor que só tem IPv4. Enquanto houver serviços apenas em IPv4, o provedor precisa manter os dois funcionando ao mesmo tempo, ou usar mecanismos de convivência.

### Exercício 3

Verdadeiro ou falso? Justifique: "Como o IPv6 foi criado nos anos 1990 e ainda convive com o IPv4, ele fracassou."

**Resolução.** Falso. A adoção foi lenta, mas aconteceu: o IPv6 é dominante nas redes de celular, nos grandes serviços (Google, YouTube, Netflix, Meta) e nos grandes provedores brasileiros. Em 2026, mais da metade dos acessos ao Google no mundo já chega por IPv6.

### Exercício 4

No Brasil, em que tipo de rede a adoção do IPv6 está mais avançada e em qual está mais atrasada? Onde deve acontecer boa parte do trabalho de implantação nos próximos anos?

**Resolução.** Está mais avançada nas grandes operadoras de celular e de banda larga e mais atrasada nos provedores regionais menores. É nesses provedores regionais que deve acontecer boa parte do trabalho de implantação.

## 2.3 Diferenças entre IPv4 e IPv6

### Exercício 1

Compare o que acontece quando um dispositivo novo entra em uma rede IPv4 e em uma rede IPv6, do ponto de vista de quem dá o endereço a ele.

**Resolução.** No IPv4, alguém precisa dar o endereço: um servidor DHCP ou uma pessoa configurando à mão. No IPv6, o dispositivo ouve o roteador anunciar o prefixo da rede e monta o próprio endereço (autoconfiguração); o DHCPv6 é opcional.

### Exercício 2

O IPv6 removeu o checksum (verificação de erro) do cabeçalho. Isso deixa os pacotes sem nenhuma verificação de erro? Explique.

**Resolução.** Não. As camadas de cima e de baixo do IP já fazem essa verificação. Repeti-la no IP era trabalho dobrado para cada roteador, e retirá-la deixa o processamento mais rápido.

### Exercício 3

Um pacote grande demais precisa atravessar um trecho do caminho que só aceita pacotes menores. O que acontece no IPv4? E no IPv6?

**Resolução.** No IPv4, um roteador no caminho pode cortar o pacote em pedaços (fragmentar). No IPv6, os roteadores não fragmentam: quem enviou descobre antes o tamanho máximo do caminho e, se precisar, fragmenta na origem. Isso tira trabalho dos roteadores.

### Exercício 4

Uma empresa anuncia que vai "migrar do IPv4 para o IPv6 neste fim de semana", desligando o IPv4 na segunda-feira. Que conceito da seção mostra o problema desse plano?

**Resolução.** A pilha dupla. Na prática, as redes rodam IPv4 e IPv6 ao mesmo tempo, e vão continuar assim por muitos anos, porque ainda há muitos serviços apenas em IPv4. O IPv6 é implantado ao lado do IPv4, e não no lugar dele de uma vez.

## 2.4 Principais características do IPv6

### Exercício 1

Coloque em ordem os passos da autoconfiguração (SLAAC):

a) o dispositivo junta o prefixo com o seu identificador e forma o endereço global;\
b) o roteador anuncia o prefixo da rede (Router Advertisement);\
c) o dispositivo cria um endereço link-local com o prefixo fe80::;\
d) o dispositivo confere se ninguém mais usa o endereço;\
e) o dispositivo pergunta se há um roteador na rede (Router Solicitation).

**Resolução.** c, e, b, a, d. Primeiro o endereço link-local; depois a pergunta ao roteador e a resposta com o prefixo; com o prefixo, o endereço global; por fim, a verificação de que ninguém mais o usa.

### Exercício 2

Um pacote sai do seu computador com limite de saltos igual a 64 e atravessa 5 roteadores até o destino. Com que valor ele chega? O que aconteceria se o valor chegasse a zero no meio do caminho?

**Resolução.** Chega com 59, porque cada roteador diminui o valor em 1. Se chegasse a zero, o roteador descartaria o pacote. Isso impede que um pacote perdido fique circulando para sempre.

### Exercício 3

No IPv4, muitas redes bloqueiam o ICMP sem grandes consequências. Por que fazer o mesmo com o ICMPv6 quebra uma rede IPv6?

**Resolução.** Porque no IPv6 o ICMPv6 é o que faz funcionar a autoconfiguração (a conversa entre dispositivo e roteador) e a descoberta de vizinhos. Sem ele, os dispositivos não conseguem montar o endereço nem encontrar uns aos outros.

### Exercício 4

No IPv4, planejar uma rede começa pela pergunta "quantos endereços eu preciso?". Por que no IPv6 a pergunta passa a ser "como eu organizo meus blocos?"

**Resolução.** Porque no IPv6 endereço não é escasso: cada rede recebe um bloco enorme e cada dispositivo pode ter vários endereços. A preocupação deixa de ser economizar e passa a ser distribuir os blocos de forma organizada, por exemplo por prédio ou setor.

## 2.5 O fim do broadcast: unicast, multicast e anycast

### Exercício 1

Uma rede tem 200 dispositivos, entre eles um único roteador. Um notebook novo pergunta se há um roteador na rede. Quantos dispositivos precisam processar a pergunta no IPv4, com broadcast? E no IPv6?

**Resolução.** No IPv4, com broadcast, todos os outros 199 dispositivos recebem e precisam abrir a pergunta. No IPv6, a pergunta vai para o grupo `ff02::2` (todos os roteadores), e só o roteador a recebe.

### Exercício 2

Classifique cada endereço como unicast ou multicast e diga o que ele representa: `2001:db8::10`, `fe80::1`, `ff02::2`.

**Resolução.** `2001:db8::10` é unicast (um endereço global de uma interface). `fe80::1` é unicast (um endereço link-local, válido só no enlace). `ff02::2` é multicast: o grupo de todos os roteadores do enlace.

### Exercício 3

Verdadeiro ou falso? Justifique: "Um pacote pode ter `ff02::1` como endereço de origem."

**Resolução.** Falso. Endereços que começam com `ff` são sempre multicast e só aparecem como destino. Um pacote sempre parte de um endereço unicast.

### Exercício 4

Por que o anycast é uma boa escolha para os servidores raiz do DNS, que recebem consultas do mundo inteiro?

**Resolução.** Porque vários servidores, em lugares diferentes, compartilham o mesmo endereço, e cada consulta vai automaticamente para o mais próximo de quem perguntou. A resposta chega mais rápido e o trabalho fica distribuído entre as "filiais".
