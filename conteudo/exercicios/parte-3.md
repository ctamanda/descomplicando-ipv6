# Exercícios · Parte 3 · Endereçamento IPv6

## 3.1 Estrutura de um endereço IPv6

### Exercício 1

Complete a comparação: o IPv4 divide ___ bits em ___ partes de ___ bits, escritas em ________; o IPv6 divide ___ bits em ___ grupos de ___ bits, escritos em ________.

**Resolução.** O IPv4 divide 32 bits em 4 partes de 8 bits, escritas em decimal; o IPv6 divide 128 bits em 8 grupos de 16 bits, escritos em hexadecimal. A lógica é a mesma: quebrar um número grande demais em pedaços fáceis de ler.

### Exercício 2

Quantos bits correspondem a três grupos de um endereço IPv6? E quantos grupos formam 64 bits?

**Resolução.** Cada grupo tem 16 bits: três grupos são 48 bits. 64 bits correspondem a quatro grupos (4 × 16 = 64).

### Exercício 3

Um colega escreveu o endereço `2001:0db8:0000:0000:0000:0000:0000:0000:0001`. Por que ele não pode estar certo?

**Resolução.** Porque tem nove grupos. Um endereço IPv6 tem sempre oito grupos de 16 bits, que somam 128 bits; nove grupos somariam 144 bits.

## 3.2 Os 128 bits do endereço

### Exercício 1

Os dispositivos `2001:db8:1:2:0:0:0:10` e `2001:db8:1:3:0:0:0:10` estão na mesma rede /64? Explique.

**Resolução.** Não. Em uma rede /64, os quatro primeiros grupos formam o prefixo. O quarto grupo é diferente (2 em um, 3 no outro), então os prefixos `2001:db8:1:2` e `2001:db8:1:3` são redes diferentes, mesmo que o identificador de interface (`0:0:0:10`) seja igual.

### Exercício 2

De onde vem cada metade de um endereço IPv6 /64: o prefixo de rede e o identificador de interface?

**Resolução.** O prefixo de rede vem do provedor ou do administrador da rede (o roteador o anuncia). O identificador de interface vem do próprio dispositivo, que o gera, ou é escolhido manualmente.

### Exercício 3

Uma empresa recebe do provedor um bloco /48 e vai criar uma rede para cada setor. Qual deve ser o tamanho do prefixo de cada rede local? Por quê?

**Resolução.** /64. Esse é o tamanho padrão de toda rede local IPv6, e mecanismos como a autoconfiguração dependem dele: o dispositivo sabe que os 64 bits finais são dele para preencher. O /48 da empresa é dividido em várias redes /64.

## 3.3 Sistema hexadecimal

### Exercício 1

Converta o grupo de 16 bits `0100101011110011` para hexadecimal.

**Resolução.** Separando em blocos de 4 bits: `0100` `1010` `1111` `0011`. Pela tabela: 4, a, f, 3. Resultado: `4af3`.

### Exercício 2

Converta o grupo `c0de` para binário.

**Resolução.** c = 1100, 0 = 0000, d = 1101, e = 1110. Resultado: `1100 0000 1101 1110`.

### Exercício 3

Converta para decimal os grupos `0042` e `1000`.

**Resolução.** `0042` = 0 × 4096 + 0 × 256 + 4 × 16 + 2 × 1 = 66. `1000` = 1 × 4096 + 0 + 0 + 0 = 4096.

### Exercício 4

Por que o hexadecimal é mais conveniente que o decimal para escrever os grupos de um endereço IPv6?

**Resolução.** Porque cada dígito hexadecimal corresponde exatamente a 4 bits: um grupo de 16 bits vira sempre quatro dígitos, e a conversão de e para binário é direta. Em decimal, um grupo precisaria de até cinco dígitos (0 a 65535), e a relação com os bits ficaria escondida.

## 3.4 Como ler um endereço IPv6

### Exercício 1

Por que a URL `http://2001:db8::1:8080/` é ambígua? Como escrevê-la corretamente, se `8080` for a porta?

**Resolução.** Porque o endereço IPv6 usa dois-pontos, e a URL também usa dois-pontos para separar a porta. O navegador não sabe se `8080` é a porta ou o último grupo do endereço. A forma correta põe o endereço entre colchetes: `http://[2001:db8::1]:8080/`.

