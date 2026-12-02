/**
 * A abertura do livro (cerca de 2,1 s), da capa da página inicial até o
 * leitor, como no protótipo aprovado (prototipo-abertura-livro.html), num
 * movimento contínuo em 3D:
 *
 *   1. a capa sai da posição da página inicial e tomba para trás até ficar
 *      deitada; o livro se levanta (rotateX diminuindo) e vem para o centro;
 *   2. a capa abre na lombada: o verso azul é a contracapa; as folhas passam
 *      em sequência rápida até o meio, cada uma caindo POR CIMA da anterior
 *      (a partir da primeira, o lado esquerdo fica branco). As folhas são
 *      brancas lisas; só a última mostra a página esquerda do leitor, e a
 *      página da direita de baixo já é a do leitor;
 *   3. o livro fica de frente e termina exatamente no tamanho e na posição da
 *      dupla do leitor, que já está montado por baixo. A cena sai sem fade (é
 *      uma cópia fiel); abas e barra inferior aparecem com um fade curto no fim.
 *
 * No celular, o mesmo movimento com uma página só. Se o leitor ainda não
 * estiver pronto quando a capa for abrir, o livro espera fechado (deitado).
 *
 * Camadas: cada folha tem o seu translateZ dentro de um container com
 * transform-style: preserve-3d (perspective no palco); a moldura de baixo fica
 * um pouco atrás. Nada de filter ou opacity nos containers do livro (achatariam
 * o 3D): só transform nas folhas e opacity nas sombras e na moldura.
 *
 * A cena fica no <html>, fora do <body>: a troca de página do roteador do Astro
 * troca só o <body>, e a cena atravessa a navegação. Com "reduzir movimento",
 * só um fade de 200 ms. Recarregar ou voltar ao manual não repete nada: o
 * pedido (sessionStorage) vale uma vez só.
 */
import { navigate } from 'astro:transitions/client';
import { animarAbrir, montarLivro } from './celular';

export const PEDIDO = 'ipv6:abrir-capa';
// tempos do protótipo (versão A)
const TOTAL = 2150;
const CURVA_LIVRO = 'cubic-bezier(0.45, 0, 0.25, 1)';
const CURVA_FOLHA = 'cubic-bezier(0.62, 0.02, 0.28, 1)';
const T_FUNDO = 210; // o fundo cobre a página inicial; aí o leitor é montado por baixo
const T_CAPA = { atraso: 380, duracao: 560 };
const T_FOLHA = (i: number) => ({ atraso: 760 + (i - 1) * 62, duracao: 520 });
const T_FADE = 200;
const FOLHAS = 7; // folhas que passam até o meio (a capa abre antes delas)
const Z_FOLHA = 0.15; // px entre folhas: ordem certa das camadas, sem mudar o tamanho no fim
const PERSPECTIVA = 1700;

type Caixa = { x: number; y: number; w: number; h: number };

/**
 * Onde o leitor vai ficar: um esqueleto invisível do leitor, com o mesmo CSS
 * (livro.css), medido na hora do clique. Devolve a caixa do livro (a dupla, no
 * computador), a da página da direita e se o leitor mostra duas páginas.
 */
