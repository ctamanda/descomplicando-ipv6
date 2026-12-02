/**
 * Abrir e fechar o manual no celular (em pé e deitado) e no tablet, como no
 * protótipo aprovado (prototipo-celular-abrir-fechar.html).
 *
 * Abrir (cerca de 2 s): a capa sai do lugar dela na página inicial e vai para o
 * centro da tela em miniatura; o livro abre em duas páginas e folheia até o
 * meio (cada folha cai por cima do verso da capa), anda até o centro junto com
 * a abertura, fica de frente e dá um zoom na página da direita até ela ocupar
 * a tela de leitura, terminando igual à tela do manual (o leitor de verdade já
 * está montado por baixo). A barra inferior aparece com um fade curto.
 *
 * Fechar (cerca de 1 s): o caminho inverso. Zoom para fora até a miniatura
 * aberta, a metade esquerda fecha por cima da direita com a capa por fora, e o
 * livro fechado volta para o lugar da capa na página inicial.
 *
 * Cada página do livro tem o tamanho da tela de leitura (do cabeçalho até a
 * barra inferior). Até o zoom começar, o livro fica inteiro dentro da tela e
 * centralizado; scale3d (e não scale), para a profundidade das folhas também
 * diminuir. As folhas usam a cor do papel do tema. Camadas por translateZ num
 * container com preserve-3d; só transform e opacity; sem filter.
 */
export type Caixa = { x: number; y: number; w: number; h: number };

const N = 10; // folhas do livro (para a profundidade)
const M = 5; // o livro abre depois da 5ª folha (o meio)
const PROFUNDIDADE_BASE = 8; // .celular__base: translateZ(-8px)
const E = 'cubic-bezier(0.45, 0, 0.25, 1)';
const C = 'cubic-bezier(0.6, 0, 0.3, 1)';
const T_ABRIR = 2000;
const T_FECHAR = 1150;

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
  const s = document.createElement('div');
  s.className = 'abrindo__sombreado';
  f.append(s);
  return f;
}

export type Livro3D = {
  palco: HTMLElement;
  rig: HTMLElement;
  base: HTMLElement;
  folhas: HTMLElement[];
  pose: (nome: 'pagina' | 'aberto' | 'fechado' | 'fechadoReto' | 'inclinado', ) => string;
  naCapa: (capa: Caixa) => string;
  z: (i: number) => number;
};

/**
 * Monta o livro: duas páginas do tamanho de `pagina` (a da direita coincide
 * com a página do leitor quando o livro está "na página"), a lombada no meio.
 * `area`: a tela de leitura (onde a miniatura fica centralizada).
 */
