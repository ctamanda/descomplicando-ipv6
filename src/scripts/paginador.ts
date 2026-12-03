/**
 * Paginador do leitor.
 *
 * Distribui o conteúdo de uma página do livro (os filhos de `fonte`) em páginas
 * de verdade, cada uma com a altura medida da área de leitura. Regras, como num
 * livro impresso:
 *
 * - nada passa do fim da página: o que não cabe vai para a próxima;
 * - figuras vão inteiras (com a legenda) para a próxima página quando não cabem
 *   no restante desta; antes, podem encolher até 15% para caber. Figuras maiores
 *   que a página são reduzidas para caber;
 * - blocos didáticos, tabelas e blocos de código também vão inteiros, a não ser
 *   que sobre muito espaço (DIVIDIR_SE_SOBRAR da página): aí são divididos entre
 *   parágrafos, linhas da tabela (com o cabeçalho repetido) ou linhas do código,
 *   para a página não ficar com um buraco no fim. Se um deles sozinho for maior
 *   que uma página inteira, também é dividido;
 * - parágrafos e itens de lista podem continuar na página seguinte, sempre
 *   entre linhas (nunca no meio de uma linha), com pelo menos 2 linhas de cada lado;
 * - títulos e rótulos nunca ficam sozinhos no fim da página;
 * - no Sumário, cada item (visto, número e título) vai inteiro para a próxima
 *   página quando não cabe; os títulos das partes e o "Apêndices" vão junto
 *   com o primeiro item abaixo deles.
 *
 * Os nós originais são movidos (não copiados) para as páginas: ouvintes de
 * eventos, ids e estado (gabarito aberto, texto digitado) continuam valendo.
 * Os pedaços de continuação são clones rasos marcados com `data-cont`, e
 * `juntar()` devolve tudo ao fluxo original antes de paginar de novo.
 */

/** Vão inteiro na próxima página, se não couberem no resto desta. */
const INTEIROS =
  'figure, .figura, .bloco, .tabela, table, pre, .exercicio, .res__errada, .fim-secao, .vizinhos, .abertura, .glossario__ferramentas, dl > div, .formato, .download, .toc__progresso, .toc .lista-secoes > li, .toc__apendice, .toc__frente';
/** Nunca ficam sozinhos no fim de uma página: vão junto com o que vem depois. */
const PRESOS_AO_SEGUINTE =
  'dt, h1, h2, h3, h4, h5, h6, .chapeu, .bloco__rotulo, .exercicios__cabeca, .glossario__letra, .abertura__subtitulo, summary, thead, .toc__parte-titulo, .barra--mini, .toc__grupo';
/** Não se dividem de jeito nenhum. */
const ATOMOS =
  'img, svg, picture, video, iframe, h1, h2, h3, h4, h5, h6, summary, button, input, textarea, select, hr, tr, thead, figcaption, .figura__link, .chapeu, .bloco__rotulo, .barra';

/** Inteiros que podem ser divididos quando sobra muito espaço na página. */
const DIVISIVEIS = '.bloco, .tabela, table, pre, .exercicio, dl > div';
/** Fração da página livre a partir da qual um bloco divisível é dividido. */
const DIVIDIR_SE_SOBRAR = 0.12;
/** Quanto uma figura pode encolher para caber no resto da página. */
const ENCOLHER_FIGURA = 0.22;
/** Espaço que sobra no fim da página: repartido entre os blocos, até este tanto por intervalo (px). */
const FOLGA_MAXIMA = 44;
/** Blocos entre os quais a sobra é repartida (sempre antes deles, nunca no alto da página). */
const RECEBEM_FOLGA = 'p, h2, h3, h4, ul, ol, .bloco, .figura, figure, .tabela, pre, dl > div, .exercicio, .fim-secao, .glossario__grupo, .abertura__secoes';

const TOLERANCIA = 0.5;
const MIN_LINHAS = 2;

export type Medidas = { largura: number; altura: number };

const ehEspaco = (n: Node) => n.nodeType === Node.TEXT_NODE && !/\S/.test(n.textContent ?? '');
const ehElemento = (n: Node | null): n is HTMLElement => !!n && n.nodeType === Node.ELEMENT_NODE;

