# Exercícios · Parte 6 · Roteamento e coexistência

## 6.1 O que é roteamento?

### Exercício 1

Um roteador tem esta tabela:

- `2001:db8::/32` via R1
- `2001:db8:cafe::/48` via R2
- `2001:db8:cafe:7::/64` via R3
- `::/0` via R4

Para qual próximo salto ele manda pacotes com destino a) `2001:db8:cafe:7::9`, b) `2001:db8:cafe:8::1`, c) `2001:db8:1::1` e d) `2800:3f0::1`?

**Resolução.** Vale a entrada de prefixo mais longo que combina com o destino. a) R3 (combinam as quatro; a /64 é a mais específica). b) R2 (o quarto grupo é 8, então a /64 não combina; a /48 é a mais específica). c) R1 (só a /32 e a rota padrão combinam). d) R4 (só a rota padrão combina).

### Exercício 2

A tabela de um notebook tem `2001:db8:5:1::/64 dev wlan0`, `fe80::/64 dev wlan0` e `default via fe80::1 dev wlan0`. Para cada destino, diga se a entrega é direta ou pelo gateway: a) `2001:db8:5:1::30`; b) `2001:db8:5:2::30`; c) `fe80::77`.

**Resolução.** a) Direta: o destino está na rede `2001:db8:5:1::/64`. b) Pelo gateway: o quarto grupo é 2, então o destino está em outra rede, e só a rota padrão combina. c) Direta: é um link-local do mesmo enlace.

### Exercício 3

Qual é a diferença entre "rota padrão" e "gateway"?

**Resolução.** A rota padrão (`::/0`) é uma entrada da tabela que combina com qualquer destino e é usada quando nenhuma outra serve. O gateway é o roteador para onde essa rota aponta. Um roteador de verdade tem muitas rotas para muitos vizinhos; a rota padrão é só uma delas.

## 6.2 Comunicação entre redes

### Exercício 1

Um `traceroute -6` até um servidor mostrou cinco linhas: quatro roteadores e, na última, o próprio servidor. Se o pacote saiu do notebook com limite de saltos igual a 64, com que valor ele chega ao servidor?

**Resolução.** Com 60. Cada um dos quatro roteadores do caminho diminui o valor em 1 (64 − 4 = 60); o servidor, na última linha, é o destino e não encaminha o pacote.

### Exercício 2

Um pacote sai de um notebook com IPv4 e IPv6 e passa pelo roteador de casa a caminho da Internet. Que endereço de origem o pacote tem depois do roteador, no IPv4 e no IPv6?

**Resolução.** No IPv4, o roteador troca o endereço privado do notebook pelo endereço público da casa (NAT), e o pacote segue com o endereço do roteador. No IPv6, o pacote segue com o próprio endereço global do notebook: o roteador encaminha sem alterar origem nem destino.

### Exercício 3

Em quais pontos do caminho de ida e volta de um pacote, do notebook até um servidor e de volta, acontece um Neighbor Solicitation (ou uma consulta ao cache de vizinhos)? Para quê?

**Resolução.** No notebook, para descobrir o MAC do roteador de casa (o gateway). No último roteador antes do servidor, para descobrir o MAC do servidor. Na volta, no roteador de casa, para descobrir o MAC do notebook. Sempre que um pacote é entregue a alguém no mesmo enlace, é preciso conhecer o endereço físico dele.

## 6.3 Rotas

### Exercício 1

Diga a origem de cada rota, pelo campo `proto`:

a) `2001:db8:1:2::/64 dev eth0 proto kernel metric 256`\
b) `default via fe80::1 dev eth0 proto ra metric 1024`\
c) `2001:db8:9::/48 via 2001:db8:ff::9 dev eth0 proto static`\
d) `2001:db8:100::/40 via fe80::5 dev eth1 proto bgp`

**Resolução.** a) Conectada, criada quando a interface recebeu o endereço. b) Aprendida por Router Advertisement. c) Estática, configurada à mão. d) Dinâmica, aprendida pelo protocolo BGP.

### Exercício 2

Uma escola tem o roteador R1, ligado à Internet, e o roteador R2, que atende o laboratório `2001:db8:a:30::/64`. Os dois se falam pelo enlace `2001:db8:a:fe::/64`, em que R1 tem `2001:db8:a:fe::1` e R2 tem `2001:db8:a:fe::2`. Escreva as rotas estáticas (comandos Linux) que R1 e R2 precisam.

**Resolução.** Em R1, uma rota para o laboratório via R2: `ip -6 route add 2001:db8:a:30::/64 via 2001:db8:a:fe::2`. Em R2, a rota padrão via R1: `ip -6 route add default via 2001:db8:a:fe::1`.

### Exercício 3

Uma tabela tem duas rotas para o mesmo prefixo, uma com `metric 100` e outra com `metric 600`. Qual é usada? Para que serve ter as duas?

**Resolução.** A de métrica 100: entre rotas iguais, a de menor métrica ganha. A outra fica como alternativa e passa a ser usada se a primeira deixar de existir, por exemplo se uma interface cair.

### Exercício 4

Por que a rota `ip -6 route add 2001:db8:9::/48 via fe80::9` não funciona, mas a rota `ip -6 route add 2001:db8:9::/48 via 2001:db8:ff::9` funciona?

**Resolução.** Um próximo salto link-local exige a interface (`via fe80::9 dev eth0`), porque o mesmo `fe80::9` pode existir em vários enlaces. Com um próximo salto global, o sistema descobre a interface sozinho, pela rota conectada da rede `2001:db8:ff::/64`.

## 6.4 Conceitos relacionados ao roteamento IPv6

### Exercício 1

