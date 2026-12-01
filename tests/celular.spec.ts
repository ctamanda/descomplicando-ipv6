/**
 * Leitor no celular (iPhone 13 simulado no Chromium, em pé e deitado):
 * barras escondidas durante a leitura, toque no centro e nas bordas, arraste
 * que acompanha o dedo, passagem entre seções, voltar para onde parou e
 * nenhuma página com conteúdo além da altura visível, nos dois temas.
 * Rodar: PW_CHROMIUM=/opt/pw-browsers/chromium npx playwright test --project=iphone-13-chromium
 */
import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { SECAO_COMUM, SECAO_COM_FIGURA, coletarErros, irParaSecao, secoesDaFonte, semMovimento, verificarViradaAtual } from './utilitarios';

const EM_PE = { width: 390, height: 844 };
const DEITADO = { width: 844, height: 390 };
const PASTA_CAPTURAS = 'capturas/celular';
const secoes = secoesDaFonte();

const paginaVisivel = (page: Page) =>
  page.locator('.pagina[data-visivel]').first().evaluate((p) => Number((p as HTMLElement).dataset.pagina));
const barrasVisiveis = (page: Page) => page.evaluate(() => document.documentElement.hasAttribute('data-barras'));
const deslocamentoDaFaixa = (page: Page) =>
  page.evaluate(() => new DOMMatrixReadOnly(getComputedStyle(document.querySelector('.livro__faixa')!).transform).m41);

/** Ponto da página em fração da largura e da altura do livro. */
async function ponto(page: Page, fx: number, fy = 0.5) {
  const r = (await page.locator('[data-livro]').boundingBox())!;
  return { x: r.x + r.width * fx, y: r.y + r.height * fy };
}

async function tocar(page: Page, fx: number, fy = 0.5) {
  const { x, y } = await ponto(page, fx, fy);
  await page.touchscreen.tap(x, y);
}

/** Arraste com o dedo de verdade (eventos de toque do Chromium), em `passos` movimentos. */
async function arrastar(page: Page, deFx: number, paraFx: number, opcoes: { passos?: number; intervalo?: number; soltar?: boolean } = {}) {
  const { passos = 12, intervalo = 25, soltar = true } = opcoes;
  const cdp = await page.context().newCDPSession(page);
  const a = await ponto(page, deFx);
  const b = await ponto(page, paraFx);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: a.x, y: a.y }] });
  for (let i = 1; i <= passos; i++) {
    const x = a.x + ((b.x - a.x) * i) / passos;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: a.y }] });
    await page.waitForTimeout(intervalo);
  }
  const fim = async () => cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  if (soltar) await fim();
  return fim;
}

