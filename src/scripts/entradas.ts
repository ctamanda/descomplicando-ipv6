/**
 * As páginas do livro para o leitor contínuo (scripts/livro.ts): cada uma é
 * baixada uma vez (o HTML estático do site), o conteúdo do livro é separado
 * e guardado para a sessão inteira. Também troca a moldura (título, barra,
 * abas, sumário) quando o leitor passa de uma página do livro para outra sem
 * recarregar.
 */

/** Uma página do livro (uma "entrada"): ordem e tipo, de #livro-entradas (Livro.astro). */
export type Indice = { href: string; chave: string; aba: string; iniciaParte?: boolean; externa?: boolean };

export type DadosEntrada = {
  href: string;
  /** título da aba do navegador */
  titulo: string;
  /** conteúdo do livro (o que fica dentro de [data-texto]) */
  html: string;
  /** atributos do <article data-livro> (parte, anterior, próxima...) */
  dados: Record<string, string>;
  cabecaEsq: string;
  cabecaDir: string;
  /** a barra inferior: parte e nome da página */
  status: string;
};

const baixadas = new Map<string, Promise<DadosEntrada>>();

export const caminho = (href: string) => new URL(href, location.href).pathname;

/** Separa do documento (o atual ou um baixado) o conteúdo e a moldura de uma página do livro. */
export function extrair(doc: Document, href: string): DadosEntrada | null {
  const livro = doc.querySelector<HTMLElement>('[data-livro]');
  const texto = livro?.querySelector<HTMLElement>('[data-texto]');
  if (!livro || !texto) return null;
  const status = doc.querySelector<HTMLElement>('[data-controles] [data-status]');
  return {
    href: caminho(href),
    titulo: doc.title,
    html: texto.innerHTML,
    dados: { ...livro.dataset } as Record<string, string>,
    cabecaEsq: livro.querySelector('.livro__cabeca--esq')?.textContent ?? '',
    cabecaDir: livro.querySelector('.livro__cabeca--dir')?.textContent ?? '',
    status: status?.innerHTML ?? '',
  };
}

/** Guarda a página que já está aberta (antes de o leitor mexer nela). */
export function guardarAtual(dados: DadosEntrada) {
  if (!baixadas.has(dados.href)) baixadas.set(dados.href, Promise.resolve(dados));
}

/** Baixa (uma vez) uma página do livro. */
export function baixar(href: string): Promise<DadosEntrada> {
  const c = caminho(href);
  let p = baixadas.get(c);
  if (!p) {
    p = fetch(c, { credentials: 'same-origin' })
      .then((r) => {
        if (!r.ok) throw new Error(`${r.status} ao baixar ${c}`);
        return r.text();
      })
      .then((html) => {
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const d = extrair(doc, c);
        if (!d) throw new Error(`${c} não é uma página do livro`);
        return d;
      });
    p.catch(() => baixadas.delete(c));
    baixadas.set(c, p);
  }
  return p;
}

/** Cria o conteúdo de uma página baixada, pronto para paginar. */
export function criarConteudo(d: DadosEntrada): HTMLElement {
  const fonte = document.createElement('div');
  fonte.innerHTML = d.html;
  return fonte;
}

/** Troca a moldura do leitor para a página `d` (sem recarregar). */
export function aplicarMoldura(d: DadosEntrada, livro: HTMLElement, controles: HTMLElement) {
  document.title = d.titulo;
  for (const [k, v] of Object.entries(d.dados)) {
    if (['iniciado', 'pronto', 'modo', 'colunas', 'corrido'].includes(k)) continue;
    livro.dataset[k] = v;
  }
  for (const k of Object.keys(livro.dataset)) if (!(k in d.dados) && ['parte', 'corParte'].includes(k)) delete livro.dataset[k];
  livro.querySelector('.livro__cabeca--esq')!.textContent = d.cabecaEsq;
  livro.querySelector('.livro__cabeca--dir')!.textContent = d.cabecaDir;
  const status = controles.querySelector<HTMLElement>('[data-status]')!;
  const paginas = status.querySelector('[data-status-paginas]')?.textContent ?? '';
  status.innerHTML = d.status;
  const novo = status.querySelector('[data-status-paginas]');
  if (novo) novo.textContent = paginas;
  status.querySelector<HTMLElement>('[data-status-parte]')!.hidden = !d.dados.parte;
  // Aba da página aberta
  livro.querySelectorAll<HTMLAnchorElement>('.aba').forEach((a) => {
    const atual = a.dataset.aba === d.dados.aba;
    a.classList.toggle('aba--atual', atual);
    if (atual) a.setAttribute('aria-current', 'true');
    else a.removeAttribute('aria-current');
  });
  // Menu do site: item da página aberta
  document.querySelectorAll<HTMLAnchorElement>('.menu__item').forEach((a) => {
    if (caminho(a.href) === d.href) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
}
