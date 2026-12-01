# Exercícios · Parte 4 · Prefixos e sub-redes

## 4.1 O que é um prefixo?

### Exercício 1

Quais destes endereços pertencem à rede `2001:db8:a:b::/64`?

a) `2001:db8:a:b::1`\
b) `2001:db8:a:c::1`\
c) `2001:db8:a:b:ffff:ffff:ffff:ffff`\
d) `2001:db8:a::b`

**Resolução.** Pertencem a) e c), porque os quatro primeiros grupos são `2001:0db8:000a:000b`. O b) tem o quarto grupo `000c`. O d) é uma pegadinha: expandido, fica `2001:0db8:000a:0000:0000:0000:0000:000b`, e o quarto grupo é `0000`, não `000b`.

### Exercício 2

Qual é o primeiro e qual é o último endereço da rede `2001:db8:5:6::/64`?

**Resolução.** O primeiro é `2001:db8:5:6::` (os 64 bits do identificador todos em zero) e o último é `2001:db8:5:6:ffff:ffff:ffff:ffff` (todos em um). Um prefixo é um intervalo de endereços, e a barra diz o tamanho dele.

### Exercício 3

Para o dispositivo IPv4 `192.168.0.15/24` e o dispositivo IPv6 `2001:db8:1:2::15/64`, escreva o endereço da rede de cada um. Que diferença de notação você nota?

**Resolução.** IPv4: `192.168.0.0/24`. IPv6: `2001:db8:1:2::/64`. No IPv4 a rede também pode ser indicada por uma máscara escrita como endereço (`255.255.255.0`); no IPv6 só existe a notação com barra.

## 4.2 Notação de prefixos

### Exercício 1

Encontre a rede de `2001:db8:abcd:ef12:3456::1` com prefixo /32, /48, /52, /56 e /64.

**Resolução.** Contando dígitos hexadecimais (tamanho ÷ 4): /32 fixa 8 dígitos: `2001:db8::/32`. /48 fixa 12: `2001:db8:abcd::/48`. /52 fixa 13, o primeiro dígito do quarto grupo: `2001:db8:abcd:e000::/52`. /56 fixa 14: `2001:db8:abcd:ef00::/56`. /64 fixa 16: `2001:db8:abcd:ef12::/64`.

### Exercício 2

Associe cada prefixo a quem costuma recebê-lo: /32, /48, /56, /64, /128. Opções: uma rede local, um único endereço, um provedor de Internet, um cliente residencial, uma empresa.

**Resolução.** /32: um provedor de Internet. /48: uma empresa ou instituição. /56: um cliente residencial. /64: uma rede local. /128: um único endereço.

### Exercício 3

Um colega escreveu a rede `2001:db8:1:2::/56`. Por que essa forma está errada? Qual é a rede /56 correta que contém o endereço `2001:db8:1:2::1`?

**Resolução.** Num /56 ficam fixos 14 dígitos: os três primeiros grupos e os dois primeiros dígitos do quarto. Expandido, o quarto grupo é `0002`; os dígitos fixos são `00` e os livres são `02`. No endereço de uma rede, a parte livre precisa estar zerada, e `02` não está. A rede correta é `2001:db8:1::/56` (quarto grupo `0000`).

## 4.3 Como interpretar um /64

### Exercício 1

Verdadeiro ou falso? Justifique: "Uma rede com apenas 5 dispositivos deve receber um prefixo bem menor que /64, como /125, para não desperdiçar endereços."

**Resolução.** Falso. Rede com dispositivos é sempre /64. Um prefixo como /125 quebra a autoconfiguração, que exige 64 bits de identificador, atrapalha mecanismos de segurança que assumem /64 e não economiza nada de útil, porque endereço no IPv6 não é escasso.

### Exercício 2

Uma casa recebe do provedor o bloco `2001:db8:77:4400::/56`. Qual /64 o roteador costuma anunciar no Wi-Fi? Quantos /64 sobram para outras redes da casa?

