/**
 * A abertura do livro (cerca de 1,3 s), da capa da página inicial até o leitor.
 *
 *   0 a 350 ms     O texto da página inicial some num fade (o fundo da cena
 *                  cobre tudo com a mesma cor do fundo do leitor) e a capa
 *                  desliza da posição atual até o centro da tela, já no tamanho
 *                  exato da página do leitor (técnica FLIP: medir início e fim,
 *                  animar só transform).
 *   350 a 1000 ms  Com o livro parado no centro, a capa gira na dobradiça da
 *                  borda esquerda (rotateY de 0 a -180°). No computador, o livro
 *                  desloca meia página para a direita na mesma animação e com a
 *                  mesma curva, para a dupla terminar centralizada. Por dentro da
 *                  capa aparece a folha de rosto (logo, título e autora).
 *   1000 a 1340 ms O livro aberto da animação termina exatamente no tamanho e na
 *                  posição da dupla do leitor, que já está montado e paginado
 *                  por baixo desde o clique. O texto da folha de rosto some
 *                  (140 ms, fica o papel) e então o texto do leitor aparece
 *                  sobre o mesmo papel (200 ms): nunca dois textos juntos. Se o
 *                  leitor ainda não estiver pronto, o livro aberto espera parado.
 *
 * A cena fica no <html>, fora do <body>: a troca de página do roteador do Astro
 * troca só o <body>, e a cena atravessa a navegação sem piscar. A troca acontece
 * quando o fundo da cena já cobre a página inicial, sem transição de página.
 * Só transform e opacity são animados. Com "reduzir movimento", só um fade de
 * 200 ms da capa para o leitor. Recarregar ou voltar ao manual não repete nada:
 * o pedido (sessionStorage) vale uma vez só.
 */
import { navigate } from 'astro:transitions/client';

export const PEDIDO = 'ipv6:abrir-capa';
const CURVA_ABRIR = 'cubic-bezier(0.65, 0, 0.35, 1)';
const CURVA_IR = 'cubic-bezier(0.4, 0, 0.2, 1)';
const T_IR = 350;
const T_ABRIR = 700;
const T_CRUZAR = 200;

type Caixa = { x: number; y: number; w: number; h: number };

/**
 * Onde a página do leitor vai ficar: um esqueleto invisível do leitor, com o
 * mesmo CSS (livro.css), medido na hora do clique.
 * Devolve a caixa de uma página e se o leitor mostra duas (computador).
 */
function medirLeitor(): { pagina: Caixa; dupla: boolean } {
  const cabecalho = document.querySelector('.cabecalho')?.getBoundingClientRect().bottom ?? 0;
  const vw = document.documentElement.clientWidth;
  const vh = window.innerHeight;
  const dupla = window.matchMedia('(min-width: 64rem)').matches;
  const corrido = window.matchMedia('(max-width: 47.99rem)').matches;
  const esqueleto = document.createElement('div');
  esqueleto.setAttribute('aria-hidden', 'true');
  esqueleto.style.cssText = `position:fixed;left:0;top:${cabecalho}px;width:${vw}px;height:${vh - cabecalho}px;visibility:hidden;pointer-events:none;z-index:-1`;
  esqueleto.innerHTML = `<div class="leitura__principal"><div class="mesa"><article class="livro" data-modo="paginado" data-colunas="${dupla ? 2 : 1}"><div class="livro__texto"></div></article></div><div class="controles" data-controles><button class="controles__sumario" type="button">Sumário</button><p class="controles__status">x</p><div class="controles__setas"><button class="botao-icone" type="button"></button></div></div></div>`;
  document.body.append(esqueleto);
  let pagina: Caixa;
  if (corrido) {
    // celular: leitura corrida, a página vai do cabeçalho até a barra inferior
    const barra = esqueleto.querySelector('.controles')!.getBoundingClientRect().height;
    pagina = { x: 0, y: cabecalho, w: vw, h: vh - cabecalho - barra };
  } else {
    const r = esqueleto.querySelector('.livro')!.getBoundingClientRect();
    pagina = dupla ? { x: r.left + r.width / 2, y: r.top, w: r.width / 2, h: r.height } : { x: r.left, y: r.top, w: r.width, h: r.height };
  }
  esqueleto.remove();
  return { pagina, dupla };
}

