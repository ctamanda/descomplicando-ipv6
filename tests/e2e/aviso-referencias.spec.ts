/**
 * Página em branco logo depois do Apêndice D (Download), no computador: um
 * aviso de que as Referências vêm na próxima página. Só onde essa página
 * existe (quando o Download acaba numa página da esquerda).
 */
import { expect, test } from '@playwright/test';
import { esperarLivro, semMovimento } from './utilitarios';

test('na página em branco depois do Download: "Na próxima página: Referências", com a seta', async ({ page }, info) => {
  test.skip(info.project.name.startsWith('iphone'), 'só no livro do computador');
  await semMovimento(page);
  await page.goto('download/');
  await esperarLivro(page);
  const download = page.locator('.livro__paginas[data-entrada$="/download/"] .pagina');
  const termina = await page.evaluate(() => {
    const ps = [...document.querySelectorAll<HTMLElement>('.livro__paginas[data-entrada$="/download/"] .pagina')];
    const ultima = ps.at(-1)!;
    return { visivel: ultima.hasAttribute('data-visivel'), esquerda: parseFloat(ultima.style.left) < 1 };
  });
  await page.keyboard.press('End');
  const aviso = page.locator('[data-aviso-proxima]');
  if (!termina.esquerda) {
    // o Download ocupa as duas páginas da dupla: não há página em branco nem aviso
    await expect(aviso).toBeHidden();
    return;
  }
  void download;
  await expect(aviso).toBeVisible();
  await expect(aviso.locator('.aviso-proxima__rotulo')).toHaveText(/na próxima página/i);
  await expect(aviso.locator('.aviso-proxima__titulo')).toHaveText('Referências');
  await expect(aviso).toContainText('Os livros, artigos e RFCs usados para escrever este manual.');
  await expect(aviso.locator('.aviso-proxima__seta')).toBeVisible();
  // fica na página da direita, centralizado nela
  const livro = (await page.locator('[data-texto]').boundingBox())!;
  const caixa = (await aviso.boundingBox())!;
  expect(caixa.x).toBeGreaterThan(livro.x + livro.width / 2 - 2);
  const titulo = (await aviso.locator('.aviso-proxima__titulo').boundingBox())!;
  expect(Math.abs(titulo.x + titulo.width / 2 - (caixa.x + caixa.width / 2))).toBeLessThan(3);
  // com "reduzir movimento", a seta fica parada
  expect(await aviso.locator('.aviso-proxima__seta').evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
  // virar a página normalmente leva às Referências, e o aviso sai
  await page.keyboard.press('ArrowRight');
  await expect(page).toHaveURL(/referencias/);
  await expect(aviso).toBeHidden();
});

test('a seta desliza devagar quando o movimento é permitido', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-1920-claro', 'basta uma tela com a página em branco');
  await page.goto('download/');
  await esperarLivro(page);
  const seta = page.locator('[data-aviso-proxima] .aviso-proxima__seta');
  await expect(seta).toBeVisible();
  const anim = await seta.evaluate((el) => ({ nome: getComputedStyle(el).animationName, duracao: getComputedStyle(el).animationDuration, vezes: getComputedStyle(el).animationIterationCount }));
  expect(anim.nome).not.toBe('none');
  expect(anim.duracao).toBe('2s');
  expect(anim.vezes).toBe('infinite');
});
