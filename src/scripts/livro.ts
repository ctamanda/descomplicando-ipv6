/**
 * O leitor do manual.
 *
 * Modo "paginado" (seções, sumário, glossário...):
 *  - computador (1024 px ou mais): duas páginas lado a lado, como um livro aberto;
 *  - tablet (768 a 1023 px): uma página por vez;
 *  - celular (menos de 768 px): leitura corrida, com rolagem vertical, uma seção
 *    por vez (modo "corrido"), com cabeçalho e barra inferior sempre à vista.
 *  As páginas são calculadas por paginador.ts com a altura medida da área de leitura.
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
/** Celular: leitura corrida (mesmo critério de livro.css). */
const CELULAR = window.matchMedia('(max-width: 47.99rem)');
const SEM_ANIMACAO = window.matchMedia('(prefers-reduced-motion: reduce)');
export const ULTIMA_PAGINA = '#ultima-pagina';
export const CONTINUAR = '#continuar';
const CHAVE_POSICAO = 'ipv6:posicao';
const CHAVE_ROLAGEM = 'ipv6:rolagem';
const LIMIAR_DESLIZE = 50; // px na horizontal para virar a página com o dedo (tablet)
const DESLIZE_MS = 250;
/** Blocos que surgem com um fade ao entrar na tela, na leitura corrida. */
const SURGEM = '.bloco, .figura, figure, .tabela, pre';