### Exercício 2

No Windows, o `ipconfig` mostrou `fe80::1c2a:8bff:fe3e:42%12`. Você copia esse texto e manda para um colega usar no computador dele. Vai funcionar do jeito que está? Explique.

**Resolução.** Não. O `%12` é o identificador de zona: indica a interface do seu computador pela qual o endereço vale. É uma informação local; no computador do colega, a interface 12 pode nem existir. Além disso, endereços link-local só valem dentro do enlace.

### Exercício 3

Ao rodar `ip -6 addr`, você vê `inet6 2804:14d:1:0:5c3e:91ff:fe22:1b7/64`. O que significa o `/64` no fim?

**Resolução.** É o tamanho do prefixo de rede: os 64 primeiros bits do endereço identificam a rede, e os 64 restantes identificam a interface.

## 3.5 Representação e abreviação de endereços

### Exercício 1

Abrevie na forma recomendada pela RFC 5952:

a) `2001:0db8:0a00:0000:0000:0000:0000:0bad`\
b) `fd00:0000:0000:0001:0000:0000:0000:0000`\
c) `2001:0db8:0000:0000:abcd:0000:0000:0000`

**Resolução.** a) `2001:db8:a00::bad`. Os zeros à esquerda saem (`0db8` vira `db8`, `0a00` vira `a00`, `0bad` vira `bad`) e os quatro grupos zerados viram `::`.\
b) `fd00:0:0:1::`. Há duas sequências de zeros: grupos 2 e 3 (duas) e grupos 5 a 8 (quatro). Comprime-se a mais longa.\
c) `2001:db8:0:0:abcd::`. A sequência dos grupos 6 a 8 (três zeros) é mais longa que a dos grupos 3 e 4 (dois zeros).

### Exercício 2

Diga se cada forma é válida e, se for, se é a forma recomendada:

a) `2001:db8::1::2`\
b) `2001:db8:::1`\
c) `fe80::0:1`

**Resolução.** a) Inválida: tem dois `::`, e não dá para saber quantos grupos cada um esconde.\
b) Inválida: `:::` não existe; a compressão usa exatamente dois dois-pontos.\
c) Válida, mas não recomendada. Expandido, o endereço é `fe80:0:0:0:0:0:0:1`; toda a sequência de zeros deve virar `::`, dando `fe80::1`.

### Exercício 3

Use o endereço `2001::1::2` para mostrar, com dois exemplos de expansão, por que o `::` só pode aparecer uma vez.

**Resolução.** Há três grupos escritos (2001, 1 e 2), então os dois `::` juntos precisam esconder cinco grupos zerados, mas nada diz como dividi-los. O endereço poderia ser `2001:0:1:0:0:0:0:2` (um zero no primeiro `::` e quatro no segundo) ou `2001:0:0:0:1:0:0:2` (três e dois), entre outras combinações. Como são endereços diferentes, a forma é ambígua e, por isso, inválida.

### Exercício 4

Uma pessoa anotou `2001:db8:0:0:0:0:0:1` e outra anotou `2001:DB8::0001`. Os dois anotaram o mesmo endereço? Qual é a forma recomendada?

**Resolução.** Sim. Maiúsculas e minúsculas são equivalentes, e expandidos os dois dão `2001:0db8:0000:0000:0000:0000:0000:0001`. A forma recomendada é `2001:db8::1`: minúsculas, sem zeros à esquerda e com a sequência de zeros comprimida.

## 3.6 Expansão de endereços abreviados

### Exercício 1

Expanda para os oito grupos completos:

a) `2001:db8:a::b:c`\
b) `fd12:3456::`

**Resolução.** a) Há cinco grupos escritos (2001, db8, a, b, c); o `::` representa 8 − 5 = 3 grupos zerados: `2001:0db8:000a:0000:0000:0000:000b:000c`.\
b) Há dois grupos escritos; o `::` representa 6 grupos zerados: `fd12:3456:0000:0000:0000:0000:0000:0000`.

### Exercício 2

Os endereços `fe80::1:0:0:0` e `fe80:0:0:0:1::` são iguais? Qual deles está na forma recomendada?