**Resolução.** O primeiro /64 do bloco: `2001:db8:77:4400::/64`. Um /56 tem 2^8 = 256 redes /64; usando uma, sobram 255.

### Exercício 3

Explique a frase: "o /64 não é uma rede com muitos endereços; é uma rede em que os dispositivos se configuram sozinhos".

**Resolução.** Os 64 bits livres não existem para caber muitos dispositivos, e sim para que cada dispositivo gere o próprio identificador sem risco de coincidir com o de outro. Com um espaço tão grande, a chance de colisão é desprezível, e não é preciso um servidor central distribuindo endereços. O tamanho é o preço da autonomia.

## 4.4 Identificação da rede

### Exercício 1

Encontre a rede de `2001:db8:4c2:91f3:aaaa:bbbb:cccc:dddd` com prefixo /64, /56 e /48.

**Resolução.** Expandido, o segundo grupo é `0db8` e o terceiro é `04c2`. /64 (16 dígitos): `2001:db8:4c2:91f3::/64`. /56 (14 dígitos, `91` do quarto grupo): `2001:db8:4c2:9100::/56`. /48 (12 dígitos): `2001:db8:4c2::/48`.

### Exercício 2

Encontre a rede /56 de `2001:db8:1::5`. Mostre por que é preciso expandir antes.

**Resolução.** Expandido: `2001:0db8:0001:0000:0000:0000:0000:0005`. Os 14 dígitos fixos são `2001 0db8 0001 00`; zerando o resto, a rede é `2001:db8:1::/56`. Sem expandir, é fácil contar `db8` como três dígitos e errar a posição do corte.

### Exercício 3

Encontre a rede de `2001:db8:abcd:123b::1` com prefixo /62.

**Resolução.** 62 ÷ 4 = 15 dígitos e sobram 2 bits. Os 15 dígitos fixam `2001:0db8:abcd:123`. O 16º dígito é `b`, que em binário é `1011`. Fixando os 2 primeiros bits (`10`) e zerando os outros: `1000` = `8`. Rede: `2001:db8:abcd:1238::/62`. Ela reúne os quartos grupos de `1238` a `123b`.

## 4.5 Identificação dos dispositivos

### Exercício 1

Qual é o identificador EUI-64 gerado a partir do MAC `08:00:27:12:34:56`?

**Resolução.** Insere-se `fffe` no meio: `0800:27ff:fe12:3456`. Depois inverte-se o sétimo bit do primeiro byte: `08` (`00001000`) vira `0a` (`00001010`). Resultado: `0a00:27ff:fe12:3456`.

### Exercício 2

O identificador `0215:5dff:fe01:0203` foi gerado por EUI-64. Qual é o endereço MAC da placa?

**Resolução.** Faz-se o caminho inverso: retira-se o `fffe` do meio, ficando `02 15 5d 01 02 03`, e desfaz-se a inversão do bit no primeiro byte: `02` volta a ser `00`. O MAC é `00:15:5d:01:02:03`.

### Exercício 3

Na rede `2001:db8:9:1::/64`, diga a origem mais provável do identificador de cada endereço e o que isso sugere sobre o dispositivo:

a) `2001:db8:9:1::53`\
b) `2001:db8:9:1:a00:27ff:fe12:3456`\
c) `2001:db8:9:1:71c4:2e9d:b03a:5f18`

**Resolução.** a) Manual: um identificador curto e "bonito" (53 lembra a porta do DNS); provavelmente um servidor DNS.\
b) EUI-64: tem `ff:fe` no meio, derivado de um MAC; provavelmente um equipamento de rede ou sistema antigo.\
c) Aleatório: não é curto nem tem `ff:fe`; provavelmente um celular ou notebook moderno.

### Exercício 4

Um notebook mostra dois endereços globais na mesma rede: um estável e um temporário. Para que serve cada um? Qual deles você usaria para liberar o acesso a um serviço desse notebook?

