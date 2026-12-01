/**
 * Abertura da capa, como um livro.
 *
 * Na página inicial, o clique na capa guarda onde ela estava (e a imagem) e
 * troca de página na hora. Na página do livro, antes de ela aparecer, a capa é
 * desenhada no mesmo lugar e gira na lombada (borda esquerda) enquanto o livro
 * vai para o centro da área de leitura. Ao terminar, a primeira dupla de
 * páginas (ou a primeira página, no celular) já está na posição final.
 * Recarregar a página não passa pela capa de novo: o pedido é usado uma vez só.
 */

const CHAVE = 'ipv6:abrir-capa';
const DURACAO = 800;
const CURVA = 'cubic-bezier(0.45, 0.05, 0.3, 1)';

type Pedido = { x: number; y: number; w: number; h: number; src: string };

export function pedirAberturaDaCapa(pedido: Pedido) {
  try {
    sessionStorage.setItem(CHAVE, JSON.stringify(pedido));
    return true;
  } catch {
    return false;
  }
}

function lerPedido(): Pedido | null {
  try {
    const p = JSON.parse(sessionStorage.getItem(CHAVE) ?? 'null');
    sessionStorage.removeItem(CHAVE);
    return p;
  } catch {
    return null;
  }
}

export function abrirCapaSePedido(livro: HTMLElement) {
  const raiz = document.documentElement;
  const pedido = lerPedido();
  const revelar = () => delete raiz.dataset.abrindoCapa;
  if (!pedido || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return revelar();

  const r = livro.getBoundingClientRect();
  const dupla = livro.dataset.colunas === '2';
  // Livro aberto: a capa pousa à esquerda da lombada e a primeira página fica à direita
  const alvo = dupla ? { x: r.left + r.width / 2, y: r.top, w: r.width / 2, h: r.height } : { x: r.left, y: r.top, w: r.width, h: r.height };

  const voo = document.createElement('div');
  voo.className = 'capa-voo';
  voo.setAttribute('aria-hidden', 'true');
  voo.innerHTML =
    '<div class="capa-voo__miolo"></div><div class="capa-voo__capa"><img class="capa-voo__frente" alt="" /><div class="capa-voo__verso"></div></div>';
  voo.querySelector('img')!.src = pedido.src;
  document.body.append(voo);

  const caixa = (c: { x: number; y: number; w: number; h: number }) => ({
    left: `${c.x}px`,
    top: `${c.y}px`,
    width: `${c.w}px`,
    height: `${c.h}px`,
  });
  Object.assign(voo.style, caixa(alvo));
  const opcoes: KeyframeAnimationOptions = { duration: DURACAO, easing: CURVA, fill: 'both' };
  const mover = voo.animate([caixa(pedido), caixa(alvo)], opcoes);
  const capa = voo.querySelector<HTMLElement>('.capa-voo__capa')!;
  const giro = capa.animate([{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(-180deg)' }], opcoes);
  // Frente e verso trocam aos 90° (sem depender de backface-visibility, falho no Safari)
  const metade = (de: number) => [
    { opacity: de, offset: 0 },
    { opacity: de, offset: 0.5 },
    { opacity: 1 - de, offset: 0.5001 },
    { opacity: 1 - de, offset: 1 },
  ];
  voo.querySelector<HTMLElement>('.capa-voo__frente')!.animate(metade(1), { ...opcoes, easing: CURVA });
  voo.querySelector<HTMLElement>('.capa-voo__verso')!.animate(metade(0), { ...opcoes, easing: CURVA });

  let terminou = false;
  const fim = () => {
    if (terminou) return;
    terminou = true;
    revelar();
    const sumir = voo.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, easing: 'ease-out', fill: 'forwards' });
    sumir.finished.then(() => voo.remove(), () => voo.remove());
  };
  Promise.all([mover.finished, giro.finished]).then(fim, fim);
  // Se a aba ficar em segundo plano, as animações podem não terminar: garante o fim
  setTimeout(fim, DURACAO + 400);
  document.addEventListener('astro:before-swap', () => voo.remove(), { once: true });
}

/** Abre o livro direto, sem a animação da capa (celular voltando para onde parou). */
export function descartarAberturaDaCapa() {
  lerPedido();
}
