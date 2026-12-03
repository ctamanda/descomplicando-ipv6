/**
 * Abrir e fechar o manual no celular em pé (scripts/celular.ts), como no
 * protótipo aprovado: a miniatura abre no centro, folheia até o meio, dá zoom
 * na página da direita e termina igual ao leitor; o fechar faz o caminho
 * inverso até a capa da página inicial.
 */
import { expect, test, type Page } from '@playwright/test';
import { coletarErros, esperarLivro } from './utilitarios';

const ehCelular = (nome: string) => nome.startsWith('iphone');

type Quadro = { t: number; folhas: number[][]; base: number[] | null; fundos: string[]; props: string[]; capa: number[] | null; capaVisivel: boolean; quantasFolhas: number; progresso: number };

/** Amostra, a cada quadro: a caixa de cada folha e da página de baixo, a cor das folhas e as propriedades animadas. */
async function amostrar(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { __q: unknown[] };
    w.__q = [];
    const t0 = performance.now();
    const caixa = (el: Element) => {
      const r = el.getBoundingClientRect();
      return [r.left, r.top, r.width, r.height];
    };
    const passo = () => {
      const cena = document.querySelector('.abrindo--celular');
      const capa = document.querySelector('.capa__frente');
      w.__q.push({
        t: performance.now() - t0,
        folhas: cena ? [...cena.querySelectorAll('.abrindo__folha')].map(caixa) : [],
        base: cena ? caixa(cena.querySelector('.celular__base')!) : null,
        fundos: cena ? [...cena.querySelectorAll('.abrindo__face:not(.abrindo__contracapa)')].map((f) => getComputedStyle(f).backgroundColor) : [],
        props: document.getAnimations().flatMap((a) => ((a.effect as KeyframeEffect).getKeyframes?.() ?? []).flatMap((k) => Object.keys(k))),
        capa: capa ? caixa(capa) : null,
        capaVisivel: !!capa && getComputedStyle(capa).visibility !== 'hidden',
        quantasFolhas: cena ? cena.querySelectorAll('.abrindo__folha').length : 0,
        // a linha de progresso do leitor, como aparece na tela (opacidade dela e de quem está por fora)
        progresso: (() => {
          const el = document.querySelector('.livro__progresso');
          if (!el || getComputedStyle(el).display === 'none') return 0;
          let op = 1;
          for (let e: Element | null = el; e && e !== document.documentElement; e = e.parentElement) op *= Number(getComputedStyle(e).opacity);
          return op;
        })(),
      });
      if (performance.now() - t0 < 4000) requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
  });
}
const quadros = (page: Page) => page.evaluate(() => (window as unknown as { __q: Quadro[] }).__q);

const PERMITIDAS = ['transform', 'opacity', 'offset', 'easing', 'composite', 'computedOffset'];

