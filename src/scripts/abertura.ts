/**
 * A abertura do livro (cerca de 1,4 s), da capa da página inicial até o
 * leitor, como um livro 3D de verdade. Um movimento contínuo:
 *
 *   0 a 300 ms     A capa sai da posição da página inicial e vai até o lugar
 *                  da página direita do leitor (técnica FLIP: medir início e
 *                  fim, animar só transform). Enquanto vai, o livro gira um pouco
 *                  de lado (rotateY), mostrando a espessura: a borda das folhas
 *                  à direita e embaixo. O fundo cobre a página inicial.
 *   300 a 1000 ms  A capa abre girando na lombada (rotateY até -180°) e leva
 *                  junto 3 folhas brancas em leque, cada uma um pouco depois da
 *                  outra, com uma sombra em gradiente (curvatura). A última
 *                  folha pousa já mostrando a página esquerda do leitor.
 *   1000 a 1400 ms O livro volta a ficar de frente e as folhas assentam: a dupla
 *                  termina exatamente no tamanho e na posição da dupla do
 *                  leitor, que já está montado por baixo. A cena sai sem fade:
 *                  ela é uma cópia fiel do leitor, então nada muda na tela.
 *
 * No celular, a mesma sequência com uma página só e um giro mais discreto.
 * Se o leitor ainda não estiver pronto quando a capa for abrir, o livro espera
 * fechado no lugar e abre assim que ele ficar pronto.
 *
 * A cena fica no <html>, fora do <body>: a troca de página do roteador do Astro
 * troca só o <body>, e a cena atravessa a navegação. Cabeçalho, abas e barra
 * inferior ficam por cima dela, parados. Só transform e opacity são animados,
 * com perspective e preserve-3d. Com "reduzir movimento", só um fade de 200 ms.
 * Recarregar ou voltar ao manual não repete nada: o pedido (sessionStorage)
 * vale uma vez só.
 */
import { navigate } from 'astro:transitions/client';

export const PEDIDO = 'ipv6:abrir-capa';
const CURVA = 'cubic-bezier(0.45, 0, 0.25, 1)';
const T_IR = 300;
const T_ABRIR = 700; // 300 a 1000 ms
const T_ASSENTAR = 400; // 1000 a 1400 ms
const T_FADE = 200;
const FOLHAS = 3;
const ATRASO_FOLHA = 40;
const PERSPECTIVA = 2400;

type Caixa = { x: number; y: number; w: number; h: number };

/**
 * Onde o leitor vai ficar: um esqueleto invisível do leitor, com o mesmo CSS
 * (livro.css), medido na hora do clique. Devolve a caixa do livro (a dupla, no
 * computador), a da página da direita e se o leitor mostra duas páginas.
 */