**Resolução.** São iguais: os dois expandem para `fe80:0000:0000:0000:0001:0000:0000:0000`. Há duas sequências de três zeros (grupos 2 a 4 e grupos 6 a 8); no empate, comprime-se a primeira. A forma recomendada é `fe80::1:0:0:0`.

### Exercício 3

Expanda (ou tente expandir) cada endereço e diga se ele é válido:

a) `2001:db8:1:2:3:4:5:6:7`\
b) `2001:db8:12345::1`

**Resolução.** a) Inválido: não tem `::` e tem nove grupos; um endereço tem exatamente oito.\
b) Inválido: o grupo `12345` tem cinco dígitos. Cada grupo tem no máximo quatro dígitos hexadecimais (16 bits).

## 3.7 Tipos de endereços IPv6

### Exercício 1

Que tipo de endereço é o mais adequado em cada situação?

a) testar se a pilha IPv6 do próprio computador está funcionando;\
b) a rede interna de uma fábrica, que precisa continuar funcionando mesmo sem Internet;\
c) um servidor web que precisa ser acessado de qualquer lugar;\
d) os exemplos de uma apostila.

**Resolução.** a) Loopback, `::1` (por exemplo, `ping ::1`).\
b) Unique local (ULA), um bloco que começa com `fd`.\
c) Global unicast, um endereço que começa com `2` ou `3`.\
d) O bloco de documentação, `2001:db8::/32`.

### Exercício 2

O registro (log) de um servidor com pilha dupla mostra uma conexão de `::ffff:200.160.4.6`. O cliente estava usando IPv6? Explique.

**Resolução.** Não. Esse é um endereço IPv4-mapped: o sistema está representando, no formato IPv6, um cliente que se conectou por IPv4, com o endereço `200.160.4.6`. Não é um endereço IPv6 de verdade.

### Exercício 3

Qual é a diferença entre os grupos multicast `ff02::2` e `ff05::2`?

**Resolução.** O dígito depois do `ff` indica o alcance. `ff02::` vale no enlace local, e `ff05::` vale no site (a organização). Os dois representam roteadores, mas em alcances diferentes: só os do enlace, ou os do site inteiro.

### Exercício 4

Por que os blocos unique local (ULA) usam 40 bits gerados aleatoriamente depois do `fd`?

**Resolução.** Para que duas organizações dificilmente escolham o mesmo bloco por acaso. Assim, se um dia as redes delas forem interligadas, os endereços internos não vão colidir.

## 3.8 Endereço link-local: por que toda interface tem um

### Exercício 1

Dois notebooks são ligados diretamente por um cabo, sem roteador, sem provedor e sem nenhuma configuração. Eles conseguem trocar pacotes IPv6? Como?

**Resolução.** Sim, pelos endereços link-local. Cada interface cria sozinha o seu endereço `fe80::`, sem depender de roteador, e esse endereço basta para conversar com quem está no mesmo enlace.

### Exercício 2

Um computador tem Wi-Fi e cabo ligados. Por que o comando `ping fe80::1` precisa indicar a interface (por exemplo, `ping fe80::1%eth0`), mas `ping 2001:db8::1` não precisa?

**Resolução.** Porque o mesmo endereço link-local pode existir nos dois enlaces (um `fe80::1` no Wi-Fi e outro no cabo), e o computador precisa saber por qual interface mandar. Um endereço global é único no mundo, e o sistema descobre a saída pela tabela de rotas.

### Exercício 3

O que é um enlace? Dê um exemplo de dois dispositivos que estão no mesmo enlace e de dois que estão em enlaces diferentes.

**Resolução.** Enlace é o conjunto de dispositivos conectados diretamente entre si, sem roteador no meio. Mesmo enlace: um celular e uma impressora ligados ao mesmo Wi-Fi da casa. Enlaces diferentes: o seu notebook em casa e o servidor de um site, separados por vários roteadores.

### Exercício 4

Cite três usos do endereço link-local no funcionamento normal de uma rede IPv6.

**Resolução.** Ele é usado na descoberta de vizinhos (que substitui o ARP); é o endereço de onde o roteador anuncia o prefixo e o que os dispositivos usam como gateway padrão; e permite que dispositivos do mesmo enlace conversem mesmo sem roteador.