/** Espera o leitor avisar que está montado e paginado (livro.ts, evento "livro:pronto"). */
function esperarLeitor(): Promise<HTMLElement> {
  return new Promise((resolver) => {
    document.addEventListener('livro:pronto', (e) => resolver((e as CustomEvent<HTMLElement>).detail), { once: true });
  });
}

/** Partes do leitor que têm "tinta" (texto, números, abas): aparecem depois que a folha de rosto some. */
const TINTA_DO_LEITOR = '.livro__texto, .livro__num, .livro__cabeca, .livro__pilha, .livro__progresso, .abas';
const T_TINTA_SAI = 140;
const T_TINTA_ENTRA = 200;

/**
 * Passa da cena para o leitor em dois tempos, como tinta no papel: primeiro o
 * texto da folha de rosto some (fica só o papel, na mesma posição das páginas
 * do leitor); depois o texto do leitor aparece sobre esse papel, enquanto a
 * cena (já em branco) sai. Nunca há dois textos sobrepostos na tela.
 */
function revelar(livro: HTMLElement, cena: HTMLElement) {
  try {
    sessionStorage.removeItem(PEDIDO);
  } catch {}
  const tinta = [...cena.querySelectorAll<HTMLElement>('.abrindo__rosto > *')];
  const mostrarLeitor = () => {
    delete document.documentElement.dataset.abrindoCapa;
    const opcoes: KeyframeAnimationOptions = { duration: T_TINTA_ENTRA, easing: 'linear', fill: 'backwards' };
    livro.querySelectorAll<HTMLElement>(TINTA_DO_LEITOR).forEach((el) => el.animate([{ opacity: 0 }, { opacity: 1 }], opcoes));
    const sumir = cena.animate([{ opacity: 1 }, { opacity: 0 }], { duration: T_TINTA_ENTRA, easing: 'linear', fill: 'forwards' });
    sumir.finished.then(
      () => cena.remove(),
      () => cena.remove(),
    );
  };
  // com "reduzir movimento" não há folha de rosto na cena: só o fade
  if (!tinta.length) return mostrarLeitor();
  const saidas = tinta.map((el) => el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: T_TINTA_SAI, easing: 'linear', fill: 'forwards' }));
  Promise.all(saidas.map((a) => a.finished)).then(mostrarLeitor, mostrarLeitor);
}

/**
 * Troca de página sem transição de página: a cena já cobre a tela. Mesmo com
 * duração zero, a transição do navegador (View Transitions) esconde a tela por
 * um ou dois quadros enquanto troca a página. Só nesta navegação, a troca é
 * feita direto, e a cena (no <html>) continua animando sem nenhum quadro vazio.
 */
function irParaOLeitor(href: string) {
  type Iniciar = (atualizar: () => Promise<void> | void) => unknown;
  const doc = document as unknown as { startViewTransition?: Iniciar };
  const original = doc.startViewTransition;
  if (original) {
    doc.startViewTransition = (atualizar: () => Promise<void> | void) => {
      doc.startViewTransition = original;
      const feito = Promise.resolve().then(() => atualizar());
      return { updateCallbackDone: feito, ready: feito, finished: feito, skipTransition() {}, types: new Set() };
    };
  }
  navigate(href);
}

