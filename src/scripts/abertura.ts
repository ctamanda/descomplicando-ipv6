/**
 * A abertura do livro (cerca de 2,1 s), da capa da página inicial até o
 * leitor, num movimento contínuo em 3D (prototipo-abertura-livro.html):
 *
 *   1. a capa sai da posição da página inicial e tomba para trás; o livro se
 *      levanta e vem para o centro, sempre no formato da capa e num tamanho
 *      moderado (até 58% da altura da tela), inteiro dentro da tela;
 *   2. a capa abre na lombada (o verso azul é a contracapa) e as folhas lisas,
 *      na cor do papel do tema, passam em sequência rápida até o meio, cada uma
 *      caindo POR CIMA da anterior; o livro anda até o centro junto;
 *   3. de frente, as folhas lisas passam para a proporção da dupla do leitor e
 *      o livro cresce por igual até ela, enquanto o texto do leitor (uma cópia
 *      fiel) aparece. No último quadro a cena coincide com o leitor, que já
 *      está montado por baixo; abas e barra inferior aparecem com um fade curto.
 *
 * Celular e tablet: veja abrirNoCelular (scripts/celular.ts). Se o leitor ainda
 * não estiver pronto quando a capa for abrir, o livro espera fechado.
 *
 * Camadas: cada folha tem o seu translateZ dentro de um container com
 * transform-style: preserve-3d (perspective no palco); scale3d, para a
 * profundidade das folhas acompanhar o tamanho. Nada de filter: só transform e
 * opacity (opacity só nas sombras e na cópia do leitor).
 *
 * A cena fica no <html>, fora do <body>: a troca de página do roteador do Astro
 * troca só o <body>, e a cena atravessa a navegação. Com "reduzir movimento",
 * só um fade de 200 ms. Recarregar ou voltar ao manual não repete nada: o
 * pedido (sessionStorage) vale uma vez só.
 */
import { navigate } from 'astro:transitions/client';
import { animarAbrir, copiaVisivel, FOLHAS_CELULAR, montarLivro } from './celular';

export const PEDIDO = 'ipv6:abrir-capa';
// tempos do protótipo (versão A)
const TOTAL = 2150;
const CURVA_LIVRO = 'cubic-bezier(0.45, 0, 0.25, 1)';
const CURVA_FOLHA = 'cubic-bezier(0.62, 0.02, 0.28, 1)';
const T_FUNDO = 210; // o fundo cobre a página inicial; aí o leitor é montado por baixo
const T_CAPA = { atraso: 380, duracao: 560 };
const T_FOLHA = (i: number) => ({ atraso: 700 + (i - 1) * 55, duracao: 460 });
const T_FADE = 200;
const FOLHAS = 5; // folhas lisas que passam até o meio (a capa abre antes delas)
const Z_FOLHA = 0.4; // px entre folhas: ordem certa das camadas (scale3d diminui junto com o livro)
const PERSPECTIVA = 2200;

type Caixa = { x: number; y: number; w: number; h: number };

/**
 * Onde o leitor vai ficar: um esqueleto invisível do leitor, com o mesmo CSS
 * (livro.css), medido na hora do clique. Devolve a caixa do livro (a dupla, no
 * computador), a da página da direita e se o leitor mostra duas páginas.
 */
function medirLeitor(): { livro: Caixa; pagina: Caixa; dupla: boolean; area: Caixa } {
  const cabecalho = document.querySelector('.cabecalho')?.getBoundingClientRect().bottom ?? 0;
  const vw = document.documentElement.clientWidth;
  // altura visível de verdade (desconta a barra de endereço do Safari)
  const vh = window.visualViewport?.height ?? window.innerHeight;
  const dupla = window.matchMedia('(min-width: 64rem)').matches;
  const corrido = window.matchMedia('(max-width: 47.99rem)').matches;
  const esqueleto = document.createElement('div');
  esqueleto.setAttribute('aria-hidden', 'true');
  esqueleto.style.cssText = `position:fixed;left:0;top:${cabecalho}px;width:${vw}px;height:${vh - cabecalho}px;visibility:hidden;pointer-events:none;z-index:-1`;
  esqueleto.innerHTML = `<div class="leitura__principal"><div class="mesa"><article class="livro" data-modo="paginado" data-colunas="${dupla ? 2 : 1}"><div class="livro__texto"></div></article></div><div class="controles" data-controles><button class="controles__sumario" type="button">Sumário</button><p class="controles__status">x</p><div class="controles__setas"><button class="botao-icone" type="button"></button></div></div></div>`;
  document.body.append(esqueleto);
  let livro: Caixa;
  let pagina: Caixa;
  // a tela de leitura: do cabeçalho até a barra inferior
  const area: Caixa = { x: 0, y: cabecalho, w: vw, h: vh - cabecalho - esqueleto.querySelector('.controles')!.getBoundingClientRect().height };
  if (corrido) {
    // celular: leitura corrida, a página vai do cabeçalho até a barra inferior
    const barra = esqueleto.querySelector('.controles')!.getBoundingClientRect().height;
    pagina = livro = { x: 0, y: cabecalho, w: vw, h: vh - cabecalho - barra };
  } else {
    const r = esqueleto.querySelector('.livro')!.getBoundingClientRect();
    livro = { x: r.left, y: r.top, w: r.width, h: r.height };
    pagina = dupla ? { x: r.left + r.width / 2, y: r.top, w: r.width / 2, h: r.height } : livro;
  }
  esqueleto.remove();
  return { livro, pagina, dupla, area };
}

