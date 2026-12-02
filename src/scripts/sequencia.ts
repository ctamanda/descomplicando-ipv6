/**
 * O livro inteiro como uma sequência de páginas, sem tela (testado em
 * tests/unidade/sequencia.test.ts). Cada entrada do livro (sumário, aberturas,
 * seções, apêndices) ocupa `contagem` páginas seguidas; a numeração é contínua
 * do início ao fim, a partir de 1.
 *
 * Duas páginas por vez (computador): a dupla v mostra as "casas" 2v (esquerda)
 * e 2v+1 (direita); a página da casa c tem o número c+1. Cada entrada que abre
 * uma parte (Sumário, Apresentação, partes 1 a 6, apêndices e Referências)
 * começa na página da ESQUERDA de uma dupla nova, então duas partes nunca
 * dividem a mesma dupla. Se a parte anterior acabou numa página da esquerda, a
 * da direita fica em branco (conta na numeração, mas o número não aparece);
 * fora isso, nenhuma página em branco. As seções seguem logo na página
 * seguinte, de qualquer lado.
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
  let casa = 0;
  let quebra = false;
  for (const item of itens) {
    if (item.externa || item.contagem <= 0) {
      inicio.push(-1);
      if (item.externa && casa > 0) quebra = true;
      continue;
    }
    // parte nova (ou depois de Exercícios/Quiz): começa na esquerda de uma dupla nova;
    // se a anterior acabou na esquerda, a direita fica em branco
    if (colunas === 2 && (item.iniciaParte || quebra) && casa % 2 === 1) brancas.add(casa++);
    quebra = false;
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
  const viradas = Math.max(1, colunas === 2 ? Math.ceil(casas / 2) : casas);
  return { colunas, inicio, brancas, casas, viradas, total: casas, dono, pagina };
}

/** As casas mostradas numa virada: [esquerda, direita] no computador, [única] no tablet. Casa além do fim: -1. */
export function casasDaVirada(s: Sequencia, v: number): number[] {
  if (s.colunas === 2) return [2 * v < s.casas ? 2 * v : -1, 2 * v + 1 < s.casas ? 2 * v + 1 : -1];
  return [v < s.casas ? v : -1];
}

export function viradaDaCasa(s: Sequencia, casa: number) {
  return s.colunas === 2 ? Math.floor(casa / 2) : casa;
}

/**
 * Entrada dona de uma virada (a "página aberta": endereço, barra, aba): a que
 * começa mais à esquerda na dupla (a abertura de uma parte, ou a seção que
 * começa ao lado do fim da anterior); se nenhuma começa ali, a da direita.
 */
export function donoDaVirada(s: Sequencia, v: number): number {
  const casas = casasDaVirada(s, v).filter((c) => c >= 0 && s.dono[c] >= 0);
  const comeca = casas.find((c) => s.pagina[c] === 0);
  if (comeca !== undefined) return s.dono[comeca];
  return casas.length ? s.dono[casas[casas.length - 1]] : -1;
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
  if (casa < 0 || casa >= s.casas || s.brancas.has(casa) || s.dono[casa] < 0) return '';
  return String(casa + 1);
}

/** Primeira página numerada visível na virada (para "pág. X de N"). */
export function primeiroNumero(s: Sequencia, v: number): number {
  for (const c of casasDaVirada(s, v)) if (numeroDaCasa(s, c)) return c + 1;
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