for (const [nome, tela] of [
  ['em pé', EM_PE],
  ['deitado', DEITADO],
] as const) {
  test.describe(`celular ${nome}`, () => {
    test.use({ viewport: tela });

    test('barras escondidas na leitura; toque no centro mostra e esconde; somem sozinhas', async ({ page }) => {
      const erros = coletarErros(page);
      await irParaSecao(page, SECAO_COMUM);
      const cabecalho = page.locator('.cabecalho');
      const controles = page.locator('[data-controles]');
      expect(await barrasVisiveis(page)).toBe(false);
      await expect(cabecalho).toBeHidden();
      await expect(controles).toBeHidden();
      // nome da seção no alto e número da página embaixo continuam à vista
      await page.keyboard.press('ArrowRight');
      await expect(page.locator('.livro__cabeca--dir')).toBeVisible();
      await expect(page.locator('.livro__num--dir')).toBeVisible();

      await tocar(page, 0.5);
      await expect(cabecalho).toBeVisible();
      await expect(controles).toBeVisible();
      await expect(page.locator('.controles__sumario')).toBeVisible();
      await expect(page.locator('[data-tema]')).toBeVisible();
      await expect(page.locator('[data-regua]')).toBeHidden();
      // mostrar as barras não muda a altura da página (nada repagina)
      const total = await page.locator('.pagina').count();
      await tocar(page, 0.5);
      await expect(cabecalho).toBeHidden();
      expect(await page.locator('.pagina').count()).toBe(total);

      // somem sozinhas depois de alguns segundos
      await tocar(page, 0.5);
      await expect(cabecalho).toBeVisible();
      await expect(cabecalho).toBeHidden({ timeout: 6_000 });
      // e ao virar a página
      await tocar(page, 0.5);
      await expect(cabecalho).toBeVisible();
      await tocar(page, 0.92);
      await expect(cabecalho).toBeHidden();
      expect(erros).toEqual([]);
    });

    test('tocar nas bordas vira a página; arrastar acompanha o dedo e completa ou volta', async ({ page }) => {
      await irParaSecao(page, SECAO_COMUM);
      expect(await paginaVisivel(page)).toBe(1);
      await tocar(page, 0.92);
      await expect.poll(() => paginaVisivel(page)).toBe(2);
      await tocar(page, 0.08);
      await expect.poll(() => paginaVisivel(page)).toBe(1);
      await expect.poll(() => deslocamentoDaFaixa(page)).toBe(0); // fim do deslize

      // arraste parcial: a página acompanha o dedo e, ao soltar, volta para o lugar
      const largura = (await page.locator('.pagina').first().boundingBox())!.width;
      const soltar = await arrastar(page, 0.6, 0.45, { soltar: false, intervalo: 40 });
      const durante = await deslocamentoDaFaixa(page);
      expect(durante, 'a página segue o dedo').toBeLessThan(-20);
      expect(durante).toBeGreaterThan(-largura * 0.25);
      await soltar();
      await expect.poll(() => deslocamentoDaFaixa(page)).toBe(0);
      expect(await paginaVisivel(page)).toBe(1);

      // arraste além de 25% da largura: vira
      await arrastar(page, 0.8, 0.3, { intervalo: 40 });
      await expect.poll(() => paginaVisivel(page)).toBe(2);
      await expect.poll(() => deslocamentoDaFaixa(page)).toBeCloseTo(-largura, 0);
      // gesto rápido e curto: vira também
      await expect.poll(() => deslocamentoDaFaixa(page)).toBeCloseTo(-largura, 0);
      // (eventos enviados de uma vez, para o teste não depender da velocidade da máquina)
      await page.evaluate(() => {
        const alvo = document.querySelector('.pagina[data-visivel]')!;
        const r = document.querySelector('[data-livro]')!.getBoundingClientRect();
        const y = r.top + r.height / 2;
        const base = { bubbles: true, cancelable: true, pointerType: 'touch', isPrimary: true, pointerId: 9, clientY: y };
        const x = (f: number) => r.left + r.width * f;
        alvo.dispatchEvent(new PointerEvent('pointerdown', { ...base, clientX: x(0.6) }));
        for (const f of [0.56, 0.52, 0.48]) alvo.dispatchEvent(new PointerEvent('pointermove', { ...base, clientX: x(f) }));
        alvo.dispatchEvent(new PointerEvent('pointerup', { ...base, clientX: x(0.45) }));
      });
      await expect.poll(() => paginaVisivel(page)).toBe(3);
      // para a direita: volta
      await arrastar(page, 0.2, 0.7, { intervalo: 30 });
      await expect.poll(() => paginaVisivel(page)).toBe(2);
    });

    test('passagem automática entre seções, nos dois sentidos', async ({ page }) => {
      await semMovimento(page);
      await irParaSecao(page, SECAO_COMUM);
      await page.keyboard.press('End');
      const total = await page.locator('.pagina').count();
      await expect.poll(() => paginaVisivel(page)).toBe(total);
      await tocar(page, 0.92);
      await page.waitForURL(/2-3-diferencas/);
      await irParaSecao(page, page.url());
      expect(await paginaVisivel(page)).toBe(1);
      await arrastar(page, 0.2, 0.8);
      await page.waitForURL(/2-2-por-que/);
      await expect(page.locator('[data-livro]')).toHaveAttribute('data-pronto', 'true');
      const totalAnterior = await page.locator('.pagina').count();
      await expect.poll(() => paginaVisivel(page)).toBe(totalAnterior);
    });

    test('ao reabrir, volta para a página onde parou, sem a animação da capa', async ({ page }) => {
      await irParaSecao(page, SECAO_COMUM);
      await tocar(page, 0.92);
      await tocar(page, 0.92);
      await expect.poll(() => paginaVisivel(page)).toBe(3);
      // abrir a seção de novo
      await irParaSecao(page, SECAO_COMUM);
      expect(await paginaVisivel(page)).toBe(3);
      // pela capa: "Continuar de onde parei" abre direto na página
      await page.goto('./');
      const botao = page.locator('[data-continuar]');
      await expect(botao).toHaveText('Continuar de onde parei');
      await botao.click();
      await page.waitForURL(/2-2-por-que/);
      await expect(page.locator('[data-livro]')).toHaveAttribute('data-pronto', 'true');
      expect(await page.evaluate(() => document.documentElement.hasAttribute('data-abrindo-capa'))).toBe(false);
      expect(await page.locator('.capa-voo').count()).toBe(0);
      await expect.poll(() => paginaVisivel(page)).toBe(3);
      // o progresso no sumário continua funcionando
      await page.keyboard.press('End');
      await page.locator('[data-marcar-lida]').evaluate((b) => (b as HTMLButtonElement).click());
      await page.goto('manual/');
      await expect(page.locator('[data-lidas-total]').first()).toHaveText('1');
    });

    test('Quiz e Exercícios continuam com rolagem e com as barras à vista', async ({ page }) => {
      for (const url of ['quiz/', 'exercicios/']) {
        await page.goto(url);
        await expect(page.locator('[data-livro]')).toHaveAttribute('data-modo', 'rolagem');
        await expect(page.locator('.cabecalho')).toBeVisible();
        await expect(page.locator('[data-controles]')).toBeVisible();
      }
    });

    for (const tema of ['claro', 'escuro'] as const) {
      test.describe(`tema ${tema}: nada cortado`, () => {
        for (const secao of secoes) {
          test(`${secao.numero} ${secao.titulo}`, async ({ page }) => {
            await semMovimento(page);
            await page.emulateMedia({ colorScheme: tema === 'escuro' ? 'dark' : 'light', reducedMotion: 'reduce' });
            await irParaSecao(page, secao.url);
            const alturaVisivel = await page.evaluate(() => window.visualViewport?.height ?? innerHeight);
            const problemas: string[] = [];
            let viradas = 0;
            await page.keyboard.press('Home');
            const total = await page.locator('.pagina').count();
            for (let i = 1; i <= total; i++) {
              const v = await verificarViradaAtual(page);
              problemas.push(...v.problemas);
              viradas++;
              const extra = await page.evaluate((h) => {
                const erros: string[] = [];
                const p = document.querySelector<HTMLElement>('.pagina[data-visivel]')!;
                const r = p.getBoundingClientRect();
                if (r.bottom > h + 0.5) erros.push(`pág. ${p.dataset.pagina} passa da altura visível (${Math.round(r.bottom)} > ${h})`);
                const num = document.querySelector('.livro__num--dir')!.getBoundingClientRect();
                if (num.top < r.bottom - 0.5) erros.push(`pág. ${p.dataset.pagina}: número da página sobre o texto`);
                if (num.bottom > h + 0.5) erros.push(`pág. ${p.dataset.pagina}: número da página fora da tela`);
                // figura e legenda sempre juntas (a figura nunca é dividida)
                p.querySelectorAll('figure[data-cont]').forEach(() => erros.push(`pág. ${p.dataset.pagina}: figura dividida`));
                p.querySelectorAll('figure').forEach((f) => {
                  const img = f.querySelector('img');
                  const leg = f.querySelector('figcaption');
                  if (img && !leg && f.closest('.prosa')?.querySelector('figcaption')) erros.push(`pág. ${p.dataset.pagina}: figura sem legenda`);
                });
                return erros;
              }, alturaVisivel);
              problemas.push(...extra);
              if (i < total) await page.keyboard.press('ArrowRight');
            }
            expect(viradas).toBe(total);
            expect(problemas, `conteúdo cortado em ${secao.numero}`).toEqual([]);
          });
        }
      });
    }

    test('capturas de tela', async ({ page }) => {
      mkdirSync(PASTA_CAPTURAS, { recursive: true });
      const orient = tela.width > tela.height ? 'deitado' : 'em-pe';
      for (const tema of ['claro', 'escuro'] as const) {
        await page.emulateMedia({ colorScheme: tema === 'escuro' ? 'dark' : 'light', reducedMotion: 'reduce' });
        for (const [rotulo, url] of [
          ['2-2', SECAO_COMUM],
          ['3-5-figura', SECAO_COM_FIGURA],
        ] as const) {
          await irParaSecao(page, url);
          await page.screenshot({ path: `${PASTA_CAPTURAS}/${rotulo}-${orient}-${tema}.png` });
          await page.keyboard.press('ArrowRight');
          await page.keyboard.press('ArrowRight');
          await page.screenshot({ path: `${PASTA_CAPTURAS}/${rotulo}-pag3-${orient}-${tema}.png` });
          await tocar(page, 0.5);
          await expect(page.locator('.cabecalho')).toBeVisible();
          await page.waitForTimeout(250);
          await page.screenshot({ path: `${PASTA_CAPTURAS}/${rotulo}-barras-${orient}-${tema}.png` });
        }
      }
    });
  });
}