type Salvo<T> = { caminho: string } & T;
function ler<T>(chave: string): Salvo<T> | null {
  try {
    return JSON.parse(localStorage.getItem(chave) ?? 'null');
  } catch {
    return null;
  }
}
function gravar(chave: string, valor: object) {
  try {
    localStorage.setItem(chave, JSON.stringify(valor));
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

  const statusParte = controles.querySelector<HTMLElement>('[data-status-parte]')!;
  const statusPaginas = controles.querySelector<HTMLElement>('[data-status-paginas]')!;
  const btnAnt = controles.querySelector<HTMLButtonElement>('[data-virar="anterior"]')!;
  const btnProx = controles.querySelector<HTMLButtonElement>('[data-virar="proxima"]')!;
  const barraProgresso = livro.querySelector<HTMLElement>('[data-progresso]');
  const { anterior, anteriorTitulo, proxima, proximaTitulo } = livro.dataset;

  statusParte.hidden = !livro.dataset.parte;

  // Ordem das páginas do livro (capa primeiro), para saber para que lado virar
  const ordem: string[] = JSON.parse(document.getElementById('ordem-livro')?.textContent ?? '[]');
  const indiceAtual = Number(livro.dataset.indice ?? 0);
  const indiceDe = (href: string) => ordem.indexOf(new URL(href, location.href).pathname);

  const ciclo = new AbortController();
  const { signal } = ciclo;
  document.addEventListener('astro:before-swap', () => ciclo.abort(), { once: true });
  // Lidos antes de diagramar: a primeira diagramação já grava a página 1
  const posicaoSalva = ler<{ caractere: number }>(CHAVE_POSICAO);
  const rolagemSalva = ler<{ y: number }>(CHAVE_ROLAGEM);
  const hashInicial = decodeURIComponent(location.hash);

  /** Linha de progresso (0 a 1) no alto da moldura. */
  function progresso(fracao: number) {
    barraProgresso?.style.setProperty('--fracao', String(Math.min(1, Math.max(0, fracao))));
  }

  // Links para outras páginas do livro (sumário, abas, Anterior/Próxima)
  let navegando = false;
  function irParaPaginaDoSite(href: string) {
    if (navegando) return;
    navegando = true;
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

  numerarListas(texto);
  // No modo paginado, o conteúdo sai do texto para `fonte` (fora da tela) e as
  // páginas ficam numa faixa; no modo corrido, ele fica no texto, em fluxo normal.
  const fonte = document.createElement('div');
  const faixa = document.createElement('div');
  faixa.className = 'livro__faixa';

  let corrido = false;
  let paginado = false;
  let colunas = 1;
  let largura = 0; // de uma página, px
  let altura = 0;
  let vao = 0;
  let paginas: HTMLElement[] = [];
  let atual = 0; // índice da virada (par de páginas no computador)
  let medidasFeitas = '';
  const estadoDetalhes = new WeakMap<HTMLDetailsElement, boolean>();
  // A posição só é gravada depois de o leitor chegar onde a pessoa parou
  let podeGravar = false;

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

  /** Volta ao modo de fluxo normal se a paginação falhar: nunca deixar o leitor em branco. */
  function desistirDePaginar(erro: unknown) {
    console.error('Falha ao paginar; a página segue com rolagem.', erro);
    juntar(fonte, faixa);
    faixa.remove();
    texto!.append(...fonte.childNodes);
    paginado = false;
    livro!.dataset.modo = 'rolagem';
    livro!.dataset.pronto = 'true';
    controles!.querySelectorAll<HTMLElement>('[data-so-paginado]').forEach((el) => (el.hidden = true));
    observador.disconnect();
  }

  /** (Re)distribui o conteúdo em páginas, mantendo a posição de leitura. */
  function paginarTudo(manter: { caractere?: number; elemento?: Element; pagina?: number } = {}) {
    if (!paginado) return;
    folheador.terminar();
    juntar(fonte, faixa);
    medir();
    faixa.style.gap = `${vao}px`;
    try {
      paginas = paginar(fonte, faixa, { largura, altura });
    } catch (erro) {
      desistirDePaginar(erro);
      return;
    }
    paginas.forEach((p, i) => {
      p.dataset.pagina = String(i + 1);
      p.setAttribute('aria-label', `Página ${i + 1} de ${paginas.length}`);
    });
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

  /** Tablet (uma página): a faixa desliza de uma página para a outra, sem página em branco. */
  function deslizar(de: number, para: number) {
    pararDeslize();
    faixa.style.transform = `translate3d(${para}px, 0, 0)`;
    if (SEM_ANIMACAO.matches || de === para) return;
    faixa.animate([{ transform: `translate3d(${de}px, 0, 0)` }, { transform: `translate3d(${para}px, 0, 0)` }], {
      duration: DESLIZE_MS,
      easing: 'cubic-bezier(0.3, 0.1, 0.3, 1)',
    });
  }

  function mostrarVirada() {
    faixa.style.transform = `translate3d(${posicaoDa(atual)}px, 0, 0)`;
    paginas.forEach((p, i) => {
      const visivel = Math.floor(i / colunas) === atual;
      p.inert = !visivel;
      p.toggleAttribute('data-visivel', visivel);
    });
  }

  function atualizarInterface() {
    const primeira = atual * colunas + 1;
    const ultima = Math.min(primeira + colunas - 1, paginas.length);
    statusPaginas.textContent = `pág. ${primeira} de ${paginas.length}`;
    numEsq.textContent = String(primeira);
    numDir.textContent = colunas === 2 ? (ultima > primeira ? String(ultima) : '') : String(primeira);
    progresso(paginas.length ? ultima / paginas.length : 0);

    const noInicio = atual === 0;
    const noFim = atual >= totalViradas() - 1;
    livro!.classList.toggle('livro--abertura', noInicio);
    btnAnt.setAttribute('aria-label', noInicio ? `Voltar: ${anteriorTitulo}` : 'Página anterior');
    btnProx.setAttribute('aria-label', noFim ? `Seguir: ${proximaTitulo}` : 'Próxima página');
    btnAnt.dataset.borda = String(noInicio);
    btnProx.dataset.borda = String(noFim);
  }

  /** Vai para uma virada; com `folhear`, anima a folha girando (duas páginas) ou deslizando (uma). */
  function irPara(indice: number, folhear = true) {
    const de = atual;
    atual = Math.min(Math.max(indice, 0), totalViradas() - 1);
    if (atual !== de) document.dispatchEvent(new CustomEvent('livro:virada'));
    if (folhear && atual !== de && !SEM_ANIMACAO.matches && colunas === 2) {
      pararDeslize();
      folheador.virar(de, atual, mostrarVirada);
    } else if (folhear && atual !== de && colunas === 1) {
      folheador.terminar();
      const inicio = posicaoDa(de);
      mostrarVirada();
      deslizar(inicio, posicaoDa(atual));
    } else {
      folheador.terminar();
      pararDeslize();
      mostrarVirada();
    }
    atualizarInterface();
    if (podeGravar && livro!.dataset.parte) gravar(CHAVE_POSICAO, { caminho: location.pathname, caractere: caractereAtual() });
  }

  /**
   * Troca de página do site. A página nova entra deslizando para o lado, com uma
   * sombra leve (base.css, data-deslize): nunca aparece página em branco.
   */
  function navegarPara(href: string, sentidoPadrao: 1 | -1 = 1) {
    if (navegando) return;
    const i = indiceDe(href);
    const distancia = i < 0 ? 0 : i - indiceAtual;
    const sentido: 1 | -1 = distancia === 0 ? sentidoPadrao : distancia > 0 ? 1 : -1;
    document.dispatchEvent(new CustomEvent('livro:virada'));
    if (!corrido && !SEM_ANIMACAO.matches) {
      document.addEventListener(
        'astro:before-swap',
        (e) => {
          e.newDocument.documentElement.dataset.deslize = sentido > 0 ? 'avancar' : 'voltar';
          const tirar = () => delete document.documentElement.dataset.deslize;
          if (e.viewTransition) e.viewTransition.finished.then(tirar, tirar);
          else tirar();
        },
        { once: true },
      );
    }
    irParaPaginaDoSite(href);
  }

  const avancar = () => {
    if (corrido) return proxima && navegarPara(proxima, 1);
    if (atual < totalViradas() - 1) irPara(atual + 1);
    else if (proxima) navegarPara(proxima, 1);
  };
  const voltar = () => {
    if (corrido) return anterior && navegarPara(anterior, -1);
    if (atual > 0) irPara(atual - 1);
    else if (anterior) navegarPara(anterior + ULTIMA_PAGINA, -1);
  };

  livro.addEventListener('click', (e) => {
    const a = (e.target as Element).closest<HTMLAnchorElement>('a[href]');
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (a.target || a.hasAttribute('download') || a.hasAttribute('data-lightbox')) return;
    const destino = new URL(a.href, location.href);
    if (destino.origin !== location.origin) return;
    if (destino.pathname === location.pathname) {
      // âncora na mesma página (letras do glossário, índice): o livro vai até lá
      if (!destino.hash || corrido) return;
      e.preventDefault();
      history.pushState(history.state, '', destino.hash);
      irParaHash(true);
      return;
    }
    if (indiceDe(a.href) < 0) return;
    e.preventDefault();
    navegarPara(a.href);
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
      if (!paginado || !(d instanceof HTMLDetailsElement) || estadoDetalhes.get(d) === d.open) return;
      paginarTudo({ elemento: d.querySelector('summary') ?? d });
    },
    true,
  );

  function voltarParaOndeParou() {
    if (posicaoSalva?.caminho === location.pathname) irPara(Math.floor(paginaDoCaractere(posicaoSalva.caractere) / colunas), false);
  }

  function irParaHash(suave: boolean) {
    if (!paginado) return;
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

  btnAnt.addEventListener('click', () => voltar());
  btnProx.addEventListener('click', () => avancar());

  document.addEventListener(
    'keydown',
    (e) => {
      if (corrido || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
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
    if (!paginado) return;
    const i = paginaDe(e.target as Element);
    if (Math.floor(i / colunas) !== atual) irPara(Math.floor(i / colunas), false);
  });
  // O navegador pode rolar o texto sozinho (busca Ctrl+F, foco): desfaz
  texto.addEventListener('scroll', () => {
    if (paginado && (texto.scrollLeft || texto.scrollTop)) texto.scrollTo(0, 0);
  });

  // Tablet: deslizar o dedo para os lados vira a página ao soltar
  let inicioX = 0;
  let inicioY = 0;
  let deslizando = false;
  texto.addEventListener('pointerdown', (e) => {
    deslizando = false;
    if (!paginado || e.pointerType === 'mouse' || !e.isPrimary) return;
    // tabelas largas rolam para o lado com o dedo: o gesto é delas
    const tabela = (e.target as Element).closest<HTMLElement>('.tabela');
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
      if (!paginado) return;
      const anteriorMedida = medidasFeitas;
      const lendo = caractereAtual(); // antes de medir: a medida nova muda as colunas
      if (!medir() || !anteriorMedida) return;
      paginarTudo({ caractere: lendo });
    });
  });
  signal.addEventListener('abort', () => observador.disconnect());
  window.addEventListener('hashchange', () => irParaHash(true), { signal });

  // ------------------------------------------------------------ modo corrido
  let cicloCorrido: AbortController | null = null;

  /** Primeiro bloco do texto visível na tela (para manter o trecho ao trocar de modo). */
  function primeiroVisivel(): Element | null {
    const topo = document.querySelector('.cabecalho')?.getBoundingClientRect().bottom ?? 0;
    const blocos = texto!.querySelectorAll('p, li, h2, h3, .bloco, figure, .figura, .tabela, pre');
    for (const b of blocos) if (b.getBoundingClientRect().bottom > topo + 4) return b;
    return null;
  }

  function gravarRolagem() {
    if (podeGravar && livro!.dataset.parte) gravar(CHAVE_ROLAGEM, { caminho: location.pathname, y: Math.round(scrollY) });
  }

  function ligarCorrido() {
    cicloCorrido?.abort();
    cicloCorrido = new AbortController();
    const s = cicloCorrido.signal;
    signal.addEventListener('abort', () => cicloCorrido?.abort(), { signal: s });
    const raiz = document.documentElement;
    let pendente = 0;
    let gravacao = 0;
    const aoRolar = () => {
      if (pendente) return;
      pendente = requestAnimationFrame(() => {
        pendente = 0;
        const max = document.documentElement.scrollHeight - innerHeight;
        progresso(max > 0 ? scrollY / max : 1);
        raiz.toggleAttribute('data-rolou', scrollY > 4);
      });
      clearTimeout(gravacao);
      gravacao = window.setTimeout(gravarRolagem, 250);
    };
    window.addEventListener('scroll', aoRolar, { passive: true, signal: s });
    window.addEventListener('resize', aoRolar, { passive: true, signal: s });
    s.addEventListener('abort', () => {
      cancelAnimationFrame(pendente);
      clearTimeout(gravacao);
      raiz.removeAttribute('data-rolou');
    });
    aoRolar();

    // Blocos e figuras surgem com um fade ao entrar na tela, uma vez só
    if (!SEM_ANIMACAO.matches && 'IntersectionObserver' in window) {
      const vistos = new IntersectionObserver(
        (entradas) => {
          for (const en of entradas) {
            if (!en.isIntersecting) continue;
            en.target.classList.add('surgiu');
            vistos.unobserve(en.target);
          }
        },
        { rootMargin: '0px 0px -5% 0px' },
      );
      const abaixo = innerHeight;
      texto!.querySelectorAll<HTMLElement>(SURGEM).forEach((el) => {
        if (el.parentElement?.closest(SURGEM)) return;
        if (el.getBoundingClientRect().top < abaixo) return; // já está na tela: sem atraso
        el.classList.add('surgir');
        vistos.observe(el);
      });
      s.addEventListener('abort', () => {
        vistos.disconnect();
        texto!.querySelectorAll('.surgir').forEach((el) => el.classList.remove('surgir', 'surgiu'));
      });
    }
  }

  /** Celular: o texto volta ao fluxo normal e a página rola na vertical. */
  function entrarCorrido() {
    const manter = paginado ? paginas[atual * colunas]?.firstElementChild : null;
    if (paginado) {
      folheador.terminar();
      pararDeslize();
      juntar(fonte, faixa);
      faixa.remove();
      texto!.append(...fonte.childNodes);
      paginas = [];
      paginado = false;
    }
    corrido = true;
    livro!.dataset.corrido = '';
    livro!.dataset.pronto = 'true';
    controles!.querySelectorAll<HTMLElement>('[data-so-paginado]').forEach((el) => (el.hidden = true));
    btnAnt.setAttribute('aria-label', `Anterior: ${anteriorTitulo}`);
    btnProx.setAttribute('aria-label', `Próxima: ${proximaTitulo}`);
    btnAnt.dataset.borda = btnProx.dataset.borda = 'true';
    if (manter) requestAnimationFrame(() => manter.scrollIntoView({ block: 'start' }));
    ligarCorrido();
  }

  /** Computador e tablet: o conteúdo é distribuído em páginas. */
  function entrarPaginado(manter: { elemento?: Element } = {}) {
    cicloCorrido?.abort();
    cicloCorrido = null;
    corrido = false;
    delete livro!.dataset.corrido;
    controles!.querySelectorAll<HTMLElement>('[data-so-paginado]').forEach((el) => (el.hidden = false));
    while (texto!.firstChild) fonte.append(texto!.firstChild);
    texto!.append(faixa);
    paginado = true;
    medidasFeitas = '';
    paginarTudo(manter);
    observador.observe(texto!);
  }

  // Girou o aparelho ou mudou a janela de celular para tablet (ou o contrário)
  CELULAR.addEventListener(
    'change',
    () => {
      if (CELULAR.matches && !corrido) entrarCorrido();
      else if (!CELULAR.matches && corrido) entrarPaginado({ elemento: primeiroVisivel() ?? undefined });
    },
    { signal },
  );

  // Primeira diagramação. No livro, espera as fontes (a medida das linhas
  // depende delas); os pesos são pedidos explicitamente, porque o negrito só
  // seria baixado quando aparecesse na tela, e as linhas cresceriam depois.
  let comecou = false;
  const comecar = () => {
    if (signal.aborted || comecou) return;
    comecou = true;
    if (CELULAR.matches) {
      entrarCorrido();
      // abrir a seção onde parou volta ao mesmo ponto da rolagem
      const restaurar = hashInicial === CONTINUAR || !hashInicial;
      if (hashInicial === CONTINUAR) history.replaceState(history.state, '', location.pathname);
      if (restaurar && rolagemSalva?.caminho === location.pathname) {
        const y = rolagemSalva.y;
        const irAte = () => !signal.aborted && scrollTo(0, y);
        carregarFontes().then(irAte);
        // navegando pelo site, o roteador leva a página ao topo depois da troca: volta de novo
        document.addEventListener('astro:page-load', () => requestAnimationFrame(irAte), { once: true, signal });
      } else if (hashInicial === ULTIMA_PAGINA) {
        history.replaceState(history.state, '', location.pathname);
      }
      // grava só quando a pessoa rolar (gravar agora apagaria a posição antes de voltar a ela)
      podeGravar = true;
      abrirCapaSePedido(livro);
      return;
    }
    carregarFontes().then(() => {
      if (signal.aborted) return;
      entrarPaginado();
      irParaHash(false);
      podeGravar = true;
      if (livro.dataset.parte) gravar(CHAVE_POSICAO, { caminho: location.pathname, caractere: caractereAtual() });
      abrirCapaSePedido(livro);
    });
  };
  comecar();

  // Fonte que chegar depois (rede lenta): repagina no mesmo trecho
  document.fonts?.addEventListener(
    'loadingdone',
    () => {
      if (!signal.aborted && paginado) paginarTudo({ caractere: caractereAtual() });
    },
    { signal },
  );

  // Deixa a página anterior e a seguinte já baixadas: a troca não espera a rede
  [anterior, proxima].forEach((href) => href && prefetch(href.split('#')[0]));
}
