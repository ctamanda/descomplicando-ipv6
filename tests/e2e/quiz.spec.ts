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

  test('usa a moldura do leitor: indicador e setas, sem régua e sem "Voltar ao manual"', async ({ page }) => {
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
    await expect(page).toHaveURL(/exercicios/);
    await page.goto('quiz/');
    await esperarLivro(page);
    await page.locator('[data-virar="proxima"]').click();
    await expect(page).toHaveURL(/glossario/);
  });

  test('modo Quiz: 15 questões, explicação e revisão a cada resposta, resultados e melhor resultado', async ({ page }) => {
    const erros = coletarErros(page);
    await page.locator('[data-iniciar="quiz"]').click();
    await expect(page.locator('[data-contador]')).toHaveText('Questão 1 de 15');
    await page.locator('.alternativa').first().click();
    await expect(page.locator('[data-feedback]')).toContainText(/Certo!|Errado/);
    await expect(page.locator('[data-feedback] a')).toContainText(/Revisar no manual: \d\.\d/);
    await page.locator('[data-avancar]').click();
    await responderQuizInteiro(page);
    const resultado = page.locator('[data-tela="resultado"]');
    await expect(resultado).toBeVisible();
    await expect(resultado.locator('.anel-resultado strong')).toHaveText(/\d+%/);
    await expect(resultado.locator('.res__nota')).toContainText('de 15');
    await expect(resultado.locator('.res__mensagem')).not.toBeEmpty();
    await expect(resultado.getByRole('button', { name: 'Jogar de novo' })).toBeVisible();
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
    // relógio pequeno: no máximo 44 px, número em 14 px, no alto à direita, alinhado ao placar
    const relogio = (await page.locator('[data-cronometro]').boundingBox())!;
    expect(relogio.width).toBeLessThanOrEqual(44);
    expect(await page.locator('[data-segundos]').evaluate((el) => getComputedStyle(el).fontSize)).toBe('14px');
    const placar = (await page.locator('.placar').boundingBox())!;
    if (page.viewportSize()!.width >= 768) expect(Math.abs(relogio.x + relogio.width - (placar.x + placar.width))).toBeLessThanOrEqual(2);
    // no celular, o relógio fica na mesma linha dos pontos
    else expect(Math.abs(relogio.y + relogio.height / 2 - (placar.y + placar.height / 2))).toBeLessThanOrEqual(placar.height / 2);
    await page.clock.runFor(30_000);
    await expect(page.locator('[data-cronometro]')).toHaveAttribute('data-faixa', 'azul');
    // nos últimos 5 segundos: amarelo e depois vermelho
    await page.clock.runFor(10_500);
    await expect(page.locator('[data-cronometro]')).toHaveAttribute('data-faixa', 'amarelo');
    await page.clock.runFor(2_500);
    await expect(page.locator('[data-cronometro]')).toHaveAttribute('data-faixa', 'vermelho');
    // o tempo esgota: conta como erro (tempo esgotado) e avança sozinho
    await page.clock.runFor(5_000);
    await expect(page.locator('[data-contador]')).toHaveText('Questão 2 de 10');
    await expect(page.locator('.quiz__passo').first()).toHaveClass(/quiz__passo--tempo/);
    for (let i = 2; i <= 10; i++) {
      await expect(page.locator('[data-contador]')).toHaveText(`Questão ${i} de 10`);
      await page.locator('.alternativa:not([disabled])').first().click();
      await expect(page.locator('[data-feedback]')).toContainText(/Certo!|Errado/);
      await page.clock.runFor(700);
    }
    const resultado = page.locator('[data-tela="resultado"]');
    await expect(resultado).toBeVisible();
    await expect(resultado).toContainText('Sem resposta por tempo: 1');
    await expect(resultado.getByRole('button', { name: 'Jogar de novo' })).toBeVisible();
  });

  test('clima de jogo: alternativas grandes e coloridas, pontos e sequência de acertos', async ({ page }) => {
    await page.locator('[data-iniciar="quiz"]').click();
    const alternativas = page.locator('.alternativa');
    expect(await alternativas.count()).toBe(4);
    const caixas = await alternativas.evaluateAll((els) => els.map((e) => ({ ...e.getBoundingClientRect().toJSON(), fundo: getComputedStyle(e).backgroundColor, raio: getComputedStyle(e).borderTopLeftRadius })));
    for (const c of caixas) {
      expect(c.height).toBeGreaterThanOrEqual(72);
      expect(c.raio).toBe('16px');
    }
    expect(new Set(caixas.map((c) => c.fundo)).size, 'quatro cores diferentes').toBe(4);
    const computador = page.viewportSize()!.width >= 1024;
    if (computador) {
      // grade 2 x 2
      expect(Math.abs(caixas[0].y - caixas[1].y)).toBeLessThanOrEqual(1);
      expect(caixas[2].y).toBeGreaterThan(caixas[0].y + 10);
    } else {
      expect(caixas[1].y).toBeGreaterThan(caixas[0].y + 10);
    }
    await expect(page.locator('.alternativa__forma svg')).toHaveCount(4);
    // três acertos seguidos: +100 cada e "3 seguidas!"
    const correta = () =>
      page.evaluate(() => {
        const d = JSON.parse(document.getElementById('dados-quiz')!.textContent!);
        const en = document.querySelector('[data-enunciado]')!.textContent;
        return d.questoes.find((q: { enunciado: string }) => q.enunciado === en).correta as number;
      });
    for (let i = 1; i <= 3; i++) {
      await page.locator(`.alternativa[data-original="${await correta()}"]`).click();
      await expect(page.locator('[data-feedback]')).toContainText('Certo!');
      await expect(page.locator('.quiz__mais')).toHaveText('+100');
      await expect(page.locator('[data-pontos]')).toHaveText(String(i * 100));
      await page.locator('[data-avancar]').click();
    }
    await expect(page.locator('[data-sequencia]')).toHaveText('3 seguidas!');
    // um erro zera a sequência
    await page.locator(`.alternativa:not([data-original="${await correta()}"])`).first().click();
    await expect(page.locator('[data-feedback]')).toContainText('Errado');
    await expect(page.locator('.alternativa--correta')).toHaveCount(1);
    await expect(page.locator('[data-sequencia]')).toBeHidden();
  });
});
