/**
 * O leitor em forma de livro.
 *
 * Modo "paginado" (seções, sumário, glossário...): o conteúdo é distribuído em
 * páginas de verdade (paginador.ts) com a altura medida da área de leitura.
 * Computador (1024 px ou mais): duas páginas lado a lado. Celular e tablet: uma.
 *
 * Modo "rolagem" (Quiz e Exercícios): a mesma moldura, mas a área de conteúdo
 * rola na vertical; as setas levam à página anterior e à seguinte do livro.
 */
import { prefetch } from 'astro:prefetch';
import { navigate } from 'astro:transitions/client';
import { criarFolheador } from './folhear';
import { juntar, numerarListas, paginar } from './paginador';
import { abrirCapaSePedido } from './capa';

const COMPUTADOR = window.matchMedia('(min-width: 64rem)');
const SEM_ANIMACAO = window.matchMedia('(prefers-reduced-motion: reduce)');
export const ULTIMA_PAGINA = '#ultima-pagina';
export const CONTINUAR = '#continuar';
const CHAVE_POSICAO = 'ipv6:posicao';
const LIMIAR_DESLIZE = 50; // px na horizontal para virar a página com o dedo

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
  const cabecalho = document.querySelector<HTMLElement>('.cabecalho')?.getBoundingClientRect().height ?? 56;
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

  function mostrarVirada() {
    faixa.style.transform = `translate3d(${-atual * colunas * (largura + vao)}px, 0, 0)`;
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

  /** Vai para uma virada; com `folhear`, anima a folha girando na lombada. */
  function irPara(indice: number, folhear = true, paginaRegua?: number) {
    const de = atual;
    atual = Math.min(Math.max(indice, 0), totalViradas() - 1);
    if (atual !== de) document.dispatchEvent(new CustomEvent('livro:virada'));
    if (folhear && atual !== de && !SEM_ANIMACAO.matches) folheador.virar(de, atual, mostrarVirada);
    else {
      folheador.terminar();
      mostrarVirada();
    }
    atualizarInterface(paginaRegua);
    if (livro!.dataset.parte) gravarPosicao(location.pathname, caractereAtual());
  }

  /** Troca de página do site virando a folha. */
  function navegarFolheando(href: string, sentidoPadrao: 1 | -1 = 1) {
    const i = indiceDe(href);
    const distancia = i < 0 ? 0 : i - indiceAtual;
    const sentido: 1 | -1 = distancia === 0 ? sentidoPadrao : distancia > 0 ? 1 : -1;
    if (SEM_ANIMACAO.matches) return irParaPaginaDoSite(href);
    const folhas = Math.min(4, Math.max(1, Math.ceil(Math.abs(distancia) / 6)));
    const virada = folheador.virarParaBranco(sentido, atual, folhas);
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

  const avancar = () => (atual < totalViradas() - 1 ? irPara(atual + 1) : proxima && navegarFolheando(proxima, 1));
  const voltar = () => (atual > 0 ? irPara(atual - 1) : anterior && navegarFolheando(anterior + ULTIMA_PAGINA, -1));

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

  function irParaHash(suave: boolean) {
    const hash = decodeURIComponent(location.hash);
    if (hash === ULTIMA_PAGINA) return irPara(totalViradas() - 1, false);
    if (hash === CONTINUAR) {
      const salvo = lerPosicao();
      history.replaceState(history.state, '', location.pathname);
      if (salvo?.caminho === location.pathname) irPara(Math.floor(paginaDoCaractere(salvo.caractere) / colunas), false);
      return;
    }
    const alvo = hash.length > 1 ? document.getElementById(hash.slice(1)) : null;
    if (alvo && texto!.contains(alvo)) irPara(Math.floor(paginaDe(alvo) / colunas), suave);
  }

  // Botões e régua
  btnAnt.addEventListener('click', voltar);
  btnProx.addEventListener('click', avancar);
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

  // Deslizar o dedo para os lados (celular e tablet)
  let inicioX = 0;
  let inicioY = 0;
  let deslizando = false;
  texto.addEventListener('pointerdown', (e) => {
    deslizando = false;
    if (e.pointerType === 'mouse' || !e.isPrimary) return;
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
    observador.observe(texto);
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
