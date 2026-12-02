/**
 * O leitor do manual: o livro inteiro, do Sumário às Referências, como um
 * livro só.
 *
 * Modo "paginado" (computador e tablet):
 *  - computador (1024 px ou mais): duas páginas lado a lado, como um livro aberto;
 *  - tablet (768 a 1023 px): uma página por vez.
 *  Cada página do livro (sumário, aberturas, seções, glossário...) é paginada
 *  por paginador.ts e todas formam uma sequência contínua (sequencia.ts):
 *  numeração do início ao fim, cada parte começando numa página da direita.
 *  Passar de uma seção para outra é a mesma virada de folha de dentro da seção:
 *  sem recarregar, sem fade; cabeçalho, abas e barra inferior ficam parados e
 *  só a folha vira. As páginas vizinhas já ficam baixadas e paginadas, e o
 *  endereço muda com pushState. Sumário, abas e links para longe: um folhear
 *  rápido até a página certa.
 *  As contagens de páginas ficam guardadas no navegador (por build e tamanho
 *  da tela): da segunda vez, o livro abre sem baixar o resto.
 *
 * Modo "corrido" (celular, menos de 768 px): leitura corrida com rolagem
 * vertical, uma página do livro por vez; a seguinte entra no lugar, sem
 * recarregar, com o cabeçalho e a barra parados.
 *
 * Modo "rolagem" (Quiz e Exercícios): páginas à parte, a mesma moldura, a área
 * de conteúdo rola na vertical; as setas levam à página anterior e à seguinte.
 */
import { prefetch } from 'astro:prefetch';
import { navigate } from 'astro:transitions/client';
import { criarFolheador, type Dupla } from './folhear';
import { juntar, numerarListas, paginar } from './paginador';
import { abrirCapaSePedido } from './capa';
import { aplicarMoldura, baixar, caminho, criarConteudo, extrair, guardarAtual, type DadosEntrada, type Indice } from './entradas';
import { casasDaVirada, donoDaVirada, montarSequencia, numeroDaCasa, primeiraVirada, primeiroNumero, ultimaVirada, viradaDaPagina, type Sequencia } from './sequencia';
import { CHAVES, gravarJson, gravarPosicao, gravarUltimaSecao, lerJson, lerPosicao } from './memoria';
import { iniciarLidas } from './lidas';
import { atualizarSumario, mostrarAtualNaLateral } from './sumario';
import { destacarVerbete, ligarGlossario } from './glossario';
import { fecharNoCelular, fecharNoComputador, ligarFechar } from './fechar';

const COMPUTADOR = window.matchMedia('(min-width: 64rem)');
/** Celular: leitura corrida (mesmo critério de livro.css). */
const CELULAR = window.matchMedia('(max-width: 47.99rem)');
const SEM_ANIMACAO = window.matchMedia('(prefers-reduced-motion: reduce)');
export const ULTIMA_PAGINA = '#ultima-pagina';
export const CONTINUAR = '#continuar';
const CHAVE_CONTAGENS = 'ipv6:contagens';
const LIMIAR_DESLIZE = 50; // px na horizontal para virar a página com o dedo (tablet)
const DESLIZE_MS = 250;
const CURVA_DESLIZE = 'cubic-bezier(0.3, 0.1, 0.3, 1)';
/** Blocos que surgem com um fade ao entrar na tela, na leitura corrida. */
const SURGEM = '.bloco, .figura, figure, .tabela, pre';