/** Espera o leitor avisar que está montado e paginado (livro.ts, evento "livro:pronto"). */
function esperarLeitor(): Promise<HTMLElement> {
  return new Promise((resolver) => {
    document.addEventListener('livro:pronto', (e) => resolver((e as CustomEvent<HTMLElement>).detail), { once: true });
  });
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

/** Fim: o leitor aparece e a cena sai no mesmo quadro (ela é idêntica ao leitor). */
function terminar(cena: HTMLElement) {
  try {
    sessionStorage.removeItem(PEDIDO);
  } catch {}
  delete document.documentElement.dataset.abrindoCapa;
  cena.remove();
}

/**
 * Cópia fiel do livro do leitor, do tamanho e na posição dele, para a cena:
 * só as páginas visíveis, sem as abas (as de verdade ficam paradas na tela).
 */
function copiaDoLeitor(leitor: HTMLElement, origem: Caixa): HTMLElement {
  const r = leitor.getBoundingClientRect();
  const copia = leitor.cloneNode(true) as HTMLElement;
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
  return copia;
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

  // Com "reduzir movimento": só um fade de 200 ms da página inicial para o leitor
  if (reduzido) {
    fundo.style.opacity = '1';
    irParaOLeitor(href);
    pronto.then(() => {
      delete document.documentElement.dataset.abrindoCapa;
      fundo.style.top = '0px';
      const sumir = cena.animate([{ opacity: 1 }, { opacity: 0 }], { duration: T_FADE, easing: 'linear', fill: 'forwards' });
      sumir.finished.then(() => terminar(cena), () => terminar(cena));
    });
    return;
  }

  performance.mark('capa:clique');
  const inicio = capa.getBoundingClientRect();
  const { livro: caixa, pagina, dupla, area } = medirLeitor();
  // celular e tablet (uma página por vez): a abertura do celular (scripts/celular.ts)
  if (!dupla) return abrirNoCelular(capa, href, cena, fundo, pronto, area, pagina, inicio);
  // Computador. O livro, no sistema dele: cada página do tamanho da capa da página inicial.
  // Em movimento, ele tem sempre o formato da capa, num tamanho moderado; só no fim vira o leitor.
  const W = inicio.width;
  const H = inicio.height;
  const D = caixa; // a dupla do leitor (a pose final)
  const vh = window.innerHeight;
  const k = Math.min(0.58 * vh, D.h * 0.85) / H; // tamanho em movimento: até 58% da altura da tela
  const cx = D.x + D.w / 2;
  const cy = D.y + D.h / 2;

  // Palco (perspective) > livro (preserve-3d, gira inteiro; origem na lombada) > folhas (cada uma com o seu translateZ)
  const palco = document.createElement('div');
  palco.className = 'abrindo__palco abrindo__palco--tela';
  // ponto de fuga no centro do livro: a folha que gira em direção a quem lê não sai da tela
  palco.style.perspective = `${PERSPECTIVA}px`;
  palco.style.perspectiveOrigin = `${cx}px ${cy}px`;
  const livro = document.createElement('div');
  livro.className = 'abrindo__livro abrindo__livro--capa';
  Object.assign(livro.style, { width: `${2 * W}px`, height: `${H}px`, transformOrigin: `${W}px ${H / 2}px` });
  palco.append(livro);

  const novaFolha = (classe = '') => {
    const f = document.createElement('div');
    f.className = `abrindo__folha ${classe}`.trim();
    Object.assign(f.style, { left: `${W}px`, width: `${W}px`, height: `${H}px` });
    const frente = document.createElement('div');
    frente.className = 'abrindo__face abrindo__face--frente';
    const verso = document.createElement('div');
    verso.className = 'abrindo__face abrindo__face--verso';
    for (const face of [frente, verso]) {
      const s = document.createElement('div');
      s.className = 'abrindo__sombreado';
      face.append(s);
    }
    f.append(frente, verso);
    return f;
  };

  // A página da direita (papel, parada) e a espessura das folhas embaixo dela
  const direita = novaFolha('abrindo__folha--direita');
  direita.style.transform = `translateZ(${-Z_FOLHA}px)`;
  const bordaDir = document.createElement('div');
  bordaDir.className = 'abrindo__borda';
  Object.assign(bordaDir.style, { left: `${W}px`, top: `${H}px`, width: `${W}px`, height: `${0.03 * H}px` });

  // A capa (frente: a imagem; verso: a contracapa azul) e as folhas lisas que passam até o meio
  const tampa = novaFolha('abrindo__folha--capa');
  const img = capa.querySelector<HTMLImageElement>('img')!;
  const imagem = document.createElement('img');
  imagem.className = 'abrindo__imagem';
  imagem.alt = '';
  imagem.src = img.currentSrc || img.src;
  tampa.querySelector('.abrindo__face--frente')!.prepend(imagem);
  tampa.querySelector('.abrindo__face--verso')!.classList.add('abrindo__contracapa');
  const folhas = Array.from({ length: FOLHAS }, () => novaFolha());
  // quem vira primeiro fica por cima (a capa); depois de virada, fica por baixo das seguintes
  const zDe = (i: number) => (FOLHAS + 1 - i) * Z_FOLHA;
  [tampa, ...folhas].forEach((f, i) => (f.style.transform = `rotateY(0deg) translateZ(${zDe(i)}px)`));

  livro.append(bordaDir, direita, ...[...folhas].reverse(), tampa);
  cena.append(palco);
  // quem anda agora é a capa da cena: o livro fechado da página inicial some
  (capa.parentElement ?? capa).style.visibility = 'hidden';

  // ---------------------------------------------------------------- o livro (um movimento só)
  // pose: a lombada (centro dela) num ponto da tela, inclinação e escala (scale3d: a profundidade das folhas acompanha)
  const pose = (x: number, y: number, rx: number, rz: number, sx: number, sy = sx) =>
    `translate3d(${x - W}px, ${y - H / 2}px, 0px) rotateX(${rx}deg) rotateZ(${rz}deg) scale3d(${sx}, ${sy}, ${Math.min(sx, sy)})`;
  const fechado = cx - (W * k) / 2; // lombada do livro fechado, com ele centralizado
  const u = 0.78; // no fim: já na proporção da dupla, cresce por igual até ela enquanto o texto aparece
  const sxD = D.w / (2 * W);
  const syD = D.h / H;
  // a curva vai em cada trecho (o tempo de cada pose é o tempo real: o texto aparece na hora certa)
  const E = CURVA_LIVRO;
  livro.animate(
    [
      // FLIP: no primeiro quadro, a página fechada coincide com a capa da página inicial
      { offset: 0, easing: E, transform: pose(inicio.left, inicio.top + H / 2, 0, 0, 1) },
      { offset: 0.12, easing: 'ease-out', transform: pose(fechado + 0.4 * (inicio.left - fechado), cy + 0.03 * vh, 30, -5, k * 0.96) }, // tomba para trás
      { offset: 0.2, easing: 'linear', transform: pose(fechado, cy + 0.02 * vh, 24, -4, k) }, // levanta e vem para o centro; a capa abre
      { offset: 0.5, easing: 'ease-out', transform: pose(cx - 0.04 * W * k, cy, 12, -1.5, k) }, // abre e anda até o centro junto com a abertura
      { offset: 0.64, easing: 'cubic-bezier(0.4, 0, 0.6, 1)', transform: pose(cx, cy, 0, 0, k) }, // de frente, ainda no formato da capa
      { offset: 0.77, easing: 'cubic-bezier(0.3, 0, 0.3, 1)', transform: pose(cx, cy, 0, 0, sxD * u, syD * u) }, // as folhas lisas passam para a proporção da dupla
      { offset: 1, transform: pose(cx, cy, 0, 0, sxD, syD) }, // cresce por igual até a dupla, enquanto o texto aparece
    ],
    { duration: TOTAL, easing: 'linear', fill: 'both' },
  );
  fundo.animate([{ opacity: 0 }, { opacity: 1 }], { duration: T_FUNDO, easing: 'linear', fill: 'forwards' });
  // com o fundo já cobrindo a página inicial, o leitor é montado por baixo
  window.setTimeout(() => irParaOLeitor(href), T_FUNDO);

  // ---------------------------------------------------------------- a capa e as folhas
  const opcoes = (atraso: number, duracao: number): KeyframeAnimationOptions => ({ delay: atraso, duration: duracao, easing: CURVA_FOLHA, fill: 'both' });
  const virar = (f: HTMLElement, z: number, t: { atraso: number; duracao: number }) => {
    f.animate(
      [
        { transform: `rotateY(0deg) translateZ(${z}px)` },
        { transform: `rotateY(-96deg) translateZ(${z}px)`, offset: 0.5 },
        { transform: `rotateY(-180deg) translateZ(${z}px)` },
      ],
      opcoes(t.atraso, t.duracao),
    );
    // curvatura: a sombra em gradiente aparece no meio do giro e some ao pousar
    f.querySelectorAll<HTMLElement>('.abrindo__sombreado').forEach((s) =>
      s.animate([{ opacity: 0 }, { opacity: 0.4, offset: 0.5 }, { opacity: 0 }], opcoes(t.atraso, t.duracao)),
    );
  };
  virar(tampa, zDe(0), T_CAPA);
  folhas.forEach((f, i) => virar(f, zDe(i + 1), T_FOLHA(i + 1)));
  bordaDir.animate([{ opacity: 1 }, { opacity: 0 }], { delay: TOTAL * 0.64, duration: TOTAL * 0.09, easing: 'linear', fill: 'forwards' });

  // ---------------------------------------------------------------- o leitor por cima, no fim
  let leitorPronto = false;
  pronto.then((leitor) => {
    leitorPronto = true;
    performance.mark('capa:abre');
    fundo.remove();
    // a cópia fiel da dupla do leitor, por cima das folhas: aparece enquanto o livro cresce por igual até a dupla
    const copia = copiaDoLeitor(leitor, { x: D.x, y: D.y, w: 0, h: 0 });
    Object.assign(copia.style, { left: '0px', top: '0px', transformOrigin: '0 0', transform: `translateZ(${3 * Z_FOLHA * (FOLHAS + 2)}px) scale3d(${1 / sxD}, ${1 / syD}, 1)`, opacity: '0' });
    livro.append(copia);
    const animacaoDoLivro = livro.getAnimations()[0];
    const agora = Number(animacaoDoLivro?.currentTime ?? 0);
    copia.animate([{ opacity: 0 }, { opacity: 1 }], { delay: Math.max(0, TOTAL * 0.77 - agora), duration: TOTAL * 0.15, easing: 'ease-out', fill: 'forwards' });
    if (cena.dataset.esperando) {
      delete cena.dataset.esperando;
      cena.getAnimations({ subtree: true }).forEach((a) => a.play());
    }
  });
  // Se o leitor ainda não estiver pronto quando a capa for abrir, o livro espera fechado
  window.setTimeout(() => {
    if (leitorPronto) return;
    cena.dataset.esperando = 'sim';
    cena.getAnimations({ subtree: true }).forEach((a) => a.pause());
  }, T_CAPA.atraso - 10);

  // ---------------------------------------------------------------- fim
  const animacaoDoLivro = livro.getAnimations()[0];
  animacaoDoLivro.finished.then(() => {
    // abas e barra inferior aparecem com um fade curto (o livro já está no lugar exato)
    requestAnimationFrame(() => {
      performance.mark('capa:fim');
      terminar(cena);
      document.querySelectorAll<HTMLElement>('.abas, [data-controles]').forEach((el) => {
        const a = el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: 'ease-out' });
        a.finished.then(() => a.cancel(), () => {});
      });
    });
  });
}

