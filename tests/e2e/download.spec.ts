/** Download do manual (Apêndice D): PDF e EPUB baixam de verdade. */
import { expect, test } from '@playwright/test';
import { esperarLivro } from './utilitarios';

for (const formato of ['pdf', 'epub'] as const) {
  test(`baixar o ${formato.toUpperCase()}`, async ({ page, request }) => {
    await page.goto('download/');
    await esperarLivro(page);
    // no livro, o botão pode estar na página seguinte: vira até ele
    const seletor = `a[download][href$=".${formato}"]`;
    for (let i = 0; i < 3 && !(await page.locator(seletor).first().isVisible()); i++) {
      await page.keyboard.press('ArrowRight');
      await page.waitForTimeout(700);
    }
    const link = page.locator(seletor).first();
    await expect(link).toBeVisible();
    // o arquivo existe, é do tipo certo e não está vazio
    const href = (await link.getAttribute('href'))!;
    const r = await request.get(new URL(href, page.url()).href);
    expect(r.status()).toBe(200);
    const corpo = await r.body();
    expect(corpo.length).toBeGreaterThan(50_000);
    if (formato === 'pdf') expect(corpo.subarray(0, 5).toString()).toBe('%PDF-');
    else {
      expect(corpo.subarray(0, 2).toString()).toBe('PK'); // EPUB é um zip
      expect(corpo.subarray(30, 58).toString()).toBe('mimetypeapplication/epub+zip');
    }
    // clicar baixa o arquivo com o nome certo
    const [baixado] = await Promise.all([page.waitForEvent('download'), link.click()]);
    expect(baixado.suggestedFilename()).toMatch(new RegExp(`\\.${formato}$`));
  });
}
