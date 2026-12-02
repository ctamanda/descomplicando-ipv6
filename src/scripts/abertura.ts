/**
 * A abertura do livro, na página inicial: o momento de abrir um livro.
 *
 *  1. Pegar o livro: o resto da página escurece e o livro fechado se ergue.
 *  2. Abrir: o livro vai para o centro da tela enquanto a capa gira na lombada
 *     (3D) e revela a folha de rosto; o verso da capa pousa à esquerda.
 *  3. Folhear: algumas folhas passam da direita para a esquerda.
 *  4. O momento mágico: uma luz dourada sobe do meio do livro, com brilhos nas
 *     cores da logo.
 *  5. Mergulhar: a cena se aproxima do livro aberto, o papel toma a tela e o
 *     manual aparece.
 *
 * Só transform e opacity são animados (fluido no iPhone). Um toque, clique ou
 * tecla durante a animação pula direto para o manual. Com "reduzir movimento"
 * no sistema, o manual abre direto, sem animação.
 */

const CURVA = 'cubic-bezier(0.45, 0, 0.55, 1)'; // ease-in-out
const CURVA_FOLHA = 'cubic-bezier(0.35, 0.05, 0.3, 1)';

type Linha = { titulo?: string; numero?: string; linhas: number };

/** Página decorativa do miolo: um título e linhas de texto em tom claro. */
function pagina(classe: string, conteudo: Linha) {
  const el = document.createElement('div');
  el.className = `abertura__pagina ${classe}`;
  if (conteudo.numero) {
    const n = document.createElement('span');
    n.className = 'abertura__numero';
    n.textContent = conteudo.numero;
    el.append(n);
  }
  if (conteudo.titulo) {
    const t = document.createElement('span');
    t.className = 'abertura__titulo';
    t.textContent = conteudo.titulo;
    el.append(t);
  }
  for (let i = 0; i < conteudo.linhas; i++) {
    const l = document.createElement('span');
    l.className = 'abertura__linha';
    l.style.setProperty('--w', `${62 + ((i * 37) % 34)}%`);
    el.append(l);
  }
  return el;
}

/** Algo que gira na lombada: frente e verso trocam aos 90° (sem depender de backface-visibility). */
function folha(classe: string, frente: HTMLElement, verso: HTMLElement) {
  const el = document.createElement('div');
  el.className = `abertura__folha ${classe}`;
  frente.classList.add('abertura__frente');
  verso.classList.add('abertura__verso');
  el.append(frente, verso);
  return el;
}