/**
 * Celular e tablet: a capa vai ao centro em miniatura, o livro abre em duas
 * páginas e folheia até o meio, e um zoom na página da direita a leva até a
 * tela do leitor (scripts/celular.ts). Se o leitor não estiver pronto quando a
 * capa for abrir, o livro espera fechado.
 */
function abrirNoCelular(capa: HTMLElement, href: string, cena: HTMLElement, fundo: HTMLElement, pronto: Promise<HTMLElement>, area: Caixa, pagina: Caixa, inicio: DOMRect) {
  cena.classList.add('abrindo--celular');
  const img = capa.querySelector<HTMLImageElement>('img')!;
  const l = montarLivro(cena, area, pagina, img.currentSrc || img.src, FOLHAS_CELULAR, 'contracapa');
  // quem anda agora é a capa da cena: o livro fechado da página inicial some
  (capa.parentElement ?? capa).style.visibility = 'hidden';
  const { anim, refazer, zoom } = animarAbrir(l, { x: inicio.left, y: inicio.top, w: inicio.width, h: inicio.height });
  // a página inicial some (o fundo da mesa cobre); o leitor é montado por baixo
  fundo.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 250, easing: 'linear', fill: 'forwards' });
  window.setTimeout(() => irParaOLeitor(href), 260);
  let leitorPronto = false;
  let copia: HTMLElement | null = null;
  let leitorEl: HTMLElement | null = null;
  let topoDaCopia = 0;
  pronto.then((leitor) => {
    // dois quadros: a leitura corrida volta ao ponto onde a pessoa parou ("Continuar")
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        leitorPronto = true;
        performance.mark('capa:abre');
        // a tela de leitura de verdade (do cabeçalho até a barra inferior): a página do zoom tem exatamente esse tamanho
        const cab = document.querySelector('.cabecalho')?.getBoundingClientRect().bottom ?? area.y;
        const barra = document.querySelector('[data-controles]')?.getBoundingClientRect().top ?? area.y + area.h;
        const real: Caixa = { x: 0, y: cab, w: document.documentElement.clientWidth, h: barra - cab };
        if (Math.abs(real.y - pagina.y) + Math.abs(real.h - pagina.h) + Math.abs(real.w - pagina.w) > 0.5 && real.h > 100) {
          pagina = real;
          l.ajustar(real);
          refazer();
        }
        // a página do zoom: só a parte visível do leitor, na mesma posição de rolagem
        leitorEl = leitor;
        topoDaCopia = leitor.getBoundingClientRect().top;
        copia = copiaVisivel(leitor, { x: pagina.x, y: pagina.y }, pagina);
        l.base.append(copia);
        if (cena.dataset.esperando) {
          delete cena.dataset.esperando;
          cena.getAnimations({ subtree: true }).forEach((a) => a.play());
        }
      }),
    );
  });
  window.setTimeout(() => {
    if (leitorPronto) return;
    cena.dataset.esperando = 'sim';
    cena.getAnimations({ subtree: true }).forEach((a) => a.pause());
  }, 370);
  // a barra inferior entra com um fade nos últimos 200 ms do zoom: ele termina com ela já no lugar
  const total = Number(anim.effect?.getComputedTiming().endTime ?? 2000);
  let barra: Animation[] | null = null;
  // A cada quadro: a cópia acompanha a rolagem real do leitor (se ele ainda se acomodar, a troca continua invisível)
  const acompanhar = () => {
    if (!cena.isConnected) return;
    const agora = Number(anim.currentTime ?? 0);
    if (agora >= zoom) cena.dataset.fase = 'zoom';
    if (!barra && leitorPronto && agora >= total - 200)
      barra = [...document.querySelectorAll<HTMLElement>('[data-controles]')].map((el) => el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out', fill: 'forwards' }));
    if (copia && leitorEl) {
      const dy = leitorEl.getBoundingClientRect().top - topoDaCopia;
      if (Math.abs(dy) > 100) {
        // o leitor se mexeu além da margem da cópia (que só leva a parte visível): ela é refeita no lugar novo
        const nova = copiaVisivel(leitorEl, { x: pagina.x, y: pagina.y }, pagina);
        copia.replaceWith(nova);
        copia = nova;
        topoDaCopia = leitorEl.getBoundingClientRect().top;
      } else copia.style.transform = dy ? `translateY(${dy}px)` : '';
    }
    requestAnimationFrame(acompanhar);
  };
  requestAnimationFrame(acompanhar);
  anim.finished.then(() =>
    requestAnimationFrame(() => {
      performance.mark('capa:fim');
      // O zoom terminou. O leitor de verdade aparece por baixo da página do zoom (idêntica a
      // ele) e é desenhado pelo navegador; só três quadros depois a cena sai: nenhum quadro de
      // página vazia. A linha de progresso (e a barra, se ainda não entrou) começa o fade agora.
      delete document.documentElement.dataset.abrindoCapa;
      document.querySelectorAll<HTMLElement>(barra ? '.livro__progresso' : '[data-controles], .livro__progresso').forEach((el) => {
        const a = el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' });
        a.finished.then(() => a.cancel(), () => {});
      });
      const depois = (n: number, f: () => void): void => void (n ? requestAnimationFrame(() => depois(n - 1, f)) : f());
      depois(3, () => {
        terminar(cena);
        barra?.forEach((a) => a.cancel());
      });
    }),
  );
}