function medirLeitor(): { livro: Caixa; pagina: Caixa; dupla: boolean; area: Caixa } {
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
  const celular = !dupla && caixa === pagina;
  // posição da página da direita (onde fica o livro fechado) dentro da dupla
  const lx = pagina.x - caixa.x;
  const W = caixa.w;
  const H = caixa.h;
  const pw = pagina.w;
  const unidade = pw / 300; // o protótipo usa páginas de 300 px

  // Palco (perspective) > livro (preserve-3d, gira inteiro) > folhas (cada uma com o seu translateZ)
  const palco = document.createElement('div');
  palco.className = 'abrindo__palco';
  Object.assign(palco.style, { left: `${caixa.x}px`, top: `${caixa.y}px`, width: `${W}px`, height: `${H}px`, perspective: `${PERSPECTIVA}px` });
  const sombra = document.createElement('div');
  sombra.className = 'abrindo__sombra';
  const livro = document.createElement('div');
  livro.className = 'abrindo__livro';
  palco.append(sombra, livro);

  const novaFolha = (classe = '') => {
    const f = document.createElement('div');
    f.className = `abrindo__folha ${classe}`.trim();
    Object.assign(f.style, { left: `${lx}px`, width: `${pw}px`, height: `${H}px` });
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

  // A moldura do leitor (folhas empilhadas, sombra), um pouco atrás: aparece no fim
  const moldura = document.createElement('div');
  moldura.className = 'abrindo__moldura';
  Object.assign(moldura.style, { width: `${W}px`, height: `${H}px` });

  // Bloco da direita: a página da direita do leitor (fica parada) e a espessura embaixo
  const direita = novaFolha('abrindo__folha--direita');
  direita.style.transform = `translateZ(${-Z_FOLHA}px)`;
  const bordaDir = document.createElement('div');
  bordaDir.className = 'abrindo__borda';
  Object.assign(bordaDir.style, { left: `${lx}px`, top: `${H}px`, width: `${pw}px`, height: `${9 * unidade}px` });
  const bordaEsq = document.createElement('div');
  bordaEsq.className = 'abrindo__borda abrindo__borda--esq';
  Object.assign(bordaEsq.style, { left: `${lx - pw}px`, top: `${H}px`, width: `${pw}px`, height: `${9 * unidade}px` });

  // A capa (frente: a imagem; verso: a contracapa azul) e as folhas que passam até o meio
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

  livro.append(moldura, bordaEsq, bordaDir, direita, ...[...folhas].reverse(), tampa);
  cena.append(palco);
  // quem anda agora é a capa da cena: o livro fechado da página inicial some
  (capa.parentElement ?? capa).style.visibility = 'hidden';

  // ---------------------------------------------------------------- o livro (um movimento só)
  // FLIP: no primeiro quadro, a página fechada (direita) coincide com a capa da página inicial, em pé
  const cx = W / 2;
  const cy = H / 2;
  const sx = inicio.width / pw;
  const sy = inicio.height / H;
  const tx = inicio.left - caixa.x - cx + sx * (cx - lx);
  const ty = inicio.top - caixa.y - cy + sy * cy;
  // poses do protótipo (escala relativa à dupla do leitor, que é a pose final)
  const meio = celular ? 0 : -pw / 2; // o livro fechado fica centralizado na tela
  const pose = (x: number, y: number, z: number, rx: number, rz: number, esc: number) =>
    `translate3d(${x}px, ${y * unidade}px, ${z * unidade}px) rotateX(${rx}deg) rotateZ(${rz}deg) scale(${esc})`;
  const fator = celular ? 0.6 : 1; // no celular, o giro é mais discreto
  livro.animate(
    [
      { offset: 0, transform: `translate3d(${tx}px, ${ty}px, 0px) rotateX(0deg) rotateZ(0deg) scale(${sx}, ${sy})` },
      { offset: 0.1, transform: pose(meio, 24, 0, 36 * fator, -7 * fator, 0.714) }, // deitado
      { offset: 0.2, transform: pose(meio, 4, 40, 28 * fator, -5 * fator, 0.768) }, // levanta
      { offset: 0.62, transform: pose(celular ? 0 : -10 * unidade, 0, 20, 14 * fator, -1.5 * fator, 0.857) },
      { offset: 0.86, transform: pose(0, 0, 0, 0, 0, 0.893) }, // de frente
      { offset: 1, transform: pose(0, 0, 0, 0, 0, 1) }, // no tamanho da dupla do leitor
    ],
    { duration: TOTAL, easing: CURVA_LIVRO, fill: 'both' },
  );
  sombra.animate(
    [
      { transform: 'scale(0.62, 0.8) translateX(25%)', opacity: 0 },
      { transform: 'scale(0.9, 1) translateX(10%)', opacity: 0.45, offset: 0.3 },
      { transform: 'scale(1.18, 1)', opacity: 0 },
    ],
    { duration: TOTAL, easing: CURVA_LIVRO, fill: 'both' },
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
      s.animate([{ opacity: 0 }, { opacity: 0.55, offset: 0.5 }, { opacity: 0 }], opcoes(t.atraso, t.duracao)),
    );
  };
  virar(tampa, zDe(0), T_CAPA);
  folhas.forEach((f, i) => virar(f, zDe(i + 1), T_FOLHA(i + 1)));
  const ultima = T_FOLHA(FOLHAS);
  bordaEsq.animate([{ opacity: 0 }, { opacity: 1 }], opcoes(ultima.atraso, ultima.duracao));
  // a moldura do leitor (folhas empilhadas, sombra) chega enquanto o livro fica de frente
  moldura.animate([{ opacity: 0 }, { opacity: 1 }], { delay: TOTAL * 0.86, duration: TOTAL * 0.14, easing: 'linear', fill: 'both' });
  for (const b of [bordaEsq, bordaDir]) b.animate([{ opacity: 1 }, { opacity: 0 }], { delay: TOTAL * 0.86, duration: TOTAL * 0.14, easing: 'linear', fill: 'forwards', composite: 'replace' });

  // ---------------------------------------------------------------- o leitor por baixo
  let leitorPronto = false;
  pronto.then((leitor) => {
    leitorPronto = true;
    performance.mark('capa:abre');
    fundo.remove();
    // cópias fiéis do leitor: a página da direita (no bloco da direita) e a da esquerda (no verso da última folha)
    direita.querySelector('.abrindo__face--frente')!.prepend(copiaDoLeitor(leitor, { x: pagina.x, y: pagina.y, w: 0, h: 0 }));
    if (!celular) {
      const verso = folhas[FOLHAS - 1].querySelector<HTMLElement>('.abrindo__face--verso')!;
      verso.prepend(copiaDoLeitor(leitor, { x: caixa.x, y: caixa.y, w: 0, h: 0 }));
      verso.classList.add('abrindo__face--pagina');
    }
    moldura.append(copiaDoLeitor(leitor, { x: caixa.x, y: caixa.y, w: 0, h: 0 }));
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
    const raiz = document.documentElement;
    requestAnimationFrame(() => {
      performance.mark('capa:fim');
      terminar(cena);
      void raiz;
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
  const l = montarLivro(cena, area, pagina, img.currentSrc || img.src, M_CELULAR, 'contracapa');
  // quem anda agora é a capa da cena: o livro fechado da página inicial some
  (capa.parentElement ?? capa).style.visibility = 'hidden';
  const anim = animarAbrir(l, { x: inicio.left, y: inicio.top, w: inicio.width, h: inicio.height });
  // a página inicial some (o fundo da mesa cobre); o leitor é montado por baixo
  fundo.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 250, easing: 'linear', fill: 'forwards' });
  window.setTimeout(() => irParaOLeitor(href), 260);
  let leitorPronto = false;
  pronto.then((leitor) => {
    // dois quadros: a leitura corrida volta ao ponto onde a pessoa parou ("Continuar")
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        leitorPronto = true;
        performance.mark('capa:abre');
        l.base.append(copiaDoLeitor(leitor, { x: pagina.x, y: pagina.y, w: 0, h: 0 }));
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
  anim.finished.then(() =>
    requestAnimationFrame(() => {
      performance.mark('capa:fim');
      terminar(cena);
      // a barra inferior aparece com um fade curto
      document.querySelectorAll<HTMLElement>('[data-controles]').forEach((el) => {
        const a = el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' });
        a.finished.then(() => a.cancel(), () => {});
      });
    }),
  );
}
const M_CELULAR = 5;
