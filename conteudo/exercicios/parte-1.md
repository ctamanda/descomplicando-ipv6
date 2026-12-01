# Exercícios · Parte 1 · Introdução às redes

Questões do Apêndice A sobre o conteúdo geral de cada seção. São diferentes dos
quadros "Vamos praticar" do manual. Formato: "## N.M Título da seção", depois
"### Exercício N", o enunciado e "**Resolução.**" com a resposta.

## 1.1 O que é uma rede?

### Exercício 1

Explique, com suas palavras, a diferença entre uma rede local e a Internet. Use como exemplo a rede de uma escola.

**Resolução.** A rede local liga os dispositivos de um mesmo lugar, como os computadores, impressoras e celulares de uma escola ligados ao roteador dela. A Internet é a ligação dessa rede local (e de milhões de outras) às redes de provedores, empresas, universidades e governos do mundo todo: uma rede de redes, e não uma rede única.

### Exercício 2

Verdadeiro ou falso? Justifique: "Só computadores podem fazer parte de uma rede."

**Resolução.** Falso. Qualquer dispositivo capaz de trocar informação pode ser um host da rede: celulares, tablets, impressoras, câmeras, televisões, relógios. Há ainda dispositivos que existem só para a rede funcionar, como o roteador.

### Exercício 3

Na analogia dos correios usada no manual, o que corresponde ao roteador? E o que corresponde ao endereço escrito no envelope?

**Resolução.** O roteador corresponde às agências e aos centros de distribuição, que leem o envelope e mandam a carta na direção certa, sem precisar conhecer remetente nem destinatário. O endereço no envelope corresponde ao endereço que todo pacote carrega, o endereço IP, assunto das próximas seções.

### Exercício 4

Por que redes de fabricantes e países diferentes conseguem formar uma única Internet?

**Resolução.** Porque todas seguem as mesmas regras de comunicação, os protocolos. O mais importante deles é o protocolo IP. Sem regras comuns, cada rede falaria a sua própria "língua" e não conseguiria trocar informação com as outras.

## 1.2 Como os dispositivos se comunicam?

### Exercício 1

Um pacote tem cabeçalho e corpo. Em um pacote que leva um pedaço de uma foto, o que vai em cada parte?

**Resolução.** No cabeçalho vão os dados de controle, entre eles o endereço de origem (quem enviou) e o de destino (para quem vai). No corpo vai o conteúdo em si: o pedacinho da foto.

### Exercício 2

O celular e a TV da sua casa estão ligados ao mesmo roteador. Quando o celular manda um vídeo para a TV, os pacotes precisam passar pelo provedor de Internet? Explique.

**Resolução.** Não. Os dois estão na mesma rede local e conseguem trocar pacotes diretamente. Os pacotes só precisam sair para o provedor quando o destino está em outra rede, como o servidor de um aplicativo.

### Exercício 3

Coloque em ordem as etapas de um e-mail enviado do seu notebook até o servidor de e-mail:

a) os roteadores do provedor e de outras redes encaminham os pacotes até a rede do servidor;\
b) o sistema do notebook corta a mensagem em pacotes;\
c) o servidor junta os pacotes e reconstrói a mensagem;\
d) os pacotes vão pelo Wi-Fi até o roteador da casa;\
e) cada pacote recebe o endereço do notebook como origem e o do servidor como destino.

**Resolução.** b, e, d, a, c. Primeiro a mensagem é dividida em pacotes e endereçada; depois os pacotes saem pelo roteador da casa e seguem de roteador em roteador até o servidor, que os junta de novo.

### Exercício 4

Por que é possível trocar o IPv4 pelo IPv6 sem trocar o aplicativo de mensagens nem o Wi-Fi?

**Resolução.** Porque as redes são organizadas em camadas, e cada camada cuida de uma tarefa. O IP é a camada que endereça e encaminha os pacotes. O aplicativo e o Wi-Fi ficam em outras camadas, então a versão do IP pode mudar sem que eles precisem mudar.

## 1.3 O que é um endereço IP?

### Exercício 1

Um notebook está ligado ao Wi-Fi e, ao mesmo tempo, a um cabo de rede. Quantos endereços IP ele tem? Por quê?

**Resolução.** Dois. O endereço IP é atribuído a cada interface de rede, e o notebook está usando duas: a placa de Wi-Fi e a porta de cabo.

### Exercício 2

Explique a diferença entre endereço MAC e endereço IP. Crie uma analogia diferente da campainha usada no manual.

**Resolução.** O MAC é gravado na placa pelo fabricante e identifica a placa em si; serve para os dispositivos se reconhecerem dentro da mesma rede local. O IP diz onde a placa está na rede e é o que permite chegar a ela de qualquer lugar. Analogia possível: o MAC é o número do chassi de um carro, que não muda; o IP é o endereço da garagem onde o carro está estacionado agora.

### Exercício 3

Duas casas vizinhas têm, cada uma, uma impressora com o endereço `192.168.0.30`. Isso causa conflito? Explique.

**Resolução.** Não. `192.168.0.30` é um endereço privado, que vale só dentro de cada rede local e nunca sai para a Internet. Cada casa é uma rede diferente, então o mesmo endereço pode se repetir em todas elas.

### Exercício 4

Seu celular, com endereço `192.168.0.15`, acessa um site. Qual endereço de origem o servidor do site vê nos pacotes: o do celular ou outro? Por quê?

