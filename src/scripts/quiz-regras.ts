/**
 * Regras do Quiz e do Desafio, sem tela: sorteio, pontuação, relógio e
 * resultado. Ficam aqui para serem testadas sozinhas (tests/unidade).
 */
export type Questao = {
  id: string; parte: number; parteTitulo: string; nivel: string; secao: string; secaoTitulo: string; href: string;
  enunciado: string; alternativas: string[]; correta: number; explicacao: string;
};
export type Dificuldade = 'facil' | 'medio' | 'dificil';
export type Rodada = { questao: Questao; ordem: number[]; escolhida: number | null; tempoMs: number };

export const CONFIG: Record<Dificuldade, { nome: string; total: number; segundos: number; niveis: string[] }> = {
  facil: { nome: 'Fácil', total: 10, segundos: 45, niveis: ['basico'] },
  medio: { nome: 'Médio', total: 15, segundos: 30, niveis: ['basico', 'intermediario'] },
  dificil: { nome: 'Difícil', total: 20, segundos: 20, niveis: ['basico', 'intermediario', 'avancado'] },
};
export const QUESTOES_DO_QUIZ = 15;
export const PONTOS_POR_ACERTO = 100;
/** A partir de quantos acertos seguidos a sequência aparece no placar. */
export const SEQUENCIA_VISIVEL = 3;

export function embaralhar<T>(lista: T[], aleatorio: () => number = Math.random): T[] {
  const a = [...lista];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(aleatorio() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Sorteia as questões da rodada, sem repetir. Sem `metadeAvancado`, garante
 * ao menos uma questão de cada parte (quando o total permite); com ele
 * (Desafio Difícil), metade das questões é do nível avançado.
 */
export function sortear(questoes: Questao[], total: number, niveis?: string[], metadeAvancado = false, aleatorio: () => number = Math.random) {
  const misturar = <T,>(l: T[]) => embaralhar(l, aleatorio);
  const banco = niveis ? questoes.filter((q) => niveis.includes(q.nivel)) : questoes;
  if (metadeAvancado) {
    const avancadas = misturar(banco.filter((q) => q.nivel === 'avancado')).slice(0, Math.ceil(total / 2));
    const restantes = misturar(banco.filter((q) => !avancadas.includes(q))).slice(0, total - avancadas.length);
    return misturar([...avancadas, ...restantes]).slice(0, Math.min(total, banco.length));
  }
  const porParte = new Map<number, Questao[]>();
  for (const q of banco) porParte.set(q.parte, [...(porParte.get(q.parte) ?? []), q]);
  // uma de cada parte primeiro; o resto completa a rodada; só então a ordem é misturada
  const escolhidas = misturar([...porParte.values()].map((grupo) => misturar(grupo)[0])).slice(0, total);
  const resto = misturar(banco.filter((q) => !escolhidas.includes(q))).slice(0, Math.max(0, total - escolhidas.length));
  return misturar([...escolhidas, ...resto]);
}

/** Monta a rodada: questões sorteadas, cada uma com as alternativas embaralhadas. */
export function montarRodada(questoes: Questao[], dificuldade?: Dificuldade, aleatorio: () => number = Math.random): Rodada[] {
  const total = dificuldade ? CONFIG[dificuldade].total : QUESTOES_DO_QUIZ;
  return sortear(questoes, total, dificuldade ? CONFIG[dificuldade].niveis : undefined, dificuldade === 'dificil', aleatorio).map((q) => ({
    questao: q,
    ordem: embaralhar(q.alternativas.map((_, i) => i), aleatorio),
    escolhida: null,
    tempoMs: 0,
  }));
}

/** Placar depois de uma resposta: acerto soma pontos e aumenta a sequência; erro zera a sequência. */
export function pontuar(placar: { pontos: number; sequencia: number }, certo: boolean) {
  return certo ? { pontos: placar.pontos + PONTOS_POR_ACERTO, sequencia: placar.sequencia + 1 } : { pontos: placar.pontos, sequencia: 0 };
}

/** Relógio do Desafio: o que mostrar depois de `decorridoMs` numa questão de `limiteSeg` segundos. */
export function relogio(limiteSeg: number, decorridoMs: number) {
  const limite = limiteSeg * 1000;
  const restante = Math.max(0, limite - decorridoMs);
  return {
    restante,
    segundos: Math.ceil(restante / 1000),
    fracao: restante / limite,
    // nos últimos 5 segundos o anel fica amarelo e, no fim, vermelho
    faixa: restante <= 2500 ? 'vermelho' : restante <= 5000 ? 'amarelo' : 'azul',
    esgotado: restante <= 0,
  } as const;
}

/** Resultado da rodada. Questão sem resposta (tempo esgotado: -1) conta como erro. */
export function resultado(rodada: Rodada[]) {
  const total = rodada.length;
  const acertos = rodada.filter((r) => r.escolhida === r.questao.correta).length;
  const semResposta = rodada.filter((r) => r.escolhida === -1 || r.escolhida === null).length;
  const pct = total ? Math.round((acertos / total) * 100) : 0;
  return { total, acertos, semResposta, pct, erradas: rodada.filter((r) => r.escolhida !== r.questao.correta) };
}

/** Mensagem do alto da tela de resultado. */
export function titulo(pct: number) {
  if (pct > 80) return 'Mandou bem!';
  if (pct >= 50) return 'Quase lá!';
  return 'Bora revisar?';
}

/** Chave do recorde: um para o Quiz, um para cada dificuldade do Desafio. */
export const chaveRecorde = (modo: 'quiz' | 'desafio', dificuldade?: Dificuldade) => (modo === 'quiz' ? 'quiz' : `desafio-${dificuldade}`);
