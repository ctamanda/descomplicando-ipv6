# Exercícios · Parte 5 · IPv6 na prática

## 5.1 ICMPv6 e Neighbor Discovery: como os dispositivos se descobrem

### Exercício 1

Associe cada frase à mensagem do NDP que a transmite: Router Solicitation (RS), Router Advertisement (RA), Neighbor Solicitation (NS) ou Neighbor Advertisement (NA).

a) "O endereço é meu; meu MAC é este."\
b) "Existe algum roteador aqui?"\
c) "Quem tem o endereço tal? Me diga seu MAC."\
d) "Sou um roteador; este é o prefixo da rede; use-me como gateway."

**Resolução.** a) NA; b) RS; c) NS; d) RA.

### Exercício 2

Calcule o grupo solicited-node do endereço `2001:db8:1:2:a8f1:3c9d:7e02:b641`.

**Resolução.** O grupo é formado pelo prefixo `ff02::1:ff00:0/104` mais os 24 últimos bits do endereço. Os dois últimos grupos são `7e02:b641`; os 24 últimos bits são os seis últimos dígitos hexadecimais, `02b641`. O grupo é `ff02::1:ff02:b641`.

### Exercício 3

Uma rede tem 300 dispositivos. Um deles precisa descobrir o MAC de um vizinho. Quantos dispositivos processam a pergunta no IPv4, com ARP? E no IPv6, com Neighbor Solicitation? Por quê?

**Resolução.** No IPv4, o ARP usa broadcast: todos os outros 299 dispositivos recebem e abrem a pergunta. No IPv6, o NS vai para o grupo solicited-node do endereço procurado, em que está inscrito praticamente só o dono daquele endereço; os demais nem processam a mensagem.

### Exercício 4

Um notebook gerou, por coincidência, o mesmo endereço que a impressora da rede já usa. Descreva o que acontece antes de o notebook começar a usar esse endereço.

**Resolução.** Antes de usar o endereço, o notebook faz a detecção de endereço duplicado (DAD): manda um Neighbor Solicitation perguntando por ele, com origem `::`. A impressora, que já tem o endereço, responde com um Neighbor Advertisement. Como alguém respondeu, o notebook não adota esse endereço.

## 5.2 Autoconfiguração (SLAAC)

### Exercício 1

Um Router Advertisement chega com as bandeiras A e O ligadas e M desligada. O que o dispositivo faz para obter o endereço e para obter as outras informações (como o DNS)?

**Resolução.** Com A ligada, ele monta o endereço por SLAAC, com o prefixo anunciado. Com M desligada, não pede endereço ao DHCPv6. Com O ligada, consulta o DHCPv6 só para outras informações, como os servidores DNS (modo stateless).

### Exercício 2

Depois da autoconfiguração, um notebook ficou com três endereços IPv6. Quais são eles, e qual é usado nas conexões que o próprio notebook inicia, como abrir um site?

**Resolução.** Um link-local (`fe80::` mais o identificador), um global estável (prefixo anunciado mais um identificador estável) e um global temporário (prefixo mais um identificador aleatório). As conexões que o notebook inicia usam o temporário, por privacidade.

### Exercício 3

Explique a diferença entre o tempo preferencial e o tempo de validade de um prefixo. Por que, numa rede normal, o endereço nunca chega a expirar?

**Resolução.** Durante o tempo preferencial, o endereço é usado normalmente; depois do tempo de validade, ele é descartado. Como o roteador repete o RA periodicamente, os dois prazos são renovados a cada anúncio, e o endereço não expira enquanto o roteador estiver ativo.

### Exercício 4

O provedor trocou o prefixo da sua casa. Como os dispositivos passam para o prefixo novo sem que ninguém mexa neles?

**Resolução.** O roteador passa a anunciar o prefixo novo com prazos normais e o prefixo antigo com prazo zero. Os dispositivos montam endereços com o prefixo novo e abandonam os do antigo, sozinhos.

## 5.3 DHCPv6

### Exercício 1

No caminho do IPv6 até um notebook em casa, onde se usa DHCPv6 e onde se usa SLAAC? Descreva o papel de cada um.

**Resolução.** Entre o provedor e o roteador da casa, usa-se DHCPv6 com delegação de prefixo: o provedor entrega um bloco inteiro (um /56, por exemplo). Entre o roteador e os dispositivos, usa-se SLAAC: o roteador anuncia um /64 do bloco por RA, e cada dispositivo monta o próprio endereço.

### Exercício 2

