/**
 * O que o site lembra neste navegador (localStorage), num lugar só: onde a
 * pessoa parou, seções lidas, respostas dos exercícios e tema. Sem
 * armazenamento (navegação privada, bloqueio), tudo vale só nesta visita e
 * nada quebra. Testado em tests/unidade/memoria.test.ts.
 */
export const CHAVES = {
  posicao: 'ipv6:posicao',
  rolagem: 'ipv6:rolagem',
  ultimaSecao: 'ipv6:ultima-secao',
  lidas: 'ipv6:lidas',
  tema: 'ipv6:tema',
  lateral: 'ipv6:lateral',
  exercicio: (id: string) => `ipv6:exercicio:${id}`,
} as const;

export function lerTexto(chave: string): string | null {
  try {
    return localStorage.getItem(chave);
  } catch {
    return null;
  }
}
export function gravarTexto(chave: string, valor: string) {
  try {
    localStorage.setItem(chave, valor);
  } catch {}
}
export function apagar(chave: string) {
  try {
    localStorage.removeItem(chave);
  } catch {}
}
export function lerJson<T>(chave: string): T | null {
  try {
    return JSON.parse(lerTexto(chave) ?? 'null') as T | null;
  } catch {
    return null;
  }
}
export function gravarJson(chave: string, valor: unknown) {
  gravarTexto(chave, JSON.stringify(valor));
}

/* ---------- Onde parou ---------- */
export type Posicao = { caminho: string; caractere: number };
export function gravarPosicao(p: Posicao) {
  gravarJson(CHAVES.posicao, p);
}
/** Posição salva para esta página (`caminho`), ou null se a salva for de outra. */
export function lerPosicao(caminho?: string): Posicao | null {
  const p = lerJson<Posicao>(CHAVES.posicao);
  if (!p || typeof p.caminho !== 'string' || typeof p.caractere !== 'number') return null;
  return caminho === undefined || p.caminho === caminho ? p : null;
}
export function gravarUltimaSecao(id: string) {
  gravarTexto(CHAVES.ultimaSecao, id);
}
export function lerUltimaSecao() {
  return lerTexto(CHAVES.ultimaSecao);
}

/* ---------- Tema ---------- */
export type Tema = 'claro' | 'escuro';
export function lerTema(): Tema | null {
  const t = lerTexto(CHAVES.tema);
  return t === 'claro' || t === 'escuro' ? t : null;
}
export function gravarTema(t: Tema) {
  gravarTexto(CHAVES.tema, t);
}
/** O tema depois de apertar o botão: o contrário do que se vê agora. */
export const temaOposto = (escuroAgora: boolean): Tema => (escuroAgora ? 'claro' : 'escuro');

/* ---------- Exercícios ---------- */
export function lerResposta(id: string) {
  return lerTexto(CHAVES.exercicio(id)) ?? '';
}
export function salvarResposta(id: string, texto: string) {
  if (texto.trim()) gravarTexto(CHAVES.exercicio(id), texto);
  else apagar(CHAVES.exercicio(id));
}
export function respondido(id: string) {
  return !!lerResposta(id).trim();
}
/** Progresso dos exercícios por parte (listas de ids): respondidos e partes concluídas. */
export function progressoDosExercicios(partes: string[][]) {
  const porParte = partes.map((ids) => {
    const feitos = ids.filter(respondido).length;
    return { feitos, total: ids.length, fracao: feitos / Math.max(1, ids.length) };
  });
  return {
    porParte,
    respondidos: porParte.reduce((s, p) => s + p.feitos, 0),
    concluidas: porParte.filter((p) => p.total > 0 && p.feitos === p.total).length,
  };
}

/* ---------- Seções lidas ---------- */
export function lerLidas(): Set<string> {
  const l = lerJson<unknown>(CHAVES.lidas);
  return new Set(Array.isArray(l) ? l.filter((x): x is string => typeof x === 'string') : []);
}
/** Marca ou desmarca a seção `id` como lida; devolve o conjunto novo. */
export function alternarLida(id: string): Set<string> {
  const lidas = lerLidas();
  if (lidas.has(id)) lidas.delete(id);
  else lidas.add(id);
  gravarJson(CHAVES.lidas, [...lidas]);
  return lidas;
}