**Resolução.** O estável é mantido enquanto o notebook estiver naquela rede. O temporário é trocado periodicamente e serve para navegar sem que o endereço permita rastrear o dispositivo. Para um serviço, usa-se o estável (ou um identificador manual), porque o temporário vai mudar e o serviço "sumiria".

## 4.6 Sub-redes IPv6

### Exercício 1

Um bloco /52 é dividido em redes /64. Quantas redes cabem? E se o bloco fosse um /44?

**Resolução.** /52: 64 − 52 = 12 bits, 2^12 = 4.096 redes. /44: 64 − 44 = 20 bits, 2^20 = 1.048.576 redes.

### Exercício 2

Uma empresa recebeu `2001:db8:abc::/48` e decidiu usar o quarto grupo assim: o primeiro dígito é a cidade, o segundo é o prédio e os dois últimos são o setor. Qual é o prefixo /64 do setor 05, do prédio 3, da cidade 2? Quantos setores cada prédio pode ter?

**Resolução.** O quarto grupo fica `2305`, e o prefixo é `2001:db8:abc:2305::/64`. Cada prédio tem dois dígitos hexadecimais para setores, de `00` a `ff`: 256 setores.

### Exercício 3

Um provedor tem um bloco /32 e quer entregar um /60 a cada cliente residencial. Quantos clientes ele consegue atender? Quantas redes /64 cada cliente terá?

**Resolução.** 60 − 32 = 28 bits, 2^28 = 268.435.456 clientes. Cada /60 tem 64 − 60 = 4 bits para redes, 2^4 = 16 redes /64.

### Exercício 4

Um colega pergunta: "Se eu dividir meu /56 em 256 redes /64, quantos dispositivos cabem em cada uma? Preciso fazer redes menores para os setores pequenos?" O que você responderia?

**Resolução.** Cada /64 comporta 2^64 endereços, mais do que jamais vai existir, então a pergunta sobre quantos dispositivos cabem não faz sentido no IPv6. Não é preciso ajustar o tamanho ao setor: toda sub-rede final é /64, tenha ela 2 ou 2.000 dispositivos. O planejamento é só decidir quantas redes criar e como numerá-las.

## 4.7 Exercícios de interpretação e cálculo

### Exercício 1

Para o endereço `2001:db8:0:a::1`: (a) expanda; (b) encontre a rede /64; (c) classifique o tipo.

**Resolução.** (a) `2001:0db8:0000:000a:0000:0000:0000:0001`. (b) Os quatro primeiros grupos: `2001:db8:0:a::/64`. (c) Global unicast (começa com 2), do bloco de documentação `2001:db8::/32`.

### Exercício 2

Do bloco `2001:db8:77:4400::/56`, escreva a 11ª sub-rede /64 e a última.

**Resolução.** As sub-redes variam os dois últimos dígitos do quarto grupo, de `00` a `ff`. A 11ª é a de número 10 (contando a partir de 0), que em hexadecimal é `0a`: `2001:db8:77:440a::/64`. A última é `ff`: `2001:db8:77:44ff::/64`.

### Exercício 3

Os endereços `2001:db8:77:44a1::5` e `2001:db8:77:44f0::5` estão na mesma rede /56? E na mesma rede /60?

**Resolução.** /56 fixa 14 dígitos: do quarto grupo, `44` nos dois. Mesma rede: `2001:db8:77:4400::/56`. /60 fixa 15 dígitos: `44a` em um e `44f` no outro. Redes diferentes: `2001:db8:77:44a0::/60` e `2001:db8:77:44f0::/60`.

### Exercício 4

Abrevie `2001:0db8:0000:0c00:0000:0000:0000:0000` e diga se ele pode ser o endereço de uma rede /56.

**Resolução.** Abreviado: `2001:db8:0:c00::`. Pode, sim: num /56, ficam fixos os três primeiros grupos e `0c` do quarto, e todo o resto (`00` do quarto grupo e os quatro últimos grupos) já está zerado. A rede é `2001:db8:0:c00::/56`.
