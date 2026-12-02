import { beforeEach, describe, expect, it } from 'vitest';
import {
  CHAVES, alternarLida, lerLidas, lerPosicao, gravarPosicao, lerResposta, lerTema, gravarTema, temaOposto,
  progressoDosExercicios, respondido, salvarResposta, gravarUltimaSecao, lerUltimaSecao,
} from '../../src/scripts/memoria';

beforeEach(() => localStorage.clear());

describe('lembrar onde parou', () => {
  it('grava e lê a posição da página', () => {
    gravarPosicao({ caminho: '/manual/parte-2/', caractere: 1234 });
    expect(lerPosicao('/manual/parte-2/')).toEqual({ caminho: '/manual/parte-2/', caractere: 1234 });
    expect(lerPosicao()).not.toBeNull();
  });
  it('não usa a posição de outra página', () => {
    gravarPosicao({ caminho: '/a/', caractere: 9 });
    expect(lerPosicao('/b/')).toBeNull();
  });
  it('ignora posição corrompida', () => {
    localStorage.setItem(CHAVES.posicao, '{"caminho": 3}');
    expect(lerPosicao()).toBeNull();
    localStorage.setItem(CHAVES.posicao, 'não é json');
    expect(lerPosicao()).toBeNull();
  });
  it('última seção lida (botão "Continuar de onde parei")', () => {
    expect(lerUltimaSecao()).toBeNull();
    gravarUltimaSecao('3.5');
    expect(lerUltimaSecao()).toBe('3.5');
  });
});

describe('progresso', () => {
  it('marcar e desmarcar seções lidas', () => {
    expect(lerLidas().size).toBe(0);
    alternarLida('1.1');
    alternarLida('1.2');
    expect([...lerLidas()]).toEqual(['1.1', '1.2']);
    alternarLida('1.1');
    expect([...lerLidas()]).toEqual(['1.2']);
    localStorage.setItem(CHAVES.lidas, '"x"');
    expect(lerLidas().size).toBe(0);
  });
});

describe('exercícios', () => {
  it('salva a resposta; resposta em branco não conta como respondida', () => {
    salvarResposta('ex-1-1', 'fe80::1');
    expect(lerResposta('ex-1-1')).toBe('fe80::1');
    expect(respondido('ex-1-1')).toBe(true);
    salvarResposta('ex-1-1', '   ');
    expect(respondido('ex-1-1')).toBe(false);
    expect(localStorage.getItem(CHAVES.exercicio('ex-1-1'))).toBeNull();
  });
  it('progresso por parte e partes concluídas', () => {
    salvarResposta('a1', 'x');
    salvarResposta('a2', 'y');
    salvarResposta('b1', 'z');
    const p = progressoDosExercicios([['a1', 'a2'], ['b1', 'b2', 'b3'], []]);
    expect(p.respondidos).toBe(3);
    expect(p.concluidas).toBe(1);
    expect(p.porParte[1]).toEqual({ feitos: 1, total: 3, fracao: 1 / 3 });
    expect(p.porParte[2].fracao).toBe(0);
  });
});

describe('tema', () => {
  it('grava e lê o tema; valor estranho é ignorado', () => {
    expect(lerTema()).toBeNull();
    gravarTema('escuro');
    expect(lerTema()).toBe('escuro');
    localStorage.setItem(CHAVES.tema, 'roxo');
    expect(lerTema()).toBeNull();
  });
  it('o botão leva ao tema oposto', () => {
    expect(temaOposto(true)).toBe('claro');
    expect(temaOposto(false)).toBe('escuro');
  });
});
