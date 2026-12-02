/**
 * Leitor no celular (iPhone 13 simulado no Chromium).
 *
 * Em pé (390 px, menos de 768): leitura corrida, com rolagem vertical, uma seção
 * por vez; cabeçalho e barra inferior sempre à vista; linha de progresso que
 * enche ao rolar; nada mais largo que a tela; volta para onde parou.
 * Deitado (844 px): o livro com uma página por vez, sem nada cortado.
 * Rodar: PW_CHROMIUM=/opt/pw-browsers/chromium npx playwright test --project=iphone-13-chromium
 */
import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { SECAO_COMUM, SECAO_COM_FIGURA, coletarErros, secoesDaFonte, semMovimento, verificarViradaAtual, esperarLivro } from './utilitarios';

const EM_PE = { width: 390, height: 844 };
const DEITADO = { width: 844, height: 390 };
const PASTA_CAPTURAS = 'capturas/celular';
const secoes = secoesDaFonte();

async function abrir(page: Page, url: string) {
  await page.goto(url);
  await esperarLivro(page);
  await expect(page.locator('[data-livro]')).toHaveAttribute('data-pronto', 'true');
}

const fracao = (page: Page) =>
  page.locator('[data-progresso]').evaluate((el) => Number(getComputedStyle(el).getPropertyValue('--fracao') || 0));

