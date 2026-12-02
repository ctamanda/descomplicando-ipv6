/**
 * Regressão visual: capturas de referência das telas principais, nos três
 * tamanhos e nos dois temas (um projeto do Playwright para cada combinação).
 * Se uma alteração mudar uma destas telas sem querer, o teste falha.
 * Atualizar só quando a mudança for intencional:
 *   npx playwright test visual --update-snapshots
 */
import { expect, test, type Page } from '@playwright/test';
import { SECAO_COM_FIGURA, esperarLivro, responderQuizInteiro, semMovimento } from './utilitarios';

const ehCelular = (nome: string) => nome.startsWith('iphone');

/** Sorteios sempre iguais (quiz): Math.random com semente fixa. */
async function sorteioFixo(page: Page) {
  await page.addInitScript(() => {
    let s = 42;
    Math.random = () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
  });
}

/** Livro pronto e com o total de páginas contado (a barra mostra "pág. X de N"). */
async function livroPronto(page: Page) {
  await esperarLivro(page);
  await page
    .waitForFunction(() => {
      const s = document.querySelector('[data-status-paginas]');
      return !s || s.closest('[hidden]') || / de \d+$/.test(s.textContent ?? '') || document.querySelector('[data-livro]')?.hasAttribute('data-corrido');
    }, null, { timeout: 20_000 })
    .catch(() => {});
  await page.waitForTimeout(300);
}

/** Mostra o primeiro elemento `seletor` do texto: no livro, vira até a página dele; no celular, rola até ele. */
async function irAte(page: Page, seletor: string, celular: boolean) {
  if (celular) {
    await page.locator(`[data-texto] ${seletor}`).first().evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(300);
    return;
  }
  for (let i = 0; i < 20 && !(await page.locator(`.pagina[data-visivel] ${seletor}`).count()); i++) {
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(120);
  }
  await expect(page.locator(`.pagina[data-visivel] ${seletor}`).first()).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await semMovimento(page);
  await sorteioFixo(page);
});

test('capa', async ({ page }) => {
  await page.goto('./');
  await page.waitForLoadState('networkidle');
  await expect(page).toHaveScreenshot('capa.png');
});

test('abertura de parte', async ({ page }) => {
  await page.goto('manual/parte-2/');
  await livroPronto(page);
  await expect(page).toHaveScreenshot('abertura-de-parte.png');
});

test('abertura de seção', async ({ page }) => {
  await page.goto('manual/parte-2/2-2-por-que-o-ipv6-surgiu/');
  await livroPronto(page);
  await expect(page).toHaveScreenshot('abertura-de-secao.png');
});

test('página com figura', async ({ page }, info) => {
  await page.goto(SECAO_COM_FIGURA);
  await livroPronto(page);
  await irAte(page, 'figure', ehCelular(info.project.name));
  await expect(page).toHaveScreenshot('pagina-com-figura.png');
});

test('página com tabela', async ({ page }, info) => {
  await page.goto('manual/parte-2/2-3-diferencas-entre-ipv4-e-ipv6/');
  await livroPronto(page);
  await irAte(page, 'table', ehCelular(info.project.name));
  await expect(page).toHaveScreenshot('pagina-com-tabela.png');
});

test('exercícios', async ({ page }) => {
  await page.goto('exercicios/');
  await livroPronto(page);
  await expect(page).toHaveScreenshot('exercicios.png');
});

test('quiz: início, questão e resultado', async ({ page }) => {
  await page.goto('quiz/');
  await livroPronto(page);
  await expect(page).toHaveScreenshot('quiz-inicio.png');
  await page.locator('[data-iniciar="quiz"]').click();
  await expect(page.locator('[data-contador]')).toHaveText('Questão 1 de 15');
  await page.waitForTimeout(200);
  await expect(page).toHaveScreenshot('quiz-questao.png');
  await responderQuizInteiro(page);
  await expect(page.locator('[data-tela="resultado"]')).toBeVisible();
  await page.waitForTimeout(400);
  await expect(page).toHaveScreenshot('quiz-resultado.png');
});

test('glossário', async ({ page }) => {
  await page.goto('glossario/');
  await livroPronto(page);
  await expect(page).toHaveScreenshot('glossario.png');
});

test('download', async ({ page }) => {
  await page.goto('download/');
  await livroPronto(page);
  await expect(page).toHaveScreenshot('download.png');
});
