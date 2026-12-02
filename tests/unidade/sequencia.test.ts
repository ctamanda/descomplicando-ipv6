import { describe, expect, it } from 'vitest';
import { casasDaVirada, donoDaVirada, montarSequencia, numeroDaCasa, primeiraVirada, primeiroNumero, ultimaVirada, viradaDaPagina, type ItemSequencia } from '../../src/scripts/sequencia';

// sumário (3 págs, parte), apresentação (2, parte), parte 1 (2, parte), 1.1 (3), 1.2 (2), exercícios (à parte), glossário (4, parte)
const itens: ItemSequencia[] = [
  { contagem: 3, iniciaParte: true },
  { contagem: 2, iniciaParte: true },
  { contagem: 2, iniciaParte: true },
  { contagem: 3 },
  { contagem: 2 },
  { contagem: 0, externa: true },
  { contagem: 4, iniciaParte: true },
];

/** Grupo (parte) de cada entrada: a última entrada que abre parte até ela. */
function grupos(lista: ItemSequencia[]) {
  let g = -1;
  return lista.map((x, i) => (x.iniciaParte ? (g = i) : g));
}

describe('livro de duas páginas (computador)', () => {
  const s = montarSequencia(itens, 2);
  it('o Sumário abre o livro na página da esquerda da primeira dupla, numerada 1', () => {
    expect(s.inicio[0]).toBe(0);
    expect(casasDaVirada(s, 0)).toEqual([0, 1]);
    expect(numeroDaCasa(s, 0)).toBe('1');
    expect(numeroDaCasa(s, 1)).toBe('2');
  });

  it('regra 1: cada parte, apêndice e as Referências começam na página da ESQUERDA de uma dupla nova', () => {
    for (const i of [0, 1, 2, 6]) expect(s.inicio[i] % 2, `entrada ${i}`).toBe(0);
  });

  it('regra 2: uma parte nunca fica na mesma dupla que outra', () => {
    const g = grupos(itens);
    for (let v = 0; v < s.viradas; v++) {
      const daDupla = new Set(casasDaVirada(s, v).filter((c) => c >= 0 && s.dono[c] >= 0).map((c) => g[s.dono[c]]));
      expect(daDupla.size, `dupla ${v}`).toBeLessThanOrEqual(1);
    }
  });

  it('regra 3: página em branco só à direita, quando a parte acabou na esquerda e a próxima vem logo depois', () => {
    const g = grupos(itens);
    // sumário 0-2 (acaba na esquerda: 3 em branco), apresentação 4-5, parte 1 6-7, 1.1 8-10, 1.2 11-12 (acaba na esquerda: 13 em branco), glossário 14-17
    expect([...s.brancas]).toEqual([3, 13]);
    for (const b of s.brancas) {
      expect(b % 2, 'em branco só na direita').toBe(1);
      const antes = s.dono[b - 1];
      const depois = s.dono[b + 1];
      expect(itens[depois].iniciaParte, 'depois da página em branco começa uma parte').toBe(true);
      expect(g[antes]).not.toBe(g[depois]);
      expect(s.pagina[b - 1], 'antes dela, a última página da parte anterior').toBe(itens[antes].contagem - 1);
    }
    expect(s.inicio).toEqual([0, 4, 6, 8, 11, -1, 14]);
  });

  it('regra 3: sem página em branco quando a parte anterior acaba na direita', () => {
    const t = montarSequencia([{ contagem: 2, iniciaParte: true }, { contagem: 3, iniciaParte: true }, { contagem: 1 }, { contagem: 3, iniciaParte: true }], 2);
    expect([...t.brancas]).toEqual([]);
    expect(t.inicio).toEqual([0, 2, 5, 6]);
  });

  it('seções seguem como antes: na página logo depois da anterior, de qualquer lado', () => {
    expect(s.inicio[3]).toBe(s.inicio[2] + 2);
    expect(s.inicio[4]).toBe(s.inicio[3] + 3);
    expect(s.inicio[4] % 2).toBe(1); // 1.2 começa na direita, ao lado do fim da 1.1
  });

  it('numeração contínua: as páginas em branco contam, mas não mostram número', () => {
    const numeros = [];
    for (let c = 0; c < s.casas; c++) numeros.push(numeroDaCasa(s, c));
    expect(numeros).toEqual(['1', '2', '3', '', '5', '6', '7', '8', '9', '10', '11', '12', '13', '', '15', '16', '17', '18']);
    expect(s.total).toBe(18);
  });

  it('primeira e última virada de cada entrada; dono da virada é a página da direita', () => {
    expect(primeiraVirada(s, 0)).toBe(0);
    expect(ultimaVirada(s, 0, 3)).toBe(1);
    expect(donoDaVirada(s, 1)).toBe(0); // [sumário p. 3, em branco]
    expect(primeiraVirada(s, 1)).toBe(2);
    expect(donoDaVirada(s, 5)).toBe(4); // [1.1 última, 1.2 primeira]
    expect(primeiraVirada(s, 5)).toBe(-1); // externa
    expect(viradaDaPagina(s, 6, 3)).toBe(8);
    expect(s.viradas).toBe(9);
    expect(primeiroNumero(s, 2)).toBe(5);
  });

  it('Exercícios e Quiz (à parte) não dividem a dupla: o fim da 1.2 fica com a direita em branco e o Glossário abre a dupla seguinte', () => {
    expect(casasDaVirada(s, 6)).toEqual([12, 13]);
    expect(s.dono[13]).toBe(-1);
    expect(casasDaVirada(s, 7)).toEqual([14, 15]);
    expect(s.dono[14]).toBe(6);
  });
});

describe('página aberta (endereço, barra, aba) de cada dupla', () => {
  it('abertura de parte de uma página só, com a primeira seção ao lado: a dupla é da parte', () => {
    const s = montarSequencia([{ contagem: 1, iniciaParte: true }, { contagem: 3 }, { contagem: 2 }], 2);
    expect(casasDaVirada(s, 0)).toEqual([0, 1]);
    expect(donoDaVirada(s, 0)).toBe(0);
    expect(donoDaVirada(s, 1)).toBe(1); // [seção p. 2, seção p. 3]
    expect(donoDaVirada(s, 2)).toBe(2); // [seção seguinte começa à esquerda]
  });
});

describe('livro de uma página (tablet)', () => {
  const s = montarSequencia(itens, 1);
  it('sem páginas em branco, numeração de 1 em diante', () => {
    expect(s.brancas.size).toBe(0);
    expect(s.inicio).toEqual([0, 3, 5, 7, 10, -1, 12]);
    expect(s.viradas).toBe(16);
    expect(casasDaVirada(s, 0)).toEqual([0]);
    expect(numeroDaCasa(s, 15)).toBe('16');
    expect(primeiraVirada(s, 6)).toBe(12);
  });
});