test.describe('celular em pé: leitura corrida', () => {
  test.use({ viewport: EM_PE });

  test('rolagem vertical, cabeçalho e barra inferior sempre à vista, sem páginas', async ({ page }) => {
    const erros = coletarErros(page);
    await abrir(page, SECAO_COMUM);
    await expect(page.locator('[data-livro]')).toHaveAttribute('data-corrido', '');
    expect(await page.locator('.pagina').count(), 'nada de paginação no celular').toBe(0);
    await expect(page.locator('.cabecalho')).toBeVisible();
    await expect(page.locator('.controles__sumario')).toBeVisible();
    await expect(page.locator('[data-virar="anterior"]')).toBeVisible();
    await expect(page.locator('[data-virar="proxima"]')).toBeVisible();
    await expect(page.locator('.controles__secao')).toHaveText('2.2');
    // a página rola (e o cabeçalho continua no alto)
    const altura = await page.evaluate(() => document.documentElement.scrollHeight);
    expect(altura).toBeGreaterThan(2000);
    await page.mouse.wheel(0, 1500);
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => scrollY)).toBeGreaterThan(1000);
    const cab = (await page.locator('.cabecalho').boundingBox())!;
    expect(Math.round(cab.y)).toBe(0);
    const barra = (await page.locator('[data-controles]').boundingBox())!;
    expect(Math.round(barra.y + barra.height)).toBe(EM_PE.height);
    // sombra no cabeçalho depois de rolar
    expect(await page.evaluate(() => document.documentElement.hasAttribute('data-rolou'))).toBe(true);
    expect(erros).toEqual([]);
  });

  test('abertura da seção: rótulo da parte, título e tempo de leitura', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' }); // a cor conferida é a do tema claro
    await abrir(page, SECAO_COM_FIGURA);
    await expect(page.locator('.chapeu')).toHaveText(/Parte 3/);
    await expect(page.locator('.titulo-secao')).toContainText('3.5');
    await expect(page.locator('.tempo-leitura')).toHaveText(/^\d+ min de leitura$/);
    const cor = await page.locator('.chapeu').evaluate((el) => getComputedStyle(el).color);
    expect(cor, 'rótulo na cor da parte 3 (amarelo escuro)').toBe('rgb(111, 82, 0)');
  });

  test('a linha de progresso enche conforme a rolagem', async ({ page }) => {
    await semMovimento(page);
    await abrir(page, SECAO_COMUM);
    expect(await fracao(page)).toBeLessThan(0.05);
    await page.evaluate(() => scrollTo(0, (document.documentElement.scrollHeight - innerHeight) / 2));
    await expect.poll(() => fracao(page)).toBeGreaterThan(0.4);
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    await expect.poll(() => fracao(page)).toBeGreaterThan(0.98);
    const linha = (await page.locator('.livro__progresso').boundingBox())!;
    const cab = (await page.locator('.cabecalho').boundingBox())!;
    expect(Math.abs(linha.y - (cab.y + cab.height))).toBeLessThanOrEqual(1);
    expect(linha.height).toBe(3);
  });

  test('fim da seção: "Próxima seção" e "Praticar esta seção"; setas trocam de seção', async ({ page }) => {
    await semMovimento(page);
    await abrir(page, SECAO_COMUM);
    const card = page.locator('.proxima-card');
    await card.scrollIntoViewIfNeeded();
    await expect(card).toBeVisible();
    await expect(card).toContainText('Próxima seção');
    await expect(card).toContainText('2.3');
    await expect(page.locator('.praticar-link')).toHaveAttribute('href', /exercicios\/#ex-2-2$/);
    await card.click();
    await expect(page).toHaveURL(/2-3-diferencas/);
    await esperarLivro(page);
    expect(await page.evaluate(() => scrollY)).toBeLessThan(10);
    await page.locator('[data-virar="anterior"]').click();
    await expect(page).toHaveURL(/2-2-por-que/);
    await page.locator('[data-virar="proxima"]').click();
    await expect(page).toHaveURL(/2-3-diferencas/);
  });

  test('ao voltar à seção, cai no mesmo ponto da rolagem', async ({ page }) => {
    await semMovimento(page);
    await abrir(page, SECAO_COMUM);
    await page.evaluate(() => scrollTo(0, 1800));
    await page.waitForTimeout(500);
    await abrir(page, 'glossario/');
    await abrir(page, SECAO_COMUM);
    await expect.poll(() => page.evaluate(() => Math.round(scrollY))).toBeGreaterThan(1700);
    // pela capa: "Continuar de onde parei" volta para o mesmo ponto
    await page.goto('./');
    await page.locator('[data-continuar]').click();
    await expect(page).toHaveURL(/2-2-por-que/);
    await esperarLivro(page);
    await expect.poll(() => page.evaluate(() => Math.round(scrollY))).toBeGreaterThan(1700);
  });

  test('abertura de parte: número, título, "Antes de começar" e a lista de seções', async ({ page }) => {
    await abrir(page, 'manual/parte-3/');
    await expect(page.locator('.abertura__numero')).toHaveText('3');
    await expect(page.locator('.titulo-parte')).toBeVisible();
    await expect(page.locator('[data-texto] .abertura__subtitulo').first()).toHaveText('Antes de começar');
    expect(await page.locator('.abertura__secoes a, .lista-secoes a').count()).toBeGreaterThan(5);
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
    test(`tema ${tema}: nenhuma seção mais larga que a tela`, async ({ page }) => {
      test.setTimeout(180_000);
      await page.emulateMedia({ colorScheme: tema === 'escuro' ? 'dark' : 'light', reducedMotion: 'reduce' });
      const problemas: string[] = [];
      for (const secao of secoes) {
        await abrir(page, secao.url);
        const r = await page.evaluate(() => {
          const largura = document.documentElement.clientWidth;
          const erros: string[] = [];
          if (document.documentElement.scrollWidth > largura) erros.push(`página com ${document.documentElement.scrollWidth}px`);
          // cada elemento cabe na tela, ou está dentro de algo que rola para o lado
          const rola = (el: Element) => {
            for (let a = el.parentElement; a; a = a.parentElement) {
              const o = getComputedStyle(a).overflowX;
              if (o === 'auto' || o === 'scroll') return a;
            }
            return null;
          };
          for (const el of document.querySelectorAll<HTMLElement>('[data-texto] *')) {
            const box = (rola(el) ?? el).getBoundingClientRect();
            if (box.width && box.right > largura + 1) {
              erros.push(`${el.tagName.toLowerCase()}.${el.className}: até ${Math.round(box.right)}px`);
              break;
            }
          }
          return erros;
        });
        problemas.push(...r.map((e) => `${secao.numero}: ${e}`));
      }
      expect(problemas).toEqual([]);
    });
  }

  test('capturas de tela (em pé)', async ({ page }) => {
    mkdirSync(PASTA_CAPTURAS, { recursive: true });
    for (const tema of ['claro', 'escuro'] as const) {
      await page.emulateMedia({ colorScheme: tema === 'escuro' ? 'dark' : 'light', reducedMotion: 'reduce' });
      for (const [rotulo, url] of [
        ['2-2', SECAO_COMUM],
        ['3-5-figura', SECAO_COM_FIGURA],
      ] as const) {
        await abrir(page, url);
        await page.screenshot({ path: `${PASTA_CAPTURAS}/${rotulo}-topo-em-pe-${tema}.png` });
        await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight / 2));
        await page.waitForTimeout(250);
        await page.screenshot({ path: `${PASTA_CAPTURAS}/${rotulo}-meio-em-pe-${tema}.png` });
        await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
        await page.waitForTimeout(250);
        await page.screenshot({ path: `${PASTA_CAPTURAS}/${rotulo}-fim-em-pe-${tema}.png` });
      }
    }
  });
});