/** Cópia rasa para continuar um elemento na página seguinte. */
function continuacao(original: Element): HTMLElement {
  if (original instanceof HTMLDetailsElement) {
    // Gabarito aberto que continua: um <details> sem <summary> ganharia o
    // rótulo padrão do navegador, então a continuação é um <div>
    const div = document.createElement('div');
    div.className = `${original.className} resposta__continuacao`;
    div.setAttribute('data-cont', '');
    return div;
  }
  const c = original.cloneNode(false) as HTMLElement;
  c.removeAttribute('id');
  c.removeAttribute('aria-labelledby');
  c.setAttribute('data-cont', '');
  c.setAttribute('aria-hidden', 'false');
  return c;
}

/** Retângulo de um nó (elemento ou texto). */
function caixa(n: Node): DOMRect | null {
  if (ehElemento(n)) return n.getBoundingClientRect();
  if (n.nodeType === Node.TEXT_NODE) {
    const r = document.createRange();
    r.selectNodeContents(n);
    return r.getBoundingClientRect();
  }
  return null;
}

/** Último nó com conteúdo (ignora textos só com espaços e elementos sem caixa). */
function ultimoComConteudo(el: Element): Node | null {
  for (let n = el.lastChild; n; n = n.previousSibling) {
    if (ehEspaco(n) || n.nodeType === Node.COMMENT_NODE) continue;
    if (ehElemento(n) && getComputedStyle(n).display === 'none') continue;
    return n;
  }
  return null;
}

function blocoNoFluxo(el: HTMLElement) {
  const d = getComputedStyle(el).display;
  return d !== 'inline' && d !== 'none' && d !== 'contents' && !d.startsWith('inline');
}

type Tipo = 'atomo' | 'container' | 'texto';

function tipoDe(el: HTMLElement): Tipo {
  if (el.matches(ATOMOS)) return 'atomo';
  if (el.matches('table, thead, tbody, tfoot')) return 'container';
  for (const filho of el.children) {
    if (blocoNoFluxo(filho as HTMLElement)) return 'container';
  }
  return 'texto';
}

/** Linhas (caixas de linha) de um elemento de texto, de cima para baixo. */
function linhasDe(el: HTMLElement): { topo: number; base: number }[] {
  const r = document.createRange();
  r.selectNodeContents(el);
  const linhas: { topo: number; base: number }[] = [];
  for (const rect of r.getClientRects()) {
    if (rect.height === 0 && rect.width === 0) continue;
    const meio = (rect.top + rect.bottom) / 2;
    const linha = linhas.find((l) => meio > l.topo && meio < l.base);
    if (linha) {
      linha.topo = Math.min(linha.topo, rect.top);
      linha.base = Math.max(linha.base, rect.bottom);
    } else {
      linhas.push({ topo: rect.top, base: rect.bottom });
    }
  }
  return linhas.sort((a, b) => a.topo - b.topo);
}

/** Todos os caracteres de texto de um elemento, em ordem de leitura. */
function caracteres(el: HTMLElement) {
  const pos: { no: Text; i: number }[] = [];
  const andar = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let n = andar.nextNode() as Text | null; n; n = andar.nextNode() as Text | null) {
    for (let i = 0; i < n.data.length; i++) pos.push({ no: n, i });
  }
  return pos;
}

function topoDoCaractere(p: { no: Text; i: number }) {
  const r = document.createRange();
  r.setStart(p.no, p.i);
  r.setEnd(p.no, p.i + 1);
  const rects = r.getClientRects();
  return rects.length ? rects[rects.length - 1].top : Number.NEGATIVE_INFINITY;
}

/** Junta de volta dois pedaços de um elemento inline quebrado entre páginas. */
function mesclarInline(alvo: Element, cont: Element) {
  let primeiro: Node | null = cont.firstChild;
  const ultimo = alvo.lastChild;
  if (
    ehElemento(ultimo) &&
    ehElemento(primeiro) &&
    ultimo.hasAttribute('data-quebra') &&
    primeiro.hasAttribute('data-quebra') &&
    ultimo.tagName === primeiro.tagName
  ) {
    mesclarInline(ultimo, primeiro);
    primeiro.remove();
    primeiro = cont.firstChild;
  }
  while (cont.firstChild) alvo.append(cont.firstChild);
}