/** Abre o livro a partir da capa da página inicial e leva ao leitor em `href`. */
export function abrirLivro(capa: HTMLElement, href: string) {
  const reduzido = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cabecalho = document.querySelector('.cabecalho')?.getBoundingClientRect().bottom ?? 0;
  try {
    sessionStorage.setItem(PEDIDO, '1');
  } catch {}
  const pronto = esperarLeitor();

  // A cena, no <html>: o fundo (cor do fundo do leitor) cobre a página inicial abaixo do cabeçalho
  const cena = document.createElement('div');
  cena.className = 'abrindo';
  cena.setAttribute('aria-hidden', 'true');
  const fundo = document.createElement('div');
  fundo.className = 'abrindo__fundo';
  fundo.style.top = `${cabecalho}px`;
  cena.append(fundo);
  document.documentElement.append(cena);

  // Com "reduzir movimento": só o fade da página inicial para o leitor
  if (reduzido) {
    fundo.animate([{ opacity: 0 }, { opacity: 1 }], { duration: T_CRUZAR, fill: 'both' }).finished.then(() => irParaOLeitor(href));
    pronto.then((livro) => revelar(livro, cena));
    return;
  }

  const inicio = capa.getBoundingClientRect();
  const { pagina, dupla } = medirLeitor();
  // O livro fechado no centro: a capa no tamanho da página, centralizada na dupla
  const meia = dupla ? pagina.w / 2 : 0;
  const fechado: Caixa = { x: pagina.x - meia, y: pagina.y, w: pagina.w, h: pagina.h };

  const livro = document.createElement('div');
  livro.className = 'abrindo__livro';
  Object.assign(livro.style, { left: `${fechado.x}px`, top: `${fechado.y}px`, width: `${fechado.w}px`, height: `${fechado.h}px` });
  // a página de dentro: a folha de rosto (logo, título e autora)
  const rosto = capa.parentElement?.querySelector<HTMLElement>('.capa__rosto')?.cloneNode(true) as HTMLElement | undefined;
  if (rosto) {
    rosto.classList.add('abrindo__rosto');
    livro.append(rosto);
  }
  // a capa: frente (a imagem) e verso (o papel que pousa à esquerda)
  const img = capa.querySelector<HTMLImageElement>('img')!;
  const folha = document.createElement('div');
  folha.className = 'abrindo__capa';
  const frente = document.createElement('img');
  frente.className = 'abrindo__frente';
  frente.alt = '';
  frente.src = img.currentSrc || img.src;
  const verso = document.createElement('div');
  verso.className = 'abrindo__verso';
  folha.append(frente, verso);
  livro.append(folha);
  cena.append(livro);
  // quem anda agora é a capa da cena: o livro fechado da página some inteiro (capa e folha de rosto)
  (capa.parentElement ?? capa).style.visibility = 'hidden';

  // Uma linha do tempo só (Web Animations): ir ao centro, depois abrir deslocando meia página
  const total = T_IR + T_ABRIR;
  const deIr = `translate(${inicio.left - fechado.x}px, ${inicio.top - fechado.y}px) scale(${inicio.width / fechado.w}, ${inicio.height / fechado.h})`;
  livro.animate(
    [
      { transform: deIr, offset: 0, easing: CURVA_IR },
      { transform: 'translate(0px, 0px) scale(1, 1)', offset: T_IR / total, easing: CURVA_ABRIR },
      { transform: `translate(${meia}px, 0px) scale(1, 1)`, offset: 1 },
    ],
    { duration: total, fill: 'both' },
  );
  fundo.animate([{ opacity: 0 }, { opacity: 1 }], { duration: T_IR, easing: 'linear', fill: 'both' });
  const opcoesAbrir: KeyframeAnimationOptions = { duration: T_ABRIR, delay: T_IR, easing: CURVA_ABRIR, fill: 'both' };
  const abrir = folha.animate([{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(-180deg)' }], opcoesAbrir);
  // frente e verso trocam aos 90° (sem depender de backface-visibility, falho no Safari)
  const troca = (de: number) => [
    { opacity: de, offset: 0 },
    { opacity: de, offset: 0.5 },
    { opacity: 1 - de, offset: 0.5001 },
    { opacity: 1 - de, offset: 1 },
  ];
  frente.animate(troca(1), opcoesAbrir);
  verso.animate(troca(0), opcoesAbrir);

  // Com o fundo já cobrindo a página inicial, o leitor é montado por baixo
  window.setTimeout(() => irParaOLeitor(href), T_IR);
  // O livro aberto espera parado o leitor ficar pronto; aí, o fade cruzado
  Promise.all([abrir.finished, pronto]).then(([, leitor]) => revelar(leitor, cena));
}
