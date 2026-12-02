/**
 * Fechar o manual: ao sair do leitor para a página inicial (seta da última
 * página, logo ou qualquer link para o início), o livro fecha e volta para a
 * capa da página inicial, como nos protótipos aprovados.
 *
 * Computador (livro de duas páginas, e também Exercícios e Quiz), cerca de 1 s
 * (prototipo-fechar-manual.html):
 *   - abas e barra inferior somem com um fade de 150 ms;
 *   - a metade esquerda fecha por cima da direita, girando na lombada, com a
 *     capa por fora (cerca de 500 ms), sem folhear;
 *   - o livro fechado desliza e encolhe até o lugar exato da capa da página
 *     inicial; o texto da página inicial aparece com um fade curto e, no fim, a
 *     capa animada é trocada pela capa real, no mesmo lugar.
 *
 * Celular, tablet e celular deitado (prototipo-celular-abrir-fechar.html):
 * veja fecharNoCelular (o caminho inverso da abertura do celular).
 *
 * A cena fica no <html>, fora do <body>: atravessa a troca de página do
 * roteador do Astro. Camadas por translateZ num container com preserve-3d;
 * só transform e opacity; sem filter. Com "reduzir movimento", só um fade.
 */
import { navigate } from 'astro:transitions/client';
import { animarFechar, montarLivro } from './celular';

const CURVA_FOLHA = 'cubic-bezier(0.6, 0, 0.3, 1)';
const CURVA_IR = 'cubic-bezier(0.45, 0, 0.2, 1)';
const T_FADE = 200;

type Caixa = { x: number; y: number; w: number; h: number };
const caixaDe = (el: Element): Caixa => {
  const r = el.getBoundingClientRect();
  return { x: r.left, y: r.top, w: r.width, h: r.height };
};

let fechando = false;

/** Troca para a página inicial sem transição de página (a cena cobre a tela) e avisa quando a capa de lá estiver medida. */
function irParaACapa(href: string): Promise<Caixa> {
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
  // a capa real da página inicial fica escondida até a animada chegar no lugar dela
  document.addEventListener('astro:before-swap', (e) => (e.newDocument.documentElement.dataset.fechandoCapa = ''), { once: true });
  const medida = new Promise<Caixa>((resolver) => {
    document.addEventListener(
      'astro:page-load',
      () => {
        const capa = document.querySelector('.capa__frente');
        resolver(capa ? caixaDe(capa) : { x: innerWidth / 2, y: innerHeight / 2, w: 1, h: 1 });
      },
      { once: true },
    );
  });
  navigate(href);
  return medida;
}

/** Fim: a capa real aparece no lugar da animada e a cena sai, no mesmo quadro. */
function terminar(cena: HTMLElement) {
  delete document.documentElement.dataset.fechandoCapa;
  cena.remove();
  fechando = false;
}

/** Cópia fiel do livro do leitor, do tamanho e na posição dele (sem as abas). */
export function copiaDoLivro(livro: HTMLElement, origem: { x: number; y: number }): HTMLElement {
  const r = livro.getBoundingClientRect();
  const copia = livro.cloneNode(true) as HTMLElement;
  copia.querySelectorAll('.pagina:not([data-visivel]), .abas, .livro__viradas').forEach((el) => el.remove());
  copia.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
  copia.removeAttribute('data-livro');
  copia.querySelector('[data-texto]')?.removeAttribute('data-texto');
  copia.classList.add('abrindo__copia');
  Object.assign(copia.style, {
    position: 'absolute',
    left: `${r.left - origem.x}px`,
    top: `${r.top - origem.y}px`,
    width: `${r.width}px`,
    height: `${r.height}px`,
    margin: '0',
    maxWidth: 'none',
    viewTransitionName: 'none',
  });
  // a rolagem interna (Exercícios, Quiz) continua no mesmo ponto
  const area = livro.querySelector<HTMLElement>('[data-texto]');
  const areaCopia = copia.querySelector<HTMLElement>('.livro__texto');
  if (area && areaCopia && area.scrollTop) {
    areaCopia.style.overflow = 'hidden';
    const dentro = document.createElement('div');
    dentro.style.transform = `translateY(${-area.scrollTop}px)`;
    while (areaCopia.firstChild) dentro.append(areaCopia.firstChild);
    areaCopia.append(dentro);
  }
  return copia;
}

/** A cena (no <html>) com o fundo da mesa por baixo do livro animado. */
function criarCena() {
  const cabecalho = document.querySelector('.cabecalho')?.getBoundingClientRect().bottom ?? 0;
  const cena = document.createElement('div');
  cena.className = 'abrindo fechando';
  cena.setAttribute('aria-hidden', 'true');
  const fundo = document.createElement('div');
  fundo.className = 'abrindo__fundo';
  fundo.style.top = `${cabecalho}px`;
  cena.append(fundo);
  document.documentElement.append(cena);
  return { cena, fundo };
}