/** Devolve o conteúdo de uma continuação (`data-cont`) ao pedaço anterior. */
function mesclar(alvo: Element, cont: Element) {
  if (tipoBloco(cont)) {
    for (const filho of [...cont.childNodes]) {
      if (ehElemento(filho) && filho.hasAttribute('data-cont')) {
        const anterior = ultimoElemento(alvo);
        if (anterior) {
          mesclar(anterior, filho);
          filho.remove();
          continue;
        }
      }
      alvo.append(filho);
    }
  } else {
    mesclarInline(alvo, cont);
  }
  cont.remove();
}

function tipoBloco(cont: Element) {
  return [...cont.children].some((c) => c.hasAttribute('data-cont') || blocoNoFluxo(c as HTMLElement));
}

function ultimoElemento(el: Element): Element | null {
  for (let n = el.lastChild; n; n = n.previousSibling) if (ehElemento(n)) return n;
  return null;
}

/** Desfaz a paginação: o conteúdo volta, na ordem, para `fonte`. */
export function juntar(fonte: HTMLElement, faixa: HTMLElement) {
  faixa.querySelectorAll('[data-repetido], [data-folga]').forEach((el) => el.remove());
  for (const pagina of [...faixa.querySelectorAll<HTMLElement>(':scope > .pagina')]) {
    for (const filho of [...pagina.childNodes]) {
      if (ehElemento(filho) && filho.hasAttribute('data-cont')) {
        const anterior = ultimoElemento(fonte);
        if (anterior) {
          mesclar(anterior, filho);
          continue;
        }
      }
      fonte.append(filho);
    }
    pagina.remove();
  }
  fonte.querySelectorAll('[data-quebra]').forEach((el) => el.removeAttribute('data-quebra'));
  fonte.querySelectorAll<HTMLElement>('img[data-reduzida]').forEach((img) => {
    img.style.maxHeight = '';
    delete img.dataset.reduzida;
  });
  fonte.normalize();
}

/**
 * Pagina o conteúdo de `fonte` dentro de `faixa`. Devolve as páginas criadas.
 * `fonte` fica vazio (tudo vai para as páginas).
 */