test.describe('celular deitado: o livro com uma página por vez', () => {
  test.use({ viewport: DEITADO });

  for (const tema of ['claro', 'escuro'] as const) {
    test.describe(`tema ${tema}: nada cortado`, () => {
      for (const secao of secoes) {
        test(`${secao.numero} ${secao.titulo}`, async ({ page }) => {
          await semMovimento(page);
          await page.emulateMedia({ colorScheme: tema === 'escuro' ? 'dark' : 'light', reducedMotion: 'reduce' });
          await abrir(page, secao.url);
          await expect(page.locator('[data-livro]')).not.toHaveAttribute('data-corrido', '');
          const total = await page.locator('.pagina').count();
          expect(total).toBeGreaterThan(0);
          await page.keyboard.press('Home');
          const problemas: string[] = [];
          for (let i = 1; i <= total; i++) {
            const v = await verificarViradaAtual(page);
            problemas.push(...v.problemas);
            const fig = await page.evaluate(() => [...document.querySelectorAll('.pagina[data-visivel] figure[data-cont]')].length);
            if (fig) problemas.push(`pág. ${i}: figura dividida`);
            if (i < total) await page.keyboard.press('ArrowRight');
          }
          expect(problemas, `conteúdo cortado em ${secao.numero}`).toEqual([]);
        });
      }
    });
  }

  test('capturas de tela (deitado)', async ({ page }) => {
    mkdirSync(PASTA_CAPTURAS, { recursive: true });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await abrir(page, SECAO_COM_FIGURA);
    await page.screenshot({ path: `${PASTA_CAPTURAS}/3-5-deitado.png` });
  });
});

test.describe('capa no celular', () => {
  for (const largura of [320, 390, 430]) {
    test(`a capa fechada fica centralizada e inteira em ${largura} px`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: 844 });
      await page.goto('./');
      await page.waitForLoadState('networkidle');
      const capa = (await page.locator('.capa__frente').boundingBox())!;
      const cab = (await page.locator('.cabecalho').boundingBox())!;
      expect(capa.x).toBeGreaterThanOrEqual(0);
      expect(capa.x + capa.width).toBeLessThanOrEqual(largura);
      expect(capa.y).toBeGreaterThanOrEqual(cab.y + cab.height);
      expect(Math.abs(capa.x + capa.width / 2 - largura / 2)).toBeLessThanOrEqual(2);
    });
  }

  test('ao tocar, o livro abre no centro da tela e termina na leitura; recarregar não repete', async ({ page }) => {
    const erros = coletarErros(page);
    await page.setViewportSize(EM_PE);
    await page.goto('./');
    await page.waitForLoadState('networkidle');
    // tocar na capa não pinta o realce azul do navegador por cima dela
    expect(await page.locator('.capa__frente').evaluate((el) => getComputedStyle(el).getPropertyValue('-webkit-tap-highlight-color'))).toBe('rgba(0, 0, 0, 0)');
    await page.locator('.capa__frente').click();
    await expect(page.locator('.abrindo')).toHaveCount(1, { timeout: 3_000 });
    // as folhas do livro cabem na tela
    for (const folha of await page.locator('.celular__livro .abrindo__folha').all()) expect((await folha.boundingBox())!.x).toBeGreaterThanOrEqual(0);
    // só transform e opacity
    const animadas = await page.evaluate(() =>
      document.getAnimations().flatMap((a) => ((a.effect as KeyframeEffect).getKeyframes?.() ?? []).flatMap((k) => Object.keys(k))),
    );
    for (const prop of animadas) expect(['transform', 'opacity', 'offset', 'easing', 'composite', 'computedOffset']).toContain(prop);
    await expect(page).toHaveURL(/manual/, { timeout: 8_000 });
    await esperarLivro(page);
    await expect(page.locator('[data-livro]')).toHaveAttribute('data-corrido', '');
    await expect(page.locator('.cabecalho')).toBeVisible();
    await page.reload();
    await esperarLivro(page);
    await expect(page.locator('.abrindo')).toHaveCount(0);
    expect(erros).toEqual([]);
  });
});

