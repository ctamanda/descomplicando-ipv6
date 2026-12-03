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
import { prefetch } from "astro:prefetch";
import { navigate } from "astro:transitions/client";
import { animarFechar, montarLivro } from "./celular";

// a folha que fecha: velocidade mais distribuída (sem um quadro que muda muito de uma vez)
const CURVA_FECHAR = "cubic-bezier(0.37, 0, 0.63, 1)";
const CURVA_IR = "cubic-bezier(0.45, 0, 0.2, 1)";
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
      return {
        updateCallbackDone: feito,
        ready: feito,
        finished: feito,
        skipTransition() {},
        types: new Set(),
      };
    };
  }
  // a capa real da página inicial fica escondida até a animada chegar no lugar dela
  document.addEventListener(
    "astro:before-swap",
    (e) => (e.newDocument.documentElement.dataset.fechandoCapa = ""),
    { once: true },
  );
  const medida = new Promise<Caixa>((resolver) => {
    document.addEventListener(
      "astro:page-load",
      () => {
        // com as fontes carregadas e um quadro depois, a página inicial já está no lugar
        document.fonts.ready.then(() =>
          requestAnimationFrame(() => {
            const capa = document.querySelector(".capa__frente");
            resolver(
              capa
                ? caixaDe(capa)
                : { x: innerWidth / 2, y: innerHeight / 2, w: 1, h: 1 },
            );
          }),
        );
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
export function copiaDoLivro(
  livro: HTMLElement,
  origem: { x: number; y: number },
): HTMLElement {
  const r = livro.getBoundingClientRect();
  const copia = livro.cloneNode(true) as HTMLElement;
  copia
    .querySelectorAll(".pagina:not([data-visivel]), .abas, .livro__viradas")
    .forEach((el) => el.remove());
  copia.querySelectorAll("[id]").forEach((el) => el.removeAttribute("id"));
  copia.removeAttribute("data-livro");
  copia.querySelector("[data-texto]")?.removeAttribute("data-texto");
  copia.classList.add("abrindo__copia");
  Object.assign(copia.style, {
    position: "absolute",
    left: `${r.left - origem.x}px`,
    top: `${r.top - origem.y}px`,
    width: `${r.width}px`,
    height: `${r.height}px`,
    margin: "0",
    maxWidth: "none",
    viewTransitionName: "none",
  });
  // a rolagem interna (Exercícios, Quiz) continua no mesmo ponto
  const area = livro.querySelector<HTMLElement>("[data-texto]");
  const areaCopia = copia.querySelector<HTMLElement>(".livro__texto");
  if (area && areaCopia && area.scrollTop) {
    areaCopia.style.overflow = "hidden";
    const dentro = document.createElement("div");
    dentro.style.transform = `translateY(${-area.scrollTop}px)`;
    while (areaCopia.firstChild) dentro.append(areaCopia.firstChild);
    areaCopia.append(dentro);
  }
  return copia;
}

/** A cena (no <html>) com o fundo da mesa por baixo do livro animado. */
function criarCena() {
  const cabecalho =
    document.querySelector(".cabecalho")?.getBoundingClientRect().bottom ?? 0;
  const cena = document.createElement("div");
  cena.className = "abrindo fechando";
  cena.setAttribute("aria-hidden", "true");
  const fundo = document.createElement("div");
  fundo.className = "abrindo__fundo";
  fundo.style.top = `${cabecalho}px`;
  cena.append(fundo);
  document.documentElement.append(cena);
  return { cena, fundo };
}

/** Com "reduzir movimento": a página inicial aparece com um fade curto. */
function fecharSemMovimento(href: string) {
  const { cena, fundo } = criarCena();
  fundo.style.opacity = "1";
  irParaACapa(href).then(() => {
    delete document.documentElement.dataset.fechandoCapa;
    const sumir = cena.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: T_FADE,
      easing: "linear",
      fill: "forwards",
    });
    sumir.finished.then(
      () => terminar(cena),
      () => terminar(cena),
    );
  });
}

/** Uma face de folha: frente ou verso. */
function face(lado: "frente" | "verso") {
  const f = document.createElement("div");
  f.className = `abrindo__face abrindo__face--${lado}`;
  const s = document.createElement("div");
  s.className = "abrindo__sombreado";
  f.append(s);
  return f;
}

function imagemDaCapa(livro: HTMLElement) {
  const img = document.createElement("img");
  img.className = "abrindo__imagem";
  img.alt = "";
  img.src = livro.dataset.imagemCapa ?? "";
  return img;
}

/** Onde a capa fica na página inicial, para este tamanho de janela (guardado pela própria página inicial). */
const LUGAR_DA_CAPA = "ipv6:lugar-da-capa";

/** Página inicial: guarda o lugar da capa (chamada ao carregar e ao redimensionar). */
export function guardarLugarDaCapa() {
  const capa = document.querySelector(".capa__frente");
  if (!capa) return;
  const r = caixaDe(capa);
  try {
    sessionStorage.setItem(
      LUGAR_DA_CAPA,
      JSON.stringify({ vw: innerWidth, vh: innerHeight, ...r }),
    );
  } catch {}
}

function lerLugarDaCapa(): Caixa | null {
  try {
    const g = JSON.parse(sessionStorage.getItem(LUGAR_DA_CAPA) ?? "null");
    if (g && g.vw === innerWidth && g.vh === innerHeight && g.w > 0)
      return { x: g.x, y: g.y, w: g.w, h: g.h };
  } catch {}
  return null;
}

/** Uma pose do livro: leva o sistema do livro (páginas do tamanho da capa) para a tela. */
type Pose = { tx: number; ty: number; sx: number; sy: number };
const matriz = (p: Pose) =>
  `translate3d(${p.tx}px, ${p.ty}px, 0px) scale3d(${p.sx}, ${p.sy}, 1)`;

// tempos (ms) do fechar no computador, como no protótipo: um movimento só, cerca de 1,1 s
const T_ENCOLHER = 280; // a dupla vira um livro aberto pequeno, no formato da capa
const T_TEXTO = 100; // o texto das páginas some (as páginas viram papel liso)
const T_FECHAR = { atraso: 260, duracao: 450 }; // a metade esquerda fecha por cima da direita
const T_IR = { atraso: 600, duracao: 480 }; // o livro fechado vai para o lugar da capa (FLIP)

/**
 * Computador: a dupla do leitor diminui até virar um livro aberto pequeno, no
 * formato da capa (o texto some antes de a proporção mudar); a metade esquerda
 * fecha por cima da direita, com a capa por fora; e, sem parar, o livro fechado
 * desliza e encolhe direto até o lugar exato da capa da página inicial.
 * `dupla`: livro de duas páginas; sem ela (Exercícios, Quiz), a página inteira
 * vira o livro aberto do mesmo jeito.
 */
export function fecharNoComputador(
  livro: HTMLElement,
  href: string,
  dupla: boolean,
) {
  if (fechando) return;
  fechando = true;
  void dupla;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches)
    return fecharSemMovimento(href);
  const D = caixaDe(livro);
  const vh = window.innerHeight;
  // O livro, no sistema dele: cada página do tamanho da capa da página inicial
  const guardado = lerLugarDaCapa();
  const proporcao = Number(livro.dataset.proporcaoCapa) || 0.71;
  const H = guardado?.h ?? Math.min(587, vh * 0.76);
  const W = guardado?.w ?? H * proporcao;
  // o livro aberto pequeno: no máximo 58% da altura da tela, centralizado onde estava a dupla
  const k = Math.min(1, (vh * 0.58) / H, (D.w * 0.9) / (2 * W));
  const cx = D.x + D.w / 2;
  const cy = D.y + D.h / 2;
  const naDupla: Pose = { tx: D.x, ty: D.y, sx: D.w / (2 * W), sy: D.h / H };
  const u = 0.76; // primeiro, só diminui por igual (o texto ainda aparece, sem distorcer)
  const uniforme: Pose = {
    sx: naDupla.sx * u,
    sy: naDupla.sy * u,
    tx: 0,
    ty: 0,
  };
  uniforme.tx = cx - uniforme.sx * W;
  uniforme.ty = cy - (uniforme.sy * H) / 2;
  const pequeno: Pose = { sx: k, sy: k, tx: cx - k * W, ty: cy - (k * H) / 2 };
  const naCapa = (c: Caixa): Pose => ({
    sx: c.w / W,
    sy: c.h / H,
    tx: c.x - (c.w / W) * W,
    ty: c.y,
  });

  const { cena, fundo } = criarCena();
  const palco = document.createElement("div");
  palco.className = "abrindo__palco fechando__palco";
  palco.style.perspectiveOrigin = `${cx}px ${cy}px`;
  const rig = document.createElement("div");
  rig.className = "fechando__livro";
  Object.assign(rig.style, {
    width: `${2 * W}px`,
    height: `${H}px`,
    transform: matriz(naDupla),
  });
  // a página da direita (papel) e, por cima de tudo no começo, a cópia da dupla do leitor
  const direita = document.createElement("div");
  direita.className = "fechando__papel";
  Object.assign(direita.style, {
    left: `${W}px`,
    width: `${W}px`,
    height: `${H}px`,
  });
  const copia = copiaDoLivro(livro, D);
  Object.assign(copia.style, {
    left: "0px",
    top: "0px",
    transformOrigin: "0 0",
    transform: `translateZ(3px) scale3d(${1 / naDupla.sx}, ${1 / naDupla.sy}, 1)`,
  });
  // a metade esquerda: uma folha (verso: papel; frente: a capa) que fecha por cima da direita
  const folha = document.createElement("div");
  folha.className = "abrindo__folha";
  Object.assign(folha.style, {
    left: `${W}px`,
    width: `${W}px`,
    height: `${H}px`,
    transform: "rotateY(-180deg) translateZ(1px)",
  });
  const frente = face("frente");
  frente.prepend(imagemDaCapa(livro));
  const verso = face("verso");
  folha.append(frente, verso);
  rig.append(direita, folha, copia);
  palco.append(rig);
  cena.append(palco);
  // o movimento começa dois quadros depois: a montagem da cena (idêntica ao leitor) não come um quadro da animação
  requestAnimationFrame(() => requestAnimationFrame(comecar));

  function comecar() {
    // 1) abas, barra e o leitor somem; a dupla vira um livro aberto pequeno, no formato da capa
    // o fundo cobre o leitor no mesmo tempo em que o texto da cópia some (nada de texto por trás do livro)
    fundo.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: T_TEXTO,
      easing: "linear",
      fill: "forwards",
    });
    document
      .querySelectorAll<HTMLElement>(".abas, [data-controles]")
      .forEach((el) =>
        el.animate([{ opacity: 1 }, { opacity: 0 }], {
          duration: T_TEXTO,
          easing: "linear",
          fill: "forwards",
        }),
      );
    copia.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: T_TEXTO,
      easing: "ease-out",
      fill: "forwards",
    });
    rig.animate(
      [
        // velocidade quase constante: nenhum quadro muda muito em relação ao anterior
        { transform: matriz(naDupla), easing: "linear" },
        {
          transform: matriz(uniforme),
          offset: T_TEXTO / T_ENCOLHER,
          easing: "cubic-bezier(0.3, 0.45, 0.45, 1)",
        },
        { transform: matriz(pequeno) },
      ],
      { duration: T_ENCOLHER, fill: "forwards" },
    );
    // 2) a metade esquerda fecha por cima da direita, com a capa por fora
    folha.animate(
      [
        { transform: "rotateY(-180deg) translateZ(1px)" },
        { transform: "rotateY(-90deg) translateZ(1px)", offset: 0.5 },
        { transform: "rotateY(0deg) translateZ(1px)" },
      ],
      {
        delay: T_FECHAR.atraso,
        duration: T_FECHAR.duracao,
        easing: CURVA_FECHAR,
        fill: "both",
      },
    );
    verso
      .querySelector<HTMLElement>(".abrindo__sombreado")!
      .animate([{ opacity: 0 }, { opacity: 0.45 }], {
        delay: T_FECHAR.atraso,
        duration: T_FECHAR.duracao / 2,
        easing: "linear",
        fill: "both",
      });

    // a página inicial é montada por baixo, com o leitor já coberto e o texto já sumido
    const t0 = performance.now();
    const medida = new Promise<Caixa>((r) =>
      window.setTimeout(() => irParaACapa(href).then(r), T_ENCOLHER + 10),
    );
    let ir: Animation | null = null;
    let alvo: Caixa | null = null;
    const fim = () => {
      if (!cena.isConnected) return;
      requestAnimationFrame(() => terminar(cena));
    };
    // 3) sem parar, o livro fechado vai até o lugar exato da capa (FLIP); 4) o texto da página inicial aparece
    const irPara = (c: Caixa) => {
      alvo = c;
      const agora = performance.now() - t0;
      const de = ir ? getComputedStyle(rig).transform : matriz(pequeno);
      const atraso = Math.max(0, T_IR.atraso - agora);
      const resta = ir
        ? Math.max(120, T_IR.atraso + T_IR.duracao - agora)
        : T_IR.duracao;
      ir?.cancel();
      ir = rig.animate([{ transform: de }, { transform: matriz(naCapa(c)) }], {
        delay: atraso,
        duration: resta,
        easing: CURVA_IR,
        fill: "forwards",
      });
      const este = ir;
      const aparecer = fundo.animate([{ opacity: 1 }, { opacity: 0 }], {
        delay: atraso + resta * 0.35,
        duration: resta * 0.65,
        easing: "ease-out",
        fill: "forwards",
      });
      Promise.all([este.finished, aparecer.finished]).then(
        () => este === ir && fim(),
        () => {},
      );
    };
    if (guardado) irPara(guardado);
    medida.then((real) => {
      // a medida de verdade, já com a página inicial montada: corrige o destino se for diferente
      if (
        !alvo ||
        Math.abs(real.x - alvo.x) +
          Math.abs(real.y - alvo.y) +
          Math.abs(real.w - alvo.w) +
          Math.abs(real.h - alvo.h) >
          1
      )
        irPara(real);
    });
  }
}

