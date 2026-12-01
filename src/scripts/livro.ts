/**
 * O leitor em forma de livro.
 *
 * Modo "paginado" (seções, sumário, glossário...): o conteúdo é distribuído em
 * páginas de verdade (paginador.ts) com a altura medida da área de leitura.
 * Computador (1024 px ou mais): duas páginas lado a lado. Celular e tablet: uma.
 *
 * Modo "rolagem" (Quiz e Exercícios): a mesma moldura, mas a área de conteúdo
 * rola na vertical; as setas levam à página anterior e à seguinte do livro.
 *
 * Celular lendo (LEITOR_CELULAR): a página ocupa a tela inteira e as barras
 * ficam escondidas (barras.ts). A página acompanha o dedo no arraste; tocar
 * nas bordas vira a página e tocar no centro mostra ou esconde as barras.
 */
import { prefetch } from 'astro:prefetch';
import { navigate } from 'astro:transitions/client';
import { criarFolheador } from './folhear';
import { juntar, numerarListas, paginar } from './paginador';
import { abrirCapaSePedido, descartarAberturaDaCapa } from './capa';
import { criarBarras } from './barras';

const COMPUTADOR = window.matchMedia('(min-width: 64rem)');
const SEM_ANIMACAO = window.matchMedia('(prefers-reduced-motion: reduce)');
export const ULTIMA_PAGINA = '#ultima-pagina';
export const CONTINUAR = '#continuar';
const CHAVE_POSICAO = 'ipv6:posicao';
const LIMIAR_DESLIZE = 50; // px na horizontal para virar a página com o dedo
/** Celular (menos de 768 px) ou celular deitado: mesmo critério de livro.css. */
const LEITOR_CELULAR = window.matchMedia(
  'screen and (max-width: 47.99rem), screen and (pointer: coarse) and (max-height: 30rem)',
);
const ARRASTE_VIRA = 0.25; // fração da largura que vira a página ao soltar
const GESTO_RAPIDO = 0.45; // px/ms: um gesto rápido vira mesmo com arraste curto
const BORDA_TOQUE = 0.25; // fração da largura, de cada lado, em que o toque vira a página
const DESLIZE_MS = 280;
/** Toques nestes elementos são deles (links, botões, gabaritos, termos do glossário). */
const INTERATIVOS = 'a[href], button, input, textarea, select, label, summary, [contenteditable], [role="button"]';

/** Celular lendo um livro paginado: página em tela cheia e barras escondidas. */
function leitorCelular() {
  return LEITOR_CELULAR.matches && !!document.querySelector('.livro[data-modo="paginado"]');
}

function lerPosicao(): { caminho: string; caractere: number } | null {
  try {
    return JSON.parse(localStorage.getItem(CHAVE_POSICAO) ?? 'null');
  } catch {
    return null;
  }
}
function gravarPosicao(caminho: string, caractere: number) {
  try {
    localStorage.setItem(CHAVE_POSICAO, JSON.stringify({ caminho, caractere }));
  } catch {
    /* sem armazenamento: a posição vale só nesta visita */
  }
}

/**
 * Altura real disponível para a leitura: a altura visível da janela
 * (visualViewport, que desconta a barra de endereço do Safari) menos o cabeçalho.
 * A barra inferior e as margens são descontadas pelo próprio layout (flex), e a
 * altura final da página é medida depois, em `medir()`.
 */
export function ajustarAltura() {
  const vv = window.visualViewport;
  if (vv && vv.scale > 1.05) return; // ampliado com os dedos: não repagina
  const alturaTela = vv?.height ?? window.innerHeight;
  // no celular lendo, o cabeçalho fica por cima da página (livro.css): não desconta
  const cabecalho = leitorCelular()
    ? 0
    : (document.querySelector<HTMLElement>('.cabecalho')?.getBoundingClientRect().height ?? 56);
  const valor = `${Math.floor(alturaTela - cabecalho)}px`;
  const raiz = document.documentElement;
  if (raiz.style.getPropertyValue('--altura-leitura') !== valor) raiz.style.setProperty('--altura-leitura', valor);
}