/** Com "reduzir movimento": a página inicial aparece com um fade curto. */
function fecharSemMovimento(href: string) {
  const { cena, fundo } = criarCena();
  fundo.style.opacity = '1';
  irParaACapa(href).then(() => {
    delete document.documentElement.dataset.fechandoCapa;
    const sumir = cena.animate([{ opacity: 1 }, { opacity: 0 }], { duration: T_FADE, easing: 'linear', fill: 'forwards' });
    sumir.finished.then(() => terminar(cena), () => terminar(cena));
  });
}

/** Uma face de folha: frente ou verso. */
function face(lado: 'frente' | 'verso') {
  const f = document.createElement('div');
  f.className = `abrindo__face abrindo__face--${lado}`;
  const s = document.createElement('div');
  s.className = 'abrindo__sombreado';
  f.append(s);
  return f;
}

function imagemDaCapa(livro: HTMLElement) {
  const img = document.createElement('img');
  img.className = 'abrindo__imagem';
  img.alt = '';
  img.src = livro.dataset.imagemCapa ?? '';
  return img;
}

/**
 * Computador: a metade esquerda fecha por cima da direita, com a capa por fora,
 * e o livro fechado vai até a capa da página inicial (cerca de 1 s).
 * `dupla`: livro de duas páginas; sem ela (Exercícios, Quiz), a moldura inteira
 * é a metade direita e a esquerda (papel) fecha por cima.
 */
export function fecharNoComputador(livro: HTMLElement, href: string, dupla: boolean) {
  if (fechando) return;
  fechando = true;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return fecharSemMovimento(href);
  const caixa = caixaDe(livro);
  // a metade da direita (onde o livro fechado fica) e a lombada
  const direita: Caixa = dupla ? { x: caixa.x + caixa.w / 2, y: caixa.y, w: caixa.w / 2, h: caixa.h } : caixa;
  const pw = direita.w;
  const palco: Caixa = { x: direita.x - pw, y: direita.y, w: 2 * pw, h: direita.h };
  const { cena, fundo } = criarCena();

  const elPalco = document.createElement('div');
  elPalco.className = 'abrindo__palco';
  Object.assign(elPalco.style, { left: `${palco.x}px`, top: `${palco.y}px`, width: `${palco.w}px`, height: `${palco.h}px`, perspective: '2000px' });
  const rig = document.createElement('div');
  rig.className = 'abrindo__livro';
  rig.style.transformOrigin = '75% 50%';
  elPalco.append(rig);

  // A metade da direita: a cópia do leitor (moldura e página), um pouco atrás
  const base = document.createElement('div');
  base.className = 'fechando__base';
  Object.assign(base.style, { left: '0px', width: `${palco.w}px`, height: `${palco.h}px`, transform: 'translateZ(-2px)' });
  base.append(copiaDoLivro(livro, palco));
  // A metade da esquerda: uma folha (verso: a página esquerda; frente: a capa) que fecha por cima
  const folha = document.createElement('div');
  folha.className = 'abrindo__folha';
  Object.assign(folha.style, { left: `${pw}px`, width: `${pw}px`, height: `${palco.h}px`, transform: 'rotateY(-180deg) translateZ(1px)' });
  const frente = face('frente');
  frente.prepend(imagemDaCapa(livro));
  const verso = face('verso');
  if (dupla) {
    verso.prepend(copiaDoLivro(livro, palco));
    verso.classList.add('abrindo__face--pagina');
  }
  folha.append(frente, verso);
  rig.append(base, folha);
  cena.append(elPalco);

  // 1) abas e barra somem (o fundo cobre a tela, menos o livro) — 150 ms
  fundo.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150, easing: 'ease-out', fill: 'forwards' });
  // 2) a metade esquerda fecha por cima da direita, com a capa por fora — 480 ms
  const fechar = folha.animate(
    [
      { transform: 'rotateY(-180deg) translateZ(1px)' },
      { transform: 'rotateY(-90deg) translateZ(1px)', offset: 0.5 },
      { transform: 'rotateY(0deg) translateZ(1px)' },
    ],
    { duration: 480, easing: CURVA_FOLHA, fill: 'both' },
  );
  verso.querySelector<HTMLElement>('.abrindo__sombreado')!.animate([{ opacity: 0 }, { opacity: 0.6 }], { duration: 240, easing: CURVA_FOLHA, fill: 'both' });
  // a página inicial é montada por baixo (o fundo já cobre o leitor)
  const t0 = performance.now();
  const alvo = new Promise<Caixa>((r) => window.setTimeout(() => irParaACapa(href).then(r), 150));
  // 3) o livro fechado vai para o lugar da capa da página inicial; 4) o texto de lá aparece
  alvo.then((capa) => {
    const espera = Math.max(0, 380 - (performance.now() - t0));
    const dx = capa.x + capa.w / 2 - (direita.x + pw / 2);
    const dy = capa.y + capa.h / 2 - (direita.y + direita.h / 2);
    const ir = rig.animate([{ transform: 'translate(0px, 0px) scale(1, 1)' }, { transform: `translate(${dx}px, ${dy}px) scale(${capa.w / pw}, ${capa.h / direita.h})` }], {
      delay: espera,
      duration: 480,
      easing: CURVA_IR,
      fill: 'both',
    });
    const aparecer = fundo.animate([{ opacity: 1 }, { opacity: 0 }], { delay: espera + 320, duration: 300, easing: 'ease-out', fill: 'forwards' });
    const fim = () => requestAnimationFrame(() => terminar(cena));
    Promise.all([ir.finished, aparecer.finished, fechar.finished]).then(fim, fim);
  });
}