function medirLeitor(): { livro: Caixa; pagina: Caixa; dupla: boolean } {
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
  return { livro, pagina, dupla };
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
  const { livro: caixa, pagina, dupla } = medirLeitor();
  const celular = !dupla && caixa === pagina;
  // a lombada: borda esquerda da página da direita (computador) ou da página (celular)
  const lombada = pagina.x - caixa.x;
  const inclinacao = celular ? -8 : -18;
  const espessura = celular ? 6 : 12;

  // O livro 3D: do tamanho da dupla do leitor (a capa ocupa a página da direita)
  const livro = document.createElement('div');
  livro.className = 'abrindo__livro';
  Object.assign(livro.style, {
    left: `${caixa.x}px`,
    top: `${caixa.y}px`,
    width: `${caixa.w}px`,
    height: `${caixa.h}px`,
    transformOrigin: `${lombada}px 50%`,
  });
  const posicao = (el: HTMLElement) => Object.assign(el.style, { left: `${lombada}px`, width: `${pagina.w}px`, height: `${pagina.h}px` });

  // Espessura: borda das folhas à direita (face 3D) e embaixo
  const borda = document.createElement('div');
  borda.className = 'abrindo__borda abrindo__borda--lado';
  Object.assign(borda.style, { left: `${lombada + pagina.w}px`, width: `${espessura}px`, height: `${pagina.h}px` });
  const pe = document.createElement('div');
  pe.className = 'abrindo__borda abrindo__borda--pe';
  Object.assign(pe.style, { left: `${lombada + 3}px`, top: `${pagina.h}px`, width: `${pagina.w - 3}px`, height: `${espessura / 2}px` });

  // Página da direita do leitor (copiada quando ele ficar pronto), embaixo da capa e das folhas
  const direita = document.createElement('div');
  direita.className = 'abrindo__base abrindo__base--direita';
  posicao(direita);
  // no celular a leitura é corrida (bem mais alta que a tela): só a parte visível
  if (celular) Object.assign(direita.style, { clipPath: 'none', overflow: 'hidden' });

  // Folhas em leque (brancas lisas) e a capa por cima de todas
  const folhas: HTMLElement[] = [];
  for (let i = 0; i < FOLHAS; i++) {
    const f = document.createElement('div');
    f.className = 'abrindo__folha';
    posicao(f);
    const frente = document.createElement('div');
    frente.className = 'abrindo__face abrindo__face--frente';
    const verso = document.createElement('div');
    verso.className = 'abrindo__face abrindo__face--verso';
    const curva = document.createElement('div');
    curva.className = 'abrindo__curva';
    frente.append(curva);
    f.append(frente, verso);
    folhas.push(f);
  }
  const img = capa.querySelector<HTMLImageElement>('img')!;
  const tampa = document.createElement('div');
  tampa.className = 'abrindo__folha abrindo__folha--capa';
  posicao(tampa);
  const frenteCapa = document.createElement('img');
  frenteCapa.className = 'abrindo__face abrindo__face--frente abrindo__imagem';
  frenteCapa.alt = '';
  frenteCapa.src = img.currentSrc || img.src;
  const versoCapa = document.createElement('div');
  versoCapa.className = 'abrindo__face abrindo__face--verso';
  tampa.append(frenteCapa, versoCapa);

  livro.append(borda, pe, direita, ...[...folhas].reverse(), tampa);
  cena.append(livro);
  // quem anda agora é a capa da cena: o livro fechado da página inicial some
  (capa.parentElement ?? capa).style.visibility = 'hidden';

  // ---------------------------------------------- 0 a 300 ms: ir até a página da direita
  // FLIP: a capa da página inicial vira a página da direita do leitor; ao mesmo tempo, o livro gira de lado
  const sx = inicio.width / pagina.w;
  const sy = inicio.height / pagina.h;
  // com a origem na lombada (meio da altura), onde a capa começa
  const dx = inicio.left - pagina.x;
  const dy = inicio.top + inicio.height / 2 - (pagina.y + pagina.h / 2);
  const giro = (graus: number) => `perspective(${PERSPECTIVA}px) rotateY(${graus}deg)`;
  livro.animate(
    [
      { transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy}) ${giro(0)}` },
      { transform: `translate(0px, 0px) scale(1, 1) ${giro(inclinacao)}` },
    ],
    { duration: T_IR, easing: CURVA, fill: 'forwards' },
  );
  fundo.animate([{ opacity: 0 }, { opacity: 1 }], { duration: T_IR * 0.7, easing: 'linear', fill: 'forwards' });
  // com o fundo já cobrindo a página inicial, o leitor é montado por baixo
  window.setTimeout(() => irParaOLeitor(href), T_IR * 0.7);

  // ---------------------------------------------- depois, com o leitor pronto: abrir e assentar
  const chegou = new Promise((r) => window.setTimeout(r, T_IR));
  Promise.all([pronto, chegou]).then(([leitor]) => {
    // o leitor de verdade está pronto por baixo (escondido, menos abas e barra): o fundo sai
    performance.mark('capa:abre');
    fundo.remove();
    // cópias fiéis: a página da direita (embaixo da capa), a esquerda (no verso da última
    // folha) e a moldura da esquerda (número, cabeçalho, folhas), que aparece quando ela pousa
    const copia = copiaDoLeitor(leitor, { x: pagina.x, y: pagina.y, w: 0, h: 0 });
    direita.append(copia);
    let molduraEsq: HTMLElement | null = null;
    if (!celular) {
      const verso = folhas[FOLHAS - 1].querySelector<HTMLElement>('.abrindo__face--verso')!;
      // o verso fica girado 180°: a cópia espelhada volta ao lugar certo da página esquerda
      verso.append(copiaDoLeitor(leitor, { x: caixa.x, y: caixa.y, w: 0, h: 0 }));
      verso.classList.add('abrindo__face--pagina');
      molduraEsq = document.createElement('div');
      molduraEsq.className = 'abrindo__base abrindo__base--esquerda';
      Object.assign(molduraEsq.style, { left: '0px', width: `${caixa.w}px`, height: `${caixa.h}px` });
      molduraEsq.append(copiaDoLeitor(leitor, { x: caixa.x, y: caixa.y, w: 0, h: 0 }));
      livro.insertBefore(molduraEsq, direita);
    }

    const em = (ms: number) => ({ delay: ms, fill: 'both' as FillMode });
    const abrir = (el: HTMLElement, atraso: number, duracao: number, zIni: number, zFim: number) =>
      el.animate(
        [
          { transform: `translateZ(${zIni}px) rotateY(0deg)` },
          { transform: `translateZ(${zFim}px) rotateY(-180deg)` },
        ],
        { duration: duracao, easing: CURVA, ...em(atraso) },
      );
    // a capa primeiro, depois as folhas em leque; as que pousam depois ficam por cima
    // as folhas levantam quase coladas à capa: a página de verdade aparece logo (sem tela branca)
    const atraso = celular ? 25 : ATRASO_FOLHA;
    const duracaoFolha = T_ABRIR - atraso * FOLHAS;
    const animacoes = [abrir(tampa, 0, duracaoFolha, 0.8 * (FOLHAS + 1), -0.8 * FOLHAS)];
    folhas.forEach((f, i) => animacoes.push(abrir(f, atraso * (i + 1), duracaoFolha, 0.8 * (FOLHAS - i), i === FOLHAS - 1 ? 0.4 : -0.8 * (FOLHAS - 1 - i))));
    // curvatura: a sombra da folha aparece no meio do giro e some ao pousar
    folhas.forEach((f, i) =>
      f.querySelector<HTMLElement>('.abrindo__curva')!.animate([{ opacity: 0 }, { opacity: 1, offset: 0.4 }, { opacity: 0 }], {
        duration: duracaoFolha,
        easing: 'linear',
        ...em(atraso * (i + 1)),
      }),
    );
    // a moldura da esquerda (número, cabeçalho corrente, folhas empilhadas) aparece quando a última folha pousa
    molduraEsq?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: 'linear', ...em(T_ABRIR - 120) });
    // 1000 a 1400 ms: o livro volta a ficar de frente; a espessura vira as folhas empilhadas do leitor
    const assentar = livro.animate([{ transform: `translate(0px, 0px) scale(1, 1) ${giro(inclinacao)}` }, { transform: `translate(0px, 0px) scale(1, 1) ${giro(0)}` }], {
      duration: T_ASSENTAR,
      easing: CURVA,
      ...em(T_ABRIR),
    });
    for (const el of [borda, pe]) el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: T_ASSENTAR, easing: 'linear', ...em(T_ABRIR) });
    // a cena sai só depois de o livro estar de frente, no lugar exato da dupla do leitor
    const fim = () =>
      requestAnimationFrame(() => {
        performance.mark('capa:fim');
        terminar(cena);
      });
    Promise.all([assentar.finished, ...animacoes.map((a) => a.finished)]).then(fim, fim);
  });
}