type Contagens = { versao: string; medida: string; n: Record<string, number> };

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
  // Todas as variantes declaradas (pesos e itálicos): uma que só carregasse ao
  // aparecer pela primeira vez mudaria a medida das linhas e a numeração do livro
  fontes ??= Promise.race([
    Promise.all([
      ...['400 1em Manrope', '600 1em Manrope', '700 1em Manrope', '600 1em Fraunces'].map((f) => document.fonts.load(f)),
      ...[...document.fonts].map((f) => f.load().catch(() => {})),
    ]).then(() => document.fonts.ready),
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

/** Uma página do livro no leitor. */
type Entrada = Indice & {
  i: number;
  dados: DadosEntrada | null;
  /** o conteúdo, fora das páginas (fluxo normal) */
  fonte: HTMLElement | null;
  /** as páginas desta entrada */
  faixa: HTMLElement | null;
  paginas: HTMLElement[];
  /** medida (colunas, largura, altura) com que foi paginada */
  medida: string;
  /** conteúdo ainda como veio do site (sem busca, gabaritos fechados): a contagem vale para guardar */
  original: boolean;
  carga: Promise<void> | null;
};

/** Para onde ir: uma virada da sequência ou uma página de uma entrada. */
type Alvo =
  | { virada: number }
  | { entrada: number; pagina?: number | 'fim'; elemento?: string; caractere?: number };

type Historia = 'push' | 'replace' | 'nenhuma';

/**
 * Trabalho de fundo (contar páginas, preparar as vizinhas): espera a abertura
 * da capa terminar e um momento livre, para não engasgar nenhuma animação.
 */
function quandoLivre(fn: () => void) {
  const raiz = document.documentElement;
  const ocioso = () => {
    const ric = (window as unknown as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    if (ric) ric(fn, { timeout: 1200 });
    else window.setTimeout(fn, 60);
  };
  if (!raiz.hasAttribute('data-abrindo-capa')) return ocioso();
  const obs = new MutationObserver(() => {
    if (raiz.hasAttribute('data-abrindo-capa')) return;
    obs.disconnect();
    window.setTimeout(ocioso, 250); // depois do fade cruzado
  });
  obs.observe(raiz, { attributes: true, attributeFilter: ['data-abrindo-capa'] });
}

export function iniciarLivro() {
  ligarAltura();
  ajustarAltura();
  ligarGlossario();
  const livro = document.querySelector<HTMLElement>('[data-livro]');
  const texto = livro?.querySelector<HTMLElement>('[data-texto]');
  const controles = document.querySelector<HTMLElement>('[data-controles]');
  if (!livro || !texto || !controles || livro.dataset.iniciado) return;
  livro.dataset.iniciado = 'true';

  const btnAnt = controles.querySelector<HTMLButtonElement>('[data-virar="anterior"]')!;
  const btnProx = controles.querySelector<HTMLButtonElement>('[data-virar="proxima"]')!;
  const barraProgresso = livro.querySelector<HTMLElement>('[data-progresso]');
  const numEsq = livro.querySelector<HTMLElement>('[data-num-esq]')!;
  const numDir = livro.querySelector<HTMLElement>('[data-num-dir]')!;
  const cabecaEsq = livro.querySelector<HTMLElement>('.livro__cabeca--esq')!;
  const cabecaDir = livro.querySelector<HTMLElement>('.livro__cabeca--dir')!;
  const statusPaginas = () => controles.querySelector<HTMLElement>('[data-status-paginas]');
  const statusParte = () => controles.querySelector<HTMLElement>('[data-status-parte]');
  statusParte()!.hidden = !livro.dataset.parte;

  const ciclo = new AbortController();
  const { signal } = ciclo;
  document.addEventListener('astro:before-swap', () => ciclo.abort(), { once: true });
  const hashInicial = decodeURIComponent(location.hash);
  const versao = livro.dataset.versao ?? '';

  /** Linha de progresso (0 a 1) no alto da moldura. */
  function progresso(fracao: number) {
    barraProgresso?.style.setProperty('--fracao', String(Math.min(1, Math.max(0, fracao))));
  }

  // Ordem do livro (Livro.astro). A página aberta é guardada antes de o leitor mexer nela.
  const indice: Indice[] = JSON.parse(document.getElementById('livro-entradas')?.textContent ?? '[]');
  const aqui = extrair(document, location.pathname);
  if (aqui) guardarAtual(aqui);
  const entradas: Entrada[] = indice.map((x, i) => ({ ...x, i, dados: null, fonte: null, faixa: null, paginas: [], medida: '', original: true, carga: null }));
  const indiceDe = (href: string) => entradas.findIndex((e) => caminho(e.href) === caminho(href));
  let dono = indiceDe(location.pathname);

  // Página fora do livro ou do Quiz/Exercícios: só as setas
  let navegando = false;
  let corrido = false;
  /** Sai do leitor para outra página do site (Exercícios, Quiz, capa), deslizando para o lado. */
  function sairPara(href: string, sentido: 1 | -1) {
    if (navegando) return;
    navegando = true;
    document.dispatchEvent(new CustomEvent('livro:virada'));
    // para a página inicial: o livro fecha e volta para a capa (scripts/fechar.ts)
    if (caminho(href) === inicio) {
      if (COMPUTADOR.matches) fecharNoComputador(livro!, inicio, livro!.dataset.modo === 'paginado' && !livro!.hasAttribute('data-corrido'));
      else fecharNoCelular(livro!);
      return;
    }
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
    navigate(href);
  }

  // Links para a página inicial (logo, sumário, menu): o livro fecha em vez de pular
  const inicio = ligarFechar(livro, signal, (href) => sairPara(href, 1));

  // ---------------------------------------------------------------- rolagem
  if (livro.dataset.modo === 'rolagem' || dono < 0) {
    const { anterior, anteriorTitulo, proxima, proximaTitulo } = livro.dataset;
    livro.dataset.pronto = 'true';
    controles.querySelectorAll<HTMLElement>('[data-so-paginado]').forEach((el) => (el.hidden = true));
    btnAnt.setAttribute('aria-label', `Anterior: ${anteriorTitulo}`);
    btnProx.setAttribute('aria-label', `Próxima: ${proximaTitulo}`);
    btnAnt.addEventListener('click', () => anterior && sairPara(anterior + ULTIMA_PAGINA, -1));
    btnProx.addEventListener('click', () => proxima && sairPara(proxima, 1));
    [anterior, proxima].forEach((href) => href && prefetch(href.split('#')[0]));
    abrirCapaSePedido(livro);
    return;
  }

  // O conteúdo da página aberta sai do texto: o leitor decide onde ele fica
  const primeira = entradas[dono];
  primeira.dados = aqui;
  primeira.fonte = document.createElement('div');
  while (texto.firstChild) primeira.fonte.append(texto.firstChild);
  numerarListas(primeira.fonte);

  /** Baixa (uma vez) o conteúdo de uma entrada. */
  function carregar(e: Entrada): Promise<void> {
    if (e.externa) return Promise.resolve();
    if (e.fonte) return Promise.resolve();
    e.carga ??= baixar(e.href).then((d) => {
      e.dados = d;
      e.fonte = criarConteudo(d);
      numerarListas(e.fonte);
    });
    return e.carga;
  }

  // ------------------------------------------------- moldura da página aberta
  /** A entrada `i` passa a ser a página aberta: título, barra, abas, sumário e endereço. */
  function definirDono(i: number, historia: Historia, hash = '') {
    const e = entradas[i];
    if (!e?.dados) return;
    const mudou = dono !== i;
    dono = i;
    if (mudou) {
      aplicarMoldura(e.dados, livro!, controles!);
      if (corrido) {
        controles!.querySelectorAll<HTMLElement>('[data-so-paginado]').forEach((el) => (el.hidden = true));
      }
      if (/^\d+\.\d+$/.test(e.chave)) gravarUltimaSecao(e.chave);
    }
    const url = e.href + hash;
    if (historia !== 'nenhuma' && location.pathname + location.hash !== url) {
      const estado = { ...(history.state ?? {}), index: (history.state?.index ?? 0) + (historia === 'push' ? 1 : 0), scrollX: 0, scrollY: 0, livro: e.href };
      if (historia === 'push') history.pushState(estado, '', url);
      else history.replaceState(estado, '', url);
    }
    if (mudou) {
      iniciarLidas();
      atualizarSumario();
      mostrarAtualNaLateral();
    }
  }
  // A página aberta já é uma página do livro desde o começo
  if (/^\d+\.\d+$/.test(primeira.chave)) gravarUltimaSecao(primeira.chave);

  // ---------------------------------------------------------------- estado
  let paginado = false;
  let colunas: 1 | 2 = 1;
  let largura = 0; // de uma página, px
  let altura = 0;
  let vao = 0;
  let medida = '';
  let seq: Sequencia = montarSequencia([], 1);
  let atual = 0; // índice da virada
  let mostrada: Dupla = [];
  let podeGravar = false;
  let pedido = 0;
  /** Trecho que a pessoa está lendo: muda quando ela vira a página, não quando o livro é repaginado. */
  let leitura: { entrada: number; caractere: number } | null = null;
  const estadoDetalhes = new WeakMap<HTMLDetailsElement, boolean>();
  const folheador = criarFolheador(livro, texto);
  // As páginas de todas as entradas vivas ficam aqui; só as da virada aparecem
  const vista = document.createElement('div');
  vista.className = 'livro__faixa';

  /** Mede a área de leitura. Devolve true se mudou desde a última paginação. */
  function medir() {
    colunas = COMPUTADOR.matches ? 2 : 1;
    livro!.dataset.colunas = String(colunas);
    const margem = parseFloat(getComputedStyle(livro!).paddingLeft) || 0;
    vao = colunas === 2 ? Math.round(2 * margem) : 0;
    const larguraTexto = Math.floor(texto!.clientWidth);
    largura = colunas === 2 ? Math.floor((larguraTexto - vao) / 2) : larguraTexto;
    altura = Math.floor(texto!.clientHeight);
    const nova = `${colunas}:${largura}:${altura}`;
    const mudou = nova !== medida;
    medida = nova;
    folheador.preparar({ colunas, largura, vao });
    return mudou;
  }

  // Contagens de páginas guardadas (mesmo build, mesma medida)
  function lerContagens(): Record<string, number> {
    const c = lerJson<Contagens>(CHAVE_CONTAGENS);
    return c && c.versao === versao && c.medida === medida && c.n ? c.n : {};
  }
  let guardadas: Record<string, number> = {};
  function guardarContagens() {
    const n: Record<string, number> = { ...guardadas };
    for (const e of entradas) if (e.original && e.medida === medida && !e.externa) n[e.href] = e.paginas.length;
    guardadas = n;
    gravarJson(CHAVE_CONTAGENS, { versao, medida, n } satisfies Contagens);
  }
  const contagemDe = (e: Entrada): number | null => (e.externa ? 0 : e.medida === medida ? e.paginas.length : guardadas[e.href] ?? null);

  /** Pagina uma entrada na medida atual. Devolve true se a quantidade de páginas mudou. */
  function paginarEntrada(e: Entrada): boolean {
    if (!e.fonte) return false;
    const antes = contagemDe(e);
    if (!e.faixa) {
      e.faixa = document.createElement('div');
      e.faixa.className = 'livro__paginas';
      e.faixa.dataset.entrada = e.href;
    }
    const estava = e.faixa.isConnected;
    if (!estava) vista.append(e.faixa);
    juntar(e.fonte, e.faixa);
    e.paginas = paginar(e.fonte, e.faixa, { largura, altura });
    e.medida = medida;
    e.paginas.forEach((p, k) => {
      p.dataset.entrada = e.href;
      p.dataset.k = String(k);
      p.inert = true;
      p.querySelectorAll('details').forEach((d) => estadoDetalhes.set(d, d.open));
    });
    if (!estava) e.faixa.remove();
    if (e.original && guardadas[e.href] !== e.paginas.length) guardarContagens();
    return antes !== e.paginas.length;
  }

  function montar() {
    seq = montarSequencia(
      entradas.map((e) => ({ contagem: contagemDe(e) ?? 0, iniciaParte: e.iniciaParte, externa: e.externa })),
      colunas,
    );
    livro!.dataset.viradas = String(seq.viradas);
  }

  /** Página (elemento) de uma casa da sequência, ou null (em branco, fora do livro, ainda não paginada). */
  function paginaDaCasa(c: number): HTMLElement | null {
    if (c < 0 || c >= seq.casas) return null;
    const i = seq.dono[c];
    if (i < 0) return null;
    const e = entradas[i];
    return e.medida === medida ? e.paginas[seq.pagina[c]] ?? null : null;
  }

  /** Entradas com páginas nas viradas `v` e vizinhas (as vizinhas ficam prontas para virar). */
  function entradasDaVirada(v: number) {
    const lista = new Set<Entrada>();
    for (const c of casasDaVirada(seq, Math.min(Math.max(v, 0), seq.viradas - 1))) if (c >= 0 && seq.dono[c] >= 0) lista.add(entradas[seq.dono[c]]);
    return lista;
  }

  /** Garante as páginas das entradas da virada `v` (baixa e pagina). Devolve true se a sequência mudou. */
  async function garantirVirada(v: number): Promise<boolean> {
    const lista = [...entradasDaVirada(v)].filter((e) => e.medida !== medida);
    if (!lista.length) return false;
    await Promise.all(lista.map(carregar));
    let mudou = false;
    for (const e of lista) if (e.medida !== medida && paginarEntrada(e)) mudou = true;
    if (mudou) montar();
    return mudou;
  }

  /** Caracteres antes da página `k` da entrada (para guardar a posição de leitura). */
  function caractereDa(e: Entrada, k: number) {
    let n = 0;
    for (let j = 0; j < k && j < e.paginas.length; j++) n += e.paginas[j].textContent!.length;
    return n;
  }
  function paginaDoCaractere(e: Entrada, c: number) {
    let n = 0;
    for (let j = 0; j < e.paginas.length; j++) {
      n += e.paginas[j].textContent!.length;
      if (n > c) return j;
    }
    return Math.max(0, e.paginas.length - 1);
  }
  function paginaDoElemento(e: Entrada, id: string) {
    const k = e.paginas.findIndex((p) => p.querySelector(`#${CSS.escape(id)}`));
    return k < 0 ? 0 : k;
  }

  /** Primeira página da entrada dona visível agora (âncora para manter a posição). */
  function ancora(): { entrada: number; caractere: number } {
    for (const c of casasDaVirada(seq, atual)) {
      if (c >= 0 && seq.dono[c] === dono) return { entrada: dono, caractere: caractereDa(entradas[dono], seq.pagina[c]) };
    }
    return { entrada: dono, caractere: 0 };
  }

  /** Resolve o alvo numa virada (com a sequência atual). */
  function resolver(alvo: Alvo): number {
    if ('virada' in alvo) return Math.min(Math.max(alvo.virada, 0), seq.viradas - 1);
    const e = entradas[alvo.entrada];
    const n = contagemDe(e) ?? 1;
    let k = 0;
    if (alvo.pagina === 'fim') k = n - 1;
    else if (typeof alvo.pagina === 'number') k = alvo.pagina;
    else if (alvo.elemento && e.medida === medida) k = paginaDoElemento(e, alvo.elemento);
    else if (alvo.caractere !== undefined && e.medida === medida) k = paginaDoCaractere(e, alvo.caractere);
    return viradaDaPagina(seq, alvo.entrada, Math.min(Math.max(k, 0), Math.max(0, n - 1)));
  }

  // ---------------------------------------------------------------- mostrar
  /** Põe na tela as páginas da virada atual (as outras ficam escondidas ou fora do documento). */
  /** Algum gabarito da entrada abriu ou fechou sem o leitor repaginar (ex.: fora do documento)? */
  const detalhesMudaram = (e: Entrada) => e.paginas.some((p) => [...p.querySelectorAll('details')].some((d) => estadoDetalhes.get(d) !== d.open));

  function mostrar() {
    // antes de mostrar, as entradas da virada estão paginadas com os gabaritos como estão agora
    let mudou = false;
    for (const e of entradasDaVirada(atual)) if (e.medida === medida && detalhesMudaram(e) && paginarEntrada(e)) mudou = true;
    if (mudou) {
      const a = leitura ?? ancora();
      montar();
      atual = resolver({ entrada: a.entrada, caractere: a.caractere });
    }
    const casas = casasDaVirada(seq, atual);
    const vivas = new Set<Entrada>([...entradasDaVirada(atual - 1), ...entradasDaVirada(atual), ...entradasDaVirada(atual + 1)]);
    for (const f of [...vista.children]) if (![...vivas].some((e) => e.faixa === f)) f.remove();
    for (const e of vivas) if (e.faixa && e.medida === medida && !e.faixa.isConnected) vista.append(e.faixa);
    vista.querySelectorAll<HTMLElement>('.pagina[data-visivel]').forEach((p) => {
      p.removeAttribute('data-visivel');
      p.inert = true;
    });
    mostrada = casas.map((c, col) => {
      const p = paginaDaCasa(c);
      if (p) {
        p.style.left = `${col * (largura + vao)}px`;
        p.dataset.pagina = numeroDaCasa(seq, c);
        p.setAttribute('aria-label', `Página ${c + 1}`);
        p.setAttribute('data-visivel', '');
        p.inert = false;
      }
      return p;
    });
    livro!.dataset.virada = String(atual);
    mostrarAvisoDeReferencias(casas);
    // botões "Marcar como lida" e marcadores das listas das páginas que entraram na tela
    iniciarLidas();
  }

  /**
   * Na página em branco logo antes das Referências (quando o Apêndice D acaba
   * numa página da esquerda), um aviso: "Na próxima página: Referências".
   * Não é link: a pessoa vira a página normalmente.
   */
  let aviso: HTMLElement | null = null;
  function mostrarAvisoDeReferencias(casas: number[]) {
    const col = casas.findIndex((c) => {
      if (c < 0 || !seq.brancas.has(c)) return false;
      const proxima = seq.dono[c + 1];
      return proxima >= 0 && entradas[proxima].chave === 'referencias';
    });
    if (col < 0) {
      if (aviso) aviso.hidden = true;
      return;
    }
    if (!aviso) {
      aviso = document.createElement('div');
      aviso.className = 'aviso-proxima';
      aviso.dataset.avisoProxima = '';
      aviso.innerHTML = `<p class="aviso-proxima__rotulo">Na próxima página</p><p class="aviso-proxima__titulo">Referências</p><p class="aviso-proxima__texto">Os livros, artigos e RFCs usados para escrever este manual.</p><span class="aviso-proxima__seta" aria-hidden="true"><svg viewBox="0 0 32 16" width="32" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 8h26M21 2l7 6-7 6"/></svg></span>`;
    }
    if (aviso.parentElement !== texto) texto!.append(aviso);
    Object.assign(aviso.style, { left: `${col * (largura + vao)}px`, width: `${largura}px`, height: `${altura}px` });
    const novo = aviso.hidden || !aviso.isConnected || aviso.dataset.casa !== String(casas[col]);
    aviso.hidden = false;
    aviso.dataset.casa = String(casas[col]);
    // ao chegar nessa página, o aviso aparece com um fade curto
    if (novo) aviso.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, easing: 'ease-out' });
  }

  function atualizarInterface() {
    const casas = casasDaVirada(seq, atual);
    const [esq, dir] = colunas === 2 ? casas : [casas[0], casas[0]];
    numEsq.textContent = numeroDaCasa(seq, esq);
    numDir.textContent = numeroDaCasa(seq, dir);
    // Cabeçalho corrente: o da página de cada lado; não aparece na primeira página de uma entrada
    const cabeca = (c: number, lado: 'esq' | 'dir', el: HTMLElement) => {
      const i = c >= 0 && c < seq.casas ? seq.dono[c] : -1;
      const d = i >= 0 ? entradas[i].dados : null;
      el.hidden = !d || seq.pagina[c] === 0;
      if (d) el.textContent = lado === 'esq' ? d.cabecaEsq : d.cabecaDir;
    };
    if (colunas === 2) cabeca(esq, 'esq', cabecaEsq);
    cabeca(dir, 'dir', cabecaDir);
    const sp = statusPaginas();
    // o total aparece quando todas as páginas do livro estiverem contadas
    if (sp) sp.textContent = completo() ? `pág. ${primeiroNumero(seq, atual)} de ${seq.total}` : `pág. ${primeiroNumero(seq, atual)}`;
    const fracao = seq.viradas > 1 ? atual / (seq.viradas - 1) : 0;
    progresso(fracao);
    // Folhas empilhadas dos dois lados: mais grossas do lado em que há mais páginas
    livro!.style.setProperty('--pilha-esq', `${Math.round(fracao * 10) + 8}px`);
    livro!.style.setProperty('--pilha-dir', `${Math.round((1 - fracao) * 10) + 8}px`);
    const noInicio = atual === 0;
    const noFim = atual >= seq.viradas - 1;
    btnAnt.setAttribute('aria-label', noInicio ? 'Voltar à capa' : 'Página anterior');
    btnProx.setAttribute('aria-label', noFim ? 'Fechar o livro' : 'Próxima página');
    // borda: a próxima seta já sai da página do livro aberta
    btnAnt.dataset.borda = String(atual <= primeiraVirada(seq, dono));
    btnProx.dataset.borda = String(atual >= ultimaVirada(seq, dono, contagemDe(entradas[dono]) ?? 1));
  }

  function gravarAgora() {
    if (!podeGravar || !paginado) return;
    const a = ancora();
    if (entradas[a.entrada]?.dados?.dados.parte) gravarPosicao({ caminho: entradas[a.entrada].href, caractere: a.caractere });
  }

  function pararDeslize() {
    vista.querySelectorAll<HTMLElement>('.pagina').forEach((p) => {
      p.getAnimations().forEach((a) => a.cancel());
      p.removeAttribute('data-saindo');
    });
  }

  /** Tablet (uma página): a página nova entra deslizando e a velha sai, sem página em branco. */
  function deslizar(velha: HTMLElement | null, avancar: boolean) {
    const nova = mostrada[0];
    if (SEM_ANIMACAO.matches || !velha || !nova || velha === nova || !velha.isConnected) return;
    const w = largura + 24;
    velha.setAttribute('data-saindo', '');
    velha.style.left = '0px';
    const opcoes: KeyframeAnimationOptions = { duration: DESLIZE_MS, easing: CURVA_DESLIZE };
    nova.animate([{ transform: `translateX(${avancar ? w : -w}px)` }, { transform: 'none' }], opcoes);
    const saida = velha.animate([{ transform: 'none' }, { transform: `translateX(${avancar ? -w : w}px)` }], opcoes);
    const fim = () => velha.removeAttribute('data-saindo');
    saida.finished.then(fim, fim);
  }

  /**
   * Vai até o alvo. Vizinha: a folha vira; longe (sumário, abas, links): folhear
   * rápido. Baixa e pagina antes o que faltar (normalmente já está pronto).
   */
  async function irPara(alvo: Alvo, opcoes: { folhear?: boolean; historia?: Historia; hash?: string } = {}) {
    const { folhear = true, historia = 'push', hash = '' } = opcoes;
    const meu = ++pedido;
    const antes = mostrada.slice();
    const de = atual;
    // A entrada do alvo precisa estar paginada para achar a página certa
    if (!('virada' in alvo)) {
      const e = entradas[alvo.entrada];
      if (e.medida !== medida) {
        await carregar(e);
        if (meu !== pedido) return;
        if (e.medida !== medida && paginarEntrada(e)) montar();
      }
    }
    // E as das páginas que vão aparecer (uma dupla pode ter duas entradas)
    for (let tentativa = 0; tentativa < 3; tentativa++) {
      if (!(await garantirVirada(resolver(alvo)))) break;
      if (meu !== pedido) return;
    }
    if (meu !== pedido) return;
    let para = resolver(alvo);
    let distancia = Math.abs(para - de);
    // Folhear para longe (abas, sumário): as folhas mostram páginas reais do caminho,
    // no máximo 6; as duplas do meio precisam estar baixadas e paginadas
    let caminho: number[] = [];
    if (folhear && distancia > 1 && !SEM_ANIMACAO.matches) {
      for (let tentativa = 0; tentativa < 3; tentativa++) {
        para = resolver(alvo);
        distancia = Math.abs(para - de);
        const n = Math.min(distancia, 6);
        caminho = Array.from({ length: n }, (_, j) => de + Math.sign(para - de) * Math.round(((j + 1) * distancia) / n));
        let mudou = false;
        for (const v of caminho.slice(0, -1)) if (await garantirVirada(v)) mudou = true;
        if (meu !== pedido) return;
        if (!mudou) break;
      }
    }
    atual = para;
    if (folhear && distancia > 1 && !SEM_ANIMACAO.matches) {
      pararDeslize();
      // nenhuma folha vazia: cada dupla do meio do caminho é uma com as duas páginas
      // prontas (a própria ou a vizinha mais próxima); se nenhuma estiver, ela sai do caminho
      const cheia = (v: number) => v > Math.min(de, para) && v < Math.max(de, para) && casasDaVirada(seq, v).every((c) => paginaDaCasa(c));
      const meio: number[] = [];
      for (const v of caminho.slice(0, -1)) {
        const achada = [0, 1, -1, 2, -2, 3, -3].map((d) => v + d).find((w) => cheia(w) && !meio.includes(w));
        if (achada !== undefined) meio.push(achada);
      }
      meio.sort((a, b) => (para > de ? a - b : b - a));
      const duplas = [antes, ...[...meio, para].map((v) => casasDaVirada(seq, v).map(paginaDaCasa))];
      folheador.folhear(duplas, para > de, mostrar);
    } else if (folhear && distancia > 0 && !SEM_ANIMACAO.matches && colunas === 2) {
      pararDeslize();
      const depois = casasDaVirada(seq, para).map(paginaDaCasa);
      folheador.virar(antes, depois, para > de, mostrar);
    } else if (folhear && distancia === 1 && colunas === 1) {
      folheador.terminar();
      pararDeslize();
      mostrar();
      deslizar(antes[0], para > de);
    } else {
      folheador.terminar();
      pararDeslize();
      mostrar();
    }
    if (distancia > 0) document.dispatchEvent(new CustomEvent('livro:virada'));
    // link direto para uma página do livro (sumário, abas, endereço): ela é a aberta,
    // mesmo dividindo a dupla com outra (abertura da parte ao lado da primeira seção)
    const pedida = 'entrada' in alvo && casasDaVirada(seq, atual).some((c) => c >= 0 && seq.dono[c] === alvo.entrada) ? alvo.entrada : -1;
    definirDono(pedida >= 0 ? pedida : donoDaVirada(seq, atual), historia, hash);
    atualizarInterface();
    leitura = ancora();
    gravarAgora();
    preparadasVizinhas();
  }

  /** Deixa prontas (baixadas e paginadas) as páginas antes e depois da virada atual. */
  function preparadasVizinhas() {
    const v = atual;
    const faltam = [...entradasDaVirada(v - 1), ...entradasDaVirada(v + 1)].filter((e) => e.medida !== medida);
    // a entrada seguinte e a anterior à página aberta também
    for (const i of [dono - 1, dono + 1]) {
      const e = entradas[i];
      if (e && !e.externa && e.medida !== medida) faltam.push(e);
      if (e?.externa) prefetch(e.href);
    }
    if (!faltam.length) return;
    Promise.all(faltam.map(carregar))
      .then(() => {
        if (signal.aborted || !paginado || atual !== v) return;
        const a = ancora();
        let mudou = false;
        for (const e of new Set(faltam)) if (e.medida !== medida && paginarEntrada(e)) mudou = true;
        if (mudou) {
          montar();
          atual = resolver({ entrada: a.entrada, caractere: a.caractere });
          mostrar();
          atualizarInterface();
        } else {
          mostrar();
        }
      })
      .catch(() => {});
  }

  /** Pagina de novo todas as entradas (outra medida de tela, fontes que chegaram). */
  async function repaginarTudo() {
    // o trecho que a pessoa lia (não o da última repaginação: repaginar duas vezes seguidas não anda)
    const a = leitura ?? ancora();
    const meu = ++pedido;
    const todas = entradas.filter((e) => !e.externa);
    const precisam = todas.filter((e) => e.medida !== medida);
    const conhecidas = lerContagens();
    guardadas = conhecidas;
    // com as contagens guardadas, só as entradas por perto precisam ser paginadas agora
    const perto = new Set([entradas[a.entrada], entradas[a.entrada - 1], entradas[a.entrada + 1]].filter((e): e is Entrada => !!e && !e.externa));
    const agora = precisam.filter((e) => perto.has(e) || conhecidas[e.href] === undefined);
    await Promise.all(agora.map(carregar));
    if (meu !== pedido || signal.aborted) return;
    for (const e of agora) paginarEntrada(e);
    montar();
    atual = resolver({ entrada: a.entrada, caractere: a.caractere });
    folheador.terminar();
    pararDeslize();
    mostrar();
    atualizarInterface();
    preparadasVizinhas();
  }

  // ---------------------------------------------------------------- comandos
  const avancar = () => {
    if (corrido) {
      const prox = entradas[dono + 1];
      if (!prox) return sairPara(livro!.dataset.proxima ?? '/', 1);
      return irParaEntrada(dono + 1, '');
    }
    // Fim de uma entrada com Exercícios/Quiz logo depois: vai para lá
    const casas = casasDaVirada(seq, atual).filter((c) => c >= 0 && seq.dono[c] >= 0);
    const ultima = casas.at(-1);
    if (ultima !== undefined) {
      const i = seq.dono[ultima];
      const fimDaEntrada = seq.pagina[ultima] === (contagemDe(entradas[i]) ?? 1) - 1;
      if (fimDaEntrada && entradas[i + 1]?.externa) return sairPara(entradas[i + 1].href, 1);
    }
    if (atual < seq.viradas - 1) irPara({ virada: atual + 1 });
    else sairPara(entradas.at(-1)?.dados?.dados.proxima ?? livro!.dataset.proxima ?? '/', 1);
  };
  const voltar = () => {
    if (corrido) {
      const ant = entradas[dono - 1];
      if (!ant) return sairPara(livro!.dataset.anterior ?? '/', -1);
      return irParaEntrada(dono - 1, ant.externa ? ULTIMA_PAGINA : '');
    }
    const casas = casasDaVirada(seq, atual).filter((c) => c >= 0 && seq.dono[c] >= 0);
    const primeiraCasa = casas[0];
    if (primeiraCasa !== undefined) {
      const i = seq.dono[primeiraCasa];
      if (seq.pagina[primeiraCasa] === 0 && entradas[i - 1]?.externa) return sairPara(entradas[i - 1].href + ULTIMA_PAGINA, -1);
    }
    if (atual > 0) irPara({ virada: atual - 1 });
    else sairPara(entradas[0]?.dados?.dados.anterior ?? livro!.dataset.anterior ?? '/', -1);
  };

  /** Abre a entrada `i` (sumário, abas, links): no livro, folheando até lá; no celular, no lugar. */
  function irParaEntrada(i: number, hash: string, historia: Historia = 'push') {
    const e = entradas[i];
    if (!e) return;
    if (e.externa) return sairPara(e.href + hash, i > dono ? 1 : -1);
    if (corrido) return irParaEntradaCorrido(i, hash, historia);
    let alvo: Alvo = { entrada: i };
    let hashFinal = '';
    if (hash === ULTIMA_PAGINA) alvo = { entrada: i, pagina: 'fim' };
    else if (hash === CONTINUAR) {
      const p = lerPosicao(e.href);
      alvo = p ? { entrada: i, caractere: p.caractere } : { entrada: i };
    } else if (hash.length > 1) {
      alvo = { entrada: i, elemento: hash.slice(1) };
      hashFinal = hash;
    }
    return irPara(alvo, { historia, hash: hashFinal }).then(() => {
      if (e.chave === 'glossario' && hashFinal) destacarVerbete(hashFinal.slice(1));
    });
  }

  // Links para páginas do livro (conteúdo, sumário, abas, menu): o leitor vai até lá sem recarregar
  document.addEventListener(
    'click',
    (ev) => {
      const a = (ev.target as Element).closest?.<HTMLAnchorElement>('a[href]');
      if (!a || ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
      if (a.target || a.hasAttribute('download') || a.hasAttribute('data-lightbox') || a.closest('.livro__viradas')) return;
      const destino = new URL(a.href, location.href);
      if (destino.origin !== location.origin) return;
      const i = indiceDe(destino.pathname);
      if (i < 0) return; // fora do livro: o roteador do site cuida
      const hash = decodeURIComponent(destino.hash);
      // âncora na própria página no celular: rolagem normal do navegador
      if (corrido && i === dono && hash) return;
      ev.preventDefault();
      document.querySelectorAll<HTMLDialogElement>('dialog[open]').forEach((d) => d.close());
      irParaEntrada(i, hash);
    },
    { capture: true, signal },
  );

  // Voltar e avançar do navegador entre páginas do livro: sem recarregar
  window.addEventListener(
    'popstate',
    (ev) => {
      const i = indiceDe(location.pathname);
      if (i < 0 || entradas[i].externa) return; // o roteador do site cuida
      ev.stopImmediatePropagation();
      irParaEntrada(i, decodeURIComponent(location.hash), 'nenhuma');
    },
    { capture: true, signal },
  );

  // Cantos da página (mouse)
  livro.querySelector('[data-canto="proxima"]')?.addEventListener('click', () => avancar());
  livro.querySelector('[data-canto="anterior"]')?.addEventListener('click', () => voltar());
  btnAnt.addEventListener('click', () => voltar());
  btnProx.addEventListener('click', () => avancar());

  /** Entrada a que pertence um elemento do texto. */
  function entradaDoElemento(el: Element): Entrada | null {
    const href = el.closest<HTMLElement>('.livro__paginas')?.dataset.entrada;
    const i = href ? indiceDe(href) : dono;
    return entradas[i] ?? null;
  }
  /** Conteúdo que mudou de tamanho: pagina de novo só a entrada dele e fica na página do elemento. */
  function repaginarEntrada(el: Element, voltarAoInicio = false) {
    if (!paginado) return;
    const e = entradaDoElemento(el);
    if (!e) return;
    folheador.terminar();
    pararDeslize();
    e.original = false;
    // mudou numa página que não está à vista (ex.: entrada vizinha): repagina sem mover o leitor
    const aVista = !!el.closest('.pagina[data-visivel]');
    if (!aVista && !voltarAoInicio) {
      const a = leitura ?? ancora();
      if (paginarEntrada(e)) montar();
      atual = resolver({ entrada: a.entrada, caractere: a.caractere });
      mostrar();
      atualizarInterface();
      return;
    }
    // marca o elemento para achá-lo depois de paginar de novo
    const marca = `livro-marca-${Date.now()}`;
    el.setAttribute('data-marca', marca);
    if (paginarEntrada(e)) montar();
    let k = 0;
    if (!voltarAoInicio) {
      k = e.paginas.findIndex((p) => p.querySelector(`[data-marca="${marca}"]`));
      if (k < 0) k = 0;
    }
    e.fonte?.querySelector(`[data-marca="${marca}"]`)?.removeAttribute('data-marca');
    e.paginas.forEach((p) => p.querySelector(`[data-marca="${marca}"]`)?.removeAttribute('data-marca'));
    atual = viradaDaPagina(seq, e.i, k);
    mostrar();
    atualizarInterface();
    leitura = ancora();
  }
  texto.addEventListener('livro:reposicionar', (e) => repaginarEntrada(e.target as Element));
  // Conteúdo que muda sozinho (busca do glossário): repagina e volta à primeira página dele
  texto.addEventListener('livro:atualizar', (e) => repaginarEntrada(e.target as Element, true));
  // Gabarito aberto ou fechado: repagina e fica na página do botão.
  // O navegador também dispara "toggle" quando um <details> aberto muda de
  // lugar (a própria paginação o move): só conta quando o estado mudou mesmo.
  texto.addEventListener(
    'toggle',
    (e) => {
      const d = e.target as HTMLDetailsElement;
      if (!paginado || !(d instanceof HTMLDetailsElement) || estadoDetalhes.get(d) === d.open) return;
      estadoDetalhes.set(d, d.open);
      repaginarEntrada(d.querySelector('summary') ?? d);
    },
    true,
  );

  document.addEventListener(
    'keydown',
    (e) => {
      if (corrido || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      const alvo = e.target as HTMLElement;
      if (alvo.closest('input, textarea, select, .tabela, dialog[open]')) return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown') (e.preventDefault(), avancar());
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') (e.preventDefault(), voltar());
      else if (e.key === 'Home') (e.preventDefault(), irPara({ entrada: dono, pagina: 0 }));
      else if (e.key === 'End') (e.preventDefault(), irPara({ entrada: dono, pagina: 'fim' }));
    },
    { signal },
  );

  // Foco por Tab num link de outra página: mostra a página dele
  texto.addEventListener('focusin', (e) => {
    if (!paginado) return;
    const p = (e.target as Element).closest<HTMLElement>('.pagina');
    if (!p || p.hasAttribute('data-visivel')) return;
    const ent = entradaDoElemento(p);
    if (ent) irPara({ entrada: ent.i, pagina: Number(p.dataset.k) }, { folhear: false });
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
      const anterior = medida;
      if (!medir() || !anterior) return;
      repaginarTudo();
    });
  });
  signal.addEventListener('abort', () => observador.disconnect());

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
    const e = entradas[dono];
    if (podeGravar && e?.dados?.dados.parte) gravarJson(CHAVES.rolagem, { caminho: e.href, y: Math.round(scrollY) });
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
        (entradasVistas) => {
          for (const en of entradasVistas) {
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

  function prepararBotoesCorrido() {
    const d = entradas[dono]?.dados?.dados;
    btnAnt.setAttribute('aria-label', `Anterior: ${d?.anteriorTitulo ?? ''}`);
    btnProx.setAttribute('aria-label', `Próxima: ${d?.proximaTitulo ?? ''}`);
    btnAnt.dataset.borda = btnProx.dataset.borda = 'true';
    // as vizinhas já ficam baixadas
    [entradas[dono - 1], entradas[dono + 1]].forEach((x) => x && (x.externa ? prefetch(x.href) : carregar(x).catch(() => {})));
  }

  /** Celular: troca a página do livro no lugar, sem recarregar; a nova entra deslizando de leve. */
  async function irParaEntradaCorrido(i: number, hash: string, historia: Historia) {
    const e = entradas[i];
    const meu = ++pedido;
    try {
      await carregar(e);
    } catch {
      if (meu === pedido) navigate(e.href + hash);
      return;
    }
    if (meu !== pedido || !corrido) return;
    const velha = entradas[dono];
    const sentido = i > dono ? 1 : -1;
    document.dispatchEvent(new CustomEvent('livro:virada'));
    cicloCorrido?.abort();
    if (velha && velha !== e) {
      velha.fonte ??= document.createElement('div');
      while (texto!.firstChild) velha.fonte.append(texto!.firstChild);
    }
    if (velha !== e) while (e.fonte!.firstChild) texto!.append(e.fonte!.firstChild);
    const alvo = hash.length > 1 && hash !== ULTIMA_PAGINA && hash !== CONTINUAR ? hash : '';
    definirDono(i, historia, alvo);
    prepararBotoesCorrido();
    const elemento = alvo ? texto!.querySelector(`#${CSS.escape(alvo.slice(1))}`) : null;
    if (elemento) elemento.scrollIntoView({ block: 'start' });
    else if (hash === ULTIMA_PAGINA) scrollTo(0, document.documentElement.scrollHeight);
    else scrollTo(0, 0);
    if (!SEM_ANIMACAO.matches) {
      texto!.animate([{ transform: `translateX(${sentido * 28}px)` }, { transform: 'none' }], { duration: 220, easing: CURVA_DESLIZE });
    }
    ligarCorrido();
    if (e.chave === 'glossario' && alvo) destacarVerbete(alvo.slice(1));
  }

  /** Celular: o texto volta ao fluxo normal e a página rola na vertical. */
  function entrarCorrido() {
    const manter = paginado ? mostrada.find((p) => p && p.dataset.entrada === entradas[dono].href)?.firstElementChild : null;
    if (paginado) {
      folheador.terminar();
      pararDeslize();
      for (const e of entradas) if (e.faixa && e.fonte) juntar(e.fonte, e.faixa), e.faixa.remove(), (e.paginas = []), (e.medida = '');
      vista.remove();
      paginado = false;
      observador.disconnect();
    }
    corrido = true;
    medida = '';
    if (aviso) aviso.hidden = true;
    livro!.dataset.corrido = '';
    livro!.dataset.pronto = 'true';
    const e = entradas[dono];
    if (e.fonte) while (e.fonte.firstChild) texto!.append(e.fonte.firstChild);
    controles!.querySelectorAll<HTMLElement>('[data-so-paginado]').forEach((el) => (el.hidden = true));
    numEsq.textContent = numDir.textContent = '';
    prepararBotoesCorrido();
    if (manter) requestAnimationFrame(() => manter.scrollIntoView({ block: 'start' }));
    ligarCorrido();
  }

  /** Computador e tablet: o conteúdo é distribuído em páginas. */
  async function entrarPaginado(manter: { elemento?: Element } = {}) {
    cicloCorrido?.abort();
    cicloCorrido = null;
    const vindoDoCorrido = corrido;
    corrido = false;
    delete livro!.dataset.corrido;
    controles!.querySelectorAll<HTMLElement>('[data-so-paginado]').forEach((el) => (el.hidden = false));
    const e = entradas[dono];
    if (vindoDoCorrido || texto!.firstChild) {
      e.fonte ??= document.createElement('div');
      while (texto!.firstChild) e.fonte.append(texto!.firstChild);
    }
    texto!.append(vista);
    paginado = true;
    medida = '';
    medir();
    guardadas = lerContagens();
    const meu = ++pedido;
    // Para numerar e montar as duplas, o leitor precisa saber quantas páginas
    // tem cada entrada: as guardadas valem; as que faltarem são baixadas agora
    paginarEntrada(e);
    // só as de antes decidem o número e o lado da página aberta; as de depois são contadas em seguida
    const faltam = entradas.filter((x) => !x.externa && x.i < e.i && contagemDe(x) === null);
    if (faltam.length) {
      const resultados = await Promise.allSettled(faltam.map(carregar));
      if (meu !== pedido || signal.aborted) return;
      // sem rede para alguma: ela vira uma página à parte (o roteador do site abre)
      resultados.forEach((r, j) => {
        if (r.status === 'rejected') faltam[j].externa = true;
      });
      for (const x of faltam) if (!x.externa) paginarEntrada(x);
    }
    montar();
    // Onde abrir: elemento a manter, âncora do endereço, onde parou, ou a primeira página
    let alvo: Alvo = { entrada: dono };
    if (manter.elemento) {
      const id = `livro-manter-${Date.now()}`;
      manter.elemento.setAttribute('data-marca', id);
      const k = e.paginas.findIndex((p) => p.querySelector(`[data-marca="${id}"]`));
      manter.elemento.removeAttribute('data-marca');
      alvo = { entrada: dono, pagina: Math.max(0, k) };
    } else if (hashInicial === ULTIMA_PAGINA) {
      alvo = { entrada: dono, pagina: 'fim' };
      history.replaceState(history.state, '', location.pathname);
    } else if (hashInicial === CONTINUAR) {
      history.replaceState(history.state, '', location.pathname);
      const p = lerPosicao(e.href);
      if (p) alvo = { entrada: dono, caractere: p.caractere };
    } else if (hashInicial.length > 1) {
      alvo = { entrada: dono, elemento: hashInicial.slice(1) };
    }
    atual = resolver(alvo);
    await garantirVirada(atual);
    if (meu !== pedido || signal.aborted) return;
    atual = resolver(alvo);
    mostrar();
    // a página do endereço continua sendo a aberta (mesmo dividindo a dupla com a abertura da parte)
    const naDupla = casasDaVirada(seq, atual).some((c) => c >= 0 && seq.dono[c] === e.i);
    definirDono(naDupla ? e.i : donoDaVirada(seq, atual), 'replace', location.hash && hashInicial.length > 1 && hashInicial !== ULTIMA_PAGINA && hashInicial !== CONTINUAR ? hashInicial : '');
    atualizarInterface();
    leitura = ancora();
    livro!.dataset.pronto = 'true';
    observador.observe(texto!);
    if (e.chave === 'glossario' && hashInicial.length > 1) destacarVerbete(hashInicial.slice(1));
    quandoLivre(() => {
      if (signal.aborted || !paginado) return;
      preparadasVizinhas();
      completarContagens();
    });
  }

  /** O livro tem todas as contagens de páginas (numeração e total certos)? */
  const completo = () => entradas.every((x) => contagemDe(x) !== null);

  /**
   * Conta as páginas que faltam (as depois da página aberta, na primeira
   * visita), uma entrada por vez, sem travar a leitura. No fim, numeração e
   * total ficam certos e as contagens ficam guardadas para a próxima visita.
   */
  async function completarContagens() {
    const faltam = entradas.filter((x) => !x.externa && contagemDe(x) === null);
    if (!faltam.length) return;
    const resultados = await Promise.allSettled(faltam.map(carregar));
    resultados.forEach((r, j) => {
      if (r.status === 'rejected') faltam[j].externa = true;
    });
    for (const x of faltam) {
      if (signal.aborted || !paginado) return;
      await new Promise((r) => quandoLivre(() => r(null)));
      if (signal.aborted || !paginado) return;
      if (x.externa || contagemDe(x) !== null) continue;
      paginarEntrada(x);
      // a sequência acompanha cada contagem nova (um clique pode chegar a qualquer momento)
      montar();
      const a = leitura ?? ancora();
      atual = resolver({ entrada: a.entrada, caractere: a.caractere });
      if (!folheador.emAndamento()) mostrar();
      atualizarInterface();
    }
    if (signal.aborted || !paginado) return;
    guardarContagens();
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
  if (CELULAR.matches) {
    entrarCorrido();
    // abrir a seção onde parou volta ao mesmo ponto da rolagem
    const rolagemSalva = lerJson<{ caminho: string; y: number }>(CHAVES.rolagem);
    const restaurar = hashInicial === CONTINUAR || !hashInicial;
    if (hashInicial === CONTINUAR || hashInicial === ULTIMA_PAGINA) history.replaceState(history.state, '', location.pathname);
    if (hashInicial === ULTIMA_PAGINA) requestAnimationFrame(() => scrollTo(0, document.documentElement.scrollHeight));
    if (restaurar && rolagemSalva?.caminho === location.pathname) {
      const y = rolagemSalva.y;
      const irAte = () => !signal.aborted && scrollTo(0, y);
      carregarFontes().then(irAte);
      // navegando pelo site, o roteador leva a página ao topo depois da troca: volta de novo
      document.addEventListener('astro:page-load', () => requestAnimationFrame(irAte), { once: true, signal });
    }
    // grava só quando a pessoa rolar (gravar agora apagaria a posição antes de voltar a ela)
    podeGravar = true;
    abrirCapaSePedido(livro);
  } else {
    carregarFontes().then(async () => {
      if (signal.aborted) return;
      try {
        await entrarPaginado();
      } catch (erro) {
        desistirDePaginar(erro);
        return;
      }
      if (signal.aborted) return;
      podeGravar = true;
      gravarAgora();
      abrirCapaSePedido(livro);
    });
  }

  /** Volta ao modo de fluxo normal se a paginação falhar: nunca deixar o leitor em branco. */
  function desistirDePaginar(erro: unknown) {
    console.error('Falha ao paginar; a página segue com rolagem.', erro);
    folheador.terminar();
    for (const e of entradas) if (e.faixa && e.fonte) juntar(e.fonte, e.faixa);
    vista.remove();
    const e = entradas[dono];
    if (e?.fonte) while (e.fonte.firstChild) texto!.append(e.fonte.firstChild);
    paginado = false;
    livro!.dataset.modo = 'rolagem';
    livro!.dataset.pronto = 'true';
    controles!.querySelectorAll<HTMLElement>('[data-so-paginado]').forEach((el) => (el.hidden = true));
    observador.disconnect();
    abrirCapaSePedido(livro!);
  }

  // Fonte que chegar depois (rede lenta): repagina no mesmo trecho
  document.fonts?.addEventListener(
    'loadingdone',
    () => {
      if (signal.aborted || !paginado || !livro.dataset.pronto) return;
      for (const e of entradas) e.medida = '';
      repaginarTudo();
    },
    { signal },
  );

  // Ao sair do leitor (outra página do site), o conteúdo das páginas não fica para trás
  signal.addEventListener('abort', () => folheador.terminar());
}
