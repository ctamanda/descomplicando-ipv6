/**
 * Fechar o manual: ao sair do leitor para a página inicial, o livro fecha e
 * volta para a capa (scripts/fechar.ts), em vez de pular.
 */
import { expect, test, type Page } from '@playwright/test';
import { coletarErros, esperarLivro, irParaSecao } from './utilitarios';

const ehCelular = (nome: string) => nome.startsWith('iphone');

/** Amostra, a cada quadro, a cena do fechar: caixa do livro animado, capa real e propriedades animadas. */
async function amostrar(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { __fechar: { t: number; livro: number[] | null; capa: number[] | null; capaVisivel: boolean; imagem: boolean; props: string[] }[] };
    w.__fechar = [];
    const t0 = performance.now();
    const caixa = (el: Element) => {
      const r = el.getBoundingClientRect();
      return [r.left, r.top, r.width, r.height];
    };
    const passo = () => {
      const cena = document.querySelector('.fechando');
      const capa = document.querySelector('.capa__frente');
      w.__fechar.push({
        t: performance.now() - t0,
        livro: cena ? caixa(cena.querySelector('.abrindo__folha')!) : null,
        capa: capa ? caixa(capa) : null,
        capaVisivel: !!capa && getComputedStyle(capa).visibility !== 'hidden',
        imagem: !!cena?.querySelector<HTMLImageElement>('.abrindo__imagem')?.src,
        props: document.getAnimations().flatMap((a) => ((a.effect as KeyframeEffect).getKeyframes?.() ?? []).flatMap((k) => Object.keys(k))),
      });
      if (performance.now() - t0 < 3000) requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
  });
}
type Amostra = { t: number; livro: number[] | null; capa: number[] | null; capaVisivel: boolean; imagem: boolean; props: string[] };

async function conferirFechar(page: Page) {
  await expect(page).toHaveURL(/\/descomplicando-ipv6\/$/);
  await expect(page.locator('.fechando')).toHaveCount(0, { timeout: 5_000 });
  await page.waitForTimeout(200);
  const a: Amostra[] = await page.evaluate(() => (window as unknown as { __fechar: Amostra[] }).__fechar);
  const com = a.filter((x) => x.livro);
  expect(com.length, 'o livro fecha animado (não pula)').toBeGreaterThan(10);
  // a capa fica por fora
  expect(com.some((x) => x.imagem)).toBe(true);
  // cerca de 1 s (folga para a página inicial carregar)
  expect(com.at(-1)!.t - com[0].t).toBeLessThan(1800);
  // a capa real só aparece quando a animada sai, exatamente no mesmo lugar
  for (const x of com) expect(x.capaVisivel, `capa real visível durante a animação (${Math.round(x.t)} ms)`).toBe(false);
  const fim = com.at(-1)!;
  for (let i = 0; i < 4; i++) expect(Math.abs(fim.livro![i] - fim.capa![i]), `coordenada ${i}`).toBeLessThanOrEqual(1.5);
  await expect(page.locator('.capa__frente')).toBeVisible();
  // só transform e opacity
  for (const p of new Set(a.flatMap((x) => x.props))) expect(['transform', 'opacity', 'offset', 'easing', 'composite', 'computedOffset']).toContain(p);
}

test('computador: pela logo, o livro fecha e volta para a capa da página inicial', async ({ page }, info) => {
  test.skip(ehCelular(info.project.name), 'no celular: abrir e fechar do celular');
  const erros = coletarErros(page);
  await irParaSecao(page, 'manual/parte-3/3-5-representacao-e-abreviacao-de-enderecos/');
  await amostrar(page);
  await page.locator('.cabecalho .marca').first().click();
  await conferirFechar(page);
  expect(erros).toEqual([]);
});

test('computador: a seta da última página fecha o livro', async ({ page }, info) => {
  test.skip(ehCelular(info.project.name), 'no celular: abrir e fechar do celular');
  await page.goto('referencias/');
  await esperarLivro(page);
  await page.keyboard.press('End');
  const seta = page.locator('[data-virar="proxima"]');
  for (let i = 0; i < 4 && (await seta.getAttribute('aria-label')) !== 'Fechar o livro'; i++) {
    await seta.click();
    await page.waitForTimeout(900);
  }
  await expect(seta).toHaveAttribute('aria-label', 'Fechar o livro');
  await amostrar(page);
  await seta.click();
  await conferirFechar(page);
});

test('computador: dos Exercícios, a logo também fecha o livro', async ({ page }, info) => {
  test.skip(ehCelular(info.project.name), 'no celular: abrir e fechar do celular');
  await page.goto('exercicios/');
  await esperarLivro(page);
  await amostrar(page);
  await page.locator('.cabecalho .marca').first().click();
  await conferirFechar(page);
});

test('computador, reduzir movimento: só um fade até a página inicial', async ({ page }, info) => {
  test.skip(ehCelular(info.project.name), 'no celular: abrir e fechar do celular');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await irParaSecao(page, 'manual/parte-2/2-1-o-que-e-ipv6/');
  await page.locator('.cabecalho .marca').first().click();
  await expect(page).toHaveURL(/\/descomplicando-ipv6\/$/);
  expect(await page.locator('.fechando .abrindo__folha').count()).toBe(0);
  await expect(page.locator('.fechando')).toHaveCount(0, { timeout: 3_000 });
  await expect(page.locator('.capa__frente')).toBeVisible();
});
