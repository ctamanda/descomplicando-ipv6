/** Capa: centralizada (no computador, ao lado da abertura), abre como um livro e mostra a primeira página. */
import { expect, test, type Page } from '@playwright/test';
import { coletarErros, esperarLivro } from './utilitarios';

test('a capa fica no centro da área abaixo do cabeçalho', async ({ page }) => {
  await page.goto('./');
  await page.waitForLoadState('networkidle');
  const capa = (await page.locator('.capa__frente').boundingBox())!;
  const cabecalho = (await page.locator('.cabecalho').boundingBox())!;
  const largura = await page.evaluate(() => document.documentElement.clientWidth);
  const alturaTela = await page.evaluate(() => window.visualViewport?.height ?? window.innerHeight);
  const centroX = capa.x + capa.width / 2;
  if (largura >= 1024) {
    // computador: a capa à esquerda e a abertura à direita, tudo na primeira tela
    const titulo = (await page.locator('.inicio__titulo').boundingBox())!;
    expect(centroX, 'capa na metade esquerda').toBeLessThan(largura / 2);
    expect(titulo.x, 'título à direita da capa').toBeGreaterThan(capa.x + capa.width);
    expect(titulo.y + titulo.height, 'título na primeira tela').toBeLessThanOrEqual(alturaTela);
    await expect(page.locator('.inicio__numeros')).toBeVisible();
    await expect(page.locator('[data-continuar]')).toBeInViewport();
  } else {
    expect(Math.abs(centroX - largura / 2), 'centro horizontal').toBeLessThanOrEqual(2);
  }
  // a capa (com a dica embaixo) cabe e fica no meio da área visível abaixo do cabeçalho
  const topoArea = cabecalho.y + cabecalho.height;
  expect(capa.y).toBeGreaterThanOrEqual(topoArea);
  expect(capa.y + capa.height).toBeLessThanOrEqual(alturaTela);
  const folgaCima = capa.y - topoArea;
  const folgaBaixo = alturaTela - (capa.y + capa.height);
  expect(Math.abs(folgaCima - folgaBaixo), 'centro vertical (a dica fica embaixo)').toBeLessThanOrEqual(60);
});

