import { describe, expect, it } from 'vitest';
import { casasDaVirada, donoDaVirada, montarSequencia, numeroDaCasa, primeiraVirada, primeiroNumero, ultimaVirada, viradaDaPagina } from '../../src/scripts/sequencia';

// sumário (3 págs, parte), apresentação (2, parte), parte 1 (2, parte), 1.1 (3), 1.2 (2), exercícios (externa), glossário (4, parte)
const itens = [
  { contagem: 3, iniciaParte: true },
  { contagem: 2, iniciaParte: true },
  { contagem: 2, iniciaParte: true },
  { contagem: 3 },
  { contagem: 2 },
  { contagem: 0, externa: true },
  { contagem: 4, iniciaParte: true },
];

describe('livro de duas páginas (computador)', () => {
  const s = montarSequencia(itens, 2);
  it('a página 1 fica à direita, depois do verso da capa', () => {
    expect(casasDaVirada(s, 0)).toEqual([0, 1]);
    expect(numeroDaCasa(s, 0)).toBe('');
    expect(numeroDaCasa(s, 1)).toBe('1');
    expect(s.inicio[0]).toBe(1);
  });
  it('cada parte começa numa página da direita (ímpar), com página em branco antes se preciso', () => {
    for (const i of [0, 1, 2, 6]) expect(s.inicio[i] % 2, `entrada ${i}`).toBe(1);
    // sumário 1-3, branca 4, apresentação 5-6, parte 1 7-8, 1.1 9-11, 1.2 12-13, glossário 15 (14 em branco)
    expect([...s.brancas]).toEqual([4, 14]);
    expect(s.inicio).toEqual([1, 5, 7, 9, 12, -1, 15]);
  });
  it('seções seguem na página seguinte, de qualquer lado', () => {
    expect(s.inicio[3]).toBe(s.inicio[2] + 2);
    expect(s.inicio[4] % 2).toBe(0); // 1.2 começa à esquerda
  });
  it('numeração contínua: cada casa usada tem o número da sua posição', () => {
    const numeros = [];
    for (let c = 0; c < s.casas; c++) numeros.push(numeroDaCasa(s, c));
    expect(numeros).toEqual(['', '1', '2', '3', '', '5', '6', '7', '8', '9', '10', '11', '12', '13', '', '15', '16', '17', '18']);
    expect(s.total).toBe(18);
  });
  it('primeira e última virada de cada entrada; dono da virada é a página da direita', () => {
    expect(primeiraVirada(s, 0)).toBe(0);
    expect(ultimaVirada(s, 0, 3)).toBe(1);
    expect(primeiraVirada(s, 4)).toBe(6); // dupla [12, 13]
    expect(ultimaVirada(s, 3, 3)).toBe(5); // 11 à direita
    expect(donoDaVirada(s, 0)).toBe(0);
    expect(donoDaVirada(s, 2)).toBe(1); // [4 branca, 5 apresentação]
    expect(primeiraVirada(s, 5)).toBe(-1); // externa
    expect(viradaDaPagina(s, 6, 3)).toBe(9);
    expect(s.viradas).toBe(10);
    expect(primeiroNumero(s, 2)).toBe(5);
  });
  it('dupla mista: fim de uma seção à esquerda e começo da próxima à direita', () => {
    const m = montarSequencia([{ contagem: 1, iniciaParte: true }, { contagem: 2 }, { contagem: 3 }], 2);
    // 1 | 2,3 | 4,5,6
    expect(casasDaVirada(m, 1)).toEqual([2, 3]);
    expect(m.dono[2]).toBe(1);
    expect(m.dono[3]).toBe(1);
    expect(donoDaVirada(m, 2)).toBe(2);
    expect(casasDaVirada(m, 3)).toEqual([6, -1]); // última página sozinha à esquerda
  });
});

describe('páginas à parte (Exercícios e Quiz) no meio do livro', () => {
  it('a entrada depois delas começa numa dupla nova, nunca na mesma dupla do fim da anterior', () => {
    // sumário 1-3, seção 4 (esquerda), Exercícios (à parte), glossário (parte)
    const s = montarSequencia([{ contagem: 3, iniciaParte: true }, { contagem: 1 }, { contagem: 0, externa: true }, { contagem: 2, iniciaParte: true }], 2);
    expect(s.inicio[3]).toBe(7);
    expect([...s.brancas]).toEqual([5, 6]);
    expect(donoDaVirada(s, 2)).toBe(1); // [4 seção, 5 em branco]: a seta seguinte vai para os Exercícios
    expect(casasDaVirada(s, 3)).toEqual([6, 7]);
  });
});

describe('livro de uma página (tablet)', () => {
  const s = montarSequencia(itens, 1);
  it('sem páginas em branco, numeração de 1 em diante', () => {
    expect(s.brancas.size).toBe(0);
    expect(s.inicio).toEqual([1, 4, 6, 8, 11, -1, 13]);
    expect(s.viradas).toBe(16);
    expect(casasDaVirada(s, 0)).toEqual([1]);
    expect(numeroDaCasa(s, 16)).toBe('16');
    expect(primeiraVirada(s, 6)).toBe(12);
  });
});