O roteador de uma casa recebeu, por delegação, o bloco `2001:db8:3f:a100::/56` e vai criar três redes: Wi-Fi principal, visitantes e casa inteligente. Proponha um prefixo /64 para cada uma.

**Resolução.** As redes variam os dois últimos dígitos do quarto grupo. Uma proposta: Wi-Fi principal `2001:db8:3f:a100::/64`, visitantes `2001:db8:3f:a101::/64` e casa inteligente `2001:db8:3f:a102::/64`.

### Exercício 3

Uma empresa quer registrar qual máquina tem qual endereço (para auditoria), mas tem muitos celulares Android na rede. Como configurar as bandeiras do RA para atender as duas necessidades?

**Resolução.** Com as bandeiras A e M ligadas. A bandeira M faz os dispositivos que têm cliente DHCPv6 pedirem endereço ao servidor, que registra quem recebeu o quê. A bandeira A permite que os Android, que não têm cliente DHCPv6 para endereço, montem o seu por SLAAC.

### Exercício 4

Compare SLAAC e DHCPv6 stateful em dois pontos: quem escolhe o endereço e se existe registro de quem tem qual endereço.

**Resolução.** No SLAAC, o próprio dispositivo escolhe o endereço, e ninguém guarda registro. No DHCPv6 stateful, o servidor escolhe e entrega o endereço e guarda o registro de quem pediu, qual endereço recebeu e por quanto tempo.

## 5.4 Gateway

### Exercício 1

Num Linux aparece a linha `default via fe80::1 dev eth0 proto static metric 1024`. Como essa rota foi criada? Compare com uma linha que termina em `proto ra`.

**Resolução.** `proto static` indica que a rota foi configurada manualmente. Uma rota com `proto ra` foi aprendida automaticamente pelo Router Advertisement.

### Exercício 2

Numa rede há dois roteadores enviando Router Advertisements. O que o dispositivo faz? E se um deles parar de anunciar?

**Resolução.** O dispositivo mantém uma lista dos roteadores e escolhe o gateway conforme a preferência indicada nos RAs. Se um deles parar de anunciar, ele é descartado da lista depois do prazo, e o dispositivo segue usando o outro.

### Exercício 3

Um técnico digitou `ip -6 route add default via fe80::1` e o comando não funcionou. O que faltou?

**Resolução.** Faltou indicar a interface, por exemplo `ip -6 route add default via fe80::1 dev eth0`. Como `fe80::1` é link-local, o mesmo endereço pode existir em vários enlaces, e o sistema precisa saber por qual interface ele é alcançável.

## 5.5 DNS

### Exercício 1

Num computador com pilha dupla, você consulta dois sites. O site X tem só registro A. O site Y tem registros A e AAAA. Por qual protocolo o computador acessa cada um?

**Resolução.** O site X é acessado por IPv4, porque não tem endereço IPv6 publicado no DNS. O site Y é acessado, de preferência, por IPv6, porque o computador consulta os dois registros e prefere o AAAA quando ele existe.

### Exercício 2

Numa rede só IPv6, sem nenhum IPv4, que cuidado é preciso ter com o servidor DNS? Por quais caminhos o dispositivo pode recebê-lo?

**Resolução.** O servidor DNS precisa ser alcançável por um endereço IPv6, porque não há IPv4 para fazer a consulta. O dispositivo pode recebê-lo pelo próprio Router Advertisement (opção RDNSS) ou por DHCPv6.

### Exercício 3

Escreva o nome usado na consulta reversa (domínio `ip6.arpa`) do endereço `2001:db8::abc`.

**Resolução.** Expandido, o endereço é `2001:0db8:0000:0000:0000:0000:0000:0abc`. Escrevendo os 32 dígitos ao contrário, separados por pontos, e acrescentando o domínio: `c.b.a.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.8.b.d.0.1.0.0.2.ip6.arpa`. Na prática, `dig -x 2001:db8::abc` monta esse nome sozinho.

## 5.6 Configuração de IPv6 em Windows e Linux

### Exercício 1

Escreva os comandos Linux para configurar temporariamente, na interface `ens3`, o endereço `2001:db8:a:1::25` com prefixo /64 e o gateway `fe80::1`.

**Resolução.** Como root: `ip -6 addr add 2001:db8:a:1::25/64 dev ens3` e `ip -6 route add default via fe80::1 dev ens3`.

### Exercício 2

Agora torne essa configuração permanente com o NetworkManager, numa conexão chamada "Servidor".

