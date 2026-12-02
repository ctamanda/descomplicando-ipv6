import { beforeEach, describe, expect, it } from 'vitest';
import { faixa, limparProgresso, melhor, salvarTentativa, secoesMaisErradas, tentativasDoNivel, type Tentativa } from '../../src/scripts/quiz-progresso';

const t = (acertos: number, total: number, secoesErradas: string[] = []): Tentativa => ({ data: new Date().toISOString(), acertos, total, erradas: [], secoesErradas });

beforeEach(() => localStorage.clear());

describe('recordes e histórico do Quiz', () => {
  it('salva e lê as tentativas por modo, separadas', () => {
    salvarTentativa('quiz', t(10, 15));
    salvarTentativa('desafio-facil', t(5, 10));
    expect(tentativasDoNivel('quiz')).toHaveLength(1);
    expect(tentativasDoNivel('desafio-facil')[0].acertos).toBe(5);
    expect(tentativasDoNivel('desafio-dificil')).toEqual([]);
  });
  it('guarda no máximo as 20 últimas', () => {
    for (let i = 0; i < 25; i++) salvarTentativa('quiz', t(i % 15, 15));
    const lista = tentativasDoNivel('quiz');
    expect(lista).toHaveLength(20);
    expect(lista[19].acertos).toBe(24 % 15);
  });
  it('melhor nota pela proporção de acertos', () => {
    expect(melhor([t(10, 20), t(9, 10), t(14, 15)])!.acertos).toBe(14);
    expect(melhor([])).toBeNull();
  });
  it('seções mais erradas, da mais para a menos', () => {
    expect(secoesMaisErradas([t(0, 1, ['3.5', '2.1']), t(0, 1, ['3.5', '10.1'])])).toEqual([['3.5', 2], ['2.1', 1], ['10.1', 1]]);
  });
  it('faixas de desempenho', () => {
    expect(faixa(95).rotulo).toBe('Excelente');
    expect(faixa(70).rotulo).toBe('Bom domínio');
    expect(faixa(50).rotulo).toBe('Em construção');
    expect(faixa(10).rotulo).toBe('Precisa revisar');
  });
  it('limpar apaga tudo; dados corrompidos não quebram', () => {
    salvarTentativa('quiz', t(1, 1));
    limparProgresso();
    expect(tentativasDoNivel('quiz')).toEqual([]);
    localStorage.setItem('ipv6:quiz', '{quebrado');
    expect(tentativasDoNivel('quiz')).toEqual([]);
  });
});