/** Todas as fontes do texto, em todos os pesos usados (base.css). */
let fontes: Promise<unknown> | null = null;
function carregarFontes() {
  if (!document.fonts) return Promise.resolve();
  fontes ??= Promise.race([
    Promise.all(
      ['400 1em Manrope', '600 1em Manrope', '700 1em Manrope', '600 1em Fraunces'].map((f) => document.fonts.load(f)),
    ).then(() => document.fonts.ready),
    new Promise((r) => setTimeout(r, 3000)), // sem rede para as fontes: segue com as do sistema
  ]);
  return fontes;
}

// A altura acompanha a janela em qualquer página (inclusive a capa)
let alturaLigada = false;
function ligarAltura() {
  if (alturaLigada) return;
  alturaLigada = true;
  const digitando = () => {
    const a = document.activeElement;
    return !!a && a.matches('input:not([type=range]):not([type=radio]):not([type=checkbox]), textarea');
  };
  const atualizar = () => {
    // teclado virtual aberto: não encolhe o livro (repaginaria a cada letra)
    if (digitando() && window.matchMedia('(pointer: coarse)').matches) return;
    ajustarAltura();
  };
  window.addEventListener('resize', atualizar, { passive: true });
  window.addEventListener('orientationchange', () => setTimeout(atualizar, 150), { passive: true });
  window.visualViewport?.addEventListener('resize', atualizar, { passive: true });
}