test.describe('celular em pé: abrir e fechar', () => {
  test.beforeEach(({}, info) => test.skip(!ehCelular(info.project.name), 'só no celular'));

  test('abrir: inteiro e centralizado na tela até o zoom, e termina igual ao leitor', async ({ page }) => {
    const erros = coletarErros(page);
    await page.goto('./');
    await page.waitForLoadState('networkidle');
    await amostrar(page);
    await page.locator('.capa__frente').click();
    await expect(page).toHaveURL(/manual/, { timeout: 8_000 });
    await expect(page.locator('.abrindo')).toHaveCount(0, { timeout: 6_000 });
    await esperarLivro(page);
    const a = (await quadros(page)).filter((q) => q.folhas.length);
    expect(a.length, 'abre animado').toBeGreaterThan(20);
    const largura = page.viewportSize()!.width;
    const altura = page.viewportSize()!.height;
    const t0 = a[0].t;
    // até o zoom (1450 ms): todas as folhas dentro da tela e o livro centralizado
    const antesDoZoom = a.filter((q) => q.t - t0 > 150 && q.t - t0 < 1400);
    expect(antesDoZoom.length).toBeGreaterThan(10);
    for (const q of antesDoZoom) {
      const caixas = [...q.folhas, q.base!];
      const esq = Math.min(...caixas.map((c) => c[0]));
      const dir = Math.max(...caixas.map((c) => c[0] + c[2]));
      const topo = Math.min(...caixas.map((c) => c[1]));
      const baixo = Math.max(...caixas.map((c) => c[1] + c[3]));
      const quando = `${Math.round(q.t - t0)} ms`;
      expect(esq, `esquerda em ${quando}`).toBeGreaterThanOrEqual(0);
      expect(dir, `direita em ${quando}`).toBeLessThanOrEqual(largura);
      expect(topo, `topo em ${quando}`).toBeGreaterThanOrEqual(0);
      expect(baixo, `baixo em ${quando}`).toBeLessThanOrEqual(altura);
      expect(Math.abs((esq + dir) / 2 - largura / 2), `centro em ${quando}`).toBeLessThanOrEqual(largura * 0.12);
    }
    // no fim, a página da direita ocupa exatamente a tela de leitura
    const fim = a.at(-1)!.base!;
    const cab = (await page.locator('.cabecalho').boundingBox())!;
    const barra = (await page.locator('[data-controles]').first().boundingBox())!;
    expect(Math.abs(fim[0])).toBeLessThanOrEqual(1);
    expect(Math.abs(fim[2] - largura)).toBeLessThanOrEqual(1);
    expect(Math.abs(fim[1] - (cab.y + cab.height))).toBeLessThanOrEqual(1);
    expect(Math.abs(fim[1] + fim[3] - barra.y)).toBeLessThanOrEqual(1);
    // cerca de 2 s
    expect(a.at(-1)!.t - t0).toBeLessThan(2600);
    // folhas leves: no máximo 4 (a capa e 3 folhas lisas)
    expect(Math.max(...a.map((q) => q.quantasFolhas))).toBeLessThanOrEqual(4);
    // nada da interface do leitor antes de a animação terminar: a linha de progresso fica escondida
    // (nos últimos quadros, com o zoom já terminado, o leitor de verdade aparece por baixo e a linha começa o fade)
    for (const q of a.slice(0, -4)) expect(q.progresso, `linha de progresso à vista em ${Math.round(q.t - t0)} ms`).toBeLessThan(0.01);
    // só transform e opacity
    for (const p of new Set(a.flatMap((q) => q.props))) expect(PERMITIDAS).toContain(p);
    expect(erros).toEqual([]);
  });

  test('as folhas têm a cor do papel do tema (nunca brancas no escuro)', async ({ page }, info) => {
    await page.goto('./');
    await page.waitForLoadState('networkidle');
    const papel = await page.evaluate(() => {
      const d = document.createElement('div');
      d.style.background = 'var(--pagina)';
      document.body.append(d);
      const c = getComputedStyle(d).backgroundColor;
      d.remove();
      return c;
    });
    const escuro = info.project.name.endsWith('escuro');
    await amostrar(page);
    await page.locator('.capa__frente').click();
    await expect(page.locator('.abrindo')).toHaveCount(0, { timeout: 8_000 });
    const fundos = new Set((await quadros(page)).flatMap((q) => q.fundos).filter((c) => c !== 'rgba(0, 0, 0, 0)'));
    expect(fundos.size).toBeGreaterThan(0);
    for (const c of fundos) expect(c).toBe(papel);
    if (escuro) expect(papel).not.toBe('rgb(255, 255, 255)');
  });

  test('fechar pela logo: o livro volta exatamente para o lugar da capa', async ({ page }) => {
    const erros = coletarErros(page);
    await page.goto('manual/parte-3/3-5-representacao-e-abreviacao-de-enderecos/');
    await esperarLivro(page);
    await amostrar(page);
    await page.locator('.cabecalho .marca').first().click();
    await expect(page).toHaveURL(/\/descomplicando-ipv6\/$/);
    await expect(page.locator('.abrindo')).toHaveCount(0, { timeout: 5_000 });
    const a = (await quadros(page)).filter((q) => q.folhas.length);
    expect(a.length, 'fecha animado').toBeGreaterThan(10);
    expect(a.at(-1)!.t - a[0].t).toBeLessThan(1800);
    for (const q of a) expect(q.capaVisivel, `capa real visível em ${Math.round(q.t)} ms`).toBe(false);
    const fim = a.at(-1)!;
    for (let i = 0; i < 4; i++) expect(Math.abs(fim.folhas[0][i] - fim.capa![i]), `coordenada ${i}`).toBeLessThanOrEqual(1.5);
    for (const p of new Set(a.flatMap((q) => q.props))) expect(PERMITIDAS).toContain(p);
    await expect(page.locator('.capa__frente')).toBeVisible();
    expect(erros).toEqual([]);
  });

  test('reduzir movimento: só um fade, nos dois sentidos', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('./');
    await page.waitForLoadState('networkidle');
    await amostrar(page);
    await page.locator('.capa__frente').click();
    await expect(page).toHaveURL(/manual/, { timeout: 8_000 });
    await esperarLivro(page);
    await expect(page.locator('.abrindo')).toHaveCount(0, { timeout: 3_000 });
    expect((await quadros(page)).some((q) => q.folhas.length)).toBe(false);
    await amostrar(page);
    await page.locator('.cabecalho .marca').first().click();
    await expect(page).toHaveURL(/\/descomplicando-ipv6\/$/);
    await expect(page.locator('.abrindo')).toHaveCount(0, { timeout: 3_000 });
    expect((await quadros(page)).some((q) => q.folhas.length)).toBe(false);
    await expect(page.locator('.capa__frente')).toBeVisible();
  });
});
