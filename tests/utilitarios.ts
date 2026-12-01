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

export type Verificacao = { problemas: string[]; texto: string; paginas: number[]; total: number };

/**
 * Confere as páginas visíveis agora: cada página inteira dentro da área de
 * leitura, e cada elemento e cada linha de texto inteiros dentro da sua página.
 * Devolve também o texto visível do conteúdo da seção (.prosa--secao).
 */
export function verificarViradaAtual(page: Page): Promise<Verificacao> {
  return page.evaluate(() => {
    const area = document.querySelector<HTMLElement>('[data-texto]')!;
    const ar = area.getBoundingClientRect();
    const problemas: string[] = [];
    const pedacos: string[] = [];
    const visiveis = [...document.querySelectorAll<HTMLElement>('.pagina[data-visivel]')];
    const TOL = 1.5;
    const dentro = (r: DOMRect, c: DOMRect) =>
      r.top >= c.top - TOL && r.bottom <= c.bottom + TOL && r.left >= c.left - TOL && r.right <= c.right + TOL;
    for (const p of visiveis) {
      const pr = p.getBoundingClientRect();
      if (!dentro(pr, ar)) problemas.push(`página ${p.dataset.pagina} fora da área visível`);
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
        const cs = getComputedStyle(pai);
        if (cs.visibility === 'hidden') continue;
        const faixa = document.createRange();
        faixa.selectNodeContents(n);
        const rects = [...faixa.getClientRects()].filter((r) => r.width > 0 && r.height > 0);
        if (!rects.length) continue; // não renderizado (dentro de gabarito fechado)
        const caixaRolavel = rolavel(pai)?.getBoundingClientRect();
        for (const r of rects) {
          if (!dentro(caixaRolavel ?? r, pr)) {
            problemas.push(`pág. ${p.dataset.pagina}: linha "${n.data.trim().slice(0, 40)}" em ${Math.round(r.top - pr.top)}..${Math.round(r.bottom - pr.top)} de ${Math.round(pr.height)}`);
            break;
          }
        }
        // cabeçalho de tabela repetido na página seguinte não conta duas vezes
        if (pai.closest('.prosa--secao') && !pai.closest('[data-repetido]')) pedacos.push(n.data);
      }
    }
    return {
      problemas,
      texto: pedacos.join(' '),
      paginas: visiveis.map((p) => Number(p.dataset.pagina)),
      total: document.querySelectorAll('.pagina').length,
    };
  });
}

/** Percorre todas as viradas da seção (pela régua do teclado: Home e seta direita). */
export async function percorrerViradas(page: Page, aCada: (v: Verificacao) => void) {
  await page.keyboard.press('Home');
  const vistas = new Set<string>();
  for (let i = 0; i < 200; i++) {
    const v = await verificarViradaAtual(page);
    const chave = v.paginas.join(',');
    if (vistas.has(chave)) break;
    vistas.add(chave);
    aCada(v);
    if (v.paginas.includes(v.total)) break;
    await page.evaluate(() => (document.querySelector('[data-virar="proxima"]') as HTMLButtonElement).click());
    await page.waitForFunction((antes) => {
      const atuais = [...document.querySelectorAll<HTMLElement>('.pagina[data-visivel]')].map((p) => p.dataset.pagina).join(',');
      return atuais !== antes;
    }, chave, { timeout: 5_000 });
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
