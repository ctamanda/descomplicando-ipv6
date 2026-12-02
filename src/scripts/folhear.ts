/**
 * Animação de virar a folha.
 *
 * O texto de verdade (interativo) já vai direto para a nova página; por cima
 * dele, uma camada decorativa gira uma "folha" em 3D com cópias das páginas
 * envolvidas (que podem ser de seções diferentes: o livro é um só). Com duas páginas:
 *   avançar:  [velha esq. (fixa)] [folha: frente = velha dir., verso = nova esq.]
 *   voltar:   [folha: frente = velha esq., verso = nova dir.] [velha dir. (fixa)]
 * Com uma página, a folha atual gira pela borda esquerda e revela a próxima.
 *
 * Folhear rápido (sumário, abas, links para longe): várias folhas giram em
 * sequência, cada uma um pouco depois da outra; as do meio são papel, como o
 * borrão de um livro folheado, e todas pousam já mostrando a página de destino.
 */

const DURACAO = 620;
const DURACAO_RAPIDA = 420;
const INTERVALO_RAPIDO = 55;
const CURVA = 'cubic-bezier(0.45, 0.05, 0.25, 1)';

type Geometria = { colunas: number; largura: number; vao: number };
/** Páginas de uma virada: [esquerda, direita] (duas colunas) ou [única]; null = página em branco. */
export type Dupla = (HTMLElement | null)[];

export function criarFolheador(livro: HTMLElement, texto: HTMLElement) {
  let geo: Geometria = { colunas: 1, largura: 0, vao: 0 };
  let camada: HTMLElement | null = null;
  let animacoes: Animation[] = [];
  let aoTerminar: (() => void) | null = null;

  function preparar(g: Geometria) {
    geo = g;
  }

  /** Posição de uma página (coluna 0 ou 1 da virada) dentro do livro. */
  function origemDaPagina(coluna: 0 | 1) {
    const rl = livro.getBoundingClientRect();
    const rt = texto.getBoundingClientRect();
    return { x: rt.left - rl.left + coluna * (geo.largura + geo.vao), y: rt.top - rl.top };
  }

  function face(lado: 'esq' | 'dir' | 'inteira', pagina: HTMLElement | null, coluna: 0 | 1 = 0) {
    const el = document.createElement('div');
    el.className = `virada__face virada__face--${lado}`;
    if (pagina) {
      const copia = pagina.cloneNode(true) as HTMLElement;
      copia.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
      copia.removeAttribute('id');
      copia.removeAttribute('data-visivel');
      copia.classList.add('virada__copia');
      const { x, y } = origemDaPagina(coluna);
      const inicioFace = lado === 'dir' ? livro.clientWidth / 2 : 0;
      copia.style.left = `${x - inicioFace}px`;
      copia.style.top = `${y}px`;
      el.append(copia);
    }
    const sombra = document.createElement('div');
    sombra.className = 'virada__sombra';
    el.append(sombra);
    return el;
  }

  function folha(lado: 'esq' | 'dir' | 'inteira', frente: HTMLElement, verso: HTMLElement) {
    const el = document.createElement('div');
    el.className = `virada__folha virada__folha--${lado}`;
    frente.classList.add('virada__frente');
    verso.classList.add('virada__verso');
    el.append(frente, verso);
    return el;
  }

  function abrirCamada(...filhos: HTMLElement[]) {
    terminar();
    camada = document.createElement('div');
    camada.className = 'livro__viradas';
    camada.setAttribute('aria-hidden', 'true');
    camada.inert = true;
    camada.append(...filhos);
    livro.append(camada);
  }

  function girar(f: HTMLElement, de: number, para: number, atraso = 0, duracao = DURACAO) {
    const opcoes: KeyframeAnimationOptions = { duration: duracao, delay: atraso, easing: CURVA, fill: 'both' };
    animacoes.push(f.animate([{ transform: `rotateY(${de}deg)` }, { transform: `rotateY(${para}deg)` }], opcoes));
    const frente = f.querySelector<HTMLElement>('.virada__frente .virada__sombra');
    const verso = f.querySelector<HTMLElement>('.virada__verso .virada__sombra');
    if (frente) animacoes.push(frente.animate([{ opacity: 0 }, { opacity: 0.06 }], { ...opcoes, duration: duracao / 2 }));
    if (verso) animacoes.push(verso.animate([{ opacity: 0.06 }, { opacity: 0.06, offset: 0.5 }, { opacity: 0 }], opcoes));
  }

  /** Encerra na hora uma virada em andamento (ex.: cliques seguidos). */
  function terminar() {
    animacoes.forEach((a) => a.cancel());
    animacoes = [];
    camada?.remove();
    camada = null;
    const fim = aoTerminar;
    aoTerminar = null;
    fim?.();
  }

  function aoAcabar() {
    const lote = animacoes;
    Promise.all(lote.map((a) => a.finished))
      .then(() => {
        if (animacoes === lote) terminar();
      })
      .catch(() => {});
  }

  const emAndamento = () => !!camada;

  /**
   * Vira da dupla `antes` para a dupla `depois`. `mostrar` põe o texto real na
   * nova página. `folhas` > 1: folhear rápido, com folhas de papel no meio.
   */
  function virar(antes: Dupla, depois: Dupla, avancar: boolean, mostrar: () => void, folhas = 1) {
    const n = Math.max(1, Math.min(folhas, 8));
    const rapido = n > 1;
    const duracao = rapido ? DURACAO_RAPIDA : DURACAO;
    if (geo.colunas === 2) {
      const lista: HTMLElement[] = [];
      for (let i = 0; i < n; i++) {
        // o verso de todas é a página nova: a primeira folha que pousa fica por cima das outras
        const primeira = i === 0;
        if (avancar) lista.push(folha('dir', face('dir', primeira ? antes[1] : null, 1), face('esq', depois[0], 0)));
        else lista.push(folha('esq', face('esq', primeira ? antes[0] : null, 0), face('dir', depois[1], 1)));
      }
      // a primeira folha fica por cima: as de papel saem de baixo dela
      const fixa = avancar ? face('esq', antes[0], 0) : face('dir', antes[1], 1);
      abrirCamada(fixa, ...[...lista].reverse());
      lista.forEach((f, i) => girar(f, 0, avancar ? -180 : 180, i * INTERVALO_RAPIDO, duracao));
      mostrar();
    } else if (avancar) {
      const lista: HTMLElement[] = [];
      for (let i = 0; i < n; i++) lista.push(folha('inteira', face('inteira', i === 0 ? antes[0] : null), face('inteira', null)));
      abrirCamada(...[...lista].reverse());
      lista.forEach((f, i) => girar(f, 0, -180, i * INTERVALO_RAPIDO, duracao));
      mostrar();
    } else {
      // voltando: a página anterior desce por cima da atual
      const lista: HTMLElement[] = [];
      for (let i = 0; i < n; i++) lista.push(folha('inteira', face('inteira', i === n - 1 ? depois[0] : null), face('inteira', null)));
      abrirCamada(...lista);
      lista.forEach((f, i) => girar(f, -180, 0, i * INTERVALO_RAPIDO, duracao));
      aoTerminar = mostrar;
    }
    aoAcabar();
  }

  return { preparar, virar, terminar, emAndamento };
}
