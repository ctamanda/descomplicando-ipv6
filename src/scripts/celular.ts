/**
 * Abrir e fechar o manual no celular (em pé e deitado) e no tablet, como no
 * protótipo aprovado (prototipo-celular-abrir-fechar.html).
 *
 * Abrir (cerca de 2 s): a capa sai do lugar dela na página inicial e vai, num
 * movimento contínuo, para o centro da tela em miniatura; o livro abre em duas
 * páginas e folheia até o meio (cada folha cai por cima do verso da capa),
 * anda até o centro junto com a abertura, fica de frente e dá um zoom na página
 * da direita até ela ocupar a tela de leitura, terminando igual à tela do
 * manual (o leitor de verdade já está montado por baixo). A barra inferior
 * aparece com um fade curto.
 *
 * Fechar (cerca de 1 s): o caminho inverso. Zoom para fora até a miniatura
 * aberta, a metade esquerda fecha por cima da direita com a capa por fora, e o
 * livro fechado volta para o lugar da capa na página inicial.
 *
 * Cada página do livro tem o tamanho da tela de leitura (do cabeçalho até a
 * barra inferior, medida com visualViewport e conferida no leitor de verdade).
 * Até o zoom, o livro fica inteiro dentro da tela e centralizado; scale3d (e não
 * scale), para a profundidade das folhas também diminuir. Folhas leves: no
 * máximo 4 (a capa e 3 folhas lisas, na cor do papel do tema), sem sombras nem
 * filtros animados; a página do zoom leva só a parte visível do leitor.
 * Camadas por translateZ num container com preserve-3d; só transform e opacity.
 */
export type Caixa = { x: number; y: number; w: number; h: number };

const N = 10; // folhas do livro (para a profundidade)
const E = 'cubic-bezier(0.45, 0, 0.25, 1)';
const C = 'cubic-bezier(0.6, 0, 0.3, 1)';
// as folhas que giram: velocidade mais distribuída (sem um quadro que muda muito de uma vez)
const CF = 'cubic-bezier(0.37, 0, 0.63, 1)';
const T_ABRIR = 2000;
const T_ZOOM = 1450; // a partir daqui (abrir), a página da direita cresce até ocupar a tela
const T_FECHAR = 1150;
const PROFUNDIDADE_BASE = 8; // .celular__base: translateZ(-8px)
/** Folhas lisas que passam no abrir (além da capa): no máximo 4 folhas no total. */
export const FOLHAS_CELULAR = 3;

/** A folha de rosto (no verso da última folha virada): na cor do papel do tema. */
function rosto() {
  const r = document.createElement('div');
  r.className = 'celular__rosto';
  r.innerHTML = '<small>Manual</small><p class="celular__rosto-titulo">Descomplicando<br>o IPv6</p><p>Amanda Ribeiro da Costa</p>';
  return r;
}

function face(lado: 'frente' | 'verso') {
  const f = document.createElement('div');
  f.className = `abrindo__face abrindo__face--${lado}`;
  return f;
}

/**
 * Cópia leve do leitor para a página do zoom: só a parte visível do texto. Os
 * blocos fora da tela viram espaços vazios do mesmo tamanho (a posição do resto
 * não muda) e os blocos que surgem com fade já aparecem prontos, como o leitor
 * vai mostrar. Posicionada como o leitor está agora, em relação a `origem`.
 */