/**
 * Celular e tablet: o caminho inverso da abertura do celular. Zoom para fora
 * até a miniatura aberta, a metade esquerda fecha por cima com a capa por fora
 * e o livro fechado volta para o lugar da capa (cerca de 1 s).
 */
export function fecharNoCelular(livro: HTMLElement) {
  if (fechando) return;
  fechando = true;
  const href = new URL(JSON.parse(document.getElementById('ordem-livro')?.textContent ?? '["/"]')[0], location.href).pathname;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return fecharSemMovimento(href);
  const cabecalho = document.querySelector('.cabecalho')?.getBoundingClientRect().bottom ?? 0;
  const barra = document.querySelector('[data-controles]')?.getBoundingClientRect().top ?? innerHeight;
  const area: Caixa = { x: 0, y: cabecalho, w: document.documentElement.clientWidth, h: barra - cabecalho };
  // a página: a tela de leitura (leitura corrida, Exercícios, Quiz) ou a página do livro (tablet)
  const visivel = livro.querySelector('.pagina[data-visivel]');
  const pagina = visivel && livro.dataset.colunas === '1' && !livro.hasAttribute('data-corrido') ? caixaDe(livro) : area;
  const { cena, fundo } = criarCena();
  cena.classList.add('abrindo--celular');
  // o fundo cobre a tela de uma vez (o livro animado está por cima, igual ao leitor);
  // a barra inferior some com um fade de 150 ms, como no computador
  fundo.style.opacity = '1';
  document.querySelectorAll<HTMLElement>('[data-controles]').forEach((el) => el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, easing: 'ease-out', fill: 'forwards' }));
  const l = montarLivro(cena, area, pagina, livro.dataset.imagemCapa ?? '', 0, 'rosto');
  l.base.append(copiaDoLivro(livro, pagina));
  // a cópia do leitor continua com os estilos dele depois da troca de página
  document.head.querySelectorAll('link[rel="stylesheet"], style').forEach((el) => cena.prepend(el.cloneNode(true)));
  // a troca para a página inicial só começa com a capa quase fechada (ela cobre a
  // cópia do leitor): a troca não trava o zoom para fora
  const capa = new Promise<Caixa>((resolver) => window.setTimeout(() => irParaACapa(href).then(resolver), 700));
  animarFechar(l, capa).then(() => requestAnimationFrame(() => terminar(cena)));
  // o texto da página inicial aparece com um fade
  capa.then(() => fundo.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 250, easing: 'ease-out', fill: 'forwards' }));
}

/** Liga o fechar: links para a página inicial (logo, sumário, menu) fecham o livro em vez de pular. */
export function ligarFechar(livro: HTMLElement, sinal: AbortSignal, fecharAgora: (href: string) => void) {
  const inicio = new URL(JSON.parse(document.getElementById('ordem-livro')?.textContent ?? '["/"]')[0], location.href).pathname;
  document.addEventListener(
    'click',
    (ev) => {
      const a = (ev.target as Element).closest?.<HTMLAnchorElement>('a[href]');
      if (!a || ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey || a.target) return;
      const destino = new URL(a.href, location.href);
      if (destino.origin !== location.origin || destino.pathname !== inicio || destino.hash) return;
      ev.preventDefault();
      document.querySelectorAll<HTMLDialogElement>('dialog[open]').forEach((d) => d.close());
      fecharAgora(destino.pathname);
    },
    { capture: true, signal: sinal },
  );
  void livro;
  return inicio;
}