Associe cada protocolo de roteamento à situação em que é usado: OSPFv3, IS-IS, RIPng, BGP. Situações: entre organizações, na Internet inteira; dentro de um campus ou provedor; dentro de grandes provedores; em redes pequenas (hoje raro).

**Resolução.** BGP: entre organizações, na Internet inteira. OSPFv3: dentro de um campus ou provedor. IS-IS: dentro de grandes provedores. RIPng: redes pequenas, hoje raro.

### Exercício 2

Um provedor recebeu `2804:14d::/32` e entregou um /56 a cada um dos seus 10 mil clientes. Quantos prefixos ele precisa anunciar ao resto da Internet? Por quê?

**Resolução.** Um só: `2804:14d::/32`. Todas as redes dos clientes estão dentro desse bloco, e o resto do mundo só precisa saber que ele pertence àquele provedor; o detalhe de cada cliente fica dentro da rede do provedor. Isso é a agregação de rotas.

### Exercício 3

Numa empresa, o `ping` e as páginas pequenas funcionam por IPv6, mas downloads grandes "travam". Um firewall foi configurado recentemente. Qual é a causa provável?

**Resolução.** O firewall deve estar bloqueando a mensagem ICMPv6 "pacote grande demais". Sem ela, a origem não descobre o tamanho máximo do caminho (Path MTU Discovery): os pacotes grandes são descartados no caminho e a conexão trava, enquanto pacotes pequenos passam normalmente.

### Exercício 4

Explique como duas características do cabeçalho IPv6, o tamanho fixo e a ausência de checksum, facilitam o trabalho dos roteadores.

**Resolução.** Com tamanho fixo de 40 bytes, o roteador sabe exatamente onde está cada campo, sem calcular. Sem checksum, ele não precisa recalcular nada a cada salto, quando diminui o limite de saltos. As duas coisas tornam o encaminhamento mais rápido e previsível.

## 6.5 Convivendo com o IPv4: pilha dupla, túneis e NAT64

### Exercício 1

Indique o mecanismo de transição mais adequado:

a) uma empresa recebe IPv4 e IPv6 nativos do provedor;\
b) uma universidade só tem IPv4 do provedor e quer montar um laboratório com IPv6;\
c) uma operadora de celular com rede só IPv6 precisa que os clientes acessem sites só IPv4;\
d) um provedor com rede interna só IPv6 precisa entregar IPv4 aos clientes.

**Resolução.** a) Pilha dupla. b) Um túnel 6in4 (ou 6rd, se oferecido pelo provedor). c) NAT64 com DNS64. d) DS-Lite ou MAP.

### Exercício 2

Um site só tem o registro A `198.51.100.10`. Que endereço o DNS64 sintetiza, usando o prefixo `64:ff9b::/96`? Escreva-o também com os grupos em hexadecimal.

**Resolução.** `64:ff9b::198.51.100.10`. Em hexadecimal, cada número do IPv4 vira dois dígitos: 198 = c6, 51 = 33, 100 = 64, 10 = 0a. O endereço fica `64:ff9b::c633:640a`.

### Exercício 3

Por que túneis de IPv6 sobre IPv4 costumam causar problemas de tamanho de pacote (MTU) e de latência?

**Resolução.** Porque o túnel coloca o pacote IPv6 dentro de um pacote IPv4, acrescentando cabeçalhos. Sobra menos espaço útil em cada pacote, e o caminho pode ficar mais longo, passando pelo ponto onde o túnel termina. Por isso, havendo IPv6 nativo, ele é sempre preferível.

### Exercício 4

Explique a frase "a pilha dupla é a ponte, não o destino".

**Resolução.** A pilha dupla permite migrar aos poucos, com cada protocolo funcionando de forma nativa. Mas ela não reduz o consumo de IPv4: cada dispositivo continua precisando de um endereço IPv4, que já acabou. Ela adia o problema; o destino é uma rede em que o IPv6 seja suficiente, com tradução (como o NAT64) apenas para o que ainda não migrou.

## 6.6 Próximos passos: o Laboratório de IPv6 do NIC.br

### Exercício 1

Um notebook mostra o endereço `2001:db8:77:4401:9b2e:41c7:d05a:3e8f/64` e o gateway `fe80::1`. Sabendo que a casa recebeu um bloco /56 do provedor, descreva tudo o que esse endereço revela: tipo, rede /64, bloco /56, origem do identificador e como o endereço foi obtido.

**Resolução.** É um endereço global unicast (aqui, do bloco de documentação), na rede `2001:db8:77:4401::/64`, que faz parte do bloco `2001:db8:77:4400::/56`. O identificador `9b2e:41c7:d05a:3e8f` não é curto nem tem `ff:fe`: é aleatório, provavelmente um endereço de privacidade. Foi montado por SLAAC a partir do prefixo anunciado num Router Advertisement, que veio do endereço link-local do roteador, `fe80::1`, o gateway.

### Exercício 2

Você quer ver, numa rede de verdade, a detecção de endereço duplicado e o Router Advertisement acontecendo. Que ferramentas usar e que seções deste manual revisar antes?

**Resolução.** Uma captura de pacotes com `tcpdump` (filtro `icmp6`) ou com o Wireshark (filtro `icmpv6`), por exemplo nas experiências do Laboratório de IPv6 do NIC.br, que tem uma máquina virtual pronta. Antes, vale revisar as seções 5.1 (NDP) e 5.2 (SLAAC).

### Exercício 3

Depois deste manual, quais documentos técnicos (RFCs) você leria para aprofundar o endereçamento, a descoberta de vizinhos e a definição do protocolo?

**Resolução.** A RFC 4291, sobre endereçamento; a RFC 4861, sobre Neighbor Discovery; e a RFC 8200, que define o IPv6. Todas estão em datatracker.ietf.org.
