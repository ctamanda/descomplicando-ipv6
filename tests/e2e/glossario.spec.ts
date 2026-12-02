/** Glossário (Apêndice C) e balão de definição dos termos no texto. */
import { expect, test, type Page } from '@playwright/test';
import { SECAO_COMUM, esperarLivro, irParaSecao, semMovimento } from './utilitarios';

test('as definições do glossário aparecem em texto normal, sem sublinhado pontilhado', async ({ page }) => {
  await page.goto('glossario/');
  await esperarLivro(page);
  const pontilhados = await page.evaluate(() => {
    const achados: string[] = [];
    document.querySelectorAll('[data-glossario] .verbete, [data-glossario] .verbete *').forEach((el) => {
      const cs = getComputedStyle(el);
      const linha = cs.textDecorationLine !== 'none' && cs.textDecorationStyle === 'dotted';
      const borda = cs.borderBottomStyle === 'dotted';
      if (linha || borda) achados.push(`${el.tagName}.${(el as HTMLElement).className}`);
    });
    return achados;
  });
  expect(pontilhados).toEqual([]);
  // nenhum botão de termo dentro do glossário; só o link para a seção
  expect(await page.locator('[data-glossario] .termo-glossario').count()).toBe(0);
  await expect(page.locator('.verbete__origem').first()).toHaveAttribute('href', /manual\/parte-/);
  // clicar numa definição não abre balão
  await page.goto('glossario/#anycast');
  await esperarLivro(page);
  // no livro, a página visível; no celular (leitura corrida), o próprio texto
  await page.locator('.pagina[data-visivel] .verbete dd, [data-corrido] .verbete dd').first().click();
  await expect(page.locator('[data-balao-glossario]')).toHaveCount(0);
});

test('o link do termo leva ao verbete certo do glossário', async ({ page }) => {
  await semMovimento(page);
  await irParaSecao(page, SECAO_COMUM);
  const termo = page.locator('.pagina[data-visivel] .termo-glossario, [data-corrido] .termo-glossario').first();
  await expect(termo).not.toHaveAttribute('title', /.*/);
  const href = (await termo.getAttribute('data-glossario-href'))!;
  await termo.click();
  const balao = page.locator('[data-balao-glossario]');
  await expect(balao).toBeVisible();
  await balao.getByRole('link', { name: 'Ver no glossário' }).click();
  await expect(page).toHaveURL(/glossario\/#/);
  await esperarLivro(page);
  const ancora = decodeURIComponent(href.split('#')[1]);
  const verbete = page.locator(`[id="${ancora}"]`);
  await expect(verbete).toBeVisible();
  if (!(await page.locator('[data-livro][data-corrido]').count())) {
    await expect(verbete.locator('xpath=ancestor::*[contains(concat(" ",@class," ")," pagina ")]')).toHaveAttribute('data-visivel', '');
  } else {
    await expect(verbete).toBeInViewport();
  }
});

async function conferirBalao(page: Page) {
  await semMovimento(page);
  await irParaSecao(page, SECAO_COMUM);
  const largura = await page.evaluate(() => document.documentElement.clientWidth);
  const altura = await page.evaluate(() => window.innerHeight);
  const fora: string[] = [];
  // termos naturais do texto e termos levados aos cantos da tela (direita, rodapé)
  const posicoes = ['natural', 'direita', 'rodape', 'canto'] as const;
  for (const pos of posicoes) {
    await page.evaluate((pos) => {
      document.querySelectorAll('[data-balao-glossario]').forEach((b) => b.remove());
      const termos = [...document.querySelectorAll<HTMLElement>('#termo-teste, .pagina[data-visivel] .termo-glossario, [data-corrido] .termo-glossario')];
      const t = termos[0].id === 'termo-teste' ? termos[0] : termos[termos.length - 1];
      t.id = 'termo-teste';
      t.style.cssText = '';
      // fora da página (que tem contain: paint), para a posição fixa valer para a tela
      if (pos !== 'natural') document.body.append(t);
      if (pos === 'direita') t.style.cssText = 'position:fixed;z-index:1000;right:2px;top:45%';
      if (pos === 'rodape') t.style.cssText = 'position:fixed;z-index:1000;left:40%;bottom:2px';
      if (pos === 'canto') t.style.cssText = 'position:fixed;z-index:1000;right:2px;bottom:2px';
    }, pos);
    await page.locator('#termo-teste').click({ force: true });
    const balao = page.locator('[data-balao-glossario]');
    await expect(balao).toBeVisible();
    const r = (await balao.boundingBox())!;
    if (r.x < 0 || r.y < 0 || r.x + r.width > largura + 0.5 || r.y + r.height > altura + 0.5) {
      fora.push(`${pos}: ${JSON.stringify(r)} tela ${largura}x${altura}`);
    }
    await page.keyboard.press('Escape');
    await expect(balao).toHaveCount(0);
  }
  expect(fora).toEqual([]);
}

test('o balão de definição cabe inteiro na tela (largura do projeto)', async ({ page }) => {
  await conferirBalao(page);
});

test('o balão de definição cabe inteiro na tela em 390 px', async ({ page }, info) => {
  test.skip(info.project.name.startsWith('iphone'), 'o iPhone já tem 390 px');
  await page.setViewportSize({ width: 390, height: 844 });
  await conferirBalao(page);
});
