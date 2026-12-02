/**
 * Capturas de tela para conferência visual (não é um teste de aprovação).
 * Roda só quando pedido: CAPTURAS=depois npx playwright test capturas
 * As imagens ficam em capturas/<CAPTURAS>/<projeto>/ (pasta ignorada pelo git).
 */
import { expect, test, type Page } from '@playwright/test';
import { SECAO_COMUM, SECAO_COM_FIGURA, esperarLivro, responderQuizInteiro } from './utilitarios';

const pasta = process.env.CAPTURAS;
test.skip(!pasta, 'Capturas só com CAPTURAS=<pasta>');

for (const tema of ['claro', 'escuro'] as const) {
  test.describe(`tema ${tema}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript((t) => {
        try {
          localStorage.setItem('ipv6:tema', t);
        } catch {}
      }, tema);
    });

    const salvar = async (page: Page, nome: string, projeto: string) => {
      await page.waitForTimeout(250);
      await page.screenshot({ path: `capturas/${pasta}/${projeto}/${tema}/${nome}.png` });
    };

    test('telas principais', async ({ page }, info) => {
      const p = info.project.name;
      await page.goto('./');
      await page.waitForLoadState('networkidle');
      await salvar(page, '01-inicio', p);

      // Capa abrindo (no meio do giro) e aberta
      const capa = page.locator('.capa__frente').first();
      await capa.click();
      await page.waitForTimeout(400);
      await page.screenshot({ path: `capturas/${pasta}/${p}/${tema}/02-capa-abrindo.png` });
      await expect(page).toHaveURL(/manual|parte/, { timeout: 15_000 }).catch(() => {});
      await esperarLivro(page);
      await salvar(page, '03-capa-aberta', p);

      await page.goto(SECAO_COMUM);
      await esperarLivro(page);
      await salvar(page, '04-secao-comum', p);

      await page.goto(SECAO_COM_FIGURA);
      await esperarLivro(page);
      const figura = page.locator('[data-texto] figure').first();
      // Vai até a página da figura com as setas
      for (let i = 0; i < 30; i++) {
        const visivel = await figura.evaluate((f) => {
          const r = f.getBoundingClientRect();
          const t = document.querySelector('[data-texto]')!.getBoundingClientRect();
          return r.left >= t.left - 1 && r.right <= t.right + 1;
        });
        if (visivel) break;
        await page.locator('[data-virar="proxima"]').click();
        await page.waitForTimeout(800);
      }
      await salvar(page, '05-secao-com-figura', p);

      await page.goto('exercicios/');
      await esperarLivro(page);
      await page.locator('.exercicios__resumo').first().click();
      await page.waitForTimeout(800);
      await salvar(page, '06-exercicios-grupo-aberto', p);

      await page.goto('quiz/');
      await esperarLivro(page);
      await salvar(page, '07-quiz-escolha', p);
      await page.locator('[data-iniciar="quiz"]').click();
      await page.waitForTimeout(300);
      await salvar(page, '08-quiz-questao', p);
      await page.locator('.alternativa').first().click();
      await salvar(page, '09-quiz-respondida', p);
      await responderQuizInteiro(page);
      await salvar(page, '10-quiz-resultados', p);

      await page.goto('quiz/');
      await esperarLivro(page);
      await page.locator('input[name="dificuldade"][value="facil"]').check({ force: true });
      await page.locator('[data-iniciar="desafio"]').click();
      const comecar = page.locator('[data-comecar-desafio]');
      if (await comecar.isVisible().catch(() => false)) await comecar.click();
      await page.waitForTimeout(1500);
      await salvar(page, '11-desafio-questao', p);

      await page.goto('glossario/');
      await esperarLivro(page);
      await salvar(page, '12-glossario', p);

      await page.goto('download/');
      await esperarLivro(page);
      await salvar(page, '13-download', p);
    });
  });
}