function girar(el: HTMLElement, atraso: number, duracao: number, curva: string) {
  const opcoes: KeyframeAnimationOptions = { duration: duracao, delay: atraso, easing: curva, fill: 'both' };
  const anims = [el.animate([{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(-180deg)' }], opcoes)];
  const troca = (de: number) => [
    { opacity: de, offset: 0 },
    { opacity: de, offset: 0.5 },
    { opacity: 1 - de, offset: 0.5001 },
    { opacity: 1 - de, offset: 1 },
  ];
  anims.push(el.querySelector<HTMLElement>('.abertura__frente')!.animate(troca(1), opcoes));
  anims.push(el.querySelector<HTMLElement>('.abertura__verso')!.animate(troca(0), opcoes));
  return anims;
}

/**
 * Abre o livro (a capa da página inicial) e chama `aoFim` quando a cena termina
 * (ou quando a pessoa pula). Devolve false se não houver animação a fazer.
 */
export function abrirLivro(capa: HTMLElement, aoFim: () => void): boolean {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  const img = capa.querySelector<HTMLImageElement>('img');
  const rosto = capa.parentElement?.querySelector<HTMLElement>('.capa__rosto');
  if (!img || !rosto) return false;

  const r = capa.getBoundingClientRect();
  const vw = document.documentElement.clientWidth;
  const vh = window.innerHeight;
  const topoUtil = document.querySelector('.cabecalho')?.getBoundingClientRect().bottom ?? 0;
  // O livro aberto tem o dobro da largura: a escala faz a dupla caber na tela
  const escala = Math.min(1.15, (vw - 32) / (2 * r.width), (vh - topoUtil - 48) / r.height);
  const destinoX = vw / 2 - r.left; // a lombada vai para o meio da tela
  const destinoY = topoUtil + (vh - topoUtil - r.height * escala) / 2 - r.top;

  // ---------- A cena ----------
  const cena = document.createElement('div');
  cena.className = 'abertura';
  cena.setAttribute('aria-hidden', 'true');
  const fundo = document.createElement('div');
  fundo.className = 'abertura__fundo';
  const livro = document.createElement('div');
  livro.className = 'abertura__livro';
  Object.assign(livro.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });

  // Miolo (página que fica à direita no fim) e as folhas, de baixo para cima
  const miolo = pagina('abertura__miolo', { numero: '1', titulo: 'Introdução às redes', linhas: 9 });
  const folhas = [
    folha('', pagina('', { titulo: 'Sumário', linhas: 11 }), pagina('', { linhas: 12 })),
    folha('', pagina('', { titulo: 'Apresentação', linhas: 10 }), pagina('', { linhas: 12 })),
    folha('', rosto.cloneNode(true) as HTMLElement, pagina('', { linhas: 0 })),
  ];
  const frenteCapa = img.cloneNode(true) as HTMLImageElement;
  frenteCapa.className = 'abertura__capa-imagem';
  frenteCapa.removeAttribute('srcset');
  frenteCapa.src = img.currentSrc || img.src;
  const versoCapa = document.createElement('div');
  versoCapa.className = 'abertura__guarda';
  const capaVoando = folha('abertura__capa', frenteCapa, versoCapa);

  const luz = document.createElement('div');
  luz.className = 'abertura__luz';
  const brilhos = document.createElement('div');
  brilhos.className = 'abertura__brilhos';
  const cores = ['#f2b705', '#2fb36a', '#8fb4dd', '#ffffff', '#f5cd52'];
  for (let i = 0; i < 18; i++) {
    const b = document.createElement('i');
    b.style.background = cores[i % cores.length];
    b.style.setProperty('--x', `${(Math.random() - 0.5) * 2 * r.width * 0.9}px`);
    b.style.setProperty('--y', `${-(0.25 + Math.random() * 0.6) * r.height}px`);
    b.style.setProperty('--s', `${0.6 + Math.random() * 0.9}`);
    brilhos.append(b);
  }

  livro.append(miolo, ...folhas, capaVoando, luz, brilhos);
  cena.append(fundo, livro);
  document.body.append(cena);
  // o livro de verdade some (capa e folha de rosto): quem anda agora é o da cena
  const livroDaPagina = capa.parentElement ?? capa;
  livroDaPagina.style.visibility = 'hidden';

  // ---------- A animação ----------
  const T = { erguer: 260, abrir: 1000, folhas: 1250, luz: 1700, mergulho: 2150, fim: 2650 };
  const anims: Animation[] = [];
  const ani = (el: Element, quadros: Keyframe[], opcoes: KeyframeAnimationOptions) => {
    const a = el.animate(quadros, { fill: 'both', ...opcoes });
    anims.push(a);
    return a;
  };

  // 1. o fundo escurece e o livro se ergue; 2. vai ao centro enquanto abre
  ani(fundo, [{ opacity: 0 }, { opacity: 1 }], { duration: 500, easing: 'ease-out' });
  const meio = `translate(${destinoX * 0.15}px, ${destinoY * 0.15 - 10}px) scale(${1 + (escala - 1) * 0.15 + 0.03})`;
  ani(
    livro,
    [
      { transform: 'none', offset: 0 },
      { transform: meio, offset: 0.2 },
      { transform: `translate(${destinoX}px, ${destinoY}px) scale(${escala})`, offset: 1 },
    ],
    { duration: T.abrir + 200, easing: CURVA },
  );
  anims.push(...girar(capaVoando, T.erguer, T.abrir - T.erguer + 200, CURVA));
  // 3. folhear: a folha de rosto e mais duas passam para a esquerda
  [...folhas].reverse().forEach((f, i) => anims.push(...girar(f, T.folhas + i * 150, 620, CURVA_FOLHA)));
  // 4. a luz dourada e os brilhos
  ani(luz, [{ opacity: 0, transform: 'translateX(-50%) scale(0.6)' }, { opacity: 1, transform: 'translateX(-50%) scale(1)', offset: 0.6 }, { opacity: 0.85, transform: 'translateX(-50%) scale(1.15)' }], {
    duration: 900,
    delay: T.luz,
    easing: 'ease-out',
  });
  brilhos.querySelectorAll('i').forEach((b, i) =>
    ani(
      b,
      [
        { opacity: 0, transform: 'translate(0, 0) scale(0.2)' },
        { opacity: 1, offset: 0.3 },
        { opacity: 0, transform: 'translate(var(--x), var(--y)) scale(var(--s))' },
      ],
      { duration: 1100, delay: T.luz + i * 35, easing: 'cubic-bezier(0.2, 0.6, 0.3, 1)' },
    ),
  );
  // 5. mergulhar no livro: a cena se aproxima e o papel toma a tela
  ani(cena, [{ transform: 'scale(1)' }, { transform: 'scale(1.6)' }], {
    duration: T.fim - T.mergulho,
    delay: T.mergulho,
    easing: 'cubic-bezier(0.5, 0, 0.75, 0)',
  });
  const papel = document.createElement('div');
  papel.className = 'abertura__papel';
  cena.append(papel);
  const cobrir = ani(papel, [{ opacity: 0 }, { opacity: 1 }], { duration: T.fim - T.mergulho - 80, delay: T.mergulho + 80, easing: 'ease-in' });

  // ---------- Fim (ou pular) ----------
  let terminou = false;
  const terminar = () => {
    if (terminou) return;
    terminou = true;
    clearTimeout(relogio);
    document.removeEventListener('keydown', pular, true);
    cena.removeEventListener('pointerdown', pular);
    // o papel cobre a tela até o manual chegar
    anims.forEach((a) => a !== anims[anims.length - 1] && a.pause());
    papel.getAnimations().forEach((a) => a.finish());
    aoFim();
  };
  const pular = (e: Event) => {
    e.preventDefault();
    terminar();
  };
  // o fim acompanha a própria animação; o relógio é só uma garantia (aba em segundo plano)
  cobrir.finished.then(terminar, terminar);
  const relogio = window.setTimeout(terminar, T.fim + 1500);
  document.addEventListener('keydown', pular, true);
  cena.addEventListener('pointerdown', pular);
  // a página mudou: a cena sai junto com a página velha
  document.addEventListener('astro:after-swap', () => cena.remove(), { once: true });
  return true;
}
