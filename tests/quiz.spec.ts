/** Quiz (Apêndice B) dentro da moldura do leitor. */
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { coletarErros, esperarLivro, responderQuizInteiro, secoesDaFonte } from './utilitarios';

test('o banco de questões é válido', () => {
  const questoes = JSON.parse(readFileSync('conteudo/quiz.json', 'utf-8'));
  const secoes = new Set(secoesDaFonte().map((s) => s.numero));
  const ids = new Set<string>();
  const invalidas: string[] = [];
  for (const q of questoes) {
    const ok =
      typeof q.id === 'string' && !ids.has(q.id) &&
      typeof q.enunciado === 'string' && q.enunciado.trim() &&
      Array.isArray(q.alternativas) && q.alternativas.length >= 2 && q.alternativas.every((a: unknown) => typeof a === 'string' && a.trim()) &&
      Number.isInteger(q.correta) && q.correta >= 0 && q.correta < q.alternativas.length &&
      typeof q.explicacao === 'string' && q.explicacao.trim() &&
      secoes.has(q.secao) &&
      ['basico', 'intermediario', 'avancado'].includes(q.nivel);
    if (!ok) invalidas.push(q.id);
    ids.add(q.id);
  }
  expect(invalidas).toEqual([]);
  expect(questoes.length).toBeGreaterThanOrEqual(20);
});

test.describe('Quiz', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('quiz/');
    await esperarLivro(page);
  });

  test('usa a moldura do leitor: Sumário, indicador e setas, sem régua e sem "Voltar ao manual"', async ({ page }) => {
    await expect(page.locator('[data-livro]')).toHaveAttribute('data-modo', 'rolagem');
    await expect(page.locator('[data-status]')).toContainText('Quiz');
    await expect(page.getByText('Voltar ao manual')).toHaveCount(0);
    await expect(page.locator('[data-regua]')).toBeHidden();
    // os dois ícones dos modos aparecem
    for (const icone of ['.quiz__icone--quiz svg', '.quiz__icone--desafio svg']) {
      const caixa = (await page.locator(icone).boundingBox())!;
      expect(caixa.width).toBeGreaterThan(10);
    }
    // conteúdo centralizado
    const conteudo = (await page.locator('.quiz-pagina').boundingBox())!;
    const area = (await page.locator('[data-texto]').boundingBox())!;
    expect(Math.abs(conteudo.x + conteudo.width / 2 - (area.x + area.width / 2))).toBeLessThanOrEqual(10);
    expect(conteudo.width).toBeLessThanOrEqual(981);

    // no computador, as abas fazem o papel do sumário; no celular, o botão abre o painel
    const computador = page.viewportSize()!.width >= 1024;
    if (computador) {
      await expect(page.locator('.controles__sumario')).toBeHidden();
    } else {
      await page.locator('.controles__sumario').click();
      await expect(page.locator('[data-gaveta]')).toBeVisible();
      await page.locator('[data-fechar-gaveta]').click();
    }
    await page.locator('[data-virar="anterior"]').click();
    await page.waitForURL(/exercicios/);
    await page.goto('quiz/');
    await esperarLivro(page);
    await page.locator('[data-virar="proxima"]').click();
    await page.waitForURL(/glossario/);
  });

  test('modo Quiz: 15 questões, explicação e revisão a cada resposta, resultados e melhor resultado', async ({ page }) => {
    const erros = coletarErros(page);
    await page.locator('[data-iniciar="quiz"]').click();
    await expect(page.locator('[data-contador]')).toHaveText('Questão 1 de 15');
    await page.locator('.alternativa').first().click();
    await expect(page.locator('[data-feedback]')).toContainText(/Certa!|Errada/);
    await expect(page.locator('[data-feedback] a')).toContainText(/Revisar no manual: \d\.\d/);
    await page.locator('[data-avancar]').click();
    await responderQuizInteiro(page);
    const resultado = page.locator('[data-tela="resultado"]');
    await expect(resultado).toBeVisible();
    await expect(resultado.locator('.anel-resultado strong')).toHaveText(/\d+%/);
    await expect(resultado.locator('.res__nota')).toContainText('de 15');
    await expect(resultado.locator('.res__mensagem')).not.toBeEmpty();
    await expect(resultado.getByRole('button', { name: 'Refazer' })).toBeVisible();
    await expect(resultado.getByRole('button', { name: 'Voltar ao início do Quiz' })).toBeVisible();
    const salvo = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.includes('quiz')));
    expect(salvo.length).toBeGreaterThan(0);
    await resultado.getByRole('button', { name: 'Voltar ao início do Quiz' }).click();
    await expect(page.locator('[data-melhor="quiz"]')).toContainText('Seu melhor');
    expect(erros).toEqual([]);
  });

  test('modo Desafio fácil: o tempo esgota, conta como erro e avança; chega aos resultados', async ({ page }) => {
    await page.clock.install();
    await page.goto('quiz/');
    await esperarLivro(page);
    await page.locator('input[name="dificuldade"][value="facil"]').check({ force: true });
    await page.locator('[data-iniciar="desafio"]').click();
    await page.locator('[data-comecar-desafio]').click();
    await expect(page.locator('[data-contador]')).toHaveText('Questão 1 de 10');
    await expect(page.locator('[data-cronometro]')).toBeVisible();
    await expect(page.locator('[data-cronometro]')).toHaveAttribute('data-faixa', 'azul');
    await page.clock.runFor(25_000);
    await expect(page.locator('[data-cronometro]')).toHaveAttribute('data-faixa', 'amarelo');
    await page.clock.runFor(16_000);
    await expect(page.locator('[data-cronometro]')).toHaveAttribute('data-faixa', 'vermelho');
    // o tempo esgota: conta como erro (tempo esgotado) e avança sozinho
    await page.clock.runFor(7_000);
    await expect(page.locator('[data-contador]')).toHaveText('Questão 2 de 10');
    await expect(page.locator('.quiz__passo').first()).toHaveClass(/quiz__passo--tempo/);
    for (let i = 2; i <= 10; i++) {
      await expect(page.locator('[data-contador]')).toHaveText(`Questão ${i} de 10`);
      await page.locator('.alternativa:not([disabled])').first().click();
      await expect(page.locator('[data-feedback]')).toContainText(/Certa!|Errada/);
      await page.clock.runFor(700);
    }
    const resultado = page.locator('[data-tela="resultado"]');
    await expect(resultado).toBeVisible();
    await expect(resultado).toContainText('Sem resposta por tempo: 1');
    await expect(resultado.getByRole('button', { name: 'Refazer' })).toBeVisible();
  });
});