/** Amostra, a cada quadro, a caixa do livro da cena e a do leitor (e a opacidade de cada um). */
async function amostrar(page: Page) {
  await page.evaluate(() => {
    const t0 = performance.now();
    const w = window as unknown as { __amostras: object[] };
    w.__amostras = [];
    const caixa = (el: Element) => {
      const r = el.getBoundingClientRect();
      return [r.left, r.top, r.width, r.height].map((v) => Math.round(v * 10) / 10);
    };
    const passo = () => {
      const cena = document.querySelector('.abrindo');
      const livroCena = document.querySelector('.abrindo__livro');
      const leitor = document.querySelector('[data-livro]');
      w.__amostras.push({
        t: performance.now() - t0,
        cena: livroCena ? caixa(livroCena) : null,
        // todas as animações do livro da cena já terminaram (aberto e parado)?
        parado: !!livroCena && [livroCena, ...livroCena.querySelectorAll('*')].every((el) => el.getAnimations().every((a) => a.playState === 'finished')),
        opCena: cena ? Number(getComputedStyle(cena).opacity) : 0,
        leitor: leitor ? caixa(leitor) : null,
        opLeitor: leitor ? Number(getComputedStyle(leitor).opacity) : 0,
        // tinta visível: texto da folha de rosto (cena) e texto do leitor, já com a opacidade de quem está por fora
        tintaRosto: (() => {
          const r = document.querySelector('.abrindo__rosto > *');
          if (!cena || !r) return 0;
          let op = 1;
          for (let el: Element | null = r; el && el !== document.documentElement; el = el.parentElement) op *= Number(getComputedStyle(el).opacity);
          return op;
        })(),
        tintaLeitor: (() => {
          const t = document.querySelector('[data-livro] [data-texto]');
          if (!t) return 0;
          let op = 1;
          for (let el: Element | null = t; el && el !== document.documentElement; el = el.parentElement) op *= Number(getComputedStyle(el).opacity);
          return op;
        })(),
      });
      if (performance.now() - t0 < 3000) requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
  });
}
type Amostra = { t: number; cena: number[] | null; parado: boolean; opCena: number; leitor: number[] | null; opLeitor: number; tintaRosto: number; tintaLeitor: number };

test('ao clicar, o livro vai ao centro, abre sem pular e termina exatamente sobre a dupla do leitor', async ({ page }, info) => {
  test.skip(info.project.name.startsWith('iphone'), 'no celular: celular.spec.ts (capa no celular)');
  const erros = coletarErros(page);
  await page.goto('./');
  await page.waitForLoadState('networkidle');
  await amostrar(page);
  await page.locator('.capa__frente').click();
  await expect(page.locator('.abrindo')).toHaveCount(1, { timeout: 3_000 });
  await expect(page).toHaveURL(/\/manual\/$/);
  await expect(page.locator('.abrindo')).toHaveCount(0, { timeout: 4_000 });
  await page.waitForTimeout(3_100);
  const amostras: Amostra[] = await page.evaluate(() => (window as unknown as { __amostras: Amostra[] }).__amostras);
  const com = amostras.filter((a) => a.cena);
  // cerca de 1,3 s, do clique ao leitor
  expect(com.at(-1)!.t - com[0].t).toBeLessThan(1700);
  // nunca dois textos sobrepostos: a folha de rosto some antes de o texto do leitor aparecer
  for (const a of amostras) expect(Math.min(a.tintaRosto, a.tintaLeitor), `textos sobrepostos em ${Math.round(a.t)} ms`).toBeLessThan(0.05);
  // nenhum quadro sem nada: ou a cena, ou o leitor, sempre visíveis
  for (const a of amostras.filter((x) => x.t > com[0].t)) expect(a.opCena + a.opLeitor, `quadro em ${Math.round(a.t)} ms`).toBeGreaterThan(0.9);
  // depois de abrir (animações terminadas), o livro da cena não muda mais de posição
  const parados = com.filter((a) => a.parado);
  expect(parados.length, 'o livro aberto fica parado antes do fade').toBeGreaterThan(0);
  const depois = new Set(parados.map((a) => a.cena!.join(',')));
  expect(depois.size).toBeLessThanOrEqual(1);
  // o último quadro da cena coincide com a página do leitor (no computador, a página da direita)
  const fim = com.at(-1)!;
  const leitor = fim.leitor!;
  const duas = page.viewportSize()!.width >= 1024;
  const pagina = duas ? [leitor[0] + leitor[2] / 2, leitor[1], leitor[2] / 2, leitor[3]] : leitor;
  for (let i = 0; i < 4; i++) expect(Math.abs(fim.cena![i] - pagina[i]), `coordenada ${i}`).toBeLessThanOrEqual(1);
  await esperarLivro(page);
  await expect(page.locator('html')).not.toHaveAttribute('data-abrindo-capa', '');
  await expect(page.locator('[data-livro]')).toBeVisible();
  await expect(page.locator('.pagina[data-pagina="1"]')).toHaveAttribute('data-visivel', '');
  // recarregar não passa pela capa de novo
  await page.reload();
  await esperarLivro(page);
  await expect(page.locator('.abrindo')).toHaveCount(0);
  expect(erros).toEqual([]);
});

test('com movimento reduzido, só um fade da capa para o leitor', async ({ page }, info) => {
  test.skip(info.project.name.startsWith('iphone'), 'no celular: celular.spec.ts (capa no celular)');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  await page.waitForLoadState('networkidle');
  await page.locator('.capa__frente').click();
  expect(await page.locator('.abrindo__livro').count()).toBe(0);
  await expect(page).toHaveURL(/\/manual\/$/);
  await esperarLivro(page);
  await expect(page.locator('.abrindo')).toHaveCount(0, { timeout: 3_000 });
  await expect(page.locator('.pagina[data-pagina="1"]')).toHaveAttribute('data-visivel', '');
});

test('"Continuar de onde parei": o livro abre e o leitor aparece na página salva', async ({ page }) => {
  await page.goto('manual/parte-2/2-2-por-que-o-ipv6-surgiu/');
  await esperarLivro(page);
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(900);
  await page.goto('./');
  await page.waitForLoadState('networkidle');
  await expect(page.locator('[data-continuar]')).toHaveText('Continuar de onde parei');
  await page.locator('[data-continuar]').click();
  await expect(page).toHaveURL(/2-2-por-que/);
  await expect(page.locator('.abrindo')).toHaveCount(0, { timeout: 4_000 });
  await esperarLivro(page);
  // a página salva (a segunda da seção), não a primeira
  const visiveis = await page.locator('.pagina[data-visivel]').evaluateAll((ps) => ps.map((p) => `${(p as HTMLElement).dataset.entrada}#${(p as HTMLElement).dataset.k}`));
  if (page.viewportSize()!.width >= 768) expect(visiveis.some((v) => /2-2-por-que.*#[1-9]/.test(v)), visiveis.join(' ')).toBe(true);
});
