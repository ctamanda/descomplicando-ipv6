/**
 * Animação de virar a folha.
 *
 * O texto de verdade (interativo) já vai direto para a nova página; por cima
 * dele, uma camada decorativa gira uma "folha" em 3D com cópias das páginas
 * envolvidas. Com duas páginas:
 *   avançar:  [velha esq. (fixa)] [folha: frente = velha dir., verso = nova esq.]
 *   voltar:   [folha: frente = velha esq., verso = nova dir.] [velha dir. (fixa)]
 * Com uma página, a folha atual gira pela borda esquerda e revela a próxima.
 */

const DURACAO = 620;
const CURVA = 'cubic-bezier(0.45, 0.05, 0.25, 1)';

type Geometria = { colunas: number; largura: number; vao: number };

export function criarFolheador(livro: HTMLElement, texto: HTMLElement) {
  let paginas: HTMLElement[] = [];
  let geo: Geometria = { colunas: 1, largura: 0, vao: 0 };
  let camada: HTMLElement | null = null;
  let animacoes: Animation[] = [];
  let aoTerminar: (() => void) | null = null;

  function preparar(novas: HTMLElement[], g: Geometria) {
    paginas = novas;
    geo = g;
  }

  /** Posição de uma página (coluna 0 ou 1 da virada) dentro do livro. */
  function origemDaPagina(coluna: 0 | 1) {
    const rl = livro.getBoundingClientRect();
    const rt = texto.getBoundingClientRect();
    return { x: rt.left - rl.left + coluna * (geo.largura + geo.vao), y: rt.top - rl.top };
  }

  function face(lado: 'esq' | 'dir' | 'inteira', pagina: number | null, coluna: 0 | 1 = 0) {
    const el = document.createElement('div');
    el.className = `virada__face virada__face--${lado}`;
    if (pagina !== null && paginas[pagina]) {
      const copia = paginas[pagina].cloneNode(true) as HTMLElement;
      copia.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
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

  /** Vira de `de` para `para` (índices de virada). `mostrar` põe o texto real na nova página. */
  function virar(de: number, para: number, mostrar: () => void) {
    const avancar = para > de;
    if (geo.colunas === 2) {
      if (avancar) {
        const f = folha('dir', face('dir', 2 * de + 1, 1), face('esq', 2 * para, 0));
        abrirCamada(face('esq', 2 * de, 0), f);
        girar(f, 0, -180);
      } else {
        const f = folha('esq', face('esq', 2 * de, 0), face('dir', 2 * para + 1, 1));
        abrirCamada(face('dir', 2 * de + 1, 1), f);
        girar(f, 0, 180);
      }
      mostrar();
    } else if (avancar) {
      const f = folha('inteira', face('inteira', de), face('inteira', null));
      abrirCamada(f);
      girar(f, 0, -180);
      mostrar();
    } else {
      // voltando: a página anterior desce por cima da atual
      const f = folha('inteira', face('inteira', para), face('inteira', null));
      abrirCamada(f);
      girar(f, -180, 0);
      aoTerminar = mostrar;
    }
    aoAcabar();
  }

  return { preparar, virar, terminar };
}
