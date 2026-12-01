/**
 * Abertura da capa, como um livro.
 *
 * Na página inicial, o clique na capa guarda onde ela estava (e a imagem) e
 * troca de página na hora. Na página do livro, a capa é desenhada exatamente
 * onde estava e, numa animação só (800 ms, ease-in-out), vai até o livro
 * enquanto gira na dobradiça da borda esquerda, em 3D. Por baixo, o livro já
 * está na posição final e aparece aos poucos: não há salto no fim.
 *  - Computador (duas páginas): a capa sai da página da direita e pousa sobre a
 *    da esquerda, que aparece quando o verso da capa some.
 *  - Celular (leitura corrida) e tablet: a capa abre para a esquerda e revela a
 *    primeira página da leitura, com o cabeçalho já no lugar.
 * Só transform e opacity são animados (fluido no iPhone). Recarregar a página
 * ou voltar ao manual não repete a animação: o pedido vale uma vez só, e a
 * capa só abre animada uma vez por visita.
 */

const CHAVE = 'ipv6:abrir-capa';
const JA_ABRIU = 'ipv6:capa-aberta';
const DURACAO = 800;
const CURVA = 'cubic-bezier(0.45, 0, 0.55, 1)'; // ease-in-out

type Caixa = { x: number; y: number; w: number; h: number };
type Pedido = Caixa & { src: string };

/** A capa já abriu animada nesta visita? (as próximas aberturas vão direto) */
export function capaJaAbriu() {
  try {
    return !!sessionStorage.getItem(JA_ABRIU);
  } catch {
    return false;
  }
}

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

/** Onde a capa pousa: a página da direita (duas páginas) ou a área de leitura visível. */
function alvoDaCapa(livro: HTMLElement): Caixa {
  const r = livro.getBoundingClientRect();
  if (livro.dataset.colunas === '2') return { x: r.left + r.width / 2, y: r.top, w: r.width / 2, h: r.height };
  if (livro.hasAttribute('data-corrido')) {
    // leitura corrida: entre o cabeçalho e a barra inferior
    const topo = Math.max(r.top, document.querySelector('.cabecalho')?.getBoundingClientRect().bottom ?? 0);
    const base = Math.min(r.bottom, document.querySelector('[data-controles]')?.getBoundingClientRect().top ?? innerHeight);
    return { x: r.left, y: topo, w: r.width, h: Math.max(1, base - topo) };
  }
  return { x: r.left, y: r.top, w: r.width, h: r.height };
}

export function abrirCapaSePedido(livro: HTMLElement) {
  const raiz = document.documentElement;
  const pedido = lerPedido();
  const revelar = () => delete raiz.dataset.abrindoCapa;
  if (!pedido || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return revelar();
  try {
    sessionStorage.setItem(JA_ABRIU, '1');
  } catch {}

  const alvo = alvoDaCapa(livro);
  const voo = document.createElement('div');
  voo.className = 'capa-voo';
  voo.setAttribute('aria-hidden', 'true');
  voo.innerHTML = '<div class="capa-voo__capa"><img class="capa-voo__frente" alt="" /><div class="capa-voo__verso"></div></div>';
  voo.querySelector('img')!.src = pedido.src;
  // A caixa fica parada no lugar final; o caminho desde a capa da página inicial é feito por transform
  Object.assign(voo.style, { left: `${alvo.x}px`, top: `${alvo.y}px`, width: `${alvo.w}px`, height: `${alvo.h}px` });
  document.body.append(voo);

  const inicio = `translate(${pedido.x - alvo.x}px, ${pedido.y - alvo.y}px) scale(${pedido.w / alvo.w}, ${pedido.h / alvo.h})`;
  const opcoes: KeyframeAnimationOptions = { duration: DURACAO, easing: CURVA, fill: 'both' };
  const mover = voo.animate([{ transform: inicio }, { transform: 'none' }], opcoes);
  const capa = voo.querySelector<HTMLElement>('.capa-voo__capa')!;
  const giro = capa.animate([{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(-180deg)' }], opcoes);
  // Frente e verso trocam aos 90° (sem depender de backface-visibility, falho no Safari)
  const metade = (de: number) => [
    { opacity: de, offset: 0 },
    { opacity: de, offset: 0.5 },
    { opacity: 1 - de, offset: 0.5001 },
    { opacity: 1 - de, offset: 1 },
  ];
  voo.querySelector<HTMLElement>('.capa-voo__frente')!.animate(metade(1), opcoes);
  voo.querySelector<HTMLElement>('.capa-voo__verso')!.animate(metade(0), opcoes);

  // O livro já está no lugar final e aparece por baixo da capa enquanto ela abre
  revelar();
  const surgir = livro.animate([{ opacity: 0 }, { opacity: 1 }], {
    duration: DURACAO * 0.6,
    delay: DURACAO * 0.3,
    easing: 'ease-out',
    fill: 'backwards',
  });

  let terminou = false;
  const fim = () => {
    if (terminou) return;
    terminou = true;
    surgir.finish();
    const sumir = voo.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, easing: 'ease-out', fill: 'forwards' });
    sumir.finished.then(
      () => voo.remove(),
      () => voo.remove(),
    );
  };
  Promise.all([mover.finished, giro.finished]).then(fim, fim);
  // Se a aba ficar em segundo plano, as animações podem não terminar: garante o fim
  setTimeout(fim, DURACAO + 400);
  document.addEventListener('astro:before-swap', () => voo.remove(), { once: true });
}