export function copiaVisivel(livro: HTMLElement, origem: { x: number; y: number }, area: Caixa): HTMLElement {
  const r = livro.getBoundingClientRect();
  const copia = livro.cloneNode(true) as HTMLElement;
  const SELETOR = '[data-texto] > *, [data-texto] .prosa > *';
  const originais = [...livro.querySelectorAll<HTMLElement>(SELETOR)];
  const copias = [...copia.querySelectorAll<HTMLElement>(SELETOR)];
  const margem = 120;
  originais.forEach((el, i) => {
    const c = copias[i];
    if (!c) return;
    const b = el.getBoundingClientRect();
    if (b.bottom >= area.y - margem && b.top <= area.y + area.h + margem) return;
    const cs = getComputedStyle(el);
    const vazio = document.createElement('div');
    Object.assign(vazio.style, { height: `${b.height}px`, marginTop: cs.marginTop, marginBottom: cs.marginBottom });
    c.replaceWith(vazio);
  });
  copia.querySelectorAll('.pagina:not([data-visivel]), .abas, .livro__viradas, .livro__progresso').forEach((el) => el.remove());
  copia.querySelectorAll('.surgir').forEach((el) => el.classList.remove('surgir', 'surgiu'));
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

export type Livro3D = {
  palco: HTMLElement;
  rig: HTMLElement;
  base: HTMLElement;
  folhas: HTMLElement[];
  pose: (nome: 'pagina' | 'aberto' | 'fechado' | 'fechadoReto' | 'inclinado') => string;
  naCapa: (capa: Caixa) => string;
  z: (i: number) => number;
  /** Muda o tamanho da página (a tela de leitura de verdade, medida depois): as poses acompanham. */
  ajustar: (pagina: Caixa) => void;
};

/**
 * Monta o livro: duas páginas do tamanho de `pagina` (a da direita coincide
 * com a página do leitor quando o livro está "na página"), a lombada no meio.
 * `area`: a tela de leitura (onde a miniatura fica centralizada).
 */
export function montarLivro(cena: HTMLElement, area: Caixa, pagina: Caixa, imagemCapa: string, quantas: number, versoDaCapa: 'contracapa' | 'rosto'): Livro3D {
  const g = { area: { ...area }, pagina: { ...pagina } };
  const palco = document.createElement('div');
  palco.className = 'abrindo__palco celular__palco';
  const rig = document.createElement('div');
  rig.className = 'celular__livro';
  const base = document.createElement('div');
  base.className = 'celular__base';
  const borda = document.createElement('div');
  borda.className = 'celular__borda';
  const z = (i: number) => (N - i) * 0.8;
  const folhas: HTMLElement[] = [];
  for (let i = 0; i <= quantas; i++) {
    const f = document.createElement('div');
    f.className = 'abrindo__folha';
    f.style.transform = `rotateY(0deg) translateZ(${z(i)}px)`;
    const frente = face('frente');
    const verso = face('verso');
    if (i === 0) {
      const img = document.createElement('img');
      img.className = 'abrindo__imagem';
      img.alt = '';
      img.src = imagemCapa;
      frente.prepend(img);
      if (versoDaCapa === 'contracapa') verso.classList.add('abrindo__contracapa');
      else verso.prepend(rosto());
    }
    // a última folha virada mostra a folha de rosto
    if (i === quantas && quantas > 0) verso.prepend(rosto());
    f.append(frente, verso);
    folhas.push(f);
  }
  rig.append(base, borda, ...[...folhas].reverse());
  palco.append(rig);
  cena.append(palco);

  /** Tamanhos e posições: a página da direita coincide com `pagina`. */
  function aplicar() {
    const { area: a, pagina: p } = g;
    const W = p.w;
    const H = p.h;
    Object.assign(palco.style, { left: `${a.x}px`, top: `${a.y}px`, width: `${a.w}px`, height: `${a.h}px`, perspective: '1900px', perspectiveOrigin: '50% 45%' });
    Object.assign(rig.style, { left: `${p.x - W - a.x}px`, top: `${p.y - a.y}px`, width: `${2 * W}px`, height: `${H}px`, transformOrigin: `${W}px 50%` });
    Object.assign(base.style, { left: `${W}px`, width: `${W}px`, height: `${H}px` });
    Object.assign(borda.style, { left: `${W}px`, width: `${W}px`, top: `${H}px` });
    for (const f of folhas) Object.assign(f.style, { left: `${W}px`, width: `${W}px`, height: `${H}px` });
  }
  aplicar();

  // Poses: transformações do livro inteiro (origem na lombada)
  // tz: a perspectiva aumenta o que está na frente; nas poses que precisam bater
  // pixel a pixel (página do leitor, capa), a camada que importa fica em z = 0
  const t = (lombadaX: number, centroY: number, rx: number, rz: number, sx: number, sy = sx, tz = 0) => {
    const p = g.pagina;
    const cy = p.y + p.h / 2;
    return `translate3d(${lombadaX - p.x}px, ${centroY - cy}px, ${tz}px) rotateX(${rx}deg) rotateZ(${rz}deg) scale3d(${sx}, ${sy}, ${sx})`;
  };
  const pose = (nome: 'pagina' | 'aberto' | 'fechado' | 'fechadoReto' | 'inclinado') => {
    const { area: a, pagina: p } = g;
    const W = p.w;
    const H = p.h;
    // a miniatura aberta: inteira dentro da tela de leitura, centralizada na vertical e na horizontal
    const X0 = a.x + a.w / 2;
    const Y0 = a.y + a.h / 2;
    const m = Math.min((a.w - 96) / (2 * W), (a.h - 120) / H);
    switch (nome) {
      case 'pagina':
        return t(p.x, p.y + H / 2, 0, 0, 1, 1, PROFUNDIDADE_BASE); // a página de baixo em z = 0
      case 'aberto':
        return t(X0, Y0, 0, 0, m);
      case 'fechado':
        return t(X0 - (W * m) / 2, Y0, 24, -4, m);
      case 'fechadoReto':
        return t(X0 - (W * m) / 2, Y0, 0, 0, m);
      case 'inclinado':
        return t(X0 - W * m * 0.2, Y0, 14, -1.5, m);
    }
  };
  // no lugar da capa da página inicial (FLIP: a página fechada vira a capa)
  const naCapa = (capa: Caixa) => {
    const { w: W, h: H } = g.pagina;
    return t(capa.x, capa.y + capa.h / 2, 0, 0, capa.w / W, capa.h / H, -z(0) * (capa.w / W)); // a capa em z = 0
  };
  const ajustar = (p: Caixa) => {
    g.pagina = { ...p };
    g.area = { ...g.area, y: p.y, h: p.h };
    aplicar();
  };
  return { palco, rig, base, folhas, pose, naCapa, z, ajustar };
}

const giro = (a: number, z: number) => `rotateY(${a}deg) translateZ(${z}px)`;

/** Os quadros do livro no abrir (dependem do tamanho da página: refeitos se ela mudar). */
function quadrosDoAbrir(l: Livro3D, capa: Caixa): Keyframe[] {
  return [
    { transform: l.naCapa(capa), offset: 0, easing: E },
    { transform: l.pose('fechado'), offset: 380 / T_ABRIR, easing: C }, // a capa começa a abrir aqui...
    { transform: l.pose('inclinado'), offset: 900 / T_ABRIR, easing: E }, // ...e o livro anda até o centro junto com ela
    { transform: l.pose('aberto'), offset: 1350 / T_ABRIR, easing: 'linear' },
    { transform: l.pose('aberto'), offset: T_ZOOM / T_ABRIR, easing: E },
    { transform: l.pose('pagina'), offset: 1 }, // zoom na página da direita
  ];
}

/** Abrir: da capa ao leitor (cerca de 2 s). Devolve a animação do livro e como refazê-la se a página mudar de tamanho. */
export function animarAbrir(l: Livro3D, capa: Caixa) {
  const o = (atraso: number, duracao: number, curva = CF): KeyframeAnimationOptions => ({ delay: atraso, duration: duracao, easing: curva, fill: 'both' });
  const anim = l.rig.animate(quadrosDoAbrir(l, capa), { duration: T_ABRIR, easing: 'linear', fill: 'both' });
  l.folhas.forEach((f, i) => {
    const atraso = i === 0 ? 380 : 650 + (i - 1) * 90;
    const duracao = i === 0 ? 520 : 480;
    f.animate([{ transform: giro(0, l.z(i)) }, { transform: giro(-96, l.z(i)), offset: 0.5 }, { transform: giro(-180, l.z(i)) }], o(atraso, duracao));
  });
  const refazer = () => (anim.effect as KeyframeEffect).setKeyframes(quadrosDoAbrir(l, capa));
  return { anim, refazer, zoom: T_ZOOM };
}

/**
 * Fechar: do leitor à capa (cerca de 1 s). A ida até a capa só começa quando o
 * lugar dela é conhecido (`capa`, depois de a página inicial ser montada).
 */
export function animarFechar(l: Livro3D, capa: Promise<Caixa>) {
  const capaFolha = l.folhas[0];
  capaFolha.style.transform = giro(-180, l.z(0));
  const t0 = performance.now();
  const ate = l.rig.animate(
    [
      { transform: l.pose('pagina'), offset: 0, easing: E },
      { transform: l.pose('aberto'), offset: 380 / 810, easing: C }, // a capa fecha aqui...
      { transform: l.pose('fechadoReto'), offset: 1 }, // ...e o livro volta junto com ela
    ],
    { duration: 810, easing: 'linear', fill: 'both' },
  );
  capaFolha.animate([{ transform: giro(-180, l.z(0)) }, { transform: giro(-90, l.z(0)), offset: 0.5 }, { transform: giro(0, l.z(0)) }], { delay: 380, duration: 430, easing: CF, fill: 'both' });
  return capa.then((c) => {
    const espera = Math.max(0, 810 - (performance.now() - t0));
    return l.rig.animate([{ transform: l.pose('fechadoReto') }, { transform: l.naCapa(c) }], { delay: espera, duration: T_FECHAR - 810, easing: E, fill: 'both' }).finished.then(() => ate);
  });
}
