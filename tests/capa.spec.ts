/** Capa: centralizada (no computador, ao lado da abertura), abre como um livro e mostra a primeira página. */
import { expect, test } from '@playwright/test';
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

test('ao clicar, a capa abre e aparece a primeira página do livro', async ({ page }) => {
  const erros = coletarErros(page);
  await page.goto('./');
  await page.waitForLoadState('networkidle');
  await page.locator('.capa__frente').click();
  // a cena da abertura: a capa gira, as folhas passam, a luz sobe
  await expect(page.locator('.abertura')).toHaveCount(1, { timeout: 3_000 });
  await expect(page.locator('.abertura__capa')).toHaveCount(1);
  expect(await page.locator('.abertura__folha').count()).toBeGreaterThanOrEqual(4);
  await page.waitForURL(/\/manual\/$/, { timeout: 8_000 });
  await expect(page.locator('.abertura')).toHaveCount(0, { timeout: 4_000 });
  await esperarLivro(page);
  await expect(page.locator('html')).not.toHaveAttribute('data-abrindo-capa', '');
  await expect(page.locator('[data-livro]')).toBeVisible();
  await expect(page.locator('.pagina[data-pagina="1"]')).toHaveAttribute('data-visivel', '');
  await expect(page.locator('.pagina[data-pagina="1"] h1')).toBeVisible();
  // recarregar não passa pela capa de novo
  await page.reload();
  await esperarLivro(page);
  await expect(page.locator('.abertura')).toHaveCount(0);
  expect(erros).toEqual([]);
});

test('com movimento reduzido, o livro aparece aberto direto', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  await page.waitForLoadState('networkidle');
  await page.locator('.capa__frente').click();
  await page.waitForURL(/\/manual\/$/);
  await esperarLivro(page);
  await expect(page.locator('.abertura')).toHaveCount(0);
  await expect(page.locator('.pagina[data-pagina="1"]')).toHaveAttribute('data-visivel', '');
});

test('um clique durante a abertura pula direto para o manual', async ({ page }) => {
  await page.goto('./');
  await page.waitForLoadState('networkidle');
  await page.locator('.capa__frente').click();
  await expect(page.locator('.abertura')).toHaveCount(1);
  await page.mouse.click(10, 300);
  await page.waitForURL(/\/manual\/$/, { timeout: 2_000 });
});