**Resolução.** `nmcli con mod "Servidor" ipv6.method manual ipv6.addresses 2001:db8:a:1::25/64 ipv6.gateway fe80::1` e depois `nmcli con up "Servidor"` para aplicar.

### Exercício 3

Num Linux, o comando `sysctl net.ipv6.conf.all.disable_ipv6` mostra o valor 1. O que isso significa? Como resolver?

**Resolução.** Significa que o IPv6 está desativado no sistema. Para reativar, usa-se `sysctl net.ipv6.conf.all.disable_ipv6=0`; para que a mudança fique permanente, ela vai para o `/etc/sysctl.conf` ou para a ferramenta de rede da distribuição.

### Exercício 4

Um celular não está navegando por IPv6 numa determinada rede Wi-Fi. Faz sentido procurar a configuração de IPv6 no aparelho? Onde está o problema mais provável?

**Resolução.** Não. Android e iOS não oferecem configuração manual de IPv6: usam sempre SLAAC. Se o IPv6 não funciona no celular, o problema está na rede (roteador sem anunciar prefixo, provedor sem IPv6), e não no aparelho.

## 5.7 Verificação da configuração

### Exercício 1

Coloque em ordem os passos do roteiro de verificação:

a) alcanço a Internet por nome?\
b) tenho endereço global?\
c) alcanço o gateway?\
d) o IPv6 está ativo (existe endereço `fe80::`)?\
e) alcanço a Internet por endereço?\
f) tenho gateway?\
g) o DNS resolve registros AAAA?

**Resolução.** d, b, f, c, e, g, a. Cada passo depende do anterior; onde a sequência quebra, está o problema.

### Exercício 2

O comando `ping fe80::1` responde "endereço inválido", mas `ping 2001:4860:4860::8888` funciona. O gateway está fora do ar? Explique.

**Resolução.** Não. O ping na Internet só funciona se o gateway estiver encaminhando os pacotes. O erro no primeiro comando é a falta do identificador de zona: para um endereço link-local, é preciso indicar a interface, como em `ping fe80::1%eth0` ou `ping fe80::1%12`.

### Exercício 3

`ping 2001:4860:4860::8888` funciona, mas `nslookup -type=AAAA google.com` não responde. Em que passo o roteiro quebrou e como confirmar a causa?

**Resolução.** No passo do DNS: a Internet funciona por endereço, mas o servidor DNS configurado não está respondendo ou não é alcançável. Para confirmar, consulta-se outro servidor: `nslookup -type=AAAA google.com 2001:4860:4860::8888`. Se esse responder, o problema é o servidor DNS configurado.

### Exercício 4

Todos os passos do roteiro funcionam no terminal, mas o site test-ipv6.com dá nota baixa. Quais são as causas possíveis?

**Resolução.** O navegador ou o sistema pode estar preferindo IPv4 por alguma política local, ou há um problema de tamanho de pacote (MTU) no caminho. O próprio site explica cada item que falhou.

## 5.8 Comandos relacionados ao IPv6

### Exercício 1

Qual comando Linux você usa para cada tarefa?

a) ver a tabela de rotas IPv6;\
b) traçar a rota até um site;\
c) ver os serviços escutando em IPv6;\
d) limpar o cache de vizinhos.

**Resolução.** a) `ip -6 route show`; b) `traceroute -6 nome`; c) `ss -6 -tln`; d) `ip -6 neigh flush all`.

### Exercício 2

Na saída de `ip -6 neigh show`, o que significam os estados `REACHABLE`, `STALE` e `FAILED`?

**Resolução.** `REACHABLE`: o vizinho respondeu recentemente. `STALE`: a entrada está guardada, mas não foi confirmada há algum tempo. `FAILED`: o vizinho não respondeu.

### Exercício 3

Interprete esta linha de uma captura com `tcpdump`: `IP6 fe80::a2b3:c4ff:fed5:e6f7 > ff02::1: ICMP6, router advertisement, prefix 2001:db8:5:1::/64`. Quem enviou, para quem, e o que a mensagem informa?

**Resolução.** Quem enviou foi o roteador, pelo seu endereço link-local. O destino é `ff02::1`, todos os nós do enlace. É um Router Advertisement anunciando o prefixo `2001:db8:5:1::/64`, que os dispositivos usam para montar o endereço global; o endereço de origem vira o gateway deles.

### Exercício 4

Dê o equivalente Linux de cada comando do Windows: `tracert -6 nome`, `pathping -6 nome` e `netstat -an -p tcpv6`.

**Resolução.** `traceroute -6 nome`, `mtr -6 nome` e `ss -6 -tan`.