export function montarLivro(cena: HTMLElement, area: Caixa, pagina: Caixa, imagemCapa: string, quantas: number, versoDaCapa: 'contracapa' | 'rosto'): Livro3D {
  const W = pagina.w;
  const H = pagina.h;
  const palco = document.createElement('div');
  palco.className = 'abrindo__palco celular__palco';
  Object.assign(palco.style, { left: `${area.x}px`, top: `${area.y}px`, width: `${area.w}px`, height: `${area.h}px`, perspective: '1900px', perspectiveOrigin: '50% 45%' });
  const rig = document.createElement('div');
  rig.className = 'celular__livro';
  Object.assign(rig.style, { left: `${pagina.x - W - area.x}px`, top: `${pagina.y - area.y}px`, width: `${2 * W}px`, height: `${H}px`, transformOrigin: `${W}px 50%` });
  const sombra = document.createElement('div');
  sombra.className = 'celular__sombra';
  Object.assign(sombra.style, { left: `${W}px`, width: `${W}px`, height: `${H}px` });
  const base = document.createElement('div');
  base.className = 'celular__base';
  Object.assign(base.style, { left: `${W}px`, width: `${W}px`, height: `${H}px` });
  const borda = document.createElement('div');
  borda.className = 'celular__borda';
  Object.assign(borda.style, { left: `${W}px`, width: `${W}px`, top: `${H}px` });
  const z = (i: number) => (N - i) * 0.8;
  const folhas: HTMLElement[] = [];
  for (let i = 0; i <= quantas; i++) {
    const f = document.createElement('div');
    f.className = 'abrindo__folha';
    Object.assign(f.style, { left: `${W}px`, width: `${W}px`, height: `${H}px`, transform: `rotateY(0deg) translateZ(${z(i)}px)` });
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
    if (i === M && quantas >= M) verso.prepend(rosto());
    f.append(frente, verso);
    folhas.push(f);
  }
  rig.append(sombra, base, borda, ...[...folhas].reverse());
  palco.append(rig);
  cena.append(palco);

  // Poses: transformações do livro inteiro (origem na lombada)
  const X0 = area.x + area.w / 2;
  const Y0 = area.y + area.h / 2;
  const m = Math.min((area.w - 96) / (2 * W), (area.h - 120) / H);
  const cy = pagina.y + H / 2;
  // tz: a perspectiva aumenta o que está na frente; nas poses que precisam bater
  // pixel a pixel (página do leitor, capa), a camada que importa fica em z = 0
  const t = (lombadaX: number, centroY: number, rx: number, rz: number, sx: number, sy = sx, tz = 0) =>
    `translate3d(${lombadaX - pagina.x}px, ${centroY - cy}px, ${tz}px) rotateX(${rx}deg) rotateZ(${rz}deg) scale3d(${sx}, ${sy}, ${sx})`;
  const pose = (nome: 'pagina' | 'aberto' | 'fechado' | 'fechadoReto' | 'inclinado') => {
    switch (nome) {
      case 'pagina':
        return t(pagina.x, cy, 0, 0, 1, 1, PROFUNDIDADE_BASE); // a página de baixo em z = 0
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
  const naCapa = (capa: Caixa) => t(capa.x, capa.y + capa.h / 2, 0, 0, capa.w / W, capa.h / H, -z(0) * (capa.w / W)); // a capa em z = 0
  return { palco, rig, base, folhas, pose, naCapa, z };
}

const giro = (a: number, z: number) => `rotateY(${a}deg) translateZ(${z}px)`;

/** Abrir: da capa ao leitor (cerca de 2 s). Devolve a animação do livro. */
export function animarAbrir(l: Livro3D, capa: Caixa) {
  const o = (atraso: number, duracao: number, curva = C): KeyframeAnimationOptions => ({ delay: atraso, duration: duracao, easing: curva, fill: 'both' });
  const anim = l.rig.animate(
    [
      { transform: l.naCapa(capa), offset: 0, easing: E },
      { transform: l.pose('fechado'), offset: 380 / T_ABRIR, easing: C }, // a capa começa a abrir aqui...
      { transform: l.pose('inclinado'), offset: 900 / T_ABRIR, easing: E }, // ...e o livro anda até o centro junto com ela
      { transform: l.pose('aberto'), offset: 1350 / T_ABRIR, easing: 'linear' },
      { transform: l.pose('aberto'), offset: 1450 / T_ABRIR, easing: E },
      { transform: l.pose('pagina'), offset: 1 }, // zoom na página da direita
    ],
    { duration: T_ABRIR, easing: 'linear', fill: 'both' },
  );
  l.folhas.forEach((f, i) => {
    const atraso = i === 0 ? 380 : 650 + (i - 1) * 65;
    const duracao = i === 0 ? 520 : 460;
    f.animate([{ transform: giro(0, l.z(i)) }, { transform: giro(-96, l.z(i)), offset: 0.5 }, { transform: giro(-180, l.z(i)) }], o(atraso, duracao));
    f.querySelectorAll<HTMLElement>('.abrindo__sombreado').forEach((s) => s.animate([{ opacity: 0 }, { opacity: 0.55, offset: 0.5 }, { opacity: 0 }], o(atraso, duracao)));
  });
  return anim;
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
  const o: KeyframeAnimationOptions = { delay: 380, duration: 430, easing: C, fill: 'both' };
  capaFolha.animate([{ transform: giro(-180, l.z(0)) }, { transform: giro(-90, l.z(0)), offset: 0.5 }, { transform: giro(0, l.z(0)) }], o);
  capaFolha.querySelectorAll<HTMLElement>('.abrindo__sombreado').forEach((s) => s.animate([{ opacity: 0 }, { opacity: 0.55, offset: 0.5 }, { opacity: 0 }], o));
  return capa.then((c) => {
    const espera = Math.max(0, 810 - (performance.now() - t0));
    return l.rig.animate([{ transform: l.pose('fechadoReto') }, { transform: l.naCapa(c) }], { delay: espera, duration: T_FECHAR - 810, easing: E, fill: 'both' }).finished.then(() => ate);
  });
}
