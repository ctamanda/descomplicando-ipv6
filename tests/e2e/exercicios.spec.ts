/** Exercícios (Apêndice A): acordeão, resposta salva e gabarito. */
import { expect, test } from '@playwright/test';
import { esperarLivro } from './utilitarios';

test.beforeEach(async ({ page }) => {
  await page.goto('exercicios/');
  await esperarLivro(page);
});

test('moldura do leitor com rolagem; setas levam à última seção e ao Quiz', async ({ page }) => {
  await expect(page.locator('[data-livro]')).toHaveAttribute('data-modo', 'rolagem');
  await expect(page.locator('[data-status]')).toContainText('Exercícios');
  await page.locator('[data-virar="proxima"]').click();
  await expect(page).toHaveURL(/quiz/);
  await page.goto('exercicios/');
  await esperarLivro(page);
  await page.locator('[data-virar="anterior"]').click();
  await expect(page).toHaveURL(/6-6-proximos-passos/);
});

test('contadores batem com o número real de exercícios', async ({ page }) => {
  const grupos = await page.locator('[data-parte-ex]').evaluateAll((secoes) =>
    secoes.map((s) => ({
      rotulo: Number(s.querySelector('.exercicios__conta')!.textContent!.match(/\d+/)![0]),
      real: s.querySelectorAll('.exercicio').length,
    })),
  );
  expect(grupos.length).toBe(6);
  for (const g of grupos) expect(g.rotulo).toBe(g.real);
  const total = Number(await page.locator('[data-total-exercicios]').getAttribute('data-total-exercicios'));
  expect(total).toBe(grupos.reduce((n, g) => n + g.real, 0));
  await expect(page.locator('.exercicios__intro')).toContainText(`Todos os ${total} exercícios`);
});

test('cada grupo abre (fechando os outros) e o conteúdo aparece na área visível', async ({ page }) => {
  const url = page.url();
  const botoes = page.locator('.exercicios__resumo');
  const n = await botoes.count();
  for (let i = 0; i < n; i++) {
    await botoes.nth(i).click();
    await page.waitForTimeout(700); // rolagem suave
    await expect(botoes.nth(i)).toHaveAttribute('aria-expanded', 'true');
    expect(await page.locator('.exercicios__resumo[aria-expanded="true"]').count()).toBe(1);
    const conteudo = page.locator(`#${await botoes.nth(i).getAttribute('aria-controls')}`);
    await expect(conteudo).toBeVisible();
    const primeiro = (await conteudo.locator('.exercicio').first().boundingBox())!;
    const area = (await page.locator('[data-texto]').boundingBox())!;
    expect(primeiro.y, 'o primeiro exercício aparece na área').toBeLessThan(area.y + area.height - 40);
    expect(primeiro.y + 20).toBeGreaterThan(area.y);
    expect(page.url()).toBe(url);
  }
});

test('a resposta digitada fica salva e a resolução abre e fecha', async ({ page }) => {
  await page.locator('.exercicios__resumo').first().click();
  const exercicio = page.locator('.exercicio').first();
  const campo = exercicio.locator('textarea');
  await expect(exercicio.getByText('Sua resposta')).toBeVisible();
  await expect(campo).toHaveAttribute('placeholder', 'Escreva sua resposta antes de conferir.');
  const estilo = await campo.evaluate((el) => {
    const cs = getComputedStyle(el);
    return { altura: el.getBoundingClientRect().height, raio: cs.borderTopLeftRadius, fonte: cs.fontSize, resize: cs.resize, largura: el.getBoundingClientRect().width, pai: el.parentElement!.getBoundingClientRect().width };
  });
  expect(estilo.altura).toBeGreaterThanOrEqual(110);
  expect(estilo.raio).toBe('12px');
  expect(estilo.fonte).toBe('15px');
  expect(estilo.resize).toBe('vertical');
  expect(Math.abs(estilo.largura - estilo.pai)).toBeLessThanOrEqual(1);

  await campo.fill('Celular, notebook e TV.');
  await page.reload();
  await esperarLivro(page);
  await page.locator('.exercicios__resumo').first().click();
  await expect(page.locator('.exercicio').first().locator('textarea')).toHaveValue('Celular, notebook e TV.');

  const botao = page.locator('.exercicio').first().locator('summary');
  await expect(botao).toHaveText('Ver resolução');
  await botao.click();
  await expect(botao).toHaveText('Ocultar resolução');
  await expect(page.locator('.exercicio').first().locator('.exercicio__gabarito-titulo')).toHaveText('Resolução');
  await expect(page.locator('.exercicio').first().locator('.exercicio__gabarito-titulo')).toBeVisible();
  await botao.click();
  await expect(botao).toHaveText('Ver resolução');
  await expect(page.locator('.exercicio').first().locator('.exercicio__gabarito-titulo')).toBeHidden();
});

test('progresso: responder dá o visto no selo, avança a barra da parte e o número de respondidos', async ({ page }) => {
  await expect(page.locator('[data-total-respondidos]')).toHaveText('0');
  const parte = page.locator('[data-parte-ex]').nth(1);
  const total = await parte.locator('.exercicio').count();
  await parte.locator('.exercicios__resumo').click();
  await expect(parte.locator('[data-feitos-parte]')).toHaveText(`0 de ${total} respondidos`);
  const primeiro = parte.locator('.exercicio').first();
  await expect(primeiro).not.toHaveClass(/exercicio--respondido/);
  await primeiro.locator('textarea').fill('Uma resposta');
  await expect(primeiro).toHaveClass(/exercicio--respondido/);
  await expect(parte.locator('[data-feitos-parte]')).toHaveText(`1 de ${total} respondidos`);
  await expect(page.locator('[data-total-respondidos]')).toHaveText('1');
  const fracao = await parte.locator('[data-barra-parte]').evaluate((el) => Number(getComputedStyle(el).getPropertyValue('--fracao')));
  expect(fracao).toBeCloseTo(1 / total, 3);
  // botão "Ver resolução" preenchido na cor da parte
  const fundo = await primeiro.locator('summary').evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(fundo).not.toBe('rgba(0, 0, 0, 0)');
});

test('"Praticar esta seção" (#ex-3-5) abre a parte certa e mostra os exercícios da seção', async ({ page }) => {
  await page.goto('exercicios/#ex-3-5');
  await esperarLivro(page);
  await expect(page.locator('#ex-parte-3')).toBeVisible();
  await expect(page.locator('#ex-3-5')).toBeInViewport();
  await expect(page.locator('#ex-3-5 .exercicio__secao')).toContainText('3.5');
});
