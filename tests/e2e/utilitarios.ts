import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { expect, type Page } from '@playwright/test';

export const SECAO_COMUM = 'manual/parte-2/2-2-por-que-o-ipv6-surgiu/';
export const SECAO_COM_FIGURA = 'manual/parte-3/3-5-representacao-e-abreviacao-de-enderecos/';

/** Mesmo slug do site (src/lib/slug.ts). */
function slugify(texto: string) {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export type SecaoFonte = { numero: string; parte: number; titulo: string; url: string; corpo: string };

/** As 40 seções, lidas dos Markdown do manual (conteudo/manual). */
export function secoesDaFonte(): SecaoFonte[] {
  const pasta = path.resolve('conteudo/manual');
  const secoes: SecaoFonte[] = [];
  for (const arquivo of readdirSync(pasta).filter((a) => /^parte-\d+-.*\.md$/.test(a)).sort()) {
    const parte = Number(arquivo.match(/^parte-(\d+)-/)![1]);
    const texto = readFileSync(path.join(pasta, arquivo), 'utf-8').replace(/\r\n/g, '\n');
    const titulos = [...texto.matchAll(/^## (\d+)\.(\d+)\s+(.+)$/gm)];
    titulos.forEach((t, i) => {
      const fim = titulos[i + 1]?.index ?? texto.length;
      const numero = `${t[1]}.${t[2]}`;
      const titulo = t[3].trim();
      secoes.push({
        numero,
        parte,
        titulo,
        url: `manual/parte-${parte}/${slugify(`${numero} ${titulo}`)}/`,
        corpo: texto.slice(t.index! + t[0].length, fim),
      });
    });
  }
  return secoes.sort((a, b) => a.parte - b.parte || Number(a.numero.split('.')[1]) - Number(b.numero.split('.')[1]));
}

export const PALAVRA = /[\p{L}\p{N}]+/gu;

/** Palavras que a seção deve mostrar, contadas no Markdown. */
export function palavrasDaFonte(corpo: string) {
  let t = corpo
    .replace(/^\s*(```|~~~).*$/gm, '') // cercas de código
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '') // imagens (o texto alternativo não aparece)
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1') // links
    .replace(/<[^>]+>/g, ' ')
    .replace(/\^/g, ' ')
    .replace(/^\s*-{3,}\s*$/gm, '')
    // números de listas ordenadas são marcadores da lista, não texto
    .replace(/^([ \t]*(?:>[ \t]*)*)\d+[.)][ \t]+/gm, '$1');
  // "**Gabarito**" vira o botão "Ver gabarito"; "**Resolução.**" vira "Ver resolução"
  const extras = (t.match(/^>\s*\*\*Gabarito\*\*/gm) ?? []).length + (t.match(/\*\*Resolução\.?\*\*/g) ?? []).length;
  t = t.replace(/[*_`>#|]/g, ' ');
  return (t.match(PALAVRA) ?? []).length + extras;
}

/** Espera o leitor terminar de diagramar (fontes carregadas e páginas prontas). */
export async function esperarLivro(page: Page) {
  await page.waitForLoadState('load');
  await page.evaluate(() => document.fonts.ready);
  await page
    .waitForFunction(() => {
      const livro = document.querySelector<HTMLElement>('[data-livro]');
      return !livro || livro.dataset.pronto === 'true';
    }, null, { timeout: 20_000 })
    .catch(() => {});
  await page.waitForFunction(() => !document.documentElement.hasAttribute('data-abrindo-capa'), null, { timeout: 5_000 }).catch(() => {});
  // botões da barra (Sumário) já ligados
  await page.waitForFunction(() => [...document.querySelectorAll<HTMLElement>('[data-abrir-gaveta]')].every((b) => b.dataset.pronto), null, { timeout: 5_000 }).catch(() => {});
  await page.waitForTimeout(150);
}

/** Responde a rodada de Quiz em andamento até a tela de resultados. */
export async function responderQuizInteiro(page: Page) {
  for (let i = 0; i < 40; i++) {
    if (await page.locator('[data-tela="resultado"]').isVisible()) return;
    const alternativa = page.locator('[data-tela="questao"] .alternativa:not([disabled])').first();
    if (await alternativa.isVisible().catch(() => false)) await alternativa.click();
    const avancar = page.locator('[data-avancar]');
    await avancar.waitFor({ state: 'visible', timeout: 5_000 });
    await avancar.click();
  }
}

export type Verificacao = { problemas: string[]; texto: string; paginas: number[]; total: number; daEntrada: number[] };

/**
 * Confere as páginas visíveis agora: cada página inteira dentro da área de
 * leitura, e cada elemento e cada linha de texto inteiros dentro da sua página.
 * Devolve também o texto visível do conteúdo da seção (.prosa--secao) das
 * páginas da entrada `entrada` (caminho; padrão: a página aberta no endereço).
 */
export function verificarViradaAtual(page: Page, entrada?: string): Promise<Verificacao> {
  return page.evaluate((entradaPedida) => {
    const area = document.querySelector<HTMLElement>('[data-texto]')!;
    const ar = area.getBoundingClientRect();
    const problemas: string[] = [];
    const pedacos: string[] = [];
    const entrada = entradaPedida ?? location.pathname;
    const visiveis = [...document.querySelectorAll<HTMLElement>('.pagina[data-visivel]')];
    const TOL = 1.5;
    const dentro = (r: DOMRect, c: DOMRect) =>
      r.top >= c.top - TOL && r.bottom <= c.bottom + TOL && r.left >= c.left - TOL && r.right <= c.right + TOL;
    for (const p of visiveis) {
      const pr = p.getBoundingClientRect();
      if (!dentro(pr, ar)) problemas.push(`página ${p.dataset.pagina} fora da área visível`);
      const daEntrada = p.dataset.entrada === entrada;
      // conteúdo de um contêiner com rolagem lateral (tabela larga) é conferido pelo contêiner
      const rolavel = (el: Element) => {
        for (let a = el.parentElement; a && a !== p; a = a.parentElement) {
          const cs = getComputedStyle(a);
          if ((cs.overflowX === 'auto' || cs.overflowX === 'scroll') && a.scrollWidth > a.clientWidth + 1) return a;
        }
        return null;
      };
      // conteúdo de um <details> fechado não aparece (o navegador ainda calcula a caixa)
      const escondido = (el: Element) => {
        const d = el.closest('details:not([open])');
        return !!d && !el.closest('summary');
      };
      const nome = (el: Element) => `${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.split(' ')[0] : ''}`;
      for (const el of p.querySelectorAll<HTMLElement>('*')) {
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || el.closest('.visualmente-oculto') || escondido(el)) continue;
        const r = el.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) continue;
        const caixa = rolavel(el)?.getBoundingClientRect() ?? r;
        if (!dentro(caixa, pr)) {
          problemas.push(
            `pág. ${p.dataset.pagina}: ${nome(el)} em ${Math.round(caixa.top - pr.top)}..${Math.round(caixa.bottom - pr.top)} (altura ${Math.round(pr.height)}), ${Math.round(caixa.left - pr.left)}..${Math.round(caixa.right - pr.left)} (largura ${Math.round(pr.width)}): "${(el.textContent ?? '').trim().slice(0, 40)}"`,
          );
        }
      }
      const andar = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
      for (let n = andar.nextNode() as Text | null; n; n = andar.nextNode() as Text | null) {
        if (!n.data.trim()) continue;
        const pai = n.parentElement!;
        if (pai.closest('.visualmente-oculto') || escondido(pai)) continue;
        // números decorativos gigantes (abertura de parte): conferidos pela caixa do elemento,
        // não pela altura da fonte (que reserva espaço vazio acima do algarismo)
        const decorativo = !!pai.closest('[aria-hidden="true"]');
        const cs = getComputedStyle(pai);
        if (cs.visibility === 'hidden') continue;
        const faixa = document.createRange();
        faixa.selectNodeContents(n);
        const rects = [...faixa.getClientRects()].filter((r) => r.width > 0 && r.height > 0);
        if (!rects.length) continue; // não renderizado (dentro de gabarito fechado)
        const caixaRolavel = rolavel(pai)?.getBoundingClientRect();
        for (const r of rects) {
          if (!decorativo && !dentro(caixaRolavel ?? r, pr)) {
            problemas.push(`pág. ${p.dataset.pagina}: linha "${n.data.trim().slice(0, 40)}" em ${Math.round(r.top - pr.top)}..${Math.round(r.bottom - pr.top)} de ${Math.round(pr.height)}`);
            break;
          }
        }
        // cabeçalho de tabela repetido na página seguinte não conta duas vezes
        if (daEntrada && pai.closest('.prosa--secao') && !pai.closest('[data-repetido]')) pedacos.push(n.data);
      }
    }
    return {
      problemas,
      texto: pedacos.join(' '),
      paginas: visiveis.map((p) => Number(p.dataset.pagina)),
      total: Number(document.querySelector<HTMLElement>('[data-livro]')?.dataset.viradas ?? 0),
      daEntrada: visiveis.filter((p) => p.dataset.entrada === entrada).map((p) => Number(p.dataset.k)),
    };
  }, entrada);
}

/**
 * Percorre todas as viradas de uma página do livro (a aberta agora): Home leva
 * à primeira página dela, e a seta segue até a última (a dupla pode ter também
 * o fim da anterior ou o começo da seguinte: o texto conta só as páginas dela).
 */
export async function percorrerViradas(page: Page, aCada: (v: Verificacao) => void) {
  const entrada = await page.evaluate(() => location.pathname);
  await page.keyboard.press('Home');
  await page.waitForFunction((e) => location.pathname === e && [...document.querySelectorAll<HTMLElement>('.pagina[data-visivel]')].some((p) => p.dataset.entrada === e && p.dataset.k === '0'), entrada, { timeout: 5_000 });
  const vistas = new Set<string>();
  const total = await page.evaluate((e) => document.querySelectorAll(`.livro__paginas[data-entrada="${e}"] .pagina`).length, entrada);
  for (let i = 0; i < 200; i++) {
    const v = await verificarViradaAtual(page, entrada);
    const chave = v.daEntrada.join(',');
    if (!v.daEntrada.length || vistas.has(chave)) break;
    vistas.add(chave);
    aCada(v);
    if (v.daEntrada.includes(total - 1)) break;
    const antes = await page.evaluate(() => document.querySelector<HTMLElement>('[data-livro]')!.dataset.virada);
    await page.evaluate(() => (document.querySelector('[data-virar="proxima"]') as HTMLButtonElement).click());
    await page.waitForFunction((a) => document.querySelector<HTMLElement>('[data-livro]')!.dataset.virada !== a, antes, { timeout: 5_000 });
  }
  return vistas.size;
}

export async function semMovimento(page: Page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
}

export function coletarErros(page: Page) {
  const erros: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') erros.push(`console: ${m.text()}`);
  });
  page.on('pageerror', (e) => erros.push(`página: ${e.message}`));
  return erros;
}

export async function irParaSecao(page: Page, url: string) {
  await page.goto(url);
  await esperarLivro(page);
  await expect(page.locator('[data-livro]')).toHaveAttribute('data-pronto', 'true');
}

export type Tela = {
  modo: string;
  problemas: string[];
  paginas: number[];
  total: number;
  status: string;
  numeros: string[];
};

/**
 * Confere a tela do leitor como a pessoa vê agora, em qualquer modo:
 *  - nenhum bloco de texto, título ou figura sobreposto a outro;
 *  - nada fora da sua página (paginado) nem além da largura da tela;
 *  - nenhuma página visível vazia;
 *  - conteúdo do livro sem invadir o cabeçalho, as abas e a barra inferior.
 */
export function verificarTela(page: Page): Promise<Tela> {
  return page.evaluate(() => {
    const problemas: string[] = [];
    const livro = document.querySelector<HTMLElement>('[data-livro]');
    const modo = livro?.dataset.modo ?? 'sem-livro';
    const area = document.querySelector<HTMLElement>('[data-texto]');
    const TOL = 2;
    const vw = document.documentElement.clientWidth;
    const nome = (el: Element) => {
      const c = typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/)[0] : '';
      return `${el.tagName.toLowerCase()}${c} "${(el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 30)}"`;
    };
    const oculto = (el: Element): boolean => {
      if (el.closest('.visualmente-oculto, [hidden], [data-folga]')) return true;
      const d = el.closest('details:not([open])');
      if (d && !el.closest('summary')) return true;
      for (let a: Element | null = el; a; a = a.parentElement) {
        const cs = getComputedStyle(a);
        if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return true;
      }
      return false;
    };
    const rolavel = (el: Element, ate: Element) => {
      for (let a = el.parentElement; a && a !== ate; a = a.parentElement) {
        const cs = getComputedStyle(a);
        if ((cs.overflowX === 'auto' || cs.overflowX === 'scroll') && a.scrollWidth > a.clientWidth + 1) return a;
      }
      return null;
    };
    const visivelNaTela = (r: DOMRect) => r.bottom > 0 && r.top < innerHeight && r.width > 0 && r.height > 0;

    // Blocos: elementos de bloco com texto próprio, imagens e figuras
    const blocos = (raiz: Element) => {
      const lista: { el: Element; r: DOMRect }[] = [];
      for (const el of raiz.querySelectorAll('*')) {
        if (oculto(el)) continue;
        const cs = getComputedStyle(el);
        const midia = /^(IMG|SVG|CANVAS|VIDEO)$/i.test(el.tagName) && !el.closest('button, a, summary, .marcador');
        const textoProprio = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim());
        if (!midia && (cs.display.startsWith('inline') || !textoProprio)) continue;
        if (el.closest('svg') && el.tagName.toLowerCase() !== 'svg') continue;
        let r = el.getBoundingClientRect();
        // dentro de uma tabela larga com rolagem lateral, só conta a parte que aparece
        const caixa = rolavel(el, raiz)?.getBoundingClientRect();
        if (caixa) {
          const esq = Math.max(r.left, caixa.left), dir = Math.min(r.right, caixa.right);
          const topo = Math.max(r.top, caixa.top), base = Math.min(r.bottom, caixa.bottom);
          if (dir - esq < 1 || base - topo < 1) continue;
          r = new DOMRect(esq, topo, dir - esq, base - topo);
        }
        if (r.width < 1 || r.height < 1) continue;
        lista.push({ el, r });
      }
      return lista;
    };
    const sobrepostos = (lista: { el: Element; r: DOMRect }[], onde: string) => {
      for (let i = 0; i < lista.length; i++) {
        for (let j = i + 1; j < lista.length; j++) {
          const a = lista[i], b = lista[j];
          if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
          const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
          const h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
          if (w > TOL && h > TOL) problemas.push(`${onde}: ${nome(a.el)} sobreposto a ${nome(b.el)}`);
        }
      }
    };

    const paginas = [...document.querySelectorAll<HTMLElement>('.pagina[data-visivel]')];
    if (modo === 'paginado' && area) {
      const ar = area.getBoundingClientRect();
      for (const p of paginas) {
        const pr = p.getBoundingClientRect();
        const onde = `pág. ${p.dataset.pagina}`;
        if (pr.top < ar.top - TOL || pr.bottom > ar.bottom + TOL || pr.left < ar.left - TOL || pr.right > ar.right + TOL) problemas.push(`${onde} fora da área de leitura`);
        const lista = blocos(p);
        if (!lista.length) problemas.push(`${onde} vazia`);
        for (const { el, r } of lista) {
          const c = rolavel(el, p)?.getBoundingClientRect() ?? r;
          if (c.top < pr.top - TOL || c.bottom > pr.bottom + TOL || c.left < pr.left - TOL || c.right > pr.right + TOL)
            problemas.push(`${onde}: ${nome(el)} cortado (${Math.round(c.top - pr.top)}..${Math.round(c.bottom - pr.top)} de ${Math.round(pr.height)})`);
        }
        sobrepostos(lista, onde);
      }
    } else if (area) {
      const lista = blocos(area).filter((b) => visivelNaTela(b.r));
      if (!lista.length) problemas.push('tela sem conteúdo');
      for (const { el, r } of lista) {
        const c = rolavel(el, area)?.getBoundingClientRect() ?? r;
        if (c.left < -TOL || c.right > vw + TOL) problemas.push(`${nome(el)} passa da largura da tela (${Math.round(c.left)}..${Math.round(c.right)} de ${vw})`);
      }
      sobrepostos(lista, 'tela');
    }
    if (document.documentElement.scrollWidth > vw + 1) problemas.push(`rolagem lateral: ${document.documentElement.scrollWidth} > ${vw}`);

    // Conteúdo do livro sem invadir as partes fixas da tela
    if (area) {
      const fixos = ['.cabecalho', '.controles', '.abas'].map((s) => document.querySelector(s)).filter((e): e is Element => !!e && !oculto(e));
      const conteudo = blocos(area).filter((b) => visivelNaTela(b.r) && (modo !== 'paginado' || b.el.closest('.pagina[data-visivel]')));
      for (const f of fixos) {
        const fr = f.getBoundingClientRect();
        for (const { el, r } of conteudo) {
          const w = Math.min(r.right, fr.right) - Math.max(r.left, fr.left);
          const h = Math.min(r.bottom, fr.bottom) - Math.max(r.top, fr.top);
          // no modo corrido o texto passa por baixo do cabeçalho e da barra ao rolar: conta só o que é fixo dentro do livro
          if (w > TOL && h > TOL && (modo === 'paginado' || getComputedStyle(el).position === 'fixed')) problemas.push(`${nome(el)} invade ${nome(f).split(' ')[0]}`);
        }
      }
    }
    return {
      modo,
      problemas,
      paginas: paginas.map((p) => Number(p.dataset.pagina)),
      total: document.querySelectorAll('.pagina').length,
      status: document.querySelector('[data-status-paginas]')?.textContent?.trim() ?? '',
      numeros: [...document.querySelectorAll<HTMLElement>('[data-num-esq], [data-num-dir]')].filter((n) => !oculto(n)).map((n) => n.textContent!.trim()),
    };
  });
}
