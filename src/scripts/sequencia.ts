/**
 * O livro inteiro como uma sequência de páginas, sem tela (testado em
 * tests/unidade/sequencia.test.ts). Cada entrada do livro (sumário, aberturas,
 * seções, apêndices) ocupa `contagem` páginas seguidas; a numeração é contínua
 * do início ao fim.
 *
 * Duas páginas por vez (computador): a "casa" 0 é o verso da capa (em branco,
 * sem número) e a página 1 fica à direita, como num livro impresso: páginas
 * ímpares à direita, pares à esquerda. Uma entrada que abre uma parte começa
 * sempre à direita; se cairia à esquerda, essa página fica em branco (conta na
 * numeração, mas o número não aparece). As seções seguem logo na página
 * seguinte, de qualquer lado: uma dupla pode ter o fim de uma seção à esquerda
 * e o começo da próxima à direita.
 *
 * Uma página por vez (tablet): sem páginas em branco, numeração a partir de 1.
 *
 * Entradas "externas" (Exercícios e Quiz, com rolagem) não têm páginas aqui;
 * a entrada seguinte a elas começa numa dupla nova.
 */
export type ItemSequencia = { contagem: number; iniciaParte?: boolean; externa?: boolean };

export type Sequencia = {
  colunas: 1 | 2;
  /** primeira casa de cada entrada (-1: externa ou sem páginas) */
  inicio: number[];
  /** casas em branco (página antes de uma parte que cairia à esquerda) */
  brancas: Set<number>;
  /** casas usadas: 0 .. casas-1 */
  casas: number;
  /** quantas viradas (duplas no computador, páginas no tablet) */
  viradas: number;
  /** número da última página */
  total: number;
  /** de cada casa, a entrada e a página dentro dela */
  dono: Int32Array;
  pagina: Int32Array;
};

export function montarSequencia(itens: ItemSequencia[], colunas: 1 | 2): Sequencia {
  const inicio: number[] = [];
  const brancas = new Set<number>();
  let casa = 1; // a casa 0 é o verso da capa (duas colunas) ou não existe (uma coluna)
  let quebra = false;
  for (const item of itens) {
    if (item.externa || item.contagem <= 0) {
      inicio.push(-1);
      if (item.externa && casa > 1) quebra = true;
      continue;
    }
    // Depois de uma página à parte (Exercícios, Quiz), uma dupla nova: o fim da
    // entrada anterior não divide a dupla com a seguinte (a seta passa por elas)
    if (colunas === 2 && quebra && casa % 2 === 1) brancas.add(casa++);
    quebra = false;
    if (colunas === 2 && item.iniciaParte && casa % 2 === 0) brancas.add(casa++);
    inicio.push(casa);
    casa += item.contagem;
  }
  const casas = casa;
  const dono = new Int32Array(casas).fill(-1);
  const pagina = new Int32Array(casas).fill(-1);
  itens.forEach((item, i) => {
    if (inicio[i] < 0) return;
    for (let k = 0; k < item.contagem; k++) {
      dono[inicio[i] + k] = i;
      pagina[inicio[i] + k] = k;
    }
  });
  const viradas = colunas === 2 ? Math.ceil(casas / 2) : Math.max(1, casas - 1);
  return { colunas, inicio, brancas, casas, viradas, total: casas - 1, dono, pagina };
}

/** As casas mostradas numa virada: [esquerda, direita] no computador, [única] no tablet. Casa além do fim: -1. */
export function casasDaVirada(s: Sequencia, v: number): number[] {
  if (s.colunas === 2) return [2 * v, 2 * v + 1 < s.casas ? 2 * v + 1 : -1];
  return [v + 1 < s.casas ? v + 1 : -1];
}

export function viradaDaCasa(s: Sequencia, casa: number) {
  return s.colunas === 2 ? Math.floor(casa / 2) : casa - 1;
}

/** Entrada dona de uma virada: a da página da direita (onde começa a próxima seção) ou, se não houver, a da esquerda. */
export function donoDaVirada(s: Sequencia, v: number): number {
  const casas = casasDaVirada(s, v).filter((c) => c >= 0);
  for (let i = casas.length - 1; i >= 0; i--) if (s.dono[casas[i]] >= 0) return s.dono[casas[i]];
  return -1;
}

export function primeiraVirada(s: Sequencia, entrada: number) {
  return s.inicio[entrada] < 0 ? -1 : viradaDaCasa(s, s.inicio[entrada]);
}

export function ultimaVirada(s: Sequencia, entrada: number, contagem: number) {
  return s.inicio[entrada] < 0 ? -1 : viradaDaCasa(s, s.inicio[entrada] + contagem - 1);
}

/** Virada em que está a página `k` (a partir de 0) da entrada. */
export function viradaDaPagina(s: Sequencia, entrada: number, k: number) {
  return s.inicio[entrada] < 0 ? -1 : viradaDaCasa(s, s.inicio[entrada] + k);
}

/** Número impresso na página da casa (vazio para casas em branco e fora do livro). */
export function numeroDaCasa(s: Sequencia, casa: number): string {
  if (casa < 1 || casa >= s.casas || s.brancas.has(casa) || s.dono[casa] < 0) return '';
  return String(casa);
}

/** Primeira página numerada visível na virada (para "pág. X de N"). */
export function primeiroNumero(s: Sequencia, v: number): number {
  for (const c of casasDaVirada(s, v)) if (numeroDaCasa(s, c)) return c;
  return 0;
}

/**
 * Próxima entrada fora da sequência no caminho (para seguir a uma externa):
 * a partir de `entrada`, a primeira entrada seguinte (passo 1) ou anterior (-1).
 */
export function vizinha(s: Sequencia, entrada: number, passo: 1 | -1) {
  const i = entrada + passo;
  return i >= 0 && i < s.inicio.length ? i : -1;
}