export function paginar(fonte: HTMLElement, faixa: HTMLElement, medidas: Medidas): HTMLElement[] {
  const { altura, largura } = medidas;
  const paginas: HTMLElement[] = [];
  // Pilha de contêineres abertos: originais e o pedaço deles na página atual
  const originais: (Element | null)[] = [null];
  const atuais: HTMLElement[] = [];

  function criarPagina() {
    const p = document.createElement('div');
    p.className = 'pagina';
    p.style.width = `${largura}px`;
    p.style.height = `${altura}px`;
    faixa.append(p);
    paginas.push(p);
    return p;
  }

  atuais.push(criarPagina());
  const paginaAtual = () => atuais[0];

  const limite = () => paginaAtual().getBoundingClientRect().top + altura + TOLERANCIA;

  function cabe() {
    const ultimo = ultimoComConteudo(paginaAtual());
    if (!ultimo) return true;
    const r = caixa(ultimo);
    return !r || r.bottom <= limite();
  }

  /** O elemento tem conteúdo de verdade (além de `ignorar`, títulos presos e espaços)? */
  function significativo(el: Element, ignorar: Node | null): boolean {
    for (const n of el.childNodes) {
      if (n === ignorar || ehEspaco(n) || n.nodeType === Node.COMMENT_NODE) continue;
      if (!ehElemento(n)) return true;
      const cs = getComputedStyle(n);
      if (cs.display === 'none') continue;
      // posicionado por cima do conteúdo (ex.: botão "marcar como lida" do item): não conta sozinho
      if (cs.position === 'absolute' || cs.position === 'fixed') continue;
      if (n.matches(PRESOS_AO_SEGUINTE)) continue;
      if (n.contains(ignorar) && !significativo(n, ignorar)) continue;
      if (originais.includes(n) || n.hasAttribute('data-cont')) {
        if (significativo(n, ignorar)) return true;
        continue;
      }
      return true;
    }
    return false;
  }

  /** Abre uma página nova com a cadeia de contêineres abertos continuando nela. */
  function novaPagina(levarDoNivel = -1) {
    const pagina = criarPagina();
    atuais[0] = pagina;
    for (let i = 1; i < originais.length; i++) {
      if (i === levarDoNivel) {
        // o pedaço inteiro (só com títulos presos) muda de página
        atuais[i - 1].append(atuais[i]);
        // os níveis de dentro já estão dentro dele
        return;
      }
      const c = continuacao(originais[i]!);
      // tabela que continua: o cabeçalho se repete no alto da página nova
      const cabeca = originais[i] instanceof HTMLTableElement ? originais[i]!.querySelector(':scope > thead') : null;
      if (cabeca && cabeca.parentNode === originais[i]) {
        const copia = cabeca.cloneNode(true) as HTMLElement;
        copia.setAttribute('data-repetido', '');
        copia.setAttribute('aria-hidden', 'true');
        c.append(copia);
      }
      atuais[i - 1].append(c);
      atuais[i] = c;
    }
  }

  /**
   * `no` não coube e vai para a página seguinte. Leva junto os títulos que
   * ficariam sozinhos no fim desta página e os contêineres que ficariam vazios.
   */
  function passarParaProxima(no: Node) {
    no.parentNode?.removeChild(no);
    // contêiner mais externo, nesta página, que ficaria sem conteúdo de verdade
    let nivel = -1;
    for (let i = 1; i < atuais.length; i++) {
      if (!significativo(atuais[i], null)) {
        nivel = i;
        break;
      }
    }
    if (nivel > 0 && significativo(paginaAtual(), atuais[nivel])) {
      atuais[nivel].remove();
      novaPagina(nivel);
      colocar(no);
      return;
    }
    // títulos soltos no fim do contêiner atual vão junto
    const destino = atuais[atuais.length - 1];
    const presos: Node[] = [];
    for (let n = destino.lastChild; n; n = destino.lastChild) {
      if (ehEspaco(n)) {
        presos.unshift(n);
        n.remove();
        continue;
      }
      if (ehElemento(n) && n.matches(PRESOS_AO_SEGUINTE)) {
        presos.unshift(n);
        n.remove();
        if (!significativo(paginaAtual(), null)) {
          // a página ficaria vazia: o título fica, e o resto segue
          presos.forEach((p) => destino.append(p));
          presos.length = 0;
          break;
        }
        continue;
      }
      break;
    }
    novaPagina();
    const novoDestino = atuais[atuais.length - 1];
    presos.forEach((p) => novoDestino.append(p));
    colocar(no);
  }

  function paginaVazia(no: Node) {
    return !significativo(paginaAtual(), no);
  }

  /** Espaço da página acima do qual `el` começa (o que sobrava antes dele). */
  function livreAntes(el: HTMLElement) {
    const margem = parseFloat(getComputedStyle(el).marginTop) || 0;
    return limite() - (el.getBoundingClientRect().top - margem);
  }

  /** Encolhe a figura (até ENCOLHER_FIGURA) para caber no resto da página. */
  function encolherFigura(fig: HTMLElement) {
    const img = fig.querySelector<HTMLImageElement>('img');
    if (!img) return false;
    const atual = img.getBoundingClientRect().height;
    const excesso = fig.getBoundingClientRect().bottom - limite() + 2;
    if (atual <= 0 || excesso <= 0 || excesso > atual * ENCOLHER_FIGURA) return false;
    img.style.maxHeight = `${Math.floor(atual - excesso)}px`;
    img.dataset.reduzida = '';
    if (cabe()) return true;
    img.style.maxHeight = '';
    delete img.dataset.reduzida;
    return false;
  }

  function reduzirFigura(fig: HTMLElement) {
    const img = fig.querySelector<HTMLImageElement>('img');
    if (!img) return;
    const r = caixa(ultimoComConteudo(paginaAtual())!)!;
    const excesso = r.bottom - limite() + 2;
    const atual = img.getBoundingClientRect().height;
    img.style.maxHeight = `${Math.max(60, Math.floor(atual - excesso))}px`;
    img.dataset.reduzida = '';
  }

  /** Divide um elemento de texto entre linhas. Devolve a continuação, ou null se não der. */
  function dividirTexto(el: HTMLElement, forcar: boolean): HTMLElement | null {
    const linhas = linhasDe(el);
    const total = linhas.length;
    const fim = limite();
    let cabem = linhas.filter((l) => l.base <= fim).length;
    // As caixas das letras são mais baixas que a linha (entrelinha): todas
    // "cabem", mas o elemento passa do fim da página. Leva ao menos a última.
    if (cabem >= total) cabem = total - 1;
    if (cabem < 1) return null;
    const minimo = forcar ? 1 : Math.min(MIN_LINHAS, total);
    if (cabem < minimo) return null;
    // viúva: deixa pelo menos 2 linhas para a próxima página
    if (total - cabem < MIN_LINHAS && cabem - 1 >= Math.max(minimo, 1)) cabem--;

    for (let k = cabem; k >= Math.max(minimo, 1); k--) {
      const cont = cortarNaLinha(el, linhas, k);
      if (!cont) continue;
      if (cabe()) return cont;
      // ainda não coube (o texto se rearranjou): devolve e tenta uma linha antes
      mesclarInline(el, cont);
      el.normalize();
    }
    return null;
  }

  /** Corta `el` no começo da linha `k`: o resto vai para uma continuação (devolvida). */
  function cortarNaLinha(el: HTMLElement, linhas: { topo: number; base: number }[], k: number): HTMLElement | null {
    {
      // recalculado a cada tentativa: desfazer uma divisão junta os nós de texto
      const chars = caracteres(el);
      const topoLinha = linhas[k].topo - 1;
      // primeiro caractere da linha k (busca binária: o topo cresce na ordem de leitura)
      let lo = 0;
      let hi = chars.length - 1;
      while (lo < hi) {
        const meio = (lo + hi) >> 1;
        if (topoDoCaractere(chars[meio]) >= topoLinha) hi = meio;
        else lo = meio + 1;
      }
      let i = lo;
      // nunca no meio de uma palavra (a linha pode começar depois de uma hifenização)
      const inicio = i;
      while (i > 0 && /\S/.test(chars[i - 1].no.data[chars[i - 1].i])) i--;
      if (i === 0) i = inicio;
      if (i <= 0 || i >= chars.length) return null;

      const p = chars[i];
      // marca os elementos inline cortados, para juntar depois
      for (let a = p.no.parentElement; a && a !== el; a = a.parentElement) a.setAttribute('data-quebra', '');
      const faixaTexto = document.createRange();
      faixaTexto.setStart(p.no, p.i);
      faixaTexto.setEnd(el, el.childNodes.length);
      const cont = continuacao(el);
      cont.append(faixaTexto.extractContents());
      // a quebra caiu no começo de um trecho (ex.: <code>): não deixa a casca vazia no fim da linha
      for (let ultimo = el.lastChild; ultimo && ehElemento(ultimo) && ultimo.hasAttribute('data-quebra') && !ultimo.textContent; ultimo = el.lastChild) {
        ultimo.remove();
      }
      return cont;
    }
  }

  /**
   * O rodapé da seção (.fim-secao) não coube: em vez de ir sozinho para uma
   * página nova, leva junto as 2 últimas linhas do texto (como num livro
   * impresso, a última página nunca fica só com o rodapé). Devolve false se
   * não houver um parágrafo com linhas sobrando para isso.
   */
  function levarRodapeComTexto(rodape: HTMLElement): boolean {
    const pagina = paginaAtual();
    if (rodape.parentNode !== pagina) return false;
    // último parágrafo (ou item de lista) da página, descendo pelos contêineres
    let el: Element | null = rodape.previousElementSibling;
    const cadeia: Element[] = [];
    let bloco: Element | null = null; // último bloco inteiro do caminho (caixa, tabela...)
    while (el && tipoDe(el as HTMLElement) === 'container' && (!el.matches(INTEIROS) || el.matches(DIVISIVEIS))) {
      if (el.matches(INTEIROS)) bloco ??= el;
      cadeia.push(el);
      el = ultimoElemento(el);
    }
    let cont: HTMLElement | null = null;
    // o rodapé (com a margem de cima) e o que for junto precisam caber numa página nova
    const cs = getComputedStyle(rodape);
    const alturaRodape = rodape.getBoundingClientRect().height + (parseFloat(cs.marginTop) || 0) + 24;
    const linhas = el && el.matches('p, li') && !el.matches(PRESOS_AO_SEGUINTE) ? linhasDe(el as HTMLElement) : [];
    const ultimas = linhas.length >= 2 * MIN_LINHAS ? linhas[linhas.length - 1].base - linhas[linhas.length - MIN_LINHAS].topo : 0;
    if (ultimas && ultimas + alturaRodape <= altura) cont = cortarNaLinha(el as HTMLElement, linhas, linhas.length - MIN_LINHAS);
    if (!cont) {
      // sem linhas para levar: uma caixa pequena no fim vai inteira, junto com o rodapé
      const ultimo = bloco ?? el;
      if (!ultimo || !ultimo.previousElementSibling) return false;
      const h = ultimo.getBoundingClientRect().height;
      if (h > 0.4 * altura || h + alturaRodape > altura) return false;
      const ate = cadeia.indexOf(ultimo);
      cadeia.length = ate < 0 ? cadeia.length : ate;
    }
    // Para desfazer, se não couber: onde estava o que vai junto
    const dividido = !!cont;
    const levado = (cont ?? bloco ?? el) as HTMLElement;
    const paiOriginal = levado.parentNode;
    const seguinteOriginal = levado.nextSibling;
    const atuaisAntes = [...atuais];
    if (!dividido) levado.remove();
    rodape.remove();
    novaPagina();
    // a mesma cadeia de contêineres continua na página nova, com as linhas dentro
    let destino: HTMLElement = paginaAtual();
    for (const c of cadeia) {
      const copia = continuacao(c);
      destino.append(copia);
      destino = copia;
    }
    destino.append(levado);
    paginaAtual().append(rodape);
    if (cabe()) return true;

    // Não coube (margens maiores que o previsto): desfaz tudo e o rodapé vai sozinho
    const nova = paginaAtual();
    rodape.remove();
    if (dividido) mesclarInline(el!, levado);
    else paiOriginal?.insertBefore(levado, seguinteOriginal);
    (el as HTMLElement | null)?.normalize();
    nova.remove();
    paginas.pop();
    atuais.splice(0, atuais.length, ...atuaisAntes);
    return false;
  }

  function colocar(no: Node) {
    const destino = atuais[atuais.length - 1];
    if (ehEspaco(no) || no.nodeType === Node.COMMENT_NODE) {
      destino.append(no);
      return;
    }
    destino.append(no);
    if (cabe()) return;

    const vazia = paginaVazia(no);
    if (!ehElemento(no)) {
      // texto solto entre blocos: vai inteiro
      if (!vazia) passarParaProxima(no);
      return;
    }
    const el = no;
    if (getComputedStyle(el).display === 'none') return;

    const inteiro = el.matches(INTEIROS);
    const tipo = tipoDe(el);

    if (!vazia && el.matches('figure, .figura') && encolherFigura(el)) return;
    // sobra muito espaço: o bloco divisível começa aqui e continua na próxima página
    const dividir = !vazia && inteiro && tipo !== 'atomo' && el.matches(DIVISIVEIS) && livreAntes(el) >= DIVIDIR_SE_SOBRAR * altura;
    if (!vazia && !dividir && (inteiro || tipo === 'atomo')) {
      if (el.matches('.fim-secao') && levarRodapeComTexto(el)) return;
      passarParaProxima(el);
      return;
    }
    if (tipo === 'atomo') {
      // sozinho e maior que a página: só figuras podem encolher
      return;
    }
    if (el.matches('figure, .figura')) {
      reduzirFigura(el);
      if (cabe()) return;
    }

    if (tipo === 'texto') {
      const cont = dividirTexto(el, vazia);
      if (!cont) {
        if (!vazia) passarParaProxima(el);
        return;
      }
      novaPagina();
      colocar(cont);
      return;
    }

    // Contêiner: o original fica nesta página e os filhos são distribuídos um a um
    const filhos = [...el.childNodes];
    filhos.forEach((f) => el.removeChild(f));
    originais.push(el);
    atuais.push(el);
    for (const f of filhos) colocar(f);
    originais.pop();
    atuais.pop();
    // o contêiner pode ter sido levado inteiro para a página seguinte (títulos presos)
  }

  for (const filho of [...fonte.childNodes]) colocar(filho);

  // Listas numeradas que continuam: a numeração segue de onde parou
  for (const p of paginas) {
    p.querySelectorAll<HTMLOListElement>('ol[data-cont]').forEach((ol) => {
      const primeiro = ol.querySelector<HTMLLIElement>(':scope > li');
      if (primeiro?.dataset.num) ol.start = Number(primeiro.dataset.num);
    });
  }
  // Página cheia, como num livro impresso: o que sobra no fim de cada página (menos
  // a última) é repartido entre os blocos dela, e o texto chega até o pé da página
  for (const p of paginas.slice(0, -1)) preencher(p, altura);

  // Página final vazia (sobrou só espaço em branco)
  const ultima = paginas[paginas.length - 1];
  if (paginas.length > 1 && !ultimoComConteudo(ultima)) {
    ultima.remove();
    paginas.pop();
  }
  return paginas;
}

