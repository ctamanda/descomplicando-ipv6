import { describe, expect, it } from 'vitest';
import { CONFIG, PONTOS_POR_ACERTO, QUESTOES_DO_QUIZ, chaveRecorde, embaralhar, montarRodada, pontuar, relogio, resultado, sortear, titulo, type Questao } from '../../src/scripts/quiz-regras';

/** Gerador previsível (mesma semente, mesma sequência). */
function semente(n: number) {
  let s = n;
  return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
}
const niveis = ['basico', 'intermediario', 'avancado'];
const banco: Questao[] = Array.from({ length: 90 }, (_, i) => ({
  id: `q${i}`,
  parte: (i % 6) + 1,
  parteTitulo: `Parte ${(i % 6) + 1}`,
  nivel: niveis[i % 3],
  secao: `${(i % 6) + 1}.1`,
  secaoTitulo: 'Seção',
  href: '#',
  enunciado: `Questão ${i}`,
  alternativas: ['a', 'b', 'c', 'd'],
  correta: i % 4,
  explicacao: '',
}));

describe('sorteio', () => {
  it('embaralhar mantém os mesmos itens e não altera a lista original', () => {
    const lista = [1, 2, 3, 4, 5, 6];
    const r = embaralhar(lista, semente(1));
    expect([...r].sort()).toEqual(lista);
    expect(lista).toEqual([1, 2, 3, 4, 5, 6]);
  });
  it('Quiz: 15 questões sem repetir, com todas as partes representadas', () => {
    for (let s = 1; s <= 20; s++) {
      const r = sortear(banco, QUESTOES_DO_QUIZ, undefined, false, semente(s));
      expect(r).toHaveLength(15);
      expect(new Set(r.map((q) => q.id)).size).toBe(15);
      expect(new Set(r.map((q) => q.parte)).size).toBe(6);
    }
  });
  it('Desafio: só os níveis da dificuldade e a quantidade certa', () => {
    for (const d of ['facil', 'medio', 'dificil'] as const) {
      const r = montarRodada(banco, d, semente(7));
      expect(r).toHaveLength(CONFIG[d].total);
      expect(r.every((x) => CONFIG[d].niveis.includes(x.questao.nivel))).toBe(true);
      expect(new Set(r.map((x) => x.questao.id)).size).toBe(r.length);
    }
  });
  it('Desafio Difícil: pelo menos metade avançada', () => {
    const r = montarRodada(banco, 'dificil', semente(3));
    expect(r.filter((x) => x.questao.nivel === 'avancado').length).toBeGreaterThanOrEqual(CONFIG.dificil.total / 2);
  });
  it('banco menor que a rodada: usa o que houver, sem repetir', () => {
    expect(sortear(banco.slice(0, 5), 15, undefined, false, semente(2))).toHaveLength(5);
  });
  it('alternativas embaralhadas: cada rodada tem uma permutação completa', () => {
    for (const x of montarRodada(banco, undefined, semente(9))) expect([...x.ordem].sort()).toEqual([0, 1, 2, 3]);
  });
});

describe('pontuação', () => {
  it('acerto soma pontos e sequência; erro zera a sequência e mantém os pontos', () => {
    let p = { pontos: 0, sequencia: 0 };
    p = pontuar(p, true);
    p = pontuar(p, true);
    expect(p).toEqual({ pontos: 2 * PONTOS_POR_ACERTO, sequencia: 2 });
    p = pontuar(p, false);
    expect(p).toEqual({ pontos: 2 * PONTOS_POR_ACERTO, sequencia: 0 });
  });
});

describe('temporizador do Desafio', () => {
  it('conta os segundos para baixo, arredondando para cima', () => {
    expect(relogio(20, 0)).toMatchObject({ segundos: 20, faixa: 'azul', esgotado: false, fracao: 1 });
    expect(relogio(20, 100)).toMatchObject({ segundos: 20 });
    expect(relogio(20, 1000)).toMatchObject({ segundos: 19 });
  });
  it('amarelo nos últimos 5 s, vermelho nos últimos 2,5 s, esgotado no fim', () => {
    expect(relogio(20, 15_500).faixa).toBe('amarelo');
    expect(relogio(20, 18_000).faixa).toBe('vermelho');
    expect(relogio(20, 20_000)).toMatchObject({ segundos: 0, esgotado: true, fracao: 0 });
    expect(relogio(20, 25_000)).toMatchObject({ restante: 0, esgotado: true });
  });
});

describe('resultados', () => {
  it('acertos, sem resposta e porcentagem', () => {
    const rodada = montarRodada(banco, 'facil', semente(5));
    rodada.forEach((r, i) => (r.escolhida = i < 6 ? r.questao.correta : i < 8 ? (r.questao.correta + 1) % 4 : -1));
    const r = resultado(rodada);
    expect(r).toMatchObject({ total: 10, acertos: 6, semResposta: 2, pct: 60 });
    expect(r.erradas).toHaveLength(4);
  });
  it('mensagens por faixa', () => {
    expect(titulo(100)).toBe('Mandou bem!');
    expect(titulo(80)).toBe('Quase lá!');
    expect(titulo(50)).toBe('Quase lá!');
    expect(titulo(49)).toBe('Bora revisar?');
  });
  it('rodada vazia não divide por zero', () => {
    expect(resultado([]).pct).toBe(0);
  });
  it('recordes separados por modo e dificuldade', () => {
    expect(chaveRecorde('quiz')).toBe('quiz');
    expect(chaveRecorde('desafio', 'dificil')).toBe('desafio-dificil');
  });
});