/**
 * Celular e tablet: o caminho inverso da abertura do celular. Zoom para fora
 * até a miniatura aberta, a metade esquerda fecha por cima com a capa por fora
 * e o livro fechado volta para o lugar da capa (cerca de 1 s).
 */
export function fecharNoCelular(livro: HTMLElement) {
  if (fechando) return;
  fechando = true;
  const href = new URL(
    JSON.parse(
      document.getElementById("ordem-livro")?.textContent ?? '["/"]',
    )[0],
    location.href,
  ).pathname;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches)
    return fecharSemMovimento(href);
  const cabecalho =
    document.querySelector(".cabecalho")?.getBoundingClientRect().bottom ?? 0;
  const barra =
    document.querySelector("[data-controles]")?.getBoundingClientRect().top ??
    innerHeight;
  const area: Caixa = {
    x: 0,
    y: cabecalho,
    w: document.documentElement.clientWidth,
    h: barra - cabecalho,
  };
  // a página: a tela de leitura (leitura corrida, Exercícios, Quiz) ou a página do livro (tablet)
  const visivel = livro.querySelector(".pagina[data-visivel]");
  const pagina =
    visivel &&
    livro.dataset.colunas === "1" &&
    !livro.hasAttribute("data-corrido")
      ? caixaDe(livro)
      : area;
  const { cena, fundo } = criarCena();
  cena.classList.add("abrindo--celular");
  // o fundo cobre a tela de uma vez (o livro animado está por cima, igual ao leitor);
  // a barra inferior some com um fade de 150 ms, como no computador
  fundo.style.opacity = "1";
  document
    .querySelectorAll<HTMLElement>("[data-controles]")
    .forEach((el) =>
      el.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: 150,
        easing: "ease-out",
        fill: "forwards",
      }),
    );
  const l = montarLivro(
    cena,
    area,
    pagina,
    livro.dataset.imagemCapa ?? "",
    0,
    "rosto",
  );
  l.base.append(copiaDoLivro(livro, pagina));
  // a cópia do leitor continua com os estilos dele depois da troca de página
  document.head
    .querySelectorAll('link[rel="stylesheet"], style')
    .forEach((el) => cena.prepend(el.cloneNode(true)));
  // a troca para a página inicial só começa com a capa quase fechada (ela cobre a
  // cópia do leitor): a troca não trava o zoom para fora
  const capa = new Promise<Caixa>((resolver) =>
    window.setTimeout(() => irParaACapa(href).then(resolver), 700),
  );
  animarFechar(l, capa).then(() => requestAnimationFrame(() => terminar(cena)));
  // o texto da página inicial aparece com um fade
  capa.then(() =>
    fundo.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: 250,
      easing: "ease-out",
      fill: "forwards",
    }),
  );
}