/** Numera os itens de listas ordenadas, para a continuação saber onde recomeçar. */
export function numerarListas(fonte: HTMLElement) {
  fonte.querySelectorAll<HTMLOListElement>('ol').forEach((ol) => {
    let n = ol.start || 1;
    ol.querySelectorAll<HTMLLIElement>(':scope > li').forEach((li) => {
      if (li.value) n = li.value;
      li.dataset.num = String(n++);
    });
  });
}

/** Reparte a sobra do fim da página em espaçadores (data-folga) antes dos blocos. */
function preencher(pagina: HTMLElement, altura: number) {
  const topo = pagina.getBoundingClientRect().top;
  const fundo = () => {
    let max = 0;
    for (const el of pagina.querySelectorAll<HTMLElement>('*')) {
      const r = el.getBoundingClientRect();
      if (r.height) max = Math.max(max, r.bottom - topo);
    }
    return max;
  };
  const sobra = Math.floor(altura - fundo() - 2);
  if (sobra < 8) return;
  // só blocos "de primeiro nível" do texto (não os de dentro de uma caixa ou item)
  const alvos = [...pagina.querySelectorAll<HTMLElement>(RECEBEM_FOLGA)].filter((el) => {
    if (!el.previousElementSibling || el.matches('[data-cont]')) return false;
    if (el.parentElement?.closest('.bloco, li, .figura, figure, .tabela, dl > div, .exercicio, details, .fim-secao')) return false;
    const r = el.getBoundingClientRect();
    return r.height > 0 && r.top - topo > 4;
  });
  if (!alvos.length) return;
  let cada = Math.min(FOLGA_MAXIMA, Math.floor(sobra / alvos.length));
  if (cada < 1) return;
  const espacos = alvos.map((el) => {
    const espaco = document.createElement('div');
    espaco.setAttribute('data-folga', '');
    espaco.setAttribute('aria-hidden', 'true');
    el.before(espaco);
    return espaco;
  });
  // um espaçador separa margens que antes se sobrepunham: mede e ajusta até caber
  for (let tentativa = 0; tentativa < 4 && cada >= 1; tentativa++) {
    espacos.forEach((e) => (e.style.height = `${cada}px`));
    const passou = fundo() - altura;
    if (passou <= 0.5) return;
    cada -= Math.ceil(passou / espacos.length) + 1;
  }
  espacos.forEach((e) => e.remove()); // não coube de jeito nenhum: a página fica como estava
}