/** Algum elemento passa da largura da tela (fora de áreas que rolam para o lado)? */
function vazamentos(page: Page) {
  return page.evaluate(() => {
    const largura = document.documentElement.clientWidth;
    const erros: string[] = [];
    if (document.documentElement.scrollWidth > largura) erros.push(`página com ${document.documentElement.scrollWidth}px`);
    const rola = (el: Element) => {
      for (let a = el.parentElement; a; a = a.parentElement) {
        const o = getComputedStyle(a).overflowX;
        if (o === 'auto' || o === 'scroll') return a;
      }
      return null;
    };
    for (const el of document.querySelectorAll<HTMLElement>('main *')) {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || el.closest('[hidden], .visualmente-oculto, dialog:not([open])')) continue;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const box = (rola(el) ?? el).getBoundingClientRect();
      if (box.right > largura + 1 || box.left < -1) {
        erros.push(`${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} "${(el.textContent ?? '').trim().slice(0, 40)}" (${Math.round(box.left)}..${Math.round(box.right)})`);
        if (erros.length > 5) break;
      }
    }
    // o texto também: uma palavra longa pode vazar da caixa sem aumentar a caixa
    const andar = document.createTreeWalker(document.querySelector('main')!, NodeFilter.SHOW_TEXT);
    for (let n = andar.nextNode(); n && erros.length < 6; n = andar.nextNode()) {
      const pai = n.parentElement!;
      if (!n.textContent!.trim() || pai.closest('[hidden], .visualmente-oculto, dialog:not([open])')) continue;
      if (rola(pai)) continue;
      const faixa = document.createRange();
      faixa.selectNodeContents(n);
      for (const r of faixa.getClientRects()) {
        if (r.width && (r.right > largura + 1 || r.left < -1)) {
          erros.push(`texto "${n.textContent!.trim().slice(0, 40)}" (${Math.round(r.left)}..${Math.round(r.right)})`);
          break;
        }
      }
    }
    return erros;
  });
}

for (const largura of [320, 390]) {
  test.describe(`nada sai da tela em ${largura} px`, () => {
    test.use({ viewport: { width: largura, height: 844 } });

    test('páginas do site', async ({ page }) => {
      test.setTimeout(120_000);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      const problemas: string[] = [];
      for (const url of ['./', 'manual/', 'manual/parte-3/', 'sobre/', 'glossario/', 'download/', 'referencias/', 'exercicios/', 'quiz/']) {
        await page.goto(url);
        await esperarLivro(page);
        problemas.push(...(await vazamentos(page)).map((e) => `${url}: ${e}`));
      }
      expect(problemas).toEqual([]);
    });

    test('todos os exercícios abertos, com as resoluções', async ({ page }) => {
      test.setTimeout(120_000);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto('exercicios/');
      await esperarLivro(page);
      await page.evaluate(() => {
        document.querySelectorAll<HTMLElement>('.exercicios__conteudo').forEach((c) => (c.hidden = false));
        document.querySelectorAll<HTMLDetailsElement>('.exercicio details').forEach((d) => (d.open = true));
      });
      expect(await vazamentos(page)).toEqual([]);
    });

    test('todas as questões do Quiz (enunciado e alternativas)', async ({ page }) => {
      test.setTimeout(120_000);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto('quiz/');
      await esperarLivro(page);
      await page.locator('[data-iniciar="quiz"]').click();
      const total = await page.evaluate(() => JSON.parse(document.getElementById('dados-quiz')!.textContent!).questoes.length);
      const problemas: string[] = [];
      for (let i = 0; i < total; i++) {
        // cada questão do banco no lugar da atual, com o mesmo HTML do jogo
        await page.evaluate((i) => {
          const q = JSON.parse(document.getElementById('dados-quiz')!.textContent!).questoes[i];
          document.querySelector('[data-enunciado]')!.textContent = q.enunciado;
          const textos = document.querySelectorAll('.alternativa__texto');
          q.alternativas.forEach((a: string, k: number) => textos[k] && (textos[k].textContent = a));
        }, i);
        problemas.push(...(await vazamentos(page)).map((e) => `questão ${i + 1}: ${e}`));
      }
      expect(problemas).toEqual([]);
    });
  });
}