**Resolução.** Outro: o endereço público do roteador da casa. Na saída para a Internet, o roteador troca o endereço privado do celular pelo seu endereço público (NAT) e faz a troca inversa quando a resposta volta.

## 1.4 O que é IPv4?

### Exercício 1

Converta para decimal o endereço `10101100 . 00010000 . 00000001 . 00001010`.

**Resolução.** `172.16.1.10`. Bloco a bloco: 10101100 = 128 + 32 + 8 + 4 = 172; 00010000 = 16; 00000001 = 1; 00001010 = 8 + 2 = 10.

### Exercício 2

Escreva em binário (8 bits por parte) o endereço `10.0.0.255`.

**Resolução.** `00001010 . 00000000 . 00000000 . 11111111`. O 10 é 8 + 2; o 255 é a soma de todos os oito bits ligados (128 + 64 + 32 + 16 + 8 + 4 + 2 + 1).

### Exercício 3

Por que cada uma das quatro partes de um endereço IPv4 vai de 0 a 255, e não de 0 a 999?

**Resolução.** Porque cada parte é um bloco de 8 bits. Com 8 bits há 2^8 = 256 combinações, que vão de 00000000 (0) a 11111111 (255). Um número como 300 precisaria de mais de 8 bits.

### Exercício 4

Imagine que o IPv4 tivesse 33 bits em vez de 32. Quantos endereços existiriam? O que isso mostra sobre o efeito de cada bit a mais?

**Resolução.** 2^33 = 8.589.934.592 endereços, o dobro dos 4.294.967.296 de 32 bits. Cada bit a mais dobra a quantidade de endereços possíveis.

## 1.5 Como o IPv4 é utilizado?

### Exercício 1

Para o endereço `10.1.2.30/24`, indique a parte da rede, a parte do dispositivo e a faixa de endereços que os dispositivos dessa rede podem usar.

**Resolução.** Com /24, os três primeiros números são a rede: `10.1.2`. A parte do dispositivo é o último número, 30. Os dispositivos podem usar de `10.1.2.1` a `10.1.2.254`.

### Exercício 2

Escreva a máscara `255.255.0.0` na notação com barra. Explique como chegou à resposta.

**Resolução.** `/16`. Cada 255 é um bloco de 8 bits ligados; dois blocos de 255 somam 16 bits que identificam a rede. Os dois zeros são a parte do dispositivo.

### Exercício 3

Um celular com endereço `192.168.0.15/24` vai mandar pacotes para `192.168.0.40` e para `200.160.4.6`. Em cada caso, ele entrega o pacote direto ao destino ou ao gateway padrão? Por quê?

**Resolução.** Para `192.168.0.40`, direto: os três primeiros números (`192.168.0`) são iguais aos do celular, então o destino está na mesma rede. Para `200.160.4.6`, ao gateway padrão: o destino está em outra rede, e é o roteador que encaminha os pacotes para fora.

### Exercício 4

Você digita `nic.br` no navegador. Descreva o que acontece antes de o primeiro pacote ser enviado ao site.

**Resolução.** O dispositivo pergunta ao servidor DNS qual é o endereço IP de `nic.br`. O DNS responde com o número, e só então o dispositivo monta os pacotes com esse endereço como destino. Sem essa tradução, o navegador não saberia para onde mandar os pacotes.

## 1.6 Limitações do IPv4

### Exercício 1

Coloque em ordem a cadeia de distribuição dos endereços IP, do topo até o cliente: provedor, LACNIC, cliente, IANA. Diga o que cada um entrega ao seguinte.

**Resolução.** IANA, LACNIC, provedor, cliente. A IANA entrega grandes blocos aos registros regionais (o LACNIC é o da América Latina), que entregam blocos menores a provedores e empresas, que por sua vez dão endereços aos clientes.

### Exercício 2

Um provedor tem 10 mil endereços IPv4 e 25 mil clientes. No horário de maior uso, 8 mil clientes estão conectados ao mesmo tempo. É possível atender todos? Qual dos remendos estudados torna isso possível?

**Resolução.** Sim. Com DHCP, os endereços são emprestados só enquanto o cliente está conectado e recolhidos quando ele sai. Como nunca há mais de 8 mil conectados ao mesmo tempo, os 10 mil endereços bastam.

### Exercício 3

Você quer ver, pelo celular, a câmera de segurança da sua casa enquanto está na rua. A casa usa NAT. Por que isso é difícil? O que muda com o IPv6?

**Resolução.** Com NAT, a câmera tem só um endereço privado, e ninguém de fora consegue iniciar uma conexão com ela; é preciso configurar truques no roteador ou usar um serviço intermediário. Com IPv6, a câmera pode ter um endereço público próprio, e a comunicação direta, ponta a ponta, volta a ser possível (com o firewall decidindo o que é permitido).

### Exercício 4

Qual é a diferença entre o NAT da sua casa e o CGNAT? Por que o CGNAT piora a situação?

**Resolução.** No NAT da casa, o roteador troca os endereços privados dos dispositivos por um endereço público da casa. No CGNAT, o próprio provedor faz NAT na rede dele, e o roteador da casa recebe um endereço privado do provedor. São duas traduções seguidas, com centenas de clientes atrás de um único endereço público: mais lentidão e mais serviços que deixam de funcionar.