export function iniciarLivro() {
  ligarAltura();
  ajustarAltura();
  const livro = document.querySelector<HTMLElement>('[data-livro]');
  const texto = livro?.querySelector<HTMLElement>('[data-texto]');
  const controles = document.querySelector<HTMLElement>('[data-controles]');
  if (!livro || !texto || !controles || livro.dataset.iniciado) return;
  livro.dataset.iniciado = 'true';

  const regua = controles.querySelector<HTMLInputElement>('[data-regua]')!;
  const statusParte = controles.querySelector<HTMLElement>('[data-status-parte]')!;
  const statusPaginas = controles.querySelector<HTMLElement>('[data-status-paginas]')!;
  const btnAnt = controles.querySelector<HTMLButtonElement>('[data-virar="anterior"]')!;
  const btnProx = controles.querySelector<HTMLButtonElement>('[data-virar="proxima"]')!;
  const { anterior, anteriorTitulo, proxima, proximaTitulo } = livro.dataset;

  statusParte.hidden = !livro.dataset.parte;

  // Ordem das páginas do livro (capa primeiro), para saber para que lado virar
  const ordem: string[] = JSON.parse(document.getElementById('ordem-livro')?.textContent ?? '[]');
  const indiceAtual = Number(livro.dataset.indice ?? 0);
  const indiceDe = (href: string) => ordem.indexOf(new URL(href, location.href).pathname);

  const ciclo = new AbortController();
  const { signal } = ciclo;
  document.addEventListener('astro:before-swap', () => ciclo.abort(), { once: true });
  // Lido antes de paginar: a primeira diagramação já grava a página 1
  const posicaoSalva = lerPosicao();
  const hashInicial = decodeURIComponent(location.hash);

  // Links para outras páginas do livro (sumário, abas, Anterior/Próxima)
  let navegando = false;
  function irParaPaginaDoSite(href: string, aoComecar?: (e: Event & { loader: () => Promise<void> }) => void) {
    if (navegando) return;
    navegando = true;
    if (aoComecar) {
      document.addEventListener(
        'astro:before-preparation',
        (e) => aoComecar(e as Event & { loader: () => Promise<void> }),
        { once: true, signal },
      );
    }
    navigate(href);
  }

  // ---------------------------------------------------------------- rolagem
  if (livro.dataset.modo === 'rolagem') {
    livro.dataset.pronto = 'true';
    statusPaginas.hidden = true;
    controles.querySelectorAll<HTMLElement>('[data-so-paginado]').forEach((el) => (el.hidden = true));
    btnAnt.setAttribute('aria-label', `Anterior: ${anteriorTitulo}`);
    btnProx.setAttribute('aria-label', `Próxima: ${proximaTitulo}`);
    btnAnt.addEventListener('click', () => anterior && irParaPaginaDoSite(anterior + ULTIMA_PAGINA));
    btnProx.addEventListener('click', () => proxima && irParaPaginaDoSite(proxima));
    [anterior, proxima].forEach((href) => href && prefetch(href.split('#')[0]));
    abrirCapaSePedido(livro);
    return;
  }

  // ---------------------------------------------------------------- paginado
  const numEsq = livro.querySelector<HTMLElement>('[data-num-esq]')!;
  const numDir = livro.querySelector<HTMLElement>('[data-num-dir]')!;

  // O conteúdo sai do texto para um contêiner fora da tela; as páginas ficam numa faixa
  const fonte = document.createElement('div');
  while (texto.firstChild) fonte.append(texto.firstChild);
  numerarListas(fonte);
  const faixa = document.createElement('div');
  faixa.className = 'livro__faixa';
  texto.append(faixa);

  let colunas = 1;
  let largura = 0; // de uma página, px
  let altura = 0;
  let vao = 0;
  let paginas: HTMLElement[] = [];
  let atual = 0; // índice da virada (par de páginas no computador)
  let medidasFeitas = '';
  const estadoDetalhes = new WeakMap<HTMLDetailsElement, boolean>();

  const totalViradas = () => Math.max(1, Math.ceil(paginas.length / colunas));
  const folheador = criarFolheador(livro, texto);
  const barras = criarBarras(signal);
  // A posição só é gravada depois de o leitor chegar onde a pessoa parou
  let podeGravar = false;
  let cancelarArraste = () => {};

  /** Mede a área de leitura. Devolve true se mudou desde a última paginação. */
  function medir() {
    colunas = COMPUTADOR.matches ? 2 : 1;
    livro!.dataset.colunas = String(colunas);
    const margem = parseFloat(getComputedStyle(livro!).paddingLeft) || 0;
    vao = colunas === 2 ? Math.round(2 * margem) : 0;
    const larguraTexto = Math.floor(texto!.clientWidth);
    largura = colunas === 2 ? Math.floor((larguraTexto - vao) / 2) : larguraTexto;
    altura = Math.floor(texto!.clientHeight);
    const chave = `${colunas}:${largura}:${altura}`;
    const mudou = chave !== medidasFeitas;
    medidasFeitas = chave;
    return mudou;
  }

  /** Posição de leitura: o primeiro caractere da página visível, contado do início. */
  function caractereAtual() {
    let n = 0;
    for (let i = 0; i < atual * colunas && i < paginas.length; i++) n += paginas[i].textContent!.length;
    return n;
  }
  function paginaDoCaractere(c: number) {
    let n = 0;
    for (let i = 0; i < paginas.length; i++) {
      n += paginas[i].textContent!.length;
      if (n > c) return i;
    }
    return paginas.length - 1;
  }
  function paginaDe(el: Element) {
    const i = paginas.findIndex((p) => p.contains(el));
    return i < 0 ? 0 : i;
  }

  /** (Re)distribui o conteúdo em páginas, mantendo a posição de leitura. */
  function paginarTudo(manter: { caractere?: number; elemento?: Element; pagina?: number } = {}) {
    folheador.terminar();
    cancelarArraste();
    juntar(fonte, faixa);
    medir();
    faixa.style.gap = `${vao}px`;
    try {
      paginas = paginar(fonte, faixa, { largura, altura });
    } catch (erro) {
      // Nunca deixar o leitor em branco: o texto volta ao fluxo, com rolagem
      console.error('Falha ao paginar; a página segue com rolagem.', erro);
      juntar(fonte, faixa);
      faixa.remove();
      texto!.append(...fonte.childNodes);
      livro!.dataset.modo = 'rolagem';
      livro!.dataset.pronto = 'true';
      controles!.querySelectorAll<HTMLElement>('[data-so-paginado]').forEach((el) => (el.hidden = true));
      observador.disconnect();
      return;
    }
    paginas.forEach((p, i) => {
      p.dataset.pagina = String(i + 1);
      p.setAttribute('aria-label', `Página ${i + 1} de ${paginas.length}`);
    });
    regua.max = String(paginas.length);
    folheador.preparar(paginas, { colunas, largura, vao });
    let pagina = 0;
    if (manter.elemento && texto!.contains(manter.elemento)) pagina = paginaDe(manter.elemento);
    else if (manter.caractere !== undefined) pagina = paginaDoCaractere(manter.caractere);
    else if (manter.pagina !== undefined) pagina = Math.min(manter.pagina, paginas.length - 1);
    irPara(Math.floor(pagina / colunas), false);
    livro!.dataset.pronto = 'true';
    paginas.forEach((p) => p.querySelectorAll('details').forEach((d) => estadoDetalhes.set(d, d.open)));
  }

  /** Deslocamento da faixa que mostra a virada `v`. */
  const posicaoDa = (v: number) => -v * colunas * (largura + vao);

  function pararDeslize() {
    faixa.getAnimations().forEach((a) => a.cancel());
  }

  /** Celular: a faixa desliza de `de` (px) até `para` (px). */
  function deslizar(de: number, para: number) {
    pararDeslize();
    faixa.style.transform = `translate3d(${para}px, 0, 0)`;
    const resta = Math.min(1, Math.abs(para - de) / Math.max(1, largura));
    if (SEM_ANIMACAO.matches || resta < 0.01) return Promise.resolve();
    const anim = faixa.animate(
      [{ transform: `translate3d(${de}px, 0, 0)` }, { transform: `translate3d(${para}px, 0, 0)` }],
      { duration: Math.max(120, DESLIZE_MS * resta), easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' },
    );
    return anim.finished.then(
      () => {},
      () => {},
    );
  }

  function mostrarVirada() {
    faixa.style.transform = `translate3d(${posicaoDa(atual)}px, 0, 0)`;
    paginas.forEach((p, i) => {
      const visivel = Math.floor(i / colunas) === atual;
      p.inert = !visivel;
      p.toggleAttribute('data-visivel', visivel);
    });
  }

  function atualizarInterface(paginaRegua?: number) {
    const primeira = atual * colunas + 1;
    const ultima = Math.min(primeira + colunas - 1, paginas.length);
    const valor = paginaRegua ?? primeira;
    regua.value = String(valor);
    const proporcao = paginas.length > 1 ? (valor - 1) / (paginas.length - 1) : 0;
    regua.style.setProperty('--progresso', `${proporcao * 100}%`);
    regua.setAttribute('aria-valuetext', `Página ${valor} de ${paginas.length}`);
    statusPaginas.textContent = `pág. ${valor} de ${paginas.length}`;
    numEsq.textContent = String(primeira);
    numDir.textContent = colunas === 2 ? (ultima > primeira ? String(ultima) : '') : String(primeira);

    const noInicio = atual === 0;
    const noFim = atual >= totalViradas() - 1;
    livro!.classList.toggle('livro--abertura', noInicio);
    btnAnt.setAttribute('aria-label', noInicio ? `Voltar: ${anteriorTitulo}` : 'Página anterior');
    btnProx.setAttribute('aria-label', noFim ? `Seguir: ${proximaTitulo}` : 'Próxima página');
    btnAnt.dataset.borda = String(noInicio);
    btnProx.dataset.borda = String(noFim);
  }

  /**
   * Vai para uma virada; com `folhear`, anima a folha girando na lombada (no
   * celular, a página desliza para o lado). `origemX`: onde o dedo largou a faixa.
   */
  function irPara(indice: number, folhear = true, paginaRegua?: number, origemX?: number) {
    const de = atual;
    atual = Math.min(Math.max(indice, 0), totalViradas() - 1);
    if (atual !== de) document.dispatchEvent(new CustomEvent('livro:virada'));
    if (folhear && leitorCelular()) {
      folheador.terminar();
      const inicio = origemX ?? posicaoDa(de);
      mostrarVirada();
      deslizar(inicio, posicaoDa(atual));
    } else if (folhear && atual !== de && !SEM_ANIMACAO.matches) {
      pararDeslize();
      folheador.virar(de, atual, mostrarVirada);
    } else {
      folheador.terminar();
      pararDeslize();
      mostrarVirada();
    }
    atualizarInterface(paginaRegua);
    if (podeGravar && livro!.dataset.parte) gravarPosicao(location.pathname, caractereAtual());
  }

  /** Troca de página do site virando a folha. */
  function navegarFolheando(href: string, sentidoPadrao: 1 | -1 = 1, origemX?: number) {
    if (navegando) return;
    const i = indiceDe(href);
    const distancia = i < 0 ? 0 : i - indiceAtual;
    const sentido: 1 | -1 = distancia === 0 ? sentidoPadrao : distancia > 0 ? 1 : -1;
    document.dispatchEvent(new CustomEvent('livro:virada'));
    if (SEM_ANIMACAO.matches) return irParaPaginaDoSite(href);
    const folhas = Math.min(4, Math.max(1, Math.ceil(Math.abs(distancia) / 6)));
    // Celular: a página sai deslizando para o lado e deixa o papel em branco
    const virada = leitorCelular()
      ? deslizar(origemX ?? posicaoDa(atual), posicaoDa(atual) - sentido * (largura + 1)).then(() => {
          // fica fora da tela até a página nova chegar
          faixa.style.transform = `translate3d(${posicaoDa(atual) - sentido * (largura + 1)}px, 0, 0)`;
        })
      : folheador.virarParaBranco(sentido, atual, folhas);
    // A página velha já é papel em branco: o texto novo entra sem esperar (base.css)
    document.addEventListener(
      'astro:before-swap',
      (e) => {
        e.newDocument.documentElement.dataset.virada = '';
        const tirar = () => delete document.documentElement.dataset.virada;
        if (e.viewTransition) e.viewTransition.finished.then(tirar, tirar);
        else tirar();
      },
      { once: true },
    );
    // A página nova é baixada enquanto a folha vira: espera o que demorar mais
    irParaPaginaDoSite(href, (e) => {
      const carregar = e.loader;
      e.loader = async () => {
        await Promise.all([carregar(), virada]);
      };
    });
  }

  const avancar = (origemX?: number) =>
    atual < totalViradas() - 1
      ? irPara(atual + 1, true, undefined, origemX)
      : proxima && navegarFolheando(proxima, 1, origemX);
  const voltar = (origemX?: number) =>
    atual > 0
      ? irPara(atual - 1, true, undefined, origemX)
      : anterior && navegarFolheando(anterior + ULTIMA_PAGINA, -1, origemX);

  livro.addEventListener('click', (e) => {
    const a = (e.target as Element).closest<HTMLAnchorElement>('a[href]');
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (a.target || a.hasAttribute('download') || a.hasAttribute('data-lightbox')) return;
    const destino = new URL(a.href, location.href);
    if (destino.origin !== location.origin) return;
    if (destino.pathname === location.pathname) {
      // âncora na mesma página (letras do glossário, índice): o livro vira até lá
      if (!destino.hash) return;
      e.preventDefault();
      history.pushState(history.state, '', destino.hash);
      irParaHash(true);
      return;
    }
    if (indiceDe(a.href) < 0) return;
    e.preventDefault();
    navegarFolheando(a.href);
  });

  // Cantos da página (mouse)
  livro.querySelector('[data-canto="proxima"]')?.addEventListener('click', () => avancar());
  livro.querySelector('[data-canto="anterior"]')?.addEventListener('click', () => voltar());

  // Conteúdo que muda de tamanho: repagina e fica na página de quem mudou
  texto.addEventListener('livro:reposicionar', (e) => paginarTudo({ elemento: e.target as Element }));
  // Conteúdo que muda sozinho (busca do glossário): repagina e volta à primeira
  texto.addEventListener('livro:atualizar', () => paginarTudo({ pagina: 0 }));
  // Gabarito aberto ou fechado: repagina e fica na página do botão.
  // O navegador também dispara "toggle" quando um <details> aberto muda de
  // lugar (a própria paginação o move): só conta quando o estado mudou mesmo.
  texto.addEventListener(
    'toggle',
    (e) => {
      const d = e.target as HTMLDetailsElement;
      if (!(d instanceof HTMLDetailsElement) || estadoDetalhes.get(d) === d.open) return;
      paginarTudo({ elemento: d.querySelector('summary') ?? d });
    },
    true,
  );

  function voltarParaOndeParou() {
    const salvo = posicaoSalva;
    if (salvo?.caminho === location.pathname) irPara(Math.floor(paginaDoCaractere(salvo.caractere) / colunas), false);
  }

  function irParaHash(suave: boolean) {
    const hash = decodeURIComponent(location.hash);
    if (hash === ULTIMA_PAGINA) return irPara(totalViradas() - 1, false);
    if (hash === CONTINUAR) {
      history.replaceState(history.state, '', location.pathname);
      voltarParaOndeParou();
      return;
    }
    const alvo = hash.length > 1 ? document.getElementById(hash.slice(1)) : null;
    if (alvo && texto!.contains(alvo)) irPara(Math.floor(paginaDe(alvo) / colunas), suave);
  }

  // Botões e régua
  btnAnt.addEventListener('click', () => voltar());
  btnProx.addEventListener('click', () => avancar());
  // Régua: muda a página durante o arraste (input), clique na trilha e setas do teclado
  regua.addEventListener('input', () => {
    const pagina = Math.min(Math.max(Number(regua.value), 1), paginas.length);
    irPara(Math.floor((pagina - 1) / colunas), false, pagina);
  });

  document.addEventListener(
    'keydown',
    (e) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      const alvo = e.target as HTMLElement;
      if (alvo.closest('input, textarea, select, .tabela, dialog[open]')) return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown') (e.preventDefault(), avancar());
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') (e.preventDefault(), voltar());
      else if (e.key === 'Home') (e.preventDefault(), irPara(0));
      else if (e.key === 'End') (e.preventDefault(), irPara(totalViradas() - 1));
    },
    { signal },
  );

  // Foco por Tab num link de outra página: mostra a página dele
  texto.addEventListener('focusin', (e) => {
    const i = paginaDe(e.target as Element);
    if (Math.floor(i / colunas) !== atual) irPara(Math.floor(i / colunas), false);
  });
  // O navegador pode rolar o texto sozinho (busca Ctrl+F, foco): desfaz
  texto.addEventListener('scroll', () => {
    if (texto.scrollLeft || texto.scrollTop) texto.scrollTo(0, 0);
  });

  // Deslizar o dedo para os lados (tablet): vira ao soltar
  let inicioX = 0;
  let inicioY = 0;
  let deslizando = false;
  texto.addEventListener('pointerdown', (e) => {
    deslizando = false;
    if (e.pointerType === 'mouse' || !e.isPrimary || leitorCelular()) return;
    const alvo = e.target as Element;
    // tabelas largas rolam para o lado com o dedo: o gesto é delas
    const tabela = alvo.closest<HTMLElement>('.tabela');
    if (tabela && tabela.scrollWidth > tabela.clientWidth + 1) return;
    deslizando = true;
    inicioX = e.clientX;
    inicioY = e.clientY;
  });
  texto.addEventListener('pointercancel', () => (deslizando = false));
  texto.addEventListener('pointerup', (e) => {
    if (!deslizando) return;
    deslizando = false;
    if (getSelection()?.toString()) return; // selecionando texto
    const dx = e.clientX - inicioX;
    const dy = e.clientY - inicioY;
    if (Math.abs(dx) < LIMIAR_DESLIZE || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    if (dx < 0) avancar();
    else voltar();
  });

  // Celular: a página acompanha o dedo; toque nas bordas vira, no centro mostra as barras
  type Gesto = {
    id: number;
    x0: number;
    y0: number;
    t0: number;
    modo: 'toque' | 'arraste' | 'outro';
    base: number;
    interativo: boolean;
    deslocamento: number;
    fechouBalao: boolean;
    amostras: { x: number; t: number }[];
  };
  let gesto: Gesto | null = null;
  // O balão de um termo fecha no pointerdown (balao.ts): anota antes, para o toque não fazer mais nada
  let balaoAberto = false;
  document.addEventListener(
    'pointerdown',
    () => (balaoAberto = !!document.querySelector('[data-balao-glossario]')),
    { capture: true, signal },
  );

  /** Arraste além do que existe (antes da capa, depois do fim): a página resiste. */
  function resistencia(dx: number) {
    const semDestino = (dx > 0 && atual === 0 && !anterior) || (dx < 0 && atual >= totalViradas() - 1 && !proxima);
    return semDestino ? dx * 0.25 : dx;
  }

  cancelarArraste = () => {
    if (!gesto) return;
    gesto = null;
    delete faixa.dataset.arrastando;
  };

  livro.addEventListener('pointerdown', (e) => {
    if (!leitorCelular() || e.pointerType === 'mouse' || !e.isPrimary) return;
    const alvo = e.target as Element;
    if (!texto.contains(alvo) && !alvo.closest('.livro__cabeca, .livro__num') && alvo !== livro) return;
    const tabela = alvo.closest<HTMLElement>('.tabela');
    if (tabela && tabela.scrollWidth > tabela.clientWidth + 1) return;
    gesto = {
      id: e.pointerId,
      x0: e.clientX,
      y0: e.clientY,
      t0: e.timeStamp,
      modo: 'toque',
      base: posicaoDa(atual),
      interativo: !!alvo.closest(INTERATIVOS),
      deslocamento: 0,
      fechouBalao: balaoAberto,
      amostras: [{ x: e.clientX, t: e.timeStamp }],
    };
  });

  livro.addEventListener(
    'pointermove',
    (e) => {
      const g = gesto;
      if (!g || e.pointerId !== g.id || g.modo === 'outro') return;
      const dx = e.clientX - g.x0;
      const dy = e.clientY - g.y0;
      if (g.modo === 'toque') {
        if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
        if (Math.abs(dx) <= Math.abs(dy) || getSelection()?.toString()) {
          g.modo = 'outro';
          return;
        }
        g.modo = 'arraste';
        folheador.terminar();
        // uma virada ainda deslizando: o dedo pega a faixa de onde ela está
        if (faixa.getAnimations().length) {
          const m = new DOMMatrixReadOnly(getComputedStyle(faixa).transform);
          pararDeslize();
          g.base = m.m41;
        }
        faixa.dataset.arrastando = '';
        g.x0 = e.clientX; // começa a acompanhar daqui, sem pulo
      }
      e.preventDefault();
      const d = resistencia(e.clientX - g.x0);
      g.deslocamento = d;
      g.amostras.push({ x: e.clientX, t: e.timeStamp });
      if (g.amostras.length > 6) g.amostras.shift();
      if (!SEM_ANIMACAO.matches) faixa.style.transform = `translate3d(${g.base + d}px, 0, 0)`;
    },
    { passive: false },
  );

  const fimDoGesto = (e: PointerEvent) => {
    const g = gesto;
    if (!g || e.pointerId !== g.id) return;
    gesto = null;
    delete faixa.dataset.arrastando;

    // deslize tão rápido que não houve pointermove: conta como arraste
    const dx = e.clientX - g.x0;
    if (g.modo === 'toque' && e.type === 'pointerup' && Math.abs(dx) >= 10 && Math.abs(dx) > Math.abs(e.clientY - g.y0)) {
      g.modo = 'arraste';
    }
    if (g.modo === 'arraste') {
      const d = e.type === 'pointerup' ? resistencia(dx) : g.deslocamento;
      g.amostras.push({ x: e.clientX, t: e.timeStamp });
      const origem = g.base + d;
      if (e.type === 'pointercancel') return void deslizar(origem, posicaoDa(atual));
      // velocidade no fim do gesto (últimos 100 ms): um arraste lento que termina num peteleco conta
      const b = g.amostras[g.amostras.length - 1];
      const a = g.amostras.find((x) => x.t >= b.t - 100) ?? g.amostras[0];
      // eventos no mesmo instante (gesto muito rápido): conta pelo menos um quadro de tela
      const velocidade = (b.x - a.x) / Math.max(16, b.t - a.t);
      const longe = Math.abs(d) > largura * ARRASTE_VIRA;
      const rapido = Math.abs(velocidade) > GESTO_RAPIDO && Math.sign(velocidade) === Math.sign(d) && Math.abs(d) > 20;
      const temDestino = d < 0 ? atual < totalViradas() - 1 || !!proxima : atual > 0 || !!anterior;
      const inicio = SEM_ANIMACAO.matches ? undefined : origem;
      if ((longe || rapido) && temDestino) {
        if (d < 0) avancar(inicio);
        else voltar(inicio);
      } else {
        deslizar(origem, posicaoDa(atual));
      }
      return;
    }

    if (g.modo !== 'toque' || e.type === 'pointercancel' || g.interativo) return;
    if (e.timeStamp - g.t0 > 600 || getSelection()?.toString()) return;
    if (g.fechouBalao) return; // o toque só fechou o balão de um termo
    const r = livro.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    if (x < BORDA_TOQUE) voltar();
    else if (x > 1 - BORDA_TOQUE) avancar();
    else barras.alternar();
  };
  // O arraste é da página: o navegador não rola, não puxa para atualizar e não
  // usa o gesto de voltar no histórico (deslizar para a direita)
  livro.addEventListener(
    'touchmove',
    (e) => {
      if (gesto?.modo === 'arraste' && e.cancelable) e.preventDefault();
    },
    { passive: false },
  );
  livro.addEventListener('pointerup', fimDoGesto);
  livro.addEventListener('pointercancel', fimDoGesto);

  // Recalcula quando a área muda de tamanho (janela, giro do aparelho, barra do Safari)
  let agendado = 0;
  const observador = new ResizeObserver(() => {
    cancelAnimationFrame(agendado);
    agendado = requestAnimationFrame(() => {
      const anterior = medidasFeitas;
      const lendo = caractereAtual(); // antes de medir: a medida nova muda as colunas
      if (!medir() || !anterior) return;
      paginarTudo({ caractere: lendo });
    });
  });
  signal.addEventListener('abort', () => observador.disconnect());
  window.addEventListener('hashchange', () => irParaHash(true), { signal });

  // Primeira diagramação: espera as fontes (a medida das linhas depende delas).
  // Os pesos são pedidos explicitamente: o negrito só seria baixado quando
  // aparecesse na tela, e as linhas cresceriam depois de paginar.
  let comecou = false;
  const comecar = () => {
    if (signal.aborted || comecou) return;
    comecou = true;
    paginarTudo();
    irParaHash(false);
    // Celular: abrir a seção onde parou volta para a mesma página
    if (!hashInicial && leitorCelular()) voltarParaOndeParou();
    podeGravar = true;
    if (livro.dataset.parte) gravarPosicao(location.pathname, caractereAtual());
    observador.observe(texto);
    // Celular voltando para onde parou: direto na página, sem a animação da capa
    if (hashInicial === CONTINUAR && leitorCelular()) descartarAberturaDaCapa();
    abrirCapaSePedido(livro);
    // Fonte que chegar depois (rede lenta): repagina no mesmo trecho
    document.fonts?.addEventListener(
      'loadingdone',
      () => {
        if (!signal.aborted) paginarTudo({ caractere: caractereAtual() });
      },
      { signal },
    );
  };
  carregarFontes().then(comecar, comecar);

  // Deixa a página anterior e a seguinte já baixadas: a virada não espera a rede
  [anterior, proxima].forEach((href) => href && prefetch(href.split('#')[0]));
}