/** Liga o fechar: links para a página inicial (logo, sumário, menu) fecham o livro em vez de pular. */
export function ligarFechar(
  livro: HTMLElement,
  sinal: AbortSignal,
  fecharAgora: (href: string) => void,
) {
  const inicio = new URL(
    JSON.parse(
      document.getElementById("ordem-livro")?.textContent ?? '["/"]',
    )[0],
    location.href,
  ).pathname;
  document.addEventListener(
    "click",
    (ev) => {
      const a = (ev.target as Element).closest?.<HTMLAnchorElement>("a[href]");
      if (
        !a ||
        ev.defaultPrevented ||
        ev.button !== 0 ||
        ev.metaKey ||
        ev.ctrlKey ||
        ev.shiftKey ||
        ev.altKey ||
        a.target
      )
        return;
      const destino = new URL(a.href, location.href);
      if (
        destino.origin !== location.origin ||
        destino.pathname !== inicio ||
        destino.hash
      )
        return;
      ev.preventDefault();
      document
        .querySelectorAll<HTMLDialogElement>("dialog[open]")
        .forEach((d) => d.close());
      fecharAgora(destino.pathname);
    },
    { capture: true, signal: sinal },
  );
  void livro;
  // a página inicial fica baixada: ao fechar, ela é montada sem esperar a rede
  prefetch(inicio);
  return inicio;
}
