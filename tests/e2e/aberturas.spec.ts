/** Aberturas de parte: número, título, "Antes de começar" e a lista, sem nada sobreposto. */
import { expect, test } from '@playwright/test';
import { esperarLivro, semMovimento, verificarTela } from './utilitarios';

for (const n of [1, 2, 3, 4, 5, 6]) {
  test(`abertura da Parte ${n} sem sobreposição`, async ({ page }) => {
    await semMovimento(page);
    await page.goto(`manual/parte-${n}/`);
    await esperarLivro(page);
    const tela = await verificarTela(page);
    expect(tela.problemas).toEqual([]);
    // o título fica no fluxo da página, abaixo do número
    const numero = (await page.locator('.abertura__numero').boundingBox())!;
    const titulo = (await page.locator('.titulo-parte').boundingBox())!;
    expect(titulo.y).toBeGreaterThanOrEqual(numero.y + numero.height - 2);
  });
}
